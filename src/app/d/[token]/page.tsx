import { cache } from "react";
import { headers } from "next/headers";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PublicDeckPage } from "../../../components/public/deck-page";
import { publicDeckDescription } from "../../../components/public/deck-preview";
import { publicDeckCopy } from "../../../lib/copy/public-deck";
import { publicPagesCopy } from "../../../lib/copy/public-pages";
import { publicDeckPath } from "../../../lib/decks/public-link-token";
import { resolveFlags } from "../../../lib/flags/snapshot";
import { openOffer } from "../../../lib/sign-up/offer";
import { publicLandingEnabled, publicPagesEnabled } from "../../../lib/public/flag";
import { saveLandingLaunchEmailAction } from "../../landing-actions";
import { siteOrigin } from "../../../lib/public/site-origin";
import { observeAnonymousHit } from "../../../lib/rate/anon";
import { loadPublicDeck } from "../../../lib/social/public-deck";

/**
 * The public deck page (public deck link L6–L10): one deck, read-only, for anyone with its link, signed in or not. The
 * SAME page for every visitor; nothing here reads a session.
 *
 * - The grant is the token: `loadPublicDeck` (the one token-granted read, `src/lib/social/public-deck.ts`) answers null to
 *   a token no deck holds, a link its owner ended, or the owner's switch off, and every null is the same 404 (L5).
 * - Read live on every request, never stored (Hugh Q3, L5), once per request (`readPublicDeck`): a deselect ends the page
 *   on its next request.
 * - Never indexed (L9), and no referrer leaves the page, so the token is not handed to Scryfall's art host or a link.
 * - Card and commander links only while the public pages answer (`PUBLIC_PAGES_ENABLED`, app-wide).
 */
export const dynamic = "force-dynamic";

/** One read per request, shared by the tags and the page, so the two never disagree about a link ended between them. */
const readPublicDeck = cache(loadPublicDeck);

type Params = { params: Promise<{ token: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { token } = await params;
  const deck = await readPublicDeck(token);
  if (!deck) return { robots: { index: false, follow: false } };
  const title = publicDeckCopy.linkPreview.title(deck.name);
  const description = publicDeckDescription(deck);
  const url = publicDeckPath(token);
  return {
    metadataBase: siteOrigin(),
    title,
    description,
    robots: { index: false, follow: false },
    referrer: "no-referrer",
    openGraph: { title, description, url, type: "website", siteName: publicPagesCopy.shell.wordmarkPhone },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function PublicDeckRoute({ params }: Params) {
  const [{ token }, env] = await Promise.all([params, resolveFlags(null)]);
  const deck = await readPublicDeck(token);
  if (!deck) notFound();
  await observeAnonymousHit(await headers());
  return <PublicDeckPage deck={deck} links={publicPagesEnabled(env)} launchAction={publicLandingEnabled(env) ? saveLandingLaunchEmailAction : null} open={openOffer(env)} />;
}
