"use client";

import { useEffect, useState } from "react";
import { useLiveQuery } from "../commanders/live-query";
import { mirrorUrl } from "./mirror";

/**
 * A one-time ask in the address (`?feedback=1`): how many times this page has been asked, with the parameter stripped
 * once seen, so a reload or Back asks nothing. A same-route link asks again. 0 on the server and through hydration.
 */
export function useAsked(param: string, value: string): number {
  const asked = new URLSearchParams(useLiveQuery("")).get(param) === value;
  const [seen, setSeen] = useState(false);
  const [asks, setAsks] = useState(0);
  if (asked !== seen) {
    setSeen(asked);
    if (asked) setAsks(asks + 1);
  }
  useEffect(() => {
    if (!asked) return;
    const url = new URL(window.location.href);
    url.searchParams.delete(param);
    mirrorUrl(url, window.history.state);
  }, [asked, asks, param]);
  return asks;
}
