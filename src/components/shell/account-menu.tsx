"use client";
// AccountMenu — #35 branded account menu, replacing Clerk's stock <UserButton>
// dropdown. One trigger component serves all three call sites (rail foot,
// mobile header, /commanders mobile header); the `panel` prop says which
// surface it opens, because each call site is already breakpoint-gated and
// therefore only ever reaches one of them.
//
// Property table: docs/superpowers/design-tables/user-menu.md
// Corrections from design/design_handoff_the99_user_menu/READINESS.md are
// applied here and marked RD§n; the handoff itself is left verbatim.

import { captureClientError } from "../../lib/sentry/capture-client";
import { inertExemptProps } from "@/lib/a11y/inert-page";
import { forgetThisDevice } from "../../lib/push/forget-device";
import { clearSavedFields } from "../ui/saved-fields";
import { useEffect, useId, useRef, useState, type RefObject } from "react";
import { usePathname, useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { useClerk, useUser } from "@clerk/nextjs";
import { clearRecent } from "../../lib/card-search/recent";
import { clearUnsavedCards, readUnsavedCards, writeUnsavedCards } from "../../lib/collection/unsaved-cards";
import { leaveDialogsForNavigation, useDialogA11y } from "../../lib/a11y/dialog";
import { useMomentHold } from "../../lib/moments/hold";
import { TargetBox } from "../discovery/targets-provider";
import Link from "next/link";
import { shellCopy } from "../../lib/copy/shell";
import { aboutMenuCopy } from "../../lib/copy/about";
import { rulesCopy } from "../../lib/copy/rules";
import { adminCopy } from "../../lib/copy/admin";
import { tourAgainCopy } from "../../lib/copy/discovery";
import { tourHrefFrom } from "../../lib/discovery/tour-route";
import { accountIdentity, withOwnFace, type AccountIdentity, type OwnHeaderFace } from "../../lib/shell/identity";
import { FaceArt } from "../social/face";
import { SignaturePicker, type SignaturePick } from "../social/signature-picker";
import { setCommanderAction } from "../../app/friends/actions";
import { socialCopy } from "../../lib/copy/social";
import type { OwnCommander } from "../../lib/social/friends";
import { ART_CROP_TRIM } from "../ui/art-crop-trim";
import { ThemeRow, ThemesSheet } from "./theme-picker";
import type { ThemeKey } from "../../lib/theme/themes";
import { usePendingPush } from "./pending-push";
import { CreditChip } from "./credit-chip";
import { chipAction } from "../../app/credits/actions";
import type { ChipState } from "../../lib/payments/chip-rule";
import { clearSignOutPressed, noteSignOutPressed } from "../../lib/analytics/sign-out-evidence";
import { waiting } from "../ui/pending-mark";
import { FLOOR_PHONE } from "../ui/held-height";
import { SheetGrabber } from "../ui/sheet-grabber";
import { useSheetDrag } from "../ui/sheet-drag";

const { signOut: signOutLabel, triggerLabel, settings: settingsLabel } = shellCopy.accountMenu;

// About sits first and carries no badge, at any width, ever: Home's banner is
// the notification, so a dot here would announce a thing the reader has
// already been shown.
const aboutLabel = aboutMenuCopy.label;

type PanelKind = "popover" | "sheet";

/** 6×6 rotated diamond that leads each menu item. Decorative (X8). */
function ItemDiamond({ danger }: { danger?: boolean }) {
  return (
    <span
      aria-hidden
      className="inline-block h-[6px] w-[6px] shrink-0 rotate-45"
      style={{ background: danger ? "var(--danger)" : "var(--accent)" }}
    />
  );
}

type MenuItemsProps = {
  kind: PanelKind;
  busy: boolean;
  onSignOut: () => void;
  /** The About row navigates client-side, so the panel has to be dismissed on
   *  the way out — otherwise the popover, or the sheet with its backdrop and
   *  focus trap, stays mounted over the destination. */
  onClose: () => void;
  /** Leaves for /about. Owned by `AccountMenu`, which outlives the panel: the press closes the
   *  panel and the link with it, and a link that is gone cannot report its navigation pending. */
  onAbout: () => void;
  /** Leaves for /rules, as `onAbout` leaves for /about. */
  onRules: () => void;
  /** The admin's environment when this reader holds the door (admin STATES D1), else null: no row. */
  admin: string | null;
  /** Leaves for /admin, as `onAbout` leaves for /about. */
  onAdmin: () => void;
  /** Leaves for /settings, as `onAbout` leaves for /about. */
  onSettings: () => void;
  /** The credit chip (M1b), or null: absent for a reader who does not see credits. */
  chip: ChipState | null;
  /** Leaves for /credits, as `onAbout` leaves for /about. */
  onCredits: () => void;
  /** Where the tour row points: this page's own tour where it has one, else Home's (`tourHrefFrom`). */
  tourHref: string;
  /** Leaves for `tourHref`, read again at the press so the page's other parameters ride along, as `onAbout` leaves for /about. */
  onTour: () => void;
};

/**
 * The `role="menuitem"` children (About, the tour, Settings, then Admin where it is drawn, then Sign out),
 * shared by both panels. Roving focus:
 * exactly one item is tabbable at a time and ↑/↓ move between them with wrap
 * (X11). Table ambiguity 3 — the handoff specs hover but no roving-focus
 * visual, so focus reuses the hover background rather than inventing one.
 */
function MenuItems({ kind, busy, onSignOut, onClose, onAbout, onRules, admin, onAdmin, onSettings, tourHref, onTour }: MenuItemsProps) {
  const popover = kind === "popover";
  const [active, setActive] = useState(0);
  // About first, then the tour, then Settings in the row Friends had before it moved into the bar, Admin after them where it applies.
  const links: { href: string; label: string; trailing: string | null; go: () => void }[] = [
    { href: "/about", label: aboutLabel, trailing: null, go: onAbout },
    // Rules is a reference players reach for mid-game, so it is one press into the menu, not inside About (rules R2).
    { href: "/rules", label: rulesCopy.ways.menu, trailing: null, go: onRules },
    // The tour taken again sits directly under About, drawn as that row is (plan decision 6).
    { href: tourHref, label: tourAgainCopy.menu, trailing: null, go: onTour },
    // Friends is in the bar, so Settings takes its row, in the same place, and the menu keeps its count of rows
    // (menu and Home handoff, R1 Menu 3).
    { href: "/settings", label: settingsLabel, trailing: null, go: onSettings },
    ...(admin ? [{ href: "/admin", label: adminCopy.door.label, trailing: admin, go: onAdmin }] : []),
  ];
  const buttons = [
    { label: signOutLabel, onClick: onSignOut, danger: true },
  ];
  // One ref per item, sized from the lists rather than written out (E9): the row count was two for this
  // menu's whole life and is four or five now, and a ref list or a modulo hard-coded to one count wraps
  // focus into the wrong row silently. Typed as the common supertype so one `move` can focus any of them.
  const refs = useRef<(HTMLElement | null)[]>([]);
  const count = links.length + buttons.length;

  function move(delta: number) {
    const next = (active + delta + count) % count;
    setActive(next);
    refs.current[next]?.focus();
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      move(1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      move(-1);
    }
  }

  // About, the tour, Settings and Admin are real links, not buttons that route: they go somewhere,
  // so they should open in a new tab when a reader asks them to. Sign out acts on
  // the session and has no URL to offer. Account management lives in Settings
  // (account in Settings handoff, README call 2), so the menu has no row for it.
  const rowClass = (i: number) =>
    `flex w-full items-center text-left text-[color:var(--fg)] transition-colors duration-[120ms] hover:bg-[color:var(--elevated)] focus-visible:bg-[color:var(--elevated)] aria-disabled:cursor-default ${
      popover
        ? "gap-[11px] rounded-lg px-3 py-[11px] text-[14px]"
        : // Sheet rows are divided; the first row has no top rule.
          `gap-3 px-[6px] py-[15px] text-[15px] ${
            i === 0 ? "" : "border-t border-solid border-[color:var(--border)]"
          }`
    }`;

  return (
    <>
      {links.map((link, i) => (
        <Link
          key={link.href}
          ref={(el) => {
            refs.current[i] = el;
          }}
          href={link.href}
          role="menuitem"
          tabIndex={active === i ? 0 : -1}
          onFocus={() => setActive(i)}
          onKeyDown={onKeyDown}
          // `aria-disabled` ANNOUNCES the state; it does not enforce it, and an
          // anchor has no `disabled`. Both halves are needed or the row says it
          // is unavailable and navigates anyway, racing the sign-out it claims
          // to be waiting for.
          aria-disabled={busy || undefined}
          onClick={(e) => {
            if (busy) {
              e.preventDefault();
              return;
            }
            // A modified press opens a new tab and navigates nothing here.
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
              onClose();
              return;
            }
            e.preventDefault();
            link.go();
          }}
          className={rowClass(i)}
        >
          <ItemDiamond />
          <span>{link.label}</span>
          {/* The environment, named again by the page head, so hidden from the row's name. */}
          {link.trailing && (
            <span aria-hidden className="ml-auto font-mono text-[10.5px] text-[color:var(--fg-faint)]">{link.trailing}</span>
          )}
        </Link>
      ))}
      {buttons.map((item, i) => (
        <button
          key={item.label}
          ref={(el) => {
            refs.current[links.length + i] = el;
          }}
          type="button"
          role="menuitem"
          tabIndex={active === links.length + i ? 0 : -1}
          {...waiting(busy)}
          onFocus={() => setActive(links.length + i)}
          onKeyDown={onKeyDown}
          onClick={() => {
            if (!busy) item.onClick();
          }}
          className={rowClass(links.length + i)}
        >
          <ItemDiamond danger={item.danger} />
          <span>{item.label}</span>
        </button>
      ))}
    </>
  );
}

