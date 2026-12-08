import * as React from "react";
import { createRoot } from "react-dom/client";
import { PrimaryButton, GhostButton } from "@/components/ui/button";
import * as B from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { OptInCheckbox } from "@/components/ui/opt-in-checkbox";
import { FolderCreateDialog } from "@/components/decks/folder-create-dialog";

const FIX: any = (window as any).FIX;
const W = (FIX.w as number) ?? 390;
const phone = W < 768;
const TEXT_FILL = (B as any).UNAVAILABLE_TEXT ?? "";
const TONED = (B as any).UNAVAILABLE_TONED ?? (B as any).UNAVAILABLE_FILLED ?? "";
const waiting = { "aria-busy": true, "aria-disabled": true } as const;

function Lab({ children }: { children: React.ReactNode }) {
  return <span className="font-mono text-[10.5px] uppercase tracking-[.08em] text-[color:var(--fg-faint)]">{children}</span>;
}
function Cell({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="flex min-w-0 flex-col gap-[8px]"><Lab>{label}</Lab><div className="flex items-center">{children}</div></div>;
}
const size = phone ? "h-[46px] w-full rounded-[10px] text-[15px] font-medium" : "h-[36px] rounded-[8px] px-[16px] text-[13px]";

function Row({ name, rest, off, wait }: { name: string; rest: React.ReactNode; off: React.ReactNode; wait?: React.ReactNode }) {
  return (
    <div data-row={name} className="flex flex-col gap-[10px] py-[14px] [border-top:1px_solid_var(--border)] first:[border-top:0]">
      <b className="font-sans text-[13.5px] font-semibold text-[color:var(--fg)]">{name}</b>
      <div className={phone ? "grid grid-cols-1 gap-[12px]" : "grid grid-cols-3 gap-[24px]"}>
        <Cell label="Ready">{rest}</Cell>
        <Cell label="Unavailable">{off}</Cell>
        {wait ? <Cell label="Waiting">{wait}</Cell> : <div />}
      </div>
    </div>
  );
}

function Specimen() {
  const [a, setA] = React.useState(true);
  const accent = "bg-[color:var(--accent)] text-[color:var(--bg)] hover:bg-[color:var(--accent-hover)] " + TONED;
  return (
    <div data-specimen className={"flex flex-col rounded-[14px] bg-[color:var(--surface)] [border:1px_solid_var(--border)] " + (phone ? "px-[18px] py-[6px]" : "px-[28px] py-[10px]")}>
      <Row name="Primary button" rest={<PrimaryButton className={size}>Save changes</PrimaryButton>} off={<PrimaryButton disabled className={size}>Save changes</PrimaryButton>} wait={<PrimaryButton {...waiting} className={size}>Save changes</PrimaryButton>} />
      <Row name="Secondary button" rest={<GhostButton className={size}>Clear filters</GhostButton>} off={<GhostButton disabled className={size}>Clear filters</GhostButton>} wait={<GhostButton {...waiting} className={size}>Clear filters</GhostButton>} />
      <Row name="Accent button" rest={<button type="button" className={"font-sans font-semibold cursor-pointer " + size + " " + accent}>Subscribe · $5/mo</button>} off={<button type="button" disabled className={"font-sans font-semibold " + size + " " + accent}>Subscribe · $5/mo</button>} wait={<button type="button" {...waiting} className={"font-sans font-semibold " + size + " " + accent}>Subscribe · $5/mo</button>} />
      <Row name="Text press" rest={<button type="button" className={"min-h-[32px] border-0 bg-transparent p-0 text-[13.5px] font-medium text-[color:var(--accent-text)] underline underline-offset-[3px] " + TEXT_FILL}>Open History</button>} off={<button type="button" disabled className={"min-h-[32px] border-0 bg-transparent p-0 text-[13.5px] font-medium text-[color:var(--accent-text)] underline underline-offset-[3px] " + TEXT_FILL}>Open History</button>} />
      <Row name="Checkbox" rest={<OptInCheckbox checked={a} onChange={setA}>I own these cards</OptInCheckbox>} off={<div className="flex flex-col gap-[10px]"><OptInCheckbox checked disabled onChange={() => {}}>I own these cards</OptInCheckbox><OptInCheckbox checked={false} disabled onChange={() => {}}>Add them to my wishlist</OptInCheckbox></div>} wait={<label className="flex items-start gap-[10px] text-[13px] text-[color:var(--fg-body)]"><Checkbox checked busy onChange={() => {}} className="mt-[2px]" /><span>Share with this pod</span></label>} />
    </div>
  );
}

function App() {
  if (FIX.kind === "dialog") return <div className="min-h-screen bg-[color:var(--bg)]"><FolderCreateDialog onCreate={async () => null} onDismiss={() => {}} /></div>;
  return <div className={"min-h-screen bg-[color:var(--bg)] " + (phone ? "p-[16px]" : "p-[40px]")}><Specimen /></div>;
}
createRoot(document.getElementById("root")!).render(<App />);
