// What an ERROR event may carry to Sentry (spans: `span-scrub.ts`; logs: `log-scrub.ts`). Nothing about who the player is: no user,
// cookies, no headers, no request body (a webhook's body and signature included), no query string,
// no exception message beyond a handled error's own `site` tag (`isSiteTag`), a closed list of exact framework strings (`KEPT_EXCEPTION_MESSAGES`) and, for the rest, its skeleton
// in a closed vocabulary of error words (`message-skeleton.ts`). A client error's message is the original and can carry a card
// name, a deck name or a query (see `logBoundaryError`), so no word outside that vocabulary leaves. Pure: it imports only this folder's own pure modules (the route patterns and the span scrubber), so every runtime and the tests load it.
import type { Breadcrumb, ErrorEvent } from "@sentry/nextjs";
import { messageSkeleton } from "./message-skeleton";
import { routePattern } from "./route-pattern";
import { reduceUrls, scrubUrlish } from "./span-scrub";

const REDACTED = "[redacted]";

// An exception's message is kept WHOLE only when it is one of a CLOSED set of strings the app or its framework write whole,
// none of them built from player input, and then only on an EXACT match. Everything else, a message that merely starts like
// one (`unauthenticated: Sol Ring`) included, leaves as its skeleton (`message-skeleton.ts`: a closed vocabulary of error
// words, never a shape rule, since a client error's message can carry a card name, a deck name or a query), or `[redacted]`
// when not one word of it is kept.
//
// Clerk's `auth()` without the middleware: the message is a template whose only variable parts are the file reference and the
// "exists at" step (`app-router/server/auth.js`), so the exact texts for this app's Next 16 (`middleware or proxy`) are written
// out here, with and without `src/` and with no step, and `scrub.test.ts` fails if Clerk's source stops saying them.
const CLERK_FILE = "middleware or proxy";
const clerkNoMiddleware = (step: string | null) =>
  `Clerk: auth() was called but Clerk can't detect usage of clerkMiddleware(). Please ensure the following:\n- ${step === null ? "" : `${step}\n- `}clerkMiddleware() is used in your Next.js ${CLERK_FILE} file.\n- Your ${CLERK_FILE} matcher is configured to match this route or page.\n- If you are using the src directory, make sure the ${CLERK_FILE} file is inside of it.\n\nIf you've verified your configuration and are still seeing this error, there may be a runtime issue or a problem communicating with Clerk.\n\nFor more details, see https://clerk.com/err/auth-middleware\n`;
const clerkStep = (dir: string) => `Your ${CLERK_FILE} file exists at ./${dir}middleware.(ts|js) or proxy.(ts|js)`;

export const KEPT_EXCEPTION_MESSAGES: ReadonlySet<string> = new Set([
  "unauthenticated",
  "NEXT_NOT_FOUND",
  "NEXT_HTTP_ERROR_FALLBACK;404", // what `notFound()` throws since Next 15; `NEXT_NOT_FOUND` is the older spelling
  "NEXT_REDIRECT",
  clerkNoMiddleware(null),
  clerkNoMiddleware(clerkStep("")),
  clerkNoMiddleware(clerkStep("src/")),
]);

// React's production errors say the number, then a link, then (for some) the offending text as `?args[]=`. Only the number is kept.
const MINIFIED_REACT = /^Minified React error #(\d{1,4})\b/;

/**
 * What an exception's message becomes: itself when it is on the closed list, the bare React error number, else its skeleton
 * (`messageSkeleton`: only error words and error class names kept, a closed vocabulary rather than a shape rule), and
 * `[redacted]` when not one word of it is kept. Issues can then be told apart without a card or deck name leaving.
 */
export function scrubExceptionValue(value: string | undefined): string {
  if (typeof value !== "string") return REDACTED;
  if (KEPT_EXCEPTION_MESSAGES.has(value)) return value;
  const react = MINIFIED_REACT.exec(value);
  if (react) return `Minified React error #${react[1]}`;
  return messageSkeleton(value) ?? REDACTED;
}