type PanelProps = MenuItemsProps & {
  identity: AccountIdentity;
  /** The signature card's art for the head's avatar, or null for initials. */
  art: string | null;
  panelId: string;
  nameId: string;
  theme: ThemeKey;
  onClose: () => void;
  /** The face is the press that opens the signature picker (small items 12, item 2): the card behind it, and the opener. */
  commander: OwnCommander | null;
  onPickFace: () => void;
  onThemes: () => void;
  themeRef: RefObject<HTMLButtonElement | null>;
  faceRef: RefObject<HTMLButtonElement | null>;
};

/** Desktop popover (S5). No backdrop and no scroll lock — a menu, not a modal. */
function AccountPopover(props: PanelProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  useDialogA11y(ref, props.onClose, { lockScroll: false, initialFocusRef: props.themeRef });
  // No scroll lock, so the menu tells the moments itself that it is open over the page.
  useMomentHold(true);

  return (
    <div
      ref={ref}
      // 300px, not the 216px this menu shipped at: §C draws the picker's 3-up
      // grid inside a 300px popover, and at 216px the three chips fall to 61px,
      // which no theme name survives.
      className="anim-menu-in absolute bottom-[calc(100%+8px)] left-0 z-20 w-[300px] p-2"
      style={{
        background: "var(--surface-raised)",
        border: "1px solid var(--border-strong)",
        borderRadius: 14,
        boxShadow: "0 20px 50px rgba(0,0,0,0.6)",
      }}
    >
      <div
        className="flex items-center gap-3"
        style={{ padding: "12px 12px 14px", borderBottom: "1px solid var(--border)" }}
      >
        <FaceButton commander={props.commander} onPick={props.onPickFace} faceRef={props.faceRef}>
          <Avatar identity={props.identity} art={props.art} size={44} radius={12} fontSize={14} />
        </FaceButton>
        <div className="min-w-0">
          <div
            id={props.nameId}
            className="truncate font-semibold"
            style={{ fontSize: 14, color: "var(--fg)" }}
          >
            {props.identity.name}
          </div>
          {props.identity.email && (
            <div
              className="truncate font-mono"
              // RD§1: the handoff's --fg-faint was 4.42:1 here and failed AA when this was ruled.
              // --fg-muted is 8.48:1. Do not fix this by enlarging the text.
              style={{ fontSize: 11, color: "var(--fg-muted)", marginTop: 2 }}
            >
              {props.identity.email}
            </div>
          )}
          {props.chip && <CreditChip chip={props.chip} sheet={false} onGo={props.onCredits} />}
        </div>
      </div>
      {/* Neither the identity header nor the picker is a menu item, so both sit
          outside role="menu" rather than as foreign content inside it — the same
          split the sheet makes with its dialog wrapper. A radiogroup in
          particular cannot legally live inside a menu. */}
      <ThemeRow current={props.theme} sheet={false} onOpen={props.onThemes} rowRef={props.themeRef} />
      <div
        id={props.panelId}
        role="menu"
        aria-labelledby={props.nameId}
        className="mt-[8px] flex flex-col gap-[2px] pt-[8px]"
        style={{ borderTop: "1px solid var(--border)" }}
      >
        <MenuItems {...props} />
      </div>
    </div>
  );
}

