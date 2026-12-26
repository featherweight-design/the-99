// The copy sheet: `exportSheet` lists every row of every module in src/lib/copy as CSV; `applySheet` reads the edited CSV
// back and returns the source of each file that changed. Nothing here touches git or the filesystem beyond reading the
// copy folder, so both scripts (and the PR 2 wrapper) share one tested core.
import { readdirSync, readFileSync } from "node:fs";
import { join, sep } from "node:path";
import ts from "typescript";
import { parseCsv, toCsv } from "./csv.mjs";
import { problems } from "../../../src/lib/copy-editor/validate";
import { copyRows, type CopyRow } from "./walk.mjs";

export const COPY_DIR = "src/lib/copy";
export const HEADER = ["key", "file", "kind", "current text", "placeholders", "context (read only)", "new text"] as const;

export function readCopyRows(root: string): CopyRow[] {
  // `legal/` holds the privacy and terms pages.
  const files = readdirSync(join(root, COPY_DIR), { recursive: true, encoding: "utf8" })
    .map((f) => f.split(sep).join("/"))
    .filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"))
    .sort();
  return files.flatMap((f) => copyRows(`${COPY_DIR}/${f}`, readFileSync(join(root, COPY_DIR, f), "utf8")));
}

/** The sheet's `kind` column: what a reader may do with the row. */
export const kindOf = (r: CopyRow): "text" | "branch" | "edit in code" => (r.readOnly ? "edit in code" : r.context.includes(" when ") ? "branch" : "text");

export function exportSheet(root: string): { csv: string; editable: number; readOnly: number; branches: number } {
  const rows = readCopyRows(root);
  const body = rows.map((r) => [r.key, r.file.replace(`${COPY_DIR}/`, ""), kindOf(r), r.text, r.fills.map((p) => `{${p}}`).join(" "), r.context, ""]);
  return {
    csv: toCsv([[...HEADER], ...body]),
    editable: rows.filter((r) => !r.readOnly).length,
    readOnly: rows.filter((r) => r.readOnly).length,
    branches: rows.filter((r) => !r.readOnly && r.context.includes(" when ")).length,
  };
}

/** A paragraph break is written `\n\n`, never as a line break in the source: a quoted string cannot hold one. */
const escapeFor = (q: CopyRow["quote"], s: string) => s.replace(/\\/g, "\\\\").replace(new RegExp(q === "`" ? "[`]|\\$\\{" : q, "g"), (m) => `\\${m}`).replace(/\n/g, "\\n");

type RowEdit = { row: CopyRow; next: string };

/** The source of `[start, end)` with every edit inside it made. An edit inside another's computed hole is made within that hole. */
function renderSpan(src: string, start: number, end: number, edits: readonly RowEdit[]): string {
  const inside = edits.filter((e) => start <= e.row.start && e.row.end <= end);
  const outer = inside.filter((e) => !inside.some((o) => o !== e && o.row.start <= e.row.start && e.row.end <= o.row.end)).sort((a, b) => a.row.start - b.row.start);
  let out = "";
  let at = start;
  for (const e of outer) {
    out += src.slice(at, e.row.start) + render(e, src, inside.filter((o) => o !== e));
    at = e.row.end;
  }
  return out + src.slice(at, end);
}

/** The keys of the edits inside a hole that `e`'s new text no longer uses. */
function droppedBy(e: RowEdit, list: readonly RowEdit[]): string[] {
  const lost = Object.entries(e.row.holeSpans ?? {}).filter(([name]) => !e.next.includes(`{${name}}`)).map(([, span]) => span);
  return list.filter((o) => lost.some((s) => s.start <= o.row.start && o.row.end <= s.end)).map((o) => o.row.key);
}

/** The source that replaces a node: the literal or template, quotes kept. */
function render({ row, next }: RowEdit, src: string, others: readonly RowEdit[]): string {
  // A plain string that gains a fill-in (only one its function passes; `problems` refused any other) becomes a template.
  // One that already holds a slot its caller fills (`{email}`) stays a string.
  const template = row.isTemplate || (row.placeholders.length === 0 && /\{[^{}]+\}/.test(next));
  const hole = (name: string) => {
    const span = row.holeSpans?.[name];
    return span ? renderSpan(src, span.start, span.end, others) : (row.holes[name] ?? name);
  };
  const text = template ? escapeFor("`", next).replace(/\{([^{}]+)\}/g, (_, name: string) => `\${${hole(name)}}`) : escapeFor(row.quote, next);
  return template ? `\`${text}\`` : `${row.quote}${text}${row.quote}`;
}

export type Change = { key: string; from: string; to: string };
export type Applied = { files: Map<string, string>; changes: Change[] };

/** Applies every changed row, or throws one error naming every bad row (nothing is applied on any failure). */
export function applySheet(csv: string, root: string): Applied {
  const table = parseCsv(csv);
  const head = table[0] ?? [];
  if (HEADER.some((h, i) => head[i] !== h)) throw new Error(`the sheet's header is not the exported one (${HEADER.join(", ")})`);
  const rows = new Map(readCopyRows(root).map((r) => [r.key, r]));
  const errors: string[] = [];
  const edits = new Map<string, RowEdit[]>();
  const changes: Change[] = [];
  const seen = new Set<string>();
  table.slice(1).forEach((cells, i) => {
    const line = i + 2;
    if (cells.every((c) => c === "")) return;
    const [key, , , current, , , next = ""] = cells;
    if (seen.has(key)) return void errors.push(`row ${line}: the key ${key} appears twice`);
    seen.add(key);
    if (next === "") return;
    const row = rows.get(key);
    if (!row) return void errors.push(`row ${line}: ${key} is not in the copy files (the sheet is from an older export)`);
    if (current !== row.text) return void errors.push(`row ${line}: ${key} changed in the code since this sheet was exported (sheet: "${current}", code: "${row.text}"); export again`);
    if (next === row.text) return;
    const bad = problems(row, next);
    if (bad.length) return void errors.push(`row ${line}: ${key}: ${bad.join("; ")}`);
    edits.set(row.file, [...(edits.get(row.file) ?? []), { row, next }]);
    changes.push({ key, from: row.text, to: next });
  });
  if (errors.length) throw new Error(`${errors.length} bad row${errors.length === 1 ? "" : "s"}, nothing applied:\n${errors.join("\n")}`);
  // An edit inside a hole goes with the hole when the line's own edit takes that hole out: it is not a change that was made.
  const gone = new Set([...edits.values()].flatMap((list) => list.flatMap((e) => droppedBy(e, list))));
  const files = new Map<string, string>();
  for (const [file, list] of edits) {
    const before = readFileSync(join(root, file), "utf8");
    const src = renderSpan(before, 0, before.length, list);
    const syntax = ts.transpileModule(src, { reportDiagnostics: true, fileName: file, compilerOptions: { target: ts.ScriptTarget.Latest } }).diagnostics ?? [];
    if (syntax.length) throw new Error(`${file}: the edit left invalid source (${ts.flattenDiagnosticMessageText(syntax[0].messageText, " ")}); nothing applied`);
    files.set(file, src);
  }
  return { files, changes: changes.filter((c) => !gone.has(c.key)) };
}
