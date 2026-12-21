"use client";

import { useEffect, useState } from "react";

import { readCommanderReadAction } from "../../../app/decks/guided-actions";
import { captureClientError } from "../../../lib/sentry/capture-client";
import type { CommanderReadState } from "./guided-sheet";

/**
 * Guided v2's commander read for the sheet (S1, S4): asked once the sheet opens on a v2 offer, and the answer held per commander
 * pair, so closing and reopening the sheet reads nothing again. Reading until the answer lands. Undefined while there is no v2 sheet
 * open: the sheet draws the shipped single pick. A read the server could not make, or a press that threw, is `failed`, which draws
 * the single pick too. A read cut off by the sheet closing is simply asked again on the next open.
 */
export function useCommanderRead(commanderId: string | null, partnerId: string | null, on: boolean): CommanderReadState | undefined {
  const key = on && commanderId !== null ? `${commanderId}|${partnerId ?? ""}` : null;
  const [answers, setAnswers] = useState<ReadonlyMap<string, CommanderReadState>>(() => new Map());
  const answered = key !== null && answers.has(key);
  useEffect(() => {
    if (key === null || commanderId === null || answered) return;
    let live = true;
    readCommanderReadAction(commanderId, partnerId)
      .catch((err: unknown) => { captureClientError("guided.commander-read", err); return { at: "failed" } as const; })
      .then((answer) => { if (live) setAnswers((m) => new Map(m).set(key, answer ?? { at: "failed" })); });
    return () => { live = false; };
  }, [key, commanderId, partnerId, answered]);
  if (key === null) return undefined;
  return answers.get(key) ?? { at: "reading" };
}
