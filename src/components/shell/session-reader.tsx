"use client";
import { useLayoutEffect } from "react";
import { noteReader } from "../../lib/session/session-reads";

/** Names the signed-in reader to the session's kept reads, and empties them when the shell goes (a sign-out). Draws nothing. */
export function SessionReader({ userId }: { userId: string }) {
  useLayoutEffect(() => {
    noteReader(userId);
    return () => noteReader(null);
  }, [userId]);
  return null;
}
