import type { Breadcrumb, ErrorEvent } from "@sentry/nextjs";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { sentryIngestHost, sentryOptions } from "./options";
import { KEPT_EXCEPTION_MESSAGES, scrubBreadcrumb, scrubEvent, scrubExceptionValue, scrubUrl } from "./scrub";

const EMAIL = "player@example.com";
const CLERK_ID = "user_2abcDEFghiJKL";

describe("scrubUrl", () => {
  it("cuts the query and hash and replaces a friend, join or public deck token", () => {
    expect(scrubUrl("https://x.dev/friend/tok_SECRET?next=/decks#a")).toBe("https://x.dev/friend/[redacted]");
    expect(scrubUrl("/join/QR-123")).toBe("/join/[redacted]");
    expect(scrubUrl("https://x.dev/d/Ab3_-Zz09xYq?utm=x")).toBe("https://x.dev/d/[redacted]");
    expect(scrubUrl("/d/Ab3_-Zz09xYq/opengraph-image")).toBe("/d/[redacted]/opengraph-image");
    expect(scrubUrl("/decks/abc")).toBe("/decks/abc");
  });
});

describe("scrubEvent on a handled error", () => {
  const sent = (value: string, site?: string) =>
    scrubEvent({ tags: { ...(site && { site }) }, exception: { values: [{ type: "Error", value }] } } as unknown as ErrorEvent).exception?.values?.[0].value;

  it("keeps the site tag as the title, so the issue can be found by name", () => {
    expect(sent("deck.archidekt-refused", "deck.archidekt-refused")).toBe("deck.archidekt-refused");
    expect(sent("clerk-webhook:welcome-alias", "clerk-webhook:welcome-alias")).toBe("clerk-webhook:welcome-alias");
  });

  it("scrubs any other message, and a site that is not one plain word", () => {
    expect(sent("deck.archidekt-refused")).toBe("[redacted]");
    expect(sent("Thranduil", "deck.archidekt-refused")).toBe("[redacted]");
    expect(sent("Sol Ring", "Sol Ring")).toBe("[redacted]");
    expect(sent(EMAIL, EMAIL)).not.toContain("player");
  });
});

describe("scrubEvent", () => {
  const event = {
    type: undefined,
    message: `failed for ${EMAIL}`,
    user: { id: CLERK_ID, email: EMAIL, ip_address: "1.2.3.4" },
    server_name: "host-1",
    extra: { body: "{}" },
    transaction: "GET /friend/tok_SECRET",
    contexts: { nextjs: { request_path: "/friend/tok_SECRET?q=private", router_kind: "App Router", route_type: "render" } },
    request: {
      method: "POST",
      url: "https://the-99.dev/api/stripe-webhook?sig=1",
      data: '{"customer_email":"player@example.com"}',
      cookies: { __session: "jwt" },
      headers: { "stripe-signature": "t=1,v1=abc", cookie: "__session=jwt" },
      query_string: "sig=1",
    },
    exception: {
      values: [
        {
          type: "Error",
          value: `no deck called Sol Ring for ${EMAIL}`,
          stacktrace: { frames: [{ filename: "https://the-99.dev/friend/tok_SECRET?q=private", abs_path: "https://the-99.dev/join/QRTOKEN?a=1", function: "onClick", lineno: 7, colno: 3 }] },
        },
      ],
    },
    threads: { values: [{ id: 1, stacktrace: { frames: [{ filename: "https://the-99.dev/friend/tok_SECRET#h" }] } }] },
    breadcrumbs: [
      { category: "console", message: `log ${EMAIL}` },
      { category: "fetch", data: { url: "/api/x?q=secret" } },
      { category: "navigation", data: { from: "/friend/tok_SECRET?a=1", to: "/decks" } },
      { category: "navigation", data: { from: "/admin/accounts/user_2abcDEFghiJKL", to: "/decks" } },
      { category: "ui.click", message: 'button[aria-label="Remove Hugh from Friday Night Pod"]' },
    ],
  } as unknown as ErrorEvent;

  const out = JSON.stringify(scrubEvent(event));

  it("carries no identity, body, header, cookie, query or message", () => {
    for (const leak of [EMAIL, CLERK_ID, "1.2.3.4", "host-1", "customer_email", "stripe-signature", "v1=abc", "__session", "sig=1", "tok_SECRET", CLERK_ID.slice(0, 10), "Sol Ring", "q=secret", "a=1", "q=private", "QRTOKEN", "Friday Night Pod", "Hugh"]) {
      expect(out, leak).not.toContain(leak);
    }
  });
  it("keeps the method, the path and the exception type", () => {
    const e = scrubEvent(event);
    expect(e.request).toEqual({ method: "POST", url: "https://the-99.dev/api/stripe-webhook" });
    expect(e.exception?.values?.[0].type).toBe("Error");
    expect(e.exception?.values?.[0].stacktrace?.frames?.[0]).toEqual({ filename: "https://the-99.dev/friend/[token]", abs_path: "https://the-99.dev/join/[token]", function: "onClick", lineno: 7, colno: 3 });
    expect(e.transaction).toBe("GET /friend/[token]");
  });
  it("keeps only navigation and click breadcrumbs, scrubbed, with no click text", () => {
    expect(scrubEvent(event).breadcrumbs).toEqual([
      { category: "navigation", data: { from: "/friend/[token]", to: "/decks" } },
      { category: "navigation", data: { from: "/admin/accounts/[clerkId]", to: "/decks" } },
      { category: "ui.click", data: {} },
    ]);
    expect(scrubEvent(event).contexts?.nextjs).toMatchObject({ request_path: "/friend/[token]", router_kind: "App Router" });
  });
});

