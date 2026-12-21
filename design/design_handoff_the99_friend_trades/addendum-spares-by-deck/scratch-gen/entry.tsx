import * as React from "react";
import { createRoot } from "react-dom/client";
import { FriendHead } from "@/components/social/friend-head";
import { FriendStrip, FriendTabsScope } from "@/components/social/friend-strip";
import { FriendBackProvider } from "@/components/social/friend-back";
import { FriendSparesTab } from "@/components/social/friend-spares-tab";
import { parseSpareParams } from "@/lib/social/spare-browse";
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
const NOWISH: string[] = [];
const HAND = ["Night's Whisper", "Arcane Signet", "Wayfarer's Bauble", "Regisaur Alpha"];
const SP: Record<string, number> = { "Dubious Delicacy": 4, "Earthshaker Dreadmaw": 3, "Beast Within": 2, "Arcane Signet": 5 };
const lines = (cards as any[]).map((c, i) => ({ oracleId: uuid(i + 1), name: c.name, imageUri: `http://app.local/art/s-${i}.jpg`, typeLine: c.type, colorIdentity: c.ci, spare: SP[c.name] ?? 1, committed: 0, committedToReader: 0, onWishlist: !NOWISH.includes(c.name), wish: NOWISH.includes(c.name) ? undefined : { source: HAND.includes(c.name) ? "hand" : "deck", addedAt: new Date(Date.UTC(2026, 11, 20) - ((i * 7) % 22) * 864e5).toISOString() } }));
const filler = Array.from({ length: FIX.pad ?? 0 }, (_, i) => ({ ...lines[0], oracleId: uuid(1000 + i), name: "Zz " + i, onWishlist: false }));
const deckNames = Object.fromEntries(lines.filter((l) => NEED[l.name]).map((l) => [l.oracleId, [...NEED[l.name]].sort()]));
const deckRefs = Object.fromEntries(Object.entries(deckNames).map(([k, v]) => [k, v.map((name) => ({ id: name.toLowerCase().replace(" ", "-"), name }))]));
const deckNeed = Object.fromEntries(Object.entries(deckNames).map(([k, v]) => [k, v.length]));
const colin: any = { publicId: "colin", displayName: named("Colin"), commander: { oracleId: "c", name: "Ghalta, Primal Hunger", artCropUri: "http://app.local/art/face-ghalta.jpg" }, since: new Date("2026-10-17") };
const NOW = new Date("2026-12-21T18:00:00Z");
const bel = lines.find((l) => l.name === "Bellowing Aegisaur")!.oracleId;
G.fetch = async (u: string) => ({ ok: true, json: async () => u.startsWith("/api/spare-requests") ? { asks: [], trades: [{ oracleId: bel, friendPublicId: "colin", tradeId: "t", state: "accepted" }] } : { spares: lines.map((l) => ({ oracleId: l.oracleId, friend: { ...colin, pods: [named("The Bros")] }, spare: l.spare })) } });
const mine = ["Angel of the Ruins", "Biomechan Engineer", "Hemosymbic Mite"].map((name, i) => ({ ...lines[0], oracleId: uuid(500 + i), name, onWishlist: true }));
createRoot(document.getElementById("root")!).render(
  <div className="w-full px-[14px] pt-[18px] pb-[30px] md:px-[34px] md:pt-[28px] md:pb-[34px]">
    <FriendBackProvider>
      <FriendHead friend={colin} nowMs={NOW.getTime()} />
      <FriendStrip publicId="colin" counts={{ decks: 12, wishlist: 31, spares: 1836 }} tradeWaits={false} />
      <FriendTabsScope publicId="colin">
        <FriendSparesTab name={colin.displayName} initial={parseSpareParams(new URLSearchParams(FIX.q))} deckNeed={deckNeed} deckNames={deckNames} deckRefs={deckRefs}
          spares={{ lines: [...lines, ...filler], friend: { ...colin, pods: [named("The Bros")] }, pods: [named("The Bros")], direct: false, wishlist: true } as any}
          share={{ friend: colin, myAskAt: null, nowMs: NOW.getTime() }}
          asks={{ friend: colin, spare: null, goneName: null, prices: {}, newestAsOf: NOW, trades: { friend: colin, rows: [], held: false, yours: mine, offered: {}, promised: {}, asked: {}, prices: { store: "manapool", cents: {}, dated: null }, landing: null, now: NOW } } as any} />
      </FriendTabsScope>
    </FriendBackProvider>
  </div>);
