import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { landingCopy } from "../../lib/copy/landing";
import { openSignUpCopy } from "../../lib/copy/open-sign-up";
import { guidedExample } from "../../lib/guided/example-run";
import type { LandingClaims } from "../../lib/public/landing-claims";
import type { LandingStats } from "../../lib/public/landing-stats";
import { numbersOf, Landing } from "./landing";

// The demo's data and section are stood in for: this file is about the landing's order, and the demo's own test draws the section.
const fixture = vi.hoisted(() => ({ data: null as null | { collection: { cards: unknown[] } } }));
vi.mock("../../lib/demo/projected", () => ({ projected: () => fixture.data }));
vi.mock("./demo/demo", () => ({ Demo: ({ art }: { art: unknown[] }) => <section data-testid="landing-demo-stub" data-art={art.length} /> }));

const FULL = { commanders: 3469, commandersWithProse: 3379, precons: 206, combos: 114223, cards: 35986 };
const action = vi.fn(async () => ({ ok: true as const }));
const CLAIMS: LandingClaims = { welcome: { units: 15, days: 30 }, buying: { pack: { units: 40, priceCents: 500 }, plan: { units: 50, priceCents: 500 } }, suggestedTwo: true, upgrade: null, publicPages: true };
const draw = (stats: LandingStats = FULL, commanders: Parameters<typeof Landing>[0]["commanders"] = [], over: Partial<Parameters<typeof Landing>[0]> = {}) =>
  render(<Landing stats={stats} commanders={commanders} launchAction={action} precon={null} claims={CLAIMS} {...over} />);

describe("numbersOf", () => {
  it("draws the five figures with thousands separators, in the strip's order", () => {
    expect(numbersOf(FULL)?.map((f) => f.value)).toEqual(["3,469", "3,379", "206", "114,223", "35,986"]);
  });

  it("drops the whole strip when any one count is missing, never a zero", () => {
    for (const key of Object.keys(FULL) as (keyof typeof FULL)[]) {
      const { [key]: _gone, ...rest } = FULL;
      expect(numbersOf(rest)).toBeNull();
    }
    expect(numbersOf({})).toBeNull();
    // A real zero is still a read figure: only an absent key drops the strip.
    expect(numbersOf({ ...FULL, precons: 0 })?.[2]?.value).toBe("0");
  });
});

