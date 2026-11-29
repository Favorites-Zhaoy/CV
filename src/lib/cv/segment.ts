import type { Gray } from '../image'
import { gaussianBlur, KERNELS, correlate, type Kernel } from './filters'

/* ------------------------------------------------------------------ Canny */
export interface CannyResult {
  smooth: Gray
  gx: Gray
  gy: Gray
  mag: Gray
  ang: Gray
  nms: Gray
  /** 0 = none, 1 = weak (discarded), 2 = weak kept (connected), 3 = strong */
  edges: Uint8Array
}

/** Canny's four steps (chp4 p32–p37). gradient operator selectable. */
export function canny(g: Gray, sigma: number, lo: number, hi: number, op: 'sobel' | 'prewitt' | 'roberts' = 'sobel'): CannyResult {
  const smooth = gaussianBlur(g, sigma)
  let kx: Kernel
  let ky: Kernel
  if (op === 'prewitt') {
    kx = KERNELS.prewittX
    ky = { w: 3, h: 3, data: [-1, -1, -1, 0, 0, 0, 1, 1, 1] }
  } else if (op === 'roberts') {
    kx = { w: 3, h: 3, data: [0, 0, 0, 0, 1, 0, 0, 0, -1] }
    ky = { w: 3, h: 3, data: [0, 0, 0, 0, 0, 1, 0, -1, 0] }
  } else {
    kx = KERNELS.sobelX
    ky = KERNELS.sobelY
  }
  const gx = correlate(smooth, kx)
  const gy = correlate(smooth, ky)
  const { w, h } = g
  const mag = new Float32Array(w * h)
  const ang = new Float32Array(w * h)
  for (let i = 0; i < w * h; i++) {
    mag[i] = Math.hypot(gx.data[i], gy.data[i])
    ang[i] = Math.atan2(gy.data[i], gx.data[i])
  }
  // non-maximum suppression along the (quantised) gradient direction
  const nms = new Float32Array(w * h)
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x
      const [dx, dy] = gradNeighbour(ang[i])
      const a = mag[i + dy * w + dx]
      const b = mag[i - dy * w - dx]
      nms[i] = mag[i] >= a && mag[i] >= b ? mag[i] : 0
    }
  // hysteresis thresholding: strong > hi; weak in [lo, hi] kept if 8-connected to strong
  const edges = new Uint8Array(w * h)
  const stack: number[] = []
  for (let i = 0; i < w * h; i++) {
    if (nms[i] >= hi) {
      edges[i] = 3
      stack.push(i)
    } else if (nms[i] >= lo) edges[i] = 1
  }
  while (stack.length) {
    const i = stack.pop()!
    const x = i % w
    const y = (i / w) | 0
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx
        const yy = y + dy
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue
        const j = yy * w + xx
        if (edges[j] === 1) {
          edges[j] = 2
          stack.push(j)
        }
      }
  }
  const G = (d: Float32Array): Gray => ({ w, h, data: d })
  return { smooth, gx, gy, mag: G(mag), ang: G(ang), nms: G(nms), edges }
}

/** neighbour offset along the gradient direction, quantised to 0/45/90/135° */
export function gradNeighbour(a: number): [number, number] {
  let d = ((a * 180) / Math.PI + 180) % 180
  if (d < 22.5 || d >= 157.5) return [1, 0]
  if (d < 67.5) return [1, 1]
  if (d < 112.5) return [0, 1]
  return [-1, 1]
}

/* ------------------------------------------------------------------ thresholds */
export function histogram(g: Gray): number[] {
  const h = new Array(256).fill(0)
  for (const v of g.data) h[Math.max(0, Math.min(255, Math.round(v)))]++
  return h
}