/** Mobile bottom sheet (S8) + its backdrop (S9). */
function AccountSheet(props: PanelProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  useDialogA11y(ref, props.onClose, { initialFocusRef: props.themeRef });
  const drag = useSheetDrag(true, props.onClose);

  // Portalled to the body (card search plan PR B): the phone header that opens it is a fixed, translated layer while
  // quick return has it back over the page, which would make it the backdrop's containing block and trap both under
  // the tab bar.
  if (typeof document === "undefined") return null;
  return createPortal(
    <div {...inertExemptProps} className="contents">
      <div
        // A visual dismiss target only — the sheet carries the semantics.
        aria-hidden
        // z-45, not z-40: TabBar is z-40 and paints later in the DOM, so an
        // equal layer would leave the tab bar sitting on top of the backdrop.
        className="anim-backdrop-in fixed inset-0 z-[45]"
        // RD§5 gives a fixed near-black at 0.72. Every shipped overlay mixes the
        // canvas at that alpha instead, so a lighter theme dims rather than blackens.
        style={{ background: "color-mix(in oklab, var(--bg) 72%, transparent)" }}
        onClick={props.onClose}
      />
      {/* `aria-modal` is only valid on a dialog, so the sheet is a modal dialog
          that contains the menu rather than a menu claiming to be modal. Same
          semantics the handoff asks for (X7), expressed legally. */}
      <div
        ref={ref}
        id={props.panelId}
        role="dialog"
        aria-modal="true"
        aria-labelledby={props.nameId}
        className={`anim-sheet-up fixed inset-x-0 bottom-0 z-50 ${FLOOR_PHONE}`}
        style={{
          // RD§2: the handoff gives a bare surface hex; that is --surface.
          background: "var(--surface)",
          borderTop: "1px solid var(--border-strong)",
          borderRadius: "20px 20px 0 0",
          // The 26px bottom pad sits on top of the safe area, not instead of it.
          padding: "20px 20px calc(26px + env(safe-area-inset-bottom))",
          ...drag.style,
        }}
      >
        <SheetGrabber handlers={drag.handle} className="touch-none cursor-grab -mt-[20px] pt-[20px] md:flex" barClassName="mb-[20px]" />
        <div
          className="flex items-center gap-[14px]"
          style={{ paddingBottom: 18, borderBottom: "1px solid var(--border)" }}
        >
          <FaceButton commander={props.commander} onPick={props.onPickFace} faceRef={props.faceRef}>
            <Avatar identity={props.identity} art={props.art} size={48} radius={14} fontSize={15} />
          </FaceButton>
          <div className="min-w-0">
            <div
              id={props.nameId}
              className="truncate font-semibold"
              style={{ fontSize: 16, color: "var(--fg)" }}
            >
              {props.identity.name}
            </div>
            {props.identity.email && (
              <div
                className="truncate font-mono"
                // 4.57:1 on --surface — passes, so left as specified (RD§1).
                style={{ fontSize: 12, color: "var(--fg-faint)", marginTop: 2 }}
              >
                {props.identity.email}
              </div>
            )}
            {props.chip && <CreditChip chip={props.chip} sheet onGo={props.onCredits} />}
          </div>
        </div>
        <ThemeRow current={props.theme} sheet onOpen={props.onThemes} rowRef={props.themeRef} />
        <div
          role="menu"
          aria-labelledby={props.nameId}
          className="mt-[10px] flex flex-col pt-[6px]"
          style={{ borderTop: "1px solid var(--border)" }}
        >
          <MenuItems {...props} />
        </div>
      </div>
    </div>,
    document.body,
  );
}

