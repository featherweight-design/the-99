import * as React from "react";
import { createRoot } from "react-dom/client";
import type { BrowseCard } from "@/lib/collection/browse";
import { CardDetailProvider } from "@/components/cards/card-detail-provider";
import { CardDetailTrigger } from "@/components/cards/card-detail-context";
import { ZoneProvider } from "@/components/zone-context";
import CARDS_RAW from "./sc-cards.json";

if (!(crypto as any).randomUUID) (crypto as any).randomUUID = () => "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c: any) => (+c ^ (Math.random() * 16) >> (+c / 4)).toString(16));
const FIX: any = (window as any).FIX;
type Raw = { name: string; cost: string; type: string; ci: string[]; set: string; cn: string; key: string; oracle: string; layout: string; rarity: string };
const RAW = CARDS_RAW as Raw[];
const id = (r: Raw) => "c-" + r.key;
const art = (r: Raw) => `http://app.local/art/${r.key}.jpg`;
const SIBS = RAW.map((r) => ({ oracleId: id(r), name: r.name, imageUri: art(r), colorIdentity: r.ci }));

async function fetchCard(oid: string): Promise<BrowseCard | null> {
  const r = RAW.find((x) => id(x) === oid)!;
  return ({
    oracleId: oid, name: r.name, typeLine: r.type, manaCost: r.cost, rarity: r.rarity, colorIdentity: r.ci, imageUri: art(r), printedName: null,
    quantity: 1, setCounts: [[r.set, 1]], primarySetCode: r.set,
    oracleText: r.oracle, keywords: [], cmc: 5, layout: r.layout, backImageUri: null,
    availability: null, commanderLegal: true, hasDecks: true, fitsRead: true, prices: null,
    printings: [{ scryfallId: "p-" + oid, setCode: r.set, setName: "Set", collectorNumber: r.cn, releasedAt: "2025-04-11", quantity: 1, finishes: { nonfoil: 1 }, imageUri: art(r), hasOwnArt: true, printedName: null }],
    setCodes: [r.set], preferredPrinting: null,
  } as any) as BrowseCard;
}

function App() {
  return (
    <div className="flex min-h-screen flex-col" style={{ background: "var(--bg)" }}>
      <ZoneProvider zone="America/Chicago">
        <CardDetailProvider fetchCard={fetchCard} prefetchCard={fetchCard} collectionEdit>
          <div className="p-6 flex flex-col gap-2">
            {RAW.map((r) => (
              <CardDetailTrigger key={r.key} oracleId={id(r)} name={r.name} siblings={SIBS} imageUri={art(r)} testId={"t-" + r.key}>{r.name}</CardDetailTrigger>
            ))}
          </div>
        </CardDetailProvider>
      </ZoneProvider>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
