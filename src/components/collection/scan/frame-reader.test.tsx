import { afterEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";

// One model loads and its sibling fails: the one that loaded must not be kept for a pipeline that never runs.
const released = vi.fn();
let attempts = 0;
let fail = true;
const loadOrt = vi.fn(async () => ({}));
const pipelineArgs: unknown[][] = [];
const reads = vi.fn(async (): Promise<null> => null);
vi.mock("../../../lib/scan/pipeline", async (importOriginal) => ({
  sourceSize: (await importOriginal<typeof import("../../../lib/scan/pipeline")>()).sourceSize,
  loadOrt: () => loadOrt(),
  loadModelBytes: () => ({ detector: Promise.resolve(new Uint8Array()), embedder: Promise.resolve(new Uint8Array()) }),
  loadModels: async (_ort: unknown, hold: (s: { release(): void }) => unknown) => {
    attempts++;
    const n = attempts;
    const s = hold({ release: () => released(n) });
    if (fail) throw new Error("the embedder failed to load");
    return { detector: s, embedder: s };
  },
  framePipeline: (...args: unknown[]) => {
    pipelineArgs.push(args);
    return { read: () => reads() };
  },
}));
// The WebGPU embedder as frame-reader starts it: the run it answers is what `framePipeline` must be handed.
const gpuRun = async () => new Float32Array(1);
// Whether the WebGPU runtime is in Cache Storage as the scanner opens: it decides when the embedder starts.
let runtimeCached = false;
const gpuStarts = vi.fn();
vi.mock("../../../lib/scan/webgpu", () => ({
  gpuAdapter: async () => ({ gpu: true, adapter: null }),
  gpuRuntimeCached: async () => runtimeCached,
  NotCached: class NotCached extends Error {},
  loadGpuEmbedder: async () => gpuRun,
  startGpuEmbedder: async () => {
    gpuStarts();
    return gpuRun;
  },
}));

const { captureScanFallback } = vi.hoisted(() => ({ captureScanFallback: vi.fn() }));
vi.mock("../../../lib/analytics/posthog", () => ({ captureScanFallback }));

const { useFrameReader, useScanReader } = await import("./frame-reader");
/** The sheet's reader and one opening of the scanner on it, mounted and closed together. */
const useReader = (outline?: Parameters<typeof useFrameReader>[1]) => {
  const reader = useScanReader(true);
  return { ready: reader.ready, frame: useFrameReader(reader.read, outline) };
};
const { resetScanMarks, scanMark } = await import("../../../lib/scan/marks");

const sized = () => {
  const video = document.createElement("video");
  Object.defineProperty(video, "videoWidth", { value: 1280 });
  Object.defineProperty(video, "videoHeight", { value: 720 });
  return video;
};

describe("useFrameReader", () => {
  afterEach(() => {
    runtimeCached = false;
  });

  it("releases every session a failed load attempt kept, and tries again with its own", async () => {
    attempts = 0;
    released.mockClear();
    fail = true;
    const { result } = renderHook(() => useReader());
    // The load the mount started fails and releases what it kept; each read then tries again with its own holder.
    await vi.waitFor(() => expect(released).toHaveBeenCalledWith(1));
    await expect(result.current.frame(sized())).rejects.toThrow();
    await vi.waitFor(() => expect(released).toHaveBeenCalledWith(2));
    await expect(result.current.frame(sized())).rejects.toThrow();
    await vi.waitFor(() => expect(released).toHaveBeenCalledWith(3));
  });

  it("starts loading as the scanner mounts, before the camera gives a picture, and says once when it is ready", async () => {
    loadOrt.mockClear();
    fail = false;
    const { result } = renderHook(() => useReader());
    await vi.waitFor(() => expect(result.current.ready).toBe(true));
    expect(loadOrt).toHaveBeenCalledTimes(1);
    // A frame with no picture yet reads as no card; a sized frame reuses the load the mount started.
    expect(await result.current.frame(document.createElement("video"))).toEqual({ frame: { kind: "none" }, cardInView: false, dark: false });
    await result.current.frame(sized());
    expect(loadOrt).toHaveBeenCalledTimes(1);
    expect(result.current.ready).toBe(true);
  });

  it("sends a scan_fallback event for a fallback mark made while the models are held, once, and none after", () => {
    fail = false;
    const sheet = renderHook(() => useScanReader(true));
    const scanner = renderHook(() => useFrameReader(sheet.result.current.read));
    // The scanner closed for Review: a fallback now is still this load's.
    scanner.unmount();
    captureScanFallback.mockClear();
    scanMark("scan:webgpu-off", { stage: "run" });
    scanMark("scan:webgpu-off", { stage: "run" });
    expect(captureScanFallback).toHaveBeenCalledTimes(1);
    expect(captureScanFallback).toHaveBeenCalledWith({ kind: "webgpu", from: "webgpu", to: "wasm", reason: "run" });
    sheet.unmount();
    scanMark("scan:reader-off", { stage: "hang" });
    expect(captureScanFallback).toHaveBeenCalledTimes(1);
  });

  it("loads nothing for a read that lands after the scanner closed", async () => {
    loadOrt.mockClear();
    fail = false;
    const { result, unmount } = renderHook(() => useReader());
    await vi.waitFor(() => expect(loadOrt).toHaveBeenCalledTimes(1));
    const read = result.current.frame;
    unmount();
    expect((await read(sized())).frame.kind).toBe("none");
    expect(loadOrt).toHaveBeenCalledTimes(1);
  });

  it("keeps the models across a close and reopen of the scanner, and releases them once the sheet closes", async () => {
    loadOrt.mockClear();
    released.mockClear();
    fail = false;
    const sheet = renderHook(({ on }) => useScanReader(on), { initialProps: { on: false } });
    // Nothing loads before the first Scan press.
    expect(loadOrt).not.toHaveBeenCalled();
    sheet.rerender({ on: true });
    const first = renderHook(() => useFrameReader(sheet.result.current.read));
    await vi.waitFor(() => expect(sheet.result.current.ready).toBe(true));
    await first.result.current(sized());
    first.unmount();
    expect(released).not.toHaveBeenCalled();
    // Reopened from Review: ready from its first frame, on the same load.
    expect(sheet.result.current.ready).toBe(true);
    const second = renderHook(() => useFrameReader(sheet.result.current.read));
    await second.result.current(sized());
    expect(loadOrt).toHaveBeenCalledTimes(1);
    second.unmount();
    sheet.unmount();
    await vi.waitFor(() => expect(released).toHaveBeenCalled());
  });

  it("reads one frame at a time, a reopened scanner waiting for the closed one's last", async () => {
    fail = false;
    const sheet = renderHook(() => useScanReader(true));
    await vi.waitFor(() => expect(sheet.result.current.ready).toBe(true));
    let finish: () => void = () => {};
    reads.mockClear();
    reads.mockImplementationOnce(() => new Promise((r) => (finish = () => r(null))));
    const { read } = sheet.result.current;
    const one = read(sized(), () => true);
    const two = read(sized(), () => true);
    await vi.waitFor(() => expect(reads).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r, 20));
    expect(reads).toHaveBeenCalledTimes(1);
    finish();
    await Promise.all([one, two]);
    expect(reads).toHaveBeenCalledTimes(2);
  });

  it("with no runtime cached, starts the WebGPU embedder only once the first answer is drawn", async () => {
    resetScanMarks();
    pipelineArgs.length = 0;
    gpuStarts.mockClear();
    runtimeCached = false;
    fail = false;
    renderHook(() => useReader());
    await vi.waitFor(() => expect(pipelineArgs.length).toBe(1));
    const gpu = pipelineArgs[0][3] as Promise<unknown>;
    expect(gpu).toBeInstanceOf(Promise);
    // The models are loaded and the pipeline built: still no WebGPU load, as no answer is drawn.
    await new Promise((r) => setTimeout(r, 0));
    expect(gpuStarts).not.toHaveBeenCalled();
    scanMark("scan:answer-drawn");
    expect(await gpu).toBe(gpuRun);
    expect(gpuStarts).toHaveBeenCalledTimes(1);
  });

  it("with the runtime cached, starts the WebGPU embedder at open, before any answer", async () => {
    resetScanMarks();
    pipelineArgs.length = 0;
    gpuStarts.mockClear();
    runtimeCached = true;
    fail = false;
    renderHook(() => useReader());
    await vi.waitFor(() => expect(pipelineArgs.length).toBe(1));
    expect(await (pipelineArgs[0][3] as Promise<unknown>)).toBe(gpuRun);
    expect(gpuStarts).toHaveBeenCalledTimes(1);
  });
});
