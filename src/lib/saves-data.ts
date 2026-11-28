/** Whether the reader has asked to spend as few bytes as possible: Save-Data, or a 2g connection. Read by every fetch-ahead. */
export function savesData(): boolean {
  const c = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return c?.saveData === true || /(^|-)2g$/.test(c?.effectiveType ?? "");
}
