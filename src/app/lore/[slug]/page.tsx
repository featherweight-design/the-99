import { headers } from "next/headers";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";

import { LorePieceView } from "../../../components/lore/lore-piece";
import { LoreArtistCount, LoreOwned } from "../../../components/lore/lore-yours";
import { loreCopy } from "../../../lib/copy/lore";
import { resolveFlags } from "../../../lib/flags/snapshot";
import { loreEnabled } from "../../../lib/lore/flag";
import { HOME_PICTURE } from "../../../lib/og/link-preview";
import { loadLorePiece } from "../../../lib/public/lore";
import { observeAnonymousHit } from "../../../lib/rate/anon";

/**
 * One Card of the week piece (Lore handoff A1–A4). Public, the same for every visitor; signed out and signed in see the
 * same page; a signed-in reader's own lines (You own, cards by this artist) draw from an island in their browser. A draft, a piece before its Monday 8 AM Central, an
 * unknown address, and every address while `LORE_ENABLED` is off: a 404.
 */
type Params = { params: Promise<{ slug: string }> };

// One read per request for the metadata and the page. The clock is taken per call; both run in the same request.
const read = cache((slug: string) => loadLorePiece(slug, new Date()));

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const [{ slug }, env] = await Promise.all([params, resolveFlags(null)]);
  if (!loreEnabled(env)) return {};
  const piece = await read(slug);
  if (!piece) return {};
  const title = loreCopy.pageTitle(piece.title);
  const url = `/lore/${slug}`;
  const images = [piece.card?.art ? { url: piece.card.art } : HOME_PICTURE];
  return {
    title,
    description: piece.hook || undefined,
    alternates: { canonical: url },
    openGraph: { title, description: piece.hook || undefined, url, type: "article", images },
    twitter: { card: "summary_large_image", title, description: piece.hook || undefined, images },
  };
}

export default async function LorePieceRoute({ params }: Params) {
  const [{ slug }, env] = await Promise.all([params, resolveFlags(null)]);
  if (!loreEnabled(env)) notFound();
  const piece = await read(slug);
  if (!piece) notFound();
  await observeAnonymousHit(await headers());
  // The reader's own lines draw in their browser (an island): the page itself stays the same for every visitor.
  const printing = piece.card?.scryfallId;
  return (
    <LorePieceView
      piece={piece}
      owned={printing ? <LoreOwned printing={printing} /> : undefined}
      yours={printing ? <LoreArtistCount printing={printing} /> : undefined}
    />
  );
}
