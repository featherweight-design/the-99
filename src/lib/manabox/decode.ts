/**
 * A collection file's bytes as text. Most exports are UTF-8. A file opened and saved again in Excel may not be: its plain
 * "CSV" is Windows-1252 (one byte for "ö", which UTF-8 reads as a broken character, so the name matches no card) and its
 * "Unicode Text" is UTF-16.
 *
 * A UTF-16 byte-order mark decides first, then UTF-8 read strictly, and Windows-1252 takes only what UTF-8 refuses. A UTF-8
 * file with a damaged letter is told from a Windows-1252 one by its other accents, which still read well: it stays UTF-8,
 * so one bad byte costs one name, not every accent in the file.
 */
export function decodeCsv(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    const lossy = new TextDecoder("utf-8").decode(bytes);
    const broken = lossy.match(/\uFFFD/g)?.length ?? 0;
    const read = lossy.match(/[^\u0000-\u007F\uFFFD]/g)?.length ?? 0;
    if (read > 0 && read >= broken) return lossy;
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** The file's text, or the text of its first `limit` bytes (a cut through a letter there must not read as another encoding). */
export async function readCsvText(file: Blob, limit = Infinity): Promise<string> {
  if (file.size <= limit) return decodeCsv(new Uint8Array(await file.arrayBuffer()));
  const bytes = new Uint8Array(await file.slice(0, limit).arrayBuffer());
  // Cut back to the last line break: past it, a letter may be cut in half. A UTF-16 break is two bytes, so keep pairs whole.
  const lastBreak = bytes.lastIndexOf(0x0a);
  const utf16 = (bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0xfe && bytes[1] === 0xff);
  return decodeCsv(bytes.subarray(0, utf16 ? lastBreak - (lastBreak % 2) : Math.max(lastBreak, 0)));
}
