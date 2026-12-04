import { G, app, done, DECK, img, crop } from "./fx";
import { shellFor } from "./deckshell";
import { FULLDECK } from "./lb";
import { StartPreconDialog } from "../src/components/decks/precons/start-precon";

const Z = "Zimone, Mystery Unraveler";
const row: any = { fileName: "JumpScare_DSC", name: "Jump Scare!", setCode: "DSC", releaseDate: "2024-09-27", twinName: null,
  commanders: [{ oracleId: "zimone", name: Z, imageUri: img(Z), imageUriSmall: img(Z), colorIdentity: ["G", "U"] }],
  identity: ["G", "U"], owned: 61, of: 100, unmapped: 0, built: [] };
const dialog = () => <StartPreconDialog row={row} cards={100} body={99} illegal={[]} addRef={{ current: { id: null } }} onDismiss={() => {}} />;
const shellBehind = () => <div className="min-h-[900px]" />;
const freeze = "document.getAnimations().forEach((a) => { a.pause(); a.currentTime = 380; })";
for (const [id, p, f] of [["SI", false, false], ["SB", true, false], ["SM", true, false], ["SF", false, "start"]] as const) {
  G.__PENDING = p; G.__FAILED = f;
  for (const dev of ["desk", "phone"] as const) app(`${id}-${dev}`, dev, "/decks/precons/JumpScare_DSC", () => <>{shellBehind()}{dialog()}</>, { vh: dev === "desk" ? 860 : 844, js: id === "SM" ? freeze : undefined });
}
G.__PENDING = false; G.__FAILED = false;
const commander = { ...DECK.commander, oracleId: "zimone", name: Z, colorIdentity: ["G", "U"], typeLine: "Legendary Creature — Human Wizard", imageUri: img(Z), artCropUri: crop(Z) };
const deck = { ...FULLDECK, name: "Jump Scare!", commander, cards: FULLDECK.cards.map((c: any) => ({ ...c, imageUri: null, artCropUri: null })) };
const arrival = { name: "Jump Scare!", setCode: "DSC", cards: 100, unmapped: 0, owned: 61, of: 100 };
for (const dev of ["desk", "phone"] as const) app(`SL-${dev}`, dev, "/decks/d1", () => shellFor({ deck, preconArrival: arrival, commanderIdentity: ["G", "U"] }), { vh: dev === "desk" ? 860 : 844 });
done();
