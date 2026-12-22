import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SourceLinkMark } from "./source-link-mark";

const send = vi.fn(async () => new Response(null, { status: 204 }));
const cookie = (value: string | null) => { document.cookie = `came_from=${value ?? ""}; path=/; max-age=${value ? 60 : 0}`; };

beforeEach(() => {
  send.mockClear();
  vi.stubGlobal("fetch", send);
});
afterEach(() => {
  cleanup();
  cookie(null);
  vi.unstubAllGlobals();
});

it("asks the server nothing for a browser with no link", () => {
  render(<SourceLinkMark signedIn={false} />);
  render(<SourceLinkMark signedIn />);
  expect(send).not.toHaveBeenCalled();
});

it("sends a new visit signed out, and nothing once it is counted", () => {
  cookie("reddit.1800000000.new");
  render(<SourceLinkMark signedIn={false} />);
  expect(send).toHaveBeenCalledWith("/api/source-link", expect.objectContaining({ method: "POST" }));
  send.mockClear();
  cookie("reddit.1800000000");
  render(<SourceLinkMark signedIn={false} />);
  expect(send).not.toHaveBeenCalled();
});

it("sends the link again once signed in, for the account", () => {
  cookie("reddit.1800000000");
  const { rerender } = render(<SourceLinkMark signedIn={false} />);
  expect(send).not.toHaveBeenCalled();
  rerender(<SourceLinkMark signedIn />);
  expect(send).toHaveBeenCalledTimes(1);
});
