"""Ch.2 assets: digital-image specimens, RGB-D (Middlebury), SIFT matches for stitching.

Sources
- lena.png / rice.png / noise.png ......... course lab archive 图片及参考代码.zip (上机1/2)
- in1.png / in2.png / Eiffel_1/2.jpg ...... course lab archive 图片及参考代码.zip (上机2 图像拼接)
- cones / teddy im2.png + disp2.png ....... Middlebury Stereo 2003 (Scharstein & Szeliski, CVPR 2003)
SIFT keypoints / descriptors / matches are computed with OpenCV; RANSAC is left
to the browser so the lab can run it step by step.
"""
from __future__ import annotations

import cv2
import numpy as np
from PIL import Image

from common import COURSE, download, fit, kb, out_dir, rel_public, save_jpg, save_png, write_json

SRC = COURSE / "10.22" / "materials" / "图片及参考代码"
OUT = out_dir("ch2")


def basics():
    lena = Image.open(SRC / "lena.png").convert("RGB")
    save_jpg(lena.resize((256, 256), Image.LANCZOS), OUT / "lena-256.jpg", q=92)
    save_jpg(lena, OUT / "lena.jpg", q=88)
    rice = Image.open(SRC / "rice.png").convert("L")
    save_png(rice, OUT / "rice.png")
    noise = Image.open(SRC / "noise.png").convert("L")
    save_png(noise, OUT / "noise.png")
    for p in ["lena-256.jpg", "lena.jpg", "rice.png", "noise.png"]:
        print("  ", p, kb(OUT / p))


def middlebury():
    meta = []
    for scene in ["cones", "teddy"]:
        base = f"https://vision.middlebury.edu/stereo/data/scenes2003/newdata/{scene}"
        im = download(f"{base}/im2.png", f"middlebury/{scene}/im2.png")
        disp = download(f"{base}/disp2.png", f"middlebury/{scene}/disp2.png")
        rgb = Image.open(im).convert("RGB")
        d = Image.open(disp).convert("L")
        save_jpg(rgb, OUT / f"{scene}-rgb.jpg", q=90)
        save_png(d, OUT / f"{scene}-disp.png")
        arr = np.asarray(d)
        meta.append(
            {
                "scene": scene,
                "rgb": rel_public(OUT / f"{scene}-rgb.jpg"),
                "disp": rel_public(OUT / f"{scene}-disp.png"),
                "width": rgb.width,
                "height": rgb.height,
                # quarter-size 2003 data: stored value = 4 x disparity (px), 0 = unknown
                "dispScale": 4,
                "valid": float((arr > 0).mean()),
            }
        )
        print("  ", scene, rgb.size, "valid", f"{(arr > 0).mean():.3f}")
    write_json(meta, OUT / "middlebury.json", digits=4)


def sift_pair(name: str, a_path, b_path, max_side: int, ratio_export: float = 0.9):
    """Export keypoints + 2-NN matches. The browser applies Lowe's ratio test and RANSAC."""
    A = fit(Image.open(a_path).convert("RGB"), max_side)
    B = fit(Image.open(b_path).convert("RGB"), max_side)
    save_jpg(A, OUT / f"{name}-a.jpg", q=88)
    save_jpg(B, OUT / f"{name}-b.jpg", q=88)
    ga = cv2.cvtColor(np.asarray(A), cv2.COLOR_RGB2GRAY)
    gb = cv2.cvtColor(np.asarray(B), cv2.COLOR_RGB2GRAY)
    sift = cv2.SIFT_create(nfeatures=1200)
    ka, da = sift.detectAndCompute(ga, None)
    kb_, db = sift.detectAndCompute(gb, None)
    bf = cv2.BFMatcher(cv2.NORM_L2)
    knn = bf.knnMatch(da, db, k=2)
    matches = []
    for m, n in knn:
        r = m.distance / max(n.distance, 1e-6)
        if r <= ratio_export:
            pa, pb = ka[m.queryIdx].pt, kb_[m.trainIdx].pt
            matches.append([round(pa[0], 2), round(pa[1], 2), round(pb[0], 2), round(pb[1], 2), round(r, 4)])
    matches.sort(key=lambda t: t[4])

    # OpenCV reference homography (for cross-checking the in-browser RANSAC)
    good = [m for m in matches if m[4] < 0.75]
    ref = None
    if len(good) >= 4:
        src = np.float32([[m[0], m[1]] for m in good])
        dst = np.float32([[m[2], m[3]] for m in good])
        # maps image B -> image A (A is the reference frame)
        H, mask = cv2.findHomography(dst, src, cv2.RANSAC, 4.0)
        ref = {"H_b_to_a": H.tolist() if H is not None else None, "inliers": int(mask.sum()), "of": len(good)}

    def kps(kp):
        top = sorted(kp, key=lambda k: -k.response)[:260]
        return [[round(k.pt[0], 1), round(k.pt[1], 1), round(k.size, 1), round(k.angle, 1)] for k in top]

    data = {
        "a": rel_public(OUT / f"{name}-a.jpg"),
        "b": rel_public(OUT / f"{name}-b.jpg"),
        "sizeA": A.size,
        "sizeB": B.size,
        "keypointsA": kps(ka),
        "keypointsB": kps(kb_),
        "countA": len(ka),
        "countB": len(kb_),
        "matches": matches,  # [xa, ya, xb, yb, ratio]
        "opencvReference": ref,
    }
    write_json(data, OUT / f"{name}-sift.json")
    print(f"   {name}: kpA={len(ka)} kpB={len(kb_)} matches(r<={ratio_export})={len(matches)} ref={ref and ref['inliers']}/{ref and ref['of']}")


if __name__ == "__main__":
    print("basics");
    basics()
    print("middlebury")
    middlebury()
    print("sift")
    sift_pair("stitch", SRC / "in1.png", SRC / "in2.png", 560)
    sift_pair("eiffel", SRC / "Eiffel_1.jpg", SRC / "Eiffel_2.jpg", 460)
