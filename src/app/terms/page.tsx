// /terms (launch epic B1): public in `src/proxy.ts`, one `LegalPage`. Signed in it is an article inside the shell (no tab lit);
// signed out it brings its own `<main>` and the legal header. `auth()` only picks the frame; the text is the same
// for everyone, and two of its sections follow the open sign-up switch.

import type { Metadata } from "next";
import { auth } from "@clerk/nextjs/server";
import { LegalHeader } from "../../components/legal/legal-header";
import { LegalPage } from "../../components/legal/legal-page";
import { openTerms, termsDoc } from "../../lib/copy/legal/terms";
import { resolveFlags } from "../../lib/flags/snapshot";
import { openSignUpEnabled } from "../../lib/sign-up/flag";

export const metadata: Metadata = { title: termsDoc.title };

export default async function TermsRoute() {
  const [{ userId }, flags] = await Promise.all([auth(), resolveFlags(null)]);
  const doc = openSignUpEnabled(flags) ? openTerms() : termsDoc;
  if (userId) return <LegalPage doc={doc} />;
  return (
    <>
      <LegalHeader />
      <main className="flex flex-1 flex-col">
        <LegalPage doc={doc} />
      </main>
    </>
  );
}
