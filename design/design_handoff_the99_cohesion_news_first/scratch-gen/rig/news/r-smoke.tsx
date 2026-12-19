import { app } from "./rig";
import { Landing } from "../src/components/landing/landing";
const FULL = { commanders: 3469, commandersWithProse: 3379, precons: 206, combos: 114223, cards: 35986 };
const CLAIMS: any = { welcome: { units: 15, days: 30 }, buying: { pack: { units: 40, priceCents: 500 }, plan: { units: 50, priceCents: 500 } }, suggestedTwo: true, upgrade: null, publicPages: true };
app("L-desk", "desk", "/", () => <Landing stats={FULL} commanders={[]} launchAction={async () => ({ ok: true }) as any} precon={null} claims={CLAIMS} />, { bare: true, vh: 1400 });
app("L-phone", "phone", "/", () => <Landing stats={FULL} commanders={[]} launchAction={async () => ({ ok: true }) as any} precon={null} claims={CLAIMS} />, { bare: true, vh: 1600 });
