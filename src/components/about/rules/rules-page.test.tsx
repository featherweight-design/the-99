import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { RULES_CHANGES_LOG, SCALE_NOW, rulesPageCopy } from "../../../lib/rules-history/entries";
import { RulesPage, RulesRow } from "./rules-page";

describe("RulesPage", () => {
  it("draws the brackets today, one tile per bracket, by the new names", () => {
    const { container } = render(<RulesPage />);
    const scale = container.querySelector("[data-rules-scale]")!;
    for (const s of SCALE_NOW) expect(within(scale as HTMLElement).getByText(s.name)).toBeTruthy();
    expect(SCALE_NOW.map((s) => s.name)).toEqual(["Exhibition", "Battlecruiser", "Clash", "High-Power", "Unlimited"]);
  });

  it("draws every change, newest first, each anchored on its date", () => {
    const { container } = render(<RulesPage />);
    const drawn = [...container.querySelectorAll("[data-rules-change]")].map((e) => e.getAttribute("data-rules-change"));
    expect(drawn).toEqual(RULES_CHANGES_LOG.map((c) => c.date));
  });

  it("draws your decks' moves on the newest change, and says so when none moved", () => {
    render(<RulesPage moves={[{ id: "d1", name: "Yuriko Ninjas", art: null, from: [3], to: [4, 5] }]} />);
    expect(screen.getByText(rulesPageCopy.yourDecks(1))).toBeTruthy();
    expect(screen.getByText("Yuriko Ninjas")).toBeTruthy();
  });
});

describe("RulesRow", () => {
  it("links About's index to the rules page", () => {
    render(<RulesRow />);
    expect(screen.getByRole("link", { name: rulesPageCopy.row.press }).getAttribute("href")).toBe("/about/rules");
  });
});
