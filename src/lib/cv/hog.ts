import type { Gray } from '../image'

/**
 * HOG exactly as in scripts/build_ch5_vehicle.py (the Python side trained the SVM):
 *  centred difference gradient (0 on the 1-px border), unsigned angle in [0,180),
 *  9 bins centred at 0,20,…,160 with linear vote split, 8×8 cells,
 *  2×2-cell blocks (stride 1 cell), L2-Hys (clip 0.2).
 */
export const CELL = 8
export const BINS = 9
const EPS = 1e-6

export function cellHistograms(ch: Gray, cell = CELL): { cw: number; chh: number; hist: Float64Array } {
  const { w, h, data } = ch
  const cw = Math.floor(w / cell)
  const chh = Math.floor(h / cell)
  const hist = new Float64Array(cw * chh * BINS)
  for (let y = 0; y < chh * cell; y++) {
    const cy = (y / cell) | 0
    for (let x = 0; x < cw * cell; x++) {
      const gx = x > 0 && x < w - 1 ? data[y * w + x + 1] - data[y * w + x - 1] : 0
      const gy = y > 0 && y < h - 1 ? data[(y + 1) * w + x] - data[(y - 1) * w + x] : 0
      const mag = Math.sqrt(gx * gx + gy * gy)
      if (mag === 0) continue
      let ang = (Math.atan2(gy, gx) * 180) / Math.PI
      ang = ((ang % 180) + 180) % 180
      const pos = ang / 20
      const fl = Math.floor(pos)
      const b0 = fl % BINS
      const frac = pos - fl
      const b1 = (b0 + 1) % BINS
      const base = (cy * cw + ((x / cell) | 0)) * BINS
      hist[base + b0] += mag * (1 - frac)
      hist[base + b1] += mag * frac
    }
  }
  return { cw, chh, hist }
}

/** L2-Hys normalised 2×2 blocks -> (chh-1)×(cw-1)×36. */
export function blockDescriptors(cw: number, chh: number, hist: Float64Array): { bw: number; bh: number; v: Float32Array } {
  const bw = cw - 1
  const bh = chh - 1
  const v = new Float32Array(Math.max(0, bw * bh * 36))
  const tmp = new Float64Array(36)
  for (let by = 0; by < bh; by++)
    for (let bx = 0; bx < bw; bx++) {
      const cells = [
        [by, bx],
        [by, bx + 1],
        [by + 1, bx],
        [by + 1, bx + 1],
      ]
      let k = 0
      for (const [cy, cx] of cells) for (let b = 0; b < BINS; b++) tmp[k++] = hist[(cy * cw + cx) * BINS + b]
      let n = 0
      for (let i = 0; i < 36; i++) n += tmp[i] * tmp[i]
      n = Math.sqrt(n + EPS * EPS)
      let n2 = 0
      for (let i = 0; i < 36; i++) {
        tmp[i] = Math.min(tmp[i] / n, 0.2)
        n2 += tmp[i] * tmp[i]
      }
      n2 = Math.sqrt(n2 + EPS * EPS)
      const o = (by * bw + bx) * 36
      for (let i = 0; i < 36; i++) v[o + i] = tmp[i] / n2
    }
  return { bw, bh, v }
}

/** Y U V planes in [0,1] from RGBA ImageData — same formula as the trainer. */
export function yuvPlanes(id: ImageData, x0 = 0, y0 = 0, w = id.width, h = id.height): Gray[] {
  const Y = new Float32Array(w * h)
  const U = new Float32Array(w * h)
  const V = new Float32Array(w * h)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const o = ((y0 + y) * id.width + x0 + x) * 4
      const r = id.data[o] / 255
      const g = id.data[o + 1] / 255
      const b = id.data[o + 2] / 255
      const yy = 0.299 * r + 0.587 * g + 0.114 * b
      const i = y * w + x
      Y[i] = yy
      U[i] = 0.492 * (b - yy) + 0.5
      V[i] = 0.877 * (r - yy) + 0.5
    }
  return [
    { w, h, data: Y },
    { w, h, data: U },
    { w, h, data: V },
  ]
}

/** HOG feature of a full window (all its blocks, channel-major) — 64×64×3ch -> 5292 dims. */
export function windowFeature(planes: Gray[]): Float32Array {
  const parts = planes.map((p) => {
    const c = cellHistograms(p)
    return blockDescriptors(c.cw, c.chh, c.hist).v
  })
  const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0))
  let o = 0
  for (const p of parts) {
    out.set(p, o)
    o += p.length
  }
  return out
}
