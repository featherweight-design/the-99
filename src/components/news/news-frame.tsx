import type { ReactNode } from "react";
import { LegalHeader } from "../legal/legal-header";

/** A page a stranger can open too, framed as /ai is: inside the shell signed in, with its own header and `<main>` signed out. */
export function NewsFrame({ signedIn, children }: { signedIn: boolean; children: ReactNode }) {
  if (signedIn) return children;
  return (
    <>
      <LegalHeader />
      <main className="flex flex-1 flex-col">{children}</main>
    </>
  );
}
