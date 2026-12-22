/**
 * Proof that a call comes from the timing job (`.github/workflows/measure-decks.yml`), and from nothing else: the
 * identity token GitHub signs for one run of one workflow. There is no shared secret to store, leak or rotate.
 *
 * The repository is public, so what is checked is the WORKFLOW FILE ON MAIN, not only the repository: a fork's token
 * names the fork, a branch's names the branch, and any other workflow of ours names its own file.
 */
import { createPublicKey, verify, type JsonWebKey } from "node:crypto";

const ISSUER = "https://token.actions.githubusercontent.com";
export const MEASURE_AUDIENCE = "the-99-measure";
const REPOSITORY = "featherweight-design/the-99";
/** The repository's own id: another repository made under the same name would not have it. */
const REPOSITORY_ID = "1305223398";
const WORKFLOW = `${REPOSITORY}/.github/workflows/measure-decks.yml@refs/heads/main`;
/** Two clocks are being compared, so a little slack either way. */
const SKEW_SECONDS = 30;

type SigningKey = JsonWebKey & { kid?: string };

async function githubKeys(): Promise<SigningKey[]> {
  const response = await fetch(`${ISSUER}/.well-known/jwks`, { cache: "no-store", signal: AbortSignal.timeout(5_000) });
  if (!response.ok) throw new Error(`GitHub's signing keys answered ${response.status}`);
  return ((await response.json()) as { keys: SigningKey[] }).keys;
}

function decode(part: string): Record<string, unknown> {
  const value: unknown = JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
  if (typeof value !== "object" || value === null) throw new Error("not an object");
  return value as Record<string, unknown>;
}

/** Whether `token` is a live identity token of the timing workflow on main. A key fetch that fails throws; a bad token is false. */
export async function isMeasureRun(
  token: string,
  { now = Date.now(), keys = githubKeys }: { now?: number; keys?: () => Promise<SigningKey[]> } = {},
): Promise<boolean> {
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  let header: Record<string, unknown>;
  let claims: Record<string, unknown>;
  try {
    header = decode(parts[0]);
    claims = decode(parts[1]);
  } catch {
    return false;
  }
  // The claims first: a token that names something else is refused without asking GitHub for its keys.
  if (header.alg !== "RS256" || typeof header.kid !== "string") return false;
  const seconds = now / 1000;
  const claimed = claims.iss === ISSUER
    && claims.aud === MEASURE_AUDIENCE
    && claims.repository === REPOSITORY
    && claims.repository_id === REPOSITORY_ID
    && claims.workflow_ref === WORKFLOW
    && claims.ref === "refs/heads/main"
    && claims.event_name === "workflow_dispatch"
    && typeof claims.exp === "number" && seconds < claims.exp + SKEW_SECONDS
    && typeof claims.nbf === "number" && seconds > claims.nbf - SKEW_SECONDS;
  if (!claimed) return false;
  const key = (await keys()).find((k) => k.kid === header.kid && k.kty === "RSA");
  if (!key) return false;
  return verify("RSA-SHA256", Buffer.from(`${parts[0]}.${parts[1]}`), createPublicKey({ key, format: "jwk" }), Buffer.from(parts[2], "base64url"));
}
