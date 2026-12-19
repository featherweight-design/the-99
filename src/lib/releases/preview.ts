// Set release R17 / readiness C7: the admin preview's stages. Each pins the day the page is drawn for, so every loader
// takes that `asOf` and the stage switch is a navigation, not client state. Announced is the design addendum R2 (A4):
// no release page yet, so it draws the shipped doors a reader meets that day.

import type { ReleaseRecord } from "./records";

export type PreviewStage = "announced" | "day0" | "day14";

/** The switch's order (A4: Announced first). */
export const PREVIEW_STAGES: readonly PreviewStage[] = ["announced", "day0", "day14"];

/** The Announced stage's day: this many days before the street date, inside Wizards' 2–4 week decklist window (A4). */
export const ANNOUNCED_LEAD_DAYS = 18;

const DAY_MS = 86_400_000;

export const parsePreviewStage = (v: unknown): PreviewStage => (v === "day14" || v === "announced" ? v : "day0");

/** Noon UTC on the stage's day: inside the street date (after the 07:00 feed moment), and on `edhrecOn` for day 14. */
export function previewAsOf(record: ReleaseRecord, stage: PreviewStage): Date {
  if (stage === "announced") return new Date(Date.parse(`${record.streetDate}T12:00:00Z`) - ANNOUNCED_LEAD_DAYS * DAY_MS);
  return new Date(`${stage === "day14" ? record.edhrecOn : record.streetDate}T12:00:00Z`);
}
