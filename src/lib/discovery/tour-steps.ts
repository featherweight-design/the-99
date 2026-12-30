// The first-run tour's six stops (seven with the Credits stop or the Install stop, eight with both) and where its card goes (discovery R3·1b; design-tables/discovery-r3.md, "The
// spotlight", "The tour card" and "Step geometry"). Pure: the overlay reads a target's rect at run time and asks here
// for the cutout around it and the card's place beside it.

import { capturedTheme } from "../about/captured-themes";
import type { TargetId } from "./targets";

export type StepKey = "collection" | "commanders" | "decks" | "buying" | "credits" | "rules" | "look" | "whatsNew" | "install";
/** What the cutout is drawn around, which sets its room and its corner. */
export type CutoutKind = "card" | "slot" | "account" | "banner";
/** Where the card sits at desktop, relative to the lit control. */
/**
 * `under` is the page tours' (walkthroughs plan, decision 13; boards `scratch-gen/gen_r6.py`): 18px under the slot's
 * cutout, left-aligned to the control, right-aligned to it when left-aligned would leave the frame. A control too tall
 * to fit the card under it inside the frame gets the card 24px beside it instead (handoff `addendum-tour`).
 */
export type Placement = "below-end" | "beside" | "beside-foot" | "beside-start" | "below-start" | "under";
/**
 * Every tour picture the set holds (Home's three, then the Friends tour's, walkthroughs plan decision 25). The About
 * shot set's coverage test requires each in every theme, so a picture named here and not captured fails the build.
 */
export const PICTURES = ["tour-commanders", "tour-decks", "tour-shopping", "tour-requests", "tour-friends", "tour-pods", "tour-wishlist"] as const;
export type Picture = (typeof PICTURES)[number];
/**
 * A tour picture in the reader's theme (every one in `PICTURES` is captured in every `CAPTURED_THEMES` theme, and its
 * coverage test fails the build first if one is missing), the default theme's for any other. Built here rather than through `shotFor`, whose
 * shot map and tool registry would ride into Home's bundle with it.
 */
export function tourPictureSrc(theme: string | undefined, picture: Picture): string {
  return `/about/shots/${capturedTheme(theme)}/${picture}.webp`;
}

/** Where each capture is cropped in the card's 118px (128 at 390) box, as the boards draw it. */
export const PICTURE_FOCUS: Record<Picture, string> = {
  "tour-commanders": "center 80%",
  "tour-decks": "center 24%",
  "tour-shopping": "center 64%",
  // Each is cropped from its section's own top, so the head and the first rows are what the box shows.
  "tour-requests": "center top",
  "tour-friends": "center top",
  "tour-pods": "center top",
  // A friend's wishlist from its own head: the friend's name and count, the spare callout and the filter.
  "tour-wishlist": "center top",
};

export type Step = {
  key: StepKey;
  target: TargetId;
  kind: CutoutKind;
  place: Placement;
  picture: Picture | null;
  lit: "collection" | "collectionSlot" | "commanders" | "decks" | "welcome" | "account" | "banner" | "install" | "rules";
  /** This stop's own phone dock, in place of the run's `phoneDock` (`TourStop.dock`). */
  dock?: number;
};

/** The card's distance from the lit control's own box, and the least it keeps from the frame (the boards' numbers). */
export const BESIDE = 24;
export const FRAME = 14;

export const STEPS: readonly Step[] = [
  // First run's step 1 docks at `FRAME` above the screen's foot, over the tab bar (discovery r4, call 2): nothing in the
  // bar is lit on it, and the bar is inert under the scrim. The dashboard's step 1 (`DASHBOARD_FIRST`) lights the
  // Collection slot, which is in the bar, so it keeps the run's dock above it, as every other stop does.
  { key: "collection", target: "tour:step-one", kind: "card", place: "below-end", picture: null, lit: "collection", dock: FRAME },
  { key: "commanders", target: "tour:commanders", kind: "slot", place: "beside", picture: "tour-commanders", lit: "commanders" },
  { key: "decks", target: "tour:decks", kind: "slot", place: "beside", picture: "tour-decks", lit: "decks" },
  // Buying has no slot of its own: it lives inside Decks.
  { key: "buying", target: "tour:decks", kind: "slot", place: "beside", picture: "tour-shopping", lit: "decks" },
  // Rules' card on Home (rules R3), which the run scrolls to.
  { key: "rules", target: "tour:rules", kind: "slot", place: "under", picture: null, lit: "rules" },
  { key: "look", target: "tour:account", kind: "account", place: "beside-foot", picture: null, lit: "account" },
  { key: "whatsNew", target: "tour:banner", kind: "banner", place: "below-start", picture: null, lit: "banner" },
];

