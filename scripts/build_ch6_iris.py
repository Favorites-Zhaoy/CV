"""Real iris-recognition statistics on CASIA-Iris-Interval (CASIA, 249 subjects).

* 70 eyes (sorted folder order) with >= 6 images, first 6 images each = 420 images
* eyes 0-34  -> "design" half: estimate region weights β_i (course p38) from per-region d'
* eyes 35-69 -> "test" half: every genuine pair + every impostor pair, scored with the
  uniform-β and the learned-β weighted Hamming distance
Exports public/assets/ch6/iris/{iris.json, sample-*.png}.
"""
from __future__ import annotations

import base64
import glob
import itertools
import os

import numpy as np
from PIL import Image

from common import out_dir, rel_public, save_png, write_json
from iris_lib import NR, NT, REGIONS, SHIFTS, encode, equalise, localise, noise_mask, region_index, rubber_sheet, weighted_hd

OUT = out_dir("ch6", "iris")
ROOT = "_cache/casia/interval"


def eyes_with(n=6, k=70):
    eyes = sorted({os.path.dirname(p) for p in glob.glob(f"{ROOT}/*/*/*.jpg")})
    good = [e for e in eyes if len(glob.glob(f"{e}/*.jpg")) >= n]
    return good[:k]


def process(path):
    g = np.asarray(Image.open(path).convert("L"))
    loc = localise(g)
    if loc is None:
        return None
    pr, ir = loc["pupil"][2], loc["iris"][2]
    d = np.hypot(loc["pupil"][0] - loc["iris"][0], loc["pupil"][1] - loc["iris"][1])
    if not (1.4 < ir / pr < 5.5) or d > 0.3 * ir:
        return None
    strip = rubber_sheet(g, loc["pupil"], loc["iris"])
    mask = noise_mask(strip)
    eq = equalise(strip, mask)
    code, cmask, grid = encode(eq, mask)
    return {"path": path, "loc": loc, "code": code, "mask": cmask, "grid": grid, "valid": float(cmask.mean())}


def region_hd(A, Am, B, Bm, grid):
    """per-region fractional HD at the best global shift (for d' estimation)."""
    reg = region_index(grid)
    _, s = weighted_hd(A, Am, B, Bm, grid, np.ones(REGIONS))
    from iris_lib import shift_cols

    Bs, Bms = shift_cols(B, grid, s), shift_cols(Bm, grid, s)
    valid = (Am & Bms).astype(np.float64)
    diff = (A ^ Bs).sum(1) / 8.0
    return np.array([(valid * diff)[reg == i].sum() / max(valid[reg == i].sum(), 1) for i in range(REGIONS)])


def eer(gen, imp):
    ts = np.linspace(0, 0.6, 601)
    far = np.array([(imp <= t).mean() for t in ts])
    frr = np.array([(gen > t).mean() for t in ts])
    k = int(np.argmin(np.abs(far - frr)))
    return float((far[k] + frr[k]) / 2), float(ts[k])


def main():
    eyes = eyes_with()
    recs = []
    for ei, e in enumerate(eyes):
        for p in sorted(glob.glob(f"{e}/*.jpg"))[:6]:
            r = process(p)
            if r:
                r["eye"] = ei
                recs.append(r)
    print("encoded", len(recs), "of", len(eyes) * 6)
    design = [r for r in recs if r["eye"] < 35]
    test = [r for r in recs if r["eye"] >= 35]

    # ---- β from design half: per-region d' = |μi-μg| / sqrt((σi²+σg²)/2)
    rng = np.random.default_rng(0)
    G, I = [], []
    for a, b in itertools.combinations(range(len(design)), 2):
        A, B = design[a], design[b]
        same = A["eye"] == B["eye"]
        if not same and rng.random() > 0.08:
            continue
        v = region_hd(A["code"], A["mask"], B["code"], B["mask"], A["grid"])
        (G if same else I).append(v)
    G, I = np.array(G), np.array(I)
    dprime = np.abs(I.mean(0) - G.mean(0)) / np.sqrt((I.var(0) + G.var(0)) / 2 + 1e-9)
    beta = dprime / dprime.mean()
    print("region d'", np.round(dprime, 2), "beta", np.round(beta, 2))

    # ---- test half: all pairs, uniform vs learned β
    gen_u, imp_u, gen_w, imp_w = [], [], [], []
    for a, b in itertools.combinations(range(len(test)), 2):
        A, B = test[a], test[b]
        hu, _ = weighted_hd(A["code"], A["mask"], B["code"], B["mask"], A["grid"], np.ones(REGIONS))
        hw, _ = weighted_hd(A["code"], A["mask"], B["code"], B["mask"], A["grid"], beta)
        if A["eye"] == B["eye"]:
            gen_u.append(hu)
            gen_w.append(hw)
        else:
            imp_u.append(hu)
            imp_w.append(hw)
    gen_u, imp_u, gen_w, imp_w = map(np.array, (gen_u, imp_u, gen_w, imp_w))
    eu, tu = eer(gen_u, imp_u)
    ew, tw = eer(gen_w, imp_w)
    print(f"test genuine {len(gen_u)} impostor {len(imp_u)}  EER uniform {eu:.4f}@{tu:.3f}  weighted {ew:.4f}@{tw:.3f}")

    # ---- samples for the live lab: two images of one eye + one of another eye
    samples = []
    pick = [test[0], test[1], next(r for r in test if r["eye"] != test[0]["eye"])]
    for k, r in enumerate(pick):
        im = Image.open(r["path"]).convert("L")
        save_png(im, OUT / f"sample-{k}.png")
        rel = os.path.relpath(r["path"], ROOT).replace("\\", "/")
        samples.append(
            {
                "src": rel_public(OUT / f"sample-{k}.png"),
                "file": rel,
                "eye": r["eye"],
                "pupil": r["loc"]["pupil"],
                "iris": r["loc"]["iris"],
                "code": base64.b64encode(np.packbits(r["code"].ravel())).decode(),
                "mask": base64.b64encode(np.packbits(r["mask"])).decode(),
                "valid": r["valid"],
            }
        )

    write_json(
        {
            "dataset": "CASIA-Iris-Interval (CASIA-IrisV4)",
            "strip": [NR, NT],
            "grid": list(test[0]["grid"]),
            "regions": REGIONS,
            "shifts": SHIFTS,
            "beta": beta.tolist(),
            "dprime": dprime.tolist(),
            "designEyes": 35,
            "testEyes": 35,
            "images": len(recs),
            "samples": samples,
            "scores": {
                "uniform": {"genuine": np.round(gen_u, 4).tolist(), "impostor": np.round(imp_u, 4).tolist(), "eer": eu, "threshold": tu},
                "weighted": {"genuine": np.round(gen_w, 4).tolist(), "impostor": np.round(imp_w, 4).tolist(), "eer": ew, "threshold": tw},
            },
        },
        OUT / "iris.json",
        digits=5,
    )


if __name__ == "__main__":
    main()