describe("Landing", () => {
  it("draws sign-up in every panel once anyone can make an account, and no email field", () => {
    draw(FULL, [], { open: { welcome: 15 } });
    expect(screen.getAllByRole("link", { name: openSignUpCopy.panel.press }).length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByLabelText(landingCopy.launch.emailLabel)).toBeNull();
  });

  it("draws the sections in order: top bar, hero, numbers, how it works, bring your collection, free and credits, close", () => {
    draw();
    const main = screen.getByTestId("landing");
    const order = [...main.children].map((e) => e.tagName.toLowerCase() + (e.getAttribute("data-testid") ? `:${e.getAttribute("data-testid")}` : ""));
    expect(order).toEqual(["header", "section", "section:landing-numbers", "section:landing-loop", "section:landing-bring", "section:landing-credits", "section"]);
    expect(within(main).getByRole("heading", { level: 1 }).textContent).toBe(landingCopy.hero.title);
    expect(within(main).getByRole("heading", { level: 2, name: landingCopy.close.title })).toBeInTheDocument();
    // The credit line is the Fan Content notice's first line now (`landing-credit.test.tsx`, `shell.test.tsx`), not the landing's.
    expect(screen.queryByText(landingCopy.footer.credit)).toBeNull();
  });

  it("draws Try it between Bring your collection and Written for real, handing it only the art, and draws nothing without the fixture", () => {
    const cards = [1, 2, 3, 4, 5, 6, 7].map((n) => ({ oracleId: `o${n}`, name: `Card ${n}`, imageUri: `https://cards.example/${n}.jpg` }));
    fixture.data = { collection: { cards } };
    const read = (name: string) => ({ name, slug: "x-0123456789ab", colorIdentity: ["U"], artCropUri: null, imageUri: null, prose: `${name} read.` });
    const { unmount } = draw(FULL, [read("Y'shtola, Night's Blessed")], { precon: { name: "Mutant Menace", overview: "An Overview.", commander: null, content: {} as never, contractVersion: 13, art: {}, evidenceNames: {} } });
    const order = [...screen.getByTestId("landing").children].map((e) => e.getAttribute("data-testid") ?? e.tagName.toLowerCase());
    expect(order.slice(order.indexOf("landing-bring"), order.indexOf("landing-written") + 1)).toEqual(["landing-bring", "landing-demo-stub", "landing-written"]);
    expect(screen.getByTestId("landing-demo-stub")).toHaveAttribute("data-art", "6");
    unmount();
    fixture.data = null;
    draw();
    expect(screen.queryByTestId("landing-demo-stub")).toBeNull();
  });

  it("shows a finished Guided build right after How it works while it is on, opening the demo's step, and nothing while it is off", () => {
    const { unmount } = draw(FULL, [], { claims: { ...CLAIMS, upgrade: { units: 2 } } });
    const order = [...screen.getByTestId("landing").children].map((e) => e.getAttribute("data-testid") ?? e.tagName.toLowerCase());
    expect(order.slice(order.indexOf("landing-loop"), order.indexOf("landing-bring") + 1)).toEqual(["landing-loop", "landing-guided", "landing-bring"]);
    const section = within(screen.getByTestId("landing-guided"));
    expect(section.getByRole("img", { name: landingCopy.guided.frameLabel(guidedExample().deckName) })).toBeInTheDocument();
    expect(section.getByRole("link", { name: landingCopy.guided.open })).toHaveAttribute("href", "?demo=step-4#landing-demo");
    unmount();
    draw();
    expect(screen.queryByTestId("landing-guided")).toBeNull();
  });

  it("puts Written for real between how it works and free and credits when commanders were read", () => {
    const read = (name: string) => ({ name, slug: "x-0123456789ab", colorIdentity: ["U"], artCropUri: null, imageUri: null, prose: `${name} read.` });
    draw(FULL, [read("Y'shtola, Night's Blessed"), read("Tam, the Possibility")], { precon: { name: "Mutant Menace", overview: "An Overview.", commander: null, content: {} as never, contractVersion: 13, art: {}, evidenceNames: {} } });
    const order = [...screen.getByTestId("landing").children].map((e) => e.getAttribute("data-testid") ?? e.tagName.toLowerCase());
    expect(order).toEqual(["header", "section", "landing-numbers", "landing-loop", "landing-bring", "landing-written", "landing-credits", "section"]);
  });

  it("leaves the strip out when a count failed, and draws everything else", () => {
    const { commanders: _c, ...partial } = FULL;
    draw(partial);
    expect(screen.queryByTestId("landing-numbers")).toBeNull();
    expect(screen.getAllByTestId("launch-panel")).toHaveLength(2);
    // No figure stands in for the strip: its section is absent, not drawn with zeros (the welcome CountUp's own 0 is a different element).
    expect(screen.queryByTestId("landing-numbers")).toBeNull();
  });

  it("has the launch panel in the hero and again in the close, and Sign in as a link to the shared sign-in path", () => {
    draw();
    expect(screen.getAllByRole("button", { name: landingCopy.launch.press })).toHaveLength(2);
    expect(screen.getByRole("link", { name: landingCopy.topBar.signIn })).toHaveAttribute("href", "/sign-in");
  });

  it("repeats no Fan Content notice (the shell draws it)", () => {
    draw();
    expect(document.querySelector("[data-fan-content-notice]")).toBeNull();
  });

  it("draws the hero phone only for commanders that were read, and no phone for none", () => {
    draw(FULL, []);
    expect(screen.queryByTestId("landing-phone")).toBeNull();
    draw(FULL, [{ name: "Jace, Multiverse Architect", slug: "jace-0123456789ab", colorIdentity: ["W", "U"], artCropUri: null, imageUri: null, prose: "A stored read." }]);
    expect(screen.getByTestId("landing-phone")).toHaveAttribute("aria-label", landingCopy.phone.label);
    expect(screen.getByText("A stored read.")).toBeInTheDocument();
  });
});
