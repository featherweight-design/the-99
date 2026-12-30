// Which statements of a migration can break the version that is live while it runs.
//
// Migrations apply during the production BUILD (`scripts/vercel-migrate.ts`), so the code already serving meets the new
// schema first: for the minutes of a build, and then for as long as Skew Protection keeps an open tab on its old
// deployment. A migration that only adds is safe through all of it. One that removes, renames, narrows or rewrites is
// not, unless nothing still running uses the old shape.
//
// Static and conservative: it reads SQL, not intent, and flags any statement it does not recognise. A migration it flags
// says which it is, in a comment:
//   -- live-safe: <why the version already live keeps working>
//   -- needs-live: <commit sha that stopped using the old shape>
// The second is checked: that commit must be on main and older than LIVE_WINDOW_DAYS.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** How long an old deployment can go on serving: Skew Protection's 48 hours (`skewProtectionMaxAge` on the Vercel project), with room for the build. Raise it before raising that. */
export const LIVE_WINDOW_DAYS = 3;

/** The last migration written before this check. Everything up to it has already run on production. */
export const LIVE_BASELINE = 317;

/**
 * Splits SQL into statements, dropping comments. Quoted text, quoted names and dollar-quoted bodies are kept whole, so a
 * `;` or a `--` inside one never splits it. Each statement also comes as `bare`, with dollar-quoted bodies emptied: a
 * trigger function's DELETE runs later, not in the migration.
 */
export function splitStatements(sql) {
  const out = [];
  let text = "";
  let bare = "";
  const push = () => {
    if (text.trim()) out.push({ text: text.trim(), bare: bare.trim() });
    text = "";
    bare = "";
  };
  for (let i = 0; i < sql.length; ) {
    // Drizzle's own separator ends a statement, with or without a semicolon before it.
    if (sql.startsWith("--> statement-breakpoint", i)) push();
    if (sql.startsWith("--", i)) {
      const end = sql.indexOf("\n", i);
      i = end === -1 ? sql.length : end;
      continue;
    }
    if (sql.startsWith("/*", i)) {
      const end = sql.indexOf("*/", i + 2);
      i = end === -1 ? sql.length : end + 2;
      continue;
    }
    const dollar = sql[i] === "$" ? /^\$[A-Za-z_]*\$/.exec(sql.slice(i, i + 64)) : null;
    if (dollar) {
      const end = sql.indexOf(dollar[0], i + dollar[0].length);
      const stop = end === -1 ? sql.length : end + dollar[0].length;
      text += sql.slice(i, stop);
      bare += "$$$$";
      i = stop;
      continue;
    }
    if (sql[i] === "'" || sql[i] === '"') {
      const end = sql.indexOf(sql[i], i + 1);
      const stop = end === -1 ? sql.length : end + 1;
      text += sql.slice(i, stop);
      bare += sql.slice(i, stop);
      i = stop;
      continue;
    }
    if (sql[i] === ";") {
      push();
      i += 1;
      continue;
    }
    text += sql[i];
    bare += sql[i];
    i += 1;
  }
  push();
  return out;
}

const NAME = String.raw`(?:"?public"?\.)?"?([A-Za-z0-9_]+)"?`;

/** `s` cut on `separator` wherever it stands outside quotes and parentheses. */
function splitTop(s, separator = ",") {
  const out = [""];
  let depth = 0;
  for (let i = 0; i < s.length; i += 1) {
    const quote = s[i] === "'" || s[i] === '"' ? s.indexOf(s[i], i + 1) : -1;
    if (quote !== -1) {
      out[out.length - 1] += s.slice(i, quote + 1);
      i = quote;
      continue;
    }
    if (s[i] === "(") depth += 1;
    if (s[i] === ")") depth -= 1;
    if (depth === 0 && s[i] === separator) out.push("");
    else out[out.length - 1] += s[i];
  }
  return out.map((part) => part.trim());
}

/** `s` with quoted text and everything in parentheses blanked, at its own length: what is left stands at the top level. */
function topOnly(s) {
  let out = "";
  let depth = 0;
  for (let i = 0; i < s.length; i += 1) {
    const quote = s[i] === "'" || s[i] === '"' ? s.indexOf(s[i], i + 1) : -1;
    if (quote !== -1) {
      out += " ".repeat(quote + 1 - i);
      i = quote;
      continue;
    }
    if (s[i] === "(") depth += 1;
    out += depth > 0 ? " " : s[i];
    if (s[i] === ")") depth -= 1;
  }
  return out;
}

