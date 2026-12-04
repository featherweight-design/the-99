import * as React from "react";
import { createRoot } from "react-dom/client";
import { CollectionPlaceHead } from "@/components/collection/collection-place-head";
import { CollectionEmptyDoors } from "@/components/collection/collection-empty-doors";
import { EmptyState, EmptyStateBody, EmptyStateTitle } from "@/components/ui/empty-state";
import { collectionPlaceCopy } from "@/lib/copy/collection-browse";
import { collectionEditCopy } from "@/lib/copy/collection-edit";
import { ReplaceIcon } from "@/components/collection/replace-icon";

const FIX: any = (window as any).FIX;
const W = (FIX.w as number) ?? 390;

function TopBar() {
  // The phone app header as drawn by MobileHeader (wordmark left; search, ?, avatar right), static for the frame.
  const c = FIX.cand === "C";
  return (
    <header className="flex items-center justify-between bg-[color:var(--bg)] px-5 pt-5 pb-[14px]" style={{ borderBottom: "1px solid var(--border)" }}>
      <div className="flex items-end gap-[3px]">
        <span className="pb-1" style={{ fontFamily: "var(--font-mono)", fontSize: 9, letterSpacing: "0.4em", color: "var(--accent-text)" }}>THE</span>
        <span className="font-display text-[24px] font-bold leading-none text-[color:var(--fg)]">99</span>
      </div>
      <div className="flex items-center gap-[6px]">
        {c && (
          <span aria-label={collectionEditCopy.head.update} className="flex h-[44px] w-[44px] items-center justify-center rounded-[10px] text-[color:var(--accent-text)]" style={{ outline: "1.5px dashed var(--accent)", outlineOffset: -4 }}>
            <ReplaceIcon />
          </span>
        )}
        <span className="flex h-[44px] w-[44px] items-center justify-center text-[color:var(--fg-muted)]">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
        </span>
        <span className="flex h-[30px] w-[30px] items-center justify-center rounded-full border border-[color:var(--border-strong)] text-[13px] text-[color:var(--fg-muted)]">?</span>
        <span className="h-[38px] w-[38px] rounded-[12px] border-[1.5px] border-[color:var(--accent)] bg-[color:var(--elevated)]" />
      </div>
    </header>
  );
}

function MetaLine() {
  // Candidate B: the desktop head's stats line, on the phone, with the door at its end.
  return (
    <div className="flex items-center justify-between gap-[10px] pl-[16px] pr-[4px]" style={{ background: "var(--bg)" }}>
      <p className="m-0 font-mono text-[12px] leading-[18px] text-[color:var(--fg-faint)]">
        2,790 cards · updated today
      </p>
      <span className="flex min-h-[44px] items-center gap-[6px] whitespace-nowrap px-[10px] text-[13px] text-[color:var(--accent-text)]" style={{ outline: "1.5px dashed var(--accent)", outlineOffset: -4, borderRadius: 8 }}>
        <ReplaceIcon />{collectionEditCopy.head.update}
      </span>
    </div>
  );
}

function Rows() {
  const names = ["Arcane Signet", "Birds of Paradise", "Cultivate", "Demonic Tutor", "Esper Sentinel", "Fellwar Stone", "Generous Gift", "Heroic Intervention", "Kodama's Reach", "Lightning Greaves", "Mind Stone", "Nature's Lore"];
  return (
    <div className="flex flex-col px-[16px] pt-[12px]">
      <div className="flex h-[40px] items-center gap-[8px] rounded-[10px] border border-[color:var(--border)] px-[12px] text-[13px] text-[color:var(--fg-faint)]">Search your cards</div>
      <p className="m-0 mb-[6px] mt-[12px] font-mono text-[11px] text-[color:var(--fg-faint)]">2,790 cards</p>
      {names.map((n, i) => (
        <div key={n} className="flex h-[44px] items-center justify-between border-b border-[color:var(--border)] text-[14px]">
          <span>{n}</span><span className="font-mono text-[12px] text-[color:var(--fg-faint)]">{i % 3 === 0 ? "×2" : "×1"}</span>
        </div>
      ))}
    </div>
  );
}

function Empty() {
  return (
    <div className="flex-1 px-[16px] py-[18px]">
      <EmptyState className="md:p-[48px]">
        <EmptyStateTitle level={2} className="text-[28px]">{collectionPlaceCopy.emptyTitle}</EmptyStateTitle>
        <EmptyStateBody className="mt-3 max-w-[420px] text-[16px]">{collectionEditCopy.ways.emptyBody}</EmptyStateBody>
        <CollectionEmptyDoors ways={{ precons: true }} scan />
      </EmptyState>
    </div>
  );
}

function App() {
  const cards = FIX.cards ?? 2790;
  const stats = { totalCards: cards, uniqueCards: cards ? 1984 : 0 };
  return (
    <div className="flex min-h-screen flex-col" style={{ background: "var(--bg)" }}>
      {FIX.bar !== false && W < 768 && <TopBar />}
      {FIX.cand === "B" && <MetaLine />}
      <CollectionPlaceHead stats={stats} lastUpdatedLabel={cards ? "today" : null} editEnabled historyHasEntries={!!FIX.history} preconPick scan wishlistEnabled />
      {FIX.body === "empty" ? <Empty /> : <Rows />}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
