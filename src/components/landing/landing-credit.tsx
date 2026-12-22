"use client";
// The landing's legal links and, under them, its data credit (EDHREC, Commander Spellbook), drawn at the head of the Fan Content notice so the page ends in one
// legal block (the mock's `.crd` over `.fan`). The shell's signed-out mount hands it to the notice for EVERY signed-out page; it
// draws nothing off `/`, so every other page's footer is unchanged.

import { usePathname } from "next/navigation";
import { LegalLinks } from "../legal/legal-links";
import { landingCopy } from "../../lib/copy/landing";

export function LandingCredit() {
  if (usePathname() !== "/") return null;
  return (
    <>
      <LegalLinks className="mb-[14px] justify-center" />
      <p className="m-0 mb-[6px]">{landingCopy.footer.credit}</p>
    </>
  );
}
