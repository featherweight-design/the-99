"use client";
// The price alert's sheet with its save, and the two places besides the open precon that open one: the Announced
// group's named decks and Wishlist's box of alerts.
import { useMemo, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { savePreconAlertAction } from "../../../app/decks/precons/price-actions";
import { preconPriceCopy as copy } from "../../../lib/copy/precon-price";
import { formatCents } from "../../../lib/decks/price";
import type { DeckPrices, EditionPrices, PreconAlertRow, PriceEdition } from "../../../lib/precons/price-view";
import { captureClientError } from "../../../lib/sentry/capture-client";
import { useStoredKeys } from "../use-folded-shelves";
import { WISHLIST_FOLD_KEY } from "../../wishlist/wishlist-groups";
import { NamedPricesProvider, PreconAlertSheet, PreconAlertsBox } from "./precon-price";

export type AlertDeck = { key: string; name: string; eyebrow?: string };

/**
 * The sheet, saving. A save or a removal Waits: its press holds its busy edge until the page behind has the new alert, and the sheet
 * closes with it. A refusal stays in the sheet, over what was typed.
 */
export function PreconAlertDialog({ deck, prices, initial, withPrice, pushOn, onClose }: {
  deck: AlertDeck; prices: EditionPrices; initial?: PriceEdition; withPrice?: boolean; pushOn: boolean; onClose: () => void;
}) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [pressed, setPressed] = useState<"save" | "remove">("save");
  const [refused, setRefused] = useState<string | null>(null);
  const save = (edition: PriceEdition, cents: number | null) => {
    if (busy) return;
    setRefused(null);
    setPressed(cents === null ? "remove" : "save");
    start(async () => {
      try {
        const done = await savePreconAlertAction({ key: deck.key, edition, deck: deck.name, cents });
        // After an await an update is no longer the transition's own, so each is put back in it.
        start(() => {
          if (!done.ok) return setRefused(done.reason === "already" ? copy.sheet.already(formatCents(done.lowCents)) : copy.sheet.refused);
          router.refresh();
          onClose();
        });
      } catch (error) {
        captureClientError("precons.alert-save", error);
        start(() => setRefused(copy.sheet.refused));
      }
    });
  };
  return (
    <PreconAlertSheet deck={deck.name} eyebrow={deck.eyebrow} prices={prices} initial={initial} withPrice={withPrice} push={pushOn}
      busy={busy ? pressed : null} error={refused} onSave={save} onClose={onClose} />
  );
}

/** The Announced group's prices: each named deck the store lists opens its price and alert, since it has no page yet. */
export function NamedPricesHost({ decks, prices, pushOn, children }: { decks: readonly AlertDeck[]; prices: DeckPrices; pushOn: boolean; children: ReactNode }) {
  const [open, setOpen] = useState<AlertDeck | null>(null);
  const value = useMemo(() => {
    // A tile knows its deck by name alone: a name two announced sets share gets no price rather than the other set's.
    const byName = new Map(decks.filter((d) => decks.every((o) => o.name !== d.name || o.key === d.key)).map((d) => [d.name, d]));
    return {
      of: (name: string) => prices[byName.get(name)?.key ?? ""] ?? null,
      open: (name: string) => setOpen(byName.get(name) ?? null),
    };
  }, [decks, prices]);
  const shown = open && prices[open.key];
  return (
    <NamedPricesProvider value={value}>
      {children}
      {open && shown && <PreconAlertDialog key={open.key} deck={open} prices={shown} initial={shown.regular ? "regular" : (Object.keys(shown)[0] as PriceEdition)} withPrice pushOn={pushOn} onClose={() => setOpen(null)} />}
    </NamedPricesProvider>
  );
}

/** Wishlist's box, folding as the deck boxes under it do. */
export function WishlistPreconAlerts({ rows, pushOn }: { rows: readonly PreconAlertRow[]; pushOn: boolean }) {
  const folds = useStoredKeys(WISHLIST_FOLD_KEY);
  const [open, setOpen] = useState<PreconAlertRow | null>(null);
  return (
    <>
      <PreconAlertsBox rows={rows} folded={folds.has("precons")} onToggle={() => folds.toggle("precons")} onOpen={setOpen} />
      {open && <PreconAlertDialog deck={{ key: open.key, name: open.deck }} prices={{ [open.edition]: open.price }} initial={open.edition} withPrice pushOn={pushOn} onClose={() => setOpen(null)} />}
    </>
  );
}
