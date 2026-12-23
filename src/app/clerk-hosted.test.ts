// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { SIGN_IN_PATH, SIGN_UP_PATH } from "../components/public/links";
import { TASK_URLS } from "../lib/auth/session-tasks";

// Hugh, 2026-10-12: managing the account opens Clerk's HOSTED page, and signing in is the app's own page at `/sign-in` (the
// cutover, Small items 11). A redirect-mode button reaches the app's page only because the provider names it as `signInUrl`, so
// that is pinned in the source. The prebuilt UI draws Clerk's challenge for suspicious sign-ups (2026-11-14), so the documents that
// draw it fetch it, and no other document does (Hugh, 2026-11-28; `lib/auth/clerk-ui.ts`).
const HERE = dirname(fileURLToPath(import.meta.url));
const read = (f: string) => readFileSync(join(HERE, f), "utf8");

describe("Clerk's UI and the app's sign-in", () => {
  it("fetches Clerk's prebuilt UI only on the documents that draw the sign-up challenge", () => {
    const layout = read("layout.tsx");
    expect(layout).toMatch(/<ClerkProvider[^>]*prefetchUI=\{clerkUI\}/);
    expect(layout).toContain('headers().then((h) => h.get(CLERK_UI_HEADER) === "1")');
    // The proxy's mark, and that it strips a client's copy, are pinned by behaviour in `proxy.test.ts`.
  });

  it("reaches the sign-up flow only by a document load, or from inside a document that has the UI", () => {
    // Clerk reads `prefetchUI` once per document, so a soft navigation to a sign-up that draws its flow (a ticket, or
    // `?google=missing`) would land without the UI that draws the challenge. Only `/sso-callback`, itself a document with the
    // UI, hands off that way; every other way to a sign-up that draws its flow is `SignUpLink`, a plain anchor (next test).
    const src = join(HERE, "..");
    const hits: string[] = [];
    const walk = (dir: string) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.(ts|tsx)$/.test(e.name) && !/\.test\./.test(e.name)) {
          if (/["'`]\/sign-up\?|SIGN_UP_PATH\}\?|SIGN_UP_PATH \+ ["'`]\?/.test(readFileSync(p, "utf8"))) hits.push(relative(src, p));
        }
      }
    };
    walk(src);
    expect(hits).toEqual(["components/sign-in/sso-callback.tsx"]);
  });

  it("links to the open sign-up as a document load, never softly", () => {
    const src = join(HERE, "..");
    const link = readFileSync(join(src, "components/sign-up/sign-up-link.tsx"), "utf8");
    expect(link).toMatch(/<a href=\{withReturn\(to, landing\)\}/);
    expect(link).toMatch(/to = SIGN_UP_PATH/);
    expect(link).not.toMatch(/next\/link|useRouter/);
    // A soft link to the bare address is right only while it is the invite-only page, so each file that keeps one is named.
    const soft: string[] = [];
    const walk = (dir: string) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.tsx$/.test(e.name) && !/\.test\./.test(e.name) && /<Link\b[^>]*href=(["']\/sign-up["']|\{[^}]*(SIGN_UP_PATH|["'`]\/sign-up["'`]))/.test(readFileSync(p, "utf8"))) soft.push(relative(src, p));
      }
    };
    walk(src);
    expect(soft).toEqual(["components/sign-in/sign-in-flow.tsx"]);
  });

  it("sends Clerk's sign-in and sign-up to the app's own pages", () => {
    expect(SIGN_IN_PATH).toBe("/sign-in");
    expect(SIGN_UP_PATH).toBe("/sign-up");
    const layout = read("layout.tsx");
    expect(layout).toMatch(/<ClerkProvider[^>]*signInUrl=\{SIGN_IN_PATH\}/);
    expect(layout).toMatch(/<ClerkProvider[^>]*signUpUrl=\{SIGN_UP_PATH\}/);
    // A session pending on a task goes to `/sign-in/tasks/<key>`, which hands it to Clerk's hosted task page: every task
    // Clerk names is mapped there, and the layout passes that map.
    expect(TASK_URLS).toEqual({
      "choose-organization": "/sign-in/tasks/choose-organization",
      "reset-password": "/sign-in/tasks/reset-password",
      "setup-mfa": "/sign-in/tasks/setup-mfa",
    });
    expect(layout).toMatch(/<ClerkProvider[^>]*taskUrls=\{TASK_URLS\}/);
    expect(layout).toContain('import { TASK_URLS } from "../lib/auth/session-tasks";');
    expect(read("../proxy.ts")).toMatch(/signInUrl: SIGN_IN_PATH,\s*signUpUrl: SIGN_UP_PATH,/);
  });

  it("signs in by redirect, never by modal", () => {
    const page = read("page.tsx");
    expect(page).toContain('<SignInButton mode="redirect">');
    expect(page).not.toMatch(/mode="modal"/);
  });

  it("signs in by redirect on the newcomer's, the friend link's and the legal pages too", () => {
    for (const f of ["../components/sign-up/invite-only.tsx", "../components/join/join-flow.tsx", "friend/[token]/page.tsx", "../components/social/link-landing.tsx", "../components/legal/legal-header.tsx"]) {
      const src = read(f);
      expect(src, f).toMatch(/<SignInButton mode="redirect"/);
      expect(src, f).not.toMatch(/mode="modal"/);
    }
  });
});
