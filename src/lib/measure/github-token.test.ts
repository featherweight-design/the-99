import { generateKeyPairSync, sign } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { isMeasureRun } from "./github-token";

const NOW = Date.UTC(2026, 11, 22, 16);
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const keys = async () => [{ ...publicKey.export({ format: "jwk" }), kid: "k1" }];
const CLAIMS = {
  iss: "https://token.actions.githubusercontent.com",
  aud: "the-99-measure",
  repository: "featherweight-design/the-99",
  repository_id: "1305223398",
  workflow_ref: "featherweight-design/the-99/.github/workflows/measure-decks.yml@refs/heads/main",
  ref: "refs/heads/main",
  event_name: "workflow_dispatch",
  nbf: NOW / 1000 - 10,
  exp: NOW / 1000 + 300,
};
const part = (v: unknown) => Buffer.from(JSON.stringify(v)).toString("base64url");
function token(claims: object = {}, header: object = {}, key = privateKey) {
  const body = `${part({ alg: "RS256", kid: "k1", ...header })}.${part({ ...CLAIMS, ...claims })}`;
  return `${body}.${sign("RSA-SHA256", Buffer.from(body), key).toString("base64url")}`;
}

describe("isMeasureRun", () => {
  it("accepts the timing workflow on main", async () => {
    expect(await isMeasureRun(token(), { now: NOW, keys })).toBe(true);
  });

  it.each([
    ["a fork", { repository: "someone/the-99" }],
    ["a repository recreated under the name", { repository_id: "1" }],
    ["another workflow", { workflow_ref: "featherweight-design/the-99/.github/workflows/ci.yml@refs/heads/main" }],
    ["the workflow on a branch", { workflow_ref: CLAIMS.workflow_ref.replace("main", "x"), ref: "refs/heads/x" }],
    ["a pull request", { event_name: "pull_request" }],
    ["another audience", { aud: "sts.amazonaws.com" }],
    ["another issuer", { iss: "https://example.com" }],
    ["an expired token", { exp: NOW / 1000 - 60 }],
    ["a token with no expiry", { exp: undefined }],
    ["a token not yet valid", { nbf: NOW / 1000 + 60 }],
  ])("refuses %s without asking for the keys", async (_name, claims) => {
    const asked = vi.fn(keys);
    expect(await isMeasureRun(token(claims), { now: NOW, keys: asked })).toBe(false);
    expect(asked).not.toHaveBeenCalled();
  });

  it("refuses a signature by another key, an unsigned token and a key it does not know", async () => {
    const other = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey;
    expect(await isMeasureRun(token({}, {}, other), { now: NOW, keys })).toBe(false);
    expect(await isMeasureRun(token({}, { alg: "none" }), { now: NOW, keys })).toBe(false);
    expect(await isMeasureRun(token({}, { kid: "k2" }), { now: NOW, keys })).toBe(false);
    expect(await isMeasureRun("not.a.token", { now: NOW, keys })).toBe(false);
    expect(await isMeasureRun("bnVsbA.bnVsbA.x", { now: NOW, keys })).toBe(false); // `null` for both halves
    expect(await isMeasureRun("", { now: NOW, keys })).toBe(false);
  });
});
