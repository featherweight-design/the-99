"use client";

// The tracker's game on this device: read from local storage after mount (so the server markup and the first client
// markup agree), written back on every change, and gone once the table has closed. Storage that throws or is full
// only costs the saved copy, never the game in hand.

import { useCallback, useEffect, useState } from "react";
import { commit as commitAction, undo as undoAction, type Action, type Game } from "../../lib/tracker/engine";
import { discardGame, loadGame, saveGame } from "../../lib/tracker/storage";

export const local = (): Storage | null => {
  try {
    return window.localStorage;
  } catch {
    // silent-catch: expected: refusal: storage access refused.
    return null;
  }
};

export function useGame(tableId: string, expiresAt: number) {
  const [ready, setReady] = useState(false);
  const [game, setGame] = useState<Game | null>(null);

  useEffect(() => {
    const s = local();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the saved game exists only in the browser, so it is read after mount
    setGame(s ? loadGame(s, tableId, Date.now()) : null);
    setReady(true);
  }, [tableId]);

  useEffect(() => {
    const s = local();
    if (ready && s && game) saveGame(s, game, expiresAt);
  }, [ready, game, expiresAt]);

  const start = useCallback((g: Game) => setGame(g), []);
  const commit = useCallback((a: Action) => setGame((g) => (g ? commitAction(g, a) : g)), []);
  const undo = useCallback(() => setGame((g) => (g ? undoAction(g) : g)), []);
  /** Stamps when the result first showed; a game already stamped keeps its time. */
  const finish = useCallback((at: number) => setGame((g) => (g && g.endedAt === undefined ? { ...g, endedAt: at } : g)), []);
  /**
   * Stamps the game logged (#3567). Written to storage here, not left to the save effect: the Log that calls it navigates
   * away, and the effect may never run.
   */
  const markLogged = useCallback(() => {
    if (!game) return;
    const next = { ...game, loggedAt: Date.now() };
    const s = local();
    if (s) saveGame(s, next, expiresAt);
    setGame(next);
  }, [game, expiresAt]);
  /** Gives the rematch started at `startedAt` its own roster, once: a late answer never lands on another game. */
  const reseal = useCallback(
    (startedAt: number, roster: string) =>
      setGame((g) => {
        const snap = g?.config.snapshot;
        if (!g || !snap?.rosterDue || g.config.startedAt !== startedAt) return g;
        return { ...g, config: { ...g.config, snapshot: { ...snap, roster, rosterDue: undefined } } };
      }),
    [],
  );
  const discard = useCallback(() => {
    const s = local();
    if (s) discardGame(s, tableId);
    setGame(null);
  }, [tableId]);

  return { ready, game, start, commit, undo, discard, finish, markLogged, reseal };
}
