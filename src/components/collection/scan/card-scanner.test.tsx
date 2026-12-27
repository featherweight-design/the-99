import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { collectionEditCopy } from "../../../lib/copy/collection-edit";

// The models never load here: the scanner is composed with a camera that refuses, on a reader whose `ready` a
// test sets.
vi.mock("./frame-reader", () => ({
  useFrameReader: () => async () => ({ frame: { kind: "none" }, cardInView: false, dark: false }),
}));
const LOADING = { read: async () => null, ready: false };
const LOADED = { read: async () => null, ready: true };

const { captureScanFallback } = vi.hoisted(() => ({ captureScanFallback: vi.fn() }));
vi.mock("../../../lib/analytics/posthog", () => ({ captureScanFallback }));

const { CardScanner } = await import("./card-scanner");
const { scanMark } = await import("../../../lib/scan/marks");

describe("CardScanner", () => {
  it("sends a scan_fallback event for a fallback mark made while it is open, once, and none after it closes", () => {
    const { unmount } = render(
      <CardScanner reader={LOADING} layout="phone" listed={new Map()} onAdd={vi.fn(async () => true)} onClose={vi.fn()} onNoneOfThese={vi.fn()} />,
    );
    scanMark("scan:webgpu-off", { stage: "run" });
    scanMark("scan:webgpu-off", { stage: "run" });
    expect(captureScanFallback).toHaveBeenCalledTimes(1);
    expect(captureScanFallback).toHaveBeenCalledWith({ kind: "webgpu", from: "webgpu", to: "wasm", reason: "run" });
    unmount();
    scanMark("scan:reader-off", { stage: "hang" });
    expect(captureScanFallback).toHaveBeenCalledTimes(1);
  });

  it("times the models' load from the scanner opening into the row it posts as it closes", async () => {
    // jsdom's video has no picture; the timer counts only frames of a camera with one
    const width = vi.spyOn(HTMLVideoElement.prototype, "videoWidth", "get").mockReturnValue(1280);
    let t = 1000;
    const posted: unknown[] = [];
    const fetchFn = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/card-scan/timing") posted.push(JSON.parse(String(init?.body)));
      return new Response(null, { status: 204 });
    });
    const stream = { getTracks: () => [], getVideoTracks: () => [] } as unknown as MediaStream;
    const el = (reader: typeof LOADED) => (
      <CardScanner
        reader={reader}
        layout="phone"
        listed={new Map()}
        deps={{
          getUserMedia: async () => stream,
          readFrame: async () => {
            await new Promise((r) => setTimeout(r, 5));
            return { frame: { kind: "none" }, cardInView: false, dark: false };
          },
          fetch: fetchFn as unknown as typeof fetch,
          wait: async () => {},
          now: () => (t += 100),
          storage: null,
        }}
        onAdd={vi.fn(async () => true)}
        onClose={vi.fn()}
        onNoneOfThese={vi.fn()}
      />
    );
    const { unmount, rerender } = render(el(LOADING));
    rerender(el(LOADED));
    // a frame read, so the session has a row to post
    await new Promise((r) => setTimeout(r, 50));
    unmount();
    await waitFor(() => expect(posted).toHaveLength(1));
    expect((posted[0] as { load: number | null }).load).toBeGreaterThan(0);
    width.mockRestore();
  });


  it("draws no loading state when it opens on models already loaded, however long the camera takes", async () => {
    const el = (reader: typeof LOADED) => (
      <CardScanner reader={reader} layout="phone" listed={new Map()} deps={{ getUserMedia: () => new Promise<MediaStream>(() => {}), storage: null }} onAdd={vi.fn(async () => true)} onClose={vi.fn()} onNoneOfThese={vi.fn()} />
    );
    const first = render(el(LOADING));
    await screen.findByText(collectionEditCopy.scan.loading.reopen);
    first.unmount();
    render(el(LOADED));
    await new Promise((r) => setTimeout(r, 500));
    expect(screen.getByTestId("scan-panel").dataset.state).toBe("looking");
  });

  it("keeps focus inside the scanner when the camera is refused and the blocked screen replaces the feed", async () => {
    let refuse: ((e: Error) => void) | null = null;
    render(
      <CardScanner
        reader={LOADING}
        layout="phone"
        listed={new Map()}
        deps={{ getUserMedia: () => new Promise<MediaStream>((_, r) => (refuse = r)), storage: null }}
        onAdd={vi.fn(async () => true)}
        onClose={vi.fn()}
        onNoneOfThese={vi.fn()}
      />,
    );
    const first = document.activeElement;
    expect(first?.hasAttribute("data-scan-close")).toBe(true);
    await waitFor(() => expect(refuse).not.toBeNull());
    refuse!(new Error("NotAllowedError"));
    await screen.findByText(collectionEditCopy.scan.camera.blockedTitle);
    await waitFor(() => {
      expect(document.activeElement).not.toBe(first);
      expect(document.activeElement?.hasAttribute("data-scan-close")).toBe(true);
    });
  });

  it("takes focus as it opens, even from a press still on the page", async () => {
    const scan = document.createElement("button");
    document.body.append(scan);
    scan.focus();
    render(<CardScanner reader={LOADING} layout="desk" listed={new Map()} deps={{ getUserMedia: () => new Promise<MediaStream>(() => {}), storage: null }} onAdd={vi.fn(async () => true)} onClose={vi.fn()} onNoneOfThese={vi.fn()} />);
    expect(document.activeElement?.hasAttribute("data-scan-close")).toBe(true);
    scan.remove();
  });

  it("takes focus back from a sheet control when it is turned onto a phone, where that control goes inert", () => {
    const deps = { getUserMedia: () => new Promise<MediaStream>(() => {}), storage: null };
    const el = (layout: "phone" | "desk") => (
      <CardScanner reader={LOADING} layout={layout} listed={new Map()} deps={deps} onAdd={vi.fn(async () => true)} onClose={vi.fn()} onNoneOfThese={vi.fn()} />
    );
    const { rerender } = render(el("desk"));
    const save = document.createElement("button");
    document.body.append(save);
    save.focus();
    rerender(el("desk"));
    expect(document.activeElement).toBe(save);
    rerender(el("phone"));
    expect(document.activeElement?.hasAttribute("data-scan-close")).toBe(true);
    save.remove();
  });

  it("leaves focus alone once it went outside the scanner, even onto nothing focusable", () => {
    const deps = { getUserMedia: () => new Promise<MediaStream>(() => {}), storage: null };
    // A new list each time, as the sheet passes one, so the scanner renders again.
    const el = () => <CardScanner reader={LOADING} layout="desk" listed={new Map()} deps={deps} onAdd={vi.fn(async () => true)} onClose={vi.fn()} onNoneOfThese={vi.fn()} />;
    const { rerender } = render(el());
    const outside = document.createElement("button");
    document.body.append(outside);
    outside.focus();
    // A press on the sheet's plain text: focus leaves the button and lands on nothing.
    outside.blur();
    rerender(el());
    expect(document.activeElement).toBe(document.body);
    outside.remove();
  });

  it("gives focus back to the scanner when a pick in the camera takes away the printing that held it", async () => {
    const embedding = new Float32Array(256);
    embedding[0] = 1;
    const SOL = { oracleId: "11111111-1111-4111-8111-111111111111", name: "Sol Ring", scryfallId: "s1", typeLine: "Artifact", imageUri: null, score: 0.97 };
    let t = 0;
    const stream = { getTracks: () => [], getVideoTracks: () => [] } as unknown as MediaStream;
    render(
      <CardScanner
        reader={LOADING}
        layout="phone"
        listed={new Map()}
        deps={{
          getUserMedia: async () => stream,
          readFrame: async () => {
            await new Promise((r) => setTimeout(r, 5));
            return { frame: { kind: "card", embedding }, cardInView: true, dark: false };
          },
          fetch: (async () => new Response(JSON.stringify({ index: "all", guesses: [SOL], margin: null }), { status: 200, headers: { "Content-Type": "application/json" } })) as unknown as typeof fetch,
          wait: async () => {},
          now: () => (t += 200),
          storage: { getItem: () => "normal", setItem: () => {} } as unknown as Storage,
          loadChoices: async () => [
            { scryfallId: "00000000-0000-4000-8000-000000000001", setCode: "c21", setName: null, collectorNumber: "1", releasedAt: null, imageUri: null, flavorName: null, finishes: ["nonfoil"], owned: {} },
            // A second printing, so the step opens: a card with one printing is added at it with no step.
            { scryfallId: "00000000-0000-4000-8000-000000000002", setCode: "c22", setName: null, collectorNumber: "2", releasedAt: null, imageUri: null, flavorName: null, finishes: ["nonfoil"], owned: {} },
          ],
        }}
        onAdd={vi.fn(async () => true)}
        onClose={vi.fn()}
        onNoneOfThese={vi.fn()}
      />,
    );
    const tile = (await screen.findAllByRole("radio", {}, { timeout: 4000 }))[0];
    tile.focus();
    fireEvent.click(tile);
    await screen.findByText(collectionEditCopy.scan.view.added("Sol Ring"));
    await waitFor(() => expect(document.activeElement?.hasAttribute("data-scan-close")).toBe(true));
  });

  it("reads photos chosen from the blocked screen, then adds the sure ones with one press (D6 into W4)", async () => {
    const SOL = { oracleId: "11111111-1111-4111-8111-111111111111", name: "Sol Ring", scryfallId: "s1", typeLine: "Artifact", imageUri: null, score: 0.97 };
    const embedding = new Float32Array(256);
    embedding[0] = 1;
    const onAdd = vi.fn(async () => true);
    render(
      <CardScanner
        reader={LOADING}
        layout="desk"
        listed={new Map()}
        deps={{
          getUserMedia: async () => Promise.reject(new Error("NotFoundError")),
          readFrame: async () => ({ frame: { kind: "card", embedding }, cardInView: true, dark: false }),
          decode: async () => ({ width: 10, height: 10, close: () => {} }) as unknown as ImageBitmap,
          thumb: { create: (f) => `blob:${f.name}`, revoke: () => {} },
          fetch: (async () => new Response(JSON.stringify({ index: "all", guesses: [SOL], margin: null }), { status: 200, headers: { "Content-Type": "application/json" } })) as unknown as typeof fetch,
          wait: async () => {},
          storage: null,
        }}
        onAdd={onAdd}
        onClose={vi.fn()}
        onNoneOfThese={vi.fn()}
      />,
    );
    const input = screen.getByTestId<HTMLInputElement>("scan-photos-input");
    const opened = vi.spyOn(input, "click");
    fireEvent.click(await screen.findByRole("button", { name: collectionEditCopy.scan.camera.choosePhotos }));
    expect(opened).toHaveBeenCalled();
    fireEvent.change(input, { target: { files: [new File(["x"], "sol.jpg", { type: "image/jpeg" })] } });
    await screen.findByText(collectionEditCopy.scan.photos.sure);
    // A keyboard press: focus is on the bulk press when it goes.
    const bulk = screen.getByRole("button", { name: collectionEditCopy.scan.photos.addSure(1) });
    bulk.focus();
    expect(document.activeElement).toBe(bulk);
    fireEvent.click(bulk);
    await screen.findByText(collectionEditCopy.scan.fix.onList);
    expect(onAdd).toHaveBeenCalledWith(expect.objectContaining({ oracleId: SOL.oracleId, name: "Sol Ring" }), "fast", expect.objectContaining({ photo: null }));
    // Focus moves to the list's own Stop once the press that held it is gone.
    await waitFor(() => expect(document.activeElement?.hasAttribute("data-scan-close")).toBe(true));
  });
});
