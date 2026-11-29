import type { Gray } from '../image'

export interface Kernel {
  w: number
  h: number
  data: number[]
}

export const kernel = (rows: number[][]): Kernel => ({ w: rows[0].length, h: rows.length, data: rows.flat() })

export const KERNELS = {
  identity: kernel([
    [0, 0, 0],
    [0, 1, 0],
    [0, 0, 0],
  ]),
  box: kernel([
    [1 / 9, 1 / 9, 1 / 9],
    [1 / 9, 1 / 9, 1 / 9],
    [1 / 9, 1 / 9, 1 / 9],
  ]),
  gaussian: kernel([
    [1 / 16, 2 / 16, 1 / 16],
    [2 / 16, 4 / 16, 2 / 16],
    [1 / 16, 2 / 16, 1 / 16],
  ]),
  sharpen: kernel([
    [0, -1, 0],
    [-1, 5, -1],
    [0, -1, 0],
  ]),
  sobelX: kernel([
    [-1, 0, 1],
    [-2, 0, 2],
    [-1, 0, 1],
  ]),
  sobelY: kernel([
    [-1, -2, -1],
    [0, 0, 0],
    [1, 2, 1],
  ]),
  laplacian: kernel([
    [0, 1, 0],
    [1, -4, 1],
    [0, 1, 0],
  ]),
  prewittX: kernel([
    [-1, 0, 1],
    [-1, 0, 1],
    [-1, 0, 1],
  ]),
}

/**
 * Sliding-window weighted sum r_ij = Σ i_kl f_kl (the "convolution" of the slides —
 * strictly a correlation, as in every deep-learning framework). Border: replicate.
 */
export function correlate(g: Gray, k: Kernel): Gray {
  const { w, h } = g
  const out = new Float32Array(w * h)
  const ox = (k.w - 1) >> 1
  const oy = (k.h - 1) >> 1
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let s = 0
      for (let j = 0; j < k.h; j++) {
        const yy = Math.min(h - 1, Math.max(0, y + j - oy))
        for (let i = 0; i < k.w; i++) {
          const xx = Math.min(w - 1, Math.max(0, x + i - ox))
          s += g.data[yy * w + xx] * k.data[j * k.w + i]
        }
      }
      out[y * w + x] = s
    }
  return { w, h, data: out }
}

export function gaussian1D(sigma: number): number[] {
  const r = Math.max(1, Math.ceil(sigma * 3))
  const k: number[] = []
  let s = 0
  for (let i = -r; i <= r; i++) {
    const v = Math.exp(-(i * i) / (2 * sigma * sigma))
    k.push(v)
    s += v
  }
  return k.map((v) => v / s)
}

/** Separable Gaussian blur, replicate border. */
export function gaussianBlur(g: Gray, sigma: number): Gray {
  if (sigma <= 0.01) return { w: g.w, h: g.h, data: new Float32Array(g.data) }
  const k = gaussian1D(sigma)
  const r = (k.length - 1) >> 1
  const { w, h } = g
  const tmp = new Float32Array(w * h)
  const out = new Float32Array(w * h)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let s = 0
      for (let i = -r; i <= r; i++) s += g.data[y * w + Math.min(w - 1, Math.max(0, x + i))] * k[i + r]
      tmp[y * w + x] = s
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let s = 0
      for (let i = -r; i <= r; i++) s += tmp[Math.min(h - 1, Math.max(0, y + i)) * w + x] * k[i + r]
      out[y * w + x] = s
    }
  return { w, h, data: out }
}

export interface Gradient {
  gx: Gray
  gy: Gray
  mag: Gray
  /** radians in (-π, π] */
  ang: Gray
}

export function sobel(g: Gray): Gradient {
  const gx = correlate(g, KERNELS.sobelX)
  const gy = correlate(g, KERNELS.sobelY)
  const n = g.w * g.h
  const mag = new Float32Array(n)
  const ang = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    mag[i] = Math.hypot(gx.data[i], gy.data[i])
    ang[i] = Math.atan2(gy.data[i], gx.data[i])
  }
  return { gx, gy, mag: { w: g.w, h: g.h, data: mag }, ang: { w: g.w, h: g.h, data: ang } }
}

/** Centred difference [-1,0,1] gradients (zero on the 1-px border) — used by HOG. */
export function centredGradient(g: Gray): Gradient {
  const { w, h } = g
  const gx = new Float32Array(w * h)
  const gy = new Float32Array(w * h)
  for (let y = 0; y < h; y++)
    for (let x = 1; x < w - 1; x++) gx[y * w + x] = g.data[y * w + x + 1] - g.data[y * w + x - 1]
  for (let y = 1; y < h - 1; y++) for (let x = 0; x < w; x++) gy[y * w + x] = g.data[(y + 1) * w + x] - g.data[(y - 1) * w + x]
  const mag = new Float32Array(w * h)
  const ang = new Float32Array(w * h)
  for (let i = 0; i < w * h; i++) {
    mag[i] = Math.hypot(gx[i], gy[i])
    ang[i] = Math.atan2(gy[i], gx[i])
  }
  return { gx: { w, h, data: gx }, gy: { w, h, data: gy }, mag: { w, h, data: mag }, ang: { w, h, data: ang } }
}

/** 2×2 (or k×k) pooling with stride k. */
export function pool(g: Gray, k: number, mode: 'max' | 'avg'): Gray {
  const w = Math.floor(g.w / k)
  const h = Math.floor(g.h / k)
  const out = new Float32Array(w * h)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let m = mode === 'max' ? -Infinity : 0
      for (let j = 0; j < k; j++)
        for (let i = 0; i < k; i++) {
          const v = g.data[(y * k + j) * g.w + x * k + i]
          if (mode === 'max') m = Math.max(m, v)
          else m += v
        }
      out[y * w + x] = mode === 'max' ? m : m / (k * k)
    }
  return { w, h, data: out }
}