/**
 * What an account frame holds (friends link V1, V2): the signature card's art, clipped one pixel inside the frame's
 * radius so the hairline stays whole, else the initials. The trigger and both menu heads draw it.
 */
function AccountFace({ art, initials, radius }: { art: string | null; initials: string; radius: number | string }) {
  if (!art) return <>{initials}</>;
  return (
    <span className={`flex h-full w-full overflow-hidden ${ART_CROP_TRIM.box}`} style={{ borderRadius: radius }}>
      <FaceArt art={art} />
    </span>
  );
}

function Avatar({
  identity,
  art,
  size,
  radius,
  fontSize,
}: {
  identity: AccountIdentity;
  art: string | null;
  size: number;
  radius: number;
  fontSize: number;
}) {
  return (
    <span
      aria-hidden
      data-face={art ? "art" : "initials"}
      className="flex shrink-0 items-center justify-center overflow-hidden font-mono"
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        fontSize,
        background: "var(--bg)",
        border: "1px solid var(--accent)",
        color: "var(--accent-text)",
      }}
    >
      <AccountFace art={art} initials={identity.initials} radius={radius - 1} />
    </span>
  );
}

/**
 * The head's face as a press (small items 12, item 2): the Avatar in a button with Friends' head badge, a dashed 22px round
 * `✎` with a card or `+` without one. It names the same strings Friends' face does. Not a menu row: the menu gains none.
 */
