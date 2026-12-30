import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { RULES_CHANGES_LOG, SCALE_NOW, rulesPageCopy } from "../../../lib/copy/rules-history";
import { RulesChanges, RulesRow } from "./rules-page";

describe("RulesChanges", () => {
  it("draws the brackets today, one tile per bracket, by the new names", () => {
    const { container } = render(<RulesChanges />);
    const scale = container.querySelector("[data-rules-scale]")!;
    for (const s of SCALE_NOW) expect(within(scale as HTMLElement).getByText(s.name)).toBeTruthy();
    expect(SCALE_NOW.map((s) => s.name)).toEqual(["Exhibition", "Battlecruiser", "Clash", "High-Power", "Unlimited"]);
  });

  it("draws every change, newest first, each anchored on its date", () => {
    const { container } = render(<RulesChanges />);
    const drawn = [...container.querySelectorAll("[data-rules-change]")].map((e) => e.getAttribute("data-rules-change"));
    expect(drawn).toEqual(RULES_CHANGES_LOG.map((c) => c.date));
    expect(drawn).toEqual([...drawn].sort().reverse());
  });

  it("draws your decks' moves on the newest change", () => {
    render(<RulesChanges moves={[{ id: "d1", name: "Yuriko Ninjas", art: null, from: [3], to: [4, 5] }]} />);
    expect(screen.getByText(rulesPageCopy.yourDecks(1))).toBeTruthy();
    expect(screen.getByText("Yuriko Ninjas")).toBeTruthy();
  });

  it("says so when none of your decks moved, and draws no box when there is no reading", () => {
    const { unmount } = render(<RulesChanges moves={[]} />);
    expect(screen.getByText(rulesPageCopy.yourDecksNone)).toBeTruthy();
    unmount();
    render(<RulesChanges />);
    expect(screen.queryByText(rulesPageCopy.yourDecksNone)).toBeNull();
  });

  it("anchors two posts of one day apart", () => {
    const { container } = render(<RulesChanges />);
    const ids = [...container.querySelectorAll("[data-rules-change]")].map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain("2026-12-14");
  });
});

describe("RulesRow", () => {
  it("links About's index to the rules page", () => {
    render(<RulesRow />);
    expect(screen.getByRole("link", { name: rulesPageCopy.row.press }).getAttribute("href")).toBe("/rules");
  });
});
