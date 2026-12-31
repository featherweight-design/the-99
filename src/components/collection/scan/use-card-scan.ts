"use client";

import { captureClientError } from "../../../lib/sentry/capture-client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { SCAN_MODEL } from "../../../lib/card-scan/match";
import { CAMERA_CONSTRAINTS, torchOf, type Torch } from "../../../lib/scan/camera";
import type { Source } from "../../../lib/scan/pipeline";
import { serverScanner, type ServerState } from "../../../lib/scan/server-scan";
import type { ScanFrame } from "../../../lib/scan/stable-card";
import { photoOf } from "../../../lib/scan/photo";
import type { ScanSource } from "../../../lib/collection/add-lines";
import type { PrintingChoice } from "../../../lib/collection/catalog-read";
import { orderPrintings } from "../../../lib/scan/printing-order";
import { scanMark } from "../../../lib/scan/marks";
import { scanThumb } from "./scan-view";
import { readScanMode, writeScanMode } from "./mode-memory";
import type { ScanGuess, ScanMode, ScanScreen } from "./scan-view";
import { addedLeft, goesUnseen, nextAsked, scanScreen, toScanGuess } from "./screen-state";
import type { ScanTimer } from "../../../lib/scan/timing";

/** One read of the camera: the detector's and embedder's answer for the frame (2c's module, injected), whether it
 * was too dark to read, and the card as the embedder saw it (its normalised crop), for the list's "Your scan". */
export type FrameRead = { frame: ScanFrame; cardInView: boolean; dark: boolean; crop?: Float32Array };

/** What an add carries with it: the card's photo as read, and the closest cards, the added one first (L2). */
export type ScanCapture = ScanSource;

/** Normal mode's pick, made in the camera: the card's printings as loaded, and the one chosen. */
export type ScanPicked = { choices: PrintingChoice[]; printing: PrintingChoice };

/**
 * What putting a card on the list answered. `false`: it is not on the list. `true`: it is, for good. `settled`: it is
 * on the list NOW, provisionally (Auto's optimistic add, Hugh 2026-10-16): the promise answers true when the line is
 * kept and false when it was rolled back (its printings could not be read).
 */
export type AddOutcome = boolean | { settled: Promise<boolean> };

/**
 * The duplicate rule's mark after an optimistic add is taken back: when the mark is still this add's, the one it
 * replaced comes back, unless that one was taken back too; any other mark (a newer add's) is left alone.
 */
export function markAfterTakeBack<M extends object>(current: M | null, mark: M, before: M | null, takenBack: WeakSet<object>): M | null {
  if (current !== mark) return current;
  return before && !takenBack.has(before) ? before : null;
}

/** The answer turned down after a take-back: its own, only while it is still the answer on screen. */
export function dismissedAfterTakeBack(current: object | null, from: object | null, live: object | null): object | null {
  return from !== null && from === live ? from : current;
}

/** Whether an add is kept, waiting for an optimistic one to settle. */
export async function addKept(out: AddOutcome): Promise<boolean> {
  return typeof out === "boolean" ? out : out.settled;
}

type Answer = Extract<ServerState, { kind: "match" }>["result"];

/** What the scanner saw when a card was taken: its closest cards and its photo. */
/** `empties` is how many empty frames had been read when the card was taken: an add that lands after the frame
 * emptied is a card already out of view, so the next one in is a new copy (R2), not a duplicate (R1). */
/** `empties`: the frame's empty count then, or -1 when the card had already left it. */
type Snap = { named: ScanGuess[]; crop: Float32Array | null; empties: number; answer: Answer | null };

/** The confirmation of the card just added. `mark` is its add's; `gone`: the frame emptied since, for good; `left`:
 * another card answered in its place, taken back if this one answers again. */
type Added = {
  mark: object; guess: ScanGuess; answer: Answer | null; gone: boolean; left: boolean;
  owned: { have: number; after: number } | null;
};

/** The least the added panel stays up once its card is gone (READINESS: "about 0.8s"). */
export const ADDED_MS = 800;
/** How long the card just added may go unread, a hand or a blur in the way, before its confirmation lets go. */
export const ADDED_UNSEEN_MS = 1500;
/** How long frames must stay dark before the dark line shows. */
export const DARK_HOLD_MS = 1000;
/** The longest the read loop waits on the server before it reads a frame anyway. A lookup answers in about 100ms. */
export const MAX_WAIT_MS = 1000;
/** How often the read loop looks whether the shelf has closed. */
const REST_MS = 50;
/** The longest the read loop waits for the camera to move again once the shelf has closed. */
const FRESH_MS = 1000;
/** Failed reads in a row before the player is told the scanner cannot start. */
export const READ_FAILURES_TOLD = 3;