function FaceButton({ commander, onPick, faceRef, children }: { commander: OwnCommander | null; onPick: () => void; faceRef: RefObject<HTMLButtonElement | null>; children: React.ReactNode }) {
  const c = socialCopy.signature;
  return (
    <button
      ref={faceRef}
      type="button"
      onClick={onPick}
      aria-label={commander ? c.changeAria(commander.name) : c.choose}
      data-face-button=""
      className="relative flex flex-none cursor-pointer items-center justify-center border-0 bg-transparent p-0 focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-[color:var(--accent)]"
    >
      {children}
      <span aria-hidden className="absolute -bottom-[5px] -right-[5px] flex h-[22px] w-[22px] items-center justify-center rounded-full bg-[color:var(--elevated)] text-[11px] leading-none text-[color:var(--fg)] [border:1px_dashed_var(--border-dashed)]">
        {commander ? "\u270E" : "+"}
      </span>
    </button>
  );
}

export function AccountMenu({
  panel,
  theme,
  adminDoor = false,
  adminEnv,
  credits = null,
  face = null,
}: {
  panel: PanelKind;
  theme: ThemeKey;
  /** Computed on the server against `ADMIN_USER_IDS`; only this boolean reaches the client. */
  adminDoor?: boolean;
  /** The admin's environment, named at the row's end. Read only with the door. */
  adminEnv?: string;
  /** The credit chip, read per request by the shell (plan E10) and re-read on every open. */
  credits?: ChipState | null;
  /** The player's own display name and signature art (friends link G9), read by the shell; null keeps Clerk's name. */
  face?: OwnHeaderFace | null;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const { user } = useUser();
  const clerk = useClerk();
  const panelId = useId();
  const nameId = useId();

  const identity = withOwnFace(accountIdentity({
    firstName: user?.firstName,
    lastName: user?.lastName,
    fullName: user?.fullName,
    email: user?.primaryEmailAddress?.emailAddress,
  }), face);
  const art = face?.art ?? null;
  // The signature picker, opened over the menu from the head's face (small items 12, item 2). Save or ✕ returns to the menu
  // with focus on the face. A save closes the picker once the write lands; the shell redraws the head and the trigger.
  const router = useRouter();
  const [picking, setPicking] = useState(false);
  const faceRef = useRef<HTMLButtonElement>(null);
  const [theming, setTheming] = useState(false);
  const themeRef = useRef<HTMLButtonElement>(null);
  async function saveFace(pick: SignaturePick | null): Promise<boolean> {
    const out = await setCommanderAction(pick?.oracleId ?? null, pick?.printingId ?? null).catch((e) => {
      captureClientError("shell.account-face", e);
      return null;
    });
    if (!out?.ok) return false;
    setPicking(false);
    router.refresh();
    return true;
  }

  function close() {
    setOpen(false);
  }

  // The About row's press closes this menu, which unmounts the row, so its own link status cannot
  // carry the navigation to the 400ms screen. The navigation runs as a transition here instead,
  // and this component, which stays mounted, reports it.
  const leave = usePendingPush();
  function go(href: string) {
    // Already there, the press navigates nothing: it only closes the menu, and the sheet's
    // entry has to come back off in the ordinary way or the next Back would land on this page.
    if (window.location.pathname === href) {
      close();
      return;
    }
    // The sheet's release would otherwise step back off its history entry while the page is still
    // loading, and that Back cancels the navigation.
    leaveDialogsForNavigation();
    close();
    leave.go(href);
  }
  const onAbout = () => go("/about");
  const onRules = () => go("/rules");
  const onAdmin = () => go("/admin");
  const onSettings = () => go("/settings");
  const onCredits = () => go("/credits");
  // The chip is re-read each time the menu opens (plan E10): the layout does not re-render on navigation, so the
  // shell's value is only the first paint. A failed read keeps what is drawn.
  const [chip, setChip] = useState<ChipState | null>(credits);
  const [seenProp, setSeenProp] = useState(credits);
  if (seenProp !== credits) {
    setSeenProp(credits);
    setChip(credits);
  }
  useEffect(() => {
    if (!open) return;
    let live = true;
    chipAction().then((next) => { if (live) setChip(next); }, () => {});
    return () => {
      live = false;
    };
  }, [open]);
  // A page with its own tour asks for it in place, so a press there restarts that tour (Hugh, 2026-11-30); every other
  // page goes to Home's. The press reads the live location: the layout's pathname can lag a same-route search change.
  const pathname = usePathname() ?? "/";
  const tourHref = tourHrefFrom(pathname);
  const onTour = () => go(tourHrefFrom(window.location.pathname, window.location.search));
  const admin = adminDoor ? (adminEnv ?? "") || null : null;

  // A successful sign-out navigates away, so `busy` is only ever released on
  // failure — without that release the menu stays dead until a reload.
  function onSignOut() {
    setBusy(true);
    // Card search's recent cards go with the account on this device (README call 7), before the session does.
    if (user) clearRecent(user.id);
    // And a list of cards not saved yet, which a failed sign-out puts back.
    const unsaved = user ? readUnsavedCards(user.id) : null;
    if (user) clearUnsavedCards(user.id);
    // So does the saved copy of the collection's fields (`ui/saved-fields`): the next reader of this browser starts clean.
    void clearSavedFields();
    // Tells the sign-out evidence this one was pressed, not lost.
    noteSignOutPressed();
    // This browser's push subscription goes first (G7): the action needs the session, and it never blocks past its limit.
    void forgetThisDevice().then(() => clerk.signOut()).catch((e) => {
      captureClientError("shell.sign-out", e);
      if (user && unsaved) writeUnsavedCards(user.id, unsaved);
      // Still signed in: the press no longer explains a sign-out that follows.
      clearSignOutPressed();
      setBusy(false);
    });
  }

  const label = triggerLabel(identity.name);
  const isPopover = panel === "popover";
  // M11 sits on the bar's Friends slot, never on this button (menu and Home audit, erratum 5).
  const wrapperRef = useRef<HTMLDivElement>(null);

  // The popover has no backdrop, so an outside press is what dismisses it
  // (N11). Scoped to the whole wrapper rather than the panel alone: a press on
  // the trigger must reach the trigger's own toggle instead of being closed
  // here and immediately re-opened. pointerdown rather than click so a
  // touch-capable desktop dismisses on the same gesture (table ambiguity 17).
  useEffect(() => {
    if (!isPopover || !open) return;
    function onPointerDown(e: PointerEvent) {
      // The picker is its own dialog over the page: a press inside it is not an outside press of the menu.
      if (picking || theming) return;
      if (!wrapperRef.current?.contains(e.target as Node)) setOpen(false);
    }
    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, [isPopover, open, picking, theming]);

  return (
    <div className="relative" ref={wrapperRef}>
      {/* Open-state marker: 4px accent diamond 6px above the trigger, desktop
          only. Absolutely positioned so opening the menu doesn't shift the
          trigger (table ambiguity 8), and centred on the 38px box rather than
          the mock's 62px wrapper (ambiguity 9 — the prose wins). 18px = the 3px
          pad ring plus half the 30px circle. */}
      {isPopover && open && (
        <span
          aria-hidden
          className="absolute bottom-[calc(100%+6px)] left-[18px] h-1 w-1 -translate-x-1/2 rotate-45"
          style={{ background: "var(--accent)" }}
        />
      )}
      <button
        type="button"
        // The sheet is a modal dialog wrapping the menu, so the trigger has to
        // announce what it actually opens.
        aria-haspopup={isPopover ? "menu" : "dialog"}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={label}
        // The contact sheet's `openAccount` step finds the trigger by this mark, as `openHelp` finds the ? by its own.
        data-account-trigger=""
        onClick={() => setOpen((v) => !v)}
        // Visual box inside a 3px pad ring (X15). The ring also keeps the focus
        // outline clear of the adjacent border.
        className="group relative block cursor-pointer p-[3px]"
      >
        {/* Hover and pressed are one state (N2): colour only, no scale. Open
            wins over hover, so its classes are applied instead of alongside.

            The rail wears the 2026-09-07 refresh's 30px circle on --surface
            over a --border-strong hairline; the mobile header keeps #35's 38px
            accent square, which that refresh does not redraw. 30 + the 3px ring
            is 36px, still clear of the refresh's 32px desktop target floor. */}
        <span
          // X4: the glyphs are decoration; aria-label on the button is the name.
          aria-hidden
          className={`flex items-center justify-center border border-solid font-mono transition-colors duration-[120ms] ${
            isPopover
              ? "h-[30px] w-[30px] rounded-full text-[11px]"
              : "h-[38px] w-[38px] rounded-[12px] text-[13px]"
          } ${
            open
              ? "bg-[color:var(--elevated)] border-[color:var(--accent-hover)] text-[color:var(--accent-hover)]"
              : isPopover
                ? "bg-[color:var(--surface)] border-[color:var(--border-strong)] text-[color:var(--fg-muted)] group-hover:border-[color:var(--accent-hover)] group-hover:text-[color:var(--accent-hover)]"
                : "bg-[color:var(--bg)] border-[color:var(--accent)] text-[color:var(--accent-text)] group-hover:bg-[color:var(--surface-raised)] group-hover:border-[color:var(--accent-hover)] group-hover:text-[color:var(--accent-hover)]"
          }`}
          data-face={art ? "art" : "initials"}
        >
          <AccountFace art={art} initials={identity.initials} radius={isPopover ? "9999px" : 11} />
        </span>
        {/* The tour's step 5 lights this button, in the rail or the header (discovery R3·1b). Last, so the
            visual box stays the button's first child. */}
        <TargetBox id="tour:account" />
      </button>
      {open &&
        (isPopover ? (
          <AccountPopover
            kind="popover"
            identity={identity}
            art={art}
            theme={theme}
            panelId={panelId}
            nameId={nameId}
            busy={busy}
            onClose={close}
            onSignOut={onSignOut}
            onAbout={onAbout}
            onRules={onRules}
            admin={admin}
            onSettings={onSettings}
            tourHref={tourHref}
            onTour={onTour}
            onAdmin={onAdmin}
            chip={chip}
            onCredits={onCredits}
            commander={face?.commander ?? null}
            onPickFace={() => setPicking(true)}
            onThemes={() => setTheming(true)}
            themeRef={themeRef}
            faceRef={faceRef}
          />
        ) : (
          <AccountSheet
            kind="sheet"
            identity={identity}
            art={art}
            theme={theme}
            panelId={panelId}
            nameId={nameId}
            busy={busy}
            onClose={close}
            onSignOut={onSignOut}
            onAbout={onAbout}
            onRules={onRules}
            admin={admin}
            onSettings={onSettings}
            tourHref={tourHref}
            onTour={onTour}
            onAdmin={onAdmin}
            chip={chip}
            onCredits={onCredits}
            commander={face?.commander ?? null}
            onPickFace={() => setPicking(true)}
            onThemes={() => setTheming(true)}
            themeRef={themeRef}
            faceRef={faceRef}
          />
        ))}
      {open && theming && <ThemesSheet current={theme} onClose={() => setTheming(false)} returnFocusRef={themeRef} />}
      {open && picking && (
        <SignaturePicker current={face?.commander ?? null} onSave={saveFace} onClose={() => setPicking(false)} returnFocusRef={faceRef} raised />
      )}
    </div>
  );
}
