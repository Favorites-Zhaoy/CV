"""Assets for the 数据集显微镜 page (and the per-chapter dataset specimens).

Every sample is an original file from the named dataset; every annotation is the
official ground truth.  Statistics are computed from the official annotation files
where we have them (COCO val2017, WIDER FACE val, Stanford Background, MNIST test).
"""
from __future__ import annotations

import collections
import glob
import json
import shutil

import numpy as np
from PIL import Image

from common import CACHE, COURSE, fit, out_dir, rel_public, save_jpg, save_png, write_json

OUT = out_dir("datasets")


# ------------------------------------------------------------------ MNIST
def mnist():
    from torchvision import datasets

    test = datasets.MNIST(CACHE / "mnist", train=False, download=False)
    train = datasets.MNIST(CACHE / "mnist", train=True, download=False)
    counts_test = np.bincount(test.targets.numpy(), minlength=10).tolist()
    counts_train = np.bincount(train.targets.numpy(), minlength=10).tolist()
    # mean digit per class (real average of all test images of that class)
    imgs = test.data.numpy().astype(np.float32)
    labs = test.targets.numpy()
    sprite = Image.new("L", (28 * 10, 28))
    for d in range(10):
        m = imgs[labs == d].mean(0)
        sprite.paste(Image.fromarray(m.clip(0, 255).astype(np.uint8)), (28 * d, 0))
    save_png(sprite, OUT / "mnist-mean.png")
    return {"countsTest": counts_test, "countsTrain": counts_train, "mean": rel_public(OUT / "mnist-mean.png")}


# ------------------------------------------------------------------ CIFAR-10
def cifar10():
    idx = json.loads((CACHE / "cifar10" / "index.json").read_text())
    names = list(idx.keys())
    sprite = Image.new("RGB", (32 * 12, 32 * 10))
    rows = []
    for r, name in enumerate(names):
        for c, i in enumerate(idx[name][:12]):
            im = Image.open(CACHE / "cifar10" / name / f"{i}.jpg").convert("RGB")
            sprite.paste(im, (32 * c, 32 * r))
        rows.append({"label": name, "rows": idx[name][:12]})
    save_png(sprite, OUT / "cifar10-sprite.png")
    return {"sprite": rel_public(OUT / "cifar10-sprite.png"), "classes": rows, "tile": 32}


# ------------------------------------------------------------------ ImageNet (Imagenette)
WNID = {
    "n01440764": "tench 丁鲷",
    "n02102040": "English springer 英国史宾格犬",
    "n02979186": "cassette player 磁带播放机",
    "n03000684": "chain saw 链锯",
    "n03028079": "church 教堂",
    "n03394916": "French horn 圆号",
    "n03417042": "garbage truck 垃圾车",
    "n03425413": "gas pump 加油泵",
    "n03445777": "golf ball 高尔夫球",
    "n03888257": "parachute 降落伞",
}


def imagenet():
    meta = json.loads((CACHE / "imagenette" / "index.json").read_text())
    out = []
    for wnid, rows in meta["classes"].items():
        for k, i in enumerate(rows[:2]):
            im = fit(Image.open(CACHE / "imagenette" / wnid / f"{i}.jpg").convert("RGB"), 320)
            p = save_jpg(im, OUT / "imagenet" / f"{wnid}-{k}.jpg", q=84)
            out.append({"src": rel_public(p), "wnid": wnid, "label": WNID[wnid], "row": i, "w": im.width, "h": im.height})
    return {"split": meta["split"], "samples": out}


# ------------------------------------------------------------------ PASCAL VOC 2012
VOC_CLASSES = [
    "background", "aeroplane", "bicycle", "bird", "boat", "bottle", "bus", "car", "cat", "chair", "cow",
    "diningtable", "dog", "horse", "motorbike", "person", "pottedplant", "sheep", "sofa", "train", "tvmonitor",
]
VOC_PICK = ["2007_000129", "2007_000762", "2007_001430", "2007_000799", "2007_001311", "2007_000033"]


def voc_palette():
    pal = []
    for i in range(256):
        r = g = b = 0
        c = i
        for j in range(8):
            r |= ((c >> 0) & 1) << (7 - j)
            g |= ((c >> 1) & 1) << (7 - j)
            b |= ((c >> 2) & 1) << (7 - j)
            c >>= 3
        pal.append([r, g, b])
    return pal


