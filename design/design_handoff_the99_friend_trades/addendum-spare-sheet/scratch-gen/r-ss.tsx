// Spare sheet decks R1 (2026-12-01): the friend's Spares tab with a card's "Friends with a spare" sheet open, rendered
// from the shipped components and CSS. PFX=b draws today (no deck names, no other friends' trade facts), PFX=a the
// proposal (proposal.diff). Render-only patches in render.diff seed the providers' state (__SP*, __TF).
import { app, done } from "./shell";
import { FriendHead } from "../src/components/social/friend-head";
import { FriendStrip, FriendTabsScope } from "../src/components/social/friend-strip";
import { FriendBackProvider } from "../src/components/social/friend-back";
import { FriendSparesTab } from "../src/components/social/friend-spares-tab";
import { TradeSheet } from "../src/components/social/trade-sheet";
import { tradeCopy } from "../src/lib/copy/trades";
import { named } from "../src/lib/person-name/mint";

const G = globalThis as any;
const AFTER = (process.env.PFX ?? "a") === "a";
const NOW = new Date("2026-12-01T05:30:00Z");
const art = (k: string) => `https://cards.example/art/${k}.jpg`;
const face = (k: string, name: string) => ({ oracleId: `c-${k}`, name, artCropUri: art(`face-${k}`) });
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const C = {
  sai: { id: uuid(1), name: "Sai, Master Thopterist", art: "sai", type: "Legendary Creature — Human Artificer", ci: ["U"] },
  ghalta: { id: uuid(2), name: "Ghalta, Primal Hunger", art: "ghalta", type: "Legendary Creature — Elder Dinosaur", ci: ["G"] },
  miku: { id: uuid(3), name: "Hatsune Miku, Virtual Singer", art: "miku", type: "Legendary Creature — Human Bard", ci: ["U", "R"] },
  rootha: { id: uuid(4), name: "Rootha, Mercurial Artist", art: "rootha", type: "Legendary Creature — Human Shaman", ci: ["U", "R"] },
  jace: { id: uuid(5), name: "Jace, Vryn's Prodigy", art: "jace", type: "Legendary Creature — Human Wizard", ci: ["U"] },
  zada: { id: uuid(6), name: "Zada, Hedron Grinder", art: "zada", type: "Legendary Creature — Goblin Ally", ci: ["R"] },
  killian: { id: uuid(7), name: "Killian, Ink Duelist", art: "killian", type: "Legendary Creature — Human Warlock", ci: ["W", "B"] },
  gisa: { id: uuid(8), name: "Gisa, the Hellraiser", art: "gisa", type: "Legendary Creature — Human Warlock", ci: ["B"] },
  ashling: { id: uuid(9), name: "Ashling, Flame Dancer", art: "ashling", type: "Legendary Creature — Elemental Sorcerer", ci: ["R"] },
  dina: { id: uuid(10), name: "Dina, Essence Brewer", art: "dina", type: "Legendary Creature — Elf Druid", ci: ["B", "G"] },
  zimone: { id: uuid(11), name: "Zimone, Infinite Analyst", art: "zimone", type: "Legendary Creature — Human Wizard", ci: ["G", "U"] },
  giada: { id: uuid(12), name: "Giada, Font of Hope", art: "giada", type: "Legendary Creature — Angel", ci: ["W"] },
  lath: { id: uuid(13), name: "Lathliss, Dragon Queen", art: "lathliss", type: "Legendary Creature — Dragon", ci: ["R"] },
};
type K = keyof typeof C;
const line = (k: K, spare: number, onWishlist = false) => ({
  oracleId: C[k].id, name: C[k].name, imageUri: art(C[k].art), spare, onWishlist, committed: 0, committedToReader: 0,
  typeLine: C[k].type, colorIdentity: C[k].ci,
});

const pods = [named("Thursday pod")];
const colin = { publicId: "colin", displayName: named("Colin"), commander: face("ghalta", "Ghalta, Primal Hunger"), since: new Date("2026-08-01") };
const max = { publicId: "max", displayName: named("Max"), commander: face("rootha", "Rootha, Mercurial Artist") };
const peter = { publicId: "peter", displayName: named("Peter"), commander: face("aang-swift", "Aang") };
const ash = { publicId: "ash", displayName: named("Ash"), commander: face("tutor", "Ash") };
const sf = (f: any, p = pods) => ({ publicId: f.publicId, displayName: f.displayName, commander: f.commander, pods: p });

// Colin's spares: Ghalta and Miku on your wishlist; Sai (Thopter Works) and Rootha (two decks) a deck needs.
const COLIN = [line("ghalta", 1, true), line("miku", 3, true), line("sai", 2), line("rootha", 1), line("ashling", 1), line("gisa", 2),
  line("jace", 1), line("killian", 1), line("zada", 1), line("giada", 1), line("zimone", 1), line("dina", 1)];
