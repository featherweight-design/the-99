import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { landingCopy } from "../../lib/copy/landing";
import type { LandingClaims } from "../../lib/public/landing-claims";
import { indexRows } from "../../lib/copy-editor/match";
import type { EditorRow } from "../../lib/copy-editor/rows";
import { scanPage } from "../copy-editor/scan";
import { Credits, coversEveryToolTwice, listedTools } from "./credits";

const ON: LandingClaims = { welcome: { units: 15, days: 30 }, buying: { pack: { units: 40, priceCents: 500 }, plan: { units: 50, priceCents: 500 } }, suggestedTwo: true, upgrade: null, publicPages: true };
const c = landingCopy.credits;

const textRow = (key: string, text: string): EditorRow => ({ key, kind: "text", text, placeholders: [], context: "", readOnly: "" });

describe("Credits", () => {
  it("draws each line of the value sentence as its own text node, so the copy editor finds both rows", () => {
    render(<Credits claims={ON} />);
    const index = indexRows([textRow("landing#twiceV2", c.twiceV2), textRow("landing#keepGoing", c.keepGoing)]);
    const found = scanPage(index, screen.getByTestId("landing-value")).map((e) => e.matches[0].row.key);
    expect(found).toEqual(["landing#twiceV2", "landing#keepGoing"]);
    const p = screen.getByText(c.keepGoing).parentElement;
    expect(p).toHaveTextContent(`${c.twiceV2} ${c.keepGoing}`);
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

  it("draws the twice sentence with its nearly qualifier only while the 2-credit rule is live", () => {
    const { unmount } = render(<Credits claims={ON} />);
    expect(screen.getByText(new RegExp(c.twiceV2))).toBeInTheDocument();
    unmount();
    render(<Credits claims={{ ...ON, suggestedTwo: false }} />);
    expect(screen.getByText(new RegExp(c.twice))).toBeInTheDocument();
    expect(screen.queryByText(/nearly/)).toBeNull();
  });

  it("omits every welcome line when welcome credits are off, and the twice claim and cost strip with it", () => {
    render(<Credits claims={{ ...ON, welcome: null }} />);
    expect(screen.queryByText(c.welcome.label)).toBeNull();
    expect(screen.queryByText(/at least twice/)).toBeNull();
    expect(screen.queryByText(c.costStrip)).toBeNull();
    expect(screen.getByText(c.daily.label)).toBeInTheDocument();
  });

  it("draws the chip on the credits column as 1–2 per run, with or without the 2-credit rule (the Guided build takes 2)", () => {
    const { unmount } = render(<Credits claims={ON} />);
    expect(screen.getByText(c.paid.chip)).toBeInTheDocument();
    unmount();
    render(<Credits claims={{ ...ON, suggestedTwo: false }} />);
    expect(screen.getByText(c.paid.chip)).toBeInTheDocument();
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

  it("lists the Guided build last at 2 credits, with its tip, and draws the cost strip with welcome credits (About R2, G7)", () => {
    render(<Credits claims={ON} />);
    const rows = screen.getAllByRole("listitem").map((li) => li.textContent ?? "");
    const last = rows.filter((t) => t.includes("credit")).pop() ?? "";
    expect(last).toContain(landingCopy.guidedTool.name);
    expect(last).toContain(landingCopy.credits.many(2));
    fireEvent.click(screen.getByRole("button", { name: landingCopy.tip.open(landingCopy.guidedTool.name) }));
    expect(screen.getByText(landingCopy.guidedTool.tip)).toBeInTheDocument();
    expect(screen.getByText(c.costStrip)).toBeInTheDocument();
  });

  it("says twice only when the grant covers the five tools and the Guided build twice (14)", () => {
    expect(coversEveryToolTwice({ units: 14, days: 30 }, null)).toBe(true);
    expect(coversEveryToolTwice({ units: 13, days: 30 }, null)).toBe(false);
    expect(coversEveryToolTwice(null, null)).toBe(false);
    render(<Credits claims={{ ...ON, welcome: { units: 13, days: 30 } }} />);
    expect(screen.queryByText(/at least twice/)).toBeNull();
    expect(screen.getByText(c.costStrip)).toBeInTheDocument();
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
    it("lists it before the Guided build, at 2 credits, with its tip", () => {
      render(<Credits claims={UP} />);
      const rows = screen.getAllByRole("listitem").map((li) => li.textContent ?? "").filter((t) => t.includes("credit"));
      const row = rows.at(-2) ?? "";
      expect(row).toContain(landingCopy.upgradeTool.name);
      expect(row).toContain(landingCopy.credits.many(2));
      expect(rows.at(-1)).toContain(landingCopy.guidedTool.name);
      fireEvent.click(screen.getByRole("button", { name: landingCopy.tip.open(landingCopy.upgradeTool.name) }));
      expect(screen.getByText(landingCopy.upgradeTool.tip)).toBeInTheDocument();
    });
    it("draws the cost strip, and no twice sentence when the grant (15) is short of every tool twice (18)", () => {
      render(<Credits claims={UP} />);
      expect(screen.getByText(c.costStrip)).toBeInTheDocument();
      expect(screen.queryByText(/at least twice/)).toBeNull();
    });
    it("says twice only when the grant covers every tool twice at its low cost (18 of the seven)", () => {
      expect(coversEveryToolTwice({ units: 18, days: 30 }, { units: 2 })).toBe(true);
      expect(coversEveryToolTwice({ units: 17, days: 30 }, { units: 2 })).toBe(false);
      expect(coversEveryToolTwice(null, { units: 2 })).toBe(false);
      render(<Credits claims={{ ...UP, welcome: { units: 18, days: 30 } }} />);
      expect(screen.getByText(new RegExp(c.twiceV2))).toBeInTheDocument();
      cleanup();
      render(<Credits claims={{ ...UP, welcome: { units: 17, days: 30 } }} />);
      expect(screen.queryByText(/at least twice/)).toBeNull();
      expect(screen.getByText(c.costStrip)).toBeInTheDocument();
    });
    it("with welcome credits off draws no strip, and the rows and their cost still show", () => {
      render(<Credits claims={{ ...UP, welcome: null }} />);
      expect(screen.queryByText(c.costStrip)).toBeNull();
      expect(screen.getAllByText(landingCopy.credits.many(2))).toHaveLength(2);
    });
    it("off, the five paid rows and the Guided build, no Upgrade", () => {
      render(<Credits claims={ON} />);
      const paid = screen.getAllByRole("button", { name: /^What is / }).map((b) => b.getAttribute("aria-label"));
      expect(paid).toEqual([...landingCopy.tools, landingCopy.guidedTool].map((t) => landingCopy.tip.open(t.name)));
      expect(screen.queryByText(landingCopy.upgradeTool.name)).toBeNull();
      expect(listedTools(null)).toEqual([...landingCopy.tools, landingCopy.guidedTool]);
    });
  });
});
