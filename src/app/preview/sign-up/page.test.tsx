import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ admin: true, flow: vi.fn((_props: unknown) => null) }));
class NotFound extends Error {}
vi.mock("../../../lib/admin/access", () => ({
  requireAdmin: async () => {
    if (!m.admin) throw new NotFound("NEXT_NOT_FOUND");
    return { userId: "admin_1", env: "staging" };
  },
  adminMetadata: async (meta: object) => (m.admin ? meta : {}),
}));
vi.mock("../../../components/sign-up/open-sign-up-flow", () => ({ OpenSignUpFlow: (props: unknown) => m.flow(props) }));
vi.mock("../../../components/shell/pending-reporter", () => ({ PendingReporter: () => null }));

import { openSignUpCopy } from "../../../lib/copy/open-sign-up";
import SignUpPreviewPage, { generateMetadata } from "./page";

const page = (step?: string) => SignUpPreviewPage({ searchParams: Promise.resolve({ step }) });

beforeEach(() => {
  m.admin = true;
  m.flow.mockClear();
});

describe("/preview/sign-up", () => {
  it.each([[undefined, "email"], ["code", "code"], ["name", "name"], ["nonsense", "email"]])("step %s draws the preview at %s", async (asked, step) => {
    render(await page(asked));
    expect(m.flow).toHaveBeenCalledWith({ preview: step });
    expect(screen.getByText(openSignUpCopy.preview.note)).toBeTruthy();
    expect(screen.getByRole("link", { name: openSignUpCopy.preview.home }).getAttribute("href")).toBe("/preview/landing?sign-up=open");
  });

  it("does not exist for anyone who is not an admin", async () => {
    m.admin = false;
    await expect(page()).rejects.toBeInstanceOf(NotFound);
    expect(await generateMetadata()).toEqual({});
  });
});
