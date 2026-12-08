if (!(crypto as any).randomUUID) (crypto as any).randomUUID = () => "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c: any) => (+c ^ (Math.random() * 16) >> (+c / 4)).toString(16));
import * as React from "react";
import { createRoot } from "react-dom/client";
import { NavRail, MobileHeader, TabBar } from "@/components/shell/nav";
import { CollectionPlaceHead } from "@/components/collection/collection-place-head";
import { CollectionBrowser } from "@/components/collection/browser";
import { CollectionEditToast } from "@/components/collection/edit-toast";
import { ZoneProvider } from "@/components/zone-context";
import { CardDetailProvider } from "@/components/cards/card-detail-provider";
import type { BrowseListCard } from "@/lib/collection/browse";
import { CardFan } from "@/components/marks";
import { CollectionEmptyDoors } from "@/components/collection/collection-empty-doors";
import { EmptyState, EmptyStateBody, EmptyStateTitle } from "@/components/ui/empty-state";
import { collectionPlaceCopy } from "@/lib/copy/collection-browse";
import { collectionEditCopy } from "@/lib/copy/collection-edit";
import { exportCsv, EXPORT_HEADERS, type ExportRow } from "@/lib/collection/export-csv";


const FIX: any = (window as any).FIX;
const S: string = FIX.state ?? "rest";
const W = (FIX.w as number) ?? 390;
const phone = W < 768;
const art = (k: string) => `http://app.local/art/${k}.jpg`;
const realFetch = window.fetch;
(window as any).fetch = (u: any, i: any) => {
  if (String(u).includes("/api/collection/export")) {
    if (S.includes("busy") || S.includes("slow")) return new Promise(() => {});
    if (S.includes("refused")) return Promise.resolve(new Response("", { status: 500 }));
    return Promise.resolve(new Response("Type,Name\n", { status: 200 }));
  }
  return realFetch(u, i);
};
HTMLAnchorElement.prototype.click = function () {};

const C = (name: string, typeLine: string, ci: string[], img: string | null, set: string, q = 1, rarity: BrowseListCard["rarity"] = "rare"): BrowseListCard => ({
  oracleId: "c-" + name.toLowerCase().replace(/\W+/g, "-"), name, typeLine, manaCost: null, rarity, colorIdentity: ci, imageUri: img ? art(img) : null, printedName: null, quantity: q, setCounts: [[set, q]], primarySetCode: set,
} as any);
const TK = (name: string, typeLine: string, colors: string[], img: string | null, set: string, q: number): BrowseListCard => ({ ...C(name, typeLine, colors, img, set, q, "common"), oracleId: "t-" + name.toLowerCase(), kind: "token" } as any);
const CARDS = [
  C("Ashling, Flame Dancer", "Legendary Creature — Elemental Sorcerer", ["R"], "ashling", "MH3", 1, "mythic"),
  C("Dina, Soul Steeper", "Legendary Creature — Dryad Druid", ["B", "G"], "dina", "STX", 1, "uncommon"),
  C("Ghalta, Primal Hunger", "Legendary Creature — Dinosaur", ["G"], "ghalta", "RIX", 2),
  C("Giada, Font of Hope", "Legendary Creature — Angel", ["W"], "giada", "SNC", 1),
  C("Gisa, the Hellraiser", "Legendary Creature — Human Warlock", ["B"], "gisa", "MOC", 1, "mythic"),
  C("Jace, the Mind Sculptor", "Legendary Planeswalker — Jace", ["U"], "jace", "A25", 1, "mythic"),
  C("Killian, Ink Duelist", "Legendary Creature — Human Warlock", ["W", "B"], "killian", "STX", 1, "uncommon"),
  C("Lathliss, Dragon Queen", "Legendary Creature — Dragon", ["R"], "lathliss", "M19", 1),
  C("Quintorius, Field Historian", "Legendary Creature — Elephant Cleric", ["R", "W"], "quintorius", "STX", 1, "uncommon"),
  C("Rootha, Mercurial Artist", "Legendary Creature — Human Shaman", ["U", "R"], "rootha", "STX", 1, "uncommon"),
  C("Sai, Master Thopterist", "Legendary Creature — Human Artificer", ["U"], "sai", "M19", 1),
  C("Zada, Hedron Grinder", "Legendary Creature — Goblin Ally", ["R"], "zada", "BFZ", 1),
  C("Zimone, Mystery Unraveler", "Legendary Creature — Human Wizard", ["G", "U"], "zimone", "DSK", 1, "mythic"),
];
const TOKS = [
  TK("Elemental", "Token Creature — Elemental", ["R"], "t-elemental", "SLD", 2),
  TK("Goblin", "Token Creature — Goblin", ["R"], "t-goblin", "FRC", 1),
  TK("Thopter", "Token Artifact Creature — Thopter", [], "t-thopter", "FRA", 4),
  TK("Treasure", "Token Artifact — Treasure", [], "t-treasure", "SLD", 3),
];

