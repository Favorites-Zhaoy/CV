"""Fetch a handful of WIDER FACE *val* images + their official ground truth.

wider_face_split.zip (3.6 MB) is downloaded whole; individual JPEGs are read out of
WIDER_val.zip (362 MB) with HTTP range requests, so only ~1 MB is transferred.
GT line format: x y w h blur expression illumination invalid occlusion pose
"""
from __future__ import annotations

import json
import zipfile

from common import CACHE, download, remote_zip, zip_member_cached

HF = "https://huggingface.co/datasets/CUHK-CSE/wider_face/resolve/main/data"
ATTR = ["blur", "expression", "illumination", "invalid", "occlusion", "pose"]

# hand-picked events; within each we take the first image matching the face-count range
WANT = [
    ("0--Parade", 25, 60),
    ("12--Group", 8, 25),
    ("11--Meeting", 6, 20),
    ("28--Sports_Fan", 10, 40),
    ("19--Couple", 2, 4),
    ("9--Press_Conference", 4, 15),
    ("2--Demonstration", 30, 90),
    ("29--Students_Schoolkids", 10, 40),
]


def load_gt():
    sp = download(f"{HF}/wider_face_split.zip", "wider/wider_face_split.zip")
    z = zipfile.ZipFile(sp)
    lines = z.read("wider_face_split/wider_face_val_bbx_gt.txt").decode().split("\n")
    i, recs = 0, {}
    while i < len(lines) and lines[i].strip():
        name = lines[i].strip()
        n = int(lines[i + 1])
        rows = [list(map(int, l.split())) for l in lines[i + 2 : i + 2 + max(n, 1)]]
        faces = [] if n == 0 else [{"box": r[:4], **dict(zip(ATTR, r[4:10]))} for r in rows]
        recs[name] = faces
        i += 2 + max(n, 1)
    return recs


def main():
    recs = load_gt()
    chosen = []
    for ev, lo, hi in WANT:
        names = sorted(k for k, v in recs.items() if k.startswith(ev + "/") and lo <= len(v) <= hi)
        # prefer images with a mix of attributes (some blur / occlusion)
        names.sort(key=lambda k: -len({(f["blur"], f["occlusion"], f["pose"]) for f in recs[k]}))
        chosen.append(names[0])
    rz = remote_zip(f"{HF}/WIDER_val.zip")
    out = {}
    for name in chosen:
        member = f"WIDER_val/images/{name}"
        p = zip_member_cached(rz, member, f"wider/val/{name.replace('/', '__')}")
        out[name] = {"file": p.name, "faces": recs[name]}
        print("  ", name, len(recs[name]), "faces")
    (CACHE / "wider" / "chosen.json").write_text(json.dumps(out), encoding="utf-8")
    # summary statistics over the whole val split for the datasets page
    allf = [f for v in recs.values() for f in v]
    stats = {
        "images": len(recs),
        "faces": len(allf),
        **{a: {str(k): sum(1 for f in allf if f[a] == k) for k in sorted({f[a] for f in allf})} for a in ATTR},
        "heights": [f["box"][3] for f in allf],
    }
    (CACHE / "wider" / "val_stats.json").write_text(json.dumps(stats), encoding="utf-8")
    print("val images", stats["images"], "faces", stats["faces"])


if __name__ == "__main__":
    main()