/**
 * Where the tour runs (R3·2, plan decision 6). `first-run`: the checklist Home, step 1 on its card. `dashboard`: the
 * tour taken again on the real app, where step 1 lights the Collection slot (rail or tab bar) instead, placed beside
 * it as the other slots are. Steps 2 to 6 are the same stops on both.
 */
export type TourMode = "first-run" | "dashboard";

/**
 * The Credits stop (welcome credits addendum, 2026-11-12): it lights Home's welcome strip, after Buying and before Your
 * look. Which stops a run has is decided once, by the server (`credits` below), never by what the page draws mid-run.
 */
const CREDITS: Step = { key: "credits", target: "tour:welcome", kind: "banner", place: "below-start", picture: null, lit: "welcome" };
const AFTER_BUYING = STEPS.findIndex((s) => s.key === "buying") + 1;
const withCreditsStop = (steps: readonly Step[]): readonly Step[] => [...steps.slice(0, AFTER_BUYING), CREDITS, ...steps.slice(AFTER_BUYING)];

const DASHBOARD_FIRST: Step = { key: "collection", target: "tour:collection", kind: "slot", place: "beside", picture: null, lit: "collectionSlot" };
const DASHBOARD_STEPS: readonly Step[] = [DASHBOARD_FIRST, ...STEPS.slice(1)];
const STEPS_WITH_CREDITS = withCreditsStop(STEPS);
const DASHBOARD_STEPS_WITH_CREDITS = withCreditsStop(DASHBOARD_STEPS);

/**
 * The sheet's rows the Credits stop's card lists, as the server hands them (`tourCreditsFor`): name and pill, and the
 * `cost` a screen reader hears. Null: the strip draws no `Where they work` (a used-up lot, a closed strip, no lot, every
 * row off), so there is nothing to point at and the run has no Credits stop.
 */
export type TourCredits = readonly { id: string; name: string; short: string; cost: string }[];

/**
 * The Install stop (install onboarding calls 1 to 3): LAST, after What's new, and only when the header's Install slot
 * draws as the run starts, which is below md only (the slot lives in the phone header). Decided once at the run's start,
 * like the Credits stop. Lit as a slot; its card docks like every phone stop, and `place` matters only to a run that
 * widens past md mid-stop.
 */
const INSTALL: Step = { key: "install", target: "tour:install", kind: "slot", place: "below-end", picture: null, lit: "install" };
const withInstallStop = (steps: readonly Step[]): readonly Step[] => [...steps, INSTALL];
const LISTS = {
  "first-run": [STEPS, STEPS_WITH_CREDITS, withInstallStop(STEPS), withInstallStop(STEPS_WITH_CREDITS)],
  dashboard: [DASHBOARD_STEPS, DASHBOARD_STEPS_WITH_CREDITS, withInstallStop(DASHBOARD_STEPS), withInstallStop(DASHBOARD_STEPS_WITH_CREDITS)],
} as const;

/**
 * One of eight module constants, so a run's list is fixed for its whole length. `withCredits` and `withInstall` are
 * required: no default.
 */
export function stepsFor(mode: TourMode, withCredits: boolean, withInstall: boolean): readonly Step[] {
  return LISTS[mode][(withCredits ? 1 : 0) + (withInstall ? 2 : 0)];
}

export type Box = { x: number; y: number; w: number; h: number };
export type Cutout = Box & { r: number };

/** The ring's own reach past its box: the 2px line and the 6px halo (`tour-card.tsx`). */
const RING_ROOM = 6;

/** Room around the lit control and its corner: 5/14 on a slot, 4/round on the account button, 8/20 a card, 8/16 the banner. */
const ROOM: Record<CutoutKind, { pad: number; r: number | "round" }> = {
  slot: { pad: 5, r: 14 },
  account: { pad: 4, r: "round" },
  card: { pad: 8, r: 20 },
  banner: { pad: 8, r: 16 },
};

/**
 * `phone`: the header's account button is a 38px square inside the button's 3px pad, lit with 4px of room and a 15
 * corner; the rail's is a circle, lit round.
 */
export function cutoutFor(rect: Box, kind: CutoutKind, phone = false, frameW?: number): Cutout {
  const { pad, r } = kind === "account" && phone ? { pad: 1, r: 15 } : ROOM[kind];
  const box = { x: rect.x - pad, y: rect.y - pad, w: rect.w + pad * 2, h: rect.h + pad * 2 };
  // A control at the screen's edge (the phone's Add+) would draw its ring past the edge, where it is cut off: the box
  // gives up the room beside that edge, so the ring's halo (RING_ROOM) stays on screen.
  if (frameW !== undefined) {
    const left = Math.max(box.x, RING_ROOM);
    const right = Math.min(box.x + box.w, frameW - RING_ROOM);
    if (right > left) {
      box.x = left;
      box.w = right - left;
    }
  }
  return { ...box, r: r === "round" ? Math.min(box.w, box.h) / 2 : r };
}