describe("scrubEvent: every path or URL leaves as its route pattern", () => {
  const FRIEND = "3f2a9c1e-7b4d-4e8a-9c55-0d1e2f3a4b5c";
  const DECK = "9b1d7e42-5a60-4c3f-8e21-7a6b5c4d3e2f";
  const full = {
    transaction: `GET /decks/${DECK}`,
    tags: { url: `https://the-99.dev/friends/${FRIEND}/spares?tab=1`, route: "x", note: `/decks/${DECK}` },
    request: { method: "GET", url: `https://the-99.dev/decks/${DECK}?from=${FRIEND}` },
    contexts: { nextjs: { request_path: `/friends/${FRIEND}/spares?x=1`, router_path: "/friends/[publicId]/spares/page", router_kind: "App Router" } },
    breadcrumbs: [
      { category: "navigation", data: { from: `/friends/${FRIEND}/spares`, to: `/decks/${DECK}?q=secret` } },
      { category: "navigation", data: { from: `https://the-99.dev/decks/${DECK}`, to: `/nothing/${DECK}/here` } },
    ],
  } as unknown as ErrorEvent;
  const out = scrubEvent(full);

  it("reduces request.url, tags.url, request_path, the transaction and every breadcrumb url", () => {
    expect(out.request?.url).toBe("https://the-99.dev/decks/[id]");
    expect(out.tags?.url).toBe("https://the-99.dev/friends/[publicId]/spares");
    expect(out.tags?.note).toBe("/decks/[id]");
    expect(out.contexts?.nextjs).toMatchObject({ request_path: "/friends/[publicId]/spares" });
    expect(out.transaction).toBe("GET /decks/[id]");
    expect(out.breadcrumbs).toEqual([
      { category: "navigation", data: { from: "/friends/[publicId]/spares", to: "/decks/[id]" } },
      { category: "navigation", data: { from: "https://the-99.dev/decks/[id]", to: "/[unknown]" } },
    ]);
  });
  it("leaves no uuid, no query and no raw segment anywhere in the event", () => {
    const json = JSON.stringify(out);
    for (const leak of [FRIEND, DECK, "tab=1", "q=secret", "from=", "x=1", "/nothing/"]) expect(json, leak).not.toContain(leak);
  });
  it("makes a path no route has, and a field that is not a path, /[unknown]", () => {
    const e = scrubEvent({ request: { method: "GET", url: `/not-a-route/${DECK}` }, tags: { url: "plain words" } } as unknown as ErrorEvent);
    expect(e.request?.url).toBe("/[unknown]");
    expect(e.tags?.url).toBe("/[unknown]");
  });
  it("reduces an inline script's frame document but keeps a /_next/ bundle's name for source maps", () => {
    const e = scrubEvent({
      exception: { values: [{ type: "Error", stacktrace: { frames: [
        { filename: `https://the-99.dev/decks/${DECK}?a=1`, abs_path: `https://the-99.dev/_next/static/chunks/app.js` },
      ] } }] },
    } as unknown as ErrorEvent);
    expect(e.exception?.values?.[0].stacktrace?.frames?.[0]).toEqual({ filename: "https://the-99.dev/decks/[id]", abs_path: "https://the-99.dev/_next/static/chunks/app.js" });
  });
});

