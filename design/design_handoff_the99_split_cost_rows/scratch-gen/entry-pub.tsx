import { createRoot } from "react-dom/client";
import cards from "./sc-cards.json";
import { PublicCardPage } from "@/components/public/card-page";
const FIX = (window as any).FIX;
const c = (cards as any[]).find((x) => x.key === FIX.key);
const names = c.name.split(" // ");
const types = c.type.split(" // ");
const card: any = {
  oracleId: "o-" + c.key, name: c.name, slug: c.key, manaCost: c.cost, cmc: 4, colorIdentity: c.ci, typeLine: c.type,
  oracleText: c.oracle, keywords: [], commanderLegal: true, outOn: null, rarity: c.rarity ?? "rare", gameChanger: false,
  imageUri: "/art/" + c.key + ".jpg", scryfallId: c.set + "-" + c.cn, artCropUri: null, backImageUri: null, layout: c.layout,
  flavorText: null, artist: null,
  faces: names.length > 1 ? names.map((n: string, i: number) => ({ name: n, typeLine: types[i] ?? types[0] })) : [{ name: c.name, typeLine: c.type }],
  bracket: { massLandDenial: false, massLandDenialSources: [], extraTurn: false, extraTurnSources: [], tutor: false },
  printings: [{ scryfallId: c.set + "-" + c.cn, setCode: c.set, collectorNumber: c.cn, imageUriSmall: null }], printingsCapped: false, commanderSlug: null,
};
createRoot(document.getElementById("root")!).render(<PublicCardPage card={card} commanderLinks={false} />);
