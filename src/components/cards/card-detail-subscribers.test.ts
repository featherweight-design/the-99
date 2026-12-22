import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * No surface behind the card modal subscribes to every swipe. `useCardDetail` and `useCardDetailIfAny` hand out the whole
 * value, which changes on each page (the card on screen, the read in flight), so a component that calls either re-renders
 * on every swipe. A set page did, all 462 of Reality Fracture's cells, in the middle of the page's slide: the pause Hugh saw
 * (2026-12-22). A surface reads `useCardDetailActions` (or `useCardDetailActionsIfAny`) for what it calls and
 * `useCardDetailSelect` (or `useCardDetailSelectIfAny`) for the one slice it draws.
 *
 * Tests may still call the whole hooks: a harness that drives the provider reads it all.
 */

const SRC = join(process.cwd(), "src");
/** Where the whole hooks are defined and re-exported. */
const HOME = new Set(["components/cards/card-detail-context.tsx", "components/cards/card-detail-provider.tsx"]);
export const WHOLE_CALL = /\buseCardDetail(?:IfAny)?\s*\(/g;
/** The same value read another way: the hook under another name, or the context itself. */
const WHOLE_OTHER = /\buseCardDetail(?:IfAny)?\s+as\b|\b(?:useContext|use)\(\s*CardDetailContext\s*\)/;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.tsx?$/.test(path) && !/\.test\.tsx?$/.test(path) ? [path] : [];
  });
}

describe("card detail subscribers", () => {
  it("finds a call of either whole hook, and nothing else", () => {
    expect("const d = useCardDetail();".match(WHOLE_CALL)).toHaveLength(1);
    expect("useCardDetailIfAny ()?.open".match(WHOLE_CALL)).toHaveLength(1);
    expect("useCardDetailActions(); useCardDetailSelect((s) => s.openOracleId); useCardDetailActionsIfAny();".match(WHOLE_CALL)).toBeNull();
    expect(WHOLE_OTHER.test("import { useCardDetail as detail } from")).toBe(true);
    expect(WHOLE_OTHER.test("const v = use(CardDetailContext);")).toBe(true);
    expect(WHOLE_OTHER.test("useContext(CardDetailActionsContext)")).toBe(false);
  });

  it("no surface outside the provider calls useCardDetail or useCardDetailIfAny", () => {
    const offenders = files(SRC)
      .filter((path) => !HOME.has(relative(SRC, path)))
      .flatMap((path) => {
        const text = readFileSync(path, "utf8");
        return text.split("\n").flatMap((line, i) => {
          // A comment that names the hook is not a call.
          const code = line.replace(/(^|\s)\/\/.*$/, "$1").replace(/^\s*\*.*$/, "").replace(/\/\*.*?\*\//g, "");
          return new RegExp(WHOLE_CALL.source).test(code) || WHOLE_OTHER.test(code) ? [`${relative(SRC, path)}:${i + 1}`] : [];
        });
      });
    expect(offenders).toEqual([]);
  });
});