def voc():
    idx = json.loads((CACHE / "voc" / "index.json").read_text(encoding="utf-8"))
    out = []
    for i in VOC_PICK:
        a = idx[i]
        dst = OUT / "voc"
        dst.mkdir(exist_ok=True)
        shutil.copy(CACHE / "voc" / "JPEGImages" / f"{i}.jpg", dst / f"{i}.jpg")
        shutil.copy(CACHE / "voc" / "SegmentationClass" / f"{i}.png", dst / f"{i}-cls.png")
        shutil.copy(CACHE / "voc" / "SegmentationObject" / f"{i}.png", dst / f"{i}-obj.png")
        cls = np.asarray(Image.open(dst / f"{i}-cls.png"))
        present = sorted(int(v) for v in np.unique(cls) if v not in (0, 255))
        out.append(
            {
                "id": i,
                "src": rel_public(dst / f"{i}.jpg"),
                "cls": rel_public(dst / f"{i}-cls.png"),
                "obj": rel_public(dst / f"{i}-obj.png"),
                "w": a["w"],
                "h": a["h"],
                "objects": a["objects"],
                "pixelClasses": present,
            }
        )
    return {"classes": VOC_CLASSES, "palette": voc_palette()[:21] + [[224, 224, 192]], "samples": out}


# ------------------------------------------------------------------ MS COCO 2017
COCO_PICK = [406997, 562207, 501005, 319100, 206487, 299887]
KP_NAMES = None


def coco():
    global KP_NAMES
    ins = json.loads((CACHE / "coco" / "instances_val2017.json").read_text(encoding="utf-8"))
    kp = json.loads((CACHE / "coco" / "person_keypoints_val2017.json").read_text(encoding="utf-8"))
    cap = json.loads((CACHE / "coco" / "captions_val2017.json").read_text(encoding="utf-8"))
    cats = {c["id"]: c for c in ins["categories"]}
    pcat = kp["categories"][0]
    KP_NAMES = pcat["keypoints"]
    by = collections.defaultdict(list)
    for a in ins["annotations"]:
        by[a["image_id"]].append(a)
    kby = collections.defaultdict(list)
    for a in kp["annotations"]:
        kby[a["image_id"]].append(a)
    cby = collections.defaultdict(list)
    for a in cap["annotations"]:
        cby[a["image_id"]].append(a["caption"].strip())
    imgs = {i["id"]: i for i in ins["images"]}
    samples = []
    for iid in COCO_PICK:
        im = imgs[iid]
        src = CACHE / "coco" / "val2017" / f"{iid:012d}.jpg"
        p = OUT / "coco" / f"{iid:012d}.jpg"
        p.parent.mkdir(exist_ok=True)
        shutil.copy(src, p)
        inst = []
        for a in by[iid]:
            inst.append(
                {
                    "id": a["id"],
                    "cat": cats[a["category_id"]]["name"],
                    "super": cats[a["category_id"]]["supercategory"],
                    "bbox": [round(v, 1) for v in a["bbox"]],
                    "area": round(a["area"]),
                    "poly": [[round(v, 1) for v in poly] for poly in a["segmentation"]] if isinstance(a["segmentation"], list) else [],
                }
            )
        kps = [
            {"id": a["id"], "bbox": [round(v, 1) for v in a["bbox"]], "num": a["num_keypoints"], "kp": a["keypoints"]}
            for a in kby[iid]
            if a["num_keypoints"] > 0
        ]
        samples.append({"id": iid, "file": im["file_name"], "src": rel_public(p), "w": im["width"], "h": im["height"], "instances": inst, "keypoints": kps, "captions": cby[iid]})
    # real val2017 statistics
    cat_counts = collections.Counter(cats[a["category_id"]]["name"] for a in ins["annotations"])
    sizes = collections.Counter("small" if a["area"] < 32**2 else "medium" if a["area"] < 96**2 else "large" for a in ins["annotations"])
    return {
        "samples": samples,
        "keypointNames": KP_NAMES,
        "skeleton": pcat["skeleton"],
        "stats": {
            "images": len(ins["images"]),
            "instances": len(ins["annotations"]),
            "crowd": sum(a["iscrowd"] for a in ins["annotations"]),
            "categories": len(ins["categories"]),
            "persons": sum(1 for a in kp["annotations"] if a["num_keypoints"] > 0),
            "topCategories": cat_counts.most_common(12),
            "sizes": sizes,
            "captions": len(cap["annotations"]),
        },
    }