function CardsPage() {
  const empty = S === "empty";
  const rows = empty ? [] : [...CARDS, ...TOKS].sort((a, b) => a.name.localeCompare(b.name));
  React.useEffect(() => {
    (globalThis as any).__act = {
      refreshCollectionHeader: async () => (S === "empty" ? { stats: { totalCards: 0, uniqueCards: 0, tokens: 0 }, lastUpdatedLabel: null, historyHasEntries: false } : { stats: { totalCards: 14, uniqueCards: 13, tokens: 10 }, lastUpdatedLabel: "today", historyHasEntries: true }),
    };
  }, []);
  const fetchCard = React.useCallback(async (id: string) => ({ ...rows.find((x) => x.oracleId === id)!, oracleText: null, keywords: [], cmc: 0, printings: [], setCodes: [], preferredPrinting: null, availability: null } as any), []);
  const stats = empty ? { totalCards: 0, uniqueCards: 0, tokens: 0 } : { totalCards: 14, uniqueCards: 13, tokens: 10 };
  return (
    <div className="flex min-h-dvh flex-1">
      <NavRail locked={false} theme={"amonkhet" as any} credits={null} face={null as any} />
      <div className="flex min-w-0 flex-1 flex-col pb-[var(--tabbar-h)] md:pb-0">
        <MobileHeader theme={"amonkhet" as any} installed={false} credits={null} face={null as any} />
        <main className="flex min-w-0 flex-1 flex-col">
          <CollectionPlaceHead stats={stats as any} lastUpdatedLabel={empty ? null : "today"} editEnabled historyHasEntries={!empty} preconPick scan wishlistEnabled />
          {empty ? (
            <section className="flex flex-col">
              <EmptyState className="md:p-[48px]">
                <CardFan variant="mobile" className="mb-[22px] md:hidden" />
                <CardFan variant="desktop" className="mb-[26px] hidden md:block" />
                <EmptyStateTitle level={2} className="text-[28px]">{collectionPlaceCopy.emptyTitle}</EmptyStateTitle>
                <EmptyStateBody className="mt-3 max-w-[420px] text-[16px]">{collectionEditCopy.ways.emptyBody}</EmptyStateBody>
                <CollectionEmptyDoors ways={{ precons: true }} scan />
              </EmptyState>
            </section>
          ) : (
          <ZoneProvider zone="America/Denver">
            <CardDetailProvider fetchCard={fetchCard} collectionEdit>
              <section className="flex flex-col">
                <CollectionBrowser cards={rows} ownedSets={[]} availabilityOk viewHint={{ stored: FIX.view ?? (phone ? "rows" : "grid"), wide: !phone, sort: null } as any} />
              </section>
            </CardDetailProvider>
          </ZoneProvider>
          )}
          <CollectionEditToast />
        </main>
      </div>
      <TabBar locked={false} />
    </div>
  );
}



