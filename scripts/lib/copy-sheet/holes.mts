// Guard for the copy editor's opaque `{hN}` slots. A computed hole (`${...}`) the sheet cannot express becomes `{hN}`,
// and the editor shows it as one token. That is fine for a count or a name, never for words: the editor would hide a
// phrase from the copywriter. The one shape that is always avoidable is a ternary whose two branches say the same text,
// the second only restating the subject the condition already named (`n === '1' ? '1 left' : `${n} left``). It carries
// no real branch, so the text belongs inline in the template. Real plural or branch holes are a separate, ratcheted
// backlog (docs/agents/copy-sheet.md).
import ts from "typescript";
import type { CopyRow } from "./walk.mjs";

const parse = (expr: string): ts.Expression | null => {
  const sf = ts.createSourceFile("hole.ts", `(${expr});`, ts.ScriptTarget.Latest, true);
  const st = sf.statements[0];
  if (!st || !ts.isExpressionStatement(st)) return null;
  let e: ts.Expression = st.expression;
  while (ts.isParenthesizedExpression(e)) e = e.expression;
  return e;
};

/** A branch as text with `subject` swapped for its literal, or null when it is not plain text. */
function flatten(n: ts.Expression, subject: string, literal: string, sf: ts.SourceFile): string | null {
  if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) return n.text;
  if (!ts.isTemplateExpression(n)) return null;
  let out = n.head.text;
  for (const span of n.templateSpans) {
    const src = span.expression.getText(sf);
    out += (src === subject ? literal : `\${${src}}`) + span.literal.text;
  }
  return out;
}

/** True when the hole is `subject === 'lit' ? A : B` and A and B read the same once the subject is the literal. */
export function isRedundantBranch(hole: string): boolean {
  const e = parse(hole);
  if (!e || !ts.isConditionalExpression(e)) return false;
  const c = e.condition;
  if (!ts.isBinaryExpression(c)) return false;
  const op = c.operatorToken.kind;
  if (op !== ts.SyntaxKind.EqualsEqualsEqualsToken && op !== ts.SyntaxKind.EqualsEqualsToken) return false;
  const sf = e.getSourceFile();
  const [subject, lit] = ts.isStringLiteral(c.right) || ts.isNumericLiteral(c.right) ? [c.left.getText(sf), c.right.text] : [c.right.getText(sf), ts.isStringLiteral(c.left) || ts.isNumericLiteral(c.left) ? c.left.text : ""];
  if (!lit) return false;
  const a = flatten(e.whenTrue, subject, lit, sf);
  const b = flatten(e.whenFalse, subject, lit, sf);
  return a !== null && b !== null && a === b && /[A-Za-z]/.test(a);
}

/** Rows holding a redundant-branch hole: `key: hN = source`. */
export function redundantBranchHoles(rows: readonly CopyRow[]): string[] {
  const out: string[] = [];
  for (const r of rows) for (const [name, src] of Object.entries(r.holes)) if (isRedundantBranch(src)) out.push(`${r.key}: ${name} = ${src.replace(/\s+/g, " ")}`);
  return out;
}

/** A hole whose source holds a string or template with a letter in it: words the editor shows as one `{hN}` token. */
export const hasWords = (src: string): boolean => /["'`][^"'`]*[A-Za-z][^"'`]*["'`]/.test(src);

/** Every word-bearing computed hole, as `key: hN = source`. */
export function wordHoles(rows: readonly CopyRow[]): string[] {
  const out: string[] = [];
  for (const r of rows) for (const [name, src] of Object.entries(r.holes)) if (hasWords(src)) out.push(`${r.key}: ${name} = ${src.replace(/\s+/g, " ")}`);
  return out;
}

/**
 * Ratchet on the word-bearing holes left: real plurals (`n === 1 ? "card" : "cards"`, `plural(...)`), optional clauses
 * and nested templates, which a copywriter sees as `{hN}`. Measured 2026-11-28 at 594, then 593 once the deck toolbar's kept-count line (auto.keptNote) was removed. The count may only
 * fall: lowering it is a one-line edit here when a PR splits some into named keys. A new hole that hides words is a new
 * leaf shape to split instead (two keys, or the text inline).
 */
export const WORD_HOLE_BASELINE = 593;
