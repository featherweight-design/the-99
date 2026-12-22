// Which statements of a migration can break the version that is live while it runs.
//
// Migrations apply during the production BUILD (`scripts/vercel-migrate.ts`), so the code already serving meets the new
// schema first: for the minutes of a build, and then for as long as Skew Protection keeps an open tab on its old
// deployment. A migration that only adds is safe through all of it. One that
// removes, renames, narrows or rewrites is not, unless nothing still running uses the old shape.
//
// Static and conservative: it reads SQL, not intent. A migration it flags says which it is, in a comment:
//   -- live-safe: <why the version already live keeps working>
//   -- needs-live: <commit sha that stopped using the old shape>
// The second is checked: that commit must be on main and older than LIVE_WINDOW_DAYS.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** How long an old deployment can go on serving: Skew Protection's 12 hours (`src/lib/skew/skew.ts`), with room for the build. */
export const LIVE_WINDOW_DAYS = 1;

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
const literals = (s) => new Set([...s.matchAll(/'((?:[^']|'')*)'/g)].map((m) => m[1]));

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

/**
 * The CHECK last put on `name` by the migrations before this one, or null. A constraint is swapped by dropping and
 * re-adding it, so widening is only visible against the text it replaces.
 */
function previousCheck(name, earlier) {
  for (const sql of [...earlier].reverse()) {
    const found = splitStatements(sql).reverse().map((s) => new RegExp(String.raw`CONSTRAINT\s+"${name}"\s+CHECK\s*([\s\S]*)`, "i").exec(s.text)).find(Boolean);
    if (found) return firstGroup(found[1]);
  }
  return null;
}

/**
 * True when the new CHECK is the old one with more values in one list, and nothing else changed: the text is the same
 * once every quoted value is taken out, and every old value is still there.
 */
function widens(before, after) {
  const shape = (s) => s.replace(/'(?:[^']|'')*'/g, "?").replace(/\?(\s*,\s*\?)+/g, "?").replace(/\s+/g, "");
  const had = literals(before);
  const has = literals(after);
  return shape(before) === shape(after) && [...had].every((v) => has.has(v));
}