/** iterative threshold (chp4 p40 method 3): returns every T_k */
export function iterativeThreshold(hist: number[], t0 = 128): number[] {
  const ts = [t0]
  for (let it = 0; it < 50; it++) {
    const T = ts[ts.length - 1]
    let s0 = 0
    let n0 = 0
    let s1 = 0
    let n1 = 0
    for (let v = 0; v < 256; v++) {
      if (v <= T) {
        s0 += v * hist[v]
        n0 += hist[v]
      } else {
        s1 += v * hist[v]
        n1 += hist[v]
      }
    }
    const nt = Math.round(((n0 ? s0 / n0 : 0) + (n1 ? s1 / n1 : 255)) / 2)
    ts.push(nt)
    if (nt === T) break
  }
  return ts
}

/** bimodal valley (method 2): smooth the histogram until it has two peaks, return the valley */
export function bimodalThreshold(hist: number[]): { t: number; peaks: [number, number]; smoothed: number[] } | null {
  let h = hist.slice()
  for (let it = 0; it < 400; it++) {
    const peaks: number[] = []
    for (let v = 1; v < 255; v++) if (h[v] > h[v - 1] && h[v] >= h[v + 1]) peaks.push(v)
    if (peaks.length === 2) {
      let t = peaks[0]
      for (let v = peaks[0]; v <= peaks[1]; v++) if (h[v] < h[t]) t = v
      return { t, peaks: [peaks[0], peaks[1]], smoothed: h }
    }
    if (peaks.length < 2) return null
    h = h.map((_, v) => (h[Math.max(0, v - 1)] + h[v] + h[Math.min(255, v + 1)]) / 3)
  }
  return null
}

/** local-mean adaptive threshold (method 4) using an integral image */
export function adaptiveThreshold(g: Gray, win: number, C: number): Uint8Array {
  const { w, h } = g
  const ii = new Float64Array((w + 1) * (h + 1))
  for (let y = 0; y < h; y++) {
    let row = 0
    for (let x = 0; x < w; x++) {
      row += g.data[y * w + x]
      ii[(y + 1) * (w + 1) + x + 1] = ii[y * (w + 1) + x + 1] + row
    }
  }
  const r = win >> 1
  const out = new Uint8Array(w * h)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r)
      const y0 = Math.max(0, y - r)
      const x1 = Math.min(w, x + r + 1)
      const y1 = Math.min(h, y + r + 1)
      const s = ii[y1 * (w + 1) + x1] - ii[y0 * (w + 1) + x1] - ii[y1 * (w + 1) + x0] + ii[y0 * (w + 1) + x0]
      const mean = s / ((x1 - x0) * (y1 - y0))
      out[y * w + x] = g.data[y * w + x] > mean - C ? 1 : 0
    }
  return out
}

/* ------------------------------------------------------------------ watershed */
class MinHeap {
  k: number[] = []
  v: number[] = []
  push(key: number, val: number) {
    const k = this.k
    const v = this.v
    k.push(key)
    v.push(val)
    let i = k.length - 1
    while (i > 0) {
      const p = (i - 1) >> 1
      if (k[p] <= k[i]) break
      ;[k[p], k[i]] = [k[i], k[p]]
      ;[v[p], v[i]] = [v[i], v[p]]
      i = p
    }
  }
  pop(): [number, number] | null {
    const k = this.k
    const v = this.v
    if (!k.length) return null
    const top: [number, number] = [k[0], v[0]]
    const lk = k.pop()!
    const lv = v.pop()!
    if (k.length) {
      k[0] = lk
      v[0] = lv
      let i = 0
      for (;;) {
        const l = 2 * i + 1
        const r = l + 1
        let m = i
        if (l < k.length && k[l] < k[m]) m = l
        if (r < k.length && k[r] < k[m]) m = r
        if (m === i) break
        ;[k[m], k[i]] = [k[i], k[m]]
        ;[v[m], v[i]] = [v[i], v[m]]
        i = m
      }
    }
    return top
  }
  get size() {
    return this.k.length
  }
}

