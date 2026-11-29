"""Ch.6 assets: FVC fingerprints, OpenCV Viola-Jones cascade (as JSON for the in-browser
evaluator), RetinaFace candidates on WIDER FACE val images (with official GT)."""
from __future__ import annotations

import json
import os
import xml.etree.ElementTree as ET

import cv2
import numpy as np
from PIL import Image

from common import CACHE, COURSE, fit, out_dir, rel_public, save_jpg, save_png, write_json

OUT = out_dir("ch6")

FVC = [
    ("FVC2000", "Db1_b", "optical", "低成本光学传感器", "Secure Desktop Scanner (KeyTronic)", "300×300 · 500 dpi"),
    ("FVC2000", "Db2_b", "capacitive", "低成本电容传感器", "TouchChip (ST Microelectronics)", "256×364 · 500 dpi"),
    ("FVC2004", "DB1_B", "optical", "光学传感器", "CrossMatch V300", "640×480 · 500 dpi"),
    ("FVC2004", "DB3_B", "thermal", "热敏滑擦式传感器", "FingerChip FCD4B14CB (Atmel)", "300×480 · 512 dpi"),
]


def fingerprints():
    d = out_dir("ch6", "fvc")
    meta = []
    for comp, db, kind, zh, device, spec in FVC:
        files = []
        for f in ["101_1", "101_2", "102_1"]:
            im = Image.open(CACHE / "fvc" / comp / db / f"{f}.tif").convert("L")
            p = save_png(im, d / f"{comp}-{db}-{f}.png")
            files.append({"src": rel_public(p), "file": f"{comp}/{db}/{f}.tif", "w": im.width, "h": im.height})
        meta.append({"competition": comp, "db": db, "kind": kind, "zh": zh, "device": device, "spec": spec, "images": files})
        print("   fvc", comp, db)
    write_json(meta, d / "fvc.json")


def cascade():
    p = os.path.join(cv2.data.haarcascades, "haarcascade_frontalface_default.xml")
    root = ET.parse(p).getroot()[0]
    feats = []
    for f in root.find("features"):
        rects = []
        for r in f.find("rects"):
            v = r.text.split()
            rects.append([int(v[0]), int(v[1]), int(v[2]), int(v[3]), float(v[4])])
        feats.append(rects)
    stages = []
    for st in root.find("stages"):
        weak = []
        for wc in st.find("weakClassifiers"):
            n = wc.find("internalNodes").text.split()
            lv = wc.find("leafValues").text.split()
            weak.append([int(n[2]), float(n[3]), float(lv[0]), float(lv[1])])
        stages.append({"t": float(st.find("stageThreshold").text), "w": weak})
    d = out_dir("ch6", "vj")
    write_json({"size": [24, 24], "features": feats, "stages": stages, "source": "OpenCV haarcascade_frontalface_default.xml"}, d / "cascade.json", digits=7)

    # OpenCV reference detections (so the browser port can be checked) on two real images
    clf = cv2.CascadeClassifier(p)
    refs = {}
    solvay = COURSE / "1126" / "work" / "ex2" / "images" / "solvay-conference.jpg"
    im = fit(Image.open(solvay).convert("RGB"), 1024)
    save_jpg(im, d / "solvay.jpg", q=86)
    g = cv2.cvtColor(np.asarray(im), cv2.COLOR_RGB2GRAY)
    det = clf.detectMultiScale(g, scaleFactor=1.1, minNeighbors=3, minSize=(24, 24))
    refs["solvay"] = {"src": rel_public(d / "solvay.jpg"), "w": im.width, "h": im.height, "opencv": [list(map(int, r)) for r in det]}
    face = CACHE / "lfw" / "Colin_Powell" / json.loads((CACHE / "lfw" / "index.json").read_text())["Colin_Powell"][0]
    im2 = Image.open(face).convert("RGB")
    save_jpg(im2, d / "lfw-face.jpg", q=92)
    g2 = cv2.cvtColor(np.asarray(im2), cv2.COLOR_RGB2GRAY)
    det2 = clf.detectMultiScale(g2, scaleFactor=1.1, minNeighbors=3, minSize=(24, 24))
    refs["lfw"] = {"src": rel_public(d / "lfw-face.jpg"), "file": face.name, "w": im2.width, "h": im2.height, "opencv": [list(map(int, r)) for r in det2]}
    write_json(refs, d / "images.json")
    print("   cascade stages", len(stages), "features", len(feats), "opencv solvay", len(det), "lfw", len(det2))


def wider_retinaface():
    import build_ch6_retinaface as rf

    chosen = json.loads((CACHE / "wider" / "chosen.json").read_text())
    net, cfg = rf.load_net()
    picks = ["0--Parade", "12--Group", "28--Sports_Fan", "9--Press_Conference"]
    for name, rec in chosen.items():
        ev = name.split("/")[0]
        if ev not in picks:
            continue
        path = CACHE / "wider" / "val" / rec["file"]
        pil, cands, levels, total = rf.run(net, cfg, path)
        s = pil.width / Image.open(path).width
        key = "wider-" + ev.split("--")[1].lower().replace("_", "-")
        save_jpg(pil, rf.OUT / f"{key}.jpg", q=86)
        gt = [{**f, "box": [round(v * s, 1) for v in f["box"]]} for f in rec["faces"]]
        write_json(
            {
                "image": rel_public(rf.OUT / f"{key}.jpg"),
                "width": pil.width,
                "height": pil.height,
                "totalAnchors": total,
                "levels": levels,
                "candidates": [[round(float(v), 1) if k != 4 else round(float(v), 4) for k, v in enumerate(c)] for c in cands],
                "model": "RetinaFace mobilenet0.25 (Pytorch_Retinaface, mobilenet0.25_Final.pth)",
                "wider": {"name": name, "gt": gt},
            },
            rf.OUT / f"{key}.json",
        )
        print("   retinaface", key, len(cands), "gt", len(gt))


if __name__ == "__main__":
    fingerprints()
    cascade()
    wider_retinaface()