/** The text up to the close of its first parenthesis: inside a CREATE TABLE a CHECK is followed by other constraints. */
function firstGroup(s) {
  let depth = 0;
  let quoted = false;
  for (let i = 0; i < s.length; i += 1) {
    if (s[i] === "'") quoted = !quoted;
    else if (!quoted && s[i] === "(") depth += 1;
    else if (!quoted && s[i] === ")" && --depth === 0) return s.slice(0, i + 1);
  }
  return s;
}

/** The constraint last written as `name` by the migrations before this one, as `{ kind, body }`, or null. */
function previousConstraint(name, earlier) {
  const re = new RegExp(String.raw`CONSTRAINT\s+"${name}"\s+(CHECK|UNIQUE|PRIMARY\s+KEY|FOREIGN\s+KEY)\b\s*([\s\S]*)`, "i");
  for (const sql of [...earlier].reverse()) {
    if (!sql.includes(`"${name}"`)) continue;
    const found = splitStatements(sql).reverse().map((s) => re.exec(s.text)).find(Boolean);
    if (found) return { kind: found[1].toUpperCase().split(/\s/)[0], body: firstGroup(found[2]) };
  }
  return null;
}

/** True when an earlier migration made `name` as a plain index: dropping it can slow the live code, not break it. */
function wasPlainIndex(name, earlier) {
  const re = new RegExp(String.raw`CREATE\s+(UNIQUE\s+)?INDEX\s+(?:CONCURRENTLY\s+)?(?:IF\s+NOT\s+EXISTS\s+)?"?${name}"?\s`, "i");
  const found = [...earlier].reverse().map((sql) => re.exec(sql)).find(Boolean);
  return Boolean(found) && !found[1];
}

/**
 * True when the new CHECK is the old one with more values in its `in (...)` lists and nothing else changed. Each list is
 * compared with the one in its own place. A rule holding a `not` is never called wider, since a longer list there is
 * narrower.
 */
