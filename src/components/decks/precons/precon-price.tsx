"use client";
// A sealed precon's price at the reader's store and their price alert on it. One block for the open precon's header and
// for the sheet a named deck opens before its list is out. The figures and the alert follow the store in Settings.
import { createContext, useContext, useId, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { preconPriceCopy as copy } from "../../../lib/copy/precon-price";
import { formatCents } from "../../../lib/decks/price";
import { dollars, suggested, typedCents, type EditionPrices, type PreconAlertRow, type PriceEdition, type SealedPrice } from "../../../lib/precons/price-view";
import { NEWS_SETTINGS_HREF } from "../../../lib/feed/kinds";
import { PendingReporter } from "../../shell/pending-reporter";
import { StoreDoor } from "../../stores/store-door";
import { useStoreInfo } from "../../stores/store-provider";
import { ACTION_SIZE, GhostButton, PrimaryButton } from "../../ui/button";
import { CommanderThumb } from "../../ui/commander-thumb";
import { NEW_TAB_SUFFIX } from "../../ui/external-link";
import { LinkOutLabel } from "../../ui/link-out-icon";
import { BusyEdge, waiting } from "../../ui/pending-mark";
import { SegmentedSwitch } from "../../ui/segmented-switch";
import { AFFIX_FOCUS, AFFIX_INPUT } from "../../ui/text-field";
import { ModalChrome } from "../receipt-modal";
import { DeckBox } from "../deck-box";
import { DeckPlate } from "./deck-plate";
import { WishlistBoxBand } from "../../wishlist/wishlist-groups";

export function PriceBell({ size = 15, className = "" }: { size?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5.6 8.4a4.4 4.4 0 0 1 8.8 0c0 3.7 1.6 5.2 1.6 5.2H4s1.6-1.5 1.6-5.2z" />
      <path d="M8.3 16.2a1.8 1.8 0 0 0 3.4 0" />
    </svg>
  );
}

const PRESS = "inline-flex h-[44px] min-w-0 flex-1 items-center justify-center gap-[7px] whitespace-nowrap rounded-[8px] px-[12px] text-[13px] md:h-[38px] md:flex-none md:px-[16px]";

function Figure({ price }: { price: SealedPrice }) {
  const store = useStoreInfo().name;
  return price.lowCents === null ? (
    <p className="m-0 flex flex-col gap-[2px] text-[14px] text-[color:var(--fg)]">
      {copy.none(store)}
      {price.listedCents !== undefined && <span className="text-[12.5px] text-[color:var(--fg-muted)]">{copy.listed(formatCents(price.listedCents))}</span>}
      {price.last && <span className="text-[12.5px] text-[color:var(--fg-muted)]">{copy.last(formatCents(price.last.cents), price.last.day)}</span>}
    </p>
  ) : (
    <p className="m-0 flex flex-wrap items-baseline gap-x-[8px] text-[13.5px] text-[color:var(--fg-body)]">
      <span className="font-mono text-[21px] font-semibold leading-[1.2] text-[color:var(--fg)]">{formatCents(price.lowCents)}</span>
      <span>{copy.at(store)}</span>
      {price.quantity !== null && <span className="font-mono text-[11px] text-[color:var(--fg-faint)]">{copy.forSale(price.quantity)}</span>}
    </p>
  );
}

function BuyPress({ price, deck }: { price: SealedPrice; deck: string }) {
  const store = useStoreInfo().name;
  return (
    <GhostButton href={price.url} target="_blank" rel="noopener" aria-label={copy.buyAria(deck, store) + NEW_TAB_SUFFIX} className={PRESS}>
      <LinkOutLabel>{copy.buy(store)}</LinkOutLabel>
    </GhostButton>
  );
}

/** The open precon's price, for the edition in view. */
export function PreconPriceBlock({ deck, price, onAlert }: { deck: string; price: SealedPrice; onAlert: () => void }) {
  return (
    <section aria-label={copy.sectionAria} data-testid="precon-price" className="flex flex-col gap-[10px] rounded-[10px] border border-solid border-[color:var(--border)] bg-[color:var(--surface-sunken)] p-[11px_13px] md:p-[12px_16px]">
      <div className="flex flex-col gap-[10px] md:flex-row md:items-center md:justify-between md:gap-[16px]">
        <div className="flex min-w-0 flex-col gap-[3px]">
          <Figure price={price} />
          {price.insideCents != null && <p className="m-0 text-[12.5px] leading-[1.5] text-[color:var(--fg-body)] [text-wrap:pretty]">{copy.inside(formatCents(price.insideCents))}</p>}
        </div>
        <div className="flex flex-none gap-[8px]">
          {price.lowCents !== null && <BuyPress price={price} deck={deck} />}
          <GhostButton onClick={onAlert} aria-haspopup="dialog" aria-label={price.alertCents === null ? undefined : copy.changeAria(dollars(price.alertCents))} className={PRESS}>
            <PriceBell className={price.alertCents === null ? "" : "text-[color:var(--accent-text)]"} />
            {price.alertCents === null ? copy.set : copy.on(dollars(price.alertCents))}
          </GhostButton>
        </div>
      </div>
      <p className="m-0 font-mono text-[10px] text-[color:var(--fg-faint)]">{copy.checked(price.checked)}<StoreDoor /></p>
    </section>
  );
}

/**
 * The alert's sheet. From a precon page it holds the field alone; from a named deck (`withPrice`), whose page doesn't
 * exist yet, it holds the price and the buy press too.
 */
export function PreconAlertSheet({ deck, eyebrow = copy.sheet.eyebrow, prices, initial = "regular", withPrice = false, push = false, onSave, onClose, error: refused = null, busy = null, draft: seed }: {
  deck: string; eyebrow?: string; prices: EditionPrices; initial?: PriceEdition; withPrice?: boolean; push?: boolean;
  onSave: (edition: PriceEdition, cents: number | null) => void; onClose: () => void; error?: string | null; /** The press being answered. */ busy?: "save" | "remove" | null; draft?: string;
}) {
  const editions = (["regular", "premium", "collector"] as const).filter((e) => prices[e]);
  const [edition, setEdition] = useState<PriceEdition>(initial);
  const price = prices[edition]!;
  const [drafts, setDrafts] = useState<Partial<Record<PriceEdition, string>>>(seed ? { [initial]: seed } : {});
  const draft = drafts[edition] ?? (price.alertCents !== null ? String(price.alertCents / 100) : suggested(price.lowCents, price.listedCents));
  const [tried, setTried] = useState(false);
  const cents = typedCents(draft);
  const wrong = cents <= 0 ? copy.sheet.invalid : price.lowCents !== null && cents >= price.lowCents ? copy.sheet.already(formatCents(price.lowCents)) : null;
  const fieldId = useId();
  const formId = useId();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (wrong) return setTried(true);
    onSave(edition, cents);
  };
  return (
    <ModalChrome
      eyebrow={!(withPrice && editions.length > 1) && edition !== "regular" ? `${eyebrow} · ${copy.editions[edition]}` : eyebrow}
      title={deck}
      closeLabel={copy.sheet.close}
      onClose={onClose}
      width={480}
      fit
      small
      ground="var(--surface)"
      foot={
        <div className="flex items-center gap-[8px] px-[14px] pb-[26px] pt-[12px] [border-top:1px_solid_var(--border)] md:px-[16px] md:pb-[14px]">
          {price.alertCents !== null && <GhostButton onClick={() => { if (!busy) onSave(edition, null); }} {...waiting(busy === "remove")} className={`${ACTION_SIZE} relative max-md:flex-1 md:min-h-[38px]`}>{copy.sheet.remove}<BusyEdge busy={busy === "remove"} /></GhostButton>}
          <PrimaryButton type="submit" form={formId} {...waiting(busy === "save")} className={`${ACTION_SIZE} relative max-md:flex-1 md:ml-auto md:min-h-[38px]`}>
            {copy.sheet.save}<BusyEdge busy={busy === "save"} />
          </PrimaryButton>
        </div>
      }
    >
      <form id={formId} onSubmit={submit} className="flex flex-col gap-[16px] p-[16px] md:p-[18px_20px]">
        {withPrice && editions.length > 1 && (
          <span className="flex max-md:w-full max-md:[&>*]:flex-1 md:self-start"><SegmentedSwitch kind="radio" size="compact" fill ariaLabel={copy.editions.aria} value={edition} onChange={(e) => { setEdition(e); setTried(false); }} segments={editions.map((e) => ({ value: e, label: copy.editions[e] }))} /></span>
        )}
        <div className="flex flex-wrap items-center justify-between gap-[10px]">
          <Figure price={price} />
          {withPrice && price.lowCents !== null && <span className="flex max-md:w-full"><BuyPress price={price} deck={deck} /></span>}
        </div>
        <div className={`flex flex-col gap-[8px] ${withPrice ? "pt-[16px] [border-top:1px_solid_var(--border)]" : ""}`}>
          <label htmlFor={fieldId} className="text-[13.5px] font-medium text-[color:var(--fg)]">{copy.sheet.field}</label>
          <div className="flex items-center gap-[10px]">
            <span className={`inline-flex h-[44px] w-[124px] items-center gap-[4px] rounded-[8px] border border-solid bg-[color:var(--surface-sunken)] px-[12px] font-mono text-[16px] ${tried && wrong ? "border-[color:var(--warning)]" : "border-[color:var(--border-strong)]"} ${AFFIX_FOCUS}`}>
              <span aria-hidden className="text-[color:var(--fg-faint)]">$</span>
              <input id={fieldId} inputMode="decimal" autoComplete="off" value={draft} aria-invalid={(tried && !!wrong) || undefined} aria-describedby={tried && wrong ? `${fieldId}-e` : undefined}
                onChange={(e) => { setTried(false); setDrafts((d) => ({ ...d, [edition]: e.target.value })); }}
                className={`w-full min-w-0 ${AFFIX_INPUT} p-0 text-[16px] text-[color:var(--fg)] caret-[color:var(--accent)]`} />
            </span>
            <span className="text-[13.5px] text-[color:var(--fg-body)]">{copy.sheet.orLess}</span>
          </div>
          {tried && wrong && <p id={`${fieldId}-e`} role="alert" className="m-0 text-[12.5px] text-[color:var(--warning)]">{wrong}</p>}
          <p className="m-0 text-[12.5px] leading-[1.5] text-[color:var(--fg-muted)]">
            {push ? copy.sheet.where.push : copy.sheet.where.home}
            {!push && <>{" "}<Link href={NEWS_SETTINGS_HREF} className="text-[color:var(--accent-text)] underline underline-offset-[3px]">{copy.sheet.turnOnPush}<PendingReporter href={NEWS_SETTINGS_HREF} /></Link></>}
          </p>
        </div>
        {refused && <p role="alert" className="m-0 text-[13px] text-[color:var(--warning)]">{refused}</p>}
      </form>
    </ModalChrome>
  );
}

