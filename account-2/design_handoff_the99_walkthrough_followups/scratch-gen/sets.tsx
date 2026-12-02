import { G, app, both, done, NEW } from "./fx";
import Link from "next/link";
import { readFileSync } from "node:fs";
import { SetGridView } from "../src/components/sets/set-grid-view";
import { placeCells } from "../src/lib/sets/completion";
import { setPageCopy } from "../src/lib/copy/set-collections";
const M = JSON.parse(readFileSync("dz/dsk.json", "utf8"));
const printings = M.dsk.map((c: any) => ({ scryfallId: c.id, oracleId: c.oid, collectorNumber: c.n, name: c.name, imageUriSmall: `art/s-${c.n}.jpg`, imageUri: `art/s-${c.n}.jpg`,
  colorIdentity: c.ci, rarity: c.rarity, booster: true, isVariant: false }));
const ownedN = ["1", "2", "5", "7", "8", "10", "11", "12", "14", "16", "17", "19", "20", "22", "25", "28"];
const holdings = M.dsk.filter((c: any) => ownedN.includes(c.n)).map((c: any) => ({ oracleId: c.oid, collectorNumber: c.n, finish: "nonfoil" }));
const prices = M.dsk.map((c: any) => ({ scryfallId: c.id, cents: c.price ? Math.round(parseFloat(c.price) * 100) : null, foilCents: null, etchedCents: null, asOf: NEW.toISOString() }));
const page = () => (
  <main className="mx-auto w-full max-w-[1180px] px-[16px] pb-[40px] md:px-[34px]">
    <p className="pt-[16px] font-mono text-[11px]" style={{ color: "var(--fg-faint)" }}>
      <Link href="/collection/sets">{setPageCopy.breadcrumb("dsk")}</Link>
    </p>
    <SetGridView code="dsk" name="Duskmourn: House of Horror" iconSvgUri={null} releasedAt="2024-09-27" ownedFingerprint="" artGeneration={0}
      cells={placeCells(printings, holdings)} prices={prices} newestAsOf={NEW.toISOString()} baseSetSize={30} staleAsOf={null} />
  </main>
);
both("SET", "/collection/sets/dsk", page, { d: { vh: 1400 }, p: { vh: 1500 } });
G.__COSTOPEN = true;
app("SETO-phone", "phone", "/collection/sets/dsk", page, { vh: 900 });
app("SETM-phone", "phone", "/collection/sets/dsk", page, { vh: 900, js: "(()=>{const f=document.querySelector('[data-cost-fold]'); if(f){f.style.transition='none'; f.style.gridTemplateRows='0.45fr'; f.style.opacity='.45';} const c=document.querySelector('[data-set-cost-toggle] svg, [data-set-cost-toggle] [aria-hidden]:last-child'); })()" });
G.__COSTOPEN = undefined;
app("SETC-phone", "phone", "/collection/sets/dsk", page, { vh: 900 });
G.__SHEETOPEN = true;
app("SETF-phone", "phone", "/collection/sets/dsk", page, { vh: 844 });
G.__SHEETOPEN = undefined;
done();
