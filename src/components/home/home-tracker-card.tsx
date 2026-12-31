"use client";

// Home's life tracker card (entry addendum, C2 to C4). A client island: the live state is a game this device holds
// for the account, so it is read after mount and the cached Home payload never carries it. Until the read lands the
// card draws nothing but the idle card's empty place, so a held game never flashes the idle card first. Idle is a quiet card that starts a game; live heads the column and resumes it. Both go to /play.

import Link from "next/link";
import { useEffect, useState } from "react";
import { trackerCopy } from "../../lib/copy/tracker";
import { replay, isOver } from "../../lib/tracker/engine";
import { gameLength } from "../../lib/tracker/result";
import { heldAnyGame } from "../../lib/tracker/storage";
import { ACCENT_BUTTON } from "../rule-zero/setup-sheet";
import { GhostButton } from "../ui/button";
import { PendingReporter } from "../shell/pending-reporter";
import { layoutsFor } from "../../lib/tracker/layouts";
import { Mini } from "../tracker/setup";
import { local } from "../tracker/use-game";

const copy = trackerCopy.entry;
const KICKER = "font-mono text-[10.5px] leading-[14px] font-medium uppercase tracking-[.14em] text-[color:var(--accent-text)]";
const TITLE = "m-0 font-display text-[18px] leading-[25px] font-bold text-[color:var(--fg)]";

type Live = { href: string; players: number; /** Null with turns off: the game has no round. */ round: number | null; length: string; art: string[]; readAt: number; startedAt: number };

/** The device's held game for this account while it is still being played, read after mount. A finished one reads as none (C3). */
function useLiveGame(marker: string): { read: boolean; live: Live | null } {
  const [state, setState] = useState<{ read: boolean; live: Live | null }>({ read: false, live: null });
  useEffect(() => {
    const read = () => {
      const s = local();
      const now = Date.now();
      const held = s ? heldAnyGame(s, marker, now) : null;
      const players = held?.game.config.snapshot?.players;
      if (!held || !players) return setState({ read: true, live: null });
      const game = replay(held.game);
      if (isOver(game)) return setState({ read: true, live: null });
      // A game saved before Start was timed has no length to show; it counts from now.
      const startedAt = held.game.config.startedAt ?? now;
      setState({
        read: true,
        live: {
          href: held.own ? "/play?from=resume" : `/friends/table/${held.tableId}/play`,
          players: players.length,
          round: game.turns ? game.round : null,
          length: gameLength(now - startedAt),
          art: players.flatMap((p) => (p.art ? [p.art] : [])),
          readAt: now,
          startedAt,
        },
      });
    };
    read();
    // The length keeps counting, and another tab may start or end the game: re-read each minute and on focus.
    const id = window.setInterval(read, 60_000);
    window.addEventListener("focus", read);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("focus", read);
    };
  }, [marker]);
  return state;
}

/** The tracker's own mini of the table (`Mini`, the Setup sheet's), in the entry's 44x56 box: ink idle, accent when a game is held. */
function TableGlyph({ players, live = false }: { players: number; live?: boolean }) {
  return (
    <span aria-hidden data-testid="home-tracker-glyph" className="flex h-[56px] w-[44px] flex-none items-center justify-center">
      <Mini layout={(layoutsFor("phone", players)[0] ?? layoutsFor("phone", 4)[0])} turn={0} on={live} />
    </span>
  );
}

function Start({ signedIn }: { signedIn: boolean }) {
  // Signed out, /play sends the reader to sign in like every other page (Q2 A); `from` rides along for the start event.
  const href = signedIn ? "/play?from=home" : "/play";
  // A ghost: New deck keeps the page's one fill (board R3). 44 tall on a phone, 40 from xl, as the table card's.
  return (
    <GhostButton
      href={href}
      data-testid="home-tracker-start"
      className="flex h-[44px] flex-none items-center justify-center rounded-[10px] px-[16px] text-[14px] xl:h-[40px]"
    >
      {copy.startShort}
    </GhostButton>
  );
}

/**
 * `live` draws only the held game's card, which heads Home's column; `idle` draws only the quiet Start card, placed
 * after the lead, and nothing while a game is held or `hideIdle` says a pod's Rule 0 table is open. Home draws one of each
 * so the two sit at their own slots; each reads the device alone.
 */
export function HomeTrackerCard({ marker, show, signedIn = true, hideIdle = false }: { marker: string; show: "live" | "idle"; signedIn?: boolean; hideIdle?: boolean }) {
  const { read, live } = useLiveGame(marker);
  // The idle card's place is held until the device is read, so the Rules card beside it opens as the tile it will be and
  // nothing below moves. Only a held game, the rare case, gives the place up.
  if (!read) return show === "idle" && !hideIdle ? <div aria-hidden data-tracker-slot className="min-h-[86px] xl:min-h-[82px]" /> : null;

  if (show === "live" && !live) return null;
  if (show === "idle" && live) return null;
  if (live) {
    return (
      <section
        aria-label={trackerCopy.table.inProgressAria}
        data-testid="home-tracker-live"
        className="relative flex flex-row items-center gap-[12px] overflow-hidden rounded-[14px] bg-[color:var(--surface-rail)] p-[14px] [border:1px_solid_var(--accent)] min-h-[86px] xl:min-h-[82px] xl:gap-[22px] xl:p-[16px_18px]"
      >
        <TableGlyph players={Math.min(live.players, 6)} live />
        {live.art.length > 0 ? (
          <div aria-hidden className="pointer-events-none absolute inset-[-40px] flex opacity-[.28] [filter:blur(34px)_saturate(1.25)]">
            {live.art.map((src, i) => (
              // eslint-disable-next-line @next/next/no-img-element -- the seats' own art, already kept with the game on this device
              <img key={i} src={src} alt="" className="h-full min-w-0 flex-1 object-cover" />
            ))}
          </div>
        ) : null}
        <div className="relative flex min-w-0 flex-1 flex-col gap-[4px]">
          <span className={KICKER}>{trackerCopy.table.inProgress}</span>
          <h3 className={TITLE}>{trackerCopy.table.meta(live.round, live.length)}</h3>
        </div>
        <Link href={live.href} className={`${ACCENT_BUTTON} relative no-underline`} data-testid="home-tracker-resume">
          {copy.resume}
          <PendingReporter href={live.href} />
        </Link>
      </section>
    );
  }

  // An open Rule 0 table hides the idle card (C4): Home's tables head the column and carry the one Start.
  if (hideIdle) return null;
  return (
    <section
      aria-label={copy.homeKicker}
      data-testid="home-tracker-idle"
      data-tracker-slot
      className="relative flex min-h-[86px] xl:min-h-[82px] flex-row items-center gap-[10px] rounded-[14px] px-[12px] py-[14px] [border:1px_solid_var(--border)] xl:gap-[16px] xl:p-[16px_18px]"
    >
      <TableGlyph players={4} />
      <div className="flex min-w-0 flex-1 flex-col gap-[4px]">
        <span className={KICKER}>{copy.homeKicker}</span>
        <h3 className={TITLE}>{copy.homeTitle}</h3>
      </div>
      {/* Two thirds of a phone has no room for the press beside the name, so there the whole card is it. */}
      <Link href={signedIn ? "/play?from=home" : "/play"} aria-label={copy.homeTitle} className="absolute inset-0 rounded-[inherit] xl:hidden">
        <PendingReporter href={signedIn ? "/play?from=home" : "/play"} />
      </Link>
      <span className="hidden xl:contents"><Start signedIn={signedIn} /></span>
    </section>
  );
}
