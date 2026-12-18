// Admin › Lore's list (addendum M1–M3): the gap line, Coming up rows by kind, Out, read-only arcs, and the story post
// set picker (a Waits press that saves on change).
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LoreListPage } from "../../lib/admin/lore-read";
import type { LoreWriteResult } from "../../lib/admin/lore-writes";
import { loreAdminCopy as copy } from "../../lib/copy/admin-lore";

const match = vi.fn<(url: string, set: string | null) => Promise<LoreWriteResult>>();
vi.mock("../../app/admin/lore/actions", () => ({ matchLoreStoryPost: (u: string, s: string | null) => match(u, s) }));

const { LoreList } = await import("./lore-list");

const ID = "11111111-1111-4111-8111-111111111111";
const URL = "https://magic.wizards.com/en/news/magic-story/nauctis-episode-1";
const PAGE: LoreListPage = {
  slots: [
    { kind: "piece", id: ID, monday: "2027-03-29", state: "scheduled", title: "The paint that answers back", arc: "Back to Strixhaven", week: 1, weeks: 5, card: "Rootha", writer: "Robin Hale", words: 820 },
    { kind: "empty", monday: "2027-04-05", arcId: "back-to-strixhaven", arc: "Back to Strixhaven", week: 2, weeks: 5 },
    { kind: "off", monday: "2027-05-03" },
  ],
  out: [],
  outTotal: 0,
  arcs: [{ id: "back-to-strixhaven", name: "Back to Strixhaven", kind: "set", span: "Mar 29 – Apr 26", out: 0, weeks: 5 }],
  posts: [{ url: URL, title: "Nauctis | Episode 1", date: "Jan 4", guess: "nau" }],
  sets: [{ code: "nau", name: "Nauctis" }],
};

beforeEach(() => match.mockReset());

describe("LoreList", () => {
  it("names the first empty Monday and draws each slot by kind", () => {
    render(<LoreList page={PAGE} />);
    expect(screen.getByRole("status")).toHaveTextContent(copy.gap("Mon Apr 5"));
    const rows = within(screen.getByTestId("lore-coming-up")).getAllByRole("listitem");
    expect(rows[0]).toHaveTextContent(copy.state.scheduled);
    expect(within(rows[0]).getByRole("link")).toHaveAttribute("href", `/admin/lore/${ID}`);
    expect(within(rows[1]).getByRole("link")).toHaveAttribute("href", "/admin/lore/new?arc=back-to-strixhaven&week=2");
    expect(rows[2]).toHaveTextContent(copy.offLine);
    expect(screen.getByText(copy.noneOut)).toBeInTheDocument();
    expect(within(screen.getByTestId("lore-arcs")).queryByRole("link")).toBeNull();
  });

  it("prefills the guessed set, and a pick saves as a Waits press", async () => {
    let answer!: (r: LoreWriteResult) => void;
    match.mockReturnValue(new Promise((r) => (answer = r)));
    render(<LoreList page={PAGE} />);
    const picker = screen.getByRole("combobox", { name: copy.matchTo(PAGE.posts[0].title) });
    expect(picker).toHaveValue("nau");
    await act(async () => {
      fireEvent.change(picker, { target: { value: "none" } });
    });
    expect(match).toHaveBeenCalledWith(URL, null);
    expect(picker).toHaveAttribute("aria-busy", "true");
    expect(picker).not.toBeDisabled();
    await act(async () => answer({ ok: false, error: "failed" }));
    expect(screen.getByText(copy.matchFailed)).toBeInTheDocument();
  });
});
