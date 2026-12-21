import * as React from "react";
import { createRoot } from "react-dom/client";
import { CreatePreFilled } from "@/components/decks/create-pre-filled";
import { NavRail, TabBar, MobileHeader } from "@/components/shell/nav";
import { CardSearchRoot } from "@/components/card-search/card-search";
import { HelpRoot } from "@/components/help/help-root";
import { partnerAbility } from "@/lib/decks/partner";
import { commander } from "./fx/fx";
const FIX: any = (window as any).FIX; FIX.path = "/decks/new";
const G = globalThis as any; G.__WIDE = (FIX.w ?? 390) >= 768; G.__AV = { initials: "HH", art: null };
const guided: any = { strategies: [{ id: "s1", key: "s1", label: "Lifegain", cards: 24 }], allowance: { used: 0, limit: 3, reopensAt: null, nextAt: null, payments: true } };
G.__act = { guidedOfferAction: async () => guided };
const T = commander("Tymna the Weaver", 360);
const partners = FIX.many ? ["Kraum, Ludevic's Opus","Ravos, Soultender","Tana, the Bloodsower","Thrasios, Triton Hero","Vial Smasher the Fierce","Sidar Kondo of Jamuraa","Ishai, Ojutai Dragonspeaker","Reyhan, Last of the Abzan"].map((n, i) => commander(n, 340 + i * 9)) : [commander("Kraum, Ludevic's Opus", 371), commander("Ravos, Soultender", 402), commander("Tana, the Bloodsower", 388), commander("Thrasios, Triton Hero", 377)];
function Page() {
  const badges = { friends: 0, friendsWaiting: 0, friendsAt: new Date().toISOString() } as any;
  const door: any = { adminDoor: false, adminEnv: null, credits: { kind: "credits", label: "24 credits", line: null, hollow: false }, face: { name: "H", art: "http://app.local/art/a-elvish-archdruid.jpg", commander: null } };
  return (
    <CardSearchRoot userId="u1"><HelpRoot>
    <div className="flex min-h-dvh flex-1">
      <NavRail locked={false} openLock={null as any} theme="amonkhet" {...door} friendsMoment={false} badges={badges} />
      <div className="flex min-w-0 flex-1 flex-col pb-[var(--tabbar-h)] md:pb-0">
        <MobileHeader theme="amonkhet" {...door} />
        <main className="relative flex min-w-0 flex-1 flex-col">
          <CreatePreFilled {...(T as any)} guided={guided} pairing={{ ability: partnerAbility(T.oracleText, T.typeLine)!, partners: partners as any }} />
        </main>
      </div>
      <TabBar locked={false} openLock={null as any} friendsMoment={false} badges={badges} />
    </div>
    </HelpRoot></CardSearchRoot>
  );
}
createRoot(document.getElementById("root")!).render(<Page />);