/** Every statement of `sql` that can break running code, as `{ statement, why }`. `earlier` is each prior migration's SQL, in order. */
export function breakingStatements(sql, earlier = []) {
  const statements = splitStatements(sql);
  const newTables = new Set();
  const newColumns = new Set();
  const triggers = new Set();
  const newFunctions = new Set();
  for (const { bare } of statements) {
    const table = new RegExp(String.raw`^CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?${NAME}`, "i").exec(bare);
    if (table) newTables.add(table[1]);
    const on = new RegExp(String.raw`^ALTER\s+TABLE\s+(?:ONLY\s+)?(?:IF\s+EXISTS\s+)?${NAME}`, "i").exec(bare);
    if (on) for (const m of bare.matchAll(/ADD\s+COLUMN\s+(?:IF\s+NOT\s+EXISTS\s+)?"?([A-Za-z0-9_]+)"?/gi)) newColumns.add(`${on[1]}.${m[1]}`);
    const trigger = /^CREATE\s+(?:OR\s+REPLACE\s+)?(?:CONSTRAINT\s+)?TRIGGER\s+"?([A-Za-z0-9_]+)"?/i.exec(bare);
    if (trigger) triggers.add(trigger[1]);
    const fn = new RegExp(String.raw`^CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+${NAME}`, "i").exec(bare);
    if (fn) newFunctions.add(fn[1]);
  }

  const out = [];
  for (const { text, bare } of statements) {
    const flag = (why) => out.push({ statement: text.replace(/\s+/g, " ").slice(0, 140), why });
    const target = (re) => new RegExp(re, "i").exec(bare)?.[1];

    // The body runs now, and this check does not read PL/pgSQL.
    if (/^DO\b/i.test(bare)) { flag("runs a DO block, which this check cannot read"); continue; }

    const dml = target(String.raw`^(?:WITH\b[\s\S]*?\b)?(?:DELETE\s+FROM|UPDATE|TRUNCATE(?:\s+TABLE)?)\s+(?:ONLY\s+)?${NAME}`);
    if (dml && !/^(INSERT|CREATE|ALTER)\b/i.test(bare)) {
      const sets = /\bSET\s+([\s\S]*?)(?:\bFROM\b|\bWHERE\b|$)/i.exec(bare)?.[1] ?? "";
      const written = [...sets.matchAll(/(?:^|,)\s*"?([A-Za-z0-9_]+)"?\s*=/g)].map((m) => m[1]);
      const backfill = /\bUPDATE\b/i.test(bare) && written.length > 0 && written.every((c) => newColumns.has(`${dml}.${c}`));
      if (!newTables.has(dml) && !backfill) flag(`changes or removes rows of "${dml}" that running code reads`);
      continue;
    }

    const dropped = /^DROP\s+(TABLE|VIEW|MATERIALIZED\s+VIEW|TYPE|SCHEMA|SEQUENCE)\b/i.exec(bare);
    if (dropped) { flag(`drops a ${dropped[1].toLowerCase()}`); continue; }
    const fn = target(String.raw`^DROP\s+FUNCTION\s+(?:IF\s+EXISTS\s+)?${NAME}`);
    if (fn) { if (!newFunctions.has(fn)) flag("drops a function"); continue; }
    const trigger = target(String.raw`^DROP\s+TRIGGER\s+(?:IF\s+EXISTS\s+)?"?([A-Za-z0-9_]+)"?`);
    if (trigger) { if (!triggers.has(trigger)) flag("drops a trigger it does not put back"); continue; }

    const unique = target(String.raw`^CREATE\s+UNIQUE\s+INDEX\b[\s\S]*?\bON\s+(?:ONLY\s+)?${NAME}`);
    if (unique) {
      const columns = [...(/\(([\s\S]*)\)/.exec(bare)?.[1] ?? "").matchAll(/"([^"]+)"/g)].map((m) => `${unique}.${m[1]}`);
      // A null never collides, so an index that takes in a column running code does not write refuses nothing of its.
      if (!newTables.has(unique) && !columns.some((c) => newColumns.has(c))) flag(`makes "${unique}" refuse rows it accepts today`);
      continue;
    }

    const table = target(String.raw`^ALTER\s+TABLE\s+(?:ONLY\s+)?(?:IF\s+EXISTS\s+)?${NAME}`);
    if (!table || newTables.has(table)) continue;
    if (/\bRENAME\b/i.test(bare)) flag("renames a table or column");
    if (/\bDROP\s+COLUMN\b/i.test(bare)) flag("drops a column");
    if (/\bSET\s+NOT\s+NULL\b/i.test(bare)) flag("refuses the nulls running code may write");
    if (/\bALTER\s+COLUMN\s+\S+\s+(?:SET\s+DATA\s+)?TYPE\b/i.test(bare)) flag("changes a column's type");
    if (/\bADD\s+COLUMN\b/i.test(bare) && /\bNOT\s+NULL\b/i.test(bare) && !/\bDEFAULT\b|\bGENERATED\b/i.test(bare)) flag("adds a required column running code does not fill");
    if (/\bDROP\s+CONSTRAINT\b[\s\S]*_pk(?:ey)?"/i.test(bare)) flag("drops a primary key, which running code's upserts name");
    const added = /\bADD\s+CONSTRAINT\s+"([^"]+)"\s+(CHECK|UNIQUE|PRIMARY\s+KEY|FOREIGN\s+KEY)\b\s*([\s\S]*)/i.exec(bare);
    if (!added) continue;
    const [, name, kind, body] = added;
    if (/^CHECK$/i.test(kind)) {
      const before = previousCheck(name, earlier);
      const columns = [...body.matchAll(/"([A-Za-z0-9_]+)"\."([A-Za-z0-9_]+)"/g)].map((m) => `${m[1]}.${m[2]}`);
      const onNewColumns = columns.length > 0 && columns.every((c) => newColumns.has(c));
      if (!onNewColumns && !(before && widens(before, firstGroup(body)))) flag(`"${name}" may refuse a value running code writes`);
    } else {
      const columns = [.../\(([^)]*)\)/.exec(body)?.[1].matchAll(/"([^"]+)"/g) ?? []].map((m) => `${table}.${m[1]}`);
      if (!(columns.length > 0 && columns.every((c) => newColumns.has(c)))) flag(`"${name}" may refuse a row running code writes`);
    }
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
        problems.push(`${file}: needs-live ${note.needs} reached main ${age.toFixed(1)} days ago. A tab can stay on the version before it for hours, so this waits until ${LIVE_WINDOW_DAYS} day has passed`);
      }
      continue;
    }
    if (note?.safe) continue;
    for (const b of breaking) problems.push(`${file}: ${b.why}\n    ${b.statement}`);
  }
  return problems;
}
