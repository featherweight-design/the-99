import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/credits", useRouter: () => ({ refresh: vi.fn() }) }));

import { CreditsLoading } from "./credits-loading";
import { CreditsReadFailed } from "./read-failed";
import { CreditsHead } from "./credits-head";
import { creditsPageCopy } from "../../lib/copy/credits-page";

afterEach(cleanup);

const LINE = creditsPageCopy.viewsFree;

describe("C1: the page says browsing is free", () => {
  it("the head draws the line verbatim, after the sub, at 13px in the body ink", () => {
    const { container } = render(<CreditsHead />);
    const line = screen.getByText(LINE);
    expect(line.tagName).toBe("P");
    expect(line.className).toContain("text-[13px]");
    expect(line.className).toContain("var(--fg-body)");
    const sub = screen.getByText(/Most runs use 1 credit/);
    expect(sub.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(container.textContent).not.toMatch(/\bAI\b|\bmodel\b/);
  });

  it("the loading screen and the read-failed page carry it too", () => {
    render(<CreditsLoading />);
    expect(screen.getByText(LINE)).toBeTruthy();
    cleanup();
    render(<CreditsReadFailed />);
    expect(screen.getByText(LINE)).toBeTruthy();
  });
});

describe("the sub is v2's (a v2 run over 10 changes uses 2 credits; v1's sub retired with its switch, 2026-12-21)", () => {
  it("the head, the read-failed page and the loading screen all say it, never \"any tool\" and never a 2", () => {
    render(<CreditsHead />);
    expect(screen.getByText(/^Most runs use 1 credit/)).toBeTruthy();
    expect(screen.queryByText(/any tool/)).toBeNull();
    cleanup();
    render(<CreditsReadFailed />);
    expect(screen.getByText(/^Most runs use 1 credit/)).toBeTruthy();
    expect(screen.queryByText(/any tool/)).toBeNull();
    cleanup();
    render(<CreditsLoading />);
    const sub = screen.getByText(/^Most runs use 1 credit/);
    expect(sub.textContent).not.toMatch(/\b2\b|any tool/);
  });
});
