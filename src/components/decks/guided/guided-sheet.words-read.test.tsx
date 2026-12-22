import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { GuidedSheet } from "./guided-sheet";
import { guidedBuildCopy } from "../../../lib/copy/guided-build";
import { wordsReadCopy } from "../../../lib/copy/words-read";
import type { CarryIn } from "../../../lib/guided/carry-in";
import type { WordsReadState } from "../../../lib/words/state";

const copy = guidedBuildCopy.sheet;
const strategies = [{ key: "artifacts", label: "Artifacts", blurb: "Play many artifacts.", source: "edhrec", backing: [{ oracleId: "o1", name: "Etherium Sculptor" }] }] as never;
const carry: CarryIn = { strategyKey: "artifacts", bracket: 3, poolMode: "cap", budgetCents: null, kept: [], direction: null, themes: [] };

function toCards(read: WordsReadState, onLeaveStrategy: (w: string) => void = () => {}, direction = "Keep Approach of the Second Sun") {
  render(<GuidedSheet onLeaveStrategy={onLeaveStrategy} commanderName="Brago" deckName="Brago" strategies={strategies} carry={carry} extraKept={[]} keeps={[]} pending={false} onConfirm={() => {}} onClose={() => {}} direction={direction} read={read} />);
  fireEvent.click(screen.getByRole("button", { name: copy.next.bracket }));
  fireEvent.click(screen.getByRole("button", { name: copy.next.cards }));
}

describe("GuidedSheet words read back (D9)", () => {
  it("holds the confirm press unavailable while the words are read, with its reason in the foot (C6)", () => {
    toCards({ at: "reading" });
    const press = screen.getByRole("button", { name: copy.confirm.press("Artifacts") }) as HTMLButtonElement;
    expect(press.disabled).toBe(true);
    expect(screen.getByText(wordsReadCopy.footReading)).toBeTruthy();
  });

  it("lets the build go once the read lands, the chips inside You wrote (C2)", () => {
    toCards({ at: "read", read: { wordsKey: "w", chips: [{ id: "k", hard: true, label: "Keep Approach of the Second Sun", rule: { kind: "keep", oracleId: "o9", name: "Approach of the Second Sun" } }] }, removed: [] });
    const press = screen.getByRole("button", { name: copy.confirm.press("Artifacts") }) as HTMLButtonElement;
    expect(press.disabled).toBe(false);
    expect(screen.getByTestId("guided-wrote").querySelector("[data-testid='words-read']")).not.toBeNull();
  });

  it("keeps the confirm live when the read failed (C8)", () => {
    toCards({ at: "failed" });
    expect((screen.getByRole("button", { name: copy.confirm.press("Artifacts") }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("tells the parent the words when Next leaves the Strategy step (C1)", () => {
    const leave = vi.fn();
    toCards({ at: "idle" }, leave);
    expect(leave).toHaveBeenCalledTimes(1);
    expect(leave).toHaveBeenCalledWith("Keep Approach of the Second Sun");
  });

  it("does not hold the confirm for a read whose words were cleared", () => {
    toCards({ at: "reading" }, () => {}, "");
    expect((screen.getByRole("button", { name: copy.confirm.press("Artifacts") }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryByText(wordsReadCopy.footReading)).toBeNull();
  });
});
