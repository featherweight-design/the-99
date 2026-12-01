"use client";

// The 3D dice (F13 dice): `@3d-dice/dice-box-threejs`, loaded only when someone first rolls. The result is chosen here
// with `crypto` and the dice are thrown to land on it (`1d20@N`), so the number on screen never depends on the physics.
// Every failure (the import, no WebGL, reduced motion) leaves the roll to the plain result card with no animation.

import { captureClientError } from "../../lib/sentry/capture-client";

export type DieKind = "d6" | "d20" | "coin";

export const SIDES: Record<DieKind, number> = { d6: 6, d20: 20, coin: 2 };

/** A fair roll of 1..sides, from `crypto` (rejection sampling, so no side is favored). */
export function rollFair(sides: number): number {
  const limit = Math.floor(0x1_0000_0000 / sides) * sides;
  const buf = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(buf);
    if (buf[0] < limit) return (buf[0] % sides) + 1;
  }
}

type Point = { x: number; y: number };
type Xyz = { x: number; y: number; z: number };
type Vector = { pos: Xyz; velocity: Xyz };
type Die = {
  position: { clone(): { project(camera: unknown): Point; x: number }; copy(v: Xyz): unknown; x: number; y: number; z: number };
  body: { position: Xyz };
  result: unknown[];
  scale?: { x: number };
  geometry: { computeBoundingSphere(): void; boundingSphere: { radius: number } };
};
type Box = {
  roll: (notation: string) => Promise<unknown>;
  clearDice: () => void;
  diceList: Die[];
  camera: unknown;
  // The library's own throw: `startClickThrow` draws each die's start and velocity, `simulateThrow` runs the physics to
  // rest before anything is drawn, and `spawnDice(vector, die)` puts a die back at its start.
  startClickThrow: (notation: string) => { vectors: Vector[] };
  simulateThrow: () => void;
  spawnDice: (vector: Vector, die: Die) => void;
  notationVectors: { vectors: Vector[] };
  // The die factory: `baseScale` sets a die's size in px; its geometry and texture caches are made at that size.
  DiceFactory: { baseScale: number; geometries: Record<string, unknown>; materials_cache: Record<string, unknown> };
};
type Scene = { el: HTMLDivElement; box: Box };

/** Where one die is thrown from, the point it is thrown toward and the rectangle (viewport px) it must come to rest in. */
export type Aim = { from: Point; to: Point; cell: { l: number; t: number; r: number; b: number } };

/** The aims of the throw in flight; null for the library's own random throw. */
let aims: readonly Aim[] | null = null;

/** How many throws were simulated before one fit, kept on the layer for a probe to read. */
const TRIES_ATTR = "data-throw-tries";
/** A die's radius on screen in px, and (once it settles) where each die rests: a probe reads both off the layer. */
const RADIUS_ATTR = "data-die-radius";
const POINTS_ATTR = "data-die-points";
const MAX_TRIES = 60;
/** A die's size in px (the library's `baseScale`) on a 390px-wide phone, and the shorter screen side that size is measured at. */
const DIE_SCALE = 110;
const PHONE_SHORT = 390;
/** The share of its seat's shorter side a die may take once it scales up: a larger screen does not let it crowd its cell. */
const CELL_SHARE = 0.6;
/** Centre-to-centre distance two settled dice keep, in die radii (touching is 2). */
const GAP_RADII = 2.27;
/** Throw speed per pixel from the thrower to its aim, its spread of angle and its jitter (measured on the library's physics). */
const SPEED = 3;
const SPEED_JITTER = 0.12;
const SPREAD = 0.15;

let scene: Promise<Scene | null> | null = null;

export const reducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function hasWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") ?? c.getContext("webgl"));
  } catch {
    // silent-catch: expected: refusal: a browser without WebGL answers as unsupported.
    return false;
  }
}

/**
 * The one dice scene, made on first use and kept: the library has no teardown and adds a resize listener per instance,
 * so it lives in a fixed layer on `document.body` that is shown only while a roll is on screen. Null when it cannot run.
 */
