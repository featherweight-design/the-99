import { createCipheriv, createPublicKey, publicEncrypt, type KeyObject, randomBytes } from "node:crypto";
import { gzipSync } from "node:zlib";

/**
 * A report that leaves a public Actions log unreadable to anyone but the dispatcher: this repository is public, and so are
 * its logs, and an eval's report names cards an account owns.
 *
 * One line a row: the wrapped key, IV, tag and body, dot-separated in base64 (AES-256-GCM over gzipped JSON, the key wrapped
 * with RSA-OAEP SHA-256).
 */
export function sealed(row: unknown, to: KeyObject): string {
  const key = randomBytes(32);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([cipher.update(gzipSync(JSON.stringify(row))), cipher.final()]);
  const wrapped = publicEncrypt({ key: to, oaepHash: "sha256" }, key);
  return `sealed: ${[wrapped, iv, cipher.getAuthTag(), body].map((part) => part.toString("base64")).join(".")}`;
}

/** The dispatcher's RSA public key (base64 PEM), or null when none was passed. Throws on one that cannot seal (another key type parses too), before anything is paid for. */
export function sealKeyOf(arg: string): KeyObject | null {
  if (arg === "") return null;
  const key = createPublicKey(Buffer.from(arg, "base64").toString("utf8"));
  sealed({}, key);
  return key;
}