const NO_LIST: ReadonlyMap<string, number> = new Map();
const IDLE: ServerState = { kind: "idle" };

export type CardScanDeps = {
  /** Reads the video's current frame (or a chosen photo). Resolves when the detector and embedder are done with it. */
  readFrame: (source: Source) => Promise<FrameRead>;
  getUserMedia?: (c: MediaStreamConstraints) => Promise<MediaStream>;
  fetch?: typeof fetch;
  wait?: (ms: number) => Promise<void>;
  now?: () => number;
  storage?: Storage | null;
  /** The crop as a picture; the canvas's own by default. */
  photo?: (crop: Float32Array) => string | null;
  /** A card's printings, for Normal mode's step in the camera; an empty list or a throw is a read that failed. */
  loadChoices?: (oracleId: string) => Promise<PrintingChoice[]>;
  /** Fetches a picture ahead of its tile (the step's short list); the browser's own `Image` by default. */
  preload?: (src: string) => void;
  /** The session's timing row (`timing.ts`), when the scanner keeps one. */
  timer?: ScanTimer;
};

export type CardScan = {
  screen: ScanScreen;
  mode: ScanMode;
  torch: { available: boolean; on: boolean };
  count: number;
  /** The image of the card just added, for the shipped tray's flip. */
  flipTo: string | null;
  attachVideo: (el: HTMLVideoElement | null) => void;
  setMode: (m: ScanMode) => void;
  toggleTorch: () => void;
  hold: () => void;
  cancelHold: () => void;
  add: () => void;
  pick: (oracleId: string) => void;
  /** None of these: adds nothing, and reading carries on past this answer. */
  dismiss: () => void;
  /** Normal mode: the printing chosen in the camera, which puts the card on the list. */
  choosePrinting: (printing: PrintingChoice) => void;
  /** Normal mode: not this card after all. Nothing is added, and reading carries on past this answer. */
  notThis: () => void;
};

/**
 * The scanner, composed (card-scan PR 3 on PR 2b's modules): the rear camera, one read of each frame through
 * `readFrame`, the server scanner (at most three lookups per card, each retried up to twice, never per frame), and what the player did (hold, add, pick). It owns
 * every piece of state `ScannerView` draws, and hands each added card to `onAdd` with the mode it was added under,
 * since a change of mode mid-batch affects only the cards after it.
 */