# ------------------------------------------------------------------ Stanford Background
SBG = COURSE / "1126" / "work" / "ex2" / "dataset" / "iccv09Data"
SBG_CLASSES = ["sky", "tree", "road", "grass", "water", "building", "mountain", "foreground"]
SBG_ZH = ["天空", "树木", "道路", "草地", "水面", "建筑", "山脉", "前景物体"]
SBG_COLORS = [[135, 190, 240], [34, 139, 74], [128, 128, 128], [150, 210, 90], [40, 110, 200], [200, 120, 80], [140, 110, 160], [240, 170, 40]]


def read_regions(i):
    return np.loadtxt(SBG / "labels" / f"{i}.regions.txt", dtype=np.int16)


def stanford_bg():
    ids = sorted(p.split("\\")[-1].split("/")[-1][:-4] for p in glob.glob(str(SBG / "images" / "*.jpg")))
    totals = np.zeros(9, np.int64)
    rich = []
    for i in ids:
        r = read_regions(i)
        c = np.bincount((r + 1).ravel(), minlength=9)
        totals += c
        present = int((c[1:] > 0.03 * r.size).sum())
        rich.append((present, i))
    rich.sort(key=lambda t: (-t[0], t[1]))
    pick = [i for _, i in rich[:24:4]]  # every 4th of the 24 richest -> 6 varied scenes
    out = []
    pal = [0, 0, 0] + [v for c in SBG_COLORS for v in c] + [0, 0, 0] * (256 - 9)
    for i in pick:
        r = read_regions(i)
        lab = Image.fromarray((r + 1).astype(np.uint8), "P")
        lab.putpalette(pal)
        (OUT / "stanford").mkdir(exist_ok=True)
        save_png(lab, OUT / "stanford" / f"{i}-regions.png")
        im = Image.open(SBG / "images" / f"{i}.jpg").convert("RGB")
        save_jpg(im, OUT / "stanford" / f"{i}.jpg", q=88)
        out.append({"id": i, "src": rel_public(OUT / "stanford" / f"{i}.jpg"), "labels": rel_public(OUT / "stanford" / f"{i}-regions.png"), "w": im.width, "h": im.height})
    freq = (totals[1:] / totals.sum()).tolist()
    return {"classes": SBG_CLASSES, "zh": SBG_ZH, "colors": SBG_COLORS, "samples": out, "pixelFreq": freq, "unknownFreq": float(totals[0] / totals.sum()), "images": len(ids)}


# ------------------------------------------------------------------ WIDER FACE
def wider():
    chosen = json.loads((CACHE / "wider" / "chosen.json").read_text())
    stats = json.loads((CACHE / "wider" / "val_stats.json").read_text())
    out = []
    for name, rec in chosen.items():
        im = Image.open(CACHE / "wider" / "val" / rec["file"]).convert("RGB")
        s = min(1.0, 1024 / max(im.size))
        im2 = fit(im, 1024)
        p = save_jpg(im2, OUT / "wider" / rec["file"].split("__")[-1], q=84)
        faces = [{**f, "box": [round(v * s, 1) for v in f["box"]]} for f in rec["faces"]]
        out.append({"name": name, "event": name.split("/")[0], "src": rel_public(p), "w": im2.width, "h": im2.height, "scale": s, "faces": faces})
    h = np.array(stats.pop("heights"))
    bins = [0, 10, 20, 30, 50, 100, 200, 10000]
    hist = np.histogram(h, bins=bins)[0].tolist()
    return {"samples": out, "stats": {**stats, "heightBins": bins, "heightHist": hist}}


# ------------------------------------------------------------------ LFW
def lfw():
    idx = json.loads((CACHE / "lfw" / "index.json").read_text(encoding="utf-8"))
    out = []
    for person, files in list(idx.items())[:6]:
        for f in files[:4]:
            p = OUT / "lfw" / f
            p.parent.mkdir(exist_ok=True)
            save_jpg(Image.open(CACHE / "lfw" / person / f).convert("RGB"), p, q=86)
            out.append({"person": person, "file": f, "src": rel_public(p)})
    return {"samples": out}


if __name__ == "__main__":
    data = {}
    for fn in [mnist, cifar10, imagenet, voc, coco, stanford_bg, wider, lfw]:
        data[fn.__name__] = fn()
        print("  ok", fn.__name__)
    write_json(data, OUT / "datasets.json", digits=4)
    print("datasets.json", (OUT / "datasets.json").stat().st_size // 1024, "KB")
