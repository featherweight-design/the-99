import { describe, expect, it, vi } from "vitest";

const reads = vi.hoisted(() => ({ feed: vi.fn(), upcoming: vi.fn(), soft: vi.fn() }));
vi.mock("../feed/home", () => ({ loadHomeFeed: reads.feed }));
vi.mock("../precons/announced-read", () => ({ loadUpcomingPayload: reads.upcoming }));
vi.mock("../cache/soft-failure", () => ({ recordSoftFailure: reads.soft }));

import { loadAnnouncedPreview, releaseAnnouncedMatches, releaseDecklistsItem } from "./announced-preview";
import { releaseByCode } from "./records";
import type { FeedView } from "../feed/home";
import type { AnnouncedMatch } from "../precons/arrivals";

const NAU = releaseByCode("nau")!;
const item = (kind: string, href: string | null): FeedView => ({ key: `post:${href}`, kind, href } as unknown as FeedView);
const match = (code: string): AnnouncedMatch => ({ set: { code }, commanders: [], matched: 0, revealed: 0 } as unknown as AnnouncedMatch);

describe("the preview's Announced stage reads (addendum R2, A4)", () => {
  it("picks the decklists post whose See the lists opens one of the release's sets, and nothing else", () => {
    const other = item("commander-decklists", "/decks/precons?sort=newest#announced-frc");
    const ours = item("commander-decklists", "/decks/precons?sort=newest#announced-nac");
    const notPost = item("new-set", "/decks/precons?sort=newest#announced-nac");
    expect(releaseDecklistsItem([notPost, other, ours], NAU)).toBe(ours);
    expect(releaseDecklistsItem([other, item("commander-decklists", null)], NAU)).toBeNull();
    // The Announced group itself (a post whose set cannot be told) is not the release's.
    expect(releaseDecklistsItem([item("commander-decklists", "/decks/precons?sort=newest#announced")], NAU)).toBeNull();
  });

  it("keeps the Announced rows of the release's own sets, in the group's order", () => {
    const rows = [match("frc"), match("nac"), match("nau")];
    expect(releaseAnnouncedMatches(rows, NAU).map((m) => m.set.code)).toEqual(["nac", "nau"]);
    expect(releaseAnnouncedMatches([match("frc")], NAU)).toEqual([]);
  });
});

describe("loadAnnouncedPreview", () => {
  const ASOF = new Date("2027-01-18T12:00:00Z");
  const ENV = {} as NodeJS.ProcessEnv;
  const set = (code: string) => ({ code, name: code, releasesOn: "2027-02-05", cardCount: 1, parentName: null, arrivedAt: null, seen: true });
  const ours = item("commander-decklists", "/decks/precons?sort=newest#announced-nac");

  it("reads the admin's feed and the Announced sets on the pinned day, and finds the post when it leads", async () => {
    reads.feed.mockResolvedValue({ chosen: true, on: [], items: [], unseen: 1, lead: ours });
    reads.upcoming.mockResolvedValue({ sets: [set("frc"), set("nac")], commanders: {}, arrivals: [], early: {}, names: {} });
    const got = await loadAnnouncedPreview("u1", NAU, ASOF, ENV, "manapool");
    expect(reads.feed).toHaveBeenCalledWith("u1", ENV, ASOF, undefined, "manapool");
    expect(reads.upcoming).toHaveBeenCalledWith("u1", ASOF, ENV);
    expect(got.post).toBe(ours);
    expect(got.matches.map((m) => m.set.code)).toEqual(["nac"]);
    expect(got.failed).toEqual({ post: false, matches: false });
  });

  it("draws no post for a reader who never chose kinds, and fails each read on its own", async () => {
    reads.feed.mockResolvedValue({ chosen: false, offer: [], on: [] });
    reads.upcoming.mockRejectedValue(new Error("db"));
    const got = await loadAnnouncedPreview("u1", NAU, ASOF, ENV, "manapool");
    expect(got).toEqual({ post: null, matches: [], failed: { post: false, matches: true } });
    expect(reads.soft).toHaveBeenCalledTimes(1);
  });
});
