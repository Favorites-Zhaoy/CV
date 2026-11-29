"""Real FaceNet embeddings for LFW faces, using the course's own model and aligner
(上机6 练习3: davidsandberg/facenet, model 20180402-114759, Inception-ResNet-v1 trained
on VGGFace2, 512-D L2-normalised embeddings) and its MTCNN alignment code, run
through TF2's compat.v1 API.

Validation: the lab report recorded d(Anthony_Hopkins_0001, Anthony_Hopkins_0002)=0.7742.
"""
from __future__ import annotations

import itertools
import json
import sys
import types

import numpy as np
from PIL import Image

from common import CACHE, COURSE, out_dir, rel_public, save_jpg, write_json

import tensorflow as tf2  # noqa: E402

tf = tf2.compat.v1
tf.disable_v2_behavior()
# the upstream aligner does `import tensorflow as tf` and uses the TF1 API
sys.modules["tensorflow"] = tf
UP = COURSE / "1126" / "work" / "ex3" / "facenet" / "upstream"
sys.path.insert(0, str(UP / "src"))
import align.detect_face as detect_face  # noqa: E402

OUT = out_dir("ch6", "facenet")
MODEL = UP / "models" / "20180402-114759" / "20180402-114759.pb"


def prewhiten(x):
    mean, std = np.mean(x), np.std(x)
    std_adj = np.maximum(std, 1.0 / np.sqrt(x.size))
    return (x - mean) / std_adj


def build_aligner():
    g = tf.Graph()
    with g.as_default():
        sess = tf.Session()
        with sess.as_default():
            pnet, rnet, onet = detect_face.create_mtcnn(sess, None)
    return pnet, rnet, onet


def align(img, nets, margin=44, size=160, pick="largest"):
    pnet, rnet, onet = nets
    bbs, _ = detect_face.detect_face(img, 20, pnet, rnet, onet, [0.6, 0.7, 0.7], 0.709)
    if len(bbs) == 0:
        return None, None
    h, w = img.shape[:2]
    if pick == "largest":
        areas = (bbs[:, 2] - bbs[:, 0]) * (bbs[:, 3] - bbs[:, 1])
        order = [int(np.argmax(areas))]
    else:
        order = list(range(len(bbs)))
    out = []
    for i in order:
        d = np.squeeze(bbs[i, 0:4])
        bb = [int(max(d[0] - margin / 2, 0)), int(max(d[1] - margin / 2, 0)), int(min(d[2] + margin / 2, w)), int(min(d[3] + margin / 2, h))]
        crop = Image.fromarray(img[bb[1] : bb[3], bb[0] : bb[2]]).resize((size, size), Image.BILINEAR)
        out.append((crop, bb, float(bbs[i, 4])))
    return out if pick != "largest" else out[0], None


def main():
    nets = build_aligner()
    lfw = json.loads((CACHE / "lfw" / "index.json").read_text(encoding="utf-8"))
    items = []  # (person, file, PIL crop)
    hop = UP / "data" / "images"
    for f in ["Anthony_Hopkins_0001.jpg", "Anthony_Hopkins_0002.jpg"]:
        img = np.asarray(Image.open(hop / f).convert("RGB"))
        (crop, bb, score), _ = align(img, nets)
        items.append(("Anthony_Hopkins", f, crop))
    for person, files in lfw.items():
        for f in files:
            img = np.asarray(Image.open(CACHE / "lfw" / person / f).convert("RGB"))
            res, _ = align(img, nets)
            if res is None:
                print("   no face", f)
                continue
            items.append((person, f, res[0]))
    print("aligned", len(items))

    g = tf.Graph()
    with g.as_default():
        gd = tf.GraphDef()
        gd.ParseFromString(MODEL.read_bytes())
        tf.import_graph_def(gd, name="")
        with tf.Session(graph=g) as sess:
            x = g.get_tensor_by_name("input:0")
            emb_t = g.get_tensor_by_name("embeddings:0")
            ph = g.get_tensor_by_name("phase_train:0")
            batch = np.stack([prewhiten(np.asarray(c, np.float32)) for _, _, c in items])
            embs = []
            for i in range(0, len(batch), 32):
                embs.append(sess.run(emb_t, {x: batch[i : i + 32], ph: False}))
            emb = np.concatenate(embs)
    d01 = float(np.linalg.norm(emb[0] - emb[1]))
    print(f"Anthony_Hopkins 0001 vs 0002 distance = {d01:.4f} (lab report: 0.7742)")

    # ---- export: aligned crops (sprite), embeddings (float16 is plenty for display)
    n = len(items)
    cols = 16
    sprite = Image.new("RGB", (80 * cols, 80 * ((n + cols - 1) // cols)))
    for k, (_, _, c) in enumerate(items):
        sprite.paste(c.resize((80, 80), Image.LANCZOS), ((k % cols) * 80, (k // cols) * 80))
    save_jpg(sprite, OUT / "lfw-aligned-sprite.jpg", q=86)

    # pair scores for ROC: all genuine pairs, all impostor pairs
    labels = [p for p, _, _ in items]
    gen, imp = [], []
    for a, b in itertools.combinations(range(n), 2):
        d = float(np.linalg.norm(emb[a] - emb[b]))
        (gen if labels[a] == labels[b] else imp).append(round(d, 4))

    # 2-D PCA of the embeddings for the "embedding space" view
    c = emb - emb.mean(0)
    u, s, vt = np.linalg.svd(c, full_matrices=False)
    pca = (c @ vt[:2].T).tolist()
    write_json(
        {
            "model": "FaceNet 20180402-114759 (Inception-ResNet-v1, VGGFace2), course lab copy",
            "dim": int(emb.shape[1]),
            "sprite": rel_public(OUT / "lfw-aligned-sprite.jpg"),
            "tile": 80,
            "cols": cols,
            "faces": [{"person": p, "file": f} for p, f, _ in items],
            "embeddings": np.round(emb, 4).tolist(),
            "pca": pca,
            "pcaVar": (s[:2] ** 2 / (s**2).sum()).tolist(),
            "hopkins": d01,
            "genuine": gen,
            "impostor": imp,
        },
        OUT / "facenet-lfw.json",
        digits=4,
    )
    print("genuine", len(gen), "impostor", len(imp), "mean", np.mean(gen), np.mean(imp))


if __name__ == "__main__":
    main()
