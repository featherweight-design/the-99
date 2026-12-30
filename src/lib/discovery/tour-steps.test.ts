import { describe, expect, it } from "vitest";
import { CARD_W, FRAME as FRAME_GAP, PICTURES, PICTURE_FOCUS, STEPS, cutoutFor, placeCard, stepsFor, tourPictureSrc } from "./tour-steps";
import { SHOTS } from "../about/shots.generated";
import { CAPTURED_THEMES } from "../about/captured-themes";

const FRAME = { w: 1280, h: 800 };
const card = { w: CARD_W, h: 260 };

describe("the tour's stops", () => {
  it("runs six steps in the drawn order, Buying lighting Decks", () => {
    expect(STEPS.map((s) => s.key)).toEqual(["collection", "commanders", "decks", "buying", "rules", "look", "whatsNew"]);
    expect(STEPS.map((s) => s.target)).toEqual(["tour:step-one", "tour:commanders", "tour:decks", "tour:decks", "tour:rules", "tour:account", "tour:banner"]);
    expect(STEPS.filter((s) => s.picture).map((s) => s.picture)).toEqual(["tour-commanders", "tour-decks", "tour-shopping"]);
  });

  it("the Credits stop sits after Buying and before Your look, lighting the welcome strip, in both modes", () => {
    for (const mode of ["first-run", "dashboard"] as const) {
      const keys = stepsFor(mode, true, false).map((s) => s.key);
      expect(keys).toEqual(["collection", "commanders", "decks", "buying", "credits", "rules", "look", "whatsNew"]);
      const credits = stepsFor(mode, true, false).find((s) => s.key === "credits")!;
      expect(credits).toMatchObject({ target: "tour:welcome", kind: "banner", place: "below-start", lit: "welcome", picture: null });
      expect(stepsFor(mode, false, false).map((s) => s.key)).toEqual(["collection", "commanders", "decks", "buying", "rules", "look", "whatsNew"]);
    }
  });

  it("the Install stop comes last, after What's new, lighting the header slot, with or without Credits, in both modes", () => {
    for (const mode of ["first-run", "dashboard"] as const) {
      expect(stepsFor(mode, false, true).map((s) => s.key)).toEqual(["collection", "commanders", "decks", "buying", "rules", "look", "whatsNew", "install"]);
      expect(stepsFor(mode, true, true).map((s) => s.key)).toEqual(["collection", "commanders", "decks", "buying", "credits", "rules", "look", "whatsNew", "install"]);
      expect(stepsFor(mode, true, true).at(-1)).toMatchObject({ target: "tour:install", kind: "slot", lit: "install", picture: null });
    }
  });

  it("a run's list is one of eight fixed constants, never rebuilt", () => {
    for (const mode of ["first-run", "dashboard"] as const)
      for (const credits of [false, true])
        for (const install of [false, true]) expect(stepsFor(mode, credits, install)).toBe(stepsFor(mode, credits, install));
    expect(stepsFor("first-run", false, false)).toBe(STEPS);
  });

  it("docks first run's step 1 at FRAME (discovery r4, call 2), and no other stop, the dashboard's step 1 included", () => {
    for (const mode of ["first-run", "dashboard"] as const)
      for (const credits of [false, true])
        for (const install of [false, true]) {
          const [first, ...rest] = stepsFor(mode, credits, install);
          expect(first.dock).toBe(mode === "first-run" ? FRAME_GAP : undefined);
          for (const step of rest) expect(step.dock).toBeUndefined();
        }
  });
});

describe("cutoutFor", () => {
  it("keeps the ring on screen for a control at the frame's edge", () => {
    const edge = cutoutFor({ x: 350, y: 20, w: 36, h: 36 }, "slot", true, 390);
    expect(edge.x + edge.w).toBe(384);
    const left = cutoutFor({ x: 2, y: 20, w: 36, h: 36 }, "slot", true, 390);
    expect(left.x).toBe(6);
    // A control well inside the frame is unchanged.
    expect(cutoutFor({ x: 100, y: 20, w: 36, h: 36 }, "slot", true, 390)).toEqual(cutoutFor({ x: 100, y: 20, w: 36, h: 36 }, "slot"));
  });

  it("gives a slot 5px of room and a 14 corner, the account button 4px and a round one, a card 8 and 20", () => {
    expect(cutoutFor({ x: 12, y: 163, w: 38, h: 38 }, "slot")).toEqual({ x: 7, y: 158, w: 48, h: 48, r: 14 });
    expect(cutoutFor({ x: 13, y: 750, w: 36, h: 36 }, "account")).toEqual({ x: 9, y: 746, w: 44, h: 44, r: 22 });
    // The header's 38px square, inside the button's 3px pad: 4px of room and a 15 corner at 390.
    expect(cutoutFor({ x: 326, y: 20, w: 44, h: 44 }, "account", true)).toEqual({ x: 325, y: 19, w: 46, h: 46, r: 15 });
    expect(cutoutFor({ x: 90, y: 186, w: 1162, h: 304 }, "card").r).toBe(20);
    expect(cutoutFor({ x: 90, y: 120, w: 1162, h: 46 }, "banner")).toMatchObject({ x: 82, w: 1178, r: 16 });
  });
});

