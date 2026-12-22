import * as React from "react";
import { createRoot } from "react-dom/client";
import { FriendHead } from "@/components/social/friend-head";
import { FriendStrip } from "@/components/social/friend-strip";
import { FriendBackProvider } from "@/components/social/friend-back";
import { CardDetailProvider } from "@/components/cards/card-detail-provider";
import { TradeSheet } from "@/components/social/trade-sheet";
import { sortSpares, withDecks } from "@/lib/social/spare-browse";
import { named } from "@/lib/person-name/mint";
import cards from "./cards.json";
const G = window as any, FIX = G.FIX;
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const D = "Dinosaurs", F = "Food Fight", S = "Scrappy Survivors", B = "Goblins";
const NEED: Record<string, string[]> = {
  "Bellowing Aegisaur": [D], "Earthshaker Dreadmaw": [D], "Ripjaw Raptor": [D], "Regisaur Alpha": [D], "Thrashing Brontodon": [D], "Beast Within": [D, F],
  "Bake into a Pie": [F], "Bitter Triumph": [F], "Dubious Delicacy": [F], "Gilded Goose": [F], "Trail of Crumbs": [F], "Savvy Hunter": [F],
  "Blackblade Reforged": [S], "Puresteel Paladin": [S], "Sram, Senior Edificer": [S], "Swiftfoot Boots": [B, S],
  "Big Score": [B], "Goblin Matron": [B], "Faithless Looting": [B],
};
const HAND = ["Night's Whisper", "Arcane Signet", "Wayfarer's Bauble", "Regisaur Alpha"];
const SP: Record<string, number> = { "Dubious Delicacy": 4, "Earthshaker Dreadmaw": 3, "Beast Within": 2, "Arcane Signet": 5 };
const id = (name: string) => uuid((cards as any[]).findIndex((c) => c.name === name) + 1);
const base = (c: any) => ({ oracleId: id(c.name), name: c.name, imageUri: `http://app.local/art/s-${(cards as any[]).indexOf(c)}.jpg`, typeLine: c.type, colorIdentity: c.ci, spare: SP[c.name] ?? 1, committed: 0, committedToReader: 0 });
const THEIRS = (cards as any[]).slice(0, 30).map((c, i) => ({ ...base(c), onWishlist: HAND.includes(c.name) || (i % 3 === 0 && !!NEED[c.name]),
  ...(HAND.includes(c.name) ? { wish: { source: "hand", addedAt: "2026-12-10T00:00:00Z", deckIds: [] } } : i % 3 === 0 && NEED[c.name] ? { wish: { source: "deck", addedAt: "2026-12-08T00:00:00Z", deckIds: [] } } : {}) }));
const ref = (n: string) => ({ id: n.toLowerCase().replace(/ /g, "-"), name: n });
const byCard = Object.fromEntries(Object.entries(NEED).map(([n, d]) => [id(n), [...d].sort().map(ref)]));
const theirSpares = sortSpares(withDecks(THEIRS as any, { byCard, decks: [D, F, B, S].sort().map(ref) }), "wanted");
const mineNames = ["Mulldrifter", "Skullclamp", "Eternal Witness"];
const yours = (cards as any[]).slice(22).map((c) => ({ ...base(c), onWishlist: mineNames.includes(c.name) }));
const colin: any = { publicId: "colin", displayName: named("Colin"), commander: { oracleId: "c", name: "Ghalta, Primal Hunger", artCropUri: "http://app.local/art/face-ghalta.jpg" }, since: new Date("2026-10-17") };
const cents = Object.fromEntries((cards as any[]).map((c) => [id(c.name), c.cents]));
createRoot(document.getElementById("root")!).render(
  <main className="w-full px-[14px] pt-[18px] md:px-[34px] md:pt-[28px]">
    <FriendBackProvider>
      <FriendHead friend={colin} nowMs={Date.UTC(2026, 11, 22)} />
      <FriendStrip publicId="colin" counts={{ decks: 12, wishlist: 31, spares: 30 }} tradeWaits={false} />
      <CardDetailProvider onWishlistWrite={() => {}}>
        <TradeSheet friend={colin} open={FIX.open ?? { kind: "new" }} held={false} theirSpares={theirSpares} yourSpares={yours as any} offered={{}} promised={{}} asked={{}}
          prices={{ store: "manapool", cents, dated: null } as any} onClose={() => {}} onOpen={() => {}} />
      </CardDetailProvider>
    </FriendBackProvider>
  </main>);