const NEED: Record<string, number> = { [C.sai.id]: 1, [C.rootha.id]: 2, [C.ghalta.id]: 1, [C.zada.id]: 4 };
const NAMES: Record<string, string[]> = {
  [C.sai.id]: ["Thopter Works"],
  [C.rootha.id]: ["Fire Lord’s Court", "Gargantos Tide"],
  [C.ghalta.id]: ["Ashen Banner Parade"],
  [C.zada.id]: ["Fire Lord’s Court", "Gargantos Tide", "Thopter Works", "Ashen Banner Parade"],
};
const MINE = [line("lath", 1, true), line("dina", 1), line("zimone", 2), line("giada", 1)];

// Who else has each opened card spare: Max (a friend), Peter (a friend, your offer to him unanswered), Ash (pod only).
const others = (k: K) => [
  { oracleId: C[k].id, friend: sf(colin), spare: COLIN.find((l) => l.oracleId === C[k].id)!.spare },
  { oracleId: C[k].id, friend: sf(max), spare: 1 },
  { oracleId: C[k].id, friend: sf(peter), spare: 1 },
  { oracleId: C[k].id, friend: sf(ash), spare: 3 },
];

const tab = () => (
  <div className="w-full px-[14px] pt-[18px] pb-[30px] md:px-[34px] md:pt-[28px] md:pb-[34px]">
    <FriendBackProvider>
      <FriendHead friend={colin as any} nowMs={NOW.getTime()} />
      <FriendStrip publicId="colin" counts={{ decks: 6, wishlist: 18, spares: COLIN.length }} />
      <FriendTabsScope publicId="colin">
        <FriendSparesTab name={colin.displayName} deckNeed={NEED} {...(AFTER ? { deckNames: NAMES } : {})}
          spares={{ pods, friend: sf(colin), lines: COLIN, direct: true, wishlist: true } as any}
          share={{ friend: colin as any, myAskAt: null, nowMs: NOW.getTime() }}
          asks={{
            friend: colin as any, spare: null, goneName: null, newestAsOf: new Date("2026-11-30T12:00:00Z"),
            prices: Object.fromEntries(COLIN.map((l, i) => [l.oracleId, { cents: 40 + i * 85, foilCents: null, etchedCents: null, asOf: new Date("2026-11-30T12:00:00Z") } as any])),
            trades: {
              friend: colin as any, rows: [], held: false, yours: MINE as any, offered: {}, promised: {}, asked: {},
              prices: { store: "manapool", cents: {}, dated: null } as any, landing: null, now: NOW,
            },
          }} />
      </FriendTabsScope>
    </FriendBackProvider>
  </div>
);

// The card opened, and what each other friend's row knows (the deck page's per-friend read).
const open = (k: K, facts: Record<string, any>) => {
  const l = COLIN.find((x) => x.oracleId === C[k].id)!;
  G.__SP = others(k); G.__SP_LOADED = [C[k].id];
  G.__SP_OPENED = { oracleId: l.oracleId, name: l.name, printedName: null, layout: null, imageUri: l.imageUri, price: { cents: 189, foilCents: null, etchedCents: null, asOf: new Date("2026-11-30T12:00:00Z") } };
  G.__TF = AFTER ? facts : {};
};
const FACTS = { max: { held: false, wants: [], open: 0 }, peter: { held: true, wants: [], open: 1 } };

const both = (id: string, k: K, facts = FACTS, vh?: { desk?: number; phone?: number }) => {
  open(k, facts); app(`${id}-phone`, "phone", "/friends/colin/spares", tab, { vh: vh?.phone ?? 844 });
  open(k, facts); app(`${id}-desk`, "desk", "/friends/colin/spares", tab, { vh: vh?.desk ?? 900 });
};

both("S1", "sai");                     // one deck, not on your wishlist (no kicker)
both("S2", "ghalta");                  // on your wishlist and one deck
both("S3", "rootha");                  // two decks
both("S4", "zada");                    // four decks: A, B and 2 more
both("S5", "miku");                    // wishlist only: no deck line (as today)

// T1: Trade on Max's row opens the trade sheet with Max in place, Sai first on his side, back to Friends' spares.
if (AFTER) {
  G.__SP = []; G.__SP_OPENED = null; G.__TF = {};
  const maxSpares = [line("sai", 1), line("zimone", 1), line("dina", 2)].map((l) => ({ ...l, deckNeed: l.oracleId === C.sai.id ? 1 : 0, deckNames: [] }));
  const sheet = () => (
    <>
      {tab()}
      <TradeSheet friend={max as any} open={{ kind: "new", first: C.sai.id }} held={false} theirSpares={maxSpares as any} yourSpares={MINE as any}
        offered={{}} promised={{}} asked={{}} prices={{ store: "manapool", cents: { [C.sai.id]: 189, [C.lath.id]: 240 }, dated: null } as any}
        back={{ label: tradeCopy.sheet.back, aria: tradeCopy.sheet.backAria, onBack: () => {} }} onClose={() => {}} onOpen={() => {}} />
    </>
  );
  app("T1-phone", "phone", "/friends/colin/spares", sheet, { vh: 844 });
  app("T1-desk", "desk", "/friends/colin/spares", sheet, { vh: 900 });
}
done();
