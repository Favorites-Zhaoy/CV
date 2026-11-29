"""Fetch raw PASCAL VOC 2012 files (official VOCdevkit layout, mirrored on the HF hub).

Step 1 (index):  python fetch_voc.py index   -> downloads Segmentation val list + XML
                 annotations for the first N ids and writes _cache/voc/index.json
Step 2 (files):  python fetch_voc.py files id1 id2 ...  -> JPEG + SegmentationClass +
                 SegmentationObject + XML for the chosen ids.
"""
from __future__ import annotations

import json
import sys
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor

from common import CACHE, download

BASE = "https://huggingface.co/datasets/manh6054/VOC2012/resolve/main/VOCdevkit/VOC2012"


def parse_xml(path):
    root = ET.parse(path).getroot()
    size = root.find("size")
    objs = []
    for o in root.findall("object"):
        bb = o.find("bndbox")
        objs.append(
            {
                "name": o.findtext("name"),
                "difficult": int(o.findtext("difficult") or 0),
                "truncated": int(o.findtext("truncated") or 0),
                "pose": o.findtext("pose"),
                "box": [int(float(bb.findtext(k))) for k in ("xmin", "ymin", "xmax", "ymax")],
            }
        )
    return {
        "w": int(size.findtext("width")),
        "h": int(size.findtext("height")),
        "segmented": int(root.findtext("segmented") or 0),
        "objects": objs,
    }


def index(n=600):
    lst = download(f"{BASE}/ImageSets/Segmentation/val.txt", "voc/val_seg.txt").read_text().split()
    ids = lst[:n]

    def one(i):
        try:
            p = download(f"{BASE}/Annotations/{i}.xml", f"voc/Annotations/{i}.xml")
        except Exception as e:  # the mirror is missing a few files
            return i, None
        return i, parse_xml(p)

    with ThreadPoolExecutor(12) as ex:
        res = {k: v for k, v in ex.map(one, ids) if v is not None}
    (CACHE / "voc").mkdir(exist_ok=True)
    (CACHE / "voc" / "index.json").write_text(json.dumps(res, ensure_ascii=False), encoding="utf-8")
    print("indexed", len(res), "of", len(lst))


def files(ids):
    def one(i):
        for sub, ext in [("JPEGImages", "jpg"), ("SegmentationClass", "png"), ("SegmentationObject", "png"), ("Annotations", "xml")]:
            download(f"{BASE}/{sub}/{i}.{ext}", f"voc/{sub}/{i}.{ext}")
        return i

    with ThreadPoolExecutor(8) as ex:
        for i in ex.map(one, ids):
            print("  got", i)


if __name__ == "__main__":
    if sys.argv[1] == "index":
        index(int(sys.argv[2]) if len(sys.argv) > 2 else 600)
    else:
        files(sys.argv[2:])