/** Named decks' prices, by name, for the Announced group's tiles and rows; absent, they draw as shipped. */
export type NamedPrices = { of: (name: string) => EditionPrices | null; open: (name: string) => void };
const Named = createContext<NamedPrices | null>(null);
export const NamedPricesProvider = ({ value, children }: { value: NamedPrices | null; children: ReactNode }) => <Named.Provider value={value}>{children}</Named.Provider>;
const preconPriceTile = (name: string, figure: string | null, none: boolean, store: string) =>
  figure === null && !none ? copy.tileOtherAria(name) : copy.tileAria(name, figure, store);
export function useNamedPrice(name: string) {
  const ctx = useContext(Named);
  const store = useStoreInfo().name;
  const prices = ctx?.of(name) ?? null;
  if (!ctx || !prices || Object.keys(prices).length === 0) return null;
  const low = prices.regular?.lowCents ?? null;
  const alerted = Object.values(prices).some((p) => p && p.alertCents !== null);
  // The figure is the regular deck's. With none of those but another edition for sale, nothing is said of a price: the sheet has it.
  const none = Object.values(prices).every((p) => !p || p.lowCents === null);
  const figure = low === null ? null : formatCents(low);
  return { figure, alerted, aria: preconPriceTile(name, figure, none, store), open: () => ctx.open(name) };
}