function widens(before, after) {
  const read = (s) => {
    const lists = [];
    const rest = s.replace(/\bin\s*\(((?:\s*(?:'(?:[^']|'')*'|-?\d+)\s*,?)+)\)/gi, (_m, list) => {
      lists.push(new Set(splitTop(list)));
      return "in ?";
    });
    return { lists, rest: rest.replace(/\s+/g, " ").trim() };
  };
  const a = read(before);
  const b = read(after);
  if (a.rest !== b.rest || a.lists.length !== b.lists.length) return false;
  if (/\bnot\b/i.test(a.rest.replace(/\bis\s+not\s+null\b/gi, ""))) return false;
  return a.lists.every((list, i) => [...list].every((v) => b.lists[i].has(v)));
}

/** What an UPDATE writes: the column names of its own SET, not those of a subselect. */
function writtenColumns(bare) {
  const top = topOnly(bare);
  const set = /\bSET\b/i.exec(top);
  if (!set) return [];
  const from = set.index + 3;
  const end = /\b(?:FROM|WHERE|RETURNING)\b/i.exec(top.slice(from));
  return splitTop(bare.slice(from, end ? from + end.index : undefined)).map((part) => /^"?([A-Za-z0-9_]+)"?\s*=/.exec(part)?.[1] ?? "?");
}

/**
 * Every statement of `sql` that can break running code, as `{ statement, why }`. `earlier` is each prior migration's SQL,
 * in order. A list of what is known to be SAFE: anything it does not recognise is flagged.
 */
export function breakingStatements(sql, earlier = []) {
  const statements = splitStatements(sql);
  const newTables = new Set();
  /** Columns this migration adds. The running code writes none of them, so they hold their default, or null. */
  const newColumns = new Set();
  const newNullable = new Set();
  const triggers = new Set();
  const newFunctions = new Set();
  const ALTER = new RegExp(String.raw`^ALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?(?:ONLY\s+)?${NAME}\s+([\s\S]*)$`, "i");
  const ADD_COLUMN = /^ADD\s+COLUMN\s+(?:IF\s+NOT\s+EXISTS\s+)?"?([A-Za-z0-9_]+)"?\s+([\s\S]*)$/i;
  for (const { bare } of statements) {
    const table = new RegExp(String.raw`^CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?${NAME}`, "i").exec(bare);
    if (table) newTables.add(table[1]);
    const alter = ALTER.exec(bare);
    for (const action of alter ? splitTop(alter[2]) : []) {
      const column = ADD_COLUMN.exec(action);
      if (!column) continue;
      newColumns.add(`${alter[1]}.${column[1]}`);
      if (!/\b(?:NOT\s+NULL|DEFAULT|GENERATED)\b/i.test(topOnly(column[2]))) newNullable.add(`${alter[1]}.${column[1]}`);
    }
    const trigger = /^CREATE\s+(?:OR\s+REPLACE\s+)?(?:CONSTRAINT\s+)?TRIGGER\s+"?([A-Za-z0-9_]+)"?/i.exec(bare);
    if (trigger) triggers.add(trigger[1]);
    const fn = new RegExp(String.raw`^CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+${NAME}`, "i").exec(bare);
    if (fn) newFunctions.add(fn[1]);
  }

  /** Why one action of an ALTER TABLE on a table that was already there can break running code, or null. */
  const alterWhy = (table, action) => {
    const column = ADD_COLUMN.exec(action);
    if (column) {
      const rule = topOnly(column[2]);
      return /\bNOT\s+NULL\b/i.test(rule) && !/\b(?:DEFAULT|GENERATED)\b/i.test(rule) ? "adds a required column running code does not fill" : null;
    }
    if (/^RENAME\b/i.test(action)) return "renames a table or column";
    if (/^DROP\s+COLUMN\b/i.test(action)) return "drops a column";
    if (/^ALTER\s+COLUMN\s+\S+\s+SET\s+NOT\s+NULL$/i.test(action)) return "refuses the nulls running code may write";
    if (/^ALTER\s+COLUMN\s+\S+\s+(?:SET\s+DATA\s+)?TYPE\b/i.test(action)) return "changes a column's type";
    if (/^ALTER\s+COLUMN\s+\S+\s+(?:DROP\s+NOT\s+NULL|SET\s+DEFAULT\b[\s\S]*)$/i.test(action)) return null;

    const dropped = /^DROP\s+CONSTRAINT\s+(?:IF\s+EXISTS\s+)?"?([A-Za-z0-9_]+)"?/i.exec(action);
    if (dropped) {
      const kind = previousConstraint(dropped[1], earlier)?.kind;
      return kind === "CHECK" || kind === "FOREIGN" ? null : `drops "${dropped[1]}", a key running code's upserts may name`;
    }

    const added = /^ADD\s+CONSTRAINT\s+"?([A-Za-z0-9_]+)"?\s+(CHECK|UNIQUE|PRIMARY\s+KEY|FOREIGN\s+KEY)\b\s*([\s\S]*)$/i.exec(action);
    if (!added) return "changes the table in a way this check does not know";
    const [, name, kind, body] = added;
    const refuses = `"${name}" may refuse what running code writes`;
    if (/^CHECK$/i.test(kind)) {
      const before = previousConstraint(name, earlier);
      if (before?.kind === "CHECK" && widens(before.body, firstGroup(body))) return null;
      const columns = [...body.matchAll(/"([A-Za-z0-9_]+)"\."([A-Za-z0-9_]+)"/g)].map((m) => `${m[1]}.${m[2]}`);
      return columns.length > 0 && columns.every((c) => newColumns.has(c)) ? null : refuses;
    }
    const columns = splitTop(firstGroup(body).slice(1, -1)).map((c) => `${table}.${c.replaceAll('"', "")}`);
    if (/^UNIQUE$/i.test(kind)) return columns.some((c) => newNullable.has(c)) ? null : refuses;
    if (/^FOREIGN/i.test(kind)) return columns.some((c) => newNullable.has(c)) ? null : refuses;
    return refuses;
  };

  /** Why one statement can break running code, or null. */
  const statementWhy = (bare) => {
    const target = (re) => new RegExp(re, "i").exec(bare)?.[1];

    // The body runs now, and this check does not read PL/pgSQL.
    if (/^DO\b/i.test(bare)) return "runs a DO block, which this check cannot read";

    if (/^CREATE\s+(?:TABLE|INDEX|TYPE|SEQUENCE|EXTENSION|SCHEMA|(?:OR\s+REPLACE\s+)?(?:VIEW|FUNCTION|TRIGGER|CONSTRAINT\s+TRIGGER))\b/i.test(bare)) return null;
    if (/^COMMENT\s+ON\b/i.test(bare) || /^SET\s+(?:LOCAL\s+)?(?:statement_timeout|lock_timeout)\b/i.test(bare)) return null;
    if (/^ALTER\s+TYPE\b[\s\S]*\bADD\s+VALUE\b/i.test(bare)) return null;

    const unique = target(String.raw`^CREATE\s+UNIQUE\s+INDEX\b[\s\S]*?\bON\s+(?:ONLY\s+)?${NAME}`);
    if (unique) {
      const list = bare.slice(topOnly(bare).search(/\bON\b/i)).replace(/^[^(]*/, "");
      const columns = splitTop(firstGroup(list).slice(1, -1)).map((c) => `${unique}.${c.replace(/\s+(?:ASC|DESC|NULLS)\b[\s\S]*$/i, "").replaceAll('"', "")}`);
      // A null never collides, so an index that takes in a new column left null refuses nothing the running code writes.
      const nulls = columns.some((c) => newNullable.has(c)) && !/\bNULLS\s+NOT\s+DISTINCT\b/i.test(bare);
      return newTables.has(unique) || nulls ? null : `makes "${unique}" refuse rows it accepts today`;
    }

    const inserted = target(String.raw`^INSERT\s+INTO\s+${NAME}`);
    if (inserted) {
      return newTables.has(inserted) || !/\bDO\s+UPDATE\b/i.test(topOnly(bare)) ? null : `rewrites rows of "${inserted}" that running code reads`;
    }
    const changed = target(String.raw`^(?:DELETE\s+FROM|UPDATE|TRUNCATE(?:\s+TABLE)?)\s+(?:ONLY\s+)?${NAME}`);
    if (changed) {
      const written = /^UPDATE\b/i.test(bare) ? writtenColumns(bare) : [];
      const backfill = written.length > 0 && written.every((c) => newColumns.has(`${changed}.${c}`));
      return newTables.has(changed) || backfill ? null : `changes or removes rows of "${changed}" that running code reads`;
    }

    const index = target(String.raw`^DROP\s+INDEX\s+(?:CONCURRENTLY\s+)?(?:IF\s+EXISTS\s+)?${NAME}`);
    if (index) return wasPlainIndex(index, earlier) ? null : `drops "${index}", an index running code's upserts may name`;
    const fn = target(String.raw`^DROP\s+FUNCTION\s+(?:IF\s+EXISTS\s+)?${NAME}`);
    if (fn) return newFunctions.has(fn) ? null : "drops a function";
    const trigger = target(String.raw`^DROP\s+TRIGGER\s+(?:IF\s+EXISTS\s+)?"?([A-Za-z0-9_]+)"?`);
    if (trigger) return triggers.has(trigger) ? null : "drops a trigger it does not put back";
    const dropped = target(String.raw`^DROP\s+(\w+)`);
    if (dropped) return `drops a ${dropped.toLowerCase()}`;
    return "is a kind of statement this check does not know";
  };

  const out = [];
  for (const { text, bare } of statements) {
    const statement = text.replace(/\s+/g, " ").slice(0, 140);
    const alter = ALTER.exec(bare);
    const whys = alter ? (newTables.has(alter[1]) ? [] : splitTop(alter[2]).map((a) => alterWhy(alter[1], a))) : [statementWhy(bare)];
    for (const why of whys) if (why) out.push({ statement, why });
  }
  return out;
}

/** The migration's own answer, from its comments: `{ safe }`, `{ needs }` or null. */
export function liveNote(sql) {
  const safe = /^--\s*live-safe:[ \t]*(\S.*)$/im.exec(sql);
  const needs = /^--\s*needs-live:[ \t]*([0-9a-f]{7,40})\b/im.exec(sql);
  if (needs) return { needs: needs[1] };
  return safe ? { safe: safe[1].trim() } : null;
}

/**
 * Problems with every migration after `baseline`. `commitAge(sha)` answers how many days ago the commit reached main, or
 * null when it is not on main; it is asked only for a `needs-live` note.
 */
export async function auditMigrationLive(dir, { baseline = LIVE_BASELINE, commitAge }) {
  const files = readdirSync(dir).filter((f) => /^\d{4,}_.*\.sql$/.test(f)).sort();
  const texts = files.map((f) => readFileSync(join(dir, f), "utf8"));
  const problems = [];
  for (const [i, file] of files.entries()) {
    if (Number.parseInt(file, 10) <= baseline) continue;
    const breaking = breakingStatements(texts[i], texts.slice(0, i));
    const note = liveNote(texts[i]);
    if (note?.needs) {
      const age = await commitAge(note.needs);
      if (age === null) problems.push(`${file}: needs-live ${note.needs} is not on main, so its code is not live`);
      else if (age < LIVE_WINDOW_DAYS) {
        problems.push(`${file}: needs-live ${note.needs} reached main ${age.toFixed(1)} days ago. A tab can stay on the version before it for two days, so this waits until ${LIVE_WINDOW_DAYS} days have passed`);
      }
      continue;
    }
    if (note?.safe) continue;
    for (const b of breaking) problems.push(`${file}: ${b.why}\n    ${b.statement}`);
  }
  return problems;
}
