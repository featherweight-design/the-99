// The admin push resolves for the owner alone (admin redesign B7): another reader's row, a bad key or an empty window is dropped.
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock("./admin-attention", async (orig) => ({ ...(await orig<typeof import("./admin-attention")>()), readAdminAttention: m.read }));

const { resolvePushItems } = await import("./resolve");
const { adminBatchKey, adminItemKey } = await import("./admin-attention");

const NOW = new Date("2026-12-21T15:00:00Z");
const SINCE = new Date("2026-12-21T14:00:00Z");
// The window rides in the batch key; the item key is its start alone.
const ref = (batch: string) => ({ kind: "admin_attention" as const, key: adminItemKey(SINCE), batch });
const never = {} as never;
const ATTENTION = { problems: 1, disputes: 0, newest: null };

beforeEach(() => {
  m.read.mockReset().mockResolvedValue(ATTENTION);
  process.env.MODEL_OWNER_USER_ID = "user_owner123";
});

describe("resolving the admin push", () => {
  it("reads the window for the owner", async () => {
    const { items, dropped } = await resolvePushItems("user_owner123", [ref(adminBatchKey(SINCE, NOW))], {} as NodeJS.ProcessEnv, NOW, never);
    expect(m.read).toHaveBeenCalledWith(SINCE, NOW, never);
    expect(items).toEqual([{ kind: "admin_attention", key: adminItemKey(SINCE), batch: adminBatchKey(SINCE, NOW), since: SINCE, attention: ATTENTION }]);
    expect(dropped).toEqual([]);
  });

  it("drops another reader's row without reading anything", async () => {
    const r = ref(adminBatchKey(SINCE, NOW));
    const { items, dropped } = await resolvePushItems("user_someone", [r], {} as NodeJS.ProcessEnv, NOW, never);
    expect(items).toEqual([]);
    expect(dropped).toEqual([r]);
    expect(m.read).not.toHaveBeenCalled();
  });

  it("drops a bad key, and a window nothing in which still stands", async () => {
    m.read.mockResolvedValueOnce(null);
    const empty = ref(adminBatchKey(SINCE, NOW));
    const bad = ref("window:x");
    const { dropped } = await resolvePushItems("user_owner123", [empty, bad], {} as NodeJS.ProcessEnv, NOW, never);
    expect(dropped).toEqual([empty, bad]);
  });
});
