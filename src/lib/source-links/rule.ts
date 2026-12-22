/**
 * Source links (open sign-up, board Links), as rules. Pure, and shared with the browser: no server import.
 *
 * The cookie is `<slug>.<when, in seconds>`, with a trailing `.new` until the browser has counted the visit. It names a link
 * and a time, nothing about the person. An account counts for the link only when it was made AFTER the link was opened, so
 * a member who opens one is never counted as its sign-up.
 */
export const SOURCE_COOKIE = "came_from";
export const SOURCE_DAYS = 30;
export const SLUG_MAX = 40;
export const NAME_MAX = 60;

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** The part of the link after `/from/`, as it is stored, or null when it is not one. Read whatever its case. */
export function parseSlug(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const slug = raw.trim().toLowerCase();
  return slug.length <= SLUG_MAX && SLUG.test(slug) ? slug : null;
}

/** What the ending's field keeps of what is typed: a space becomes a hyphen, and anything a link cannot hold is dropped. */
export function slugChars(raw: string): string {
  return raw.toLowerCase().replace(/[\s_]+/g, "-").replace(/[^a-z0-9-]/g, "").replace(/-{2,}/g, "-").replace(/^-/, "").slice(0, SLUG_MAX);
}

export function parseLinkName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const name = raw.trim().replace(/\s+/g, " ");
  return name.length > 0 && name.length <= NAME_MAX ? name : null;
}

export type SourceMark = { slug: string; at: Date; counted: boolean };

export function markValue({ slug, at, counted }: SourceMark): string {
  return `${slug}.${Math.floor(at.getTime() / 1000)}${counted ? "" : ".new"}`;
}

/** The cookie as read back, or null when it is not one this app wrote or its 30 days are over. */
export function parseMark(value: string | undefined, now: Date): SourceMark | null {
  const m = /^([a-z0-9-]+)\.(\d{9,11})(\.new)?$/.exec(value ?? "");
  const slug = m && parseSlug(m[1]);
  if (!m || !slug) return null;
  const at = new Date(Number(m[2]) * 1000);
  const age = now.getTime() - at.getTime();
  return age >= -60_000 && age <= SOURCE_DAYS * 86_400_000 ? { slug, at, counted: m[3] === undefined } : null;
}

/** Not `httpOnly`: the page looks for it, so a browser without one asks the server nothing. */
export function markOptions() {
  return { httpOnly: false, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge: SOURCE_DAYS * 86_400 };
}

/** What the page has to do about the cookie: count the visit (signed out, once), save it with the account (signed in), or nothing. */
export function markNeeds(cookies: string, signedIn: boolean): boolean {
  const value = new RegExp(`(?:^|;\\s*)${SOURCE_COOKIE}=([^;]*)`).exec(cookies)?.[1];
  return value !== undefined && (signedIn || value.endsWith(".new"));
}
