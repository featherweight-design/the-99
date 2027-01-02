import { existsSync, readFileSync } from "node:fs";
import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";
import { CLERK_JS_VERSION, CLERK_UI_VERSION } from "./src/lib/shell/clerk-scripts";
import { sentryIngestHost } from "./src/lib/sentry/options";
import { clerkFrontendHost, searchHeaders, securityHeaders } from "./src/lib/security/headers";
import { posthogCspHosts } from "./src/lib/analytics/posthog";
import { isProductionHostname } from "./src/lib/analytics/hosts";

// The fingerprints of the code behind the saved lists (`src/lib/cache/code-key.ts`), written just before a production
// build. Never read by `next dev`: the code moves under it and the file does not.
const LIST_CODE_KEYS_FILE = ".generated/list-code-keys.json";
const listCodeKeys = process.env.NODE_ENV === "production" && existsSync(LIST_CODE_KEYS_FILE) ? readFileSync(LIST_CODE_KEYS_FILE, "utf8") : "";

// Deliberately empty. `experimental.staleTimes.dynamic` used to live here, to
// stop /collection and /commanders refetching their whole payload on every
// filter change — but it is a router-wide setting, so it bought that one fix
// by holding a stale copy of every dynamic page in the app. The surfaces that
// needed it now cache their own payloads in the component that renders them;
// see the caching section in AGENTS.md.
// The Server Action body limit defaults to 1 MB, below what a collection upload
// allows: a ManaBox export over 1 MB was refused with a 413 before the action ran,
// and the reader saw only a minified React error. It matches COLLECTION_FILE_MAX_BYTES
// plus room for the multipart envelope, and stays under Vercel's 4.5 MB request cap.
const nextConfig: NextConfig = {
  // One copy of the Neon driver, loaded from node_modules. drizzle-orm's `db.transaction` only checks a
  // connection out of the pool when `client instanceof Pool` against ITS copy of the driver; the server
  // bundle used to carry a second copy, the check was false, and a "transaction" ran its begin, its
  // statements and its commit on different pooled connections (a connection could go back to the pool
  // inside an open snapshot). `pnpm check:db-pool` fails the build if a bundled copy comes back.
  serverExternalPackages: ["@neondatabase/serverless"],
  // Exact Clerk script versions, so the browser skips two uncacheable redirects per page load. See
  // `clerk-scripts.ts`.
  env: {
    NEXT_PUBLIC_CLERK_JS_VERSION: CLERK_JS_VERSION,
    NEXT_PUBLIC_CLERK_UI_VERSION: CLERK_UI_VERSION,
    // The analytics `release` super-property (`src/lib/analytics/posthog.ts`). Vercel exposes the NEXT_PUBLIC_
    // twin of a system variable only when the project opts in, so it is inlined from the server-side one; empty
    // outside a Vercel build.
    NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA: process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA || process.env.VERCEL_GIT_COMMIT_SHA || "",
    LIST_CODE_KEYS: listCodeKeys,
  },
  // The admin's Eval ledgers read the committed ledgers at request time (`readEvalLedgers`), so the
  // deploy carries them into the `/admin` function: they move only with a merge.
  outputFileTracingIncludes: { "/admin": ["./docs/superpowers/eval/ledger*.jsonl"], "/api/copy-edit/rows": ["./.generated/copy-rows.json"] },
  // Security headers on every path (`src/lib/security/headers.ts`); the CSP is report-only.
  async headers() {
    const headers = securityHeaders({
      production: process.env.NODE_ENV === "production",
      clerkHost: clerkFrontendHost(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY),
      sentryHost: sentryIngestHost(process.env.NEXT_PUBLIC_SENTRY_DSN),
      posthogOrigins: posthogCspHosts(process.env.NEXT_PUBLIC_POSTHOG_KEY, process.env.NEXT_PUBLIC_POSTHOG_HOST),
    });
    return [{ source: "/:path*", headers: [...headers, ...searchHeaders(process.env.VERCEL_PROJECT_PRODUCTION_URL, isProductionHostname)] }];
  },
  // The admin's flag pages moved from /admin/switches to /admin/flags (flags-in-DB plan §7). A 308 for the list and
  // every flag's page, so a bookmark or an old link lands; the query (`?account=`) carries over. Redirects run before
  // the proxy, so the new path is still auth-gated there.
  //
  // The in-app sign-in and sign-up each lived at a `/new` address while they were unlinked. A bookmark, a link copied from
  // one, or a Google way back that left then still lands: a 307, never permanent (a browser caches a 308 for good), and
  // the query (`?ticket=`, `__clerk_ticket`, `?google=`, `redirect_url`) carries over. A redirect runs before `src/proxy.ts`, so the proxy needs no entry for `/sign-in/new` (`/sign-up/new` falls under its `/sign-up` pattern).
  async redirects() {
    return [
      { source: "/admin/switches/:path*", destination: "/admin/flags/:path*", permanent: true },
      // Commander rules became the Rules page's second tab (2026-12-30). A browser carries a change's #anchor across by itself.
      { source: "/about/rules", destination: "/rules?tab=changes", permanent: false },
      { source: "/sign-in/new", destination: "/sign-in", permanent: false },
      { source: "/sign-up/new", destination: "/sign-up", permanent: false },
    ];
  },
  experimental: {
    serverActions: { bodySizeLimit: "4.4mb" },
    // `next build` keeps no Turbopack cache: on Vercel, saving its 1.8 GB cost more time than it saved.
    // Timings: docs/agents/ops.md, "Build cache". `next dev` keeps its own.
    turbopackFileSystemCacheForBuild: false,
  },
};

// Error monitoring (`src/lib/sentry/`). Source maps upload at build only when SENTRY_AUTH_TOKEN, SENTRY_ORG and
// SENTRY_PROJECT are all set (Production scope), and are deleted from the output after; a preview or a local
// build uploads nothing. No tunnel route (it would add a public path), no telemetry to Sentry about the build.
export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  telemetry: false,
  widenClientFileUpload: true,
  sourcemaps: { deleteSourcemapsAfterUpload: true },
  release: { name: process.env.VERCEL_GIT_COMMIT_SHA },
});
