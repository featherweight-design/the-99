import { describe, expect, it } from "vitest";
import { LORE_ARCS } from "../lore/arcs";
import { RELEASES, releaseByCode, releaseMoment, releaseSetCodes } from "./records";

describe("the release records (Set release R18, readiness C1)", () => {
  it("are well formed: lower-case codes with the main set first, real dates, EDHREC after the street date, a known Lore arc", () => {
    const seen = new Set<string>();
    for (const r of RELEASES) {
      expect(seen.has(r.code)).toBe(false);
      seen.add(r.code);
      expect(r.codes[0]).toBe(r.code);
      for (const c of r.codes) expect(c).toBe(c.toLowerCase());
      expect(r.streetDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(r.edhrecOn > r.streetDate).toBe(true);
      expect(Number.isNaN(releaseMoment(r).getTime())).toBe(false);
      if (r.loreArc) expect(LORE_ARCS.map((a) => a.id)).toContain(r.loreArc);
      for (const p of [r.hero.headliner, ...r.hero.sides]) expect(r.codes).toContain(p.set);
      expect(r.decksName).not.toContain(":");
      expect(r.storyUrl).toMatch(/^https:\/\/magic\.wizards\.com\//);
    }
  });

  it("finds a release by code in any case, and lists every code a release reads", () => {
    expect(releaseByCode("NAU")?.name).toBe("Nauctis: The Sunken Realm");
    expect(releaseByCode("zzz")).toBeNull();
    expect(releaseSetCodes()).toEqual(expect.arrayContaining(["nau", "nac"]));
  });

  it("puts the feed moment at 07:00 UTC on the street date (C2)", () => {
    expect(releaseMoment(releaseByCode("nau")!).toISOString()).toBe("2027-02-05T07:00:00.000Z");
  });
});
