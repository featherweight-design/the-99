const STRAY_CLOSE: Record<string, string> = { "}": "{", "]": "[" };
/**
 * A model's sentence, trimmed, without the reply's own JSON close on its end: "adds damage.}" reads "adds damage." (a stored
 * guided build, 2026-12-23). Only a close with no open in the sentence goes, so a mana symbol such as {B/R} stays.
 */
export function withoutStrayClose(text: string): string {
  const count = (s: string, ch: string) => s.split(ch).length - 1;
  let out = text.trim();
  for (let open = STRAY_CLOSE[out.at(-1) ?? ""]; open && count(out, out.at(-1)!) > count(out, open); open = STRAY_CLOSE[out.at(-1) ?? ""]) {
    out = out.slice(0, -1).trimEnd();
    if (out.endsWith('"') && count(out, '"') % 2 === 1) out = out.slice(0, -1).trimEnd();
  }
  return out;
}
