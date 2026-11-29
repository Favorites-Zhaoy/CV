"""Run the course's RetinaFace (mobilenet0.25, Pytorch_Retinaface, 上机6 练习4) on real
images and export *pre-NMS* candidates, so the browser can apply the confidence
threshold and NMS interactively.

usage: python build_ch6_retinaface.py <name>=<image path> [...]
"""
from __future__ import annotations

import sys

import cv2
import numpy as np
import torch

from common import COURSE, out_dir, rel_public, save_jpg, write_json
from PIL import Image

RF = COURSE / "1126" / "work" / "ex4" / "Retinaface" / "Pytorch_Retinaface"
sys.path.insert(0, str(RF))
from data import cfg_mnet  # noqa: E402
from layers.functions.prior_box import PriorBox  # noqa: E402
from models.retinaface import RetinaFace  # noqa: E402
from utils.box_utils import decode, decode_landm  # noqa: E402

OUT = out_dir("ch6", "retinaface")


def load_net():
    cfg = dict(cfg_mnet)
    cfg["pretrain"] = False
    net = RetinaFace(cfg=cfg, phase="test")
    sd = torch.load(RF / "weights" / "mobilenet0.25_Final.pth", map_location="cpu")
    sd = {k.split("module.", 1)[-1]: v for k, v in sd.items()}
    net.load_state_dict(sd, strict=False)
    net.eval()
    return net, cfg


@torch.no_grad()
def run(net, cfg, path, max_side=1024, conf_min=0.05, top=500):
    pil = Image.open(path).convert("RGB")
    s = min(1.0, max_side / max(pil.size))
    if s < 1:
        pil = pil.resize((round(pil.width * s), round(pil.height * s)), Image.LANCZOS)
    bgr = cv2.cvtColor(np.asarray(pil), cv2.COLOR_RGB2BGR).astype(np.float32)
    h, w = bgr.shape[:2]
    x = torch.from_numpy((bgr - np.float32([104, 117, 123])).transpose(2, 0, 1).copy()).unsqueeze(0)
    loc, conf, landms = net(x)
    priors = PriorBox(cfg, image_size=(h, w)).forward()
    boxes = decode(loc[0], priors, cfg["variance"]) * torch.tensor([w, h, w, h])
    lms = decode_landm(landms[0], priors, cfg["variance"]) * torch.tensor([w, h] * 5)
    scores = conf[0][:, 1]
    keep = torch.where(scores > conf_min)[0]
    order = keep[scores[keep].argsort(descending=True)][:top]
    cands = torch.cat([boxes[order], scores[order, None], lms[order]], 1).numpy()
    # anchors per pyramid level, for the "how many anchors" stat
    levels = []
    for step, mins in zip(cfg["steps"], cfg["min_sizes"]):
        fh, fw = int(np.ceil(h / step)), int(np.ceil(w / step))
        levels.append({"stride": step, "grid": [fw, fh], "sizes": mins, "anchors": fw * fh * len(mins)})
    return pil, cands, levels, int(priors.shape[0])


def main(items):
    net, cfg = load_net()
    for item in items:
        name, path = item.split("=", 1)
        pil, cands, levels, total = run(net, cfg, path)
        save_jpg(pil, OUT / f"{name}.jpg", q=86)
        write_json(
            {
                "image": rel_public(OUT / f"{name}.jpg"),
                "width": pil.width,
                "height": pil.height,
                "totalAnchors": total,
                "levels": levels,
                # [x1,y1,x2,y2,score, 5 x (x,y) landmarks]
                "candidates": [[round(float(v), 1) if k != 4 else round(float(v), 4) for k, v in enumerate(c)] for c in cands],
                "model": "RetinaFace mobilenet0.25 (Pytorch_Retinaface, mobilenet0.25_Final.pth)",
            },
            OUT / f"{name}.json",
        )
        print(f"   {name}: {pil.size} anchors={total} cand(>0.05)={len(cands)} >0.5={int((cands[:, 4] > 0.5).sum())}")


if __name__ == "__main__":
    main(sys.argv[1:])
