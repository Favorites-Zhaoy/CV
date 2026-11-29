"""Remaining chapter assets.

ch1  VOC cat photo for the pixel-matrix lab + real intra-class examples (VOC / CIFAR-10)
ch2  a VOC pedestrian cropped to the 64x128 HOG window used in the slides
ch4  Canny / Mean-Shift sample images from the course archive 参考代码.zip; VOC images
     for K-Means; real FCN-ResNet50 and DeepLabV3-ResNet50 (torchvision, COCO-with-VOC-
     labels weights) predictions on VOC 2012 images, scored against the official masks
ch5  VOC images + boxes for IoU / anchors / YOLO grid; a real ResNet-18 conv4 feature
     map for the RoIPool vs RoIAlign lab
usage: python build_misc.py ch1 ch2 ch4 ch4deep ch5
"""
from __future__ import annotations

import json
import shutil
import sys
import zipfile

import numpy as np
from PIL import Image

from common import CACHE, COURSE, fit, out_dir, rel_public, save_jpg, save_png, write_json

VOC = CACHE / "voc"


def voc_index():
    return json.loads((VOC / "index.json").read_text(encoding="utf-8"))


# ------------------------------------------------------------------ ch1
def ch1():
    out = out_dir("ch1")
    idx = voc_index()
    im = Image.open(VOC / "JPEGImages" / "2007_000549.jpg").convert("RGB")
    save_jpg(im, out / "cat.jpg", q=90)
    # official VOC class mask of the same image (cat = class 8) -> binary alpha mask
    cls = np.asarray(Image.open(VOC / "SegmentationClass" / "2007_000549.png"))
    save_png(Image.fromarray(((cls == 8) * 255).astype(np.uint8)), out / "cat-mask.png")
    # a genuinely cluttered real scene for the background-clutter interference
    bg = Image.open(VOC / "JPEGImages" / "2007_000762.jpg").convert("RGB").resize(im.size, Image.LANCZOS)
    save_jpg(bg, out / "clutter-bg.jpg", q=88)
    cats = []
    for i in ["2007_000528", "2007_000876", "2007_001185", "2007_000549"]:
        a = idx[i]
        box = next(o["box"] for o in a["objects"] if o["name"] == "cat")
        p = save_jpg(fit(Image.open(VOC / "JPEGImages" / f"{i}.jpg").convert("RGB"), 360), out / f"voc-{i}.jpg", q=84)
        cats.append({"src": rel_public(p), "ref": f"PASCAL VOC 2012 · {i}", "box": box, "w": a["w"], "h": a["h"]})
    cif = json.loads((CACHE / "cifar10" / "index.json").read_text())["cat"][:8]
    strip = Image.new("RGB", (32 * len(cif), 32))
    for k, r in enumerate(cif):
        strip.paste(Image.open(CACHE / "cifar10" / "cat" / f"{r}.jpg").convert("RGB"), (32 * k, 0))
    save_png(strip, out / "cifar-cats.png")
    write_json({"main": {"src": rel_public(out / "cat.jpg"), "ref": "PASCAL VOC 2012 · 2007_000549", "w": im.width, "h": im.height}, "vocCats": cats, "cifarCats": {"src": rel_public(out / "cifar-cats.png"), "rows": cif}}, out / "ch1.json")
    print("   ch1 ok")


# ------------------------------------------------------------------ ch3: classification granularity
def ch3():
    """category level (Imagenette = ImageNet classes), sub-category (Oxford-IIIT Pet cat
    breeds), instance level (LFW identities)."""
    out = out_dir("ch3", "granularity")
    res = {"category": [], "subcategory": [], "instance": []}
    im_idx = json.loads((CACHE / "imagenette" / "index.json").read_text())["classes"]
    for wnid, zh in [("n03028079", "教堂 church"), ("n03417042", "垃圾车 garbage truck"), ("n03394916", "圆号 French horn"), ("n02102040", "史宾格犬 English springer")]:
        r = im_idx[wnid][0]
        p = save_jpg(fit(Image.open(CACHE / "imagenette" / wnid / f"{r}.jpg").convert("RGB"), 260), out / f"cat-{wnid}.jpg", q=84)
        res["category"].append({"src": rel_public(p), "label": zh, "ref": f"ImageNet (Imagenette) · {wnid}"})
    pets = json.loads((CACHE / "pets" / "index.json").read_text())
    zh = {"british_shorthair": "英国短毛猫", "russian_blue": "俄罗斯蓝猫", "egyptian_mau": "埃及猫", "bengal": "孟加拉猫", "abyssinian": "阿比西尼亚猫", "siamese": "暹罗猫"}
    for breed in ["british_shorthair", "russian_blue", "egyptian_mau", "bengal"]:
        iid = pets[breed][0]
        p = save_jpg(fit(Image.open(CACHE / "pets" / breed / f"{iid}.jpg").convert("RGB"), 260), out / f"pet-{iid}.jpg", q=84)
        res["subcategory"].append({"src": rel_public(p), "label": zh[breed], "ref": f"Oxford-IIIT Pet · {iid}"})
    lfw = json.loads((CACHE / "lfw" / "index.json").read_text())
    for person, k in [("Colin_Powell", 0), ("Colin_Powell", 3), ("Tony_Blair", 0), ("Tony_Blair", 2)]:
        f = lfw[person][k]
        p = save_jpg(Image.open(CACHE / "lfw" / person / f).convert("RGB"), out / f"lfw-{f}", q=86)
        res["instance"].append({"src": rel_public(p), "label": person.replace("_", " "), "ref": f"LFW · {f}"})
    write_json(res, out / "granularity.json")
    print("   ch3 granularity ok")


