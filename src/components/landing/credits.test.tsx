import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { landingCopy } from "../../lib/copy/landing";
import type { LandingClaims } from "../../lib/public/landing-claims";
import { indexRows } from "../../lib/copy-editor/match";
import type { EditorRow } from "../../lib/copy-editor/rows";
import { scanPage } from "../copy-editor/scan";
import { Credits, coversEveryToolOnce, coversEveryToolThreeTimes, coversEveryToolTwice } from "./credits";
import { listedTools, runCost } from "../../lib/landing/tools";

const ON: LandingClaims = { welcome: { units: 15, days: 30 }, buying: { pack: { units: 40, priceCents: 500 }, plan: { units: 50, priceCents: 500 } }, suggestedTwo: true, upgrade: null, publicPages: true };
const c = landingCopy.credits;

const textRow = (key: string, text: string): EditorRow => ({ key, kind: "text", text, placeholders: [], context: "", readOnly: "" });

describe("Credits", () => {
  // Suggested changes is 2 of the five tools' 6 credits, so three runs of each take 18.
  const THREE: LandingClaims = { ...ON, welcome: { units: 18, days: 30 } };

  it("draws each line of the value sentence as its own text node, so the copy editor finds both rows", () => {
    render(<Credits claims={THREE} />);
    const index = indexRows([textRow("landing#enough", c.enough), textRow("landing#keepGoing", c.keepGoing)]);
    const found = scanPage(index, screen.getByTestId("landing-value")).map((e) => e.matches[0].row.key);
    expect(found).toEqual(["landing#enough", "landing#keepGoing"]);
    const p = screen.getByText(c.keepGoing).parentElement;
    expect(p).toHaveTextContent(`${c.enough} ${c.keepGoing}`);
  });

  it("leads with the welcome credits, then the daily credit, then the columns", () => {
    render(<Credits claims={ON} />);
    const value = screen.getByTestId("landing-value");
    expect(within(value).getByText(c.welcome.label)).toBeInTheDocument();
    expect(within(value).getByText(c.welcome.note(30))).toBeInTheDocument();
    expect(within(value).getByText(c.daily.label)).toBeInTheDocument();
    expect(within(value).getByText(c.daily.note)).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual([c.free.title, `${c.paid.title}${c.paid.chip}`]);
  });

  it("says one free credit a day that comes back after 24 hours, never +1 or a free run", () => {
    render(<Credits claims={ON} />);
    const daily = within(screen.getByTestId("landing-value")).getByText(c.daily.label);
    expect(daily.parentElement?.querySelector("b")?.textContent).toBe(c.daily.figure);
    expect(daily.parentElement).toHaveTextContent(c.daily.note);
    const text = screen.getByTestId("landing-credits").textContent ?? "";
    expect(text).not.toMatch(/\+1|free run|every day/i);
  });

  it("draws the three-times sentence only for a grant that covers it, never for the shipped 15", () => {
    const { unmount } = render(<Credits claims={THREE} />);
    expect(screen.getByText(c.enough)).toBeInTheDocument();
    unmount();
    render(<Credits claims={ON} />);
    expect(screen.queryByText(/three times/)).toBeNull();
  });

  it("omits every welcome line when welcome credits are off, and the three-times claim with it", () => {
    render(<Credits claims={{ ...ON, welcome: null }} />);
    expect(screen.queryByText(c.welcome.label)).toBeNull();
    expect(screen.queryByText(/three times/)).toBeNull();
    expect(screen.getByText(c.daily.label)).toBeInTheDocument();
  });

  it("draws the chip on the credits column: 1–2 per run under the 2-credit rule", () => {
    render(<Credits claims={ON} />);
    expect(screen.getByText(c.paid.chip)).toBeInTheDocument();
    expect(screen.queryByText(c.paid.chipOne)).toBeNull();
  });

  it("with welcome credits off and payments on, the buy line has its own words, not Keep going", () => {
    render(<Credits claims={{ ...ON, welcome: null }} />);
    expect(screen.getByText(new RegExp(c.moreCredits))).toBeInTheDocument();
    expect(screen.queryByText(new RegExp(c.keepGoing))).toBeNull();
  });

  it("omits the pack and plan line and the price link when payments are off", () => {
    render(<Credits claims={{ ...ON, buying: null }} />);
    expect(screen.queryByRole("button", { name: c.costLink })).toBeNull();
    expect(screen.queryByText(new RegExp(c.keepGoing))).toBeNull();
    expect(screen.queryByText(new RegExp(c.moreCredits))).toBeNull();
  });

  it("draws the link only when payments are on, and puts no price on the page itself", () => {
    render(<Credits claims={ON} />);
    expect(screen.getByRole("button", { name: c.costLink })).toBeInTheDocument();
    expect(screen.getByTestId("landing-credits").textContent).not.toMatch(/\$\d/);
  });

  it("states the cost of each paid tool, Suggested changes as 1 or 2 credits", () => {
    render(<Credits claims={ON} />);
    expect(screen.getByText(c.suggestedV2)).toBeInTheDocument();
    expect(screen.getAllByText(c.one)).toHaveLength(4);
  });

  it("draws the picture only for a grant of exactly three runs of the five tools", () => {
    expect(coversEveryToolThreeTimes({ units: 18, days: 30 }, true)).toBe(true);
    expect(coversEveryToolThreeTimes({ units: 15, days: 30 }, true)).toBe(false);
    expect(coversEveryToolThreeTimes(null, true)).toBe(false);
    render(<Credits claims={{ ...ON, welcome: { units: 10, days: 30 } }} />);
    expect(screen.queryByText(c.threeTimes(10))).toBeNull();
    render(<Credits claims={THREE} />);
    expect(screen.getByText(c.threeTimes(18))).toBeInTheDocument();
  });

  it("opens and closes the cost sheet with the figures it was handed", () => {
    render(<Credits claims={{ ...ON, buying: { pack: { units: 40, priceCents: 500 }, plan: { units: 50, priceCents: 500 } } }} />);
    act(() => { fireEvent.click(screen.getByRole("button", { name: c.costLink })); });
    const dialog = screen.getByRole("dialog", { name: landingCopy.sheet.title });
    expect(within(dialog).getByText("$5")).toBeInTheDocument();
    expect(within(dialog).getByText("$5 a month")).toBeInTheDocument();
    expect(within(dialog).getByText(landingCopy.sheet.pack.line(40))).toBeInTheDocument();
    expect(within(dialog).getByText(landingCopy.sheet.plan.line(50))).toBeInTheDocument();
  });

  describe("with Upgrade this precon listed (addendum credits, R1b)", () => {
    const UP: LandingClaims = { ...ON, upgrade: { units: 2 } };
    it("lists the tools from the most credits to the fewest (Hugh, 2026-12-26), with their tips", () => {
      render(<Credits claims={UP} />);
      const rows = screen.getAllByRole("listitem").map((li) => li.textContent ?? "").filter((t) => t.includes("credit"));
      const paid = listedTools({ units: 2 });
      expect(paid.map((t) => runCost(t, true, 2))).toEqual([3, 2, 2, 1, 1, 1, 1]);
      expect(paid.slice(0, 3).map((t) => t.id)).toEqual(["guided", "upgrade", "suggested"]);
      expect(listedTools({ units: 2 }, "up").map((t) => runCost(t, true, 2))).toEqual([1, 1, 1, 1, 2, 2, 3]);
      paid.forEach((t, i) => expect(rows.at(i - paid.length)).toContain("row" in t ? t.row : t.name));
      const first = rows.at(-paid.length);
      expect(first).toContain(landingCopy.guidedTool.name);
      expect(first).toContain(landingCopy.credits.many(3));
      fireEvent.click(screen.getByRole("button", { name: landingCopy.tip.open(landingCopy.upgradeTool.name) }));
      expect(screen.getByText(landingCopy.upgradeTool.tip)).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: landingCopy.tip.open(landingCopy.guidedTool.name) }));
      expect(screen.getByText(landingCopy.guidedTool.tip)).toBeInTheDocument();
    });
    it("draws the cost strip, never the three-times picture, and no twice sentence for the shipped grant of 15 (22 covers twice: guided costs 3, Suggested changes 2)", () => {
      const { unmount } = render(<Credits claims={UP} />);
      expect(screen.getByText(c.costStrip)).toBeInTheDocument();
      expect(screen.queryByText(c.threeTimes(15))).toBeNull();
      expect(screen.queryByText(/at least twice/)).toBeNull();
      unmount();
      render(<Credits claims={{ ...UP, welcome: { units: 22, days: 30 } }} />);
      expect(screen.getByText(c.twice)).toBeInTheDocument();
      expect(screen.queryByText(/three times over/)).toBeNull();
    });
    it("reads 1–3 per run on the chip while the Guided build is listed (guided v2 at 3)", () => {
      render(<Credits claims={UP} />);
      expect(screen.getByText(c.paid.chipGuided)).toBeInTheDocument();
      expect(screen.queryByText(c.paid.chip)).toBeNull();
    });
    it("says twice only when the grant covers every tool twice (22 for the seven, guided at 3)", () => {
      expect(coversEveryToolTwice({ units: 22, days: 30 }, { units: 2 }, true)).toBe(true);
      expect(coversEveryToolTwice({ units: 21, days: 30 }, { units: 2 }, true)).toBe(false);
      expect(coversEveryToolTwice(null, { units: 2 }, true)).toBe(false);
      render(<Credits claims={{ ...UP, welcome: { units: 21, days: 30 } }} />);
      expect(screen.queryByText(/at least twice/)).toBeNull();
      expect(screen.getByText(c.costStrip)).toBeInTheDocument();
    });
    it("says once only when the grant covers every tool once: 11 for the seven, so never the launch grant of 10", () => {
      expect(coversEveryToolOnce({ units: 11, days: 30 }, { units: 2 }, true)).toBe(true);
      expect(coversEveryToolOnce({ units: 10, days: 30 }, { units: 2 }, true)).toBe(false);
    });
    it("with welcome credits off draws no strip, and the row and its cost still show", () => {
      render(<Credits claims={{ ...UP, welcome: null }} />);
      expect(screen.queryByText(c.costStrip)).toBeNull();
      expect(screen.getAllByText(landingCopy.credits.many(2))).toHaveLength(1);
      expect(screen.getAllByText(landingCopy.credits.suggestedV2)).toHaveLength(1);
      expect(screen.getAllByText(landingCopy.credits.many(3))).toHaveLength(1);
    });
    it("off, the section is as shipped: the five paid rows, no strip, no Upgrade or Guided build", () => {
      render(<Credits claims={ON} />);
      const paid = screen.getAllByRole("button", { name: /^What is / }).map((b) => b.getAttribute("aria-label"));
      expect(paid).toEqual(listedTools(null).map((t) => landingCopy.tip.open(t.name)));
      expect(screen.queryByText(landingCopy.upgradeTool.name)).toBeNull();
      expect(screen.queryByText(landingCopy.guidedTool.name)).toBeNull();
      expect(screen.queryByText(c.costStrip)).toBeNull();
      expect(screen.queryByText(c.threeTimes(15))).toBeNull();
      expect(screen.getByText(c.paid.chip)).toBeInTheDocument();
      expect(listedTools(null).map((t) => t.id).sort()).toEqual(landingCopy.tools.map((t) => t.id).sort());
    });
  });
});
