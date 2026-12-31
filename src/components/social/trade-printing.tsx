"use client";

// Which printing of a card is on a trade (Hugh, 2026-12-30): the one line that names it, and the chooser that opens when
// there is more than one to pick from. The offer's builder picks for both sides; `Update your collection` opens the same
// chooser when a different printing changed hands.
import { useId, useState, type ReactNode } from "react";
import { tradeCopy as t } from "../../lib/copy/trades";
import type { Finish } from "../../lib/collection/key";
import type { TradePrint } from "../../lib/social/trade-print";
import { ModalChrome } from "../decks/receipt-modal";
import { HoverPreviewProvider, usePreviewRow } from "../decks/hover-preview";
import { FoilMark } from "../cards/foil-mark";
import { TilePrice } from "./tile-price";
import { ACTION_SIZE, GhostButton, PrimaryButton } from "../ui/button";
import { HydratedImg } from "../ui/hydrated-art";
import { TOUCH_HIT_INLINE } from "../ui/touch-hit";
import { onSegmentKeys } from "../ui/segment-keys";
import { formatCents } from "../../lib/cards/price-fact";

/** The set, the number and the foil glint. With `onPress` it opens the chooser, and ends in the app's `›`. */
export function PrintLine({ print, cardName, onPress, className = "" }: { print: Pick<TradePrint, "setCode" | "number" | "finish" | "setName">; cardName: string; onPress?: () => void; className?: string }) {
  const words = (
    <>
      <span className="truncate">{t.confirm.printingShort(print.setCode, print.number)}</span>
      {print.finish !== "nonfoil" ? <FoilMark finish={print.finish} silent /> : null}
    </>
  );
  const type = `flex min-w-0 items-center gap-[4px] font-mono text-[11px] leading-[1.3] ${className}`;
  if (!onPress) return <span aria-hidden className={`${type} text-[color:var(--fg-muted)]`}>{words}</span>;
  return (
    <button type="button" data-testid="trade-print" aria-haspopup="dialog" aria-label={t.printing.changeAria(cardName, `${print.setName} #${print.number}`, t.confirm.finish[print.finish])} onClick={onPress}
      className={`${TOUCH_HIT_INLINE} ${type} cursor-pointer border-0 bg-transparent p-0 text-left text-[color:var(--accent-text)]`}>
      {words}<span aria-hidden>›</span>
    </button>
  );
}

export function PrintChooser({ cardName, prints, picked, finish: start, action, onPick, onClose, eyebrow }: {
  cardName: string; prints: readonly TradePrint[]; picked: string;
  /** The finish to start on, where any printing can be chosen. */
  finish?: Finish;
  action: string; eyebrow: ReactNode;
  onPick: (print: TradePrint) => void; onClose: () => void;
}) {
  const id = useId();
  const [key, setKey] = useState(picked);
  const at = prints.find((p) => p.key === key) ?? prints[0];
  const [wanted, setWanted] = useState<Finish>(start ?? at.finish);
  // A copy someone holds has its finish; any other printing takes the reader's, where it is made in it.
  const finish = at.finishes ? (at.finishes.includes(wanted) ? wanted : at.finishes[0]) : at.finish;
  const idOf = (k: string) => `${id}-${k}`;
  const finishId = (f: Finish) => `${id}-finish-${f}`;
  return (
    <ModalChrome title={t.printing.title} eyebrow={eyebrow} closeLabel={t.confirm.close} onClose={onClose} width={520} fit
      foot={
        <div className="flex flex-wrap items-center gap-[8px] border-0 border-t border-solid border-[color:var(--border)] px-[14px] pb-[16px] pt-[12px] md:px-[18px]">
          {at.finishes ? (
            <div role="radiogroup" aria-label={t.printing.finish} onKeyDown={(e) => onSegmentKeys(e, at.finishes ?? [], finishId, setWanted)} className="mr-auto flex items-center gap-[6px]">
              {at.finishes.map((f) => (
                <button key={f} id={finishId(f)} type="button" role="radio" aria-checked={f === finish} tabIndex={f === finish ? 0 : -1} onClick={() => setWanted(f)}
                  className={`inline-flex h-[44px] cursor-pointer items-center rounded-full border border-solid px-[13px] text-[12.5px] md:h-[32px] ${f === finish ? "border-[color:var(--accent)] bg-[color-mix(in_oklab,var(--accent)_16%,transparent)] font-semibold text-[color:var(--fg)]" : "border-[color:var(--border-strong)] bg-transparent text-[color:var(--fg-muted)]"}`}>
                  {t.confirm.finish[f]}
                </button>
              ))}
            </div>
          ) : null}
          <div className="ml-auto flex items-center gap-[8px]">
            <GhostButton onClick={onClose} className={`${ACTION_SIZE} font-medium`}>{t.printing.cancel}</GhostButton>
            <PrimaryButton data-testid="trade-print-go" onClick={() => onPick({ ...at, finish })} className={`${ACTION_SIZE} font-medium`}>{action}</PrimaryButton>
          </div>
        </div>
      }>
      <HoverPreviewProvider waitForMove>
        <div data-testid="trade-print-chooser" className="px-[14px] py-[16px] md:px-[18px]">
          <div role="radiogroup" aria-label={t.printing.titleAria(cardName)} onKeyDown={(e) => onSegmentKeys(e, prints.map((p) => p.key), idOf, setKey)} className="grid grid-cols-3 gap-x-[12px] gap-y-[16px]">
            {prints.map((p, i) => <PrintChoice key={p.key} id={idOf(p.key)} print={p.finishCents ? { ...p, cents: p.finishCents[wanted] ?? p.cents } : p} on={p.key === at.key} eager={i < 9} onPress={() => setKey(p.key)} />)}
          </div>
        </div>
      </HoverPreviewProvider>
    </ModalChrome>
  );
}

function PrintChoice({ id, print: p, on, eager, onPress }: { id: string; print: TradePrint; on: boolean; eager: boolean; onPress: () => void }) {
  const hover = usePreviewRow(p.imageUri, p.finish === "nonfoil" ? undefined : p.finish);
  return (
    <button type="button" role="radio" id={id} aria-checked={on} tabIndex={on ? 0 : -1} onClick={onPress} {...hover}
      aria-label={[`${p.setName} #${p.number}`, p.finishes ? null : t.confirm.finish[p.finish], p.deck ? t.printing.inDeck(p.deck) : null, p.cents === null ? null : formatCents(p.cents)].filter(Boolean).join(", ")}
      className="flex min-w-0 cursor-pointer flex-col gap-[6px] border-0 bg-transparent p-0 text-left">
      <span className={`relative mb-[4px] block w-full overflow-hidden bg-[color:var(--surface-sunken)] [aspect-ratio:63/88] [border-radius:4.5%/3.2%] ${on ? "outline-solid outline-2 outline-offset-[3px] outline-[color:var(--accent)]" : "[border:1px_solid_var(--border)]"}`}>
        {p.imageUri ? <HydratedImg eager={eager} src={p.imageUri} alt="" className="absolute inset-0 block h-full w-full object-cover" /> : null}
        <TilePrice cents={p.cents} />
      </span>
      <span className={`truncate text-[12.5px] leading-[1.3] ${on ? "font-semibold text-[color:var(--fg)]" : "text-[color:var(--fg-body)]"}`}>{p.setName}</span>
      <PrintLine print={p.finishes ? { ...p, finish: "nonfoil" } : p} cardName="" />
      {p.deck ? <span className="text-[12px] leading-[1.3] text-[color:var(--fg-muted)]">{t.printing.inDeck(p.deck)}</span> : null}
    </button>
  );
}