/** regional minima of a (quantised) relief, as marker labels 1..n (plateau-aware) */
export function regionalMinima(relief: Float32Array, w: number, h: number): Int32Array {
  const lab = new Int32Array(w * h)
  const seen = new Uint8Array(w * h)
  let next = 1
  for (let s = 0; s < w * h; s++) {
    if (seen[s]) continue
    const v = relief[s]
    const comp: number[] = [s]
    seen[s] = 1
    let isMin = true
    for (let q = 0; q < comp.length; q++) {
      const i = comp[q]
      const x = i % w
      const y = (i / w) | 0
      for (const [dx, dy] of N4) {
        const xx = x + dx
        const yy = y + dy
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue
        const j = yy * w + xx
        if (relief[j] < v) isMin = false
        else if (relief[j] === v && !seen[j]) {
          seen[j] = 1
          comp.push(j)
        }
      }
    }
    if (isMin) {
      for (const i of comp) lab[i] = next
      next++
    }
  }
  return lab
}

const N4: [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
]

export interface Flood {
  labels: Int32Array
  /** level at which each pixel was flooded */
  level: Float32Array
  /** dam (watershed line) pixels and the level at which the dam was built */
  dam: Float32Array // -1 = no dam
  basins: number
}

/**
 * Meyer's flooding: water rises from the markers in order of relief height;
 * where two different basins meet, a dam (watershed line) is built.
 */
export function watershed(relief: Float32Array, w: number, h: number, markers: Int32Array): Flood {
  const labels = new Int32Array(markers)
  const level = new Float32Array(w * h).fill(Infinity)
  const dam = new Float32Array(w * h).fill(-1)
  const inq = new Uint8Array(w * h)
  const q = new MinHeap()
  let basins = 0
  for (let i = 0; i < w * h; i++)
    if (labels[i] > 0) {
      basins = Math.max(basins, labels[i])
      level[i] = relief[i]
      const x = i % w
      const y = (i / w) | 0
      for (const [dx, dy] of N4) {
        const xx = x + dx
        const yy = y + dy
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue
        const j = yy * w + xx
        if (!labels[j] && !inq[j]) {
          inq[j] = 1
          q.push(relief[j], j)
        }
      }
    }
  while (q.size) {
    const [, i] = q.pop()!
    const x = i % w
    const y = (i / w) | 0
    let lab = 0
    let conflict = false
    for (const [dx, dy] of N4) {
      const xx = x + dx
      const yy = y + dy
      if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue
      const l = labels[yy * w + xx]
      if (l > 0) {
        if (lab === 0) lab = l
        else if (l !== lab) conflict = true
      }
    }
    if (conflict) {
      dam[i] = relief[i]
      labels[i] = -1
      continue
    }
    labels[i] = lab
    level[i] = relief[i]
    for (const [dx, dy] of N4) {
      const xx = x + dx
      const yy = y + dy
      if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue
      const j = yy * w + xx
      if (!labels[j] && !inq[j]) {
        inq[j] = 1
        q.push(Math.max(relief[j], relief[i]), j)
      }
    }
  }
  return { labels, level, dam, basins }
}

/** two-pass chamfer (3-4) distance transform of a binary mask, distance to background */
export function distanceTransform(mask: Uint8Array, w: number, h: number): Float32Array {
  const INF = 1e9
  const d = new Float32Array(w * h)
  for (let i = 0; i < w * h; i++) d[i] = mask[i] ? INF : 0
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : d[y * w + x])
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      if (!d[i]) continue
      d[i] = Math.min(d[i], at(x - 1, y) + 3, at(x, y - 1) + 3, at(x - 1, y - 1) + 4, at(x + 1, y - 1) + 4)
    }
  for (let y = h - 1; y >= 0; y--)
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x
      if (!d[i]) continue
      d[i] = Math.min(d[i], at(x + 1, y) + 3, at(x, y + 1) + 3, at(x + 1, y + 1) + 4, at(x - 1, y + 1) + 4)
    }
  for (let i = 0; i < w * h; i++) d[i] /= 3
  return d
}
