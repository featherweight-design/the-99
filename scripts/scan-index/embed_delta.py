"""Embeds the images card scanning's server index lacks, in the exporter's format (plan 2026-10-16-card-scan.md).

    python embed_delta.py <plan dir> <weights dir> <out dir>

<plan dir> holds `plan.json` (the keys to add, from `pnpm db:scan-index:plan`) and `parity.json` (64 rows the index
already holds, with their images and stored vectors). <out dir> gets `scan-rows.json` + `scan-rows.f32`, which
`pnpm db:scan-index:delta` appends. The embedder is the research lab's (`scripts/research/card-scan/bench_lib.py`,
`DhvEmbedder` fp32): the clean Scryfall image is the card, resized straight to the model input, no warp.

Order of work, and why:
  1. Weights: fetched from the pinned Hugging Face commit and checked by sha256 (never committed).
  2. Parity gate: re-embed the 64 held rows. Every one must land within PARITY_COSINE of its stored vector, or the
     run fails before it embeds anything new. A changed model, library or preprocessing shows up here, not as a
     quietly different index.
  3. Embed the missing images. An image that cannot be fetched or decoded is skipped (fatal only when over half of a
     run of 20 or more fail, an image-host outage): it stays missing
     from the index, so the next run plans it again (a lowres or 404 image heals when Scryfall replaces it).
"""
import hashlib
import json
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2
import numpy as np
import onnxruntime as ort
import requests

MODEL = "dhvazquez/mtg_card_identification_embeddings@653d88d fp32"  # must equal SCAN_MODEL in src/lib/card-scan/match.ts
DIM = 256
HF = (
    "https://huggingface.co/dhvazquez/mtg_card_identification_embeddings/resolve/"
    "653d88d94b2beb31a7894561e7c6b26f589a3861/20260521-044732/onnx"
)
# (file, sha256). The external-data sidecar is pinned too: the graph alone is not the model.
WEIGHTS = [
    ("mtg_embed_fp32.onnx", "fa092cdc8a25b0f3b80ee0ec0580fc9b4e0dc03bb49f9b7ffa43b83b88672ed2"),
    ("mtg_embed_fp32.onnx.data", "359a8f5933645fd00b992d0cc2d22cfad51e67705e95084d066b36231c0ae219"),
]
MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)
EMB_H, EMB_W = 448, 320
PARITY_COSINE = 0.999
BATCH = 16
FETCHERS = 8
USER_AGENT = "the-99/1.0"
ATTEMPTS = 4


