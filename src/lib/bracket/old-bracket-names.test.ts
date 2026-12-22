// The app names the brackets only by Wizards' Dec 14, 2026 names (Exhibition, Battlecruiser, Clash, High-Power,
// Unlimited). The old ones (Core, Upgraded, Optimized) may appear only where a page is ABOUT the change: the rules
// history (`src/lib/copy/rules-history.ts`). Every string and JSX text in `src` is read, so a comment may still name an old
// bracket, and card or set names that happen to hold "Core" ("Core Set 2019", "Mendicant Core") pass: only "Core" in a
// bracket's shape fails ("Core", "2 · Core", "Exhibition or Core", "Core (2)").
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const SRC = join(__dirname, "..", "..");
/** Where the old names belong: the record of the change itself. */
const ALLOWED = [join("lib", "copy", "rules-history.ts")];

const OLD = /\b(?:Upgraded|Optimized)\b|^\s*Core\s*$|(?:·|\bor|\band|\bbracket\s+\d)\s+Core\b|\bCore\s+(?:or\b|\(\d|·)/;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "__fixtures__" || name === "node_modules" ? [] : files(path);
    return /\.tsx?$/.test(name) && !/\.(?:test|generated)\.tsx?$/.test(name) && !name.endsWith(".d.ts") ? [path] : [];
  });
}

/** Each string, template piece and JSX text in `source` that names an old bracket, as `line: text`. */
export function oldBracketNames(source: string, fileName = "x.tsx"): string[] {
  const sf = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true, fileName.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const hits: string[] = [];
  const visit = (n: ts.Node) => {
    if (
      ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateHead(n) || ts.isTemplateMiddle(n) ||
      ts.isTemplateTail(n) || ts.isJsxText(n)
    ) {
      const text = n.text;
      if (OLD.test(text)) hits.push(`${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}: ${text.trim().slice(0, 80)}`);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return hits;
}

describe("old bracket names", () => {
  it("finds an old name in a string, a template or JSX text, and leaves comments and card names alone", () => {
    expect(oldBracketNames('const a = "Bracket 3 · Upgraded";')).toHaveLength(1);
    expect(oldBracketNames("const a = `Declared ${x} Optimized`;")).toHaveLength(1);
    expect(oldBracketNames("const a = <p>Exhibition or Core</p>;")).toHaveLength(1);
    expect(oldBracketNames('const a = "Core";')).toHaveLength(1);
    expect(oldBracketNames('const a = "2 · Core";')).toHaveLength(1);
    expect(oldBracketNames('// at Upgraded\nconst a = "Clash";')).toEqual([]);
    expect(oldBracketNames('const a = ["Core Set 2019", "Mendicant Core, Guidelight", "Core strategy"];')).toEqual([]);
  });

  it("has no old bracket name in the app's strings outside the rules history", () => {
    const bad = files(SRC)
      .filter((f) => !ALLOWED.some((a) => relative(SRC, f).startsWith(a)))
      .flatMap((f) => {
        const source = readFileSync(f, "utf8");
        // Parse only a file whose raw text holds a candidate word: parsing all of src runs past CI's 5s under load.
        return /\b(?:Upgraded|Optimized|Core)\b/.test(source) ? oldBracketNames(source, f).map((hit) => `${relative(SRC, f)}:${hit}`) : [];
      });
    expect(bad).toEqual([]);
  }, 30_000);
});
