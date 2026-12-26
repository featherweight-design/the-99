"use client";

import { useCallback, useEffect, useState } from "react";

import { readCommanderReadAction } from "../../../app/decks/guided-actions";
import { captureClientError } from "../../../lib/sentry/capture-client";
import type { CommanderReadState } from "./guided-sheet";

/**
 * Hide (H4) writes the account's mark, but an answer already kept here predates it, so the page remembers the fold too: a sheet
 * opened again this visit draws How it works folded.
 */
let introFolded = false;
export function foldIntroForVisit(): void { introFolded = true; }

/**
 * Guided v2's commander read for the sheet (S1, S4): asked once the sheet opens on a v2 offer, and the answer held per commander
 * pair, so closing and reopening the sheet reads nothing again. Reading until the answer lands. Undefined while there is no v2 sheet
 * open: the sheet draws the shipped single pick. A read the server could not make, or a press that threw, is `failed`, and
 * the sheet falls back (`CommanderReadState`). A read cut off by the sheet closing is simply asked again on the next open. `strategyId`: the
 * strategy the commander page carried, so it is offered beside a pair's own; one screen holds one. The second value reads a failed
 * one again: its answer is dropped, so the sheet draws reading at once.
 */
export function useCommanderRead(commanderId: string | null, partnerId: string | null, on: boolean, strategyId: string | null = null): [CommanderReadState | undefined, () => void] {
  const key = on && commanderId !== null ? `${commanderId}|${partnerId ?? ""}` : null;
  const [answers, setAnswers] = useState<ReadonlyMap<string, CommanderReadState>>(() => new Map());
  const answered = key !== null && answers.has(key);
  useEffect(() => {
    if (key === null || commanderId === null || answered) return;
    let live = true;
    readCommanderReadAction(commanderId, partnerId, strategyId)
      .catch((err: unknown) => { captureClientError("guided.commander-read", err); return { at: "failed" } as const; })
      .then((answer) => { if (live) setAnswers((m) => new Map(m).set(key, answer ?? { at: "failed" })); });
    return () => { live = false; };
  }, [key, commanderId, partnerId, strategyId, answered]);
  const retry = useCallback(() => {
    if (key !== null) setAnswers((m) => new Map([...m].filter(([k, a]) => k !== key || a.at !== "failed")));
  }, [key]);
  if (key === null) return [undefined, retry];
  const answer = answers.get(key);
  if (!answer) return [{ at: "reading" }, retry];
  return [introFolded && answer.at !== "reading" && answer.intro && !answer.intro.seen ? { ...answer, intro: { ...answer.intro, seen: true } } : answer, retry];
}
