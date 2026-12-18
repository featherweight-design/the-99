import type { LoreSource } from "../../db/schema";
import { arcById, type LoreArc } from "./arcs";

/**
 * The pure rules of a Card of the week piece (Admin › Lore addendum M5–M8, readiness clarifications 7–9): what a save may
 * hold, what a piece needs before it can be scheduled, and its public slug. The database half is `lore-writes.ts`.
 */

export const TITLE_MAX = 70;
export const HOOK_MAX = 240;
export const WRITER_MAX = 80;
export const BODY_MAX = 20_000;
export const ART_NOTE_MAX = 2_000;
export const SOURCES_MAX = 8;
export const SOURCE_FIELD_MAX = 200;

export type PieceInput = {
  arcId: string;
  week: number;
  scryfallId: string | null;
  title: string;
  hook: string;
  writer: string;
  body: string;
  artNote: string;
  sources: LoreSource[];
};

export type PieceRefusal = "arc" | "week" | "card" | "title" | "hook" | "writer" | "body" | "art" | "sources" | "source";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Trims every text field and normalises the body's line endings and paragraph gaps (one blank line between paragraphs). */
export function normalizePiece(input: PieceInput): PieceInput {
  return {
    arcId: input.arcId.trim(),
    week: input.week,
    scryfallId: input.scryfallId?.trim() || null,
    title: input.title.trim(),
    hook: input.hook.trim(),
    writer: input.writer.trim(),
    body: paragraphs(input.body).join("\n\n"),
    artNote: input.artNote.trim(),
    sources: input.sources.map((s) => ({ title: s.title.trim(), by: s.by.trim(), url: s.url.trim(), kind: s.kind })),
  };
}

/** The body's paragraphs: split on blank lines, each trimmed, empty ones dropped. */
export function paragraphs(body: string): string[] {
  return body.replace(/\r\n?/g, "\n").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
}

export function wordCount(body: string): number {
  const t = body.trim();
  return t ? t.split(/\s+/).length : 0;
}

/** Reading time at 200 words a minute, at least one minute. */
export function readMinutes(body: string): number {
  return Math.max(1, Math.round(wordCount(body) / 200));
}

function isHttpsUrl(url: string): boolean {
  try {
    return new URL(url).protocol === "https:";
  } catch {
    return false;
  }
}

/** The first field a normalised save fails on, or null. A draft may be incomplete; it may never be malformed. */
export function checkPiece(p: PieceInput): PieceRefusal | null {
  const arc = arcById(p.arcId);
  if (!arc) return "arc";
  if (!Number.isInteger(p.week) || p.week < 1 || p.week > arc.weeks.length) return "week";
  if (p.scryfallId !== null && !UUID.test(p.scryfallId)) return "card";
  if (p.title.length > TITLE_MAX) return "title";
  if (p.hook.length > HOOK_MAX) return "hook";
  if (p.writer.length > WRITER_MAX) return "writer";
  if (p.body.length > BODY_MAX) return "body";
  if (p.artNote.length > ART_NOTE_MAX) return "art";
  if (p.sources.length > SOURCES_MAX) return "sources";
  for (const s of p.sources) {
    if (!s.title || s.title.length > SOURCE_FIELD_MAX || s.by.length > SOURCE_FIELD_MAX) return "source";
    if (s.kind !== "read" && s.kind !== "listen") return "source";
    if (!isHttpsUrl(s.url) || s.url.length > 2_000) return "source";
  }
  return null;
}

export const READY_KEYS = ["title", "hook", "card", "story", "writer", "source"] as const;
export type ReadyKey = (typeof READY_KEYS)[number];

/** M6: what a piece still lacks before it can be scheduled, in the checklist's order. */
export function readiness(p: Pick<PieceInput, "title" | "hook" | "scryfallId" | "body" | "writer" | "sources">): { key: ReadyKey; ok: boolean }[] {
  const ok: Record<ReadyKey, boolean> = {
    title: p.title.trim().length > 0,
    hook: p.hook.trim().length > 0,
    card: p.scryfallId !== null,
    story: wordCount(p.body) > 0,
    writer: p.writer.trim().length > 0,
    source: p.sources.length > 0,
  };
  return READY_KEYS.map((key) => ({ key, ok: ok[key] }));
}

export const isReady = (p: Parameters<typeof readiness>[0]) => readiness(p).every((c) => c.ok);

/** A title as a URL slug: ASCII, lowercase, hyphens, at most 60 characters, never empty. */
export function slugify(title: string): string {
  const s = title
    .replace(/[ÆæǼǽ]/g, "ae").replace(/[Œœ]/g, "oe").replace(/[Øø]/g, "o").replace(/ß/g, "ss")
    .replace(/[Łł]/g, "l").replace(/[Đđ]/g, "d").replace(/[Þþ]/g, "th")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");
  return s || "piece";
}

/** The first of `base`, `base-2`, `base-3`… that `taken` does not hold. */
export function freeSlug(base: string, taken: ReadonlySet<string>): string {
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
}

export function arcOf(p: Pick<PieceInput, "arcId">): LoreArc | null {
  return arcById(p.arcId);
}
