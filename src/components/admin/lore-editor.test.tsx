// Admin › Lore's piece editor (addendum M4–M8): the pending bar and Undo, field refusals, the checklist and Schedule's
// reason line, Schedule and Unschedule, Delete draft, a new piece's first save, and Preview.
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LoreEditorPage, LoreEditorPiece } from "../../lib/admin/lore-read";
import type { LoreWriteResult } from "../../lib/admin/lore-writes";
import { loreAdminCopy as copy } from "../../lib/copy/admin-lore";

const refresh = vi.fn();
const push = vi.fn();
// A landed delete redirects: the action rejects with Next's redirect error, which the editor hands to `unstable_rethrow`
// (Next's router takes it from there). The spy records it; it does not rethrow, which would surface as an unhandled error here.
const REDIRECT = Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT;replace;/admin/lore?deleted=x;307;" });
const rethrow = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push }), unstable_rethrow: (e: unknown) => rethrow(e) }));
const save = vi.fn<(id: string | null, input: object) => Promise<LoreWriteResult>>();
const schedule = vi.fn<(id: string) => Promise<LoreWriteResult>>();
const unschedule = vi.fn<(id: string) => Promise<LoreWriteResult>>();
const remove = vi.fn<(id: string, title: string) => Promise<LoreWriteResult>>();
vi.mock("../../app/admin/lore/actions", () => ({
  saveLorePiece: (id: string | null, i: object) => save(id, i),
  scheduleLorePiece: (id: string) => schedule(id),
  unscheduleLorePiece: (id: string) => unschedule(id),
  deleteLorePiece: (id: string, title: string) => remove(id, title),
  findLoreCards: vi.fn(),
  findLorePrintings: vi.fn(),
  readLorePick: vi.fn(),
  matchLoreStoryPost: vi.fn(),
}));

const { LoreEditor, changedFields, fieldOf, inputOf } = await import("./lore-editor");

const ID = "11111111-1111-4111-8111-111111111111";
const SID = "22222222-2222-4222-8222-222222222222";
const CARD = {
  scryfallId: SID,
  name: "Rootha, Mercurial Artist",
  setName: "Secrets of Strixhaven",
  collectorNumber: "214",
  image: "https://cards.scryfall.io/small/front/r.jpg",
  art: "https://cards.scryfall.io/art_crop/front/r.jpg",
  artist: "Lie Setiawan",
  flavorText: null,
  slug: "rootha-mercurial-artist",
};
const READY: LoreEditorPiece = {
  id: ID,
  state: "draft",
  arcId: "back-to-strixhaven",
  week: 1,
  card: CARD,
  title: "The paint that answers back",
  hook: "Prismari's loudest student, and the art that made her.",
  writer: "Robin Hale",
  body: "First paragraph.\n\nSecond paragraph.",
  artNote: "",
  sources: [{ title: "The Legends of Secrets of Strixhaven", by: "Wizards, Apr 13 2026", url: "https://magic.wizards.com/en/news/x", kind: "read" }],
};
const page = (piece: Partial<LoreEditorPiece> = {}): LoreEditorPage => ({ piece: { ...READY, ...piece }, out: {}, posts: [] });

const bar = () => screen.queryByTestId("lore-pending");
const scheduleButton = () => within(screen.getByTestId("lore-schedule")).getByRole("button");

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-01-10T12:00:00Z"));
  for (const f of [save, schedule, unschedule, remove, refresh, push, rethrow]) f.mockReset();
});
afterEach(() => vi.useRealTimers());

describe("changedFields / fieldOf", () => {
  const d = inputOf;
  it("compares as stored: whitespace alone is no change", () => {
    const saved = { ...READY };
    expect(changedFields(saved, { ...saved, title: `${saved.title}  ` })).toEqual([]);
    expect(changedFields(saved, { ...saved, week: 2, hook: "New" })).toEqual(["place", "hook"]);
    expect(changedFields(saved, { ...saved, card: null })).toEqual(["card"]);
    expect(d(saved).scryfallId).toBe(SID);
  });
  it("puts each refusal under its field, and the rest in the bar", () => {
    expect(fieldOf("taken")).toBe("place");
    expect(fieldOf("past")).toBe("place");
    expect(fieldOf("body")).toBe("story");
    expect(fieldOf("source")).toBe("sources");
    expect(fieldOf("state")).toBeNull();
    expect(fieldOf("failed")).toBeNull();
  });
});

