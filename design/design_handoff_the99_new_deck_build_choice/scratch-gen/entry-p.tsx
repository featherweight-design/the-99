import * as React from "react";
import { createRoot } from "react-dom/client";
import { CreatePicker } from "@/components/decks/create-picker";
import { NavRail, TabBar, MobileHeader } from "@/components/shell/nav";
import { CardSearchRoot } from "@/components/card-search/card-search";
import { HelpRoot } from "@/components/help/help-root";
import { commander } from "./fx/fx";
const FIX: any = (window as any).FIX; FIX.path = "/decks/new";
const G = globalThis as any; G.__WIDE = (FIX.w ?? 390) >= 768; G.__AV = { initials: "HH", art: null };
const LIST = [
  commander("Atraxa, Praetors' Voice", 812), commander("Ezuri, Renegade Leader", 402), commander("Greta, Sweettooth Scourge", 455),
  commander("Lathril, Blade of the Elves", 388), commander("Marwyn, the Nurturer", 301), commander("Miirym, Sentinel Wyrm", 344),
  commander("Thranduil, the Elvenking", 520), commander("Thrasios, Triton Hero", 377), commander("Tymna the Weaver", 360),
];
const guided: any = FIX.guided === "none" ? null : { strategies: [{ id: "s1", label: "Elf tribal", cards: 24 }], allowance: FIX.guided === "short" ? { used: 3, limit: 3, reopensAt: null, nextAt: null, payments: true } : { used: 0, limit: 3, reopensAt: null, nextAt: null, payments: true } };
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
          <CreatePicker legalCommanders={LIST as any} initialSelectedId={FIX.sel === false ? null : "o-thranduil-the-elvenking"} helpDoor pastRuns preconDoor {...({ guided } as any)} />
        </main>
      </div>
      <TabBar locked={false} openLock={null as any} friendsMoment={false} badges={badges} />
    </div>
    </HelpRoot></CardSearchRoot>
  );
}
createRoot(document.getElementById("root")!).render(<Page />);
