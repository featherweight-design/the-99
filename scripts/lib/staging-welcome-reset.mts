// The pure half of `scripts/staging-welcome-reset.ts`: the one input, checked, and the one database it may touch.
import { resolveTarget } from "./welcome-claims-backfill.mjs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The account's `social_profiles.public_id`, as the dispatch input gives it. Anything else refuses. */
export function parsePublicId(raw: string | undefined): { ok: true; id: string } | { ok: false; reason: string } {
  const id = (raw ?? "").trim();
  if (!UUID.test(id)) return { ok: false, reason: "WELCOME_RESET_PUBLIC_ID is not a public id (a uuid)" };
  return { ok: true, id: id.toLowerCase() };
}

/** Staging and nothing else, from the database's own `neon.branch_id`: production, local-dev and any other branch refuse. */
export function stagingOnly(branch: string | null): { ok: true } | { ok: false; reason: string } {
  const target = resolveTarget(branch, "staging");
  return target.ok ? { ok: true } : { ok: false, reason: target.reason };
}