function getScene(): Promise<Scene | null> {
  if (reducedMotion() || !hasWebGL()) return Promise.resolve(null);
  scene ??= import("@3d-dice/dice-box-threejs")
    .then(async ({ default: DiceBox }) => {
      const el = document.createElement("div");
      el.id = "tracker-dice";
      el.setAttribute("aria-hidden", "true");
      Object.assign(el.style, { position: "fixed", inset: "0", zIndex: "60", pointerEvents: "none", visibility: "hidden" });
      document.body.append(el);
      const css = getComputedStyle(document.documentElement);
      // The scene paints from the theme's tokens. The named fallbacks only stand in if a token is somehow unset, so
      // a die is never drawn with an empty colour.
      const token = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
      const box = new DiceBox("#tracker-dice", {
        sounds: false,
        shadows: true,
        theme_material: "plastic",
        theme_customColorset: {
          name: "tracker",
          foreground: token("--bg", "black"),
          background: token("--accent", "darkgoldenrod"),
          outline: token("--bg", "black"),
          texture: "none",
          material: "plastic",
        },
        baseScale: DIE_SCALE,
        strength: 1.2,
      });
      await box.initialize();
      installAimedThrow(box, el);
      return { el, box } satisfies Scene;
    })
    .catch((e) => {
      captureClientError("tracker.dice-load", e);
      return null;
    });
  return scene;
}

/** Draws each die's start and velocity from its aim: a throw from the thrower's seat toward a point in front of it. */
function aimVectors(vectors: Vector[], el: HTMLElement) {
  const r = el.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  vectors.forEach((v, k) => {
    const a = aims?.[k];
    if (!a) return;
    const dx = a.to.x - a.from.x;
    const dy = -(a.to.y - a.from.y);
    const angle = (Math.random() - 0.5) * SPREAD;
    const speed = SPEED * (1 + (Math.random() - 0.5) * SPEED_JITTER);
    v.pos = { x: a.from.x - cx, y: -(a.from.y - cy), z: 250 };
    v.velocity = { x: (dx * Math.cos(angle) - dy * Math.sin(angle)) * speed, y: (dx * Math.sin(angle) + dy * Math.cos(angle)) * speed, z: -10 };
  });
}

/**
 * Aimed throws. The library throws every die from a random corner and the dice pile up, so for a throw with aims
 * (`throwDice(.., aims)`) each die starts at its own aim and is thrown toward the point in front of it. The physics is
 * run to rest before anything is drawn (`simulateThrow`), so the resting places are known up front: a throw where two
 * dice would touch, or one would come to rest outside its cell, is thrown again with new jitter (the sim is
 * a few ms), up to MAX_TRIES, and the best of them is kept. The result is chosen by the caller and is untouched.
 */
function installAimedThrow(box: Box, el: HTMLDivElement) {
  const startThrow = box.startClickThrow.bind(box);
  box.startClickThrow = (notation) => {
    const throwing = startThrow(notation);
    aimVectors(throwing.vectors, el);
    return throwing;
  };
  const simulate = box.simulateThrow.bind(box);
  const place = (d: Die): Point => {
    d.position.copy(d.body.position);
    const p = d.position.clone().project(box.camera);
    const r = el.getBoundingClientRect();
    return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height };
  };
  const radius = (d: Die): number => {
    d.geometry.computeBoundingSphere();
    const edge = d.position.clone();
    edge.x += d.geometry.boundingSphere.radius * (d.scale?.x ?? 1);
    const r = el.getBoundingClientRect();
    return Math.abs(((edge.project(box.camera).x - d.position.clone().project(box.camera).x) / 2) * r.width);
  };
  /** The margin by which the settled dice are apart and inside their cells: 0 or more fits. */
  const fit = (): number => {
    const dice = box.diceList;
    const pts = dice.map(place);
    const gap = GAP_RADII * radius(dice[0]);
    let margin = Infinity;
    pts.forEach((p, i) => {
      for (let j = i + 1; j < pts.length; j++) margin = Math.min(margin, Math.hypot(p.x - pts[j].x, p.y - pts[j].y) - gap);
      const a = aims?.[i];
      if (a) margin = Math.min(margin, p.x - a.cell.l, a.cell.r - p.x, p.y - a.cell.t, a.cell.b - p.y);
    });
    return margin;
  };
  /** Moves each die's start by its miss, in world units (a die's world radius over its radius on screen gives the scale). */
  const correct = (vectors: Vector[]) =>
    box.diceList.forEach((d, i) => {
      const a = aims?.[i];
      if (!a) return;
      const p = place(d);
      const k = (d.geometry.boundingSphere.radius * (d.scale?.x ?? 1)) / radius(d);
      vectors[i].pos.x += (a.to.x - p.x) * k;
      vectors[i].pos.y -= (a.to.y - p.y) * k;
    });
  const restart = (vectors: Vector[]) => box.diceList.forEach((d, i) => {
    d.result = [];
    box.spawnDice(vectors[i], d);
  });
  box.simulateThrow = () => {
    if (!aims) return simulate();
    const vectors = box.notationVectors.vectors;
    let best = { margin: -Infinity, vectors: structuredClone(vectors) };
    let tries = 0;
    let margin: number;
    for (;;) {
      simulate();
      tries++;
      margin = fit();
      if (margin > best.margin) best = { margin, vectors: structuredClone(vectors) };
      if (margin >= 0 || tries >= MAX_TRIES) break;
      // Most retries move each die's start by how far it missed (the throw is the same physics, so it rests about that much
      // closer); every sixth draws a fresh throw, so a die that cannot be walked to its aim is not stuck.
      if (tries % 6 === 0) aimVectors(vectors, el);
      else correct(vectors);
      restart(vectors);
    }
    if (best.margin > margin) {
      // The last throw was not the best one: put the best one's starts back and settle it again (same starts, same physics; the probe checks the dice that actually rest).
      best.vectors.forEach((v, i) => Object.assign(vectors[i], v));
      restart(vectors);
      simulate();
    }
    el.setAttribute(TRIES_ATTR, String(tries));
    el.setAttribute(RADIUS_ATTR, String(Math.round(radius(box.diceList[0]))));
  };
}

