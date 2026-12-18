import * as React from "react";
import { createRoot } from "react-dom/client";
import { PublicDeckPage } from "@/components/public/deck-page";
import { PublicNotFound } from "@/components/public/not-found";
import { deckAt } from "./fx/fxz";
// @ts-ignore
import ART from "./fx/art.txt";

const FIX: any = (window as any).FIX;
const G = globalThis as any;
G.__WIDE = (FIX.w ?? 390) >= 768; G.__PATH = "/d/k7Qx2mPa9vRt";
const have = new Set(String(ART).trim().split("\n"));
const artOk = (u: string | null) => (u && have.has(u.split("/").pop()!.replace(/\.jpg$/, "")) ? u : null);
if (FIX.ls) for (const [k, v] of Object.entries(FIX.ls)) localStorage.setItem(k, v as string);
const d = deckAt(99);
let cards = d.cards.map((c: any) => ({ ...c, imageUri: artOk(c.imageUri), artCropUri: null, slug: c.oracleId }));
if (FIX.artOnly) {
  const keep = cards.filter((c: any) => (c.imageUri && c.name !== "Moonmist") || c.cardTypeGroup === "Lands");
  cards = keep;
}
const deck = {
  name: "Zimone's Prime Time",
  commanders: [{ ...d.commander, name: "Zimone, Infinite Analyst", imageUri: "http://app.local/art/c-zimone.jpg", slug: "zimone", commanderSlug: "zimone-all-questioning", quantity: 1 }],
  cards, colorIdentity: ["G", "U"], built: 99,
};
G.__act = { loadCardDetail: async () => null };
createRoot(document.getElementById("root")!).render(FIX.gone ? <PublicNotFound /> : <PublicDeckPage deck={deck as any} />);
