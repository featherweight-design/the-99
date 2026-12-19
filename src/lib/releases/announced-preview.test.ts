import { describe, expect, it } from "vitest";
import { releaseAnnouncedMatches, releaseDecklistsItem } from "./announced-preview";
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