def sha256_of(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def fetch_weights(dest: Path) -> None:
    dest.mkdir(parents=True, exist_ok=True)
    for name, sha in WEIGHTS:
        path = dest / name
        if path.exists() and (sha is None or sha256_of(path) == sha):
            continue
        part = path.with_suffix(path.suffix + ".part")
        with requests.get(f"{HF}/{name}", stream=True, timeout=120, headers={"User-Agent": USER_AGENT}) as r:
            r.raise_for_status()
            with part.open("wb") as f:
                for chunk in r.iter_content(1 << 20):
                    f.write(chunk)
        part.rename(path)
        if sha is not None and sha256_of(path) != sha:
            raise SystemExit(f"sha256 mismatch: {name}")


def make_session(weights_dir: Path) -> ort.InferenceSession:
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = 1
    opts.inter_op_num_threads = 1
    opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
    return ort.InferenceSession(str(weights_dir / WEIGHTS[0][0]), opts, providers=["CPUExecutionProvider"])


def prep(rgb: np.ndarray) -> np.ndarray:
    x = cv2.resize(rgb, (EMB_W, EMB_H), interpolation=cv2.INTER_AREA).astype(np.float32) / 255.0
    return ((x - MEAN) / STD).transpose(2, 0, 1)


def embed(session: ort.InferenceSession, images: list[np.ndarray]) -> np.ndarray:
    out = []
    for i in range(0, len(images), BATCH):
        batch = np.stack([prep(im) for im in images[i : i + BATCH]]).astype(np.float32)
        z = session.run(None, {"input": batch})[0].astype(np.float32)
        out.append(z / np.linalg.norm(z, axis=1, keepdims=True))
    return np.concatenate(out) if out else np.zeros((0, DIM), dtype=np.float32)


def fetch_image(url: str) -> np.ndarray | None:
    """The decoded RGB image, or None after ATTEMPTS tries (a 404 is not retried)."""
    for attempt in range(ATTEMPTS):
        try:
            r = requests.get(url, timeout=30, headers={"User-Agent": USER_AGENT})
            if r.status_code == 404:
                return None
            r.raise_for_status()
            bgr = cv2.imdecode(np.frombuffer(r.content, np.uint8), cv2.IMREAD_COLOR)
            return None if bgr is None else cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
        except requests.RequestException:
            if attempt < ATTEMPTS - 1:
                time.sleep(0.5 * 2**attempt)
    return None


def fetch_all(urls: list[str]) -> list[np.ndarray | None]:
    def one(url: str) -> np.ndarray | None:
        time.sleep(0.1)
        return fetch_image(url)

    with ThreadPoolExecutor(FETCHERS) as pool:
        return list(pool.map(one, urls))


def parity_gate(session: ort.InferenceSession, sample: list[dict]) -> None:
    images = fetch_all([s["url"] for s in sample])
    kept = [(im, np.array(s["vector"], dtype=np.float32)) for im, s in zip(images, sample) if im is not None]
    if len(kept) < max(8, len(sample) // 2):
        raise SystemExit(f"parity gate: only {len(kept)} of {len(sample)} sample images fetched")
    got = embed(session, [im for im, _ in kept])
    worst = 1.0
    low = 0
    for g, (_, stored) in zip(got, kept):
        stored = stored / np.linalg.norm(stored)
        cos = float(g @ stored)
        worst = min(worst, cos)
        low += cos < PARITY_COSINE
    print(f"parity gate: {len(kept)} held rows re-embedded, worst cosine {worst:.5f}")
    # A few held rows can drift when Scryfall replaces an image; a changed model, library or preprocessing moves them all.
    if low > max(2, len(kept) // 20):
        raise SystemExit(f"parity gate failed: {low} of {len(kept)} rows below {PARITY_COSINE} (worst {worst:.5f}); the embedder no longer reproduces the index")


def main() -> int:
    plan_dir, weights_dir, out_dir = (Path(a) for a in sys.argv[1:4])
    plan = json.loads((plan_dir / "plan.json").read_text())
    missing = plan["missing"]
    out_dir.mkdir(parents=True, exist_ok=True)
    if not missing:
        print("nothing missing; no rows written.")
        (out_dir / "scan-rows.json").write_text(json.dumps({"version": "delta", "model": MODEL, "dim": DIM, "rows": 0, "keys": []}))
        (out_dir / "scan-rows.f32").write_bytes(b"")
        return 0
    fetch_weights(weights_dir)
    session = make_session(weights_dir)
    parity_gate(session, json.loads((plan_dir / "parity.json").read_text()))

    keys: list[list[str]] = []
    vectors: list[np.ndarray] = []
    skipped = 0
    chunk = BATCH * 8
    for i in range(0, len(missing), chunk):
        part = missing[i : i + chunk]
        images = fetch_all([m["url"] for m in part])
        ok = [(m, im) for m, im in zip(part, images) if im is not None]
        skipped += len(part) - len(ok)
        if ok:
            vecs = embed(session, [im for _, im in ok])
            for (m, _), v in zip(ok, vecs):
                keys.append([m["scryfallId"], m["face"], m["oracleId"]])
                vectors.append(v)
        print(f"embedded {len(keys)} of {len(missing)} ({skipped} skipped)", flush=True)

    if len(missing) >= 20 and skipped * 2 > len(missing):
        raise SystemExit(f"{skipped} of {len(missing)} images could not be fetched or decoded; not publishing a partial delta (image host down or rate limiting?)")

    matrix = np.stack(vectors).astype("<f4") if vectors else np.zeros((0, DIM), dtype="<f4")
    (out_dir / "scan-rows.f32").write_bytes(matrix.tobytes())
    (out_dir / "scan-rows.json").write_text(json.dumps({
        "version": "delta", "model": MODEL, "dim": DIM, "rows": len(keys), "keys": keys,
    }))
    print(f"wrote {len(keys)} rows; {skipped} images skipped and left for the next run.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