// A friend link, a join link and a public deck link are capabilities: whoever holds the token can use it. They travel as
// a path segment, which a URL in a breadcrumb, a request or a transaction name would carry.
// The admin account page is addressed by a raw Clerk user id, the one route that is.
const TOKEN_PATHS: RegExp[] = [/(\/friend\/)[^/?#]+/g, /(\/join\/)[^/?#]+/g, /(\/d\/)[^/?#]+/g, /(\/admin\/accounts\/)[^/?#]+/g];

/** Any link token in a string replaced, everything else kept. Product analytics uses it too (`lib/analytics`). */
export function redactLinkTokens(value: string): string {
  return TOKEN_PATHS.reduce((acc, re) => acc.replace(re, `$1${REDACTED}`), value);
}

/** A URL or route name with the query and hash cut off and any link token replaced. */
export function scrubUrl(value: string): string {
  return redactLinkTokens(value.split(/[?#]/, 1)[0]);
}

/**
 * A field that IS a URL or path (`request.url`, the `url` tag, a navigation breadcrumb's `from` and `to`), reduced to its
 * route pattern by the span scrubber's default-deny rule (`scrubUrlish`): `/decks/<uuid>?q=x` leaves as `/decks/[id]`, a path
 * no route has as `/[unknown]`, and no query or raw dynamic segment ever leaves. Anything that is not a path or a URL is
 * `/[unknown]` too: this field never carries free text.
 */
export function scrubUrlField(value: unknown): string {
  if (typeof value !== "string") return "/[unknown]";
  if (value.startsWith("/")) return scrubUrlish(value);
  if (!/^https?:\/\//i.test(value)) return "/[unknown]";
  try {
    // The request's own host is kept whatever it is (a staging or preview host included): it names no reader.
    const url = new URL(value);
    return `${url.origin}${scrubUrlish(url.pathname)}`;
  } catch {
    return "/[unknown]";
  }
}

/** A frame's file: the app's own page (an inline script's document) reduced to its pattern. Any other file (a bundle, a server file, another host's script) is kept, since a source map and grouping need its name. */
function scrubFrameFile(value: string): string {
  let path = value;
  try {
    if (/^https?:\/\//i.test(value)) path = new URL(value).pathname;
  } catch {
    return scrubUrl(value);
  }
  return !path.startsWith("/_next/") && routePattern(path.split(/[?#]/, 1)[0]) !== "[unknown]" ? scrubUrlField(value) : scrubUrl(value);
}

/** Every string in a value (a context, a tag, a mechanism) that may hold a path or URL: every path in it reduced, any email or Clerk id replaced. */
function scrubTree(value: unknown): unknown {
  if (typeof value === "string") return reduceUrls(value);
  if (Array.isArray(value)) return value.map(scrubTree);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, scrubTree(v)]));
  return value;
}

// Navigation and clicks say how a reader got to the error. Console, fetch and XHR breadcrumbs carry
// the app's own log lines and request URLs, and nothing else is worth the risk.
const KEPT_BREADCRUMBS = new Set(["navigation", "ui.click"]);

export function scrubBreadcrumb(crumb: Breadcrumb): Breadcrumb | null {
  if (!crumb.category || !KEPT_BREADCRUMBS.has(crumb.category)) return null;
  const data: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(crumb.data ?? {})) {
    if (key === "from" || key === "to") data[key] = scrubUrlField(value);
  }
  // No `message`: a click's is the element's selector, which carries its `aria-label` and `title`, and those
  // hold a member's name, a pod's name or a deck's name.
  return { category: crumb.category, level: crumb.level, timestamp: crumb.timestamp, data };
}

// An inline script's frame names the DOCUMENT it ran in, query and link token included.
function scrubStacktrace<T extends { frames?: { filename?: string; abs_path?: string }[] }>(trace: T | undefined): T | undefined {
  if (!trace?.frames) return trace;
  const frames = trace.frames.map(({ vars: _vars, ...f }: { vars?: unknown; filename?: string; abs_path?: string }) => ({
    ...f, // local variables (`vars`) hold whatever the code held: never sent
    ...(f.filename && { filename: scrubFrameFile(f.filename) }),
    ...(f.abs_path && { abs_path: scrubFrameFile(f.abs_path) }),
  }));
  return { ...trace, frames };
}

/**
 * A handled error is sent with its fixed `site` tag as its message (`capture.ts`, `capture-client.ts`). That tag leaves on the event
 * anyway, so the message may too: without it a handled error is titled by its few error words, or `[redacted]`, and cannot be found by name.
 * Only an exact match, one word with no space or slash: a sentence, a name or a path is still scrubbed.
 */
const isSiteTag = (value: string | undefined, site: unknown): value is string =>
  typeof value === "string" && value === site && /^[A-Za-z0-9][\w.:-]{0,79}$/.test(value);

export function scrubEvent(event: ErrorEvent): ErrorEvent {
  const next: ErrorEvent = { ...event };
  delete next.user;
  delete next.extra;
  delete next.server_name;
  delete next.message;
  delete next.logentry;
  delete next.modules;
  delete (next as { culprit?: string }).culprit; // a path-and-function label Sentry derives; the stack and route tag say the same
  if (typeof next.transaction === "string") next.transaction = reduceUrls(next.transaction);
  if (next.request) {
    // Method and the path only: no data, cookies, headers, query string or env.
    next.request = { method: next.request.method, ...(next.request.url && { url: scrubUrlField(next.request.url) }) };
  }
  // Every context string (`onRequestError`'s `request_path` and `router_path`, a trace's data) goes through the same reducer.
  if (next.contexts) {
    // Rewritten: only the contexts that carry a request or a path. Device, os and runtime strings are not ours to rewrite, and none holds a locale or timezone (that is `culture`, dropped below).
    const contexts = { ...next.contexts };
    // The browser SDK's `culture` context (locale, calendar, and `timezone`, e.g. America/Denver) narrows a reader to a region.
    delete contexts.culture;
    for (const key of ["nextjs", "trace", "response"] as const) if (contexts[key]) contexts[key] = scrubTree(contexts[key]) as never;
    next.contexts = contexts;
  }
  if (next.tags) {
    // The browser SDK's `url` tag is the page's full address; any other tag that holds a path is reduced the same way.
    next.tags = Object.fromEntries(
      Object.entries(next.tags).map(([k, v]) => [k, k === "url" ? scrubUrlField(v) : scrubTree(v)]),
    ) as typeof next.tags;
  }
  if (next.exception?.values) {
    next.exception = {
      ...next.exception,
      values: next.exception.values.map((v) => ({
        ...v,
        value: isSiteTag(v.value, event.tags?.site) ? v.value : scrubExceptionValue(v.value),
        stacktrace: scrubStacktrace(v.stacktrace),
        ...(v.mechanism && { mechanism: scrubTree(v.mechanism) as typeof v.mechanism }),
      })),
    };
  }
  if (next.threads?.values) {
    next.threads = { ...next.threads, values: next.threads.values.map((t) => ({ ...t, stacktrace: scrubStacktrace(t.stacktrace) })) };
  }
  if (next.breadcrumbs) {
    next.breadcrumbs = next.breadcrumbs.map(scrubBreadcrumb).filter((c): c is Breadcrumb => c !== null);
  }
  return next;
}
