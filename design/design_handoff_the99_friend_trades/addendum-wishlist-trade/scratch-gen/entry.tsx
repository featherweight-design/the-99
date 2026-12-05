import * as React from "react";
import { createRoot } from "react-dom/client";
import { FriendHead } from "@/components/social/friend-head";
import { FriendStrip, FriendTabsScope } from "@/components/social/friend-strip";
import { FriendBackProvider } from "@/components/social/friend-back";
import { FriendWishlist } from "@/components/social/friend-wishlist";
import { named } from "@/lib/person-name/mint";

const G = window as any;
const FIX: any = G.FIX;
const art = (k: string) => `http://app.local/art/${k}.jpg`;
const face = (k: string, name: string) => ({ oracleId: `c-${k}`, name, artCropUri: art(`face-${k}`) });
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const C: Record<string, { id: string; name: string; art: string; type: string; ci: string[] }> = {
  lath: { id: uuid(13), name: "Lathliss, Dragon Queen", art: "lathliss", type: "Legendary Creature — Dragon", ci: ["R"] },
  zimone: { id: uuid(11), name: "Zimone, Infinite Analyst", art: "zimone", type: "Legendary Creature — Human Wizard", ci: ["G", "U"] },
  dina: { id: uuid(10), name: "Dina, Essence Brewer", art: "dina", type: "Legendary Creature — Elf Druid", ci: ["B", "G"] },
  giada: { id: uuid(12), name: "Giada, Font of Hope", art: "giada", type: "Legendary Creature — Angel", ci: ["W"] },
  tchalla: { id: uuid(14), name: "T'Challa, the Black Panther", art: "tchalla", type: "Legendary Creature — Human Noble", ci: ["W", "U"] },
  doom: { id: uuid(15), name: "Doctor Doom, King of Latveria", art: "doom", type: "Legendary Creature — Human Scientist", ci: ["B"] },
  quint: { id: uuid(16), name: "Quintorius, History Chaser", art: "quintorius", type: "Legendary Planeswalker — Quintorius", ci: ["R", "W"] },
  ool: { id: uuid(17), name: "Auntie Ool, Cursewretch", art: "auntie-ool", type: "Legendary Creature — Elf Warlock", ci: ["B", "R", "G"] },
  sai: { id: uuid(1), name: "Sai, Master Thopterist", art: "sai", type: "Legendary Creature — Human Artificer", ci: ["U"] },
  ghalta: { id: uuid(2), name: "Ghalta, Primal Hunger", art: "ghalta", type: "Legendary Creature — Elder Dinosaur", ci: ["G"] },
  miku: { id: uuid(3), name: "Hatsune Miku, Virtual Singer", art: "miku", type: "Legendary Creature — Human Bard", ci: ["U", "R"] },
  rootha: { id: uuid(4), name: "Rootha, Mercurial Artist", art: "rootha", type: "Legendary Creature — Human Shaman", ci: ["U", "R"] },
  jace: { id: uuid(5), name: "Jace, Vryn's Prodigy", art: "jace", type: "Legendary Creature — Human Wizard", ci: ["U"] },
  zada: { id: uuid(6), name: "Zada, Hedron Grinder", art: "zada", type: "Legendary Creature — Goblin Ally", ci: ["R"] },
  killian: { id: uuid(7), name: "Killian, Ink Duelist", art: "killian", type: "Legendary Creature — Human Warlock", ci: ["W", "B"] },
  gisa: { id: uuid(8), name: "Gisa, the Hellraiser", art: "gisa", type: "Legendary Creature — Human Warlock", ci: ["B"] },
  ashling: { id: uuid(9), name: "Ashling, Flame Dancer", art: "ashling", type: "Legendary Creature — Elemental Sorcerer", ci: ["R"] },
};
const colin = { publicId: "colin", displayName: named("Colin"), commander: face("ghalta", "Ghalta, Primal Hunger"), since: new Date("2026-10-17") };
const NOW = new Date("2026-12-05T18:00:00Z");

// Colin's wishlist: you can spare Lathliss, Zimone, Dina and Giada.
const WL = ["lath", "tchalla", "zimone", "doom", "dina", "quint", "giada", "ool"].map((k, i) => ({ oracleId: C[k].id, quantity: 1, name: C[k].name, imageUri: art(C[k].art), layout: "normal", backImageUri: null }));
const have = (k: string, extra: any = {}) => ({ oracleId: C[k].id, spare: k === "zimone" ? 2 : 1, mark: null, requestId: null, daysLeft: null, copies: null, ...extra });
const MANY = ["lath", "tchalla", "zimone", "doom", "dina", "quint", "giada", "ool", "sai", "miku", "rootha", "jace", "zada", "killian", "gisa"];
if (FIX.many) { WL.length = 0; for (const k of MANY) WL.push({ oracleId: C[k].id, quantity: 1, name: C[k].name, imageUri: art(C[k].art), layout: "normal", backImageUri: null }); }
const HAVES = FIX.many ? MANY.filter((k) => !["tchalla", "doom", "quint"].includes(k)).map((k) => have(k)) : [have("lath"), have("zimone"), have("dina"), have("giada")];

const line = (k: string, spare: number, onWishlist = false) => ({
  oracleId: C[k].id, name: C[k].name, imageUri: art(C[k].art), spare, onWishlist, committed: 0, committedToReader: 0,
  typeLine: C[k].type, colorIdentity: C[k].ci,
});
// Colin's spares (theirs): Ghalta and Miku on your wishlist, Sai a deck needs.
const THEIRS = [line("ghalta", 1, true), line("miku", 3, true), line("sai", 2), line("rootha", 1), line("ashling", 1), line("gisa", 2), line("jace", 1), line("killian", 1), line("zada", 1)]
  .map((l) => ({ ...l, deckNeed: l.oracleId === C.sai.id ? 1 : 0, deckNames: [] }));
// Your spares as Colin sees them: onWishlist is HIS wishlist.
const YOURS = [line("lath", 1, true), line("zimone", 2, true), line("dina", 1, true), line("giada", 1, true), line("tchalla", 0 + 1), line("ashling", 1)];
G.__TRADE_SHEET = {
  friend: colin, held: false, theirSpares: THEIRS, yours: YOURS, offered: {}, promised: {}, asked: {},
  prices: { store: "manapool", cents: Object.fromEntries([...THEIRS, ...YOURS].map((l, i) => [l.oracleId, 60 + i * 95])), dated: null },
};
G.__TRADE_FACTS = FIX.facts ?? null;

function Page() {
  return (
    <div className="w-full px-[14px] pt-[18px] pb-[30px] md:px-[34px] md:pt-[28px] md:pb-[34px]">
      <FriendBackProvider>
        <FriendHead friend={colin as any} nowMs={NOW.getTime()} />
        <FriendStrip publicId="colin" counts={{ decks: 12, wishlist: WL.length, spares: 1758 }} tradeWaits={!!FIX.waits} />
        <FriendTabsScope publicId="colin">
          <FriendWishlist name={colin.displayName} friendPublicId="colin" lines={WL as any} haves={HAVES as any} />
        </FriendTabsScope>
      </FriendBackProvider>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<Page />);
