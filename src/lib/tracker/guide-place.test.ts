import { describe, expect, it } from "vitest";
import { centre, edgePoint, freeRun, placeLabels, type Box } from "./guide-place";

const bounds: Box = { x: 0, y: 0, w: 390, h: 800 };
const hit = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe("placeLabels", () => {
  it("puts a label on its ideal spot when it is free", () => {
    const out = placeLabels(bounds, [], [{ id: "a", size: { w: 100, h: 40 }, ideal: { x: 200, y: 300 } }]);
    const a = out.get("a")!;
    expect(Math.abs(centre(a).x - 200)).toBeLessThanOrEqual(6);
    expect(Math.abs(centre(a).y - 300)).toBeLessThanOrEqual(6);
  });
  it("keeps clear of a cutout and of an earlier label", () => {
    const cut: Box = { x: 150, y: 280, w: 100, h: 40 };
    const out = placeLabels(bounds, [cut], [
      { id: "a", size: { w: 100, h: 40 }, ideal: { x: 200, y: 300 } },
      { id: "b", size: { w: 100, h: 40 }, ideal: { x: 200, y: 300 } },
    ]);
    const a = out.get("a")!;
    const b = out.get("b")!;
    expect(hit(a, cut)).toBe(false);
    expect(hit(b, cut)).toBe(false);
    expect(hit(a, b)).toBe(false);
  });
  it("stays inside the bounds", () => {
    const a = placeLabels(bounds, [], [{ id: "a", size: { w: 100, h: 40 }, ideal: { x: -500, y: 9000 } }]).get("a")!;
    expect(a.x).toBeGreaterThanOrEqual(0);
    expect(a.y + a.h).toBeLessThanOrEqual(800);
  });
  it("prefers spots inside its home box", () => {
    const home: Box = { x: 0, y: 600, w: 390, h: 200 };
    const a = placeLabels(bounds, [], [{ id: "a", size: { w: 100, h: 40 }, ideal: { x: 200, y: 590 }, home }]).get("a")!;
    expect(a.y).toBeGreaterThanOrEqual(600);
  });
  it("takes the least-overlapping spot when nothing is free", () => {
    // A wall across the whole field but for a 60px strip down the right edge, which a 100px label can only half fill.
    const wall: Box = { x: 0, y: 0, w: 330, h: 800 };
    const a = placeLabels(bounds, [wall], [{ id: "a", size: { w: 100, h: 40 }, ideal: { x: 100, y: 300 } }]).get("a")!;
    expect(a.x + a.w).toBeGreaterThan(330);
    expect(a.x).toBeGreaterThan(200);
  });
});

describe("placeLabels, a label larger than the field", () => {
  it("is pinned to the field's corner, never placed outside the bounds", () => {
    const a = placeLabels(bounds, [], [{ id: "a", size: { w: 500, h: 40 }, ideal: { x: 200, y: 300 } }]).get("a")!;
    expect(a.x).toBeGreaterThanOrEqual(bounds.x);
  });
});

describe("edgePoint", () => {
  it("is where the ray from the box centre toward the point leaves the box", () => {
    const p = edgePoint({ x: 0, y: 0, w: 100, h: 40 }, { x: 300, y: 20 });
    expect(p.x).toBeCloseTo(100);
    expect(p.y).toBeCloseTo(20);
  });
});

describe("a leader a label would draw", () => {
  it("keeps clear of a fixed leader that would cross it", () => {
    const to = { x: 200, y: 600 };
    const out = placeLabels(bounds, [], [{ id: "a", size: { w: 100, h: 40 }, ideal: { x: 200, y: 400 }, to }], [[{ x: 190, y: 330 }, { x: 190, y: 470 }]]);
    const a = out.get("a")!;
    expect(a.x < 190 && 190 < a.x + a.w && a.y < 470 && 330 < a.y + a.h).toBe(false);
  });
});

describe("freeRun", () => {
  it("is the whole span when nothing blocks it", () => {
    expect(freeRun(6, 800, [])).toEqual([6, 800]);
  });
  it("is the longest stretch between blocks", () => {
    expect(freeRun(0, 800, [[100, 200], [500, 520]])).toEqual([200, 500]);
  });
  it("takes the foot when a block ends early, and the head when one starts late", () => {
    expect(freeRun(0, 800, [[0, 100]])).toEqual([100, 800]);
    expect(freeRun(0, 800, [[700, 900]])).toEqual([0, 700]);
  });
  it("ignores blocks outside the span and merges overlapping ones", () => {
    expect(freeRun(100, 400, [[0, 50], [150, 250], [200, 300]])).toEqual([300, 400]);
  });
});

// G1: nothing overlaps. One board (390x844 phone, panels as cutouts), one case per card form the guide tries in turn.
describe("G1 for callout placement at card-sized blocks (the card itself is proved by the browser probe)", () => {
  const phone: Box = { x: 0, y: 0, w: 390, h: 844 };
  const panels: Box[] = [
    { x: 0, y: 0, w: 390, h: 280 },
    { x: 0, y: 564, w: 390, h: 280 },
  ];
  const ideal = { x: 195, y: 422 };
  const forms: Record<string, { w: number; h: number }[]> = {
    "one card": [{ w: 340, h: 250 }],
    split: [{ w: 340, h: 120 }, { w: 340, h: 120 }],
    dense: [{ w: 340, h: 200 }],
    flow: [{ w: 160, h: 90 }, { w: 160, h: 90 }, { w: 160, h: 90 }],
    scroll: [{ w: 340, h: 270 }],
  };
  for (const [name, sizes] of Object.entries(forms)) {
    it(`${name}: no card over a panel or another card`, () => {
      // As the component does: one card at a time, each earlier card an avoid box for the next, each aiming at its own share of the band.
      const boxes: Box[] = [];
      sizes.forEach((size, i) => {
        const aim = { x: ideal.x, y: 280 + ((i + 0.5) * 284) / sizes.length };
        boxes.push(placeLabels(phone, [...panels, ...boxes], [{ id: "c", size, ideal: aim }]).get("c")!);
      });
      for (const b of boxes) for (const p of panels) expect(hit(b, p)).toBe(false);
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) expect(hit(boxes[i], boxes[j])).toBe(false);
    });
  }
});
