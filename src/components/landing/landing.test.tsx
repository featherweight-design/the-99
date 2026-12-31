import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { landingCopy } from "../../lib/copy/landing";
import { openSignUpCopy } from "../../lib/copy/open-sign-up";
import { exampleBuild } from "../../lib/guided/example";
import type { LandingClaims } from "../../lib/public/landing-claims";
import type { LandingStats } from "../../lib/public/landing-stats";
import { numbersOf, Landing } from "./landing";

// The demo's data and section are stood in for: this file is about the landing's order, and the demo's own test draws the section.
const fixture = vi.hoisted(() => ({ data: null as null | { collection: { cards: unknown[] }; decks: { played: unknown } } }));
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

  it("draws the sections in order: top bar, section links, hero, numbers, how it works, friends, lore, set releases, bring your collection, free and credits, close", () => {
    draw();
    const main = screen.getByTestId("landing");
    const order = [...main.children].map((e) => e.tagName.toLowerCase() + (e.getAttribute("data-testid") ? `:${e.getAttribute("data-testid")}` : ""));
    expect(order).toEqual(["header", "nav:landing-nav", "section", "section:landing-numbers", "section:landing-loop", "section:landing-friends", "section:landing-lore", "section:landing-releases", "section:landing-bring", "section:landing-credits", "section"]);
    expect(within(main).getByRole("heading", { level: 1 }).textContent).toBe(landingCopy.hero.title);
    expect(within(main).getByRole("heading", { level: 2, name: landingCopy.close.title })).toBeInTheDocument();
    // The credit line is the Fan Content notice's first line now (`landing-credit.test.tsx`, `shell.test.tsx`), not the landing's.
    expect(screen.queryByText(landingCopy.footer.credit)).toBeNull();
  });

  it("draws Try it between Bring your collection and Written for real, handing it only the art, and draws nothing without the fixture", () => {
    const cards = [1, 2, 3, 4, 5, 6, 7].map((n) => ({ oracleId: `o${n}`, name: `Card ${n}`, imageUri: `https://cards.example/${n}.jpg` }));
    fixture.data = { collection: { cards }, decks: { played: { deckName: "Ashling", commander: { name: "Ashling, the Limitless", artCropUri: "https://cards.example/a.jpg" } } } };
    const read = (name: string) => ({ name, slug: "x-0123456789ab", colorIdentity: ["U"], artCropUri: null, imageUri: null, prose: `${name} read.` });
    const { unmount } = draw(FULL, [read("Y'shtola, Night's Blessed")], { precon: { name: "Mutant Menace", overview: "An Overview.", commander: null, content: {} as never, contractVersion: 13, art: {}, evidenceNames: {} } });
    const order = [...screen.getByTestId("landing").children].map((e) => e.getAttribute("data-testid") ?? e.tagName.toLowerCase());
    expect(order.slice(order.indexOf("landing-bring"), order.indexOf("landing-written") + 1)).toEqual(["landing-bring", "landing-demo-stub", "landing-written"]);
    expect(screen.getByTestId("landing-demo-stub")).toHaveAttribute("data-art", "6");
    // The life tracker is the demo's last step.
    expect(screen.getByRole("link", { name: landingCopy.friends.tracker.open })).toHaveAttribute("href", `?demo=step-${landingCopy.demo.steps.length - 1}#landing-demo`);
    unmount();
    // Still the last with the Precon Upgrade and Guided build steps in, which only their switches add.
    fixture.data = { ...fixture.data!, upgrade: {} } as typeof fixture.data;
    const both = draw(FULL, [], { claims: { ...CLAIMS, upgrade: { units: 2 } } });
    expect(screen.getByRole("link", { name: landingCopy.friends.tracker.open })).toHaveAttribute("href", `?demo=step-${landingCopy.demo.steps.length + 1}#landing-demo`);
    both.unmount();
    fixture.data = null;
    draw();
    expect(screen.queryByTestId("landing-demo-stub")).toBeNull();
  });

  it("shows a finished Guided build right after How it works while it is on, opening the demo's step, and nothing while it is off", () => {
    const { unmount } = draw(FULL, [], { claims: { ...CLAIMS, upgrade: { units: 2 } } });
    const order = [...screen.getByTestId("landing").children].map((e) => e.getAttribute("data-testid") ?? e.tagName.toLowerCase());
    expect(order.slice(order.indexOf("landing-loop"), order.indexOf("landing-bring") + 1)).toEqual(["landing-loop", "landing-guided", "landing-friends", "landing-lore", "landing-releases", "landing-bring"]);
    const section = within(screen.getByTestId("landing-guided"));
    expect(section.getByRole("img", { name: landingCopy.guided.frameLabel(exampleBuild.deckName) })).toBeInTheDocument();
    expect(section.getByRole("link", { name: landingCopy.guided.open })).toHaveAttribute("href", "?demo=step-4#landing-demo");
    unmount();
    draw();
    expect(screen.queryByTestId("landing-guided")).toBeNull();
  });

  it("puts Written for real between how it works and free and credits when commanders were read", () => {
    const read = (name: string) => ({ name, slug: "x-0123456789ab", colorIdentity: ["U"], artCropUri: null, imageUri: null, prose: `${name} read.` });
    draw(FULL, [read("Y'shtola, Night's Blessed"), read("Tam, the Possibility")], { precon: { name: "Mutant Menace", overview: "An Overview.", commander: null, content: {} as never, contractVersion: 13, art: {}, evidenceNames: {} } });
    const order = [...screen.getByTestId("landing").children].map((e) => e.getAttribute("data-testid") ?? e.tagName.toLowerCase());
    expect(order).toEqual(["header", "landing-nav", "section", "landing-numbers", "landing-loop", "landing-friends", "landing-lore", "landing-releases", "landing-bring", "landing-written", "landing-credits", "section"]);
  });

  it("links only the sections that are drawn, each to its own section, with Soon on the two that are not out", () => {
    draw();
    const nav = within(screen.getAllByRole("navigation", { name: landingCopy.nav.label })[0]);
    const { friends, lore, releases, credits } = landingCopy.nav.items;
    const links = nav.getAllByRole("link");
    expect(links.map((a) => a.textContent)).toEqual([friends.name, lore.name + landingCopy.nav.soon, releases.name + landingCopy.nav.soon, credits.name]);
    for (const a of links) expect(document.querySelector(a.getAttribute("href")!)?.tagName).toBe("SECTION");
  });

  it("shows a trade and the tracker under Friends, and the demo's last step only when there is a demo", () => {
    draw();
    const friends = within(screen.getByTestId("landing-friends"));
    expect(friends.getByRole("img", { name: landingCopy.friends.trade.frameLabel })).toBeInTheDocument();
    expect(friends.getByRole("img", { name: landingCopy.friends.tracker.frameLabel })).toBeInTheDocument();
    expect(friends.queryByRole("link")).toBeNull();
  });

  it("tags Lore and Set releases Coming soon and links neither", () => {
    draw();
    for (const id of ["landing-lore", "landing-releases"]) {
      const section = within(screen.getByTestId(id));
      expect(section.getByText(landingCopy.soon)).toBeInTheDocument();
      expect(section.queryByRole("link")).toBeNull();
      expect(section.queryByRole("button")).toBeNull();
    }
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
