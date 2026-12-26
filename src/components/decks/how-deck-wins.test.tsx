import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { howDeckWinsCopy } from "../../lib/copy/how-deck-wins";
import type { DeckMutationResult } from "../../lib/decks/mutation-result";
import { CardDetailProvider } from "../cards/card-detail-provider";
import { HowDeckWins } from "./how-deck-wins";

const copy = howDeckWinsCopy.box;
const plan = {
  text: "Give opponents creatures, then make them fight.",
  parts: [{ label: "Give them creatures", cards: [{ oracleId: "g", name: "Gift" }] }, { label: "Make them fight", cards: [{ oracleId: "d", name: "Disrupt" }] }],
};
const art = new Map([["g", { name: "Gift", imageUri: "g.jpg" }], ["d", { name: "Disrupt", imageUri: "d.jpg" }]]);
type Props = Partial<Parameters<typeof HowDeckWins>[0]>;
const tree = (over: Props = {}) => (
  <CardDetailProvider fetchCard={async () => null}>
    <HowDeckWins plan={plan} art={art} note={null} onSave={async () => ({ ok: true })} {...over} />
  </CardDetailProvider>
);
const field = () => screen.getByLabelText(copy.ask) as HTMLTextAreaElement;
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

describe("HowDeckWins", () => {
  it("draws the plan over its groups of cards, and names what a Guided Build player picked", () => {
    const { rerender } = render(tree());
    expect(screen.getByRole("heading", { name: /How this deck wins/ })).toBeTruthy();
    expect(screen.getByText(plan.text)).toBeTruthy();
    expect(screen.getAllByTestId("synopsis-card-image")).toHaveLength(2);
    expect(screen.queryByText(/You built this deck/)).toBeNull();
    rerender(tree({ themes: ["Elves", "Graveyard", "Tokens"] }));
    expect(screen.getByText(/You built this deck/).textContent).toBe("You built this deck around Elves, Graveyard, and Tokens.");
    rerender(tree({ themes: ["Elves", "Graveyard"] }));
    expect(screen.getByText(/You built this deck/).textContent).toBe("You built this deck around Elves and Graveyard.");
  });

  it("saves a note in place: words held while it is out, then the saved note and its door", async () => {
    let answer: (r: DeckMutationResult) => void = () => {};
    const onSave = vi.fn(() => new Promise<DeckMutationResult>((r) => { answer = r; }));
    render(tree({ onSave }));
    press(copy.ask);
    expect(document.activeElement).toBe(field());
    expect((screen.getByRole("button", { name: copy.save }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(field(), { target: { value: "Never attack me." } });
    press(copy.save);
    const busy = screen.getByRole("button", { name: copy.saving });
    expect([busy.getAttribute("aria-busy"), (busy as HTMLButtonElement).disabled]).toEqual(["true", false]);
    fireEvent.click(busy);
    press(copy.cancel);
    expect(field().value).toBe("Never attack me.");
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith("Never attack me.");
    await act(async () => answer({ ok: true }));
    expect(screen.getByText("Never attack me.")).toBeTruthy();
    expect(screen.getByText(copy.usesNote)).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: copy.change }));
  });

  it("keeps the words under a refusal, and a thrown save says the same", async () => {
    const onSave = vi.fn().mockResolvedValueOnce({ ok: false, message: "No." }).mockRejectedValueOnce(new Error("offline"));
    render(tree({ onSave }));
    press(copy.ask);
    fireEvent.change(field(), { target: { value: "Go wide." } });
    await act(async () => press(copy.save));
    expect(screen.getByRole("alert").textContent).toBe("No.");
    expect(field().value).toBe("Go wide.");
    await act(async () => press(copy.save));
    expect(screen.getByRole("alert").textContent).toBe(howDeckWinsCopy.refused);
  });

  it("opens on the saved note, drops an edit on Cancel, and lets it be cleared", async () => {
    const onSave = vi.fn(async (): Promise<DeckMutationResult> => ({ ok: true }));
    render(tree({ note: "Go wide.", onSave }));
    press(copy.change);
    expect(field().value).toBe("Go wide.");
    fireEvent.change(field(), { target: { value: "Go tall." } });
    press(copy.cancel);
    expect(screen.getByText("Go wide.")).toBeTruthy();
    press(copy.change);
    fireEvent.change(field(), { target: { value: "" } });
    await act(async () => press(copy.save));
    expect(onSave).toHaveBeenCalledWith("");
    expect(screen.getByText(copy.usesPlan)).toBeTruthy();
  });

  it("hands typed words up when it closes over them, opens on them again, and lets go once they are saved or dropped", async () => {
    const onDraft = vi.fn();
    const first = render(tree({ onDraft }));
    press(copy.ask);
    fireEvent.change(field(), { target: { value: "Go wide." } });
    first.unmount();
    expect(onDraft).toHaveBeenLastCalledWith("Go wide.");
    const second = render(tree({ onDraft, draft: "Go wide." }));
    expect(field().value).toBe("Go wide.");
    press(copy.cancel);
    expect(onDraft).toHaveBeenLastCalledWith(null);
    second.unmount();
    render(tree({ onDraft, draft: "Go wide." }));
    onDraft.mockClear();
    await act(async () => press(copy.save));
    expect(onDraft).toHaveBeenLastCalledWith(null);
  });

  it("says a save refused after the full Overview closed to the page, with the words kept", async () => {
    let answer: (r: DeckMutationResult) => void = () => {};
    const onDraft = vi.fn();
    const onRefusedAway = vi.fn();
    const { unmount } = render(tree({ onDraft, onRefusedAway, onSave: () => new Promise((r) => { answer = r; }) }));
    press(copy.ask);
    fireEvent.change(field(), { target: { value: "Go wide." } });
    press(copy.save);
    unmount();
    await act(async () => answer({ ok: false, message: "No." }));
    expect(onRefusedAway).toHaveBeenCalledWith("No.");
    expect(onDraft).toHaveBeenLastCalledWith("Go wide.");
  });

  it("keeps a saved note reachable when the Overview was written without a plan", () => {
    render(tree({ plan: null, note: "Go wide." }));
    expect(screen.getByText("Go wide.")).toBeTruthy();
    expect(screen.getByRole("button", { name: copy.change })).toBeTruthy();
    expect(screen.queryByText(copy.usesPlan)).toBeNull();
  });
});