/** Desktop card width; the phone's is the frame less 16 a side. */
export const CARD_W = 340;
/**
 * At 390 the card's foot sits this far above the frame's: the table's `bottom 100 with the locked bar`, 12 above the
 * locked tab bar's bracket rather than the bar's own 74px top.
 */
export const PHONE_DOCK = 100;

/**
 * The dock for this nav: 12 above the tab bar the shell draws, which is 88 locked (`shell.tsx`) and 74 open
 * (`globals.css`). The tour's card portals to `<body>`, outside the shell's `--tabbar-h` override, so it cannot read the
 * bar's height from CSS. Unknown (`null`, no provider value) is the locked bar, as first run always is.
 */
export function phoneDock(navLocked: boolean | null): number {
  return navLocked === false ? 74 + 12 : PHONE_DOCK;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, Math.max(lo, hi)));

/**
 * The card's top-left at desktop, from the lit control's own box (not the cutout), clamped 14px inside the frame and
 * never over the control where the frame has room. Reproduces the boards' geometry: a slot at (12, 163, 38) puts the
 * card at (74, 131) (the boards: 132, and 214 for Decks at 247), the banner at (90, 120, 1162 x 46) at (90, 184), step 1's card at (90, 186, 1162 x 304) at
 * (912, 504). `rect` null is step 6 with no line to light (R3 gap 6): the card stands centred.
 */
export function placeCard(place: Placement, rect: Box | null, card: { w: number; h: number }, frame: { w: number; h: number }): { x: number; y: number } {
  const maxX = frame.w - card.w - FRAME;
  const maxY = frame.h - card.h - FRAME;
  if (!rect) return { x: clamp((frame.w - card.w) / 2, FRAME, maxX), y: clamp((frame.h - card.h) / 2, FRAME, maxY) };
  switch (place) {
    case "beside":
      // 32 above the slot: the boards draw 31 at Commanders and 33 at Decks.
      return { x: clamp(rect.x + rect.w + BESIDE, FRAME, maxX), y: clamp(rect.y - 32, FRAME, maxY) };
    case "beside-foot":
      // The account button sits at the rail's foot: the card's foot is 14px above the frame's.
      return { x: clamp(rect.x + rect.w + BESIDE, FRAME, maxX), y: clamp(maxY, FRAME, maxY) };
    case "below-start":
      return { x: clamp(rect.x, FRAME, maxX), y: clamp(rect.y + rect.h + 18, FRAME, maxY) };
    case "beside-start": {
      // A tall section (Friends' requests box and list, boards F3/F4): 24px beside it, the card's head level with the
      // section's. Where the column leaves no room beside it (narrower desktop widths), the card goes under instead.
      const x = rect.x + rect.w + BESIDE;
      if (x <= maxX) return { x, y: clamp(rect.y, FRAME, maxY) };
      return placeCard("under", rect, card, frame);
    }
    case "under": {
      // The slot cutout's 5px of room, then the 18px gap: 23 under the control's own box.
      const gap = ROOM.slot.pad + 18;
      // A control too tall for the card to fit under it inside the frame, however it scrolls (Friends' Pods pane with
      // its pods): 24px beside it instead, head level with it (handoff `addendum-tour`, "or 24px beside a tall one"),
      // on its right when the frame has room there, else on its left.
      if (rect.h + gap + card.h > frame.h - FRAME * 2) {
        const right = rect.x + rect.w + BESIDE;
        const left = rect.x - BESIDE - card.w;
        if (right <= maxX) return { x: right, y: clamp(rect.y, FRAME, maxY) };
        if (left >= FRAME) return { x: left, y: clamp(rect.y, FRAME, maxY) };
        // Neither side has room (a control about the frame's width): no place clears it, so the card stays in the frame.
      }
      const x = rect.x + card.w <= frame.w - FRAME ? rect.x : rect.x + rect.w - card.w;
      return { x: clamp(x, FRAME, maxX), y: clamp(rect.y + rect.h + gap, FRAME, maxY) };
    }
    case "below-end": {
      const below = rect.y + rect.h + FRAME;
      // Below when it fits, else above, else as low as the frame allows.
      const y = below + card.h <= frame.h - FRAME ? below : rect.y - FRAME - card.h >= FRAME ? rect.y - FRAME - card.h : maxY;
      // Clamped too: a lit card pushed below the frame (Home's table cards above step 1) must not take the card's
      // foot, and its Next, off screen.
      return { x: clamp(rect.x + rect.w - card.w, FRAME, maxX), y: clamp(y, FRAME, maxY) };
    }
  }
}