# ------------------------------------------------------------------ ch2: HOG pedestrian
def ch2():
    out = out_dir("ch2")
    idx = voc_index()
    best = None
    for i, a in idx.items():
        for o in a["objects"]:
            if o["name"] != "person" or o["truncated"] or o["difficult"]:
                continue
            x1, y1, x2, y2 = o["box"]
            w, h = x2 - x1, y2 - y1
            if h >= 200 and 1.7 <= h / w <= 2.6:
                if best is None or h > best[2]:
                    best = (i, o["box"], h)
    i, (x1, y1, x2, y2), h = best
    im = Image.open(VOC / "JPEGImages" / f"{i}.jpg").convert("RGB")
    cx, cy = (x1 + x2) / 2, (y1 + y2) / 2
    H = (y2 - y1) * 1.12
    W = H / 2
    crop = im.crop((round(cx - W / 2), round(cy - H / 2), round(cx + W / 2), round(cy + H / 2)))
    save_png(crop.resize((64, 128), Image.LANCZOS), out / "pedestrian-64x128.png")
    save_jpg(crop.resize((192, 384), Image.LANCZOS), out / "pedestrian-large.jpg", q=90)
    write_json({"id": i, "box": [x1, y1, x2, y2], "src": rel_public(out / "pedestrian-64x128.png"), "large": rel_public(out / "pedestrian-large.jpg")}, out / "pedestrian.json")
    print("   ch2 pedestrian from", i, (x1, y1, x2, y2))


# ------------------------------------------------------------------ ch4
def ch4():
    out = out_dir("ch4")
    z = zipfile.ZipFile(COURSE / "homework" / "参考代码.zip")
    names = {}
    for info in z.infolist():
        try:
            n = info.filename.encode("cp437").decode("gbk")
        except Exception:
            n = info.filename
        names[n] = info
    base = "参考代码/code/CannyEdgeDetection-from-scratch-python-master/CannyEdgeDetection-from-scratch-python-master/"
    for f in ["circle.jpg", "mecca06.jpg", "color.jpg"]:
        data = z.read(names[base + f])
        (CACHE / "course").mkdir(exist_ok=True)
        (CACHE / "course" / f).write_bytes(data)
        img = Image.open(CACHE / "course" / f)
        save_png(img.convert("L") if f != "color.jpg" else img.convert("RGB"), out / f.replace(".jpg", ".png"))
    data = z.read(names["参考代码/code/shapessm.jpg"])
    (CACHE / "course" / "shapessm.jpg").write_bytes(data)
    save_png(Image.open(CACHE / "course" / "shapessm.jpg").convert("RGB"), out / "shapessm.png")
    # K-Means / SLIC images from VOC
    for i in ["2007_000175", "2007_001289", "2007_000549"]:
        save_jpg(fit(Image.open(VOC / "JPEGImages" / f"{i}.jpg").convert("RGB"), 240), out / f"km-{i}.jpg", q=90)
    print("   ch4 ok")


VOC_CLASSES = [
    "background", "aeroplane", "bicycle", "bird", "boat", "bottle", "bus", "car", "cat", "chair", "cow",
    "diningtable", "dog", "horse", "motorbike", "person", "pottedplant", "sheep", "sofa", "train", "tvmonitor",
]