describe("scrubEvent: what the reducer must leave alone", () => {
  const DECK = "9b1d7e42-5a60-4c3f-8e21-7a6b5c4d3e2f";
  it("keeps the request's own host, a staging host included, with the path reduced", () => {
    const e = scrubEvent({ request: { method: "GET", url: `https://staging.the-99.dev/decks/${DECK}` } } as unknown as ErrorEvent);
    expect(e.request?.url).toBe(`https://staging.the-99.dev/decks/[id]`);
  });
  it("keeps a server file's or another host's script's frame name, and drops frame vars, culprit and a mechanism's path", () => {
    const e = scrubEvent({
      culprit: `/decks/${DECK}`,
      exception: { values: [{ type: "Error", mechanism: { type: "x", data: { path: `/decks/${DECK}?a=1` } }, stacktrace: { frames: [
        { filename: "/var/task/.next/server/chunks/123.js", vars: { deck: DECK } },
        { filename: "https://cdn.example.com/lib.js" },
      ] } }] },
      threads: { values: [{ id: 1, stacktrace: { frames: [{ filename: `https://the-99.dev/decks/${DECK}` }] } }] },
    } as unknown as ErrorEvent);
    const frames = e.exception?.values?.[0].stacktrace?.frames;
    expect(frames?.[0]).toEqual({ filename: "/var/task/.next/server/chunks/123.js" });
    expect(frames?.[0]).not.toHaveProperty("vars");
    expect(frames?.[1]).toEqual({ filename: "https://cdn.example.com/lib.js" });
    expect(e.threads?.values?.[0].stacktrace?.frames?.[0].filename).toBe("https://the-99.dev/decks/[id]");
    expect(JSON.stringify(e)).not.toContain(DECK);
    expect(e).not.toHaveProperty("culprit");
  });
  it("reduces a path held in a non-string tag value and leaves device, os and runtime contexts alone", () => {
    const e = scrubEvent({ tags: { seen: [`/decks/${DECK}`] }, contexts: { runtime: { name: "node", path: "/usr/bin/node" } } } as unknown as ErrorEvent);
    expect(e.tags?.seen).toEqual(["/decks/[id]"]);
    expect(e.contexts?.runtime).toEqual({ name: "node", path: "/usr/bin/node" });
  });
  it("drops the culture context, so no timezone or locale narrows a reader to a region", () => {
    const e = scrubEvent({
      contexts: { culture: { timezone: "America/Denver", locale: "en-US", calendar: "gregory" }, runtime: { name: "node" } },
    } as unknown as ErrorEvent);
    expect(e.contexts).not.toHaveProperty("culture");
    expect(e.contexts?.runtime).toEqual({ name: "node" });
    expect(JSON.stringify(e)).not.toContain("America/Denver");
  });
});

describe("scrubBreadcrumb", () => {
  it("drops console, fetch and xhr", () => {
    for (const category of ["console", "fetch", "xhr", "ui.input", undefined]) {
      expect(scrubBreadcrumb({ category } as Breadcrumb)).toBeNull();
    }
  });
});

describe("sentryOptions", () => {
  it("is dormant without a DSN, and without a named environment", () => {
    expect(sentryOptions(undefined, "production").enabled).toBe(false);
    expect(sentryOptions("https://k@o1.ingest.sentry.io/1", undefined).enabled).toBe(false);
    expect(sentryOptions("https://k@o1.ingest.sentry.io/1", "  ").enabled).toBe(false);
    expect(sentryOptions("https://k@o1.ingest.sentry.io/1", "local").enabled).toBe(false);
    expect(sentryOptions("", "production").enabled).toBe(false);
  });
  it("sends for a DSN and a named environment, errors only", () => {
    const o = sentryOptions("https://k@o1.ingest.sentry.io/1", "staging");
    expect(o.enabled).toBe(true);
    expect(o.dataCollection).toMatchObject({ userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false });
    expect(o).not.toHaveProperty("tracesSampleRate");
    expect(o).not.toHaveProperty("integrations");
    expect(o).not.toHaveProperty("replaysSessionSampleRate");
  });
});

const withValue = (value: string | undefined) =>
  scrubEvent({ type: undefined, exception: { values: [{ type: "Error", value }] } }).exception?.values?.[0].value;

