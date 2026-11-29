"""Iris recognition pipeline following the course slides (chp6 p30-p39), shared by the
asset builder.  src/lib/cv/iris.ts re-implements normalise/encode/match exactly so the
browser lab reproduces these numbers.

  1. localisation (pupil: dark blob + circle fit; iris: integro-differential operator
     on the lateral arcs, Daugman 1993) .......................... Python only
  2. Rubber-Sheet normalisation  I(x(r,θ), y(r,θ)) -> I(r,θ), 32 x 256 ...... shared
  3. noise mask: eyelash (dark) / specular (bright) pixels + upper & lower eyelid
     sectors approximated by fixed angular wedges .............................. shared
  4. histogram equalisation on unmasked pixels ................................ shared
  5. Gabor bank: 2 frequencies x 3 orientations, complex kernels; for each
     orientation keep the frequency with the larger magnitude (s = argmax_j M_ij) and
     encode its phase quadrant with 2 Gray-code bits ............................ shared
  6. weighted Hamming distance over 8 angular regions, ±8 code-column shifts ....... shared
"""
from __future__ import annotations

import math

import cv2
import numpy as np

NR, NT = 32, 256           # normalised strip: radial x angular samples
STEP_R, STEP_T = 2, 2      # code sampling grid inside the strip -> 16 x 128 locations
FREQS = [1 / 16, 1 / 8]    # cycles / pixel in the strip
THETAS = [0, math.pi / 4, 3 * math.pi / 4]   # 90° (purely radial) dropped: radial profile is not identity-specific
KS = 15                    # kernel size
ROW_NORM = True            # per-row normalisation of the strip before filtering
REGIONS = 8                # angular regions for the weighted HD
SHIFTS = 8                 # ± code-column shifts (each = 2 strip px = 2.8°)


# ---------------------------------------------------------------- localisation
def find_pupil(gray: np.ndarray):
    # fill specular dots first: CASIA-Interval has a ring of 8 bright reflections in the pupil
    _, bright = cv2.threshold(gray, 150, 255, cv2.THRESH_BINARY)
    bright = cv2.dilate(bright, np.ones((7, 7), np.uint8))
    # only fill small blobs (the dots), never the bright sclera / skin
    n, lab, st, _ = cv2.connectedComponentsWithStats(bright)
    small = np.isin(lab, [i for i in range(1, n) if st[i, cv2.CC_STAT_WIDTH] < 70 and st[i, cv2.CC_STAT_HEIGHT] < 70]).astype(np.uint8) * 255
    g = cv2.inpaint(gray, small, 6, cv2.INPAINT_TELEA)
    g2 = cv2.GaussianBlur(g, (7, 7), 0)
    thr = max(30, int(np.percentile(g2, 4)) + 12)
    _, dark = cv2.threshold(g2, thr, 255, cv2.THRESH_BINARY_INV)
    dark = cv2.morphologyEx(dark, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11)))
    n, lab, stats, cent = cv2.connectedComponentsWithStats(dark)
    best, score = None, -1
    h, w = gray.shape
    for i in range(1, n):
        x, y, bw, bh, area = stats[i]
        if area < 300:
            continue
        circ = area / (math.pi * (max(bw, bh) / 2) ** 2 + 1e-6)
        centrality = 1 - (abs(cent[i][0] - w / 2) / w + abs(cent[i][1] - h / 2) / h)
        s = circ * 2 + centrality + min(area, 6000) / 6000
        if s > score:
            best, score = i, s
    if best is None:
        return None, g2
    ys, xs = np.where(lab == best)
    cx, cy = xs.mean(), ys.mean()
    r = math.sqrt(len(xs) / math.pi)
    return (float(cx), float(cy), float(r)), g2


LATERAL = np.concatenate([np.linspace(-0.6, 0.35, 40), np.linspace(math.pi - 0.35, math.pi + 0.6, 40)])
FULL = np.linspace(0, 2 * math.pi, 96, endpoint=False)
# pupil boundary: everything except the top wedge that the upper eyelid / lashes may cover
PUPIL_ARCS = FULL[(FULL < math.radians(50)) | (FULL > math.radians(130))]


