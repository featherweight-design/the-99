// Hidden from friends on the deck page header (friend decks README 4): the header's ⋯ menu handed the deck's status and
// the owner's rules. The worded mark left the chips row (deck header chips C1): the menu states it.
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CardDetailProvider } from "../cards/card-detail-provider";
import { socialCopy } from "../../lib/copy/social";
import { props } from "./spine-fixtures";

vi.mock("../../app/decks/tuning-actions", () => ({ saveDeckHeader: vi.fn(async () => ({ ok: true })) }));
vi.mock("../../app/cards/tag-actions", () => ({ searchTagCards: async () => [] }));
vi.mock("../../app/decks/hide-actions", () => ({ setDeckHiddenFromFriendsAction: vi.fn(async () => ({ ok: true })) }));

const { SpineDesktop } = await import("./spine-desktop");
const { SpineMobile } = await import("./spine-mobile");

const w = socialCopy.hideDeck;
const DEFAULTS = { seeDecks: true, seeUnfinished: false };
const spines = [["desktop", SpineDesktop], ["mobile", SpineMobile]] as const;

function draw(Spine: (typeof spines)[number][1], friendHide?: { hidden: boolean; prefs: typeof DEFAULTS }) {
  return render(
    <CardDetailProvider fetchCard={vi.fn().mockResolvedValue(null)}>
      <Spine {...props} friendHide={friendHide} />
    </CardDetailProvider>,
  );
}

describe.each(spines)("the %s header", (_, Spine) => {
  it("draws no worded mark in the header, hidden or not (deck header chips C1)", () => {
    const hidden = draw(Spine, { hidden: true, prefs: DEFAULTS });
    expect(hidden.container.querySelector("[data-hidden-from-friends]")).toBeNull();
    expect(within(hidden.container.querySelector("[data-spine-chips]") as HTMLElement).queryByText(w.row)).toBeNull();
    hidden.unmount();
    const off = draw(Spine);
    expect(off.container.querySelector("[data-hidden-from-friends]")).toBeNull();
  });

  it("hands the menu the deck's status: a Building deck under the default rules is explained, not a checkbox", () => {
    const { unmount } = draw(Spine, { hidden: false, prefs: DEFAULTS });
    fireEvent.click(screen.getByRole("button", { name: "Actions for Atraxa Superfriends" }));
    expect(screen.getByRole("link", { name: w.settingsAria(w.settings.building) }).getAttribute("href")).toBe("/settings#settings-decks-unfinished");
    unmount();
    draw(Spine, { hidden: false, prefs: { seeDecks: true, seeUnfinished: true } });
    fireEvent.click(screen.getByRole("button", { name: "Actions for Atraxa Superfriends" }));
    expect(screen.getByRole("checkbox", { name: w.row }).getAttribute("aria-checked")).toBe("false");
  });

  it("draws no menu row with the switch off", () => {
    draw(Spine);
    fireEvent.click(screen.getByRole("button", { name: "Actions for Atraxa Superfriends" }));
    expect(screen.queryByText(w.row)).toBeNull();
  });
});
