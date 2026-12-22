import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { GuidedSheet, THEMES_MAX, type CommanderReadState } from "./guided-sheet";
import { guidedBuildCopy } from "../../../lib/copy/guided-build";
import type { CarryIn } from "../../../lib/guided/carry-in";
import type { GuidedPicks } from "../../../lib/guided/run";
import { strategiesCopy } from "../../../lib/copy/strategies";

const LANDS = strategiesCopy.known["lands-matter"];

const copy = guidedBuildCopy.sheet;
const backing = [{ oracleId: "o1", name: "Sword of Fire and Ice" }];
const strategies = [
  { key: "equipment", label: "Equipment", blurb: "Suit up.", source: "edhrec", backing },
  { key: "auras", label: "Auras", blurb: "Enchant.", source: "edhrec", backing },
  { key: "tokens", label: "Tokens", blurb: "Go wide.", source: "edhrec", backing },
  { key: "artifacts", label: "Artifacts", blurb: "Artifacts.", source: "edhrec", backing },
] as never;
const carry: CarryIn = { strategyKey: null, bracket: 3, poolMode: "cap", budgetCents: null, kept: [], direction: null, themes: [] };
const read = (themes: { label: string; key: string | null }[], notes: string[] = []): CommanderReadState => ({
  at: "read",
  read: { themes: themes.map((t) => ({ ...t, cardWord: null, target: 10, why: "x" })), notes },
});

function sheet(commanderRead: CommanderReadState | undefined, onConfirm: (p: GuidedPicks) => void = () => {}) {
  return render(<GuidedSheet commanderName="Dogmeat" deckName="Scrappy" strategies={strategies} carry={carry} extraKept={[]} keeps={[]} pending={false} onConfirm={onConfirm} onClose={() => {}} commanderRead={commanderRead} />);
}
const next = () => screen.getByRole("button", { name: copy.next.bracket }) as HTMLButtonElement;

