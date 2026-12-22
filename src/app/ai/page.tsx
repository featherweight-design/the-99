// /ai (open sign-up R6): how the app uses AI. Public in `src/proxy.ts`, one `LegalPage`, framed as /terms is: signed in an
// article inside the shell (no tab lit), signed out with its own `<main>` and the legal header. Static text: `auth()` only picks the frame.

import type { Metadata } from "next";
import { auth } from "@clerk/nextjs/server";
import { LegalHeader } from "../../components/legal/legal-header";
import { LegalPage } from "../../components/legal/legal-page";
import { aiUseDoc } from "../../lib/copy/legal/ai-use";

export const metadata: Metadata = { title: aiUseDoc.title };

export default async function AiUseRoute() {
  const { userId } = await auth();
  if (userId) return <LegalPage doc={aiUseDoc} />;
  return (
    <>
      <LegalHeader />
      <main className="flex flex-1 flex-col">
        <LegalPage doc={aiUseDoc} />
      </main>
    </>
  );
}
