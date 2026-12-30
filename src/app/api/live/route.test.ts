import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { HOTFIX_LEVEL } from "../../../lib/skew/hotfix";
import { dynamic, GET } from "./route";

describe("GET /api/live", () => {
  it("answers 200 {status: ok} and is never cached", async () => {
    const res = GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ status: "ok" });
    expect(dynamic).toBe("force-dynamic");
  });

  it("names the deployment answering, null where there is none", async () => {
    const was = process.env.VERCEL_DEPLOYMENT_ID;
    try {
      process.env.VERCEL_DEPLOYMENT_ID = "dpl_test123";
      expect((await GET().json()).deploymentId).toBe("dpl_test123");
      delete process.env.VERCEL_DEPLOYMENT_ID;
      expect((await GET().json()).deploymentId).toBeNull();
    } finally {
      if (was === undefined) delete process.env.VERCEL_DEPLOYMENT_ID;
      else process.env.VERCEL_DEPLOYMENT_ID = was;
    }
  });

  it("answers the hotfix level of the build answering", async () => {
    expect((await GET().json()).hotfix).toBe(HOTFIX_LEVEL);
  });

  // The whole point of the route: no import, direct or transitive, may reach the database or the health check. The
  // file imports one constant, from a file that imports nothing; any other import fails here and must be argued for.
  it.each([
    ["route.ts", /^import \{ HOTFIX_LEVEL \} from "\.\.\/\.\.\/\.\.\/lib\/skew\/hotfix";$/m],
    ["../../../lib/skew/hotfix.ts", null],
  ])("%s imports nothing else, so no path reaches the database", (file, allowed) => {
    const full = readFileSync(join(__dirname, file), "utf8");
    if (allowed) expect(full).toMatch(allowed);
    const source = allowed ? full.replace(allowed, "") : full;
    expect(source).not.toMatch(/^\s*import\s/m);
    expect(source).not.toMatch(/\brequire\(/);
    expect(source).not.toMatch(/\bimport\(/);
    expect(source).not.toMatch(/\bfrom\s+["']/); // `export * from` and `export { x } from` pull a module in too
  });
});
