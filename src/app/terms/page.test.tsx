import { render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ env: {} as Record<string, string> }));
vi.mock("@clerk/nextjs/server", () => ({ auth: async () => ({ userId: "user_1" }) }));
vi.mock("../../lib/flags/snapshot", () => ({ resolveFlags: async () => m.env }));
vi.mock("../../components/legal/legal-header", () => ({ LegalHeader: () => null }));

import { OPEN_TERMS, REWARD_TERMS } from "../../lib/copy/legal/terms";
import TermsRoute from "./page";

beforeEach(() => {
  m.env = {};
});

it("the Terms say who can join by the open sign-up switch", async () => {
  const first = Object.values(OPEN_TERMS)[0]!;
  const { unmount } = render(await TermsRoute());
  expect(screen.queryByText(first)).toBeNull();
  unmount();
  m.env = { OPEN_SIGN_UP_ENABLED: "true" };
  render(await TermsRoute());
  expect(screen.getByText(first)).toBeTruthy();
});

it("the Terms give the weekly credit's lines by the reward credits switch", async () => {
  const line = REWARD_TERMS[0]![1][0]!;
  const { unmount } = render(await TermsRoute());
  expect(screen.queryByText(line)).toBeNull();
  unmount();
  m.env = { REWARD_CREDITS_ENABLED: "true" };
  render(await TermsRoute());
  expect(screen.getByText(line)).toBeTruthy();
});