export function useCardScan(
  active: boolean,
  deps: CardScanDeps,
  /** Puts the card on the list (at `picked`'s printing when Normal chose one); answers false when it could not. */
  onAdd: (guess: ScanGuess, mode: ScanMode, scan: ScanCapture, picked?: ScanPicked) => AddOutcome | Promise<AddOutcome>,
  /** `removed` names the card an optimistic add took back off the list. */
  onProblem: (kind: "failed" | "refused" | "notReady" | "notAdded" | "noStart" | "removed", name?: string) => void,
  /** Copies on the sheet's list, by oracle id, live: Review's count and "again" read the list, which the sheet can
   * still edit while the scanner is open. */
  listed: ReadonlyMap<string, number> = NO_LIST,
  /** The Review shelf is over the camera: it stays open, but nothing is read and nothing is added (scanner release, R8). */
  resting = false,
  /** The scanner release (`SCANNER_RELEASE_ENABLED`): a question holds still, and so does the confirmation through an unsure reread. */
  steady = true,
): CardScan {
  // The caller's deps are read through a ref, so a new object each render never restarts the camera or the loop.
  const depsRef = useRef(deps);
  useEffect(() => {
    depsRef.current = deps;
  });
  // Read through a ref by the read loop, which must not restart when the caller passes a new function.
  const onProblemRef = useRef(onProblem);
  useEffect(() => {
    onProblemRef.current = onProblem;
  });

  const now = useCallback(() => (depsRef.current.now ?? (() => performance.now()))(), []);
  const [mode, setModeState] = useState<ScanMode>(() => readScanMode(deps.storage === undefined ? safeLocalStorage() : deps.storage));
  // Read by setMode, which keeps one identity across renders.
  const modeRef = useRef(mode);
  useEffect(() => {
    modeRef.current = mode;
  });
  const [blocked, setBlocked] = useState(false);
  const [heard, setServer] = useState<ServerState>(IDLE);
  // The question on screen (Not sure, or a token's pick), held up as the confirmation is (`nextAsked`).
  const [asked, setAsked] = useState<Extract<ServerState, { kind: "match" }> | null>(null);
  const server = (steady ? asked : null) ?? heard;
  const [read, setRead] = useState<{ cardInView: boolean; dark: boolean }>({ cardInView: false, dark: false });
  const [held, setHeld] = useState<ScanGuess | null>(null);
  // The confirmation the press down began on: it stands until the release, or its button would be replaced under the
  // finger and the press lost, the feed left frozen.
  const [heldOn, setHeldOn] = useState<object | null>(null);
  const [lastConfirmed, setAdded] = useState<Added | null>(null);
  // The add whose first `ADDED_MS` are still running: its panel stands whatever the camera sees.
  const [fresh, setFresh] = useState<object | null>(null);
  // The list as the last render saw it, for an add's `after` (token scan pick A3), read before the add lands.
  const listedRef = useRef(listed);
  useEffect(() => {
    listedRef.current = listed;
  });
  const [lastAdded, setLastAdded] = useState<{ oracleId: string; emptiedSince: boolean } | null>(null);
  const [dismissed, setDismissed] = useState<object | null>(null);
  // Normal mode's printing step for one card, held until a printing is chosen or the card is turned down: the
  // answer it came from (so Not this card can pass it), what the scanner saw, and the printings once they load.
  const [choosing, setChoosing] = useState<{ guess: ScanGuess; snap: Snap; answer: Answer | null; choices: PrintingChoice[] | null } | null>(null);
  const chooseSeq = useRef(0);
  // Dark only once a dark frame has held for `DARK_HOLD_MS` (READINESS: "for about 1s"), so one dim frame never
  // flickers the line; a bright frame ends it at once.
  const darkSince = useRef<number | null>(null);
  const [torch, setTorch] = useState<{ handle: Torch | null; on: boolean }>({ handle: null, on: false });
  const [videoEl, setVideoEl] = useState<HTMLVideoElement | null>(null);
  const torchBusy = useRef(false);
  // The newest frame that held a card: the card an add is pressed for is still in view, so its photo is this one.
  const lastCrop = useRef<Float32Array | null>(null);
  // Each answer's own photo: a question can stand while another card is already in view, and a pick from it is still
  // about the card it was asked of.
  const cropOf = useRef(new WeakMap<object, Float32Array | null>());
  // What the scanner saw as a hold began (V4): the frozen guess's own photo and closest cards.
  const heldSnap = useRef<({ oracleId: string } & Snap) | null>(null);
  // One add at a time: a second tap while the first waits for its printings would add the card again unasked. The
  // read loop also waits while it is set, as it does while Normal's printings load.
  const committing = useRef(false);
  const loadingChoices = useRef(false);
  // Empty frames read so far, counted by the read loop.
  const empties = useRef(0);
  // The answer (and mode) already taken by itself in this view: the take lands a microtask later, and a render
  // before it must not take the same answer twice.
  const taken = useRef<{ answer: object | null; mode: ScanMode } | null>(null);

  // The camera, while the scanner is open and the element exists. A refusal (or no camera) is the blocked screen.
  useEffect(() => {
    if (!active || !videoEl) return;
    let stream: MediaStream | null = null;
    let gone = false;
    const gum = depsRef.current.getUserMedia ?? ((c: MediaStreamConstraints) => navigator.mediaDevices.getUserMedia(c));
    // Asked inside the chain, so a browser with no camera API at all (it throws rather than rejects) is blocked too.
    Promise.resolve()
      .then(() => gum(CAMERA_CONSTRAINTS))
      .then(
      (s) => {
        if (gone) return s.getTracks().forEach((t) => t.stop());
        scanMark("scan:camera");
        stream = s;
        videoEl.srcObject = s;
        // `play` answers a promise in browsers and nothing in some test DOMs.
        void Promise.resolve(videoEl.play?.()).catch(() => {}); // silent-catch: expected: refusal, the browser refused autoplay
        setTorch({ handle: torchOf(s.getVideoTracks()[0] ?? null), on: false });
      },
      () => !gone && setBlocked(true),
    );
    return () => {
      gone = true;
      stream?.getTracks().forEach((t) => t.stop());
      videoEl.srcObject = null;
    };
  }, [active, videoEl]);

  // The held card's frame stays on screen while the press is down (V4), and the feed runs again on release.
  useEffect(() => {
    if (!videoEl?.srcObject) return;
    try {
      if (held || resting) videoEl.pause();
      else void Promise.resolve(videoEl.play?.()).catch(() => {}); // silent-catch: expected: refusal, the browser refused autoplay
    } catch {
      // silent-catch: expected: refusal, a test DOM with no media playback
    }
  }, [held, resting, videoEl]);

  // Read by the loop, which must not restart (and forget the card in view) when the shelf opens or closes.
  const restingRef = useRef(resting);
  const steadyRef = useRef(steady);
  useLayoutEffect(() => {
    restingRef.current = resting;
    steadyRef.current = steady;
  }, [resting, steady]);
  // What the scanner last heard is let go as the shelf opens: after it closes, a card is added only from a frame read
  // since.
  const [wasResting, setWasResting] = useState(resting);
  if (wasResting !== resting) {
    setWasResting(resting);
    if (resting) setServer(IDLE);
  }

  // The read loop: one frame at a time, each awaited, so a slow model never queues frames behind it.
  useEffect(() => {
    if (!active || !videoEl || blocked) return;
    let stop = false;
    const scanner = serverScanner(
      SCAN_MODEL,
      {
        fetch: (...a: Parameters<typeof fetch>) => {
          scanMark("scan:lookup-sent");
          const res = (depsRef.current.fetch ?? fetch)(...a);
          void Promise.resolve(res).then(() => scanMark("scan:lookup-answered"), () => {});
          return res;
        },
        wait: (ms) => (depsRef.current.wait ?? ((x: number) => new Promise<void>((r) => setTimeout(r, x))))(ms),
        now,
      },
      // A match is published only through `frame()`'s answer, which checks it against the card still in view: one
      // that lands after its card left would otherwise be addable until the next read.
      (s) => {
        if (s.kind !== "match") {
          setServer(s);
          setAsked((q) => nextAsked(q, s));
        }
        // The scanner goes idle through here only when its tracker says the frame emptied: it holds a card across a
        // missed frame or two, and so must the duplicate rule, or a card that flickered would be taken again (R1). An
        // empty view ends the one an answer was taken in, so the card coming back is a new copy (R2).
        if (s.kind === "idle") {
          empties.current++;
          depsRef.current.timer?.emptied();
          taken.current = null;
          setLastAdded((l) => (l && !l.emptiedSince ? { ...l, emptiedSince: true } : l));
          setAdded((a) => (a && !a.gone ? { ...a, gone: true } : a));
          setAsked(null);
        }
        noteAdded(s);
      },
    );
    const noteAdded = (s: ServerState) => setAdded((a) => {
      const left = a && addedLeft({ oracleId: a.guess.oracleId, answer: a.answer }, s, steadyRef.current);
      return a && left !== null && left !== a.left ? { ...a, left } : a;
    });
    // The frames' own word: the server's state for this frame, and how long the card it answered for has gone unseen
    // with something else in view (a frame that empties ends the confirmation through the callback above).
    let unseen: number | null = null;
    const publish = (s: ServerState, at: number) => {
      if (s.kind === "match" && !cropOf.current.has(s.result)) cropOf.current.set(s.result, lastCrop.current);
      setServer(s);
      noteAdded(s);
      setAsked((q) => nextAsked(q, s));
      if (!goesUnseen(s, scanner.waiting())) unseen = null;
      else if (unseen === null) unseen = at;
      else if (at - unseen >= ADDED_UNSEEN_MS) {
        setAdded((a) => (a && !a.left ? { ...a, left: true } : a));
        setAsked(null);
      }
    };
    (async () => {
      let failures = 0;
      let rested = false;
      while (!stop) {
        if (restingRef.current) {
          unseen = null;
          rested = true;
          await new Promise((res) => setTimeout(res, REST_MS));
          continue;
        }
        // The picture was paused with the shelf open: the frame it stopped on is not what the camera sees now.
        if (rested) {
          rested = false;
          await freshFrame(videoEl);
          continue;
        }
        const t = now();
        let r: FrameRead;
        try {
          r = await depsRef.current.readFrame(videoEl);
        } catch (e) {
          if (stop) break;
          captureClientError("scan.frame-read", e);
          // The models would not load or a read threw: nothing on screen is being read, so no answer stands, and
          // the player is told once rather than left holding a card up. It keeps trying, further apart.
          failures++;
          if (failures === READ_FAILURES_TOLD) onProblemRef.current("noStart");
          setRead({ cardInView: false, dark: false });
          const failedAt = now();
          publish(scanner.frame({ kind: "none" }, failedAt), failedAt);
          await new Promise((res) => setTimeout(res, Math.min(4000, 250 * 2 ** Math.min(failures, 4))));
          continue;
        }
        failures = 0;
        if (stop) break;
        // The shelf opened while this frame was being read: it is dropped, as every frame under the shelf is.
        if (restingRef.current) continue;
        const at = now();
        if (!r.dark) darkSince.current = null;
        else if (darkSince.current === null) darkSince.current = at;
        const dark = darkSince.current !== null && at - darkSince.current >= DARK_HOLD_MS;
        setRead((prev) => (prev.cardInView === r.cardInView && prev.dark === dark ? prev : { cardInView: r.cardInView, dark }));
        if (r.crop) lastCrop.current = r.crop;
        // The scanner's own answer for this frame: a match the frame no longer shows is withdrawn here, not through
        // its callback, so a press never adds the card that was in view before this one.
        // A frame of a camera with no picture yet runs no model, so it is not a read.
        if (videoEl.videoWidth > 0) depsRef.current.timer?.frame(t, at, r.frame.kind === "card");
        publish(scanner.frame(r.frame, now(), t), at);
        // Always hand the browser a turn: a read that answers at once (the camera has no size yet, or no card)
        // would otherwise spin this loop on resolved promises and starve the very events that give the video its size.
        await afterPaint();
        // While the scanner waits on the server (a card's lookup, an add's printings, Normal's printings), no frame
        // is read: a read is one long run of the models, and each step of a response (its headers, its body, the
        // render it sets off) waits for the read in progress to end, so reading on cost a whole read per step, about
        // 1.4s of a phone's 3s frame-to-guess (the speed lane's measure, 2026-10-16). The card in view is read
        // again once the answer is in.
        // The wait is bounded: a request that hangs must not stop the reads that would forget it (a frame that
        // empties, or another card), so after `MAX_WAIT_MS` one frame is read and the wait begins again.
        const waitFrom = performance.now();
        while (!stop && (scanner.waiting() || committing.current || loadingChoices.current) && performance.now() - waitFrom < MAX_WAIT_MS) {
          await afterPaint();
        }
      }
    })();
    return () => {
      stop = true;
      scanner.stop();
    };
  }, [active, videoEl, blocked, now]);

  // A refusal or failure is said once, as it arrives; the screen goes back to looking.
  const lastProblem = useRef<ServerState["kind"] | null>(null);
  useEffect(() => {
    if ((server.kind === "failed" || server.kind === "refused") && lastProblem.current !== server.kind) {
      onProblem(server.kind === "refused" && server.reason === "notReady" ? "notReady" : server.kind);
    }
    lastProblem.current = server.kind;
  }, [server, onProblem]);

  useEffect(() => {
    if (!fresh) return;
    const t = setTimeout(() => setFresh(null), ADDED_MS);
    return () => clearTimeout(t);
  }, [fresh]);
  // The confirmation stands for its first moment, then for as long as its card is the one in view and on the list. A
  // token's gives way to the pick, whose tiles say how many are on (token scan pick P6).
  const isFresh = lastConfirmed !== null && lastConfirmed.mark === fresh;
  const stands = lastConfirmed !== null && !lastConfirmed.gone && !lastConfirmed.left && lastConfirmed.guess.kind !== "token" && (listed.get(lastConfirmed.guess.oracleId) ?? 0) > 0;
  const pressed = lastConfirmed !== null && held !== null && heldOn === lastConfirmed.mark;
  const added = isFresh || stands || pressed ? lastConfirmed : null;

  const inputs = { blocked, server, cardInView: read.cardInView, dark: read.dark, held, added, onList: listed, lastAdded, dismissed };
  // The screen as the camera reads it, before Normal's printing step takes the panel over.
  const reading = scanScreen(inputs);
  const screen = choosing ? scanScreen({ ...inputs, choosing }) : reading;
  const answer = server.kind === "match" ? server.result : null;
  // The answer last on screen, for a rollback that lands later: only that answer is turned down. Kept across a missed
  // frame or two (the server keeps its match through them, so the same answer comes back), replaced by the next one.
  const liveAnswer = useRef<object | null>(null);
  useEffect(() => {
    if (answer) liveAnswer.current = answer;
  });
  // Marks of optimistic adds that were taken back: a later rollback never restores one of them.
  const takenBack = useRef(new WeakSet<object>());
  // The answer is drawn: the timing row's frame-to-guess ends at the commit that puts it on the panel (a sure card, a token pick or
  // Not sure), which the next paint shows. A panel over it (a printing step, Added, a hold) is not the answer drawn.
  const answerShown = answer !== null && screen.kind === "scanning" && ((screen.panel.kind === "sure" && !screen.panel.held) || screen.panel.kind === "notSure" || screen.panel.kind === "pickToken");
  useLayoutEffect(() => {
    if (!answerShown) return;
    scanMark("scan:answer-drawn");
    depsRef.current.timer?.answered(now());
  }, [answerShown, answer, now]);
  const snapNow = useCallback(
    (): Snap => ({ named: server.kind === "match" ? server.result.guesses.slice(0, 3).map(toScanGuess) : [], crop: steady && asked ? (cropOf.current.get(asked.result) ?? null) : lastCrop.current, empties: empties.current, answer: server.kind === "match" ? server.result : null }),
    [server, asked, steady],
  );

  // The screen says a card is on the list the moment the list has it. In Auto that is at once (the sheet lists the
  // card, then reads its printings behind the camera); an add the sheet later takes back is undone here and said.
  const commit = useCallback(
    async (g: ScanGuess, given?: Snap, picked?: ScanPicked, from: object | null = null): Promise<boolean> => {
      // A press during an add in flight still let go of its hold: clear it before the one-at-a-time guard, or the
      // scanner would show Held, with the feed frozen, once the first add's panel goes.
      setHeld(null);
      if (committing.current) {
        // That press is discarded, and its snapshot with it, or a later add of the card would carry its photo.
        heldSnap.current = null;
        return false;
      }
      committing.current = true;
      const onListBefore = listedRef.current.get(g.oracleId) ?? 0;
      const startedAt = now();
      let out: AddOutcome;
      let snap: Snap;
      try {
        // A held card adds what the scanner saw when the press went down; frames read since are another moment.
        snap = given ?? (heldSnap.current?.oracleId === g.oracleId ? heldSnap.current : snapNow());
        heldSnap.current = null;
        const capture: ScanCapture = {
          photo: snap.crop ? (depsRef.current.photo ?? photoOf)(snap.crop) : null,
          guesses: [g, ...snap.named.filter((x) => x.oracleId !== g.oracleId && x.kind !== "token")].slice(0, 3).map(({ oracleId, name, imageUri, printings }) => ({ oracleId, name, imageUri, printings })),
        };
        out = await onAdd(g, mode, capture, picked);
      } finally {
        // Released as soon as the card is on the list, so the camera reads on while an optimistic add settles: a
        // second take of this card is held off by `lastAdded` and the take's own guard, not by this.
        committing.current = false;
      }
      if (out === false) {
        onProblem("notAdded");
        return false;
      }
      // A press made while this add waited is over with it: the Added panel replaces its button, so no release
      // would ever clear that hold, or its snapshot.
      setHeld(null);
      heldSnap.current = null;
      setChoosing(null);
      depsRef.current.timer?.added(startedAt, now());
      const mark = { oracleId: g.oracleId, emptiedSince: empties.current !== snap.empties };
      // A token the reader already holds says the count it lands at (token scan pick A3): this copy and any on the list.
      const have = g.kind === "token" ? (g.owned ?? 0) : 0;
      const owned = have > 0 ? { have, after: have + onListBefore + 1 } : null;
      // The mark this add replaced: a take-back puts it back, so the copy added before it is still the duplicate
      // (R1) and the card in view is not taken again and again.
      let before: typeof lastAdded = null;
      setLastAdded((prev) => {
        before = prev;
        return mark;
      });
      setAdded({ mark, guess: g, answer: snap.answer, gone: mark.emptiedSince, left: false, owned });
      setFresh(mark);
      if (out !== true) {
        void out.settled.then((kept) => {
          if (kept) return;
          // Taken back: the panel and the duplicate rule let go of it, and the answer it came from is not
          // taken again while it stays in view (a failed take never was). Review's count follows the list.
          takenBack.current.add(mark);
          setAdded((a) => (a?.mark === mark ? null : a));
          // Two adds in flight can fail in either order: the mark this one replaced is put back only while it still
          // stands for a card on the list, and a newer card's mark is never touched.
          setLastAdded((l) => markAfterTakeBack(l, mark, before, takenBack.current));
          // Only the answer still on screen is turned down, so an older take-back never replaces a newer one's.
          setDismissed((d) => dismissedAfterTakeBack(d, from, liveAnswer.current));
          onProblemRef.current("removed", g.name);
        });
      }
      return true;
    },
    [onAdd, mode, onProblem, snapNow, now],
  );

  // Normal mode's printing step, in the camera (Hugh, 2026-10-16): the card is held on the panel while its printings
  // load and the player picks one. A read that fails, or finds none, says so and turns that answer down, so the step
  // does not open again for the card still in view.
  // Normal's printings, read once per card in a scanner session and begun as soon as the card is answered, so the
  // step opens on printings already loading; the short list's pictures are fetched as they land, ahead of their tiles.
  const choicesCache = useRef(new Map<string, Promise<PrintingChoice[]>>());
  const preloaded = useRef(new Set<string>());
  const choicesFor = useCallback((g: ScanGuess): Promise<PrintingChoice[]> => {
    let read = choicesCache.current.get(g.oracleId);
    if (!read) {
      const load = depsRef.current.loadChoices;
      read = Promise.resolve()
        .then(() => (load ? load(g.oracleId) : []))
        .catch((e) => {
          captureClientError("scan.choices", e);
          return [] as PrintingChoice[];
        })
        .then((choices) => {
          // A read that failed (or found none) is not kept, so the next time the card is chosen it is read again.
          if (choices.length === 0 && choicesCache.current.get(g.oracleId) === read) choicesCache.current.delete(g.oracleId);
          return choices;
        });
      choicesCache.current.set(g.oracleId, read);
    }
    // Each scan's own short list is fetched ahead, a second copy scanned from another printing included.
    return read.then((choices) => {
      const preload = depsRef.current.preload ?? preloadImage;
      for (const c of orderPrintings(choices, g.printings ?? []).short) {
        const src = c.imageUri && scanThumb(c.imageUri);
        if (src && !preloaded.current.has(src)) {
          preloaded.current.add(src);
          preload(src);
        }
      }
      return choices;
    });
  }, []);
  const choose = useCallback((g: ScanGuess, snap: Snap, from: Answer | null) => {
    const seq = ++chooseSeq.current;
    setChoosing({ guess: g, snap, answer: from, choices: null });
    loadingChoices.current = true;
    void choicesFor(g)
      .then((choices) => {
        if (seq === chooseSeq.current) loadingChoices.current = false;
        if (seq !== chooseSeq.current) return;
        // A card with one printing needs no step (Hugh, 2026-10-16): it goes on at that printing. Any other card asks,
        // however clearly one printing scored ahead: lookalike printings can score far apart (`orderPrintings`).
        const order = choices.length > 0 ? orderPrintings(choices, g.printings ?? []) : null;
        // Under the shelf nothing is added: the card's one printing waits on its step.
        if (order?.autoPick && order.preselected && !restingRef.current) {
          setChoosing((c) => (c ? { ...c, choices } : c));
          void commit(g, snap, { choices, printing: order.preselected }).then((ok) => {
            // An add that did not land leaves no step behind: the answer is turned down, as a take that failed is.
            if (ok || seq !== chooseSeq.current) return;
            setChoosing(null);
            setDismissed(from);
          });
          return;
        }
        if (choices.length > 0) return setChoosing((c) => (c ? { ...c, choices } : c));
        setChoosing(null);
        setDismissed(from);
        onProblemRef.current("notAdded");
      });
  }, [choicesFor, commit]);
  // In Normal, the printings of every card the server names start loading the moment it answers, sure or not, so the
  // step that follows (by itself, or a pick from Not sure) opens on printings already on their way.
  // Once per answer: the same answer handed back again (after a frame that was not its card) starts nothing new. A
  // layout effect declared before the take below, so it runs first and the take's step finds the read already begun.
  const prefetched = useRef<object | null>(null);
  useLayoutEffect(() => {
    if (mode !== "normal" || !answer || prefetched.current === answer) return;
    prefetched.current = answer;
    for (const g of answer.guesses.slice(0, 3)) void choicesFor(toScanGuess(g));
  }, [mode, answer, choicesFor]);
  // A scanner that closes takes any printing step still loading with it: a lone printing landing afterwards adds nothing.
  useEffect(() => () => {
    chooseSeq.current++;
  }, []);
  const stopChoosing = useCallback(() => {
    chooseSeq.current++;
    loadingChoices.current = false;
    setChoosing(null);
  }, []);

  // A sure answer goes on by itself (Hugh, 2026-10-16): in Auto straight onto the list at the printing it matched, in
  // Normal to the printing step. A card the scanner has just added and that never left the frame is not taken again
  // (R1), and Add another copy is a press. Below the gate the panel still asks Not sure, Which is it?.
  const sure = reading.kind === "scanning" && reading.panel.kind === "sure" && !reading.panel.held ? reading.panel : null;
  // A layout effect, so the take has begun (and the read loop waits for it) before the frame that draws the answer
  // is painted: the loop reads the next frame only after that paint.
  useLayoutEffect(() => {
    if (!sure || resting || added || choosing || committing.current) return;
    if (sure.again?.kind === "duplicate") return;
    if (lastAdded?.oracleId === sure.guess.oracleId && !lastAdded.emptiedSince) return;
    if (taken.current && taken.current.answer === answer && taken.current.mode === mode) return;
    taken.current = { answer, mode };
    const g = sure.guess;
    const snap = snapNow();
    const from = answer;
    void Promise.resolve().then(async () => {
      if (mode === "normal") return choose(g, snap, from);
      // A card that could not be added is not tried again while it stays in view: the toast said so once.
      if (!(await commit(g, snap, undefined, from))) setDismissed(from);
    });
  });

  // Through useCallback, so a render never reads the deps ref: only the press does.
  const setMode = useCallback((m: ScanMode) => {
    // The mode already on changes nothing, and leaves an open printing step alone.
    if (m === modeRef.current) return;
    // A printing step open when Auto is chosen is left: the card is read again under the new mode.
    stopChoosing();
    depsRef.current.timer?.modePressed(now());
    setModeState(m);
    writeScanMode(depsRef.current.storage === undefined ? safeLocalStorage() : depsRef.current.storage, m);
  }, [stopChoosing, now]);

  // What a press on the card on the panel adds with. The confirmation can outlast its card for a moment: once another
  // card has answered, or the frame has emptied, the copy keeps its own card's answer and takes nothing from the frame.
  const pressSnap = (): Snap => {
    const seen = snapNow();
    if (!added) return seen;
    const other = addedLeft({ oracleId: added.guess.oracleId, answer: added.answer }, heard, steady) === true;
    return {
      ...(added.gone || other ? { named: [], crop: null, answer: added.answer } : { ...seen, answer: seen.answer ?? added.answer }),
      empties: added.gone ? -1 : seen.empties,
    };
  };
  // The confirmation's Add another copy is a press on the card it confirms.
  const current = screen.kind === "scanning" && (screen.panel.kind === "sure" || screen.panel.kind === "added") ? screen.panel.guess : null;
  const notSure = screen.kind === "scanning" && (screen.panel.kind === "notSure" || screen.panel.kind === "pickToken") ? screen.panel.guesses : [];

  return {
    screen,
    mode,
    torch: { available: torch.handle?.available ?? false, on: torch.on },
    count: [...listed.values()].reduce((a, b) => a + b, 0),
    flipTo: isFresh ? lastConfirmed.guess.imageUri : null,
    attachVideo: setVideoEl,
    setMode,
    toggleTorch: () => {
      const h = torch.handle;
      // One change at a time: a second press before the camera answers would ask for the same state again.
      if (!h?.available || torchBusy.current) return;
      torchBusy.current = true;
      const next = !torch.on;
      void h
        .set(next)
        .then((ok) => ok && setTorch((t) => ({ ...t, on: next })))
        .finally(() => {
          torchBusy.current = false;
        });
    },
    hold: () => {
      if (!current) return;
      heldSnap.current = { oracleId: current.oracleId, ...pressSnap() };
      setHeldOn(added?.mark ?? null);
      setHeld(current);
    },
    cancelHold: () => {
      heldSnap.current = null;
      setHeld(null);
    },
    add: () => {
      const g = held ?? current;
      if (!g) return;
      if (mode === "fast") return void commit(g);
      // Normal's Add another copy opens the printing step with what the scanner saw when the press went down.
      const snap = heldSnap.current?.oracleId === g.oracleId ? heldSnap.current : pressSnap();
      heldSnap.current = null;
      setHeld(null);
      choose(g, snap, snap.answer);
    },
    dismiss: () => setDismissed(answer),
    pick: (oracleId) => {
      const g = notSure.find((x) => x.oracleId === oracleId);
      if (!g) return;
      // Token scan pick P2: a token is one copy at a tap in either mode, with no printing step.
      if (mode === "fast" || g.kind === "token") return void commit(g);
      choose(g, { ...snapNow(), named: notSure }, answer);
    },
    choosePrinting: (printing) => {
      const c = choosing;
      if (!c?.choices?.some((x) => x.scryfallId === printing.scryfallId)) return;
      void commit(c.guess, c.snap, { choices: c.choices, printing });
    },
    notThis: () => {
      if (!choosing) return;
      setDismissed(choosing.answer);
      stopChoosing();
    },
  };
}

