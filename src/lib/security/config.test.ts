import { afterEach, describe, expect, it, vi } from "vitest";
import nextConfig from "../../../next.config";

describe("next.config headers", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("keeps staging out of search and never production", async () => {
    const robots = async (host: string) => {
      vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", host);
      return (await nextConfig.headers!())[0].headers.find((h) => h.key === "X-Robots-Tag")?.value;
    };
    expect(await robots("staging.the-99.dev")).toBe("noindex");
    expect(await robots("the-99.dev")).toBeUndefined();
  });
  it("installs the security headers on every path", async () => {
    const rules = await nextConfig.headers!();
    expect(rules).toHaveLength(1);
    expect(rules[0].source).toBe("/:path*");
    const keys = rules[0].headers.map((h) => h.key);
    for (const k of ["Strict-Transport-Security", "X-Content-Type-Options", "X-Frame-Options", "Referrer-Policy", "Permissions-Policy"]) {
      expect(keys).toContain(k);
    }
  });
  it("sends no enforcing Content-Security-Policy", async () => {
    const rules = await nextConfig.headers!();
    expect(rules[0].headers.map((h) => h.key)).not.toContain("Content-Security-Policy");
  });
});
