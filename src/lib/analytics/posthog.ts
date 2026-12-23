/**
 * Product analytics: usage basics in PostHog. Pageviews (client-side navigations included), pageleaves and clicks
 * (autocapture), keyed to the Clerk user once signed in. Another reader's name is a `ThirdPartyName`, drawn on an
 * element marked `ph-no-capture` (src/lib/person-name/), which drops the click. No session replay, and never what a reader types: posthog-js does not record input values.
 *
 * DORMANT unless BOTH gates pass: `NEXT_PUBLIC_POSTHOG_KEY` is set, and the page is served from the production
 * hostname. Local, preview and staging builds have no key; the hostname gate is the second line, because staging
 * is its own Vercel project and could be handed the production key by mistake. posthog-js is loaded with a
 * dynamic `import()`, so a dormant build never downloads it, and nothing here throws into the UI.
 *
 * Client-only, and nothing here may reach a model prompt (the Clerk id never does; see `prompt-identity`).
 */
import type { CaptureResult, PostHog, PostHogConfig, Properties } from "posthog-js";

import { redactLinkTokens, scrubUrl } from "../sentry/scrub";
import type { Evidence } from "./sign-out-evidence";
import { ENGAGEMENT_SEND_CEILING, engagementCeilingKey, type EngagementEvents } from "./engagement-events";
import type { ToolEvents } from "./tool-events";

import { isProductionHostname, posthogApiHost } from "./hosts";

export { DEFAULT_POSTHOG_HOST, PRODUCTION_HOSTNAMES, isProductionHostname, posthogApiHost } from "./hosts";

/**
 * The origins the browser reaches PostHog on, for the CSP's `script-src` and `connect-src`: the ingest host,
 * plus its `-assets` twin on PostHog's cloud, where the SDK loads its remote config. Empty when there is no key,
 * so a dormant build's policy names nothing; https only.
 */
export function posthogCspHosts(key: string | undefined, host: string | undefined): string[] {
  if (!key?.trim()) return [];
  let url: URL;
  try {
    url = new URL(posthogApiHost(host));
  } catch {
    return [];
  }
  if (url.protocol !== "https:" || !/^[a-z0-9.-]+$/i.test(url.hostname)) return [];
  const region = /^(us|eu)\.i\.posthog\.com$/i.exec(url.hostname)?.[1];
  return region ? [url.origin, `https://${region.toLowerCase()}-assets.i.posthog.com`] : [url.origin];
}

/**
 * One string of an outgoing event. A friend, join or public deck link token is a capability, and the URL properties (current,
 * initial, referrer) and an autocaptured link's href all carry the path it travels in, so every string loses it,
 * as Sentry's do (`lib/sentry/scrub.ts`). A string that IS a URL (absolute, or a path starting with `/`) is also
 * cut at its first `?` or `#`: the query and hash carry what a reader typed into a search and one-time auth
 * parameters, neither of which usage analytics needs.
 */
export function redactAnalyticsString(value: string): string {
  return /^(?:https?:\/\/|\/)/i.test(value) ? scrubUrl(value) : redactLinkTokens(value);
}

/**
 * `$elements_chain` is one serialized string, `tag:key="value"key="value";...`, in which posthog-js escapes a `"`
 * inside a value as `\"`. Each quoted value is redacted on its own, so a value never runs into the next attribute.
 */
export function redactElementsChain(chain: string): string {
  return chain.replace(/"((?:\\"|[^"])*)"/g, (_match, inner: string) => `"${redactAnalyticsString(inner)}"`);
}

function redactValue(value: unknown): unknown {
  if (typeof value === "string") return redactAnalyticsString(value);
  if (Array.isArray(value)) return value.map(redactValue);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, redactValue(v)]));
  }
  return value;
}

function redactProperties(properties: Properties): Properties {
  return Object.fromEntries(
    Object.entries(properties).map(([k, v]) => [k, k === "$elements_chain" && typeof v === "string" ? redactElementsChain(v) : redactValue(v)]),
  );
}