/** Resolves once a video that was paused shows a new frame, or after `FRESH_MS` where none comes or the browser cannot say. */
function freshFrame(video: HTMLVideoElement): Promise<void> {
  if (typeof video.requestVideoFrameCallback !== "function") return Promise.resolve();
  return new Promise((res) => {
    const t = setTimeout(res, FRESH_MS);
    video.requestVideoFrameCallback(() => {
      clearTimeout(t);
      res();
    });
  });
}

/**
 * After the next frame is painted: a task queued from an animation frame runs after that frame's paint. The read loop
 * waits for it before each read, which is one long run of the models, so what the last read set (an answer, the
 * card's outline) is on screen first rather than a whole read later.
 */
export async function afterPaint(): Promise<void> {
  await nextFrame();
  await new Promise<void>((r) => setTimeout(r, 0));
}

/** The next animation frame, or a short timeout where there is none (a test DOM, a hidden tab's throttle aside). */
export function nextFrame(): Promise<void> {
  return new Promise((r) => (typeof requestAnimationFrame === "function" ? requestAnimationFrame(() => r()) : setTimeout(r, 16)));
}

function safeLocalStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    // silent-catch: expected: refusal, the browser blocked storage
    return null;
  }
}

function preloadImage(src: string): void {
  if (typeof Image === "undefined") return;
  const img = new Image();
  img.decoding = "async";
  img.src = src;
}
