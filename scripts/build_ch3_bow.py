"""Bag-of-Visual-Words on the course's 7-class scene dataset (上机3, Bag-of-Visual-Words-master).

Follows the five steps on chp3 p12-p19:
  1 dense SIFT (step 8 px, patch 16 px; OpenCV SIFT descriptors on a fixed grid, like VLFeat dsift)
  2 (fusion is discussed in text; we keep a single feature here)
  3 K-Means vocabulary (K=200) on descriptors sampled from the training images
  4 every image -> L1-normalised word histogram
  5 linear SVM (one-vs-rest)  -> real test accuracy / confusion
Exports what the white-box lab needs: word maps of 3 example images, patch examples for the
most frequent words, 2-D PCA of sampled descriptors + their K-Means labels, histograms, metrics.
"""
from __future__ import annotations

import glob
import os

import cv2
import numpy as np
from PIL import Image
from sklearn.cluster import KMeans
from sklearn.metrics import confusion_matrix
from sklearn.svm import LinearSVC

from common import COURSE, out_dir, rel_public, save_jpg, write_json

DS = COURSE / "10.29" / "bovw" / "dataset"
OUT = out_dir("ch3", "bow")
CLASSES = ["city", "face", "green", "house_building", "house_indoor", "office", "sea"]
ZH = ["城市", "人脸", "绿植", "建筑外观", "室内住宅", "办公室", "海景"]
STEP, PATCH, SIDE, K = 8, 16, 256, 200  # chosen by 5-fold CV on the training split
sift = cv2.SIFT_create()


def load(p):
    im = Image.open(p).convert("RGB")
    s = SIDE / max(im.size)
    im = im.resize((max(PATCH, round(im.width * s)), max(PATCH, round(im.height * s))), Image.LANCZOS)
    return im


def dense(im):
    g = cv2.cvtColor(np.asarray(im), cv2.COLOR_RGB2GRAY)
    h, w = g.shape
    kps = [cv2.KeyPoint(float(x), float(y), PATCH) for y in range(PATCH // 2, h - PATCH // 2 + 1, STEP) for x in range(PATCH // 2, w - PATCH // 2 + 1, STEP)]
    kps, des = sift.compute(g, kps)
    return np.array([k.pt for k in kps]), des.astype(np.float32)


def main():
    rng = np.random.default_rng(7)
    data = {}
    for split in ["train", "test"]:
        items = []
        for ci, c in enumerate(CLASSES):
            for p in sorted(glob.glob(str(DS / split / c / "*"))):
                if p.lower().endswith((".jpg", ".jpeg", ".png")):
                    items.append((p, ci))
        data[split] = items
    print("train", len(data["train"]), "test", len(data["test"]))

    feats = {}
    for split, items in data.items():
        feats[split] = []
        for p, ci in items:
            im = load(p)
            pts, des = dense(im)
            feats[split].append((p, ci, im.size, pts, des))

    sample = np.concatenate([f[4][rng.choice(len(f[4]), min(60, len(f[4])), replace=False)] for f in feats["train"]])
    km = KMeans(K, n_init=4, random_state=0).fit(sample)
    print("vocab from", len(sample), "descriptors")

    def hist(des):
        w = km.predict(des)
        h = np.bincount(w, minlength=K).astype(np.float64)
        return w, h / max(1, h.sum())

    Xtr, ytr, Xte, yte = [], [], [], []
    for f in feats["train"]:
        Xtr.append(np.sqrt(hist(f[4])[1]))  # Hellinger map before the linear SVM
        ytr.append(f[1])
    for f in feats["test"]:
        Xte.append(np.sqrt(hist(f[4])[1]))
        yte.append(f[1])
    svm = LinearSVC(C=0.3, max_iter=20000).fit(Xtr, ytr)
    pred = svm.predict(Xte)
    acc = float((pred == np.array(yte)).mean())
    conf = confusion_matrix(yte, pred, labels=range(len(CLASSES)))
    print(f"test accuracy {acc:.4f}")

    # ---- exports for the lab
    ex = []
    for cname in ["sea", "city", "face"]:
        ci = CLASSES.index(cname)
        f = next(f for f in feats["test"] if f[1] == ci)
        p, _, size, pts, des = f
        words, h = hist(des)
        im = load(p)
        dst = save_jpg(im, OUT / f"example-{cname}.jpg", q=90)
        ex.append({"cls": cname, "zh": ZH[ci], "src": rel_public(dst), "file": os.path.relpath(p, DS).replace("\\", "/"), "w": size[0], "h": size[1], "points": pts.round(1).tolist(), "words": words.tolist(), "hist": h.tolist(), "pred": CLASSES[int(svm.predict([np.sqrt(h)])[0])]})

    # patch atlas: 10 most used words, 8 real patches each (from training images)
    allw = np.concatenate([km.predict(f[4]) for f in feats["train"][::3]])
    top = np.argsort(-np.bincount(allw, minlength=K))[:10]
    atlas = Image.new("RGB", (PATCH * 2 * 8, PATCH * 2 * len(top)), "white")
    for r, wid in enumerate(top):
        got = 0
        for f in feats["train"][::5]:
            words = km.predict(f[4])
            for j in np.where(words == wid)[0][:1]:
                x, y = f[3][j]
                im = load(f[0]).crop((int(x - PATCH / 2), int(y - PATCH / 2), int(x + PATCH / 2), int(y + PATCH / 2))).resize((PATCH * 2, PATCH * 2), Image.NEAREST)
                atlas.paste(im, (got * PATCH * 2, r * PATCH * 2))
                got += 1
            if got == 8:
                break
    atlas_p = save_jpg(atlas, OUT / "word-patches.jpg", q=90)

    # 2-D PCA view of 900 sampled descriptors with their K-Means word labels
    sub = sample[rng.choice(len(sample), 900, replace=False)]
    mu = sample.mean(0)
    _, _, vt = np.linalg.svd(sample - mu, full_matrices=False)
    proj = (sub - mu) @ vt[:2].T
    cproj = (km.cluster_centers_ - mu) @ vt[:2].T

    write_json(
        {
            "classes": CLASSES,
            "zh": ZH,
            "K": K,
            "step": STEP,
            "patch": PATCH,
            "side": SIDE,
            "trainCount": len(data["train"]),
            "testCount": len(data["test"]),
            "accuracy": acc,
            "confusion": conf.tolist(),
            "labAccuracySIFT": 0.6190476190476191,
            "examples": ex,
            "atlas": {"src": rel_public(atlas_p), "words": top.tolist(), "tile": PATCH * 2},
            "pca": {"points": proj.round(3).tolist(), "labels": km.predict(sub).tolist(), "centers": cproj.round(3).tolist()},
        },
        OUT / "bow.json",
    )


if __name__ == "__main__":
    main()
