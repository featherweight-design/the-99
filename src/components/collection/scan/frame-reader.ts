"use client";

import { captureClientError } from "../../../lib/sentry/capture-client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { framePipeline, loadModelBytes, loadModels, loadOrt, sourceSize, type OrtSession, type Source } from "../../../lib/scan/pipeline";
import type { OutlineStore } from "../../../lib/scan/outline";
import { sessionHolder } from "../../../lib/scan/sessions";
import { SCANNER_GPU_START, scannerGpuEmbedder } from "../../../lib/scan/gpu-start";
import { holdModelLoad } from "../../../lib/scan/model-progress";
import { resetScanMarks, scanMark, setScanMarkSink } from "../../../lib/scan/marks";
import { fallbackReporter } from "../../../lib/scan/fallback-events";
import { captureScanFallback } from "../../../lib/analytics/posthog";
import { pageReadsInWorker, ReaderGone, startWorkerReader, type WorkerReader } from "../../../lib/scan/read-worker-client";
import type { FrameRead } from "./use-card-scan";

type Pipe = Pick<ReturnType<typeof framePipeline>, "read">;

// Module scope, so a second load in the same page session does not send a kind again.
const reportFallback = fallbackReporter(captureScanFallback);

type Read = Awaited<ReturnType<Pipe["read"]>>;

/**
 * The scanner's models, held by whatever opens the scanner rather than by the scanner itself: the Add cards sheet keeps
 * one from its first Scan press until it closes, so going to Review and back finds the scanner already loaded
 * (Hugh, 2026-12-27) instead of building it again each time.
 */
export type ScanReader = {
  /** Reads one frame or photo, once the read before it has ended; `alive` false drops an answer nobody wants now. */
  read: (source: Source, alive: () => boolean) => Promise<Read>;
  /** Both models are loaded and warmed. */
  ready: boolean;
};

/**
 * The phone's own detector and embedder (`src/lib/scan/pipeline.ts`, 2c), loaded while `on`. The runtime and both
 * models start loading as the scanner first opens, beside the camera's own start rather than after it (lane 58,
 * 2026-11-13: the first card waited on both, one after the other), and every session is released when `on` ends or the
 * holder unmounts (`sessionHolder`), a load that finishes after that included. A chosen photo goes through the same
 * reader, so photos and the camera share one load of the models.
 *
 * Reads run in a worker where the browser can (`read-worker-client.ts`, card-scan speed lane PR D), so the page's
 * thread only captures each frame; elsewhere, and for the rest of a reader whose worker failed, on the main thread as
 * before.
 */