def integro_differential(g: np.ndarray, cx, cy, rmin, rmax, center_search=3, angs=LATERAL, step=1, dark_prior=False):
    """max_{r,x0,y0} | G_σ(r) * ∂/∂r ∮ I(x,y)/(2πr) ds |  (Daugman 1993).
    Iris boundary: lateral arcs only (eyelid-free); pupil boundary: full circle."""
    best = (cx, cy, rmin, -1e9)
    r0 = 4 if dark_prior else rmin  # the dark prior needs the whole disc, not just the search band
    rs = np.arange(r0, rmax)
    gf = g.astype(np.float32)
    h, w = g.shape
    for dx in range(-center_search, center_search + 1, step):
        for dy in range(-center_search, center_search + 1, step):
            x0, y0 = cx + dx, cy + dy
            xs = np.clip((x0 + rs[:, None] * np.cos(angs)[None]).astype(int), 0, w - 1)
            ys = np.clip((y0 - rs[:, None] * np.sin(angs)[None]).astype(int), 0, h - 1)
            line = gf[ys, xs].mean(1)
            d = np.convolve(np.diff(line), np.ones(5) / 5, mode="same")
            if dark_prior:
                # pupil prior: the disc inside the boundary should be dark (area-weighted mean)
                wts = rs.astype(np.float64)
                inside = np.cumsum(line * wts)[:-1] / np.cumsum(wts)[:-1]
                d = d / (inside + 10.0)
            d[: max(0, rmin - r0)] = -1e9  # only accept radii inside [rmin, rmax)
            k = int(np.argmax(d))
            if d[k] > best[3]:
                best = (x0, y0, int(rs[k + 1]), float(d[k]))
    return best


def localise(gray: np.ndarray):
    p, g = find_pupil(gray)
    if p is None:
        return None
    px, py, pr = p
    # refine the pupil boundary (blob threshold under-estimates large pupils)
    # coarse-to-fine centre search: ±10 px (step 2), then ±2 px (step 1)
    px, py, pr, _ = integro_differential(g, px, py, max(22, int(pr * 0.8)), max(int(pr * 2.0) + 4, 72), 10, PUPIL_ARCS, 2, True)
    px, py, pr, _ = integro_differential(g, px, py, max(22, pr - 6), pr + 7, 2, PUPIL_ARCS, 1, True)
    rmin, rmax = int(max(pr * 1.45, pr + 22)), int(min(max(pr * 3.4, 95), 140))
    ix, iy, ir, _ = integro_differential(g, px, py, rmin, rmax, 8, LATERAL, 2)
    ix, iy, ir, strength = integro_differential(g, ix, iy, max(rmin, ir - 6), min(rmax, ir + 7), 2, LATERAL, 1)
    return {"pupil": [float(px), float(py), float(pr)], "iris": [float(ix), float(iy), float(ir)], "edge": strength}


# ---------------------------------------------------------------- normalisation
def bilinear(img: np.ndarray, x: np.ndarray, y: np.ndarray) -> np.ndarray:
    h, w = img.shape
    x = np.clip(x, 0, w - 1.001)
    y = np.clip(y, 0, h - 1.001)
    x0 = np.floor(x).astype(int)
    y0 = np.floor(y).astype(int)
    fx, fy = x - x0, y - y0
    a = img[y0, x0] * (1 - fx) + img[y0, x0 + 1] * fx
    b = img[y0 + 1, x0] * (1 - fx) + img[y0 + 1, x0 + 1] * fx
    return a * (1 - fy) + b * fy


def rubber_sheet(gray: np.ndarray, pupil, iris):
    """Daugman rubber sheet: x(r,θ) = (1-r) x_p(θ) + r x_i(θ). θ=0 at +x, counter-clockwise (image y up)."""
    img = gray.astype(np.float32)
    th = np.arange(NT) * 2 * math.pi / NT
    r = (np.arange(NR) + 0.5) / NR
    xp = pupil[0] + pupil[2] * np.cos(th)
    yp = pupil[1] - pupil[2] * np.sin(th)
    xi = iris[0] + iris[2] * np.cos(th)
    yi = iris[1] - iris[2] * np.sin(th)
    X = (1 - r[:, None]) * xp[None] + r[:, None] * xi[None]
    Y = (1 - r[:, None]) * yp[None] + r[:, None] * yi[None]
    return bilinear(img, X, Y)


def noise_mask(strip: np.ndarray) -> np.ndarray:
    """1 = usable. Eyelashes (dark), specular highlights (bright), eyelid wedges."""
    m = np.ones_like(strip, dtype=np.uint8)
    m[strip < 45] = 0
    m[strip > 225] = 0
    deg = np.arange(NT) * 360 / NT
    rr = (np.arange(NR) + 0.5) / NR
    upper = (deg > 50) & (deg < 130)
    lower = (deg > 240) & (deg < 300)
    m[np.ix_(rr > 0.35, upper)] = 0
    m[np.ix_(rr > 0.6, lower)] = 0
    return m


def equalise(strip: np.ndarray, mask: np.ndarray) -> np.ndarray:
    v = np.clip(strip, 0, 255).astype(np.uint8)
    vals = v[mask > 0]
    if vals.size < 10:
        return strip.astype(np.float32)
    hist = np.bincount(vals, minlength=256).astype(np.float64)
    cdf = hist.cumsum()
    cdf = (cdf - cdf[vals.min()]) / max(1.0, cdf[-1] - cdf[vals.min()])
    return (np.clip(cdf, 0, 1) * 255)[v].astype(np.float32)


