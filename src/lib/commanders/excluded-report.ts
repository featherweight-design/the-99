import { planeCopy } from "../copy/commanders-plane";
import type { ExcludedMatch } from "../discovery/excluded-match";
import { FLOOR_PCT } from "../discovery/floor";

const copy = planeCopy.excluded;

/**
 * One report for a search whose matches are not all on screen (§2b, §2c).
 *
 * ONE control is named. A row can be excluded by three at once, and naming all
 * three turns a one-tap fix into a diagnosis, so the outermost wins: built (whose
 * CTA opens the commander's page: no list draws it), then the pips or the mode,
 * then the sort's floor. The player's own hide is reported
 * only when it is the one cause left: its CTA opens a commander's page and puts
 * nothing back on the list, so while a pip, the mode or the floor holds another
 * match back, that correction is the one offered, and once it is taken the hide
 * is the aside above the rows it brought. The unmeasurable are the floor tier's
 * other population, which does not reorder the tiers.
 *
 * `heading` is present only when no row survived — that state replaces the list
 * and needs a title; the aside sits above a live list and is one sentence.
 */
export type ExcludedReport = {
  cause: "built" | "hidden" | "colors" | "join" | "floor" | "unmeasured";
  heading: string | null;
  /** The commander the sentence names, so the surface can mark it inside the
      finished sentence. Null when the report counts matches instead of naming
      one, and when the heading has already said the name. */
  name: string | null;
  body: string;
  cta: string;
  /** `1 match, 0 shown`, printed beside the CTA when the list is empty so the
      offer is not a guess. Null above a live list, where the rows are the count. */
  aside: string | null;
  /** The commander page the `hidden` and `built` causes' CTA opens. Null for every other cause, and for
      a match no list holds a slug for: the surface then draws no CTA rather than a link that 404s. */
  slug: string | null;
  /** Every `built` or `hidden` match of the report's cause that a page opens for, by name, so a held
      state naming several offers one press per commander rather than one press for the first (Hugh,
      2026-12-21). Empty for every other cause. */
  pages: { name: string; slug: string }[];
};

/** A match the CLIENT removed: it is in the payload, so the colour answer needs
    no round trip. `joinOnly` is what picks the mode over the pips — the row
    would have survived under `Contains`, so the mode is the cause. */
export type ColourExcludedMatch = {
  name: string;
  colorIdentity: string[];
  joinOnly: boolean;
};