/**
 * The die size for a throw. Aimed dice (the turn-order roll) keep the share of the screen they take on a 390px phone, so
 * they grow with the shorter screen side, but never past `CELL_SHARE` of the smallest seat cell and never below the phone
 * size. Any other roll uses the phone size.
 */
function dieScale(screen: { width: number; height: number }, aim?: readonly Aim[]): number {
  if (!aim?.length) return DIE_SCALE;
  const cell = Math.min(...aim.map((a) => Math.min(a.cell.r - a.cell.l, a.cell.b - a.cell.t)));
  return Math.round(Math.max(DIE_SCALE, Math.min((DIE_SCALE * Math.min(screen.width, screen.height)) / PHONE_SHORT, CELL_SHARE * cell)));
}

/** How many times the phone-size die a throw's die is (1 on a phone): the settled ring, its number and its mark scale by the same share. */
export function dieShare(aim: readonly Aim[]): number {
  return dieScale({ width: document.documentElement.clientWidth, height: document.documentElement.clientHeight }, aim) / DIE_SCALE;
}

/** Starts loading the scene ahead of the first roll (the dice menu opening), so the throw is not held up by the download. */
export function warmDice() {
  void getScene();
}

/**
 * Throws dice that land on `results` (one die each) and resolves true once they settle, or false at once when the scene
 * cannot run, so the caller shows the plain result straight away. With `aim` (one per die) each die is thrown from its
 * own start toward its own point and the settled dice are kept apart (`installAimedThrow`).
 */
export async function throwDice(kind: DieKind, results: readonly number[], aim?: readonly Aim[]): Promise<boolean> {
  const s = await getScene();
  if (!s) return false;
  try {
    s.box.clearDice();
    [POINTS_ATTR, TRIES_ATTR, RADIUS_ATTR].forEach((a) => s.el.removeAttribute(a));
    s.el.style.visibility = "visible";
    const size = dieScale(s.el.getBoundingClientRect(), aim);
    const factory = s.box.DiceFactory;
    if (factory.baseScale !== size) {
      factory.baseScale = size;
      factory.geometries = {};
      factory.materials_cache = {};
    }
    aims = aim ?? null;
    await s.box.roll(`${results.length}d${SIDES[kind]}@${results.join(",")}`);
    s.el.setAttribute(POINTS_ATTR, JSON.stringify(await diePoints()));
    return true;
  } catch (e) {
    captureClientError("tracker.dice-throw", e);
    hideDice();
    return false;
  } finally {
    aims = null;
  }
}

/** Clears the dice and hides the layer: the roll's overlay closing. */
export function hideDice() {
  void scene?.then((s) => {
    if (!s) return;
    s.box.clearDice();
    s.el.style.visibility = "hidden";
  });
}

/**
 * Where each thrown die came to rest, in viewport pixels: its centre projected through the scene's camera onto the
 * fixed full-screen layer. Empty with no scene. Read once the throw settles, so a tap on a die can roll again (bug 9).
 */
export async function diePoints(): Promise<{ x: number; y: number }[]> {
  const s = await scene;
  if (!s) return [];
  const r = s.el.getBoundingClientRect();
  return s.box.diceList.map((d) => {
    const p = d.position.clone().project(s.box.camera);
    return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height };
  });
}
