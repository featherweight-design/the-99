// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mark = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("../../app/new/actions", () => ({ markPostSeen: mark }));
vi.mock("../../lib/sentry/capture-client", () => ({ captureClientError: vi.fn() }));

import { FeatureLead } from "./feature-lead";

const post = (slug: string) => ({ slug, title: "Fixture feature", line: "Fixture line.", href: `/new/${slug}`, art: "https://example.com/a.jpg", cards: ["https://example.com/1.jpg", "https://example.com/2.jpg", "https://example.com/3.jpg"] });
const card = () => document.querySelector("[data-feature-lead]");

describe("Home's feature card", () => {
  beforeEach(() => mark.mockClear());
  afterEach(cleanup);

  it("opens the post", () => {
    render(<FeatureLead post={post("one")} />);
    expect(screen.getByRole("link").getAttribute("href")).toBe("/new/one");
  });

  it("closes at the press, and stays closed when Back draws it again", () => {
    const { unmount } = render(<FeatureLead post={post("two")} />);
    fireEvent.click(screen.getByRole("button"));
    expect(card()).toBeNull();
    expect(mark).toHaveBeenCalledWith("two");
    unmount();
    render(<FeatureLead post={post("two")} />);
    expect(card()).toBeNull();
  });

  it("is offered again after a close that was not saved", async () => {
    mark.mockRejectedValueOnce(new Error("offline"));
    const { unmount } = render(<FeatureLead post={post("three")} />);
    fireEvent.click(screen.getByRole("button"));
    await waitFor(() => expect(mark).toHaveBeenCalled());
    await Promise.resolve();
    unmount();
    render(<FeatureLead post={post("three")} />);
    expect(card()).not.toBeNull();
  });
});
