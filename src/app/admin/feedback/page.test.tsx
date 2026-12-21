import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const requireAdmin = vi.hoisted(() => vi.fn());
const readFeedback = vi.hoisted(() => vi.fn());
const env = vi.hoisted(() => ({ FEEDBACK_ENABLED: "true" } as Record<string, string>));
vi.mock("../../../lib/admin/access", () => ({ requireAdmin, adminMetadata: async (m: object) => m }));
const listAccounts = vi.hoisted(() => vi.fn());
vi.mock("../../../lib/admin/feedback", () => ({ readFeedback }));
vi.mock("../../../lib/admin/accounts", () => ({ listAccounts }));
vi.mock("../../../lib/flags/request", () => ({ requestFlags: async () => env }));
vi.mock("../../../components/admin/feedback-list", () => ({
  FeedbackList: ({ filter, account }: { filter: string; account: { id: string; name: string | null } | null }) => (
    <div data-list={filter} data-account={account?.id} data-name={account?.name ?? undefined} />
  ),
}));
const { default: Page } = await import("./page");
const { feedbackAdminCopy } = await import("../../../lib/copy/admin");

const render = async (filter?: string | string[], account?: string | string[]) =>
  renderToStaticMarkup(await Page({ searchParams: Promise.resolve({ filter, account }) }));
const READ = { rows: [], counts: { all: 0, problem: 0, check_in: 0, done: 0 }, fresh: 0, avg: null, hasMore: false };

describe("the Feedback page", () => {
  beforeEach(() => {
    requireAdmin.mockReset().mockResolvedValue({ userId: "u_admin", env: "local" });
    readFeedback.mockReset().mockResolvedValue(READ);
    listAccounts.mockReset().mockResolvedValue({ accounts: [{ id: "user_rosa1234", name: "Rosa M.", email: "r•••@g•••.com", named: true }], clerk: "ok" });
    env.FEEDBACK_ENABLED = "true";
  });

  it("gates on the admin before it reads anything", async () => {
    requireAdmin.mockRejectedValueOnce(new Error("NEXT_NOT_FOUND"));
    await expect(render()).rejects.toThrow("NEXT_NOT_FOUND");
    expect(readFeedback).not.toHaveBeenCalled();
  });

  it("draws one plain line and reads nothing when the switch is off", async () => {
    env.FEEDBACK_ENABLED = "off";
    expect(await render()).toContain(feedbackAdminCopy.off);
    expect(readFeedback).not.toHaveBeenCalled();
  });

  it("reads the filter from the address, anything unknown reading as all", async () => {
    expect(await render("problem")).toContain('data-list="problem"');
    expect(readFeedback).toHaveBeenLastCalledWith({ filter: "problem", account: null });
    expect(await render("<script>")).toContain('data-list="all"');
    expect(await render(["check_in", "problem"])).toContain('data-list="check_in"');
  });

  it("narrows to a valid account with its masked name, and ignores anything else without asking Clerk", async () => {
    const out = await render("done", "user_rosa1234");
    expect(out).toContain('data-account="user_rosa1234"');
    expect(out).toContain('data-name="Rosa M."');
    expect(readFeedback).toHaveBeenLastCalledWith({ filter: "done", account: "user_rosa1234" });
    listAccounts.mockClear();
    expect(await render("all", "nobody'; drop")).not.toContain("data-account");
    expect(listAccounts).not.toHaveBeenCalled();
  });
});
