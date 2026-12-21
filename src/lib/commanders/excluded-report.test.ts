import { describe, expect, it } from "vitest";
import { planeCopy } from "../copy/commanders-plane";
import type { ExcludedMatch } from "../discovery/excluded-match";
import { resolveExcludedReport, type ColourExcludedMatch } from "./excluded-report";

const server = (over: Partial<ExcludedMatch> = {}): ExcludedMatch => ({
  oracleId: "a",
  name: "Atraxa, Praetors' Voice",
  cause: "floor",
  pct: 12,
  ...over,
});

const colour = (over: Partial<ColourExcludedMatch> = {}): ColourExcludedMatch => ({
  name: "Yarok, the Desecrated",
  colorIdentity: ["B", "G", "U"],
  joinOnly: false,
  ...over,
});

const resolve = (input: Partial<Parameters<typeof resolveExcludedReport>[0]> = {}) =>
  resolveExcludedReport({
    server: [],
    colour: [],
    colors: [],
    listHasRows: true,
    ...input,
  });

describe("resolveExcludedReport", () => {
  it("says nothing when nothing was excluded", () => {
    expect(resolve()).toBeNull();
  });

  it("names a built commander over every other cause, and opens its page", () => {
    const out = resolve({
      server: [server({ cause: "built", pct: null, slug: "atraxa-praetors-voice" }), server({ oracleId: "b" })],
      colour: [colour()],
      colors: ["G"],
    });
    expect(out?.cause).toBe("built");
    // No list draws a built commander, so the correction is its page, never another lane.
    expect(out?.cta).toBe(planeCopy.excluded.hiddenCta);
    expect(out?.slug).toBe("atraxa-praetors-voice");
  });

  it("offers no page for a built match no slug was found for", () => {
    expect(resolve({ server: [server({ cause: "built", pct: null })] })?.slug).toBeNull();
  });

  it("names the first built commander's page when several are built", () => {
    const out = resolve({
      server: [
        server({ cause: "built", pct: null, slug: "atraxa-praetors-voice" }),
        server({ oracleId: "b", name: "Meren", cause: "built", pct: null, slug: "meren" }),
      ],
    });
    expect(out?.body).toBe(planeCopy.excluded.builtMore(2));
    expect(out?.cta).toBe(planeCopy.excluded.hiddenCtaNamed("Atraxa, Praetors' Voice"));
  });

  // The press and its link come from the same page: the first match with none never lends its name.
  it("names the page it opens when the first built match has none", () => {
    const out = resolve({
      server: [
        server({ cause: "built", pct: null }),
        server({ oracleId: "b", name: "Meren", cause: "built", pct: null, slug: "meren" }),
      ],
    });
    expect(out?.cta).toBe(planeCopy.excluded.hiddenCtaNamed("Meren"));
    expect(out?.slug).toBe("meren");
    expect(out?.pages).toEqual([{ name: "Meren", slug: "meren" }]);
  });

  it("names the mode only when the mode is the cause", () => {
    const both = resolve({ colour: [colour({ joinOnly: true }), colour()], colors: ["G"] });
    // A row the pips would have removed anyway is a pip exclusion: `Switch to
    // Contains` would not bring it back, so the pips are named instead.
    expect(both?.cause).toBe("colors");
    const only = resolve({ colour: [colour({ joinOnly: true })], colors: ["G"] });
    expect(only?.cause).toBe("join");
    expect(only?.cta).toBe(planeCopy.excluded.joinCta);
  });

  it("puts the floor ahead of the unmeasurable", () => {
    expect(
      resolve({ server: [server({ cause: "unmeasured", pct: null }), server({ oracleId: "b" })] })
        ?.cause,
    ).toBe("floor");
    expect(resolve({ server: [server({ cause: "unmeasured", pct: null })] })?.cause).toBe(
      "unmeasured",
    );
  });

  it("counts a group rather than naming one of it", () => {
    const out = resolve({ server: [server(), server({ oracleId: "b", name: "Meren" })] });
    expect(out?.name).toBeNull();
    expect(out?.body).toBe(
      planeCopy.search.asideMore(2, planeCopy.excluded.control.floor(30)),
    );
  });

  it("names the commander above a live list, and marks it", () => {
    const out = resolve({ server: [server({ cause: "built", pct: null })] });
    expect(out?.name).toBe("Atraxa, Praetors' Voice");
    expect(out?.body).toContain("Atraxa, Praetors' Voice");
    // Above a live list the rows are the count, so there is no second figure.
    expect(out?.heading).toBeNull();
    expect(out?.aside).toBeNull();
  });

  it("takes the heading and the count when no row survived", () => {
    const out = resolve({
      server: [server({ cause: "built", pct: null })],
      listHasRows: false,
    });
    // A deck is not a filter: the heading says what is holding it back.
    expect(out?.heading).toBe(planeCopy.excluded.heldBuiltHeading("Atraxa, Praetors' Voice"));
    expect(out?.aside).toBe(planeCopy.search.heldAside(1));
    // The heading has already named it, so the body opens with "It".
    expect(out?.name).toBeNull();
    expect(out?.body).toBe(planeCopy.excluded.heldBuilt);
  });

  // The singular held pair names a commander and then diagnoses it from that one row's
  // identity, which is a claim the other matches did not make.
  it("counts rather than names when several matches are held back", () => {
    const out = resolve({
      colour: [colour(), colour({ name: "Muldrotha, the Gravetide" })],
      colors: ["R"],
      listHasRows: false,
    });
    expect(out?.heading).toBe(planeCopy.search.heldHeadingMany(2));
    expect(out?.heading).not.toContain("Yarok");
    expect(out?.body).toBe(planeCopy.search.heldMany(2, planeCopy.excluded.control.colors(["R"])));
    expect(out?.body).not.toContain("Blue");
    expect(out?.aside).toBe(planeCopy.search.heldAside(2));
  });

  it("names the tier's own count when a second cause is also holding a match back", () => {
    const out = resolve({
      server: [server({ cause: "built", pct: null }), server({ oracleId: "b" })],
      listHasRows: false,
    });
    // Two matches, one of them the outermost cause: the aside counts both, the body only
    // the ones the named control would return.
    expect(out?.aside).toBe(planeCopy.search.heldAside(2));
    expect(out?.heading).toBe(planeCopy.search.heldHeadingMany(2));
    expect(out?.body).toBe(planeCopy.search.heldMany(1, planeCopy.excluded.control.scope));
  });

  // One press per commander, never one press for the first of several (Hugh, 2026-12-21).
  it("lists a page for every built match that has one", () => {
    const out = resolve({
      server: [
        server({ cause: "built", pct: null, name: "Ghalta, Fixture Hunger", slug: "ghalta-primal-hunger" }),
        server({ oracleId: "b", cause: "built", pct: null, name: "Ghalta, Stampede Tyrant", slug: "ghalta-stampede-tyrant" }),
        server({ oracleId: "c", cause: "built", pct: null, name: "Ghalta, No Slug" }),
      ],
      listHasRows: false,
    });
    expect(out?.pages).toEqual([
      { name: "Ghalta, Fixture Hunger", slug: "ghalta-primal-hunger" },
      { name: "Ghalta, Stampede Tyrant", slug: "ghalta-stampede-tyrant" },
    ]);
  });

  it("offers no pages for a cause no page answers", () => {
    expect(resolve({ server: [server()] })?.pages).toEqual([]);
  });

  it("says every match is built when every one is", () => {
    const out = resolve({
      server: [server({ cause: "built", pct: null }), server({ oracleId: "b", name: "Meren", cause: "built", pct: null })],
      listHasRows: false,
    });
    expect(out?.heading).toBe(planeCopy.excluded.heldBuiltHeadingMany(2));
    expect(out?.body).toBe(planeCopy.excluded.heldBuiltMany);
  });

  describe("a hidden match", () => {
    const hidden = (over: Partial<ExcludedMatch> = {}) =>
      server({ name: "Fixture Card", cause: "hidden", pct: null, slug: "fixture-card", ...over });
    const ex = planeCopy.excluded;

    it("names the commander, says it is hidden, and opens its page", () => {
      const out = resolve({ server: [hidden()], listHasRows: false });
      expect(out?.cause).toBe("hidden");
      expect(out?.heading).toBe("Fixture Card is here. You hid it");
      expect(out?.body).toBe(
        planeCopy.excluded.heldHidden,
      );
      expect(out?.cta).toBe(planeCopy.excluded.hiddenCta);
      expect(out?.aside).toBe(planeCopy.search.heldAside(1));
      expect(out?.slug).toBe("fixture-card");
    });

    it("is one sentence above a live list, naming the commander", () => {
      const out = resolve({ server: [hidden()] });
      expect(out?.heading).toBeNull();
      expect(out?.aside).toBeNull();
      expect(out?.name).toBe("Fixture Card");
      expect(out?.body).toBe(ex.hiddenAlso("Fixture Card"));
      expect(out?.cta).toBe(ex.hiddenCta);
    });

    // Opening a hidden commander's page puts nothing back on the list, so while another match has a
    // correction, that correction is offered; once taken, the hide is the aside above the live list.
    it("yields to built, the pips and the floor, and reports only when it is the one cause left", () => {
      expect(resolve({ server: [hidden(), server()], colour: [colour()], colors: ["G"] })?.cause).toBe(
        "colors",
      );
      expect(resolve({ server: [hidden(), server({ cause: "built", pct: null })] })?.cause).toBe("built");
      expect(resolve({ server: [hidden(), server({ oracleId: "b" })] })?.cause).toBe("floor");
    });

    it("says \"you hid them\" when every match is hidden, and names the page it opens", () => {
      const out = resolve({
        server: [hidden(), hidden({ oracleId: "b", name: "Fixture Card Two", slug: "fixture-card-two" })],
        listHasRows: false,
      });
      expect(out?.heading).toBe(ex.heldHiddenHeadingMany(2));
      expect(out?.body).toBe(ex.heldHiddenMany);
      expect(out?.cta).toBe(ex.hiddenCtaNamed("Fixture Card"));
      expect(out?.slug).toBe("fixture-card");
    });

    // A held state whose CTA opens one hidden page would leave the floor's match with no way back.
    it("keeps the floor's correction when a floor match sits beside a hidden one", () => {
      const out = resolve({ server: [hidden(), server({ oracleId: "b" })], listHasRows: false });
      expect(out?.cause).toBe("floor");
      expect(out?.cta).toBe(ex.floorCta);
      expect(out?.slug).toBeNull();
    });

    it("carries no page when no list holds a slug for it", () => {
      expect(resolve({ server: [hidden({ slug: null })], listHasRows: false })?.slug).toBeNull();
    });

    it("carries no page for any other cause", () => {
      expect(resolve({ server: [server()] })?.slug).toBeNull();
    });
  });

  it("prints the row's distance from the floor, and offers the sort that has none", () => {
    const out = resolve({ server: [server({ pct: 12 })] });
    expect(out?.body).toContain("12%");
    expect(out?.cta).toBe(planeCopy.excluded.floorCta);
  });

  it("offers the fit sort to a commander with nothing to measure", () => {
    const out = resolve({ server: [server({ cause: "unmeasured", pct: null })] });
    expect(out?.body).toBe(planeCopy.excluded.unmeasuredAlso("Atraxa, Praetors' Voice"));
    expect(out?.cta).toBe(planeCopy.excluded.floorCta);
  });
});
