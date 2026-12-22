"use client";

import { use, useCallback, useState, useSyncExternalStore } from "react";
import { BuilderShell, type BuilderShellProps } from "./builder-shell";

/** What `/decks/[id]` streams behind the card list: everything the builder draws from the page's slow reads. */
export type DeckRest = Required<Pick<
  BuilderShellProps,
  | "suggestions" | "degraded" | "shoppingFigures" | "printedInSets" | "candidates" | "candidatesAllNegative"
  | "strategy" | "recentSet" | "nearCombos" | "comboMarks" | "mix" | "labelRows" | "labelQueried"
>> & Pick<BuilderShellProps, "wasCounts">;

/** What the rest is while it is on its way. The mix, the label rows and the `was n` counts are not here: the list's own frame brings its own. */
const WAITING = { suggestions: [], degraded: false } satisfies Partial<DeckRest>;

type Landed = { value: DeckRest } | { error: unknown };
/** What each promise answered, kept beside it, so a page the router already holds draws whole on its first frame. */
const answers = new WeakMap<Promise<DeckRest>, Landed>();

/** The promise's answer, or null while it is out. A streamed promise that has arrived answers inside `then`. */
function answerOf(rest: Promise<DeckRest>): Landed | null {
  return answers.get(rest) ?? null;
}

function listen(rest: Promise<DeckRest>, onLanded: () => void) {
  rest.then(
    (value) => { if (!answers.has(rest)) answers.set(rest, { value }); onLanded(); },
    (error: unknown) => { if (!answers.has(rest)) answers.set(rest, { error }); onLanded(); },
  );
}

const nothing = () => {};
const waitingOnServer = () => null;

/** The answer of the promise a visit opened on: null while it is out, and always null on the server and while hydrating. */
function useAnswer(rest: Promise<DeckRest> | null): Landed | null {
  const subscribe = useCallback((onChange: () => void) => {
    let live = true;
    if (rest) listen(rest, () => { if (live) onChange(); });
    return () => { live = false; };
  }, [rest]);
  const snapshot = useCallback(() => {
    if (!rest) return null;
    if (!answers.has(rest)) listen(rest, nothing);
    return answerOf(rest);
  }, [rest]);
  return useSyncExternalStore(subscribe, snapshot, waitingOnServer);
}

/**
 * The builder, drawn as soon as its card list is here (Hugh, 2026-12-21: "show the card list first and then load
 * everything else in the background"). ONE `BuilderShell` for the visit: the rest joins as props, so a tab, a search or a
 * card added while it was out is kept.
 *
 * - `rest` a value: the page waited for everything, and nothing here waits.
 * - `rest` the promise this visit OPENED on: the shell draws `waiting` until it lands.
 * - `rest` a later promise (a refresh of the same page): read with `use`, so the refresh, which the router runs as a
 *   transition, keeps the whole current page up until the new one is complete. A deck that is loaded never goes back to waiting.
 *
 * A rest that fails throws here, to the route's error page, as the page's own reads do.
 */
export function DeckStage({ rest, ...list }: Omit<BuilderShellProps, Exclude<keyof DeckRest, "mix" | "labelRows" | "labelQueried" | "wasCounts"> | "waiting"> & {
  rest: DeckRest | Promise<DeckRest>;
}) {
  const [opened] = useState(() => (isThenable(rest) ? rest : null));
  const answer = useAnswer(opened);
  let landed: DeckRest | null;
  if (!isThenable(rest)) landed = rest;
  else if (rest !== opened) landed = use(rest);
  else if (answer && "error" in answer) throw answer.error;
  else landed = answer?.value ?? null;
  return <BuilderShell {...list} {...(landed ?? WAITING)} waiting={landed === null} />;
}

/** A streamed promise is React's own thenable, not a `Promise` instance. */
function isThenable(rest: DeckRest | Promise<DeckRest>): rest is Promise<DeckRest> {
  return typeof (rest as { then?: unknown }).then === "function";
}