export function useScanReader(on: boolean): ScanReader {
  const [ready, setReady] = useState(false);
  // One holder per load attempt: a failed attempt closes its own, so a model that loaded beside one that failed (or
  // finishes loading after) is released rather than kept for a pipeline that will never run.
  const sessions = useRef<ReturnType<typeof sessionHolder<OrtSession>> | null>(null);
  const pipe = useRef<Promise<Pipe> | null>(null);
  const alive = useRef(true);
  // This attempt's WebGPU load: the embedder's bytes, kept from the open until the WebGPU embedder settles (it may read
  // them at open and again after the first answer) or the reader closes, and the abort its close sends to a runtime
  // download under way. A close drops the bytes, and the next load reads them from Cache Storage again.
  const gpuLoad = useRef<{ bytes: Promise<Uint8Array>; abort: AbortController } | null>(null);
  // This load's read worker, terminated as the reader closes, and whether its reads went back to the main thread.
  const worker = useRef<WorkerReader | null>(null);
  const mainOnly = useRef(false);
  // The abort for a worker still starting: the close terminates it at once, whatever stage it reached.
  const workerStart = useRef<AbortController | null>(null);
  // The last read, whichever scanner asked for it: a model runs one frame at a time, and the scanner reopened on this
  // reader may ask while the closed one's last frame is still being read.
  const last = useRef<Promise<unknown>>(Promise.resolve());

  const ensure = useCallback((): Promise<Pipe> => {
    if (pipe.current) return pipe.current;
    // A read that lands after the scanner closed must not load models nothing would ever release.
    if (!alive.current) return Promise.reject(new Error("the scanner closed"));
    const held = sessionHolder<OrtSession>();
    sessions.current = held;
    const attempt = (async () => {
      // The runtime and the model files download side by side; the sessions need both.
      // `report`: the scanner's load feeds its loading panel (`model-progress.ts`).
      const bytes = loadModelBytes(undefined, { report: true });
      if (!mainOnly.current && pageReadsInWorker()) {
        const start = new AbortController();
        workerStart.current = start;
        const reader = await startWorkerReader(bytes, {
          gpuMode: SCANNER_GPU_START,
          signal: start.signal,
          // The worker went mid-session: the next frame loads the main thread's reader, as on a first open.
          onGone: () => {
            mainOnly.current = true;
            if (worker.current === reader) worker.current = null;
            if (pipe.current === attempt) pipe.current = null;
            // The main thread's reader has its own load ahead: until it is in, the scanner is starting, not looking.
            if (alive.current && sessions.current === held) setReady(false);
          },
        }).finally(() => {
          if (workerStart.current === start) workerStart.current = null;
        });
        if (reader) {
          if (!alive.current || sessions.current !== held) {
            reader.close();
            throw new Error("the scanner closed");
          }
          worker.current = reader;
          setReady(true);
          return reader;
        }
        // Not this browser, or the worker would not start: the main thread reads, for the rest of this session.
        mainOnly.current = true;
      }
      const hold = (s: OrtSession) => {
        if (!held.accept(s)) throw new Error("the scanner closed");
        return s;
      };
      const infer = <T,>(fn: () => Promise<T>) => held.use(fn);
      const load = { bytes: bytes.embedder, abort: new AbortController() };
      if (sessions.current === held) gpuLoad.current = load;
      // The embedder moves to WebGPU where there is an adapter (`webgpu.ts`). Its runtime starts loading now, beside the
      // camera and the WASM models, when it is already in Cache Storage, else only once the first answer is drawn, so a
      // first-ever open never shares the network with it (`gpu-start.ts`). Until it is in, and for good if any part of
      // it fails, frames embed on WASM. A load the scanner's close cut short is not a failure.
      const open = () => alive.current && sessions.current === held;
      const gpu = scannerGpuEmbedder({
        mode: SCANNER_GPU_START,
        model: () => (open() && gpuLoad.current === load ? load.bytes : null),
        hold,
        infer,
        alive: open,
        signal: load.abort.signal,
      });
      void gpu.then(() => {
        if (gpuLoad.current === load) gpuLoad.current = null;
      });
      const ort = await loadOrt();
      const models = await loadModels(ort, hold, { bytes, infer });
      if (alive.current && sessions.current === held) setReady(true);
      return framePipeline(ort, models, infer, gpu);
    })();
    pipe.current = attempt;
    // A failed load is tried again on the next frame, with a holder of its own.
    attempt.catch((e) => {
      // A load the scanner's close cut short is not a failure to report.
      if (alive.current) captureClientError("scan.model-load", e);
      held.close();
      if (sessions.current === held) {
        gpuLoad.current?.abort.abort();
        gpuLoad.current = null;
        sessions.current = null;
      }
      if (pipe.current === attempt) pipe.current = null;
    });
    return attempt;
  }, []);

  useEffect(() => {
    if (!on) return;
    alive.current = true;
    mainOnly.current = false;
    // The start-up marks belong to the load: a scanner reopened on this reader keeps them, and whatever waits on one.
    resetScanMarks();
    // One `scan_fallback` event per fallback kind per page session (`fallback-events.ts`), one that comes while the list
    // is being reviewed included; the scan lab sets no sink.
    setScanMarkSink(reportFallback);
    scanMark("scan:open");
    // Held while on, so a load that finished stays in view (loading L2) through the warm-up; the store lets a finished
    // load go once nothing holds it, so the next load never draws the last one's.
    const letGo = holdModelLoad();
    // Started as the scanner opens; a failure here is retried by the first frame's read, which reports it.
    ensure().catch((e) => alive.current && captureClientError("scan.model-load", e));
    return () => {
      alive.current = false;
      setReady(false);
      letGo();
      setScanMarkSink(null);
      workerStart.current?.abort();
      workerStart.current = null;
      worker.current?.close();
      worker.current = null;
      pipe.current = null;
      sessions.current?.close();
      gpuLoad.current?.abort.abort();
      gpuLoad.current = null;
      sessions.current = null;
    };
  }, [on, ensure]);

  const read = useCallback((source: Source, wanted: () => boolean): Promise<Read> => {
    const mine = last.current.then(async () => {
      if (!wanted()) return null;
      return (await ensure()).read(source, () => alive.current && wanted());
    });
    last.current = mine.catch(() => {}); // silent-catch: expected: refusal (the read's own caller hears its failure; this lane only waits for it to settle)
    return mine;
  }, [ensure]);
  return useMemo(() => ({ read, ready }), [read, ready]);
}

/**
 * `useCardScan`'s `readFrame` on a `ScanReader`, for one opening of the scanner. A frame the pipeline cannot read yet
 * (the camera has no size) reads as no card, and so does a frame that was in a worker when it went, quietly. A live
 * frame also hands the card's outline to `outline`, for the viewfinder to draw where the card is (a chosen photo has
 * no viewfinder, so it never does); a read that ends after this scanner closed draws nothing.
 */
export function useFrameReader(read: ScanReader["read"], outline?: OutlineStore): (source: Source) => Promise<FrameRead> {
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
      outline?.clear();
    };
  }, [outline]);

  return useCallback(async (video: Source): Promise<FrameRead> => {
    // No picture yet (the camera is still being asked for, or was refused): nothing to read.
    const { width, height } = sourceSize(video);
    const live = "videoWidth" in video;
    if (!width || !height) {
      if (live) outline?.hide();
      return { frame: { kind: "none" }, cardInView: false, dark: false };
    }
    const once = () => read(video, () => open.current);
    // A read that fails (the models would not load, or a run threw) shows nothing for this frame, as no card does, and
    // the error goes on to `useCardScan` as it always did.
    const r = await once().catch((e: unknown) => {
      if (!(e instanceof ReaderGone)) throw e;
      // The worker went with this frame in it. A live frame reads as nothing (the next one reads on the main thread);
      // a chosen photo has no next frame, so it is read again, once, on the main thread.
      return live || !open.current ? null : once();
    }).catch((e: unknown) => {
      if (live) outline?.hide();
      throw e;
    });
    if (!open.current) return { frame: { kind: "none" }, cardInView: false, dark: false };
    if (!r || r.kind === "none") {
      if (live) outline?.hide();
      return { frame: { kind: "none" }, cardInView: false, dark: r?.dark ?? false };
    }
    if (live) outline?.show(r.outline);
    return { frame: { kind: "card", embedding: r.embedding }, cardInView: true, dark: r.dark, crop: r.crop };
  }, [outline, read]);
}
