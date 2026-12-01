import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// `purgeSocialIn` runs only against a database; the coverage test pins its maps to the schema, not its statements. These
// pin the two friend links statements, after the profile delete they depend on (a mint needs the profile).
const source = readFileSync(join(__dirname, "purge.ts"), "utf8");
const body = source.slice(source.indexOf("export async function purgeSocialIn"));

describe("the account purge's friend links half", () => {
  it("deletes the account's friend requests on both sides", () => {
    expect(body).toMatch(/delete\(friendRequests\)\.where\(or\(eq\(friendRequests\.requesterUserId, userId\), eq\(friendRequests\.ownerUserId, userId\)\)\)/);
  });

  it("unlinks the account's link keys after deleting its profile", () => {
    const profile = body.indexOf("tx.delete(socialProfiles)");
    const unlink = body.indexOf("unlinkLinkKeysIn(tx, userId)");
    expect(profile).toBeGreaterThan(-1);
    expect(unlink).toBeGreaterThan(profile);
  });
});

// A friends (pod-less) table has no pod row: its setter's advisory lock stands in for it, so the purge takes those
// locks where it takes the pods, after the pods and before the friendship rows (life tracker entry A3).
describe("the account purge's friends table locks", () => {
  it("takes every setter's lock, in setter order, between the pods and the friendship rows", () => {
    const podsLock = body.indexOf("order by p.id for update");
    const setterLocks = body.indexOf("].sort()) await tx.execute(friendsTableLock(setter))");
    const linksLock = body.indexOf("order by l.user_id, l.friend_user_id for update");
    expect(podsLock).toBeGreaterThan(-1);
    expect(setterLocks).toBeGreaterThan(podsLock);
    expect(linksLock).toBeGreaterThan(setterLocks);
    expect(body).toContain("[...new Set([userId, ...setters.rows.map((r) => r.set_by)])].sort()");
  });
});
