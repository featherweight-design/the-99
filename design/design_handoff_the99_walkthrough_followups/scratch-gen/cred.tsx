import { G, both, done } from "./fx";
import { CreditsView } from "../src/components/credits/credits-view";
import { buildCreditsModel } from "../src/lib/payments/page-model";
import { packOffers } from "../src/lib/copy/credits-page";
const r: any = buildCreditsModel({ switchOn: true, allowance: { used: 2, limit: 5, nextAt: new Date("2026-12-03T02:01:00Z") } as any, history: [], offers: packOffers(), now: new Date("2026-12-02T16:00:00Z") } as any);
let sheet: any = null; try { sheet = require("../src/components/credits/what-uses-credits-sheet").WhatUsesCreditsSheet; } catch {}
const page = () => <>{<CreditsView suggestedV2 model={r.model} ret={null} />}{sheet ? (G.__CREDOPEN ? sheet({ onClose: () => {}, suggestedTwo: true, upgradeUnits: 2 }) : null) : null}</>;
both("CRED", "/credits", page, { d: { vh: 1000 }, p: { vh: 1300 } });
G.__CREDOPEN = true;
both("CREDS", "/credits", page, { d: { vh: 1000 }, p: { vh: 1000 } });
G.__CREDOPEN = undefined;
done();
