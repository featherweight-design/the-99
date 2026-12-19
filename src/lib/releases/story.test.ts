import { describe, expect, it } from "vitest";

import { arcAhead, nextWeek, releaseStory, storyMonday, teaserMonday } from "./story";
import { arcById } from "../lore/arcs";
import { RELEASES } from "./records";
import type { PublicLorePiece } from "../public/lore";

const NAU = RELEASES[0];
const ARC = arcById("into-nauctis")!;
const piece = (over: Partial<PublicLorePiece> = {}): PublicLorePiece => ({
  slug: "the-ocean-mother", arcId: "into-nauctis", week: 1, title: "The Ocean Mother", hook: "Salinae keeps the tide.", writer: "Colin Griffith",
  body: "One two three.", artNote: "", sources: [], publishAt: new Date("2027-02-15T14:00:00Z"), card: null, ...over,
});

describe("the release story (Lore boost B1–B6)", () => {
  it("dates Mondays for the page and the Home teaser", () => {
    expect(storyMonday("2027-02-15")).toBe("Monday, Feb 15");
    expect(teaserMonday("2027-02-15")).toBe("Mon, Feb 15");
  });

  it("knows the next week to come and whether the arc is still ahead", () => {
    expect(nextWeek(ARC, new Date("2027-02-05T12:00:00Z"))).toBe(1);
    expect(nextWeek(ARC, new Date("2027-02-16T12:00:00Z"))).toBe(2);
    expect(nextWeek(ARC, new Date("2027-06-01T12:00:00Z"))).toBeNull();
    expect(arcAhead(ARC, new Date("2027-02-14T12:00:00Z"))).toBe(true);
    expect(arcAhead(ARC, new Date("2027-02-16T12:00:00Z"))).toBe(false);
  });

  it("leads with the arc before its first Monday, with the release's story art (B2)", () => {
    const s = releaseStory(NAU, new Map(), null, "citadel.jpg", new Date("2027-02-05T12:00:00Z"));
    expect(s.arc?.id).toBe("into-nauctis");
    expect(s.lead).toEqual({ kind: "soon", startsOn: "Monday, Feb 15", art: "citadel.jpg" });
    expect(s.next).toBe("Monday, Feb 15");
    expect(s.plane).toBe("Nauctis");
  });

  it("leads with the newest piece once out, this week or latest (B3)", () => {
    const out = new Map([[1, { card: null, art: null, slug: "the-ocean-mother" }]]);
    const s = releaseStory(NAU, out, piece(), "citadel.jpg", new Date("2027-02-16T12:00:00Z"));
    expect(s.lead).toEqual(expect.objectContaining({ kind: "piece", slug: "the-ocean-mother", week: 1, title: "The Ocean Mother", thisWeek: true }));
    expect(s.lead?.kind === "piece" && s.lead.byline).toContain("Colin Griffith");
    expect(s.next).toBe("Monday, Feb 22");
    const later = releaseStory(NAU, out, piece(), null, new Date("2027-02-23T15:00:00Z"));
    expect(later.lead?.kind === "piece" && later.lead.thisWeek).toBe(false);
  });

  it("drops the next date once the arc is over, and keeps its last piece", () => {
    const s = releaseStory(NAU, new Map(), piece({ week: 5 }), null, new Date("2027-06-01T12:00:00Z"));
    expect(s.lead?.kind).toBe("piece");
    expect(s.next).toBeNull();
  });

  it("has no arc with Lore off, with no arc on the release, or once an arc ended with nothing out (B6)", () => {
    const at = new Date("2027-02-05T12:00:00Z");
    expect(releaseStory(NAU, null, null, "a.jpg", at)).toEqual({ url: NAU.storyUrl, plane: "Nauctis", arc: null, lead: null, next: null });
    expect(releaseStory({ ...NAU, loreArc: null }, new Map(), null, null, at).arc).toBeNull();
    expect(releaseStory(NAU, new Map(), null, null, new Date("2027-06-01T12:00:00Z")).lead).toBeNull();
  });

  it("ignores a newest piece of another arc", () => {
    const s = releaseStory(NAU, new Map(), piece({ arcId: "back-to-strixhaven" }), null, new Date("2027-02-05T12:00:00Z"));
    expect(s.lead?.kind).toBe("soon");
  });
});
