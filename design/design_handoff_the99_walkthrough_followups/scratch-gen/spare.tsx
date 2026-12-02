import { G, both, done, img } from "./fx";
import { SettingsView } from "../src/components/settings/settings-view";
import { SparesSection } from "../src/components/settings/spares-section";
import { named } from "../src/lib/person-name/mint";
const lc = (name: string, typeLine: string, manaCost: string, rarity: string, set: string, q: number, ci: string[]): any => ({
  oracleId: "o-" + name, name, quantity: q, colorIdentity: ci, typeLine, manaCost, imageUri: img(name), printedName: null,
  setCounts: [[set, q]], primarySetCode: set, rarity, facts: [] });
const KEPT = [lc("Sol Ring", "Artifact", "{1}", "uncommon", "C21", 4, []), lc("Skullclamp", "Artifact — Equipment", "{1}", "uncommon", "DST", 2, []),
  lc("Blasphemous Act", "Sorcery", "{8}{R}", "rare", "ISD", 3, ["R"]), lc("Shared Animosity", "Enchantment", "{2}{R}", "rare", "MOR", 2, ["R"])];
const f = (n: string, direct: boolean, pods: string[] = []): any => ({ publicId: "p-" + n, displayName: named(n), commander: null, direct, pods: pods.map(named) });
const WHO: any = { asks: [{ ...f("Chris", false), days: 2 }], direct: [f("Colin", true), f("Peter", true)], throughPods: [f("Max", false, ["Tuesday pod"])], pods: [named("Tuesday pod")] };
const page = () => <SettingsView><SparesSection spareMin={2} whoSees={WHO} kept={KEPT} /></SettingsView>;
both("SPR", "/settings", page, { d: { vh: 1400 }, p: { vh: 1900 } });
done();
