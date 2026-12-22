// Reads the copy modules as source and lists every user-facing string in them, each as one row with its position, so an
// edit lands in place (the file keeps its formatting, comments and code). A row is one text node: a string literal, a
// template with simple `${name}` holes, or one branch of a function leaf (`n === 1 ? "card" : "cards"` is two rows, each
// with the condition in its context). What a row cannot express is listed read-only ("edit in code"): templates with
// computed holes, function bodies that assemble text across statements, calls that carry text, computed keys. A second pass
// (`innerRows`) then gives a row to every shown string those left without one, so no word in a copy module is out of reach.
import ts from "typescript";

import type { CopyRow } from "../../../src/lib/copy-editor/validate";

export type { CopyRow };

const SIMPLE_HOLE = /^[A-Za-z_$][\w$]*(\.[A-Za-z_$][\w$]*)*$/;
/** A lowercase single token (`md`, `asc`, a route) is a code value that happens to live in a copy object, not copy. */
const CODE_TOKEN = /^([a-z0-9_.:/#@-]+|!?[A-Z][A-Z0-9]*_[A-Z0-9_]+)$/;

export function isCopyText(s: string): boolean {
  return /\p{L}/u.test(s) && !CODE_TOKEN.test(s);
}

const unwrap = (n: ts.Node): ts.Node => {
  let cur = n;
  while (ts.isParenthesizedExpression(cur) || ts.isAsExpression(cur) || ts.isSatisfiesExpression(cur) || ts.isNonNullExpression(cur)) cur = cur.expression;
  return cur;
};

const nameOf = (p: ts.PropertyName): string | null =>
  ts.isIdentifier(p) || ts.isStringLiteral(p) || ts.isNumericLiteral(p) || ts.isNoSubstitutionTemplateLiteral(p) ? p.text : null;

type Ctx = { file: string; sf: ts.SourceFile; rows: CopyRow[] };

/** A type that prints as itself in a template: `string`, `number`, a literal of either, or a union of those. */
function printsAsText(t: ts.TypeNode | undefined): boolean {
  if (!t) return false;
  if (ts.isParenthesizedTypeNode(t)) return printsAsText(t.type);
  if (t.kind === ts.SyntaxKind.StringKeyword || t.kind === ts.SyntaxKind.NumberKeyword) return true;
  if (ts.isLiteralTypeNode(t)) return ts.isStringLiteral(t.literal) || ts.isNumericLiteral(t.literal) || ts.isNoSubstitutionTemplateLiteral(t.literal);
  if (ts.isUnionTypeNode(t)) return t.types.every(printsAsText);
  return false;
}

/** The function's parameters a text may print: plain names whose declared type prints as text (`printsAsText`). */
export function textParams(fn: ts.SignatureDeclarationBase): string[] {
  return fn.parameters.filter((p) => ts.isIdentifier(p.name) && !p.dotDotDotToken && !p.questionToken && !p.initializer && printsAsText(p.type)).map((p) => (p.name as ts.Identifier).text);
}

function quoteOf(n: ts.Node, sf: ts.SourceFile): CopyRow["quote"] {
  const c = n.getText(sf)[0];
  return c === "'" ? "'" : c === "`" ? "`" : '"';
}

/**
 * Card names the about diagrams and landing examples draw are data, matched by where they sit, never by value. In an example's
 * rows only the middle cell is a name: the lead and the reason beside it are copy. Two diagrams name actions and games, not cards.
 */
export const DATA_ROW = /^(?!.*\.(?:credits|this-device)\.).*\.parts\[\d+\]\.name$|\.example\.rows\[\d+\]\[1\]$|\.moved\.cards\[\d+\]\.names\[/;
/** Values the code is typed and compared by, which only look like words: the rules record's kinds and lists, a diagram tile's status, colors and price state, the pip order, the card facts. */
const VALUE_ROW = /#RULES_CHANGES_LOG\[\d+\]\.(kind|moved\.cards\[\d+\]\.list)$|\.parts\[\d+\]\.(status|colors\[\d+\]|price\.state)$|#(PIP_ORDER|CARD_FACTS)\[\d+\]$/;

/** An address the code links to, not a sentence. */
const ADDRESS = /^(\/[a-z]|https?:)/;

function push(ctx: Ctx, key: string, n: ts.Node, row: Pick<CopyRow, "text" | "placeholders" | "context" | "readOnly"> & { isTemplate: boolean; holes?: Record<string, string>; holeSpans?: CopyRow["holeSpans"]; inner?: true }, params: readonly string[] = []) {
  if (VALUE_ROW.test(key) || ADDRESS.test(row.text)) return;
  if (!row.readOnly && DATA_ROW.test(key)) row = { ...row, readOnly: "edit in code: data, not copy (a card name)" };
  const fills = row.readOnly ? [] : [...new Set([...row.placeholders, ...params])];
  ctx.rows.push({ key, file: ctx.file, holes: {}, ...row, fills, start: n.getStart(ctx.sf), end: n.getEnd(), quote: quoteOf(n, ctx.sf) });
}

/** A text node: a string, or a template whose holes are all plain names. Anything else under it is read-only. */
function textNode(ctx: Ctx, key: string, n: ts.Node, context: string, force = false, params: readonly string[] = []): boolean {
  if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) {
    if (!force && !isCopyText(n.text)) return true;
    // A plain string may hold a slot its caller fills (`{email}`): it stays a plain string on write (`render`).
    push(ctx, key, n, { text: n.text, placeholders: [...n.text.matchAll(/\{([^{}]+)\}/g)].map((m) => m[1]), context, readOnly: "", isTemplate: false }, params);
    return true;
  }
  if (ts.isTemplateExpression(n)) {
    const names: string[] = [];
    const holes: Record<string, string> = {};
    const holeSpans: Record<string, { start: number; end: number }> = {};
    let text = n.head.text;
    for (const span of n.templateSpans) {
      const expr = span.expression.getText(ctx.sf);
      let name = expr;
      if (!SIMPLE_HOLE.test(expr)) {
        name = `h${Object.keys(holes).length + 1}`;
        holes[name] = expr;
        holeSpans[name] = { start: span.expression.getStart(ctx.sf), end: span.expression.getEnd() };
      }
      names.push(name);
      text += `{${name}}${span.literal.text}`;
    }
    const note = Object.entries(holes).map(([k, v]) => `${k} = ${v.replace(/\s+/g, " ")}`).join("; ");
    push(ctx, key, n, { text, placeholders: names, context: [context, note].filter(Boolean).join(" | "), readOnly: "", isTemplate: true, holes, holeSpans }, params);
    return true;
  }
  return false;
}

function readOnly(ctx: Ctx, key: string, n: ts.Node, why: string, context: string) {
  const text = n.getText(ctx.sf).replace(/\s+/g, " ");
  push(ctx, key, n, { text: text.length > 160 ? `${text.slice(0, 157)}...` : text, placeholders: [], context, readOnly: `edit in code: ${why}`, isTemplate: false });
}

/** The text nodes a function leaf can return, each with the condition that picks it. */
function fnTexts(ctx: Ctx, n0: ts.Node, cond: string[], out: { node: ts.Node; cond: string[] }[], bad: { why: string | null }) {
  const n = unwrap(n0);
  if (ts.isConditionalExpression(n)) {
    const c = n.condition.getText(ctx.sf);
    fnTexts(ctx, n.whenTrue, [...cond, c], out, bad);
    fnTexts(ctx, n.whenFalse, [...cond, `not (${c})`], out, bad);
  } else if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateExpression(n)) out.push({ node: n, cond });
  else if (ts.isBlock(n)) {
    const last = n.statements[n.statements.length - 1];
    const others = n.statements.slice(0, -1);
    if (!last || !ts.isReturnStatement(last) || !last.expression) bad.why = "the function body is not a single return";
    else if (others.some((s) => !ts.isVariableStatement(s))) bad.why = "the function body does more than return text";
    else fnTexts(ctx, last.expression, cond, out, bad);
  } else if (ts.isObjectLiteralExpression(n)) {
    for (const p of n.properties) if (ts.isPropertyAssignment(p)) fnTexts(ctx, p.initializer, cond, out, bad);
  } else if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === "plural") {
    // plural(n, "card", "cards"): the two words are the copy, the count is code.
    n.arguments.slice(1).forEach((a, i) => fnTexts(ctx, a, [...cond, `the ${i === 0 ? "singular" : "plural"} form`], out, bad));
  } else if (ts.isArrayLiteralExpression(n)) n.elements.forEach((e) => fnTexts(ctx, e, cond, out, bad));
  else if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    fnTexts(ctx, n.left, cond, out, bad);
    fnTexts(ctx, n.right, cond, out, bad);
  } else if (ts.isCallExpression(n) && n.arguments.some((a) => ts.isStringLiteralLike(a) && isCopyText(a.text))) bad.why = "the text is assembled by code, not written out";
  // A value that is not written text (a name, a call on arguments) is data the function passes through: no row, no failure.
}

