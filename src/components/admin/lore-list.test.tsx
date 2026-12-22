// Admin › Lore's list (addendum M1–M3): the gap line, Coming up rows by kind, Out, read-only arcs, and the story post
// set picker and its Save (a Waits press).
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LoreListPage } from "../../lib/admin/lore-read";
import type { LoreWriteResult } from "../../lib/admin/lore-writes";
import { loreAdminCopy as copy } from "../../lib/copy/admin-lore";
import { loreArcCopy } from "../../lib/copy/lore-arcs";

const match = vi.fn<(url: string, set: string | null) => Promise<LoreWriteResult>>();
vi.mock("../../app/admin/lore/actions", () => ({ matchLoreStoryPost: (u: string, s: string | null) => match(u, s) }));

const { LoreList } = await import("./lore-list");

const ID = "11111111-1111-4111-8111-111111111111";
const URL = "https://magic.wizards.com/en/news/magic-story/nauctis-episode-1";
const PAGE: LoreListPage = {
  slots: [
    { kind: "piece", id: ID, monday: "2027-03-29", state: "scheduled", title: "The paint that answers back", arc: loreArcCopy["back-to-strixhaven"].name, week: 1, weeks: 5, card: "Rootha", writer: "Robin Hale", words: 820 },
    { kind: "empty", monday: "2027-04-05", arcId: "back-to-strixhaven", arc: loreArcCopy["back-to-strixhaven"].name, week: 2, weeks: 5 },
    { kind: "off", monday: "2027-05-03" },
  ],
  out: [],
  outTotal: 0,
  allOut: false,
  outMore: false,
  postsTotal: 1,
  arcs: [{ id: "back-to-strixhaven", name: loreArcCopy["back-to-strixhaven"].name, kind: "set", span: "Mar 29 – Apr 26", out: 0, weeks: 5 }],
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
    expect(screen.queryByRole("link", { name: /^Show/ })).toBeNull();
  });

  it("offers Show all when more went out than the short list, and Show fewer once all are listed", () => {
    const row = { id: ID, date: "Apr 5", title: "Killian has a lesson plan", arc: loreArcCopy["back-to-strixhaven"].name, week: 2, weeks: 5, writer: "Robin Hale" };
    const { rerender } = render(<LoreList page={{ ...PAGE, out: [row], outTotal: 7, outMore: true }} />);
    expect(screen.getByRole("link", { name: copy.showAll(7) })).toHaveAttribute("href", "/admin/lore?out=all");
    rerender(<LoreList page={{ ...PAGE, out: [row], outTotal: 7, outMore: true, allOut: true }} />);
    expect(screen.getByRole("link", { name: copy.showFewer })).toHaveAttribute("href", "/admin/lore");
  });

  it("prefills the guessed set, and Save sends the picked set as a Waits press", async () => {
    let answer!: (r: LoreWriteResult) => void;
    match.mockReturnValue(new Promise((r) => (answer = r)));
    render(<LoreList page={PAGE} />);
    const picker = screen.getByRole("combobox", { name: copy.matchTo(PAGE.posts[0].title) });
    expect(picker).toHaveValue("nau");
    fireEvent.change(picker, { target: { value: "none" } });
    expect(match).not.toHaveBeenCalled();
    const save = screen.getByRole("button", { name: `${copy.matchSave}: ${copy.matchTo(PAGE.posts[0].title)}` });
    await act(async () => {
      fireEvent.click(save);
    });
    expect(match).toHaveBeenCalledWith(URL, null);
    expect(save).toHaveAttribute("aria-busy", "true");
    expect(save).not.toBeDisabled();
    await act(async () => answer({ ok: false, error: "failed" }));
    expect(screen.getByText(copy.matchFailed)).toBeInTheDocument();
  });

  it("saves the guess as it stands, with no change first", async () => {
    match.mockResolvedValue({ ok: true, id: URL });
    render(<LoreList page={PAGE} />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: `${copy.matchSave}: ${copy.matchTo(PAGE.posts[0].title)}` }));
    });
    expect(match).toHaveBeenCalledWith(URL, "nau");
  });
});
