import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { findings, MODELS_IN_USE, type Listed, type Use } from "./model-watch.mts";

const NOW = new Date("2027-01-04T14:41:00Z");
const m = (id: string, line: string | null, created: string, over: Partial<Listed> = {}): Listed => ({
  id, display_name: id, line, created_at: `${created}T00:00:00Z`, lifecycle: "active", retires_at: null, ...over,
});
const OLD = m("s-1", "sonnet", "2026-09-01");
const NEW = m("s-2", "sonnet", "2026-12-20");
const uses: Use[] = [{ tool: "Alpha", model: "s-1" }, { tool: "Beta", model: "s-2" }];
const titles = (list: Listed[], u = uses) => findings(list, u, NOW).map((f) => f.title);

describe("findings", () => {
  it("reports the newest model of a line once, naming only the tools behind it", () => {
    const got = findings([OLD, m("s-1b", "sonnet", "2026-10-01"), NEW], uses, NOW);
    expect(got.map((f) => f.title)).toEqual(["New AI model: s-2"]);
    expect(got[0].body).toContain("Alpha");
    expect(got[0].body).not.toContain("Beta");
  });
  it("says nothing when every tool is on the newest, or a line nobody uses gets a model", () => {
    expect(titles([NEW, m("o-9", "opus", "2027-01-01")], [uses[1]])).toEqual([]);
  });
  it("reports a line it has never seen, only while it is new", () => {
    expect(titles([NEW, m("x-1", "novel", "2026-12-30"), m("y-1", null, "2026-06-01")], [uses[1]])).toEqual(["New AI model: x-1"]);
  });
  it("treats a line a tool has moved to as one of ours, and reports its next model once", () => {
    const x1 = m("x-1", "novel", "2026-12-10"), x2 = m("x-2", "novel", "2026-12-30");
    expect(titles([x1], [{ tool: "Alpha", model: "x-1" }])).toEqual([]);
    expect(titles([x1, x2], [{ tool: "Alpha", model: "x-1" }])).toEqual(["New AI model: x-2"]);
  });
  it("reports a model we use that is deprecated, gone, or retiring inside the notice", () => {
    expect(titles([{ ...NEW, lifecycle: "deprecated" }], [uses[1]])).toEqual(["AI model retiring: s-2"]);
    expect(titles([NEW], [{ tool: "Gone", model: "s-0" }])).toEqual(["AI model retiring: s-0"]);
    expect(titles([{ ...NEW, retires_at: "2027-03-01T00:00:00Z" }], [uses[1]])).toEqual(["AI model retiring: s-2"]);
    expect(titles([{ ...NEW, retires_at: "2027-12-21T00:00:00Z" }], [uses[1]])).toEqual([]);
  });
  it("finds an undated id under its dated name, and refuses an empty list", () => {
    expect(titles([m("s-2-20261220", "sonnet", "2026-12-20")], [uses[1]])).toEqual([]);
    expect(() => findings([], uses, NOW)).toThrow(/empty/);
  });
});

describe("MODELS_IN_USE", () => {
  // What names a model no tool calls: the rate table, the labels' past models, and two retired constants.
  const NOT_CALLS = ["src/lib/model/prices.ts", "src/lib/labels/prompt.ts"];
  const RETIRED = /export const (INTAKE_MODEL|SYNOPSIS_MODEL_V7) = .*/g;
  // The script jobs' own models, which no file under src/ is certain to name.
  const JOBS = ["scripts/lib/judged-labels-build.ts", "scripts/generate-commander-prose.ts"];
  it("covers every model id the app or a job names", () => {
    const used = new Set(MODELS_IN_USE.map((u) => u.model));
    const missing: string[] = [];
    for (const file of [...readdirSync("src", { recursive: true, encoding: "utf8" }).map((f) => join("src", f)), ...JOBS]) {
      if (!/\.tsx?$/.test(file) || /\.test\.|fixture/.test(file) || NOT_CALLS.includes(file)) continue;
      const text = readFileSync(file, "utf8").replace(RETIRED, "");
      for (const [, id] of text.matchAll(/"(claude-(?:haiku|sonnet|opus|fable|mythos)-[\d-]+)"/g)) if (!used.has(id)) missing.push(`${file}: ${id}`);
    }
    expect(missing).toEqual([]);
  });
});

describe("the workflow", () => {
  const yml = readFileSync(".github/workflows/model-watch.yml", "utf8");
  const script = readFileSync("scripts/model-watch.mts", "utf8");
  it("only lists models: no message call, and no write but an issue", () => {
    expect(script).toMatch(/\.models\.list\(/);
    expect(script).not.toMatch(/\.messages\b/);
    expect(yml).toMatch(/permissions:\n {2}contents: read\n {2}issues: write\n\n/);
  });
});
