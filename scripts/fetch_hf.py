"""Fetch real samples hosted on the Hugging Face hub.

  lfw       bitmind/lfw (LFW, 13 233 images, filename column) via the dataset-viewer search API
  cifar10   uoft-cs/cifar10 test split via the dataset-viewer rows API
  imagenet  johnowhitaker/imagenette2-320 (Imagenette = 10 ImageNet classes) validation rows
  iris      chitradrishti/CASIA-IRIS -> CASIA-Iris-Interval.zip (32 MB, downloaded whole)
  fvc       tourmii/FVC2000 + tourmii/FVC2004 raw .tif files (B sets: 10 fingers x 8 impressions)

usage: python fetch_hf.py lfw cifar10 imagenet iris fvc
"""
from __future__ import annotations

import json
import sys
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

from common import CACHE, UA, download

DS = "https://datasets-server.huggingface.co"


def api(path: str):
    for attempt in range(6):
        try:
            req = urllib.request.Request(f"{DS}{path}", headers=UA)
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.loads(r.read())
        except Exception as e:  # noqa: BLE001
            last = e
            time.sleep(2 * (attempt + 1))
    raise RuntimeError(f"{path}: {last}")


# LFW identities with many images (counts from the LFW people list)
LFW_PEOPLE = [
    "Colin_Powell", "Tony_Blair", "Donald_Rumsfeld", "Gerhard_Schroeder", "Ariel_Sharon",
    "Hugo_Chavez", "Junichiro_Koizumi", "Jean_Chretien", "John_Ashcroft", "Jacques_Chirac",
    "Serena_Williams", "Vladimir_Putin", "Arnold_Schwarzenegger", "Laura_Bush", "Lleyton_Hewitt",
    "Gloria_Macapagal_Arroyo",
]
PER_PERSON = 8


def lfw():
    meta = {}
    for person in LFW_PEOPLE:
        q = urllib.parse.quote(person)
        rows = []
        off = 0
        while len(rows) < 40:
            r = api(f"/search?dataset=bitmind/lfw&config=default&split=train&query={q}&offset={off}&length=100")
            got = [x["row"] for x in r["rows"] if x["row"]["filename"].rsplit("_", 1)[0] == person]
            rows += got
            if len(r["rows"]) < 100:
                break
            off += 100
        rows.sort(key=lambda x: x["filename"])
        rows = rows[:PER_PERSON]

        def one(row):
            p = download(row["image"]["src"], f"lfw/{person}/{row['filename']}")
            return row["filename"]

        with ThreadPoolExecutor(8) as ex:
            files = list(ex.map(one, rows))
        meta[person] = files
        print("  lfw", person, len(files))
    (CACHE / "lfw" / "index.json").write_text(json.dumps(meta, indent=1), encoding="utf-8")


def cifar10():
    names = ["airplane", "automobile", "bird", "cat", "deer", "dog", "frog", "horse", "ship", "truck"]
    want = {k: [] for k in range(10)}
    off = 0
    while min(len(v) for v in want.values()) < 12:
        r = api(f"/rows?dataset=uoft-cs/cifar10&config=plain_text&split=test&offset={off}&length=100")
        for x in r["rows"]:
            lab = x["row"]["label"]
            if len(want[lab]) < 12:
                want[lab].append((x["row_idx"], x["row"]["img"]["src"]))
        off += 100
    out = {}
    for lab, items in want.items():
        out[names[lab]] = []
        for idx, src in items:
            download(src, f"cifar10/{names[lab]}/{idx}.jpg")
            out[names[lab]].append(idx)
    (CACHE / "cifar10" / "index.json").write_text(json.dumps(out), encoding="utf-8")
    print("  cifar10 rows scanned", off)


def imagenet():
    info = api("/info?dataset=johnowhitaker/imagenette2-320")
    cfg = list(info["dataset_info"].keys())[0]
    labels = info["dataset_info"][cfg]["features"]["label"]["names"]
    splits = [s for s in info["dataset_info"][cfg]["splits"]]
    split = "validation" if "validation" in splits else splits[-1]
    total = info["dataset_info"][cfg]["splits"][split]["num_examples"]
    want = {i: [] for i in range(10)}
    # validation rows are grouped by class: probe evenly spaced offsets
    for off in range(0, total, max(1, total // 40)):
        r = api(f"/rows?dataset=johnowhitaker/imagenette2-320&config={cfg}&split={split}&offset={off}&length=4")
        for x in r["rows"]:
            lab = x["row"]["label"]
            if len(want[lab]) < 4:
                want[lab].append((x["row_idx"], x["row"]["image"]["src"]))
    out = {}
    for lab, items in want.items():
        out[labels[lab]] = []
        for idx, src in items:
            download(src, f"imagenette/{labels[lab]}/{idx}.jpg")
            out[labels[lab]].append(idx)
    (CACHE / "imagenette").mkdir(exist_ok=True)
    (CACHE / "imagenette" / "index.json").write_text(json.dumps({"split": split, "classes": out}), encoding="utf-8")
    print("  imagenette", split, {k: len(v) for k, v in out.items()})


def iris():
    p = download(
        "https://huggingface.co/datasets/chitradrishti/CASIA-IRIS/resolve/main/CASIA-Iris-Interval.zip",
        "casia/CASIA-Iris-Interval.zip",
        timeout=900,
    )
    print("  casia", p.stat().st_size)


FVC = [
    # repo, db folder, sensor description (from the FVC reports)
    ("tourmii/FVC2000", "Db1_b", "低成本光学传感器 Secure Desktop Scanner"),
    ("tourmii/FVC2000", "Db2_b", "低成本电容传感器 TouchChip (ST Microelectronics)"),
    ("tourmii/FVC2004", "DB1_B", "光学传感器 CrossMatch V300"),
    ("tourmii/FVC2004", "DB3_B", "热敏滑擦式传感器 FingerChip FCD4B14CB (Atmel)"),
]


def fvc():
    jobs = []
    for repo, db, _ in FVC:
        for finger in (101, 102, 103, 104):
            for imp in range(1, 9):
                jobs.append((repo, db, f"{finger}_{imp}.tif"))

    def one(j):
        repo, db, f = j
        return download(f"https://huggingface.co/datasets/{repo}/resolve/main/Dbs/{db}/{f}", f"fvc/{repo.split('/')[1]}/{db}/{f}")

    with ThreadPoolExecutor(8) as ex:
        n = len(list(ex.map(one, jobs)))
    print("  fvc files", n)


if __name__ == "__main__":
    for what in sys.argv[1:]:
        globals()[what]()
