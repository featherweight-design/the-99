// Guard for the copy editor's opaque `{hN}` slots. A computed hole (`${...}`) the sheet cannot express becomes `{hN}`,
// and the editor shows it as one token. That is fine for a count or a name, never for words: the editor would hide a
// phrase from the copywriter. The one shape that is always avoidable is a ternary whose two branches say the same text,
// the second only restating the subject the condition already named (`n === '1' ? '1 left' : `${n} left``). It carries
// no real branch, so the text belongs inline in the template. The words of a real plural or branch hole are
// rows of their own (`hiddenHoles`; docs/agents/copy-sheet.md).
import ts from "typescript";
import { isCopyText, type CopyRow } from "./walk.mjs";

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

/** Where in a hole's source a phrase starts: a string or template a reader would see words of, never a code or a format option. */
function phrases(src: string): number[] {
  const e = parse(src);
  const out: number[] = [];
  const visit = (n: ts.Node) => {
    if (ts.isStringLiteralLike(n) && isCopyText(n.text) && n.text !== "en-US") out.push(n.getStart());
    if (ts.isTemplateExpression(n) && /\p{L}{2}/u.test(n.head.text + n.templateSpans.map((s) => s.literal.text).join(""))) out.push(n.getStart());
    ts.forEachChild(n, visit);
  };
  if (e) visit(e);
  return out.map((at) => at - 1); // `parse` wraps the source in one parenthesis
}

/**
 * Holes holding a phrase with no row of its own, as `key: hN = source`. The second pass (`walk.mts` `innerRows`) gives every
 * phrase in a hole its own row, so there should be none: one listed here is a shape that pass misses, and its words are
 * ones the editor cannot reach.
 */
export function hiddenHoles(rows: readonly CopyRow[]): string[] {
  const starts = new Set(rows.map((r) => `${r.file}:${r.start}`));
  const out: string[] = [];
  for (const r of rows) for (const [name, src] of Object.entries(r.holes)) {
    const at = r.holeSpans?.[name]?.start;
    if (at === undefined || phrases(src).every((p) => starts.has(`${r.file}:${at + p}`))) continue;
    out.push(`${r.key}: ${name} = ${src.replace(/\s+/g, " ")}`);
  }
  return out;
}