def ch4deep():
    import torch
    from torchvision.models.segmentation import (
        DeepLabV3_ResNet50_Weights,
        FCN_ResNet50_Weights,
        deeplabv3_resnet50,
        fcn_resnet50,
    )

    out = out_dir("ch4", "deepseg")
    ids = ["2007_000129", "2007_000799", "2007_001430", "2007_000762", "2007_001311", "2007_000332"]
    models = {
        "fcn": (fcn_resnet50(weights=FCN_ResNet50_Weights.COCO_WITH_VOC_LABELS_V1).eval(), FCN_ResNet50_Weights.COCO_WITH_VOC_LABELS_V1),
        "deeplab": (deeplabv3_resnet50(weights=DeepLabV3_ResNet50_Weights.COCO_WITH_VOC_LABELS_V1).eval(), DeepLabV3_ResNet50_Weights.COCO_WITH_VOC_LABELS_V1),
    }
    pal = Image.open(VOC / "SegmentationClass" / f"{ids[0]}.png").getpalette()
    res = []
    for i in ids:
        img = Image.open(VOC / "JPEGImages" / f"{i}.jpg").convert("RGB")
        gt = np.asarray(Image.open(VOC / "SegmentationClass" / f"{i}.png"))
        shutil.copy(VOC / "JPEGImages" / f"{i}.jpg", out / f"{i}.jpg")
        shutil.copy(VOC / "SegmentationClass" / f"{i}.png", out / f"{i}-gt.png")
        entry = {"id": i, "src": rel_public(out / f"{i}.jpg"), "gt": rel_public(out / f"{i}-gt.png"), "w": img.width, "h": img.height, "models": {}}
        for key, (m, w) in models.items():
            x = w.transforms()(img).unsqueeze(0)
            with torch.no_grad():
                o = m(x)["out"]
            o = torch.nn.functional.interpolate(o, size=(img.height, img.width), mode="bilinear", align_corners=False)
            pred = o.argmax(1)[0].numpy().astype(np.uint8)
            pim = Image.fromarray(pred, "P")
            pim.putpalette(pal)
            save_png(pim, out / f"{i}-{key}.png")
            valid = gt != 255
            ious = {}
            for c in np.unique(np.concatenate([gt[valid], pred[valid]])):
                inter = ((gt == c) & (pred == c) & valid).sum()
                union = (((gt == c) | (pred == c)) & valid).sum()
                ious[VOC_CLASSES[int(c)]] = float(inter / union) if union else 0.0
            entry["models"][key] = {"src": rel_public(out / f"{i}-{key}.png"), "pixelAcc": float((pred[valid] == gt[valid]).mean()), "iou": ious, "mIoU": float(np.mean(list(ious.values())))}
        res.append(entry)
        print("   ", i, {k: round(v["mIoU"], 3) for k, v in entry["models"].items()})
    write_json({"classes": VOC_CLASSES, "samples": res, "weights": "torchvision COCO_WITH_VOC_LABELS_V1 (FCN-ResNet50, DeepLabV3-ResNet50)"}, out / "deepseg.json", digits=4)


# ------------------------------------------------------------------ ch5
def ch5():
    import torch
    import torchvision

    out = out_dir("ch5")
    idx = voc_index()
    pick = {"iou": "2007_000799", "yolo": "2007_000129", "roi": "2007_000033", "ss": "2007_001289"}
    meta = {}
    for role, i in pick.items():
        shutil.copy(VOC / "JPEGImages" / f"{i}.jpg", out / f"voc-{i}.jpg")
        meta[role] = {"id": i, "src": rel_public(out / f"voc-{i}.jpg"), "w": idx[i]["w"], "h": idx[i]["h"], "objects": idx[i]["objects"]}
    # a small copy for live selective search
    ss = fit(Image.open(VOC / "JPEGImages" / f"{pick['ss']}.jpg").convert("RGB"), 220)
    save_jpg(ss, out / "ss-small.jpg", q=92)
    meta["ss"]["small"] = {"src": rel_public(out / "ss-small.jpg"), "w": ss.width, "h": ss.height}

    # real ResNet-18 (ImageNet weights) conv4 feature map, stride 16
    net = torchvision.models.resnet18(weights=torchvision.models.ResNet18_Weights.IMAGENET1K_V1).eval()
    img = Image.open(VOC / "JPEGImages" / f"{pick['roi']}.jpg").convert("RGB")
    tf = torchvision.transforms.Compose([torchvision.transforms.ToTensor(), torchvision.transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225])])
    x = tf(img).unsqueeze(0)
    with torch.no_grad():
        f = net.layer3(net.layer2(net.layer1(net.maxpool(net.relu(net.bn1(net.conv1(x)))))))[0]
    fm = f.mean(0).numpy()  # channel-mean activation (C=256 averaged), shape H/16 x W/16
    fm = (fm - fm.min()) / (fm.max() - fm.min())
    save_png(Image.fromarray((fm * 255).astype(np.uint8)), out / "roi-feature.png")
    meta["roi"]["feature"] = {"src": rel_public(out / "roi-feature.png"), "w": int(fm.shape[1]), "h": int(fm.shape[0]), "stride": 16, "layer": "ResNet-18 layer3 (256 ch, channel mean)"}
    write_json(meta, out / "voc-samples.json")
    print("   ch5 ok, feature", fm.shape)


if __name__ == "__main__":
    for w in sys.argv[1:]:
        globals()[w]()
