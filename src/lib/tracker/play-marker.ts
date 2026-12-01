// The account's marker for its held /play game. Its own module so Home can import it without pulling in
// play-setup's database reads (the list-cache table guard reads Home's import graph).

import { createHash } from "node:crypto";

/**
 * The account's marker for its held /play game (`playTableId`): a one-way hash of the account id, so the key a shared
 * device keeps names no account, and each account reads only its own.
 */
export function playMarker(viewerId: string): string {
  return createHash("sha256").update(`play:${viewerId}`).digest("hex").slice(0, 16);
}
