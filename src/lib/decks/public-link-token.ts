/**
 * The public deck link's token (handoff `design_handoff_the99_public_deck_link` L3, L11): 12 characters from the 64
 * URL-safe ones, minted in the OWNER's browser so the ⋯ menu's Anyone with the link lights, with its field and Copy, in
 * the frame of the press. Pure, so the client mints it and the server checks it with the same rule.
 *
 * 64 symbols, so each random byte's low 6 bits pick one with no bias: 72 bits per token. The database holds the same
 * shape (`decks_public_token_shape`) and a unique index, so a collision is a refused write, never a shared link.
 */
export const PUBLIC_TOKEN_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
export const PUBLIC_TOKEN_LENGTH = 12;
const SHAPE = /^[A-Za-z0-9_-]{12}$/;

/** Whether a value is a token of the minted shape. Everything a request carries is checked with this before a read or write. */
export function isPublicToken(value: unknown): value is string {
  return typeof value === "string" && SHAPE.test(value);
}

/** A fresh token from the platform's CSPRNG. `random` is for tests only. */
export function mintPublicToken(random: (bytes: Uint8Array) => Uint8Array = (b) => crypto.getRandomValues(b)): string {
  const bytes = random(new Uint8Array(PUBLIC_TOKEN_LENGTH));
  let out = "";
  for (const byte of bytes) out += PUBLIC_TOKEN_ALPHABET[byte & 63];
  return out;
}

/** The link's path. The origin is the page's own (`window.location.origin`) on the client and `siteOrigin()` on the server. */
export const publicDeckPath = (token: string) => `/d/${token}`;
