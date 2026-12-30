import type { Metadata } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import Shell from "../components/shell/shell";
import { SIGN_IN_PATH, SIGN_UP_PATH } from "../components/public/links";
import { TASK_URLS } from "../lib/auth/session-tasks";
import { CLERK_UI_HEADER } from "../lib/auth/clerk-ui";
import { headers } from "next/headers";
import { resolveTheme } from "../lib/theme/server";
import { preconnect, preload } from "react-dom";
import { MANA_SPRITE_PATH } from "../lib/cards/mana-sprite";
import { ZoneCookie } from "../components/zone-cookie";
import { FieldInView } from "../components/ui/field-in-view-mount";
import { ServiceWorker } from "../components/shell/service-worker";
import { HomeUnderneath } from "../components/shell/home-underneath";
import { Analytics } from "../components/shell/analytics";
import { SkewGuard } from "../components/shell/skew-guard";
import { INSTALL_PROMPT_CAPTURE } from "../lib/pwa/install-detect";
import { LAUNCH_DETECT } from "../lib/pwa/launch-detect";
import { STARTUP_IMAGES } from "../lib/pwa/startup-images";
import { shellCopy } from "../lib/copy/shell";
import { defaultLinkPreview } from "../lib/og/link-preview";
import { siteOrigin } from "../lib/public/site-origin";
import { FONT_VARIABLES } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: shellCopy.brandName,
  description: shellCopy.appDescription,
  // What a pasted link shows for every page that sets nothing of its own; the page's title and description are filled in.
  metadataBase: siteOrigin(),
  ...defaultLinkPreview,
  // What iOS draws while the installed app launches (`lib/pwa/startup-images.ts`). Android draws its own from the manifest.
  appleWebApp: { startupImage: STARTUP_IMAGES },
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // Resolved on the server and written into the markup, so the first paint is
  // already in the chosen theme. A client-side read would paint Amonkhet first
  // and then swap, which is the flash the cookie exists to avoid.
  const [theme, clerkUI] = await Promise.all([resolveTheme(), headers().then((h) => h.get(CLERK_UI_HEADER) === "1")]);
  // Every mana symbol, in one file, asked for in the head of every document: pips are drawn on most
  // routes and in the card modal that opens from all of them, and a symbol fetched only when its pip
  // painted showed an empty box first (Hugh, 2026-09-28). See `mana-sprite.ts`.
  preload(MANA_SPRITE_PATH, { as: "image", type: "image/svg+xml" });
  // Card art and card images come from Scryfall's image host, a third-party origin that costs a DNS lookup, a TCP and a TLS
  // handshake before its first byte. The connection opens from the document's head, so it is ready when the page's scripts
  // draw the first tile. On staging, a cold /decks at 390 on Slow 4G (7 runs each, a `Link: rel=preconnect` header standing in
  // for this call): the first Scryfall image landed at 10,478ms median without it, 9,286ms with it. No `crossOrigin`: the
  // images are plain `<img>`, which ride the credentialed connection, and a `crossorigin` preconnect opens the other pool.
  preconnect("https://cards.scryfall.io");
  return (
    // `prefetchUI`: Clerk's prebuilt UI (261KB over five files) is fetched only by a document that draws Clerk's challenge for
    // suspicious sign-ups, `/sign-up` and `/sso-callback`, which the proxy marks (`lib/auth/clerk-ui.ts`, Hugh 2026-11-28).
    // Nothing else renders the UI; the app's own pages draw sign-in and sign-up.
    // `signInUrl` and `signUpUrl` send every `<SignInButton mode="redirect">` to the app's own pages, with the page to come back
    // to as `redirect_url` (the proxy hands `auth.protect()` the same two).
    // `taskUrls`: a session left pending by a session task goes to the app's `/sign-in/tasks/<key>`, which hands it to
    // Clerk's hosted task page; the app draws no task screens (`lib/auth/session-tasks.ts`).
    <ClerkProvider signInUrl={SIGN_IN_PATH} signUpUrl={SIGN_UP_PATH} taskUrls={TASK_URLS} prefetchUI={clerkUI}>
      {/* `suppressHydrationWarning`: the launch script below sets `data-launch` on this element while the document
          parses, so the attribute is in the DOM before React hydrates and in none of its markup. It is the one
          attribute written there, and only a cold start of the installed app writes it (`launch-detect.ts`). */}
      <html
        lang="en"
        data-theme={theme}
        className={`${FONT_VARIABLES} h-full antialiased`}
        suppressHydrationWarning
      >
        <head>
          {/* Keeps an install offer that arrives before hydration (`install-detect.ts`). A plain
              inline script, not next/script: `beforeInteractive` waits for Next's own bootstrap. */}
          <script dangerouslySetInnerHTML={{ __html: INSTALL_PROMPT_CAPTURE }} />
          {/* Marks a cold start of the installed app before the first paint, so the app loader's overlay is on screen
              in the first frame (`launch-detect.ts`). Inline for the same reason as the script above. */}
          <script dangerouslySetInnerHTML={{ __html: LAUNCH_DETECT }} />
        </head>
        {/* Signed-out routes render without the shell, so the stretch chain has
            to start here or a full-height child has nothing to grow into. */}
        <body className="flex min-h-full flex-col bg-[color:var(--bg)] text-[color:var(--fg)]">
          {/* Before the shell: sibling effects run in tree order, and a dialog that arms its history entry when it mounts would
              otherwise make the entry count 2 before this reads it (`home-underneath.ts`). */}
          <HomeUnderneath />
          <Shell theme={theme}>{children}</Shell>
          <ServiceWorker />
          <ZoneCookie />
          <FieldInView />
          <Analytics />
          {/* Reloads an open tab for a hotfix or a failed chunk (`skew-guard.tsx`); the id is this document's own build. */}
          <SkewGuard deploymentId={process.env.VERCEL_DEPLOYMENT_ID ?? null} />
        </body>
      </html>
    </ClerkProvider>
  );
}
