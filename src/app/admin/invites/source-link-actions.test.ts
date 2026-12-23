import { beforeEach, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ gate: vi.fn(), make: vi.fn(), revalidate: vi.fn() }));
vi.mock("../../../lib/admin/access", () => ({ requireAdmin: m.gate }));
vi.mock("../../../lib/source-links/store", () => ({ makeSourceLink: m.make }));
vi.mock("next/cache", () => ({ revalidatePath: m.revalidate }));

import { makeLink } from "./source-link-actions";

beforeEach(() => {
  m.gate.mockReset().mockResolvedValue({ userId: "admin_1" });
  m.make.mockReset().mockResolvedValue({ ok: true });
  m.revalidate.mockReset();
});

it("makes the link and draws the tab again", async () => {
  expect(await makeLink("Reddit", "reddit")).toEqual({ ok: true });
  expect(m.make).toHaveBeenCalledWith({ name: "Reddit", slug: "reddit" });
  expect(m.revalidate).toHaveBeenCalledWith("/admin/invites");
});

it("hands a refusal back and draws nothing again", async () => {
  m.make.mockResolvedValue({ ok: false, reason: "taken" });
  expect(await makeLink("Reddit", "reddit")).toEqual({ ok: false, reason: "taken" });
  expect(m.revalidate).not.toHaveBeenCalled();
});

it("writes nothing for anyone who is not an admin", async () => {
  m.gate.mockRejectedValue(new Error("NEXT_NOT_FOUND"));
  await expect(makeLink("Reddit", "reddit")).rejects.toThrow("NEXT_NOT_FOUND");
  expect(m.make).not.toHaveBeenCalled();
});
