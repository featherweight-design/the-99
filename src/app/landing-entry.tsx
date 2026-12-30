import type { Metadata } from "next";
import { headers } from "next/headers";
import type { ComponentProps, ReactElement } from "react";
import { Landing } from "../components/landing/landing";
import { landingCopy } from "../lib/copy/landing";
import { resolveFlags } from "../lib/flags/snapshot";
import { landingClaims } from "../lib/landing/claims";
import { packPriceEnv, planPriceEnv } from "../lib/payments/stripe";
import { REWARD_WELCOME_UNITS, WELCOME_DAYS, WELCOME_UNITS } from "../lib/payments/welcome";
import { publicLandingEnabled } from "../lib/public/flag";
import { siteOrigin } from "../lib/public/site-origin";
import { readLandingCommanders } from "../lib/public/landing-commanders";
import { readLandingPrecon } from "../lib/public/landing-precon";
import { readLandingStats } from "../lib/public/landing-stats";
import { openSignUpEnabled } from "../lib/sign-up/flag";
import { newAccountOffer, openOffer } from "../lib/sign-up/offer";
import { joinPagePath } from "../components/public/links";
import { readFlyerJoin } from "../lib/flyer/join-read";
import { parseFlyerCode } from "../lib/flyer/rules";
import { reportSurvived } from "../lib/sentry/survived";
import { observeAnonymousHit } from "../lib/rate/anon";
import { saveLandingLaunchEmailAction } from "./landing-actions";

/**
 * The signed-out branch of `/` (public landing PR 4a): the landing when `PUBLIC_LANDING_ENABLED` is on, or null, which `page.tsx`
 * reads as "draw the short sign-in page". Reached only from the signed-out branch, so a signed-in reader's Home never runs it.
 *
 * - The switch is plumbing and decided with no account (`resolveFlags(null)`), so every visitor gets the same page.
 * - `observeAnonymousHit` counts the visitor's read after the response (observe only), as the public card and commander pages
 *   count theirs. It is called HERE and not in `page.tsx` because Home is a cached page (`check:list-cache`): this file is
 *   outside `src/lib`, which that guard follows, and holds the one request header the count needs.
 * - The data is the catalog's alone (`readLandingStats`, `readLandingCommanders`, `readLandingPrecon`), cached on the catalog generation.
 * - Every promise that rides a switch (welcome credits, payments, the 2-credit rule, Upgrade this precon, public pages) is decided here from the same
 *   `resolveFlags(null)` and handed down as `claims` (`lib/landing/claims.ts`); a switch that is off leaves its line out.
 * - The launch action is handed to the page as a prop: the public surface (`src/components/landing`) may not import an action.
 * - `invite` is the address's own `?invite=`, from "See how it works" on `/join/<CODE>`. While that code still takes people, every
 *   panel is the sign-up panel and its press leads back to the code's page, so the invitation is not lost by looking first.
 */
export async function SignedOutLanding(invite?: string | string[]): Promise<ReactElement | null> {
  const flags = await resolveFlags(null);
  if (!publicLandingEnabled(flags)) return null;
  await observeAnonymousHit(await headers());
  const code = await openInviteCode(invite);
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: siteJsonLd() }} />
      {await landingTree(flags, saveLandingLaunchEmailAction, code ? { signUpAt: joinPagePath(code), invited: true } : {})}
    </>
  );
}

/**
 * The code in `?invite=` while its page would still take an email, or null: a code that is mistyped, full, ended or retired draws the
 * ordinary landing. A failed read does too, since the page is worth more than its panel.
 */
async function openInviteCode(raw: string | string[] | undefined): Promise<string | null> {
  const code = typeof raw === "string" ? parseFlyerCode(raw) : null;
  if (code === null) return null;
  try {
    return (await readFlyerJoin(code, null)).kind === "email" ? code : null;
  } catch (error) {
    reportSurvived("landing.invite", error);
    return null;
  }
}

/**
 * The landing tree itself, built once for every caller: `/` (above, with the real launch action) and the admin-only
 * `/preview/landing` (with its own no-op action, no flag gate, no hit count). The tree reads only the catalog and `flags`.
 */
export async function landingTree(
  flags: Awaited<ReturnType<typeof resolveFlags>>,
  launchAction: ComponentProps<typeof Landing>["launchAction"],
  /** `signUpAt`: where the open panels' press leads. `invited`: this visitor holds a working code, so the panels are open whatever the sign-up switch says. */
  { signUpAt, invited = false }: { signUpAt?: string; invited?: boolean } = {},
): Promise<ReactElement> {
  const offer = invited ? newAccountOffer(flags) : openOffer(flags);
  const [stats, commanders, precon] = await Promise.all([readLandingStats(), readLandingCommanders(), readLandingPrecon()]);
  const claims = landingClaims(flags, { units: WELCOME_UNITS, rewardUnits: REWARD_WELCOME_UNITS, days: WELCOME_DAYS }, { ...packPriceEnv(), ...planPriceEnv() });
  return <Landing stats={stats} commanders={commanders} launchAction={launchAction} precon={precon} claims={claims} open={offer && signUpAt ? { ...offer, to: signUpAt } : offer} />;
}

/** Whether anyone can make an account, for the short sign-in page's line when the landing is off. */
export async function signUpIsOpen(): Promise<boolean> {
  return openSignUpEnabled(await resolveFlags(null));
}

/**
 * The site's name and address for search engines (schema.org `WebSite`, which Google reads for the name it prints over a
 * result). Drawn on `/` alone, never on the admin preview; nothing on the page changes. The words are the copy module's own,
 * so nothing here needs escaping beyond `<`.
 */
function siteJsonLd(): string {
  const { title, description } = landingCopy.meta;
  const data = { "@context": "https://schema.org", "@type": "WebSite", name: landingCopy.topBar.wordmarkPhone, alternateName: [landingCopy.topBar.wordmark, title], url: siteOrigin()?.href, description };
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

/**
 * The landing's page metadata, or null while its switch is off (the caller keeps `/`'s own). Decided from `resolveFlags(null)`
 * like the page, so it adds no auth or cookie read; `page.tsx` calls it only for a signed-out reader. Indexable since 2026-12-22 (Hugh), invite-only or not: the page says which, and takes an email or leads to sign-up. No image: no shipped asset is OG-shaped.
 */
export async function landingMetadata(): Promise<Metadata | null> {
  if (!publicLandingEnabled(await resolveFlags(null))) return null;
  const { title, description } = landingCopy.meta;
  return {
    metadataBase: siteOrigin(),
    title,
    description,
    alternates: { canonical: "/" },
    openGraph: { title, description, url: "/", type: "website", siteName: landingCopy.topBar.wordmarkPhone },
    twitter: { card: "summary", title, description },
  };
}
