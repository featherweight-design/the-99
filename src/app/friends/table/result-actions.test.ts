import { beforeEach, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ save: vi.fn(), check: vi.fn() }));
vi.mock("../../../lib/auth", () => ({ requireUserId: async () => "user_a" }));
vi.mock("../../../lib/social/rule-zero-result", () => ({ saveTableResult: h.save, undoTableResult: vi.fn(), gameLogged: vi.fn(), nextGameRoster: vi.fn() }));
vi.mock("../../../lib/rewards/later", () => ({ checkTableRewardsLater: h.check }));

import { saveTableResultAction } from "./result-actions";

beforeEach(() => vi.resetAllMocks());

it("checks the table's rewards once a result is saved, and not for a refused one", async () => {
  h.save.mockResolvedValue("refused");
  expect(await saveTableResultAction("t1", {}, [])).toEqual({ ok: false });
  expect(h.check).not.toHaveBeenCalled();
  h.save.mockResolvedValue("saved");
  expect(await saveTableResultAction("t1", {}, [])).toEqual({ ok: true });
  expect(h.check).toHaveBeenCalledWith("user_a", "t1");
});