/** Wishlist's box of precon alerts, first on the tab: each row opens its alert's sheet. */
export function PreconAlertsBox({ rows, folded, onToggle, onOpen }: { rows: readonly PreconAlertRow[]; folded: boolean; onToggle: () => void; onOpen: (row: PreconAlertRow) => void }) {
  if (rows.length === 0) return null;
  return (
    <DeckBox aria-labelledby="wishlist-box-precons" className="!mt-0">
      <WishlistBoxBand id="wishlist-box-precons" title={copy.wishlist.title} count={rows.length} folded={folded} onToggle={onToggle} bodyId="wishlist-precons" />
      {!folded && (
        <ul id="wishlist-precons" className="m-0 list-none p-0">
          {rows.map((r) => (
            <li key={`${r.key} ${r.edition}`} className="[&+&]:[border-top:1px_solid_var(--border)]">
              <button type="button" aria-haspopup="dialog" onClick={() => onOpen(r)} className="flex min-h-[64px] w-full cursor-pointer items-center gap-[12px] border-0 bg-transparent px-[14px] py-[8px] text-left md:gap-[16px] md:px-[16px] md:py-[10px] md:hover:bg-[color:var(--elevated-hover)]">
                {r.image ? (
                  <>
                    <CommanderThumb imageUri={r.image} colorIdentity={r.colorIdentity} size="list" className="md:hidden" />
                    <CommanderThumb imageUri={r.image} colorIdentity={r.colorIdentity} size="summary" className="max-md:hidden" />
                  </>
                ) : <DeckPlate />}
                <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
                  <span className="truncate text-[14px] font-medium text-[color:var(--fg)] md:text-[16px]">{r.deck}</span>
                  <span className="truncate font-mono text-[11px] text-[color:var(--fg-muted)] md:text-[12.5px]">
                    {r.price.lowCents === null ? copy.wishlist.none : copy.wishlist.now(formatCents(r.price.lowCents))}{r.edition === "regular" ? "" : ` · ${copy.editions[r.edition]}`}
                  </span>
                </span>
                <span className="inline-flex flex-none items-center gap-[6px] whitespace-nowrap font-mono text-[12.5px] text-[color:var(--fg)] md:text-[14px]">
                  <PriceBell size={14} className="text-[color:var(--accent-text)]" /><span className="sr-only">{copy.on(dollars(r.price.alertCents ?? 0))}</span><span aria-hidden>{dollars(r.price.alertCents ?? 0)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </DeckBox>
  );
}