const ROWS: ExportRow[] = [
  { type: "Card", name: "Ghalta, Primal Hunger", setCode: "rix", collectorNumber: "130", quantity: 1, finish: "foil", condition: "Near Mint", scryfallId: "6b5b3b1e-…" },
  { type: "Card", name: "Sol Ring", setCode: "c21", collectorNumber: "263", quantity: 4, finish: "nonfoil", condition: "Near Mint", scryfallId: "1b59533a-…" },
  { type: "Card", name: "Sol Ring", setCode: "cmm", collectorNumber: "410", quantity: 1, finish: "etched", condition: null, scryfallId: "f6f3a1c2-…" },
  { type: "Card", name: "Zimone, Infinite Analyst", setCode: "dsc", collectorNumber: "4", quantity: 1, finish: "nonfoil", condition: null, scryfallId: "a1d0c4e2-…" },
  { type: "Card", name: "Arcane Signet", setCode: "m3c", collectorNumber: "283", quantity: 2, finish: "nonfoil", condition: "Lightly Played", scryfallId: "c3e1f7a9-…" },
  { type: "Token", name: "Treasure", setCode: "tlci", collectorNumber: "20", quantity: 7, finish: "nonfoil", condition: null, scryfallId: "9e1b4c0d-…" },
  { type: "Token", name: "Treasure", setCode: "tc21", collectorNumber: "36", quantity: 3, finish: "nonfoil", condition: null, scryfallId: "2f0a8d61-…" },
  { type: "Token", name: "Elf Warrior", setCode: "tdsc", collectorNumber: "11", quantity: 4, finish: "nonfoil", condition: null, scryfallId: "b7d2e9c4-…" },
  { type: "Token", name: "Zombie", setCode: "tm3c", collectorNumber: "8", quantity: 12, finish: "nonfoil", condition: null, scryfallId: "4c8e0a37-…" },
];

function Sheet() {
  const csv = exportCsv(ROWS).replace(/^﻿/, "");
  const lines = csv.trim().split(/\r\n/).map((l) => (l.match(/("([^"]|"")*"|[^,]*)(,|$)/g) ?? []).map((c) => c.replace(/,$/, "").replace(/^"|"$/g, "").replace(/""/g, '"')).slice(0, 8));
  const hand = S === "file-hand";
  const cols = "ABCDEFGH";
  return (
    <div style={{ background: "#e9ebee", minHeight: "100vh", padding: 24, fontFamily: "Arial, Helvetica, sans-serif" }}>
      <div style={{ background: "#fff", border: "1px solid #c7ccd1", borderRadius: 6, overflow: "hidden", boxShadow: "0 1px 3px rgba(0,0,0,.08)" }}>
        <div style={{ padding: "8px 12px", fontSize: 13, color: "#3c4043", borderBottom: "1px solid #dadce0", background: "#f8f9fa" }}>the-99-collection-2026-12-08.csv</div>
        <table style={{ borderCollapse: "collapse", fontSize: 13, color: "#202124", width: "100%" }}>
          <thead><tr><th style={hd}></th>{EXPORT_HEADERS.map((_, i) => <th key={i} style={hd}>{cols[i]}</th>)}</tr></thead>
          <tbody>
            {lines.map((r, i) => {
              const tok = r[0] === "Token"; const mark = hand && r[1] === "Zombie";
              return (
                <tr key={i}>
                  <td style={{ ...hd, width: 32 }}>{i + 1}</td>
                  {r.map((c, j) => (
                    <td key={j} style={{ border: "1px solid #e1e3e6", padding: "5px 8px", whiteSpace: "nowrap", fontWeight: i === 0 ? 700 : 400, background: mark && j === 4 ? "#fff4c2" : i === 0 ? "#f1f3f4" : tok && j === 0 ? "#f3effa" : "#fff", textAlign: j === 4 && i > 0 ? "right" : "left" }}>{c}</td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
const hd: React.CSSProperties = { border: "1px solid #dadce0", background: "#f8f9fa", color: "#5f6368", fontWeight: 400, fontSize: 11, padding: "3px 6px", textAlign: "center" };


createRoot(document.getElementById("root")!).render(S.startsWith("file") ? <Sheet /> : <CardsPage />);