describe("an exception's message", () => {
  const CLERK = [...KEPT_EXCEPTION_MESSAGES].filter((m) => m.startsWith("Clerk: auth()"));

  it("is kept for each string on the closed list, whole", () => {
    expect(KEPT_EXCEPTION_MESSAGES.size).toBe(7);
    for (const m of KEPT_EXCEPTION_MESSAGES) expect(withValue(m), m.slice(0, 40)).toBe(m);
    for (const m of ["unauthenticated", "NEXT_NOT_FOUND", "NEXT_HTTP_ERROR_FALLBACK;404", "NEXT_REDIRECT"]) expect(withValue(m)).toBe(m);
    expect(CLERK).toHaveLength(3);
  });

  it("is never kept whole when it is not exactly on the list: what leaves is its skeleton, with no card or deck name", () => {
    for (const m of [
      "no deck called Sol Ring",
      "unauthenticated: Sol Ring",
      "NEXT_REDIRECT;replace;/decks/Sol Ring;307;",
      "NEXT_HTTP_ERROR_FALLBACK;404;Sol Ring",
      `${CLERK[0]} Sol Ring`,
    ]) {
      const out = withValue(m);
      expect(out, m).not.toBe(m);
      expect(out, m).not.toMatch(/Sol|Ring/);
    }
    // Near-misses of the exact list: their skeleton, never the string whole.
    expect(withValue("unauthenticated ")).toBe("unauthenticated");
    expect(withValue("Unauthenticated")).toBe("Unauthenticated");
    const nearClerk = withValue(CLERK[0].replace("auth()", "currentUser()"));
    expect(nearClerk).not.toBe(CLERK[0].replace("auth()", "currentUser()"));
    expect(nearClerk).not.toMatch(/https?:|currentUser/);
    expect(withValue("")).toBe("[redacted]");
    expect(withValue(undefined)).toBe("[redacted]");
    // Nothing in it is an error word: no skeleton, the old answer.
    expect(withValue("Atraxa, Praetors' Voice")).toBe("[redacted]");
  });

  it("keeps only the number of a minified React error, never its link or its arguments", () => {
    expect(scrubExceptionValue("Minified React error #419; visit https://react.dev/errors/419 for the full message or use the non-minified dev environment for full errors and additional helpful warnings.")).toBe("Minified React error #419");
    expect(scrubExceptionValue("Minified React error #418; visit https://react.dev/errors/418?args[]=Sol%20Ring&args[]=div for the full message")).toBe("Minified React error #418");
    // Not React's own form: read as any other message, by its skeleton (a long number goes).
    expect(scrubExceptionValue("Minified React error #12345")).toBe("Minified React error #·");
    expect(scrubExceptionValue("Error: Minified React error #419")).toBe("Error: Minified React error #419");
    expect(scrubExceptionValue("Minified React error #")).toBe("Minified React error #");
  });

  it("still drops the event's own message and logentry, on every runtime that shares these options", () => {
    const out = scrubEvent({ type: undefined, message: "Sol Ring", logentry: { message: "Sol Ring" }, exception: { values: [{ type: "Error", value: "unauthenticated" }] } });
    expect(out.message).toBeUndefined();
    expect(out.logentry).toBeUndefined();
  });

  it("lists Clerk's message as Clerk's own source still writes it", () => {
    // The three texts are written out in scrub.ts; if a Clerk upgrade rewords the template this fails and they are re-derived.
    const source = readFileSync(join(process.cwd(), "node_modules/@clerk/nextjs/dist/esm/server/errors.js"), "utf8");
    for (const line of [
      "Clerk: ${helperName}() was called but Clerk can't detect usage of clerkMiddleware(). Please ensure the following:",
      "- ${prefixSteps ? [...prefixSteps, \"\"].join(\"\\n- \") : \"\"}clerkMiddleware() is used in your Next.js ${fileReference} file.",
      "- Your ${fileReference} matcher is configured to match this route or page.",
      "- If you are using the src directory, make sure the ${fileReference} file is inside of it.",
      "If you've verified your configuration and are still seeing this error, there may be a runtime issue or a problem communicating with Clerk.",
      "For more details, see https://clerk.com/err/auth-middleware",
    ]) expect(source).toContain(line);
    // The step line and the file reference come from two other files of the package.
    const auth = readFileSync(join(process.cwd(), "node_modules/@clerk/nextjs/dist/esm/app-router/server/auth.js"), "utf8");
    for (const line of [
      '"middleware.(ts|js) or proxy.(ts|js)"',
      "`Your ${middlewareFileReference} file exists at ./${isSrcAppDir ? \"src/\" : \"\"}${fileName}`",
    ]) expect(auth).toContain(line);
    const versions = readFileSync(join(process.cwd(), "node_modules/@clerk/nextjs/dist/esm/utils/sdk-versions.js"), "utf8");
    expect(versions).toContain('isNext16OrHigher ? "middleware or proxy" : "middleware"');
  });
});

describe("sentryOptions: errors to ignore", () => {
  it("ignores React error #419 and no other number", () => {
    const [re] = sentryOptions("https://k@o1.ingest.sentry.io/1", "staging").ignoreErrors as RegExp[];
    expect(re.test("Minified React error #419; visit https://react.dev/errors/419 for the full message")).toBe(true);
    expect(re.test("Minified React error #4190")).toBe(false);
    expect(re.test("Minified React error #418; visit")).toBe(false);
  });
});

describe("sentryIngestHost", () => {
  it("is the DSN's host, https only", () => {
    expect(sentryIngestHost("https://key@o4.ingest.us.sentry.io/123")).toBe("o4.ingest.us.sentry.io");
    for (const v of [undefined, "", "not a url", "http://k@a.io/1"]) expect(sentryIngestHost(v)).toBeNull();
  });
});
