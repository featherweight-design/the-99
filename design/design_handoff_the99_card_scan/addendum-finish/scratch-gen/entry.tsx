import * as React from "react";
import { createRoot } from "react-dom/client";
import { AddLine } from "@/components/collection/add-line";
import { setFinish, summarize, type AddLineState } from "@/lib/collection/add-lines";
import { collectionEditCopy } from "@/lib/copy/collection-edit";
import { PRIMARY } from "@/components/ui/button";

const FIX: any = (window as any).FIX;
const phone = FIX.w < 768;
const copy = collectionEditCopy.add;
const art = (k: string) => `http://app.local/art/${k}.jpg`;
const P = (set: string, num: string, img: string, finishes: any[], owned: any = {}) => ({ scryfallId: set + num, setCode: set, setName: null, collectorNumber: num, releasedAt: null, imageUri: art(img), flavorName: null, finishes, owned });
const scan = (img: string, name: string) => ({ photo: art(img), guesses: [{ oracleId: "o-" + img, name, imageUri: art(img) }] });
const L = (id: string, name: string, img: string, p: any, finish: any, quantity: number, extra: any = {}): AddLineState => ({ id, oracleId: "o-" + img, name, imageUri: art(img), choices: [p], printing: p, finish, quantity, scan: scan(img, name), ...extra });

const GH = P("rix", "130", "ghalta", ["nonfoil", "foil"], { nonfoil: 1 });
const ZI = P("dsc", "4", "zimone", ["nonfoil", "foil"]);
const SAI = P("c21", "88", "sai", ["nonfoil"]);
const JACE = P("sld", "1414", "jace", ["foil"]);
const GISA = P("mkm", "201", "gisa", ["nonfoil", "foil"]);

const gh = (q: number, f = "nonfoil", extra: any = {}, id = "gh") => L(id, "Ghalta, Primal Hunger", "ghalta", GH, f, q, extra);
const zi = () => L("zi", "Zimone, Mystery Unraveler", "zimone", ZI, "nonfoil", 1);
const gisa = () => L("gi", "Gisa, the Hellraiser", "gisa", GISA, "nonfoil", 1);

let lines: AddLineState[] = [];
let ask: { id: string; f: any } | null = null;
const s = FIX.state;
const fin = (ls: AddLineState[], id: string, f: any, count?: number) => setFinish(ls, id, f, undefined, count).lines;
if (s === "single") lines = [gh(1), zi()];
else if (s === "same") lines = [gh(2), zi()];
else if (s === "ask") { lines = [gh(4), zi()]; ask = { id: "gh", f: "foil" }; }
else if (s === "diff") lines = fin([gh(4), zi()], "gh", "foil", 2);
else if (s === "diffcollapsed") { lines = fin([gh(4), zi()], "gh", "foil", 2); lines = [{ ...gisa(), printing: null }, ...lines]; }
else if (s === "nofoil") lines = [L("sai", "Sai, Master Thopterist", "sai", SAI, "nonfoil", 1), L("jace", "Jace, the Mind Sculptor", "jace", JACE, "foil", 1), zi()];
else if (s === "edit") lines = [gh(1, "foil"), zi()];
else if (s === "back") lines = fin(fin([gh(4), zi()], "gh", "foil", 2), "gh~foil", "nonfoil");

const stats = summarize(lines);
const choosing = lines.find((l) => l.printing === null) ?? null;

function Sheet() {
  return (
    <div role="dialog" className="fixed inset-0 z-50 flex flex-col border-0 border-solid border-[color:var(--border-strong)] bg-[color:var(--surface)] md:inset-y-0 md:left-auto md:right-0 md:w-[480px] md:border-l md:shadow-[-24px_0_60px_rgba(0,0,0,0.45)]">
      <div className="flex items-center gap-[12px] px-[18px] pb-[12px] pt-[16px] md:px-[22px] md:pb-[14px] md:pt-[20px]">
        <h2 className="m-0 flex-1 font-display text-[19px] font-bold md:text-[21px]">{copy.title}</h2>
        <button type="button" className="flex h-[44px] w-[44px] items-center justify-center rounded-[10px] bg-[color:var(--elevated)] text-[color:var(--fg-muted)] md:h-[34px] md:w-[34px] md:rounded-[8px]">{"✕"}</button>
      </div>
      <div className="flex items-center gap-[8px] px-[18px] md:px-[22px]">
        <div className="flex h-[48px] min-w-0 flex-1 items-center gap-[8px] rounded-[8px] border border-solid border-[color:var(--border)] bg-[color:var(--surface-sunken)] px-[12px] text-[16px] text-[color:var(--fg-faint)] md:h-[46px] md:text-[14px]">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>{copy.searchPlaceholder}
        </div>
        <button type="button" className="inline-flex h-[48px] flex-none items-center gap-[8px] rounded-[8px] border border-solid border-[color:var(--border)] bg-[color:var(--surface-sunken)] px-[14px] text-[15px] font-medium text-[color:var(--fg)] md:h-[46px] md:text-[14px]">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
          {collectionEditCopy.scan.press}
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-[18px] pb-[12px] pt-[12px] md:px-[22px]">
        <div className="flex items-baseline gap-[10px] pb-[6px] pt-[6px]">
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[color:var(--fg-faint)]">{copy.listHeading(lines.length)}</span>
          <span className="ml-auto hidden text-[10px] text-[color:var(--fg-locked)] md:inline">{copy.newestFirst}</span>
        </div>
        <ul className="m-0 flex list-none flex-col gap-[8px] p-0">
          {lines.flatMap((l) => [
            <AddLine key={l.id} line={l} picking={l === choosing} collapsed={choosing !== null && choosing.id !== l.id} pulse={null} phone={phone} initialAsk={ask?.id === l.id ? ask.f : undefined} disabled={false}
              fix={l.scan && !choosing ? { open: false, onToggle() {}, onSwap() {}, onSearch() {} } : undefined}
              onOpenPicker={() => {}} onChoose={() => {}} onFinish={() => {}} onQuantity={() => {}} onRemove={() => {}} />,
          ])}
        </ul>
      </div>
      <div className="flex items-center gap-[12px] border-0 border-t border-solid border-[color:var(--border-strong)] bg-[color:var(--surface-rail)] px-[18px] pb-[16px] pt-[12px] md:px-[22px] md:pb-[18px] md:pt-[14px]">
        <span className="flex-1 text-[12px] text-[color:var(--fg-muted)]">{choosing ? copy.needsPrinting(choosing.name) : copy.summary(stats.lines, stats.copies)}</span>
        <button type="button" aria-disabled={choosing ? true : undefined} className={`h-[46px] rounded-[10px] px-[22px] text-[15px] font-semibold aria-disabled:opacity-40 md:h-[40px] md:rounded-[8px] md:text-[14px] ${PRIMARY}`}>{copy.save(stats.copies)}</button>
      </div>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<div className="min-h-screen bg-[color:var(--bg)]"><Sheet /></div>);