function fnLeaf(ctx: Ctx, key: string, fn: ts.ArrowFunction | ts.FunctionExpression) {
  const args = `(${fn.parameters.map((p) => p.name.getText(ctx.sf)).join(", ")})`;
  const out: { node: ts.Node; cond: string[] }[] = [];
  const bad = { why: null as string | null };
  fnTexts(ctx, fn.body, [], out, bad);
  // A body that hides text in a block with locals, or calls a helper, is read-only as a whole.
  if (bad.why) return readOnly(ctx, key, fn, bad.why, args);
  if (out.length === 0) return; // passes data through (a name, a call with no written text): nothing to edit
  const several = out.length > 1;
  out.forEach((o, i) => {
    const context = `${args}${o.cond.length ? ` when ${o.cond.join(" and ")}` : ""}`;
    // A function leaf returns text the reader sees, so even a single lowercase word ("card") is copy there.
    textNode(ctx, several ? `${key}#t${i + 1}` : key, o.node, context, true, textParams(fn));
  });
}

function leaf(ctx: Ctx, key: string, n0: ts.Node) {
  const n = unwrap(n0);
  if (textNode(ctx, key, n, "")) return;
  if (ts.isArrowFunction(n) || ts.isFunctionExpression(n)) return /[.[]/.test(key.split("#")[1] ?? "") ? fnLeaf(ctx, key, n) : undefined;
  if (ts.isObjectLiteralExpression(n)) {
    for (const p of n.properties) {
      if (ts.isSpreadAssignment(p)) continue;
      if (!ts.isPropertyAssignment(p) && !ts.isShorthandPropertyAssignment(p) && !ts.isMethodDeclaration(p)) continue;
      const name = nameOf(p.name);
      if (name === null) {
        if (ts.isPropertyAssignment(p) && ((ts.isStringLiteralLike(unwrap(p.initializer)) && isCopyText((unwrap(p.initializer) as ts.StringLiteralLike).text)) || ts.isTemplateExpression(unwrap(p.initializer)))) readOnly(ctx, `${key}.<computed>`, p, "a computed key", "");
        continue;
      }
      if (ts.isPropertyAssignment(p)) leaf(ctx, key ? `${key}.${name}` : name, p.initializer);
    }
    return;
  }
  if (ts.isArrayLiteralExpression(n)) {
    n.elements.forEach((e, i) => leaf(ctx, `${key}[${i}]`, e));
    return;
  }
  // A call (`plural(n, "card", "cards")`, `parts(...)`) that carries written-out text is listed, read-only.
  if (ts.isCallExpression(n) && n.arguments.some((a) => ts.isStringLiteralLike(a) && isCopyText(a.text))) readOnly(ctx, key, n, "a helper call carries the text", "");
}

/** Property names whose lowercase value is a code value (an id, a style, a glyph name), never a word on screen. */
const CODE_NAME = /^(id|code|kind|icon|glyph|image|source|flag|tone|part|region|screen|view|area|lead|state|dot|announcedWith)$|Key$/;
/** Values that are options of a date format or a sort direction wherever they sit. */
const CODE_VALUE = /^(numeric|short|long|narrow|asc|desc|en-US|WUBRG)$/;
/** Calls whose string arguments steer code: formatting, matching, lookups. */
const CODE_CALL = /(^|\.)(toLocale\w*|toFixed|DateTimeFormat|NumberFormat|PluralRules|split|replace|replaceAll|includes|startsWith|endsWith|test|match|indexOf|padStart|padEnd|get|has|\w*[sS]priteBackground|RegExp|Error)$/;
/** One lowercase word, which is a label ("optional") or a code value ("md"): only where it sits can tell. */
const LOWER_WORD = /^[a-z]+(-[a-z]+)*:?$/;

/** Whether a string the first pass gave no row is text a reader sees, told by where it sits. */
function shownText(n: ts.StringLiteralLike | ts.TemplateExpression, inFunction: boolean, file: string): boolean {
  const p = n.parent;
  if (ts.isPropertyAssignment(p) && p.name === n) return false;
  if (ts.isLiteralTypeNode(p) || ts.isCaseClause(p) || ts.isElementAccessExpression(p) || ts.isImportDeclaration(p) || ts.isExportDeclaration(p)) return false;
  // `"typal:".length` counts a prefix; a parameter's default is one of its values.
  if ((ts.isPropertyAccessExpression(p) && p.name.text === "length") || ts.isParameter(p)) return false;
  if (ADDRESS.test(ts.isTemplateExpression(n) ? n.head.text : n.text)) return false;
  if (ts.isBinaryExpression(p) && ![ts.SyntaxKind.PlusToken, ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.BarBarToken, ts.SyntaxKind.AmpersandAmpersandToken].includes(p.operatorToken.kind)) return false;
  for (let a: ts.Node | undefined = p; a && !ts.isStatement(a); a = a.parent) {
    if (ts.isTemplateSpan(a)) break; // the call around the whole template, if any, was judged with it
    if ((ts.isCallExpression(a) || ts.isNewExpression(a)) && CODE_CALL.test(a.expression.getText())) return false;
  }
  if (ts.isTemplateExpression(n)) return /\p{L}/u.test(n.head.text + n.templateSpans.map((s) => s.literal.text).join(""));
  if (!/\p{L}/u.test(n.text) || CODE_VALUE.test(n.text)) return false;
  if (isCopyText(n.text)) return true;
  if (!LOWER_WORD.test(n.text)) return false;
  // One word handed to a helper is a value it switches on, but for the plural helpers.
  if (ts.isCallExpression(p) && !/^(plural|count|n)$/.test(p.expression.getText())) return false;
  if (inFunction) return true;
  return ts.isPropertyAssignment(p) && !CODE_NAME.test(nameOf(p.name) ?? "") && !/\/about[\w-]*\.ts$/.test(file);
}

/** The condition that picks a node inside its leaf, outermost first, in the words the first pass uses. */
function conditions(ctx: Ctx, n: ts.Node, top: ts.Node): string[] {
  const out: string[] = [];
  for (let c = n; c !== top && c.parent; c = c.parent) {
    const p = c.parent;
    if (ts.isConditionalExpression(p) && c !== p.condition) out.unshift(c === p.whenTrue ? p.condition.getText(ctx.sf) : `not (${p.condition.getText(ctx.sf)})`);
    else if (ts.isIfStatement(p) && c !== p.expression) out.unshift(c === p.thenStatement ? p.expression.getText(ctx.sf) : `not (${p.expression.getText(ctx.sf)})`);
    else if (ts.isCaseClause(p) && c !== p.expression) out.unshift(`${p.parent.parent.expression.getText(ctx.sf)} === ${p.expression.getText(ctx.sf)}`);
    else if (ts.isCallExpression(p) && ts.isIdentifier(p.expression) && /^(plural|count)$/.test(p.expression.text) && p.arguments.indexOf(c as ts.Expression) > 0) out.unshift(`the ${p.arguments.indexOf(c as ts.Expression) === 1 ? "singular" : "plural"} form`);
  }
  return out;
}

/**
 * The second pass: every string a reader sees that the first pass gave no row. A word inside a computed hole
 * (`${n === 1 ? "card" : "cards"}`), a phrase held in a local, a function with several returns, a module's own
 * constant or helper, a one-word lowercase label. Each joins its leaf's key as the next `#t<n>`, after the first pass's rows, so no
 * existing key moves. A leaf the first pass listed read-only gives way to the rows found inside it.
 */
function innerRows(ctx: Ctx) {
  const first = ctx.rows;
  const spans = new Map(first.filter((r) => !r.readOnly).map((r) => [r.start, r]));
  const data = new Set(first.filter((r) => DATA_ROW.test(r.key)).map((r) => r.start));
  const next = new Map<string, number>();
  const base = (key: string) => key.replace(/#t\d+$/, "");
  for (const r of first) if (!r.readOnly) next.set(base(r.key), (next.get(base(r.key)) ?? 0) + 1);

  const visit = (n: ts.Node, key: string, top: ts.Node, fn: ts.SignatureDeclarationBase | null, part: boolean) => {
    if (VALUE_ROW.test(key)) return;
    if (ts.isTypeNode(n) || ts.isInterfaceDeclaration(n) || ts.isTypeAliasDeclaration(n) || ts.isImportDeclaration(n)) return;
    if ((ts.isStringLiteralLike(n) || ts.isTemplateExpression(n)) && !data.has(n.getStart(ctx.sf)) && !spans.has(n.getStart(ctx.sf)) && shownText(n, fn !== null, ctx.file)) {
      const count = (next.get(key) ?? 0) + 1;
      next.set(key, count);
      const args = fn ? `(${fn.parameters.map((p) => p.name.getText(ctx.sf)).join(", ")})` : "";
      const cond = conditions(ctx, n, top);
      const hole = first.flatMap((r) => Object.entries(r.holeSpans ?? {})).find(([, s]) => s.start <= n.getStart(ctx.sf) && n.getEnd() <= s.end)?.[0];
      const when = [...(hole ? [`inside {${hole}}`] : []), ...cond].join(" and ");
      textNode(ctx, count === 1 ? key : `${key}#t${count}`, n, `${args}${when ? ` when ${when}` : ""}`.trim(), true, fn ? textParams(fn) : []);
      const row = ctx.rows[ctx.rows.length - 1];
      row.inner = true;
      if (part || hole) row.part = true;
    }
    if (ts.isPropertyAssignment(n)) {
      const name = nameOf(n.name);
      // Inside a function the leaf is the function's: an object it builds is not a path a reader of the key could follow.
      const own = fn === null && name !== null;
      visit(n.initializer, own ? `${key}.${name}` : key, own ? n.initializer : top, fn, part);
      return;
    }
    if (ts.isArrayLiteralExpression(n) && fn === null) return n.elements.forEach((e, i) => visit(e, `${key}[${i}]`, e, fn, part));
    const inner = ts.isArrowFunction(n) || ts.isFunctionExpression(n) || ts.isFunctionDeclaration(n) ? (fn ?? n) : fn;
    ts.forEachChild(n, (c) => visit(c, key, top, inner, part || (fn !== null && ts.isVariableDeclaration(n))));
  };
  for (const st of ctx.sf.statements) {
    const exported = ts.canHaveModifiers(st) && (ts.getModifiers(st)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword) ?? false);
    if (ts.isVariableStatement(st)) {
      for (const d of st.declarationList.declarations) if (ts.isIdentifier(d.name) && d.initializer) visit(d.initializer, `${ctx.file}#${d.name.text}`, d.initializer, null, !exported);
    } else if (ts.isFunctionDeclaration(st) && st.name && st.body) visit(st, `${ctx.file}#${st.name.text}`, st, null, !exported);
  }
  // What the first pass could not take apart is now rows of its own, or holds no words at all.
  ctx.rows = ctx.rows.filter((r) => !r.readOnly || DATA_ROW.test(r.key));
}

/** Every copy row in one module's source. `file` is the repo-relative path that prefixes each key. */
export function copyRows(file: string, source: string): CopyRow[] {
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const ctx: Ctx = { file, sf, rows: [] };
  for (const st of sf.statements) {
    if (!ts.isVariableStatement(st) || !st.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) continue;
    for (const d of st.declarationList.declarations) {
      if (ts.isIdentifier(d.name) && d.initializer) leaf(ctx, `${file}#${d.name.text}`, d.initializer);
    }
  }
  innerRows(ctx);
  return ctx.rows;
}
