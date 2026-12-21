import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { landingCopy } from "../../lib/copy/landing";
import type { LandingClaims } from "../../lib/public/landing-claims";
import { indexRows } from "../../lib/copy-editor/match";
import type { EditorRow } from "../../lib/copy-editor/rows";
import { scanPage } from "../copy-editor/scan";
import { Credits, coversEveryToolThreeTimes, coversEveryToolTwice, listedTools } from "./credits";

const ON: LandingClaims = { welcome: { units: 15, days: 30 }, buying: { pack: { units: 40, priceCents: 500 }, plan: { units: 50, priceCents: 500 } }, suggestedTwo: true, upgrade: null, publicPages: true };
const c = landingCopy.credits;

const textRow = (key: string, text: string): EditorRow => ({ key, kind: "text", text, placeholders: [], context: "", readOnly: "" });

describe("Credits", () => {
  it("draws each line of the value sentence as its own text node, so the copy editor finds both rows", () => {
    render(<Credits claims={ON} />);
    const index = indexRows([textRow("landing#enoughV2", c.enoughV2), textRow("landing#keepGoing", c.keepGoing)]);
    const found = scanPage(index, screen.getByTestId("landing-value")).map((e) => e.matches[0].row.key);
    expect(found).toEqual(["landing#enoughV2", "landing#keepGoing"]);
    const p = screen.getByText(c.keepGoing).parentElement;
    expect(p).toHaveTextContent(`${c.enoughV2} ${c.keepGoing}`);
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

  it("draws the three-times sentence with its Suggested changes qualifier only while the 2-credit rule is live", () => {
    const { unmount } = render(<Credits claims={ON} />);
    expect(screen.getByText(new RegExp(c.enoughV2.replace(/[()]/g, "\\$&")))).toBeInTheDocument();
    unmount();
    render(<Credits claims={{ ...ON, suggestedTwo: false }} />);
    expect(screen.getByText(new RegExp(c.enough))).toBeInTheDocument();
    expect(screen.queryByText(/up to 10 changes/)).toBeNull();
  });

  it("omits every welcome line when welcome credits are off, and the three-times claim with it", () => {
    render(<Credits claims={{ ...ON, welcome: null }} />);
    expect(screen.queryByText(c.welcome.label)).toBeNull();
    expect(screen.queryByText(/three times/)).toBeNull();
    expect(screen.getByText(c.daily.label)).toBeInTheDocument();
  });

  it("draws the chip on the credits column: 1–2 per run under the 2-credit rule, 1 per run without it", () => {
    const { unmount } = render(<Credits claims={ON} />);
    expect(screen.getByText(c.paid.chip)).toBeInTheDocument();
    unmount();
    render(<Credits claims={{ ...ON, suggestedTwo: false }} />);
    expect(screen.getByText(c.paid.chipOne)).toBeInTheDocument();
    expect(screen.queryByText(c.paid.chip)).toBeNull();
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

  it("states the cost of each paid tool, Suggested changes as 1 to 2 credits only under the 2-credit rule", () => {
    const { unmount } = render(<Credits claims={ON} />);
    expect(screen.getByText(c.suggestedV2)).toBeInTheDocument();
    unmount();
    render(<Credits claims={{ ...ON, suggestedTwo: false }} />);
    expect(screen.queryByText(c.suggestedV2)).toBeNull();
    expect(screen.getAllByText(c.one)).toHaveLength(5);
  });

  it("draws the picture only for a grant of exactly three runs of the five tools", () => {
    expect(coversEveryToolThreeTimes({ units: 15, days: 30 })).toBe(true);
    expect(coversEveryToolThreeTimes({ units: 10, days: 30 })).toBe(false);
    expect(coversEveryToolThreeTimes(null)).toBe(false);
    render(<Credits claims={{ ...ON, welcome: { units: 10, days: 30 } }} />);
    expect(screen.queryByText(c.threeTimes(10))).toBeNull();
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
    it("lists it, then the Guided build last (About R2, G7), at 2 and 3 credits (guided v2), with their tips", () => {
      render(<Credits claims={UP} />);
      const rows = screen.getAllByRole("listitem").map((li) => li.textContent ?? "").filter((t) => t.includes("credit"));
      expect(rows.at(-2)).toContain(landingCopy.upgradeTool.name);
      expect(rows.at(-2)).toContain(landingCopy.credits.many(2));
      expect(rows.at(-1)).toContain(landingCopy.guidedTool.name);
      expect(rows.at(-1)).toContain(landingCopy.credits.many(3));
      fireEvent.click(screen.getByRole("button", { name: landingCopy.tip.open(landingCopy.upgradeTool.name) }));
      expect(screen.getByText(landingCopy.upgradeTool.tip)).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: landingCopy.tip.open(landingCopy.guidedTool.name) }));
      expect(screen.getByText(landingCopy.guidedTool.tip)).toBeInTheDocument();
    });
    it("draws the cost strip, never the three-times picture, and no twice sentence for the shipped grant of 15 (20 covers twice since guided costs 3)", () => {
      const { unmount } = render(<Credits claims={UP} />);
      expect(screen.getByText(c.costStrip)).toBeInTheDocument();
      expect(screen.queryByText(c.threeTimes(15))).toBeNull();
      expect(screen.queryByText(/at least twice/)).toBeNull();
      unmount();
      render(<Credits claims={{ ...UP, welcome: { units: 20, days: 30 } }} />);
      expect(screen.getByText(new RegExp(c.twiceV2.replace(/[()]/g, "\\$&")))).toBeInTheDocument();
      expect(screen.queryByText(/three times over/)).toBeNull();
    });
    it("reads 1–3 per run on the chip while the Guided build is listed, even without the 2-credit rule", () => {
      render(<Credits claims={{ ...UP, suggestedTwo: false, welcome: { units: 20, days: 30 } }} />);
      expect(screen.getByText(c.paid.chipGuided)).toBeInTheDocument();
      expect(screen.getByText(new RegExp(c.twice))).toBeInTheDocument();
    });
    it("says twice only when the grant covers every tool twice at its low cost (20 of the seven, guided at 3)", () => {
      expect(coversEveryToolTwice({ units: 20, days: 30 }, { units: 2 })).toBe(true);
      expect(coversEveryToolTwice({ units: 19, days: 30 }, { units: 2 })).toBe(false);
      expect(coversEveryToolTwice(null, { units: 2 })).toBe(false);
      render(<Credits claims={{ ...UP, welcome: { units: 19, days: 30 } }} />);
      expect(screen.queryByText(/at least twice/)).toBeNull();
      expect(screen.getByText(c.costStrip)).toBeInTheDocument();
    });
    it("with welcome credits off draws no strip, and the row and its cost still show", () => {
      render(<Credits claims={{ ...UP, welcome: null }} />);
      expect(screen.queryByText(c.costStrip)).toBeNull();
      expect(screen.getAllByText(landingCopy.credits.many(2))).toHaveLength(1);
      expect(screen.getAllByText(landingCopy.credits.many(3))).toHaveLength(1);
    });
    it("off, the section is as shipped: the five paid rows, the three-times picture, no strip, no Upgrade or Guided build", () => {
      render(<Credits claims={ON} />);
      const paid = screen.getAllByRole("button", { name: /^What is / }).map((b) => b.getAttribute("aria-label"));
      expect(paid).toEqual(landingCopy.tools.map((t) => landingCopy.tip.open(t.name)));
      expect(screen.queryByText(landingCopy.upgradeTool.name)).toBeNull();
      expect(screen.queryByText(landingCopy.guidedTool.name)).toBeNull();
      expect(screen.queryByText(c.costStrip)).toBeNull();
      expect(screen.getByText(c.threeTimes(15))).toBeInTheDocument();
      expect(screen.getByText(c.paid.chip)).toBeInTheDocument();
      expect(listedTools(null)).toBe(landingCopy.tools);
    });
  });
});