// A public deck page's tab title is the deck's own name, which the owner never chose to give analytics, and a pageview
// carries `document.title` as `title`. Read before redaction, while the path still says where the event was.
const PUBLIC_DECK_PATH = /^(?:https?:\/\/[^/]+)?\/d\/[^/?#]+/i;

function onPublicDeckPage(properties: Properties): boolean {
  return [properties.$pathname, properties.$current_url].some((v) => typeof v === "string" && PUBLIC_DECK_PATH.test(v));
}

function withoutPageTitle(properties: Properties): Properties {
  if (!onPublicDeckPage(properties)) return properties;
  return Object.fromEntries(Object.entries(properties).filter(([k]) => k !== "title" && k !== "$title"));
}

/** posthog-js `before_send`: every event's properties and person properties, redacted. */
export function redactCapture(event: CaptureResult | null): CaptureResult | null {
  if (event === null) return null;
  return {
    ...event,
    properties: redactProperties(withoutPageTitle(event.properties)),
    ...(event.$set ? { $set: redactProperties(event.$set) } : {}),
    ...(event.$set_once ? { $set_once: redactProperties(event.$set_once) } : {}),
  };
}

/** The init options. */
export function posthogOptions(apiHost: string): Partial<PostHogConfig> {
  return {
    api_host: apiHost,
    // Clicks and the elements clicked. A click event carries the element's text and attributes, so another reader's
    // name is drawn only by PersonName, PersonText and personAttrs, which mark it `ph-no-capture`; `check:third-party-names`
    // holds that (docs/agents/social.md).
    autocapture: true,
    mask_all_text: false,
    mask_all_element_attributes: false,
    // A pageview on load and on every App Router navigation, which moves the URL through the History API.
    capture_pageview: "history_change",
    // Pageleave stays on (explicit, not left to the SDK default).
    capture_pageleave: true,
    disable_session_recording: true,
    respect_dnt: true,
    // A person profile only for a signed-in reader.
    person_profiles: "identified_only",
    // Link tokens and URL queries never leave the browser.
    before_send: redactCapture,
    // No /flags request: the app uses no PostHog flags, surveys or remote config, and that request carries the
    // landing URL (a link token included) as person properties, outside `before_send`.
    advanced_disable_flags: true,
  };
}

/** The build's short commit SHA as the `release` super-property. Left off when there is none. (`standalone` joins it in `startAnalytics`.) */
export function releaseProperties(commitSha: string | undefined): Record<string, string> {
  const sha = commitSha?.trim();
  return sha ? { release: sha.slice(0, 7) } : {};
}

export type AnalyticsConfig = {
  key: string | undefined;
  host: string | undefined;
  commitSha: string | undefined;
  /** The page's hostname, `window.location.hostname`. */
  hostname: string;
  /** Whether the app runs installed (`display-mode: standalone`): a super-property, so every event says which it came from. */
  standalone?: boolean;
};

let client: Promise<PostHog | null> | null = null;
/** Registered at init and again after every reset, which clears super-properties along with the identity. */
let release: Record<string, string | boolean> = {};

/** Starts PostHog once, when both gates pass. Resolves to null when dormant or when anything fails. */
export function startAnalytics(config: AnalyticsConfig): Promise<PostHog | null> {
  if (client) return client;
  const key = config.key?.trim();
  if (!key || !isProductionHostname(config.hostname)) return Promise.resolve(null);
  client = import("posthog-js")
    .then(({ default: posthog }) => {
      posthog.init(key, posthogOptions(posthogApiHost(config.host)));
      release = { ...releaseProperties(config.commitSha), ...(config.standalone === undefined ? {} : { standalone: config.standalone }) };
      posthog.register(release);
      return posthog;
    })
    .catch(() => null);
  return client;
}

/**
 * The admin's preview pages (`/preview/…`) draw the app's own components from sample data, and some report on mount (a purchase
 * landed, a shopping list opened). Nothing a player did, so no product event leaves from there.
 */
function onPreview(): boolean {
  return typeof window !== "undefined" && (window.location?.pathname ?? "").startsWith("/preview/");
}

function withClient(run: (posthog: PostHog) => void): void {
  void client?.then((posthog) => {
    if (!posthog) return;
    try {
      run(posthog);
    } catch {
      // An analytics call never reaches the reader.
    }
  });
}

/** Ties later events to the Clerk user by account id alone. No name, no email: the id is all PostHog gets. */
export function identifyReader(userId: string): void {
  withClient((posthog) => posthog.identify(userId));
}

/**
 * Drops the identity on sign-out, so a shared device does not hand the next reader's events to the last one.
 * Only an identified browser is reset: resetting an anonymous one would mint a new id on every signed-out load
 * and count each load as a new visitor.
 */
export function resetReader(): void {
  engagementSent.clear(); // the ceiling is per reader: the next one signing in without a reload starts fresh
  withClient((posthog) => {
    if (posthog.get_property("$user_state") !== "identified") return;
    posthog.reset();
    posthog.register(release);
  });
}

/**
 * The check-in opened on Home (flyer trial PR 6). One event, no properties of its own: no answers, no name, no email.
 * Like every capture it carries the Clerk id `identifyReader` already gave PostHog and PostHog's page defaults.
 */
export function captureSurveyShown(): void {
  if (onPreview()) return;
  withClient((posthog) => posthog.capture("check_in_shown"));
}

/**
 * The card scanner fell back (`scan/fallback-events.ts`): `from` and `to` name the two paths, `reason` is one of a
 * closed set of classes. No card, no image, no free text; the identity is what `identifyReader` already set.
 */
export function captureScanFallback(e: { kind: string; from: string; to: string; reason: string }): void {
  if (onPreview()) return;
  withClient((posthog) => posthog.capture("scan_fallback", { kind: e.kind, from: e.from, to: e.to, reason: e.reason }));
}

/**
 * A tool discovery event (plan §6): the name and its props are `ToolEvents`' closed sets, so nothing typed by a
 * reader can be sent. The identity is what `identifyReader` already set.
 */
export function captureToolEvent<E extends keyof ToolEvents>(name: E, props: ToolEvents[E]): void {
  if (onPreview()) return;
  withClient((posthog) => posthog.capture(name, { ...props }));
}

const engagementSent = new Map<string, number>();

/**
 * A core action event (`engagement-events.ts`): closed-set props only, and at most `ENGAGEMENT_SEND_CEILING` sends per
 * event name (per feature for `feature_used`, per theme for `theme_picked`) per reader session, so volume is bounded whatever the traffic. Call it after the action answered ok.
 */
export function captureEngagement<E extends keyof EngagementEvents>(name: E, props: EngagementEvents[E]): void {
  if (onPreview()) return;
  const key = engagementCeilingKey(name, props);
  // A probe's seam (`scripts/probe-analytics-events.mjs`): PostHog is dormant off the production hostname, so a probe sets
  // `window.__engagementProbe = []` before the page loads and reads the sends here, under the same ceiling. Never set in the app.
  // Refused on the production hostnames, so a stray script there can never swallow the real sends.
  const probe = typeof window === "undefined" || isProductionHostname(window.location?.hostname ?? "")
    ? undefined
    : (window as { __engagementProbe?: { name: string; props: object }[] }).__engagementProbe;
  if (probe) {
    const done = engagementSent.get(key) ?? 0;
    if (done >= ENGAGEMENT_SEND_CEILING[name]) return;
    engagementSent.set(key, done + 1);
    probe.push({ name, props });
    return;
  }
  withClient((posthog) => {
    const sent = engagementSent.get(key) ?? 0;
    if (sent >= ENGAGEMENT_SEND_CEILING[name]) return;
    engagementSent.set(key, sent + 1);
    posthog.capture(name, { ...props });
  });
}

/**
 * A reader this browser had seen signed in, now signed out (`sign-out-evidence.ts`). Called BEFORE `resetReader`, so
 * it lands on the same person as the session it lost. Every property is a fact about the browser, never about who.
 */
export function captureSignOutEvidence(e: Evidence): void {
  withClient((posthog) => posthog.capture(`auth_${e.kind}`, {
    standalone: e.standalone,
    platform: e.platform,
    hours_since_seen: e.hoursSinceSeen,
    client_uat_cookie: e.clientUat,
    session_cookie: e.sessionCookie,
    visibility: e.visibility,
    online: e.online,
    pressed_sign_out: e.pressedSignOut,
    client_sessions: e.clientSessions,
    client_changed: e.clientChanged,
  }));
}
