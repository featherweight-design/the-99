// Set release R17 / readiness C7: the admin preview's stages. Each pins the day the page is drawn for, so every loader
// takes that `asOf` and the stage switch is a navigation, not client state. Announced joins with its addendum (Gap 1).

import type { ReleaseRecord } from "./records";

export type PreviewStage = "day0" | "day14";

export const PREVIEW_STAGES: readonly PreviewStage[] = ["day0", "day14"];

export const parsePreviewStage = (v: unknown): PreviewStage => (v === "day14" ? "day14" : "day0");

/** Noon UTC on the stage's day: inside the street date (after the 07:00 feed moment), and on `edhrecOn` for day 14. */
export function previewAsOf(record: ReleaseRecord, stage: PreviewStage): Date {
  return new Date(`${stage === "day14" ? record.edhrecOn : record.streetDate}T12:00:00Z`);
}
