import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => "/release/nau/preview" }));
vi.mock("../cards/card-detail-provider", () => ({ useCardDetailIfAny: () => null }));

import { ReleaseAnnouncedPreview } from "./release-announced-preview";
import { ReleasePreviewBar } from "./release-preview-bar";
import { releaseCopy } from "../../lib/copy/release";
import { preconsCopy } from "../../lib/copy/precons";
import type { FeedView } from "../../lib/feed/home";
import type { AnnouncedMatch } from "../../lib/precons/arrivals";

afterEach(cleanup);
const c = releaseCopy.preview;

const POST = {
  key: "post:nac", kind: "commander-decklists", at: "2027-01-18T09:00:00.000Z", unseen: true, card: null, friend: null,
  href: "/decks/precons?sort=newest#announced-nac", outbound: null, opens: null, name: null, setSize: null, owned: null, drop: null, combo: null, answer: null, askable: false,
  post: { title: "Nauctis Commander Decklists", summary: "All four decks.", hero: null, lists: { n: 4, of: 4 } },
} as unknown as FeedView;
const ROW = {
  set: { code: "nac", name: "Nauctis Commander", releasesOn: "2027-02-05", cardCount: 400, parentName: null, arrivedAt: null, seen: true },
  commanders: [], matched: 0, revealed: 0,
} as unknown as AnnouncedMatch;
const draw = (view: { post: FeedView | null; matches: AnnouncedMatch[] }) => render(
  <ReleaseAnnouncedPreview bar={<ReleasePreviewBar code="nau" stage="announced" asOf="Jan 18, 2027" />} view={view} today="2027-01-18" now="2027-01-18T12:00:00.000Z" opens="Feb 5, 2027" />,
);

describe("the preview's Announced stage (addendum R2, A4)", () => {
  it("draws the decklists item and the set's Announced row a reader meets that day, then when the page opens", () => {
    draw({ post: POST, matches: [ROW] });
    expect(screen.getByRole("radio", { name: c.stages.announced })).toBeChecked();
    expect(screen.getByText(c.announced.feed)).toBeInTheDocument();
    expect(screen.getByText("Nauctis Commander Decklists")).toBeInTheDocument();
    expect(screen.getByText(c.announced.precons)).toBeInTheDocument();
    expect(screen.getByText("Nauctis Commander")).toBeInTheDocument();
    expect(screen.getByText(preconsCopy.upcoming.until({ kind: "days", n: 18 }), { exact: false })).toBeInTheDocument();
    expect(screen.getByText(c.announced.line("Feb 5, 2027"))).toBeInTheDocument();
    // No release page, so nothing to replay and nothing to hide.
    expect(screen.queryByRole("button", { name: c.takeover })).toBeNull();
    expect(screen.queryByRole("button", { name: /Hide/ })).toBeNull();
  });

  it("says so when the post or the set isn't in yet, rather than drawing an empty frame", () => {
    draw({ post: null, matches: [] });
    expect(screen.getByText(c.announced.noPost)).toBeInTheDocument();
    expect(screen.getByText(c.announced.noRow)).toBeInTheDocument();
    expect(screen.getByText(c.announced.line("Feb 5, 2027"))).toBeInTheDocument();
  });
});
