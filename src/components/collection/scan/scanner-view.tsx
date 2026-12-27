"use client";

import { useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import type { PrintingChoice } from "../../../lib/collection/catalog-read";
import { collectionEditCopy } from "../../../lib/copy/collection-edit";
import { CLOSER_BELOW, outlineInBox, outlineShare, type OutlineStore } from "../../../lib/scan/outline";
import { PrintingRegion } from "../../cards/printing-region";
import { TokenTag } from "../../cards/token-tag";
import { LineShape, LoadingShapes } from "../../ui/loading-shapes";
import { orderPrintings } from "../../../lib/scan/printing-order";
import { outlineLook, scanThumb, type ScanGuess, type ScanLoading, type ScanMode, type ScanPanel, type ScanScreen, type ScanTorch } from "./scan-view";

const copy = collectionEditCopy.scan;
const chooseCopy = collectionEditCopy.add.choose;

/**
 * The scanner's screen (card-scan PR 3, `docs/superpowers/design-tables/card-scan-viewfinder.md`): the camera's feed
 * behind the detected card's outline, the top bar (✕, Auto/Normal, the light), the dark line, the result panel and, on the phone,
 * the tray. Drawn from `screen` alone: what the camera sees and what the server said arrive as data, and every press
 * is a callback, so the hook that runs the camera owns all state but the press.
 *
 * `layout` is the phone's full screen or the desktop's webcam panel inside the Add cards sheet (W2, W3, W6), which
 * draws no tray, no light and no dark line. `feed` is the `<video>` the hook renders into.
 */
export type ScannerViewProps = {
  layout: "phone" | "desk";
  screen: ScanScreen;
  /** While the models load (loading L1, L2, L4), what the looking panel says instead; null once it can read (loading L3). */
  loading?: ScanLoading | null;
  mode: ScanMode;
  torch: ScanTorch;
  count: number;
  /** The image of the card just added (V5): the tray's count card flips to it for a moment. */
  flipTo?: string | null;
  /** A transient problem (a lookup that failed, no connection), said over the feed and gone on its own. */
  notice?: string | null;
  feed?: ReactNode;
  /** Where the detector last saw the card, for the outline drawn over the feed. Unset, no outline is drawn. */
  outline?: OutlineStore;
  onMode: (m: ScanMode) => void;
  onTorch: () => void;
  onClose: () => void;
  onReview: () => void;
  /** The add press: down holds the guess (V4), up on the press adds it, leaving it cancels. */
  onHold: () => void;
  onAdd: () => void;
  onCancelHold: () => void;
  onPick: (oracleId: string) => void;
  onNoneOfThese: () => void;
  /** (token scan pick P4) Skip on the token pick: this read is turned down and the camera reads on. */
  onSkip?: () => void;
  /** Normal mode's printing step: a printing chosen, and Not this card. */
  onChoosePrinting?: (printing: PrintingChoice) => void;
  onNotThis?: () => void;
  /** Opens the photo picker from the blocked screen (D6, W6). Unset, the blocked screen offers no photos. */
  onChoosePhotos?: () => void;
};

export function ScannerView(p: ScannerViewProps) {
  const phone = p.layout === "phone";
  if (p.screen.kind === "blocked") return <CameraBlocked {...p} />;
  const look = outlineLook(p.screen, p.torch.on);
  return (
    <section
      data-testid="scanner"
      data-layout={p.layout}
      className={
        phone
          ? "absolute inset-0 z-40 overflow-hidden bg-[color:var(--bg)]"
          : "mx-[22px] flex flex-col overflow-hidden rounded-[12px] border border-[color:var(--border-strong)] bg-[color:var(--surface-sunken)]"
      }
    >
      {phone ? (
        <TopBar {...p} />
      ) : (
        <DeskHead {...p} withMode />
      )}
      <div aria-hidden="true" className={phone ? "absolute inset-0" : "relative h-[250px] w-full flex-none"}>
        {p.feed}
        {p.outline && <CardOutline store={p.outline} look={look} phone={phone} />}
      </div>
      {phone && p.screen.dark && <DarkLine torch={p.torch} />}
      {p.notice && (
        <p
          role="alert"
          className={`z-[3] m-0 rounded-[12px] border border-[color:var(--border-strong)] bg-[color:color-mix(in_srgb,var(--surface-rail)_92%,transparent)] px-[14px] py-[11px] text-[13.5px] leading-[1.5] text-[color:var(--fg)] ${
            phone ? `absolute inset-x-[12px] ${p.screen.dark ? "top-[132px]" : "top-[72px]"}` : "mx-[14px] mt-[10px]"
          }`}
        >
          {p.notice}
        </p>
      )}
      {/* One live region for the guess: a plain element, since WebKit drops `display: contents` from the tree. On the
          desktop it carries the shrink chain (flex column, min-h-0) from the clipping section to the panel, or the
          printing step overflows the section and Not this card is clipped away. */}
      <div aria-live="polite" className={phone ? undefined : "flex min-h-0 flex-col"}>
        <Panel {...p} panel={p.screen.panel} />
      </div>
      {phone && p.flipTo && (
        // V5's flight, decorative: drawn only when motion is welcome, and gone with the flip.
        <span
          aria-hidden="true"
          data-testid="scan-flight"
          className="pointer-events-none absolute left-[150px] top-[470px] z-[5] hidden h-[154px] w-[110px] overflow-hidden rounded-[8px] shadow-[0_14px_30px_rgba(0,0,0,.6)] motion-safe:block motion-safe:animate-[scan-fly_450ms_ease-in_forwards]"
        >
          <img src={p.flipTo} alt="" className="h-full w-full object-cover" />
        </span>
      )}
      {phone && p.flipTo && (
        // The tray's pulse beside the flight (V5): a ring round the count card while it flips.
        <span
          aria-hidden="true"
          data-testid="scan-tray-pulse"
          className="pointer-events-none absolute bottom-[16px] left-[10px] z-[5] h-[60px] w-[72px] rounded-[12px] shadow-[0_0_0_2px_color-mix(in_srgb,var(--accent)_60%,transparent)]"
        />
      )}
      {phone && <Tray count={p.count} flipTo={p.flipTo ?? null} onReview={p.onReview} />}
    </section>
  );
}

/**
 * The detected card's outline, live over the feed: the detector's four corners mapped from the camera picture to the
 * box the feed fills (`object-fit: cover`, as the `<video>` is drawn), so the card can be anywhere in the frame.
 */
function CardOutline({ store, look, phone }: { store: OutlineStore; look: "dash" | "lit" | "ok"; phone: boolean }) {
  const outline = useSyncExternalStore(store.subscribe, store.get, () => null);
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const host = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = host.current;
    if (!el) return;
    const measure = () => {
      // The store hears the box too, so it can tell an outline that would draw within a pixel of the last (`show`).
      store.setBox(el.clientWidth, el.clientHeight);
      setBox({ w: el.clientWidth, h: el.clientHeight });
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [store]);
  const pts = outline && box ? outlineInBox(outline, box.w, box.h) : null;
  const color = look === "ok" ? "var(--success)" : look === "lit" ? "var(--accent)" : "color-mix(in srgb, var(--fg) 55%, transparent)";
  return (
    <div ref={host} aria-hidden="true" className="pointer-events-none absolute inset-0">
      {pts && box && (
        <svg data-testid="scan-outline" data-look={look} width={box.w} height={box.h} className="absolute inset-0">
          <polygon
            points={pts.map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(" ")}
            fill="none"
            stroke={color}
            strokeWidth={phone ? 3 : 2.5}
            strokeLinejoin="round"
            strokeDasharray={look === "dash" ? "9 7" : undefined}
          />
        </svg>
      )}
    </div>
  );
}

export function ModeSegment({ mode, onMode, desk }: { mode: ScanMode; onMode: (m: ScanMode) => void; desk: boolean }) {
  const btn = (m: ScanMode, label: string) => (
    <button
      type="button"
      aria-pressed={mode === m}
      onClick={() => onMode(m)}
      className={`rounded-[9px] px-[14px] font-medium ${desk ? "h-[30px] min-w-[64px] text-[13px]" : "h-[38px] min-w-[76px] text-[14px]"} ${
        mode === m
          ? "bg-[color:var(--elevated)] text-[color:var(--fg)] shadow-[inset_0_-2px_0_var(--accent)]"
          : "bg-transparent text-[color:var(--fg-body)]"
      }`}
    >
      {label}
    </button>
  );
  return (
    <div
      role="group"
      aria-label={copy.mode.label}
      className={`inline-flex gap-[2px] rounded-[12px] border border-[color:var(--border-strong)] p-[3px] ${
        desk ? "bg-[color:var(--bg)]" : "mx-auto bg-[color:color-mix(in_srgb,var(--bg)_78%,transparent)]"
      }`}
    >
      {btn("fast", copy.mode.fast)}
      {btn("normal", copy.mode.normal)}
    </div>
  );
}

const ROUND = "flex h-[44px] w-[44px] flex-none items-center justify-center rounded-full";
const SCRIM = "bg-[color:color-mix(in_srgb,var(--bg)_72%,transparent)] text-[color:var(--fg)]";

function TopBar(p: ScannerViewProps) {
  const dark = p.screen.kind === "scanning" && p.screen.dark;
  return (
    <div className="absolute inset-x-0 top-0 z-[3] flex h-[68px] items-center gap-[10px] px-[12px] pt-[12px]">
      <button type="button" data-scan-close="" aria-label={copy.close} onClick={p.onClose} className={`${ROUND} ${SCRIM} text-[15px]`}>
        ✕
      </button>
      <ModeSegment mode={p.mode} onMode={p.onMode} desk={false} />
      {p.torch.available ? (
        <button
          type="button"
          aria-label={copy.view.light}
          aria-pressed={p.torch.on}
          onClick={p.onTorch}
          data-ring={dark && !p.torch.on ? "" : undefined}
          className={`${ROUND} ${
            p.torch.on
              ? "bg-[color:var(--fg)] text-[color:var(--bg)]"
              : dark
                ? `${SCRIM} text-[color:var(--accent-text)] shadow-[0_0_0_2px_var(--accent)]`
                : SCRIM
          }`}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path d="M9 18h6M10 21h4" />
            <path d="M12 3a6 6 0 00-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0012 3z" />
          </svg>
        </button>
      ) : (
        // No torch (V8): no control at all, never a greyed one; the space keeps the segment centred.
        <span aria-hidden="true" className="h-[44px] w-[44px] flex-none" />
      )}
    </div>
  );
}

function DeskHead(p: ScannerViewProps & { withMode: boolean }) {
  return <DeskBar label={copy.camera.webcam} mode={p.withMode ? p.mode : null} onMode={p.onMode} onStop={p.onClose} />;
}

/** The desktop panel's head: its label, Auto/Normal when it reads cards, and Stop. Shared by the webcam and photos (W4). */
export function DeskBar(p: { label: string; mode: ScanMode | null; onMode: (m: ScanMode) => void; onStop: () => void }) {
  return (
    <div className="flex items-center gap-[8px] border-b-[1px] border-b-[color:var(--border)] py-[8px] pl-[14px] pr-[8px]">
      <span className="flex-1 font-mono text-[10.5px] font-medium uppercase tracking-[.14em] text-[color:var(--fg-faint)]">
        {p.label}
      </span>
      {p.mode && <ModeSegment mode={p.mode} onMode={p.onMode} desk />}
      <button
        type="button"
        data-scan-close=""
        onClick={p.onStop}
        className="rounded-[8px] border border-[color:var(--border-strong)] bg-transparent px-[12px] py-[7px] text-[13px] text-[color:var(--fg)]"
      >
        {copy.camera.stop}
      </button>
    </div>
  );
}

function DarkLine({ torch }: { torch: ScanTorch }) {
  return (
    <div
      role="status"
      className="absolute inset-x-[12px] top-[72px] z-[3] flex items-start gap-[10px] rounded-[12px] border border-[color:var(--border-strong)] bg-[color:color-mix(in_srgb,var(--surface-rail)_92%,transparent)] px-[14px] py-[11px] text-[13.5px] leading-[1.5] text-[color:var(--fg)]"
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" className="mt-[2px] flex-none text-[color:var(--warning)]">
        <path d="M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z" />
      </svg>
      <span>{torch.available ? copy.view.darkTorch : copy.view.darkNoTorch}</span>
    </div>
  );
}

const PANEL_PHONE =
  "absolute inset-x-[8px] bottom-[92px] z-[3] flex flex-col rounded-[18px] border border-[color:var(--border-strong)] bg-[color:color-mix(in_srgb,var(--surface-rail)_94%,transparent)] p-[16px] shadow-[0_-10px_40px_rgba(0,0,0,.35)]";
const PANEL_DESK = "flex flex-col gap-[12px] border-t-[1px] border-t-[color:var(--border)] px-[14px] py-[12px]";
const HEAD = "m-0 text-[16px] font-semibold text-[color:var(--fg)]";
/** W2/W3 leave the heading's size unset, so it takes the sheet's. */
const HEAD_DESK = "m-0 font-semibold text-[color:var(--fg)]";
const BODY = "m-0 text-[14px] leading-[1.55] text-[color:var(--fg-body)]";
export const BIG = "h-[52px] w-full rounded-[12px] border-0 bg-[color:var(--accent)] text-[16px] font-semibold text-[color:var(--bg)]";
export const BIG_OUTLINE = "h-[52px] w-full rounded-[12px] border border-[color:var(--border-dashed)] bg-transparent text-[15px] font-medium text-[color:var(--fg)]";
export const BIG_DESK = "h-[40px] flex-none whitespace-nowrap rounded-[8px] border-0 bg-[color:var(--accent)] px-[18px] text-[14px] font-semibold text-[color:var(--bg)]";

const NO_STORE: Pick<OutlineStore, "subscribe" | "get"> = { subscribe: () => () => {}, get: () => null };

function Panel(p: ScannerViewProps & { panel: ScanPanel }) {
  const seen = useSyncExternalStore((p.outline ?? NO_STORE).subscribe, (p.outline ?? NO_STORE).get, () => null);
  // The hand-off (loading addendum, call 3): the contents fade in once, 150ms, as a loading state gives way to the
  // looking panel, in the same box and the same nodes (so the live region hears only the words that change). The class
  // is a one-shot, gone when its animation ends. Reduced motion: none.
  const headId = useId();
  const loadingKind = p.loading?.kind ?? null;
  const [prevKind, setPrevKind] = useState(loadingKind);
  const [fade, setFade] = useState(false);
  if (prevKind !== loadingKind) {
    setPrevKind(loadingKind);
    setFade(prevKind !== null && loadingKind === null);
  }
  const phone = p.layout === "phone";
  const { panel } = p;
  const H = phone ? HEAD : HEAD_DESK;
  const gap = panel.kind === "notSure" || panel.kind === "pickToken" ? "gap-[12px]" : "gap-[14px]";
  const box = phone ? `${PANEL_PHONE} ${gap}` : PANEL_DESK;
  switch (panel.kind) {
    case "looking": {
      const l = p.loading ?? null;
      // Loading L1 and L2 say what is downloading; loading L4 and the looking panel (loading L3) keep the mode line.
      const download = l && l.kind !== "reopen" ? l : null;
      return (
        <div
          data-testid="scan-panel"
          data-state={l ? `loading-${l.kind}` : "looking"}
          className={`${box}${fade ? " motion-safe:animate-[overlay-in_150ms_var(--motion-ease)_both]" : ""}`}
          onAnimationEnd={(e) => {
            if (e.target === e.currentTarget) setFade(false);
          }}
        >
          <p id={headId} className={H}>{!l ? copy.view.looking : l.kind === "reopen" ? copy.loading.reopen : l.kind === "almost" ? copy.loading.almost : copy.loading.title}</p>
          {l && <LoadingBar loading={l} headId={headId} />}
          {download ? (
            download.firstLine && <p className={BODY}>{copy.loading.firstLine}</p>
          ) : (
            <p className={BODY}>
              <b className="font-semibold text-[color:var(--fg)]">{p.mode === "fast" ? copy.mode.fast : copy.mode.normal}:</b>{" "}
              {p.mode === "fast" ? copy.mode.fastLine : copy.mode.normalLine}
            </p>
          )}
        </div>
      );
    }
    case "unsure":
      return (
        <div data-testid="scan-panel" data-state="unsure" className={box}>
          <div className="flex items-center justify-between">
            <p className={H}>{seen && outlineShare(seen) < CLOSER_BELOW ? copy.view.closer : copy.view.unsure}</p>
            <span aria-hidden="true" className="flex gap-[6px]">
              {[0, 1, 2].map((i) => (
                <i
                  key={i}
                  data-on={i < panel.agreeing ? "" : undefined}
                  className={`block h-[8px] w-[8px] rounded-full ${i < panel.agreeing ? "bg-[color:var(--accent)]" : "bg-[color:var(--border-dashed)]"}`}
                />
              ))}
            </span>
          </div>
          <p className={BODY}>{copy.view.unsureBody}</p>
        </div>
      );
    case "sure":
      // Auto never says it is adding (Hugh, 2026-10-16): a sure card is on the list the moment it reads, so the panel
      // says so from the answer's own frame, before the add has even been handed over. A card that never left the
      // frame since it was added is the one sure card Auto does not take, and says how to add another.
      if (p.mode === "fast" && !panel.held && panel.again?.kind !== "duplicate") {
        return <AddedPanel {...p} panel={{ kind: "added", guess: panel.guess, count: (panel.again?.count ?? 0) + 1, settling: false }} box={box} />;
      }
      return <SurePanel {...p} panel={panel} box={box} />;
    case "choose":
      return (
        // The desktop's panel shrinks to the room the sheet leaves it (its section clips), and the printing grid's box
        // gives up that height first, so Add this printing and Not this card stay in view under it at 1300x900.
        <div data-testid="scan-panel" data-state="choose" className={phone ? box : `${box} min-h-0`}>
          <p className={H}>{panel.guess.name}</p>
          {panel.choices === null ? (
            // Held to the same box as the grid it becomes, so Not this card stays in view under it.
            <div className={phone ? "min-w-0" : "max-h-[min(320px,40dvh)] min-h-0 overflow-hidden"}>
              <PrintingsLoading phone={phone} />
            </div>
          ) : (
            <ChoosePrintings key={panel.guess.oracleId} guess={panel.guess} choices={panel.choices} phone={phone} onChoose={(c) => p.onChoosePrinting?.(c)} />
          )}
          <button
            type="button"
            onClick={p.onNotThis}
            className="min-h-[44px] self-start border-0 bg-transparent p-0 text-left text-[13.5px] text-[color:var(--accent-text)]"
          >
            {copy.view.notThis}
          </button>
        </div>
      );
    case "added":
      return <AddedPanel {...p} panel={panel} box={box} />;
    case "pickToken":
      // Token scan pick (Hugh, 2026-12-11): a token never goes on by itself, in Auto or Normal. The Not sure panel's
      // tiles and links, each tile tagged; a tap is one copy. A token already on the list says so on its tile.
      return (
        <div data-testid="scan-panel" data-state="pickToken" className={box}>
          <p className={H}>{copy.view.whichToken}</p>
          <div className={phone ? "flex flex-col gap-[12px]" : "flex gap-[14px]"}>
            <div className={`grid grid-cols-3 gap-[10px] ${phone ? "" : "w-[270px] flex-none"}`}>
              {panel.guesses.map((g, i) => (
                <button
                  key={g.oracleId}
                  type="button"
                  onClick={() => p.onPick(g.oracleId)}
                  className="flex min-w-0 flex-col gap-[6px] border-0 bg-transparent p-0 text-left"
                >
                  <Thumb guess={g} className="aspect-[63/88] w-full rounded-[9px]" />
                  <span className={`line-clamp-2 leading-[1.3] text-[color:var(--fg)] ${phone ? "text-[12px]" : "text-[11.5px]"}`}>{g.name}</span>
                  {/* The tag, and on the list already its count: one line on a phone, the count wraps under it in the desktop's narrower tile. */}
                  <span className="flex flex-wrap items-center gap-x-[6px] gap-y-[4px]">
                    <TokenTag />
                    {panel.listed[i] > 0 && (
                      <span className="whitespace-nowrap font-mono text-[11px] text-[color:var(--success)]">
                        <span aria-hidden="true">✓ ×{panel.listed[i]}</span>
                        <span className="sr-only">{`${copy.fix.onList} ×${panel.listed[i]}`}</span>
                      </span>
                    )}
                  </span>
                </button>
              ))}
            </div>
            <div className="flex flex-col gap-[8px]">
              <button
                type="button"
                onClick={p.onNoneOfThese}
                className="min-h-[44px] border-0 bg-transparent p-0 text-left text-[13.5px] text-[color:var(--accent-text)]"
              >
                {copy.view.noneOfThese}
              </button>
              <button
                type="button"
                onClick={p.onSkip}
                className="min-h-[44px] border-0 bg-transparent p-0 text-left text-[13.5px] text-[color:var(--fg-muted)]"
              >
                {copy.view.skip}
              </button>
            </div>
          </div>
        </div>
      );
    case "notSure":
      return (
        <div data-testid="scan-panel" data-state="notSure" className={box}>
          <p className={H}>{copy.view.notSure}</p>
          <div className={phone ? "flex flex-col gap-[12px]" : "flex gap-[14px]"}>
            <div className={`grid grid-cols-3 gap-[10px] ${phone ? "" : "w-[270px] flex-none"}`}>
              {panel.guesses.map((g) => (
                <button
                  key={g.oracleId}
                  type="button"
                  onClick={() => p.onPick(g.oracleId)}
                  className="flex min-w-0 flex-col gap-[6px] border-0 bg-transparent p-0 text-left"
                >
                  <Thumb guess={g} className="aspect-[63/88] w-full rounded-[9px]" />
                  <span className={`line-clamp-2 leading-[1.3] text-[color:var(--fg)] ${phone ? "text-[12px]" : "text-[11.5px]"}`}>{g.name}</span>
                </button>
              ))}
            </div>
            <div className="flex flex-col gap-[8px]">
              {panel.sleeves && (
                <p className={`m-0 leading-[1.55] ${phone ? "text-[13px] text-[color:var(--fg-body)]" : "text-[12.5px] text-[color:var(--fg-muted)]"}`}>{copy.view.sleeves}</p>
              )}
              <button
                type="button"
                onClick={p.onNoneOfThese}
                className="min-h-[44px] border-0 bg-transparent p-0 text-left text-[13.5px] text-[color:var(--accent-text)]"
              >
                {copy.view.noneOfThese}
              </button>
            </div>
          </div>
        </div>
      );
  }
}

const TRACK = "relative h-[8px] overflow-hidden rounded-[4px] bg-[color:var(--elevated)]";
const FILL = "absolute inset-y-0 left-0 block rounded-[4px] bg-[color:var(--accent)]";

/**
 * The loading bar (loading addendum, call 1 and Accessibility): on loading L1 it fills with the model bytes, valued
 * 0-100 and named `barLabel`; on loading L2 it sits full with a highlight running along it and no value; on loading L4,
 * or where no total is known, it runs indeterminate (the card search's sweep, its end set for this fill) with no
 * figures; L4's bar is named by its heading (`aria-labelledby`), which says the same words. The figure under it is
 * hidden from the live region, so its changes are never read aloud: the progressbar carries the value.
 */
function LoadingBar({ loading, headId }: { loading: ScanLoading; headId: string }) {
  const indeterminate = loading.kind === "reopen" || (loading.kind === "download" && loading.total === null);
  if (indeterminate) {
    return (
      <div
        role="progressbar"
        {...(loading.kind === "reopen" ? { "aria-labelledby": headId } : { "aria-label": copy.loading.barLabel })}
        className={TRACK}
      >
        <i className={`${FILL} anim-creep`} />
      </div>
    );
  }
  const { done, total } = loading;
  const almost = loading.kind === "almost";
  const value = almost || !total ? 100 : Math.min(100, Math.floor((done / total) * 100));
  // Loading bars never fill: the drawn bar stops at 95% (the scanner opening replaces it); the progressbar keeps the true count.
  const drawn = Math.min(95, value);
  return (
    <div className="flex flex-col gap-[8px]">
      <div
        role="progressbar"
        aria-label={copy.loading.barLabel}
        aria-valuemin={almost ? undefined : 0}
        aria-valuemax={almost ? undefined : 100}
        aria-valuenow={almost ? undefined : value}
        className={TRACK}
      >
        <i className={FILL} style={{ width: `${drawn}%` }}>
          {almost && <span aria-hidden="true" className="anim-scan-shim absolute inset-0 motion-reduce:hidden" />}
        </i>
      </div>
      {total !== null && (
        <p aria-hidden="true" className="m-0 font-mono text-[12.5px] text-[color:var(--fg-muted)]">
          {copy.loading.size(done, total).map((part, i) =>
            part.strong ? <b key={i} className="font-medium text-[color:var(--fg)]">{part.text}</b> : <span key={i}>{part.text}</span>,
          )}
        </p>
      )}
    </div>
  );
}

export function Thumb({ guess, className }: { guess: ScanGuess; className: string }) {
  return (
    <span className={`block overflow-hidden bg-[color:var(--elevated)] shadow-[inset_0_0_0_1px_rgba(0,0,0,.35)] ${className}`}>
      {guess.imageUri && <img src={guess.imageUri} alt="" className="h-full w-full object-cover" />}
    </span>
  );
}

/**
 * The confirmation, one panel for as long as its card is held up (Hugh, 2026-12-27: it used to give way to a second panel
 * after 0.8s, which read as a flicker). The sure panel's own shape: the card, its check and name, its count once there
 * is more than one, and how to add another copy, there from the first frame.
 */
function AddedPanel(p: ScannerViewProps & { panel: Extract<ScanPanel, { kind: "added" }>; box: string }) {
  const phone = p.layout === "phone";
  const { guess, count, owned } = p.panel;
  // A token's next copy is a tap on the pick, which comes back by itself.
  const token = guess.kind === "token";
  // Words sit under the card at every width, where the name keeps its line; only a button sits beside it on desktop.
  const beside = !phone && !token && p.mode !== "fast";
  const more = token ? <p className={BODY}>{copy.view.next}</p> : <AddPress {...p} quiet wide={!beside} label={copy.again.addAnother} />;
  return (
    <div data-testid="scan-panel" data-state="added" className={p.box}>
      <div className="flex items-center gap-[14px]">
        <Thumb guess={guess} className={`flex-none rounded-[6px] shadow-[0_6px_14px_rgba(0,0,0,.4)] ${phone ? "h-[89px] w-[64px]" : "h-[70px] w-[50px]"}`} />
        <div className="flex min-w-0 flex-1 flex-col gap-[4px]">
          <p className="m-0 text-[16px] font-semibold text-[color:var(--fg)]">
            <span aria-hidden="true" className="text-[color:var(--success)]">✓ </span>
            {copy.view.added(guess.name)}
          </p>
          <span className="font-mono text-[11px] text-[color:var(--fg-faint)]">{guess.typeLine}</span>
          {/* (token scan pick A3) A token already held: the count it lands at, the Add cards line's own words. */}
          {owned ? (
            <span className="font-mono text-[12px] text-[color:var(--fg-muted)]">{collectionEditCopy.add.owned(owned.have, owned.after)}</span>
          ) : (
            count > 1 && <span className="whitespace-nowrap font-mono text-[12px] text-[color:var(--success)]">{`×${count.toLocaleString("en-US")}`}</span>
          )}
        </div>
        {beside && more}
      </div>
      {!beside && more}
    </div>
  );
}

/**
 * How a sure or added card takes its press. Auto has none (Hugh, 2026-10-16): a sure card goes on by itself, and one
 * that never left the frame is not taken again, so it says how to add another.
 */
function AddPress(p: ScannerViewProps & { label: string; quiet: boolean; held?: boolean; wide?: boolean }) {
  const phone = p.layout === "phone";
  // This press is down: a release adds only the press it ends, never one that began elsewhere or slid off.
  const down = useRef(false);
  if (p.mode === "fast") {
    return (
      <p role="status" className={`m-0 leading-[1.5] ${phone ? "text-[14px]" : p.wide ? "text-[13px]" : "max-w-[220px] text-[13px]"} text-[color:var(--fg-body)]`}>
        {copy.view.takeOut}
      </p>
    );
  }
  return (
    <button
      type="button"
      data-held={p.held ? "" : undefined}
      onPointerDown={(e) => {
        // Only the primary button holds and adds: a right-click opens the context menu and nothing else.
        if (e.button !== 0) return;
        // A touch captures the pointer to the button, so sliding off would never leave it: let go of the capture,
        // and the finger's leave cancels the hold as the design asks.
        if (e.currentTarget.hasPointerCapture?.(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
        down.current = true;
        p.onHold();
      }}
      onPointerUp={(e) => {
        // A release adds only the press it ends: a press that began elsewhere, or was cancelled by sliding off, adds
        // nothing (keys and assistive tech have their own paths below).
        if (e.button !== 0 || !down.current) return;
        down.current = false;
        const r = e.currentTarget.getBoundingClientRect();
        const inside = r.width === 0 || (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom);
        if (inside) p.onAdd();
        else p.onCancelHold();
      }}
      onPointerLeave={() => {
        if (!down.current) return;
        down.current = false;
        p.onCancelHold();
      }}
      onPointerCancel={() => {
        down.current = false;
        p.onCancelHold();
      }}
      // Assistive tech that activates with a click and no pointer (detail 0) still adds; a pointer's click is the
      // pointerup above, so it is not counted twice.
      onClick={(e) => {
        if (e.detail === 0) p.onAdd();
      }}
      onKeyDown={(e) => {
        if ((e.key === "Enter" || e.key === " ") && !e.repeat) {
          e.preventDefault();
          p.onAdd();
        } else if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
        }
      }}
      className={
        !phone
          ? BIG_DESK
          : p.quiet
            ? BIG_OUTLINE
            : `${BIG} ${p.held ? "scale-[.985] bg-[color:var(--accent-strong)]" : ""}`
      }
    >
      {p.label}
    </button>
  );
}

function SurePanel(p: ScannerViewProps & { panel: Extract<ScanPanel, { kind: "sure" }>; box: string }) {
  const phone = p.layout === "phone";
  const { guess, held, again } = p.panel;
  const label = again?.kind === "duplicate" ? copy.again.addAnother : again?.kind === "second" ? copy.again.addSecond : copy.view.add;
  const press = <AddPress {...p} label={label} quiet={again?.kind === "duplicate"} held={held} />;
  return (
    <div data-testid="scan-panel" data-state="sure" className={p.box}>
      {held && phone && (
        <span className="absolute right-[14px] top-[14px] rounded-[4px] border border-[color:var(--warning)] px-[6px] py-[2px] font-mono text-[10px] uppercase tracking-[.14em] text-[color:var(--warning)]">
          {copy.view.held}
        </span>
      )}
      <div className="flex items-center gap-[14px]">
        <Thumb guess={guess} className={`flex-none rounded-[6px] shadow-[0_6px_14px_rgba(0,0,0,.4)] ${phone ? "h-[89px] w-[64px]" : "h-[70px] w-[50px]"}`} />
        <div className="flex min-w-0 flex-1 flex-col gap-[4px]">
          <b className="text-[16px] font-semibold text-[color:var(--fg)]">{guess.name}</b>
          <span className="font-mono text-[11px] text-[color:var(--fg-faint)]">{guess.typeLine}</span>
          {again?.kind === "duplicate" && again.count > 0 && <span className="whitespace-nowrap font-mono text-[12px] text-[color:var(--success)]">{copy.again.stillOn(again.count)}</span>}
          {again?.kind === "second" && <span className="font-mono text-[11px] text-[color:var(--fg-faint)]">{copy.again.already(again.count)}</span>}
        </div>
        {!phone && press}
      </div>
      {phone && press}
    </div>
  );
}

function Tray({ count, flipTo, onReview }: { count: number; flipTo: string | null; onReview: () => void }) {
  const empty = count === 0;
  return (
    <div className="absolute inset-x-0 bottom-0 z-[4] flex h-[84px] items-center gap-[12px] border-t-[1px] border-t-[color:var(--border)] bg-[color:var(--bg)] px-[14px] pb-[8px]">
      {!empty && <CountCard count={count} flipTo={flipTo} />}
      <span data-testid="scan-tray-count" className={`flex-1 text-[14px] ${empty ? "text-[color:var(--fg-faint)]" : "text-[color:var(--fg-body)]"}`}>
        {empty
          ? copy.view.emptyList
          : copy.view.onList(count).map((part, i) =>
              part.strong ? (
                <b key={i} className="font-semibold text-[color:var(--fg)]">
                  {part.text}
                </b>
              ) : (
                <span key={i}>{part.text}</span>
              ),
            )}
      </span>
      <button
        type="button"
        aria-disabled={empty || undefined}
        onClick={empty ? undefined : onReview}
        className={`h-[48px] rounded-[10px] border-0 bg-[color:var(--accent)] px-[20px] text-[15px] font-semibold text-[color:var(--bg)] ${empty ? "opacity-50" : ""}`}
      >
        {empty ? copy.view.reviewEmpty : copy.view.review(count)}
      </button>
    </div>
  );
}

/**
 * Three fanned cards, the front one carrying the count. While `flipTo` is set (the hook holds it about 0.8s after an
 * add) the front card turns to show the added card's image; under reduced motion it never turns and the count just
 * ticks, as READINESS says both animations drop.
 */
function CountCard({ count, flipTo }: { count: number; flipTo: string | null }) {
  const back = "absolute top-[4px] h-[45px] w-[32px] rounded-[4px] shadow-[0_2px_6px_rgba(0,0,0,.5)]";
  return (
    <span aria-hidden="true" className="relative h-[52px] w-[62px] flex-none">
      <span className={`${back} left-[2px] -rotate-[8deg] border border-[color:var(--border-strong)] bg-[color:var(--elevated)]`} />
      <span className={`${back} left-[13px] -rotate-[1deg] border border-[color:var(--border-dashed)] bg-[color:var(--surface-raised)]`} />
      <span
        data-testid="scan-count-card"
        data-flip={flipTo ? "" : undefined}
        className={`${back} left-[24px] flex rotate-[7deg] items-center justify-center overflow-hidden border border-[color:var(--accent)] bg-[color:color-mix(in_srgb,var(--accent)_14%,var(--surface))] font-display text-[17px] font-bold text-[color:var(--accent-text)] transition-transform duration-300 motion-reduce:transition-none ${
          flipTo ? "motion-safe:[transform:rotate(7deg)_perspective(200px)_rotateY(18deg)]" : ""
        }`}
      >
        {flipTo ? (
          <>
            <img src={flipTo} alt="" className="hidden h-full w-full object-cover motion-safe:block" />
            <span className="motion-safe:hidden">{count}</span>
          </>
        ) : (
          count
        )}
      </span>
    </span>
  );
}

function CameraBlocked(p: ScannerViewProps) {
  if (p.layout === "desk") {
    return (
      <section data-testid="scanner" data-layout="desk" className="mx-[22px] flex flex-col overflow-hidden rounded-[12px] border border-[color:var(--border-strong)] bg-[color:var(--surface-sunken)]">
        <DeskHead {...p} withMode={false} />
        <div className="flex flex-col items-start gap-[12px] px-[16px] py-[22px]">
          <CameraIcon size={44} radius={12} />
          <b className="font-display text-[18px] font-bold text-[color:var(--fg)]">{copy.camera.noWebcamTitle}</b>
          <p className="m-0 text-[13px] leading-[1.55] text-[color:var(--fg-muted)]">{copy.camera.noWebcamBody}</p>
          {p.onChoosePhotos && (
            <button type="button" onClick={p.onChoosePhotos} className={BIG_DESK}>
              {copy.camera.choosePhotos}
            </button>
          )}
        </div>
      </section>
    );
  }
  return (
    <section data-testid="scanner" data-layout="phone" className="absolute inset-0 z-40 flex flex-col bg-[color:var(--bg)]">
      <div className="relative h-[60px] px-[12px] pt-[12px]">
        <button type="button" data-scan-close="" aria-label={copy.close} onClick={p.onClose} className={`${ROUND} bg-[color:var(--elevated)] text-[15px] text-[color:var(--fg)]`}>
          ✕
        </button>
      </div>
      {/* On a short screen the body scrolls, so Choose photos below it is never pushed out of reach. */}
      <div className="flex min-h-0 flex-1 flex-col gap-[16px] overflow-y-auto px-[22px] py-[24px]">
        <span className="mt-[30px]">
          <CameraIcon size={56} radius={14} />
        </span>
        <h3 className="m-0 font-display text-[24px] font-bold text-[color:var(--fg)]">{copy.camera.blockedTitle}</h3>
        <p className="m-0 text-[15px] leading-[1.6] text-[color:var(--fg-body)]">{copy.camera.blockedBody}</p>
        {p.onChoosePhotos && <p className="m-0 text-[13px] leading-[1.6] text-[color:var(--fg-muted)]">{copy.camera.photosLine}</p>}
      </div>
      {p.onChoosePhotos && (
        <div className="flex flex-none flex-col gap-[10px] px-[22px] pb-[22px] pt-[14px]">
          <button type="button" onClick={p.onChoosePhotos} className={BIG_OUTLINE}>
            {copy.camera.choosePhotos}
          </button>
        </div>
      )}
    </section>
  );
}

function CameraIcon({ size, radius }: { size: number; radius: number }) {
  return (
    <span
      className="flex items-center justify-center bg-[color:var(--elevated)] text-[color:var(--warning)]"
      style={{ width: size, height: size, borderRadius: radius }}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
        <circle cx="12" cy="13" r="3.5" />
      </svg>
    </span>
  );
}

/** The printings on the way: `PrintingRegion`'s own line and tiles, one row on a phone and three across on the desktop. */
function PrintingsLoading({ phone }: { phone: boolean }) {
  return (
    <LoadingShapes label={copy.view.loadingPrintings} className="border-t border-dashed border-[color:var(--border-dashed)] pt-[12px]">
      <LineShape w={210} line={20} />
      <div className={`mt-[16px] ${phone ? "flex gap-[10px] overflow-hidden py-[4px]" : "grid grid-cols-3 gap-[16px]"}`}>
        {Array.from({ length: phone ? 4 : 3 }, (_, i) => (
          <div key={i} className={phone ? "w-[96px] shrink-0" : ""}>
            <span className="block aspect-[63/88] w-full rounded-[10px] bg-[color:var(--elevated)]" />
            <LineShape w="82%" line={18} className="mt-[7px]" />
            {phone ? <LineShape w="54%" line={18} /> : null}
            <LineShape w="46%" h={8} line={16} className="mt-[2px]" />
          </div>
        ))}
      </div>
    </LoadingShapes>
  );
}

/**
 * Normal's printing step, in the camera. With the printings the server scored for the scan (`orderPrintings`), the step
 * leads with them, best first and the best selected, behind `Show all printings`, and Add this printing takes the
 * selection (Hugh, 2026-10-16). Without them (a server built before the scores) every printing is drawn and a tap
 * takes it, as before. Tiles draw Scryfall's small picture, the one the scanner fetched ahead as the card was answered.
 */
function ChoosePrintings({ guess, choices, phone, onChoose }: { guess: ScanGuess; choices: PrintingChoice[]; phone: boolean; onChoose: (c: PrintingChoice) => void }) {
  const order = orderPrintings(choices, guess.printings ?? []);
  const scored = order.short.length > 0;
  const [selected, setSelected] = useState<string | null>(order.preselected?.scryfallId ?? null);
  const thumbs = choices.map((c) => (c.imageUri ? { ...c, imageUri: scanThumb(c.imageUri) } : c));
  const pick = thumbs.find((c) => c.scryfallId === selected) ?? null;
  return (
    <>
      {/* The desktop's grid scrolls in its own box, so a card with many printings never pushes Not this card out of
          the scanner's panel, which clips: the box is capped, and shrinks below the cap (min-h-0, in a panel that
          shrinks too) when the sheet is shorter. The phone's one row scrolls sideways. */}
      <div data-testid="scan-printings" className={phone ? "min-w-0" : "max-h-[min(320px,40dvh)] min-h-0 overflow-y-auto"}>
        <PrintingRegion
          role="choose"
          source="catalog"
          layout={phone ? "row" : "grid"}
          id={`scan-printings-${guess.oracleId}`}
          printings={thumbs}
          intro={phone ? chooseCopy.introPhone(choices.length) : chooseCopy.intro(choices.length)}
          cardName={guess.name}
          colorIdentity={[]}
          onPick={(c) => (scored ? setSelected(c.scryfallId) : onChoose(choices.find((x) => x.scryfallId === c.scryfallId) ?? c))}
          autoFocus={!phone}
          {...(scored ? { selected, shortList: order.short.map((c) => c.scryfallId) } : {})}
        />
      </div>
      {scored && (
        <button
          type="button"
          disabled={!pick}
          onClick={() => {
            const c = choices.find((x) => x.scryfallId === selected);
            if (c) onChoose(c);
          }}
          className="min-h-[44px] self-start rounded-[10px] border-0 bg-[color:var(--accent)] px-[18px] text-[14px] font-semibold text-[color:var(--bg)] disabled:opacity-50"
        >
          {copy.view.addPrinting}
        </button>
      )}
    </>
  );
}
