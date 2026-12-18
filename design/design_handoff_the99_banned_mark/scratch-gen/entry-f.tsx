if (!(globalThis.crypto as any).randomUUID) (globalThis.crypto as any).randomUUID = () => "00000000-0000-4000-8000-" + String(Math.random()).slice(2, 14).padEnd(12, "0");
import * as React from "react";
import { createRoot } from "react-dom/client";
import { NavRail, TabBar, MobileHeader } from "@/components/shell/nav";
import { FriendHead } from "@/components/social/friend-head";
import { FriendStrip, FriendTabsScope } from "@/components/social/friend-strip";
import { FriendBackProvider } from "@/components/social/friend-back";
import { FriendSparesTab } from "@/components/social/friend-spares-tab";
import { named } from "@/lib/person-name/mint";
const FIX: any = (window as any).FIX;
const PROP = FIX.tree === "prop";
const NOW = new Date("2026-12-18T05:30:00Z");
const art = (k: string) => `http://app.local/art/${k}.jpg`;
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
let i = 0;
const line = (name: string, k: string, spare: number, onWishlist = false, notLegal = false) => ({
  oracleId: uuid(++i), name, imageUri: art(k), spare, onWishlist, committed: 0, committedToReader: 0, typeLine: "Creature", colorIdentity: ["G"],
  ...(PROP && notLegal ? { notLegal: true } : {}),
});
const COLIN = [line("Ghalta, Primal Hunger", "ghalta", 1, true), line("Mana Crypt", "crypt", 1, false, true), line("Sai, Master Thopterist", "sai", 2),
  line("Rootha, Mastering the Moment", "rootha", 1), line("Primeval Titan", "primeval", 1, true, true), line("Ghoulcaller Gisa", "gisa", 2),
  line("Jace, Multiverse Architect", "jace", 1), line("Killian, Decisive Mentor", "killian", 1), line("Zada, Hedron Grinder", "zada", 1)];
const pods = [named("Thursday pod")];
const colin = { publicId: "colin", displayName: named("Colin"), commander: { oracleId: "c-ghalta", name: "Ghalta, Primal Hunger", artCropUri: art("ghalta") }, since: new Date("2026-08-01") };
const sf = { publicId: colin.publicId, displayName: colin.displayName, commander: colin.commander, pods };
function Page() {
  return (
    <div className="flex min-h-dvh flex-1">
      <NavRail locked={false} theme={"amonkhet" as any} badges={undefined} credits={null as any} face={null as any} adminDoor={false as any} adminEnv={null as any} friendsMoment={false} />
      <div className="flex min-w-0 flex-1 flex-col pb-[var(--tabbar-h)] md:pb-0">
        <MobileHeader theme={"amonkhet" as any} installed={false} credits={null as any} face={null as any} adminDoor={false as any} adminEnv={null as any} />
        <main className="flex min-w-0 flex-1 flex-col">
          <div className="w-full px-[14px] pt-[18px] pb-[30px] md:px-[34px] md:pt-[28px] md:pb-[34px]">
            <FriendBackProvider>
              <FriendHead friend={colin as any} nowMs={NOW.getTime()} />
              <FriendStrip publicId="colin" counts={{ decks: 6, wishlist: 18, spares: COLIN.length }} />
              <FriendTabsScope publicId="colin">
                <FriendSparesTab name={colin.displayName} deckNeed={{}}
                  spares={{ pods, friend: sf, lines: COLIN, direct: true, wishlist: true } as any}
                  share={{ friend: colin as any, myAskAt: null, nowMs: NOW.getTime() }}
                  asks={{ friend: colin as any, spare: null, goneName: null, newestAsOf: NOW,
                    prices: Object.fromEntries(COLIN.map((l, j) => [l.oracleId, { cents: 40 + j * 85, foilCents: null, etchedCents: null, asOf: NOW } as any])),
                    trades: { friend: colin as any, rows: [], held: false, yours: [] as any, offered: {}, promised: {}, asked: {}, prices: { store: "manapool", cents: {}, dated: null } as any, landing: null, now: NOW },
                  } as any} />
              </FriendTabsScope>
            </FriendBackProvider>
          </div>
        </main>
      </div>
      <TabBar locked={false} badges={undefined} />
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<Page />);