# ---------------------------------------------------------------- encoding
def gabor_kernel(f: float, theta: float):
    half = KS // 2
    yy, xx = np.mgrid[-half : half + 1, -half : half + 1].astype(np.float64)
    sigma = 0.56 / f  # ~1 octave bandwidth
    sigma = min(sigma, half / 1.5)
    env = np.exp(-(xx**2 + yy**2) / (2 * sigma**2))
    ph = 2 * math.pi * f * (xx * math.cos(theta) + yy * math.sin(theta))
    re = env * np.cos(ph)
    im = env * np.sin(ph)
    re -= re.mean() * env / env.mean()  # zero DC so flat regions give no response
    return re.astype(np.float32), im.astype(np.float32)


KERNELS = [[gabor_kernel(f, t) for f in FREQS] for t in THETAS]


def encode(eq: np.ndarray, mask: np.ndarray):
    """Returns code bits (L, 8) and mask bits (L,) on a 16x64 grid; L = 1024 locations."""
    half = KS // 2
    # wrap angularly (θ is periodic), replicate radially
    base = eq.astype(np.float64).copy()
    if ROW_NORM:
        # remove the radial brightness profile: zero-mean / unit-var per strip row (valid px)
        for r in range(NR):
            v = base[r][mask[r] > 0]
            mu, sd = (v.mean(), v.std() + 1e-6) if v.size > 8 else (base[r].mean(), base[r].std() + 1e-6)
            base[r] = (base[r] - mu) / sd
    else:
        base = base - (eq[mask > 0].mean() if mask.any() else eq.mean())
    pad = np.pad(base.astype(np.float64), ((half, half), (0, 0)), mode="edge")
    pad = np.pad(pad, ((0, 0), (half, half)), mode="wrap")
    rows = np.arange(STEP_R // 2, NR, STEP_R)
    cols = np.arange(STEP_T // 2, NT, STEP_T)
    L = len(rows) * len(cols)
    nb = 2 * len(KERNELS)
    bits = np.zeros((len(rows), len(cols), nb), np.uint8)
    for oi, fk in enumerate(KERNELS):
        best_mag = np.full((len(rows), len(cols)), -1.0)
        best_re = np.zeros_like(best_mag)
        best_im = np.zeros_like(best_mag)
        for (kr, ki) in fk:
            # correlation over the padded strip; output index (r, c) == strip pixel (r, c)
            full_re = cv2.filter2D(pad, cv2.CV_64F, kr.astype(np.float64), borderType=cv2.BORDER_CONSTANT)
            full_im = cv2.filter2D(pad, cv2.CV_64F, ki.astype(np.float64), borderType=cv2.BORDER_CONSTANT)
            re = full_re[half:-half, half:-half][np.ix_(rows, cols)]
            im = full_im[half:-half, half:-half][np.ix_(rows, cols)]
            mag = re * re + im * im
            upd = mag > best_mag
            best_mag[upd] = mag[upd]
            best_re[upd] = re[upd]
            best_im[upd] = im[upd]
        # phase quadrant -> Gray code (h1,h2): [0,π/2)->11, [π/2,π)->01, [π,3π/2)->00, [3π/2,2π)->10
        bits[..., 2 * oi] = (best_re >= 0).astype(np.uint8)
        bits[..., 2 * oi + 1] = (best_im >= 0).astype(np.uint8)
    cm = mask[np.ix_(rows, cols)].astype(np.uint8)
    return bits.reshape(L, nb), cm.reshape(L), (len(rows), len(cols))


def shift_cols(a: np.ndarray, grid, s: int):
    r, c = grid
    return np.roll(a.reshape(r, c, *a.shape[1:]), s, axis=1).reshape(a.shape)


def region_index(grid):
    r, c = grid
    return np.tile((np.arange(c) * REGIONS // c)[None], (r, 1)).reshape(-1)


def weighted_hd(A, Am, B, Bm, grid, beta, shifts=SHIFTS):
    """min over shifts of  Σ_i β_i Σ_j [Am∩Bm∩(A xor B)] / Σ_j Am∩Bm   (course p38)."""
    reg = region_index(grid)
    best = (2.0, 0)
    for s in range(-shifts, shifts + 1):
        Bs, Bms = shift_cols(B, grid, s), shift_cols(Bm, grid, s)
        valid = (Am & Bms).astype(np.float64)
        if valid.sum() < 50:
            continue
        diff = (A ^ Bs).sum(1).astype(np.float64) / A.shape[1]  # fraction of bits differing per location
        num = sum(beta[i] * (valid * diff)[reg == i].sum() for i in range(REGIONS))
        den = sum(beta[i] * valid[reg == i].sum() for i in range(REGIONS))
        hd = num / max(den, 1e-9)
        if hd < best[0]:
            best = (hd, s)
    return best
