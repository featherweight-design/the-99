// Reading a picked collection file: the client's header peek, then the server's preview. The peek exists only so a file
// that cannot be read fails fast and in place, with its reason; the server's own validation of the file stays the trust
// boundary (a peek that passes proves nothing, and a peek that fails writes nothing).

import { captureClientError } from "../../lib/sentry/capture-client";
import { previewUpload, type UploadPreview } from "../../app/collection/actions";
import { detectSource, missingRequiredColumn, parseCollectionCsv } from "../../lib/manabox/parse";
import type { ReadFailure } from "./upload-reading";

/** How much of a file is read to check its header before it is sent: far past any header row. */
const HEADER_PEEK_BYTES = 64 * 1024;

export type UploadRead = { ok: true; preview: UploadPreview } | { ok: false; failure: ReadFailure };

/** Peeks at the file's head, then asks the server to read and count it. Never throws: a failure is the result. */
export async function readUpload(file: File): Promise<UploadRead> {
  try {
    const peeked = await file.slice(0, HEADER_PEEK_BYTES).text();
    const whole = file.size <= HEADER_PEEK_BYTES;
    // A peek that cut the file short drops its last, possibly partial, line, so a header cut in half is never judged.
    const head = whole ? peeked : peeked.slice(0, Math.max(peeked.lastIndexOf("\n"), 0));
    // UTF-16 (a BOM, or a NUL between every letter once read as UTF-8) has a header the parser cannot read, and
    // exporting again will not add a column: say what the file is, not that it lacks one.
    if (/\u0000|^��/.test(peeked.slice(0, 256))) return { ok: false, failure: { kind: "notUtf8" } };
    const app = detectSource(head);
    const missing = missingRequiredColumn(head);
    if (missing) return { ok: false, failure: { kind: "noColumn", column: missing, app } };
    // A file that fits the peek and holds no card at all: every row empty or unreadable.
    if (whole) {
      const parsed = parseCollectionCsv(peeked);
      if (parsed.rows.length === 0) return { ok: false, failure: { kind: "noCards" } };
    }
  } catch (e) {
    captureClientError("import.upload-peek", e);
    // A file the browser cannot read is left to the server, which decides.
  }
  try {
    const fd = new FormData();
    fd.set("file", file);
    return { ok: true, preview: await previewUpload(fd) };
  } catch (e) {
    captureClientError("import.upload-preview", e);
    // A refusal the server worded (no rows, too large, signed out) is shown as it said it; anything else is the wire.
    return { ok: false, failure: e instanceof Error && e.message && !/^(Failed to fetch|NetworkError|Load failed|network)/i.test(e.message) && !(e instanceof TypeError) ? { kind: "refused", message: e.message } : { kind: "upload" } };
  }
}