describe("placeCard, against the boards' step geometry", () => {
  it("puts step 1's card under the lit card, at its end", () => {
    expect(placeCard("below-end", { x: 90, y: 186, w: 1162, h: 304 }, card, { w: 1280, h: 900 })).toEqual({ x: 912, y: 504 });
  });

  it("keeps the card inside the frame when the lit card sits below it", () => {
    const p = placeCard("below-end", { x: 90, y: 1000, w: 1162, h: 304 }, card, FRAME);
    expect(p.y + card.h).toBeLessThanOrEqual(FRAME.h - 14);
  });

  it("puts it above the lit card when the frame has no room below, never over it", () => {
    const p = placeCard("below-end", { x: 90, y: 400, w: 1162, h: 304 }, card, FRAME);
    expect(p.y + card.h).toBeLessThanOrEqual(400 - 14);
  });

  it("puts a slot's card beside the rail, its head level with the slot", () => {
    expect(placeCard("beside", { x: 12, y: 163, w: 38, h: 38 }, card, FRAME)).toEqual({ x: 74, y: 131 });
    expect(placeCard("beside", { x: 12, y: 247, w: 38, h: 38 }, card, FRAME)).toEqual({ x: 74, y: 215 });
  });

  it("stands the account step's card on the frame's foot, 14 above it", () => {
    const p = placeCard("beside-foot", { x: 13, y: 750, w: 36, h: 36 }, card, FRAME);
    expect(p).toEqual({ x: 73, y: FRAME.h - card.h - 14 });
  });

  it("puts step 6's card under the banner, at its start", () => {
    expect(placeCard("below-start", { x: 90, y: 120, w: 1162, h: 46 }, card, FRAME)).toEqual({ x: 90, y: 184 });
  });

  it("centres the card when Home draws no line to light (R3 gap 6)", () => {
    expect(placeCard("below-start", null, card, FRAME)).toEqual({ x: (1280 - CARD_W) / 2, y: (800 - 260) / 2 });
  });

  it("puts a page tour's card 18px under the slot's cutout, at the control's start (walkthroughs decision 13)", () => {
    // The cutout's 5px of room, then 18: 23 under the control's own box.
    expect(placeCard("under", { x: 120, y: 90, w: 60, h: 36 }, card, FRAME)).toEqual({ x: 120, y: 90 + 36 + 23 });
  });

  it("right-aligns an under card to the control when left-aligned would leave the frame", () => {
    const p = placeCard("under", { x: 1100, y: 90, w: 140, h: 36 }, card, FRAME);
    expect(p).toEqual({ x: 1100 + 140 - CARD_W, y: 149 });
  });

  it("clamps an under card into the frame when there is no room below", () => {
    const p = placeCard("under", { x: 120, y: 700, w: 60, h: 36 }, card, FRAME);
    expect(p.y).toBe(800 - 260 - 14);
  });

  it("puts an under card 24px beside a control too tall to fit it under, on the side the frame has room", () => {
    // Friends' Pods pane at the right edge, taller than the frame: the card goes on its left, head level with it.
    expect(placeCard("under", { x: 814, y: 0, w: 446, h: 1178 }, card, FRAME)).toEqual({ x: 814 - 24 - CARD_W, y: 14 });
    // The same pane with room on its right.
    expect(placeCard("under", { x: 300, y: 120, w: 446, h: 1178 }, card, FRAME)).toEqual({ x: 300 + 446 + 24, y: 120 });
  });

  it("keeps an under card inside the frame when a tall control leaves no room on either side", () => {
    const p = placeCard("under", { x: 100, y: 0, w: 1080, h: 1178 }, card, FRAME);
    expect(p.x).toBeGreaterThanOrEqual(14);
    expect(p.x + CARD_W).toBeLessThanOrEqual(1280 - 14);
    expect(p.y + card.h).toBeLessThanOrEqual(800 - 14);
  });

  it("puts a beside-start card 24px beside a tall section, head level with it, and under it when there is no room", () => {
    // Board F3: the requests box's own box at (102, 160, 666 x 530) puts the card at (792, 160).
    expect(placeCard("beside-start", { x: 102, y: 160, w: 666, h: 530 }, card, FRAME)).toEqual({ x: 792, y: 160 });
    const wide = { x: 100, y: 160, w: 1000, h: 300 };
    expect(placeCard("beside-start", wide, card, FRAME)).toEqual(placeCard("under", wide, card, FRAME));
  });

  it("keeps the card 14px inside the frame", () => {
    const p = placeCard("beside", { x: 1200, y: 2, w: 38, h: 38 }, card, FRAME);
    expect(p.x).toBe(1280 - CARD_W - 14);
    expect(p.y).toBe(14);
  });
});

describe("tourPictureSrc", () => {
  it("names a capture made for every registered picture, in every captured theme, and the default's for any other", () => {
    for (const key of CAPTURED_THEMES) {
      for (const p of PICTURES) {
        expect(tourPictureSrc(key, p)).toBe(`/about/shots/${key}/${p}.webp`);
        expect((SHOTS as Record<string, Record<string, unknown> | undefined>)[key]?.[p]).toBeTruthy();
      }
    }
    expect(tourPictureSrc("edge", "tour-decks")).toBe("/about/shots/edge/tour-decks.webp");
    expect(tourPictureSrc("retired", "tour-decks")).toBe("/about/shots/amonkhet/tour-decks.webp");
  });

  it("gives every registered picture a focus, and no other", () => {
    expect(Object.keys(PICTURE_FOCUS).sort()).toEqual([...PICTURES].sort());
  });
});