export function resolveExcludedReport(input: {
  server: ExcludedMatch[];
  colour: ColourExcludedMatch[];
  colors: string[];
  /** Whether any match survived. Decides which of the two shapes this is. */
  listHasRows: boolean;
}): ExcludedReport | null {
  const { server, colour, colors, listHasRows } = input;
  const total = server.length + colour.length;
  if (total === 0) return null;

  const held = !listHasRows;
  const aside = held ? planeCopy.search.heldAside(total) : null;
  // The plural form counts rather than names, so a stack of matches sharing one
  // cause is still one sentence. It has no `held` variant: with no rows on
  // screen the heading names a commander, so the group is reported singly.
  const more = (count: number, control: string) =>
    planeCopy.search.asideMore(count, control);

  // With nothing on screen the singular pair names a commander and then says "It". That is a
  // claim about one row of several, and the tier's diagnosis (an identity, a percentage) is
  // read off the first match, so it is not merely imprecise but wrong for the rest. Above one
  // match the state counts and names the control instead.
  const heading = (name: string) =>
    held
      ? total > 1
        ? planeCopy.search.heldHeadingMany(total)
        : planeCopy.search.heldHeading(name)
      : null;
  const heldBody = (rows: number, control: string, one: string) =>
    total > 1 ? planeCopy.search.heldMany(rows, control) : one;

  const built = server.filter((m) => m.cause === "built");
  // A built commander is in neither list, so no control here brings it back: like a hide, the state says
  // why in its own heading and its CTA opens the commander's page (Hugh, 2026-12-21). It outranks every
  // other cause, as before: the one correction that would show it is no correction at all.
  if (built.length > 0) {
    const first = built[0];
    return {
      cause: "built",
      name: held || built.length > 1 ? null : first.name,
      // Every match built: the heading says so. Built beside other causes: the shared count heading, and
      // the body counts the built ones, as it did before.
      heading: held
        ? total === 1
          ? copy.heldBuiltHeading(first.name)
          : built.length === total
            ? copy.heldBuiltHeadingMany(total)
            : planeCopy.search.heldHeadingMany(total)
        : null,
      body: held
        ? total === 1
          ? copy.heldBuilt
          : built.length === total
            ? copy.heldBuiltMany
            : planeCopy.search.heldMany(built.length, copy.control.scope)
        : built.length === 1
          ? copy.builtAlso(first.name)
          : copy.builtMore(built.length),
      aside,
      ...pageOffer(built),
    };
  }

  const hidden = server.filter((m) => m.cause === "hidden");
  // Built is answered above, so every match left is hidden or has a correction of its own: the hide
  // reports only when no correction is left to offer, and then every match counted is a hidden one.
  if (hidden.length > 0 && hidden.length === total) {
    const first = hidden[0];
    return {
      cause: "hidden",
      name: held || hidden.length > 1 ? null : first.name,
      heading: held
        ? total === 1
          ? copy.heldHiddenHeading(first.name)
          : copy.heldHiddenHeadingMany(total)
        : null,
      body: held
        ? total === 1
          ? copy.heldHidden
          : copy.heldHiddenMany
        : hidden.length === 1
          ? copy.hiddenAlso(first.name)
          : copy.hiddenMore(hidden.length),
      aside,
      ...pageOffer(hidden),
    };
  }

  const join = colour.filter((m) => m.joinOnly);
  const pips = colour.filter((m) => !m.joinOnly);
  // Within the tier the mode is named only when the mode is the cause. A row the
  // pips would have excluded anyway is a pip exclusion, and `Switch to Contains`
  // would not bring it back.
  const tier2 = pips.length > 0 ? { rows: pips, mode: false } : join.length > 0 ? { rows: join, mode: true } : null;
  if (tier2) {
    const first = tier2.rows[0];
    const single = tier2.mode
      ? copy.joinAlso(first.name, colors, first.colorIdentity)
      : copy.colorsAlso(first.name, colors, first.colorIdentity);
    return {
      cause: tier2.mode ? "join" : "colors",
      name: held || tier2.rows.length > 1 ? null : first.name,
      heading: heading(first.name),
      body: held
        ? heldBody(
            tier2.rows.length,
            tier2.mode ? copy.control.join(colors) : copy.control.colors(colors),
            tier2.mode
              ? copy.heldJoin(colors, first.colorIdentity)
              : copy.heldColors(colors, first.colorIdentity),
          )
        : tier2.rows.length === 1
          ? single
          : more(
              tier2.rows.length,
              tier2.mode ? copy.control.join(colors) : copy.control.colors(colors),
            ),
      cta: tier2.mode ? copy.joinCta : copy.colorsCta,
      aside,
      slug: null,
      pages: [],
    };
  }

  const floor = server.filter((m) => m.cause === "floor");
  if (floor.length > 0) {
    const pct = floor[0].pct as number;
    return {
      cause: "floor",
      name: held || floor.length > 1 ? null : floor[0].name,
      heading: heading(floor[0].name),
      body: held
        ? heldBody(floor.length, copy.control.floor(FLOOR_PCT), copy.heldFloor(pct, FLOOR_PCT))
        : floor.length === 1
          ? copy.floorAlso(floor[0].name, pct, FLOOR_PCT)
          : more(floor.length, copy.control.floor(FLOOR_PCT)),
      cta: copy.floorCta,
      aside,
      slug: null,
      pages: [],
    };
  }

  const unmeasured = server.filter((m) => m.cause === "unmeasured");
  if (unmeasured.length === 0) return null;
  return {
    cause: "unmeasured",
    name: held || unmeasured.length > 1 ? null : unmeasured[0].name,
    heading: heading(unmeasured[0].name),
    body: held
      ? heldBody(unmeasured.length, copy.control.unmeasured, copy.heldUnmeasured)
      : unmeasured.length === 1
        ? copy.unmeasuredAlso(unmeasured[0].name)
        : more(unmeasured.length, copy.control.unmeasured),
    // The same correction the floor offers: `fit` is the sort that measures
    // nothing, so it is where an unmeasurable commander appears.
    cta: copy.floorCta,
    aside,
    slug: null,
    pages: [],
  };
}

/**
 * The page presses for built or hidden matches, read off the matches that HAVE a page: one per page
 * (`pages`, R2 C2/C4), and for a single page its press and the aside's link (`slug`, `cta`). The CTA
 * says "its page" only when that page is the one match counted; otherwise it names whose page it is,
 * so a press never reads one commander's name and opens another's.
 */
function pageOffer(matches: ExcludedMatch[]): Pick<ExcludedReport, "cta" | "slug" | "pages"> {
  const pages = pagesOf(matches);
  const first = pages[0];
  return {
    cta: first && matches.length > 1 ? copy.hiddenCtaNamed(first.name) : copy.hiddenCta,
    slug: first?.slug ?? null,
    pages,
  };
}

/** The matches a page opens for, in the server's order (by name), each with its slug. */
function pagesOf(matches: ExcludedMatch[]): { name: string; slug: string }[] {
  return matches.flatMap((m) => (m.slug ? [{ name: m.name, slug: m.slug }] : []));
}
