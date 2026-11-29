"""HOG + linear SVM vehicle classifier trained on the real GTI / KITTI patches from
the course exercise (上机6 练习1 vehicle-detection), exported for the in-browser
sliding-window lab.

The HOG here is a small, explicit implementation that src/lib/cv/hog.ts mirrors
line by line (so browser scores == Python scores):
  * colour: Y = .299R+.587G+.114B, U = .492(B-Y)+.5, V = .877(R-Y)+.5   (R,G,B in [0,1])
  * gradient: centred difference [-1,0,1], zero on the 1-px border
  * unsigned orientation in [0,180), 9 bins centred at 0,20,…,160, linear vote split
  * 8x8-pixel cells, 2x2-cell blocks with 1-cell stride, L2-Hys (clip .2)
  * 64x64 window -> 7x7 blocks x 36 = 1764 dims per channel, 3 channels = 5292
"""
from __future__ import annotations

import glob
import random

import numpy as np
from PIL import Image
from sklearn.svm import LinearSVC

from common import COURSE, out_dir, rel_public, save_jpg, save_png, write_json

VD = COURSE / "1126" / "work" / "ex1" / "练习1" / "vehicle-detection"
OUT = out_dir("ch5")
CELL, BINS, EPS = 8, 9, 1e-6


def yuv(rgb: np.ndarray) -> np.ndarray:
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    y = 0.299 * r + 0.587 * g + 0.114 * b
    return np.stack([y, 0.492 * (b - y) + 0.5, 0.877 * (r - y) + 0.5], -1).astype(np.float32)


def cell_hist(ch: np.ndarray) -> np.ndarray:
    """ch: HxW float32 -> (H/8, W/8, 9) cell histograms."""
    h, w = ch.shape
    gx = np.zeros_like(ch)
    gy = np.zeros_like(ch)
    gx[:, 1:-1] = ch[:, 2:] - ch[:, :-2]
    gy[1:-1, :] = ch[2:, :] - ch[:-2, :]
    mag = np.sqrt(gx * gx + gy * gy)
    ang = np.degrees(np.arctan2(gy, gx)) % 180.0
    pos = ang / 20.0
    b0 = np.floor(pos).astype(int) % BINS
    frac = pos - np.floor(pos)
    b1 = (b0 + 1) % BINS
    ch_, cw = h // CELL, w // CELL
    hist = np.zeros((ch_, cw, BINS), np.float64)
    cy = (np.arange(h) // CELL)[:, None].repeat(w, 1)
    cx = (np.arange(w) // CELL)[None, :].repeat(h, 0)
    valid = (cy < ch_) & (cx < cw)
    np.add.at(hist, (cy[valid], cx[valid], b0[valid]), (mag * (1 - frac))[valid])
    np.add.at(hist, (cy[valid], cx[valid], b1[valid]), (mag * frac)[valid])
    return hist


def blocks(hist: np.ndarray) -> np.ndarray:
    """cell hist (cy,cx,9) -> L2-Hys normalised blocks (cy-1, cx-1, 36)."""
    v = np.concatenate([hist[:-1, :-1], hist[:-1, 1:], hist[1:, :-1], hist[1:, 1:]], axis=-1)
    v = v / np.sqrt((v * v).sum(-1, keepdims=True) + EPS * EPS)
    v = np.minimum(v, 0.2)
    v = v / np.sqrt((v * v).sum(-1, keepdims=True) + EPS * EPS)
    return v


def window_feature(rgb64: np.ndarray) -> np.ndarray:
    c = yuv(rgb64)
    return np.concatenate([blocks(cell_hist(c[..., k])).ravel() for k in range(3)])


def load(paths):
    return np.stack([window_feature(np.asarray(Image.open(p).convert("RGB"), np.float32) / 255.0) for p in paths])


def main():
    cars = sorted(glob.glob(str(VD / "training-data" / "vehicles" / "*" / "*.png")))
    notcars = sorted(glob.glob(str(VD / "training-data" / "nonvehicles" / "*" / "*.png")))
    print("cars", len(cars), "notcars", len(notcars))
    random.seed(0)
    allp = [(p, 1) for p in cars] + [(p, 0) for p in notcars]
    random.shuffle(allp)
    X = load([p for p, _ in allp])
    y = np.array([l for _, l in allp])
    n = int(0.8 * len(y))
    clf = LinearSVC(C=0.005, max_iter=8000)
    clf.fit(X[:n], y[:n])
    acc_tr = clf.score(X[:n], y[:n])
    acc_te = clf.score(X[n:], y[n:])
    print(f"train {acc_tr:.4f} test {acc_te:.4f} dims {X.shape[1]}")

    w = clf.coef_.ravel().astype("<f4")
    b = float(clf.intercept_[0])
    (OUT / "vehicle-svm.bin").write_bytes(w.tobytes())

    # reference vector so the TS port can be unit-checked against Python
    ref_img = np.asarray(Image.open(cars[100]).convert("RGB"), np.float32) / 255.0
    ref = window_feature(ref_img)

    # real sample patches (8 + 8)
    random.seed(4)
    sc = random.sample(cars, 8)
    sn = random.sample(notcars, 8)
    grid = Image.new("RGB", (64 * 8, 128))
    for k, p in enumerate(sc + sn):
        grid.paste(Image.open(p).convert("RGB"), ((k % 8) * 64, (k // 8) * 64))
    save_png(grid, OUT / "vehicle-patches.png")
    save_png(Image.open(cars[100]).convert("RGB"), OUT / "vehicle-ref.png")

    tests = []
    for name in ["test1.jpg", "test4.jpg", "test6.jpg"]:
        im = Image.open(VD / "test_images" / name).convert("RGB")
        save_jpg(im, OUT / f"road-{name}", q=84)
        tests.append({"src": rel_public(OUT / f"road-{name}"), "file": name, "w": im.width, "h": im.height})

    write_json(
        {
            "weights": rel_public(OUT / "vehicle-svm.bin"),
            "bias": b,
            "dims": int(X.shape[1]),
            "trainAcc": acc_tr,
            "testAcc": acc_te,
            "trainCount": n,
            "testCount": int(len(y) - n),
            "cars": len(cars),
            "notcars": len(notcars),
            "patches": rel_public(OUT / "vehicle-patches.png"),
            "patchLabels": [1] * 8 + [0] * 8,
            "refImage": rel_public(OUT / "vehicle-ref.png"),
            "refFeatureHead": ref[:12].tolist(),
            "refScore": float(clf.decision_function(ref[None])[0]),
            "roads": tests,
            "search": {"ystart": 400, "ystop": 656},
        },
        OUT / "vehicle-svm.json",
        digits=6,
    )


if __name__ == "__main__":
    main()
