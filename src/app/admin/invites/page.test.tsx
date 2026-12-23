import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ admin: vi.fn(), read: vi.fn() }));
vi.mock("../../../lib/admin/access", () => ({ requireAdmin: m.admin, adminMetadata: async (meta: object) => meta }));
vi.mock("../../../lib/admin/source-links", () => ({ readSourceLinks: m.read }));
vi.mock("../../../lib/admin/invite-tree", () => ({ loadInviteTree: async () => ({ roots: [], accounts: 0, invited: 0, waiting: 0, clerk: "ok" }) }));
vi.mock("../../../lib/flags/request", () => ({ requestFlags: async () => ({}) }));
vi.mock("../../../components/admin/source-links", () => ({ SourceLinks: ({ links }: { links: unknown[] }) => <div data-links={links.length} /> }));
vi.mock("../../../lib/admin/flyers", () => ({ readFlyerCodes: async () => null, readLaunchSent: async () => null }));
vi.mock("../../../lib/admin/groups", () => ({ loadGroupHeads: async () => [] }));
vi.mock("../../../components/admin/admin-sub-switch", () => ({ AdminSubSwitch: () => null }));
vi.mock("../../../components/admin/flyer-codes", () => ({ FlyerCodes: () => null }));
vi.mock("../../../components/admin/invite-tree", () => ({ InviteTreeView: () => null }));
vi.mock("../../../components/admin/email-preview-card", () => ({ EmailPreviewCard: () => null }));
vi.mock("../../../components/admin/launch-email-card", () => ({ LaunchEmailCard: () => null }));

const { default: Page } = await import("./page");

beforeEach(() => {
  m.admin.mockReset().mockResolvedValue({ userId: "admin_1", env: "local" });
  m.read.mockReset().mockResolvedValue({ links: [{}, {}], others: {} });
});

it("draws the source links it read", async () => {
  expect(renderToStaticMarkup(await Page())).toContain('data-links="2"');
});

it("gates on the admin before it reads them", async () => {
  m.admin.mockRejectedValue(new Error("NEXT_NOT_FOUND"));
  await expect(Page()).rejects.toThrow("NEXT_NOT_FOUND");
  expect(m.read).not.toHaveBeenCalled();
});
