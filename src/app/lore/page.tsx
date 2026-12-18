import { headers } from "next/headers";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { LoreIndexView } from "../../components/lore/lore-index";
import { loreCopy } from "../../lib/copy/lore";
import { resolveFlags } from "../../lib/flags/snapshot";
import { loreEnabled } from "../../lib/lore/flag";
import { loadLoreIndex } from "../../lib/public/lore";
import { observeAnonymousHit } from "../../lib/rate/anon";

/**
 * `/lore`, every Card of the week so far (Lore handoff L1). Public and the same for every visitor, like the card page:
 * nothing here reads a session or a per-reader switch. `LORE_ENABLED` is plumbing, decided with no account: off, a 404,
 * never a sign-in redirect. Not cached: a piece is out from its Monday 8 AM Central, read against the request's clock.
 */
export async function generateMetadata(): Promise<Metadata> {
  if (!loreEnabled(await resolveFlags(null))) return {};
  return { title: loreCopy.indexTitle, description: loreCopy.indexLead, alternates: { canonical: "/lore" } };
}

export default async function LoreIndexRoute() {
  if (!loreEnabled(await resolveFlags(null))) notFound();
  const page = await loadLoreIndex(new Date());
  await observeAnonymousHit(await headers());
  return <LoreIndexView latest={page.latest} arcs={page.arcs} />;
}
