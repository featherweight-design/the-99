// Pure client-side filter helpers for the Issue Inspector modal.
// No React, no DOM — kept testable under vitest's node environment.

import { foldName, foldQuery } from "../cards/fold-name";

export type UnmatchedRow = {
  name: string;
  setCode: string;
  line: number;
  quantity: number;
};

export type ParseErrorRow = { line: number; reason: string };

function normalizedQuery(query: string): string {
  return foldQuery(query);
}

export function filterUnmatched(
  rows: readonly UnmatchedRow[],
  query: string,
): UnmatchedRow[] {
  const q = normalizedQuery(query);
  if (q === "") return [...rows];
  return rows.filter((r) => foldName(r.name).includes(q));
}

export function filterParseErrors(
  rows: readonly ParseErrorRow[],
  query: string,
): ParseErrorRow[] {
  const q = normalizedQuery(query);
  if (q === "") return [...rows];
  return rows.filter(
    (r) =>
      foldName(r.reason).includes(q) || String(r.line).includes(q),
  );
}
