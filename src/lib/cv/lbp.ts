import type { Gray } from '../image'

/** Neighbour offsets, clockwise from the top-left, bit p = 0..7. */
export const LBP_OFFSETS: [number, number][] = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
]

/** Number of 0/1 transitions in the circular 8-bit pattern. */
export function transitions(code: number): number {
  let t = 0
  for (let p = 0; p < 8; p++) {
    const a = (code >> p) & 1
    const b = (code >> ((p + 1) % 8)) & 1
    if (a !== b) t++
  }
  return t
}

/** 256 -> 59 bins: the 58 uniform patterns (≤2 transitions) keep their own bin, all others share bin 58. */
export const UNIFORM_MAP: Int32Array = (() => {
  const m = new Int32Array(256)
  let k = 0
  for (let c = 0; c < 256; c++) m[c] = transitions(c) <= 2 ? k++ : -1
  for (let c = 0; c < 256; c++) if (m[c] < 0) m[c] = 58
  return m
})()

export const UNIFORM_CODES: number[] = Array.from({ length: 256 }, (_, c) => c).filter((c) => transitions(c) <= 2)

/** LBP code of pixel (x,y) with s(g_p − g_c) = 1 if g_p ≥ g_c. */
export function lbpAt(g: Gray, x: number, y: number): { code: number; bits: number[]; neigh: number[] } {
  const c = g.data[y * g.w + x]
  let code = 0
  const bits: number[] = []
  const neigh: number[] = []
  LBP_OFFSETS.forEach(([dx, dy], p) => {
    const xx = Math.min(g.w - 1, Math.max(0, x + dx))
    const yy = Math.min(g.h - 1, Math.max(0, y + dy))
    const v = g.data[yy * g.w + xx]
    neigh.push(v)
    const b = v >= c ? 1 : 0
    bits.push(b)
    code |= b << p
  })
  return { code, bits, neigh }
}

export function lbpImage(g: Gray): Uint8Array {
  const out = new Uint8Array(g.w * g.h)
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) out[y * g.w + x] = lbpAt(g, x, y).code
  return out
}

/** 59-bin uniform-LBP histogram of a rectangular region of an LBP code image. */
export function lbpHist(codes: Uint8Array, w: number, x0: number, y0: number, x1: number, y1: number): number[] {
  const h = new Array(59).fill(0)
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) h[UNIFORM_MAP[codes[y * w + x]]]++
  return h
}

export function chiSquare(a: number[], b: number[]): number {
  let s = 0
  for (let i = 0; i < a.length; i++) {
    const d = a[i] + b[i]
    if (d > 0) s += ((a[i] - b[i]) * (a[i] - b[i])) / d
  }
  return s
}