describe("LoreEditor", () => {
  it("draws a saved, ready draft with no pending bar and Schedule available", () => {
    render(<LoreEditor page={page()} />);
    expect(bar()).toBeNull();
    expect(scheduleButton()).toHaveTextContent("Schedule for Mon Mar 29");
    expect(scheduleButton()).not.toBeDisabled();
    expect(screen.getByTestId("lore-ready")).toHaveTextContent(`${copy.checks.title}, ${copy.done}`);
  });

  it("an edit opens the pending bar and holds Schedule with its reason; Undo resets", () => {
    render(<LoreEditor page={page()} />);
    fireEvent.change(screen.getByRole("textbox", { name: copy.title }), { target: { value: "A new title" } });
    expect(bar()).toHaveTextContent(copy.pendingLines(copy.fields.title));
    expect(scheduleButton()).toBeDisabled();
    expect(screen.getByText(copy.scheduleSaveFirst)).toBeInTheDocument();
    fireEvent.click(within(bar()!).getByRole("button", { name: copy.undo }));
    expect(bar()).toBeNull();
    expect(screen.getByRole("textbox", { name: copy.title })).toHaveValue(READY.title);
  });

  it("an unready draft names how many things are left", () => {
    render(<LoreEditor page={page({ writer: "", sources: [] })} />);
    expect(scheduleButton()).toBeDisabled();
    expect(screen.getByText(copy.scheduleBlocked(2))).toBeInTheDocument();
    expect(screen.getByTestId("lore-ready")).toHaveTextContent(`${copy.checks.writer}, ${copy.notDone}`);
  });

  it("Save sends the trimmed draft; a taken week shows under Arc and Week", async () => {
    save.mockResolvedValue({ ok: false, error: "taken" });
    render(<LoreEditor page={page()} />);
    fireEvent.change(screen.getByRole("combobox", { name: copy.week }), { target: { value: "2" } });
    fireEvent.change(screen.getByRole("textbox", { name: copy.writer }), { target: { value: "  Robin Hale  " } });
    await act(async () => {
      fireEvent.click(within(bar()!).getByRole("button", { name: copy.saveDraft }));
    });
    expect(save).toHaveBeenCalledWith(ID, expect.objectContaining({ arcId: "back-to-strixhaven", week: 2, scryfallId: SID, writer: "Robin Hale" }));
    expect(screen.getByRole("alert")).toHaveTextContent(copy.errors.taken);
  });

  it("a title over 70 characters is refused under the field before anything is sent", () => {
    render(<LoreEditor page={page()} />);
    fireEvent.change(screen.getByRole("textbox", { name: copy.title }), { target: { value: "x".repeat(71) } });
    expect(screen.getByText(copy.titleHint(-1))).toBeInTheDocument();
    fireEvent.click(within(bar()!).getByRole("button", { name: copy.saveDraft }));
    expect(save).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(copy.errors.title);
  });

  it("a lost reply says it may have saved and refreshes", async () => {
    save.mockRejectedValue(new Error("network"));
    render(<LoreEditor page={page()} />);
    fireEvent.change(screen.getByRole("textbox", { name: copy.hook }), { target: { value: "Changed" } });
    await act(async () => {
      fireEvent.click(within(bar()!).getByRole("button", { name: copy.saveDraft }));
    });
    expect(within(bar()!).getByRole("alert")).toHaveTextContent(copy.errors.unknown);
    expect(refresh).toHaveBeenCalled();
  });

  it("a new piece's first save goes to its page", async () => {
    save.mockResolvedValue({ ok: true, id: ID });
    render(<LoreEditor page={page({ id: null, title: "", card: null })} />);
    expect(bar()).not.toBeNull();
    expect(within(bar()!).queryByRole("button", { name: copy.undo })).toBeNull();
    await act(async () => {
      fireEvent.click(within(bar()!).getByRole("button", { name: copy.create }));
    });
    expect(save).toHaveBeenCalledWith(null, expect.objectContaining({ scryfallId: null }));
    expect(push).toHaveBeenCalledWith(`/admin/lore/${ID}`);
  });

  it("Schedule is a Waits press; a refusal shows under it", async () => {
    let answer!: (r: LoreWriteResult) => void;
    schedule.mockReturnValue(new Promise((r) => (answer = r)));
    render(<LoreEditor page={page()} />);
    await act(async () => {
      fireEvent.click(scheduleButton());
    });
    expect(scheduleButton()).toHaveAttribute("aria-busy", "true");
    expect(scheduleButton()).not.toBeDisabled();
    await act(async () => answer({ ok: false, error: "ready" }));
    expect(schedule).toHaveBeenCalledWith(ID);
    expect(within(screen.getByTestId("lore-schedule")).getByRole("alert")).toHaveTextContent(copy.errors.ready);
  });

  it("a scheduled piece offers Unschedule and no Delete draft", async () => {
    unschedule.mockResolvedValue({ ok: true, id: ID });
    render(<LoreEditor page={page({ state: "scheduled" })} />);
    expect(screen.getByTestId("lore-schedule")).toHaveTextContent(copy.scheduled("Mon Mar 29"));
    expect(screen.queryByRole("button", { name: copy.delete })).toBeNull();
    await act(async () => {
      fireEvent.click(scheduleButton());
    });
    expect(unschedule).toHaveBeenCalledWith(ID);
  });

  it("Unschedule is held while edits are unsaved", () => {
    render(<LoreEditor page={page({ state: "scheduled" })} />);
    fireEvent.change(screen.getByRole("textbox", { name: copy.hook }), { target: { value: "Changed" } });
    expect(scheduleButton()).toBeDisabled();
    expect(within(screen.getByTestId("lore-schedule")).getByText(copy.scheduleSaveFirst)).toBeInTheDocument();
  });

  it("an out piece keeps its arc and week, and says a save changes it straight away", () => {
    render(<LoreEditor page={page({ state: "out" })} />);
    expect(screen.getByRole("combobox", { name: copy.arc })).toBeDisabled();
    expect(screen.getByRole("combobox", { name: copy.week })).toBeDisabled();
    expect(screen.getByTestId("lore-schedule")).toHaveTextContent(copy.out("Mon Mar 29"));
  });

  it("Delete draft confirms and hands a landed delete's redirect to Next", async () => {
    remove.mockRejectedValue(REDIRECT);
    render(<LoreEditor page={page()} />);
    fireEvent.click(screen.getAllByRole("button", { name: copy.delete })[0]);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: copy.deleteConfirm }));
    });
    expect(remove).toHaveBeenCalledWith(ID, READY.title);
    expect(rethrow).toHaveBeenCalledWith(REDIRECT);
  });

  it("a refused delete stays in the confirm with its line", async () => {
    remove.mockResolvedValue({ ok: false, error: "state" });
    render(<LoreEditor page={page()} />);
    fireEvent.click(screen.getAllByRole("button", { name: copy.delete })[0]);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: copy.deleteConfirm }));
    });
    expect(screen.getByRole("alert")).toHaveTextContent(copy.errors.state);
  });

  it("keeps what is typed while a save is out", async () => {
    let answer!: (r: LoreWriteResult) => void;
    save.mockReturnValue(new Promise((r) => (answer = r)));
    render(<LoreEditor page={page()} />);
    const hook = screen.getByRole("textbox", { name: copy.hook });
    fireEvent.change(hook, { target: { value: "First" } });
    await act(async () => {
      fireEvent.click(within(bar()!).getByRole("button", { name: copy.saveDraft }));
    });
    fireEvent.change(hook, { target: { value: "First, then more" } });
    await act(async () => answer({ ok: true, id: ID }));
    expect(hook).toHaveValue("First, then more");
  });

  it("removing the only source unreadies the piece", () => {
    render(<LoreEditor page={page()} />);
    fireEvent.click(screen.getByRole("button", { name: `${copy.remove}: ${READY.sources[0].title}` }));
    expect(screen.getByText(copy.noSources)).toBeInTheDocument();
    expect(bar()).toHaveTextContent(copy.fields.sources);
  });

  it("Preview draws the reader page from the draft", () => {
    render(<LoreEditor page={page()} />);
    fireEvent.change(screen.getByRole("textbox", { name: copy.title }), { target: { value: "Typed, not saved" } });
    fireEvent.click(screen.getByRole("tab", { name: copy.tabs.preview }));
    expect(screen.getByTestId("lore-preview")).toHaveTextContent("Typed, not saved");
    expect(screen.getByTestId("lore-preview")).toHaveTextContent("Robin Hale");
    expect(bar()).not.toBeNull();
  });
});
