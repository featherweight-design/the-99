// The browser half of the collection export: fetch the route and hand the file to the browser's download.
// A file is saved only when the reply is a real CSV: `ok`, a `text/csv` body, a blob that resolves and is not empty.
// Anything else (a JSON 401, an HTML sign-in page answered 200, a 429, a body that dies mid-stream) is a refusal.
import { collectionExportCopy as x } from "../copy/collection-export";

export const EXPORT_URL = "/api/collection/export";

export class ExportRefused extends Error {}

export type SavedExport = { file: string; skippedTokens: number };

/** Pure: judges a reply and returns its blob, or throws `ExportRefused`. `blob` is awaited here so a dying stream refuses. */
export async function readExportReply(response: Pick<Response, "ok" | "status" | "headers" | "blob">): Promise<Blob> {
  if (!response.ok) throw new ExportRefused(`export ${response.status}`);
  const type = response.headers.get("Content-Type") ?? "";
  if (!type.toLowerCase().startsWith("text/csv")) throw new ExportRefused(`export type ${type || "none"}`);
  const blob = await response.blob();
  if (blob.size === 0) throw new ExportRefused("export empty");
  return blob;
}

/** The file name the route named, else today's date in the reader's own calendar. */
export function exportFileName(headers: Pick<Headers, "get">, now: Date = new Date()): string {
  const named = /filename="?([^";]+)"?/i.exec(headers.get("Content-Disposition") ?? "")?.[1];
  return named ?? x.fileName(now.toLocaleDateString("en-CA"));
}

function skippedOf(headers: Pick<Headers, "get">): number {
  const count = Number(headers.get("X-Export-Skipped-Tokens") ?? 0);
  return Number.isFinite(count) && count > 0 ? Math.floor(count) : 0;
}

/** Fetches, judges, saves. Throws `ExportRefused` or the fetch's own error; an abort is the caller's to swallow. */
export async function downloadCollection(signal?: AbortSignal): Promise<SavedExport> {
  const response = await fetch(EXPORT_URL, { cache: "no-store", signal });
  const blob = await readExportReply(response);
  const file = exportFileName(response.headers);
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement("a"), { href: url, download: file }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return { file, skippedTokens: skippedOf(response.headers) };
}