describe("GuidedSheet commander read (addendum-ready-trust S1 to S5)", () => {
  it("draws Built around in the read's short lines where it has them (addendum-ready-cards K7)", () => {
    const at = read([{ label: "Equipment", key: "equipment" }], ["Dogmeat rewards both auras and equipment."]);
    if (at.at !== "read") throw new Error("fixture");
    sheet({ ...at, read: { ...at.read, notesShort: ["Auras count too."] } });
    const box = screen.getByTestId("commander-read");
    expect(box.textContent).toContain("Auras count too.");
    expect(box.textContent).not.toContain("Dogmeat rewards both auras and equipment.");
  });

  it("draws the read's themes as removable chips, lead first, and its notes under Built around (S1, S2)", () => {
    sheet(read([{ label: "Equipment", key: "equipment" }, { label: "Auras", key: "auras" }], ["Dogmeat rewards both auras and equipment."]));
    const box = screen.getByTestId("commander-read");
    expect(box.textContent).toContain(copy.read.head("Dogmeat"));
    expect(screen.getByRole("button", { name: copy.read.removeAria("Equipment") })).toBeTruthy();
    expect(screen.getByRole("button", { name: copy.read.removeAria("Auras") })).toBeTruthy();
    expect(box.textContent).toContain(copy.read.notes);
    expect(box.textContent).toContain("Dogmeat rewards both auras and equipment.");
    expect(screen.queryByRole("radiogroup", { name: copy.strategy.q })).toBeNull();
    expect(next().disabled).toBe(false);
  });

  it("removes a theme, offers Put back, and holds Next once none is left (S1, S3)", () => {
    sheet(read([{ label: "Equipment", key: "equipment" }]));
    fireEvent.click(screen.getByRole("button", { name: copy.read.removeAria("Equipment") }));
    expect(screen.getByText(copy.read.none)).toBeTruthy();
    expect(screen.getByText(copy.read.removed(["Equipment"]))).toBeTruthy();
    expect(next().disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: copy.read.putBack }));
    expect(screen.getByRole("button", { name: copy.read.removeAria("Equipment") })).toBeTruthy();
    expect(next().disabled).toBe(false);
  });

  it("adds offered strategies up to three, then holds the rest with its reason (S3)", () => {
    sheet(read([{ label: "Equipment", key: "equipment" }]));
    expect(screen.queryByRole("button", { name: copy.read.addAria("Equipment") })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: copy.read.addAria("Auras") }));
    fireEvent.click(screen.getByRole("button", { name: copy.read.addAria("Tokens") }));
    expect(THEMES_MAX).toBe(3);
    expect((screen.getByRole("button", { name: copy.read.addAria("Artifacts") }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(copy.read.full)).toBeTruthy();
  });

  it("moves focus to the read's head after a press that unmounts its button", () => {
    sheet(read([{ label: "Equipment", key: "equipment" }]));
    fireEvent.click(screen.getByRole("button", { name: copy.read.removeAria("Equipment") }));
    expect(document.activeElement?.textContent).toBe(copy.read.head("Dogmeat"));
  });

  it("keeps a removed theme listed when Put back has no room for it", () => {
    sheet(read([{ label: "Equipment", key: "equipment" }, { label: "Auras", key: "auras" }, { label: "Tokens", key: "tokens" }]));
    fireEvent.click(screen.getByRole("button", { name: copy.read.removeAria("Equipment") }));
    fireEvent.click(screen.getByRole("button", { name: copy.read.addAria("Artifacts") }));
    fireEvent.click(screen.getByRole("button", { name: copy.read.putBack }));
    expect(screen.queryByRole("button", { name: copy.read.removeAria("Equipment") })).toBeNull();
    expect(screen.getByText(copy.read.removed(["Equipment"]))).toBeTruthy();
  });

  it("holds Next when the read goes out again after the player changed the themes (S4)", () => {
    const { rerender } = sheet(read([{ label: "Equipment", key: "equipment" }]));
    fireEvent.click(screen.getByRole("button", { name: copy.read.addAria("Auras") }));
    expect(next().disabled).toBe(false);
    rerender(<GuidedSheet commanderName="Dogmeat" deckName="Scrappy" strategies={strategies} carry={carry} extraKept={[]} keeps={[]} pending={false} onConfirm={() => {}} onClose={() => {}} commanderRead={{ at: "reading" }} />);
    expect(next().disabled).toBe(true);
  });

  it("holds Next while the read is out (S4)", () => {
    sheet({ at: "reading" });
    expect(screen.getByText(copy.read.reading("Dogmeat"))).toBeTruthy();
    expect(next().disabled).toBe(true);
  });

  it("falls back to the shipped single pick when the read failed or is absent (S4)", () => {
    const { unmount } = sheet({ at: "failed" });
    expect(screen.getByRole("radiogroup", { name: copy.strategy.q })).toBeTruthy();
    unmount();
    sheet(undefined);
    expect(screen.getByRole("radiogroup", { name: copy.strategy.q })).toBeTruthy();
    expect(screen.queryByTestId("commander-read")).toBeNull();
  });

  it("names the lead in the tracker and the confirm, and hands the themes on (S5)", () => {
    const confirm = vi.fn();
    sheet(read([{ label: "Equipment", key: "equipment" }, { label: "Auras", key: "auras" }]), confirm);
    fireEvent.click(next());
    expect(screen.getByText(copy.read.tracker("Equipment", 1))).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: copy.next.cards }));
    fireEvent.click(screen.getByRole("button", { name: copy.confirm.press("Equipment") }));
    expect(confirm).toHaveBeenCalledTimes(1);
    const picks = confirm.mock.calls[0]![0] as GuidedPicks;
    expect(picks.strategyKey).toBe("equipment");
    expect(picks.themes).toEqual([{ label: "Equipment", key: "equipment" }, { label: "Auras", key: "auras" }]);
  });

  it("builds toward the first theme an offered strategy names when the lead is a plain theme", () => {
    const confirm = vi.fn();
    sheet(read([{ label: "Scrappy survivors", key: null }, { label: "Auras", key: "auras" }]), confirm);
    expect(screen.getByRole("button", { name: copy.read.removeAria("Scrappy survivors") })).toBeTruthy();
    fireEvent.click(next());
    fireEvent.click(screen.getByRole("button", { name: copy.next.cards }));
    fireEvent.click(screen.getByRole("button", { name: copy.confirm.press("Scrappy survivors") }));
    expect((confirm.mock.calls[0]![0] as GuidedPicks).strategyKey).toBe("auras");
  });

  describe("with Help me choose's answers, or nothing offered", () => {
    const answers = [{ label: LANDS.label, key: "lands-matter" }, { label: "Landfall", key: "landfall" }];
    const failed: CommanderReadState = { at: "failed" };
    const draw = (commanderRead: CommanderReadState, over: { themes?: CarryIn["themes"]; offers?: never; onConfirm?: (p: GuidedPicks) => void; onRetry?: () => void } = {}) =>
      render(<GuidedSheet commanderName="Dogmeat" deckName="Scrappy" strategies={over.offers ?? ([] as never)} carry={{ ...carry, themes: over.themes ?? [] }} extraKept={[]} keeps={[]} pending={false} onConfirm={over.onConfirm ?? (() => {})} onClose={() => {}} commanderRead={commanderRead} onCommanderReadRetry={over.onRetry} />);
    const chips = () => screen.getAllByRole("button", { name: /^Remove / }).map((b) => b.getAttribute("aria-label"));

    it("opens on the answered themes first, then the read's, once each, three at most, and builds toward the first", () => {
      const confirm = vi.fn();
      // The read has no key for Landfall when nothing was offered: it is the answered one again.
      draw(read([{ label: "Landfall", key: null }, { label: "Charge counters", key: null }, { label: "Flying", key: null }]), { themes: answers, onConfirm: confirm });
      expect(chips()).toEqual([LANDS.label, "Landfall", "Charge counters"].map((l) => copy.read.removeAria(l)));
      expect(screen.getByText(copy.read.lineAnswers(`${LANDS.label} and Landfall`))).toBeTruthy();
      fireEvent.click(next());
      fireEvent.click(screen.getByRole("button", { name: copy.next.cards }));
      fireEvent.click(screen.getByRole("button", { name: copy.confirm.press(LANDS.label) }));
      expect(confirm.mock.calls[0]![0]).toMatchObject({ strategyKey: "lands-matter", themes: [...answers, { label: "Charge counters", key: null }] });
    });

    it("keeps the answers as your themes when the read failed, offers or not", () => {
      const { unmount } = draw(failed, { themes: answers });
      expect(screen.getByText(copy.read.headUnread)).toBeTruthy();
      expect(next().disabled).toBe(false);
      unmount();
      draw(failed, { themes: answers, offers: strategies });
      expect(screen.getByText(copy.read.headUnread)).toBeTruthy();
      expect(screen.getByRole("button", { name: copy.read.addAria("Tokens") })).toBeTruthy();
    });

    it("with no theme from anywhere, says so, holds Next and reads again on the press", () => {
      const retry = vi.fn();
      draw(failed, { onRetry: retry });
      expect(screen.getByText(copy.read.unread("Dogmeat"))).toBeTruthy();
      expect(screen.queryByRole("radiogroup", { name: copy.strategy.q })).toBeNull();
      expect(next().disabled).toBe(true);
      fireEvent.click(screen.getByRole("button", { name: copy.read.readAgain }));
      expect(retry).toHaveBeenCalledTimes(1);
    });
  });
});
