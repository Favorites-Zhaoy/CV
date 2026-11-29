/**
 * Selective Search (Uijlings et al. 2013), as described on chp5 p18–p23:
 *  1. initial regions from graph-based segmentation (Felzenszwalb & Huttenlocher 2004)
 *  2. similarities between neighbouring regions: colour (histogram intersection),
 *     size (prefer small) and fill (bounding-box compactness); texture is omitted here
 *  3. hierarchical grouping: repeatedly merge the most similar pair
 *  4. every region ever created contributes its bounding box as a proposal
 */
import type { Box } from './detect'

export function felzenszwalb(rgb: ImageData, k: number, minSize: number, sigma = 0.8): { labels: Int32Array; n: number } {
  const { width: w, height: h } = rgb
  // smooth each channel with a small Gaussian
  const ch = [0, 1, 2].map((c) => {
    const a = new Float32Array(w * h)
    for (let i = 0; i < w * h; i++) a[i] = rgb.data[i * 4 + c]
    return blur(a, w, h, sigma)
  })
  const edges: number[] = []
  const wts: number[] = []
  const add = (i: number, j: number) => {
    edges.push(i, j)
    wts.push(Math.hypot(ch[0][i] - ch[0][j], ch[1][i] - ch[1][j], ch[2][i] - ch[2][j]))
  }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      if (x + 1 < w) add(i, i + 1)
      if (y + 1 < h) add(i, i + w)
      if (x + 1 < w && y + 1 < h) add(i, i + w + 1)
      if (x > 0 && y + 1 < h) add(i, i + w - 1)
    }
  const order = Array.from({ length: wts.length }, (_, i) => i).sort((a, b) => wts[a] - wts[b])
  const parent = new Int32Array(w * h).map((_, i) => i)
  const size = new Int32Array(w * h).fill(1)
  const thr = new Float64Array(w * h).fill(k)
  const find = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]]
      i = parent[i]
    }
    return i
  }
  for (const e of order) {
    const a = find(edges[2 * e])
    const b = find(edges[2 * e + 1])
    if (a === b) continue
    const wt = wts[e]
    if (wt <= thr[a] && wt <= thr[b]) {
      parent[b] = a
      size[a] += size[b]
      thr[a] = wt + k / size[a]
    }
  }
  for (const e of order) {
    const a = find(edges[2 * e])
    const b = find(edges[2 * e + 1])
    if (a !== b && (size[a] < minSize || size[b] < minSize)) {
      parent[b] = a
      size[a] += size[b]
    }
  }
  const map = new Map<number, number>()
  const labels = new Int32Array(w * h)
  for (let i = 0; i < w * h; i++) {
    const r = find(i)
    if (!map.has(r)) map.set(r, map.size)
    labels[i] = map.get(r)!
  }
  return { labels, n: map.size }
}

function blur(a: Float32Array, w: number, h: number, sigma: number) {
  const r = Math.ceil(sigma * 3)
  const k: number[] = []
  let s = 0
  for (let i = -r; i <= r; i++) {
    const v = Math.exp(-(i * i) / (2 * sigma * sigma))
    k.push(v)
    s += v
  }
  const kk = k.map((v) => v / s)
  const t = new Float32Array(w * h)
  const o = new Float32Array(w * h)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let v = 0
      for (let i = -r; i <= r; i++) v += a[y * w + Math.min(w - 1, Math.max(0, x + i))] * kk[i + r]
      t[y * w + x] = v
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let v = 0
      for (let i = -r; i <= r; i++) v += t[Math.min(h - 1, Math.max(0, y + i)) * w + x] * kk[i + r]
      o[y * w + x] = v
    }
  return o
}

const BINS = 25

export interface Region {
  id: number
  size: number
  box: Box
  hist: Float64Array // 3×25, L1-normalised
  nb: Set<number>
  alive: boolean
  children?: [number, number]
  level: number
}

export interface SSState {
  regions: Region[]
  imgArea: number
  merges: { a: number; b: number; to: number; sim: number }[]
  owner: Int32Array // pixel -> current top region id
}

export function ssInit(rgb: ImageData, labels: Int32Array, n: number): SSState {
  const { width: w, height: h } = rgb
  const regions: Region[] = Array.from({ length: n }, (_, id) => ({ id, size: 0, box: [Infinity, Infinity, -Infinity, -Infinity] as Box, hist: new Float64Array(3 * BINS), nb: new Set<number>(), alive: true, level: 0 }))
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      const r = regions[labels[i]]
      r.size++
      r.box = [Math.min(r.box[0], x), Math.min(r.box[1], y), Math.max(r.box[2], x + 1), Math.max(r.box[3], y + 1)]
      for (let c = 0; c < 3; c++) r.hist[c * BINS + Math.min(BINS - 1, Math.floor((rgb.data[i * 4 + c] / 256) * BINS))]++
      if (x + 1 < w && labels[i + 1] !== labels[i]) {
        r.nb.add(labels[i + 1])
        regions[labels[i + 1]].nb.add(labels[i])
      }
      if (y + 1 < h && labels[i + w] !== labels[i]) {
        r.nb.add(labels[i + w])
        regions[labels[i + w]].nb.add(labels[i])
      }
    }
  regions.forEach((r) => {
    const s = r.hist.reduce((a, b) => a + b, 0)
    for (let i = 0; i < r.hist.length; i++) r.hist[i] /= s
  })
  return { regions, imgArea: w * h, merges: [], owner: Int32Array.from(labels) }
}

export function similarity(a: Region, b: Region, imgArea: number) {
  let col = 0
  for (let i = 0; i < a.hist.length; i++) col += Math.min(a.hist[i], b.hist[i])
  col /= 3
  const size = 1 - (a.size + b.size) / imgArea
  const bb = (Math.max(a.box[2], b.box[2]) - Math.min(a.box[0], b.box[0])) * (Math.max(a.box[3], b.box[3]) - Math.min(a.box[1], b.box[1]))
  const fill = 1 - (bb - a.size - b.size) / imgArea
  return { col, size, fill, total: col + size + fill }
}

/** merge the most similar neighbouring pair; returns false when only one region is left */
export function ssStep(s: SSState): boolean {
  let ai = -1
  let bi = -1
  let bs = -Infinity
  for (const r of s.regions) {
    if (!r.alive) continue
    for (const j of r.nb) {
      if (j <= r.id || !s.regions[j].alive) continue
      const v = similarity(r, s.regions[j], s.imgArea).total
      if (v > bs) {
        bs = v
        ai = r.id
        bi = j
      }
    }
  }
  if (ai < 0) return false
  const a = s.regions[ai]
  const b = s.regions[bi]
  const id = s.regions.length
  const hist = new Float64Array(a.hist.length)
  for (let i = 0; i < hist.length; i++) hist[i] = (a.hist[i] * a.size + b.hist[i] * b.size) / (a.size + b.size)
  const nb = new Set<number>()
  a.nb.forEach((x) => x !== bi && s.regions[x].alive && nb.add(x))
  b.nb.forEach((x) => x !== ai && s.regions[x].alive && nb.add(x))
  const r: Region = {
    id,
    size: a.size + b.size,
    box: [Math.min(a.box[0], b.box[0]), Math.min(a.box[1], b.box[1]), Math.max(a.box[2], b.box[2]), Math.max(a.box[3], b.box[3])],
    hist,
    nb,
    alive: true,
    children: [ai, bi],
    level: Math.max(a.level, b.level) + 1,
  }
  a.alive = false
  b.alive = false
  nb.forEach((x) => {
    s.regions[x].nb.delete(ai)
    s.regions[x].nb.delete(bi)
    s.regions[x].nb.add(id)
  })
  s.regions.push(r)
  s.merges.push({ a: ai, b: bi, to: id, sim: bs })
  for (let i = 0; i < s.owner.length; i++) if (s.owner[i] === ai || s.owner[i] === bi) s.owner[i] = id
  return true
}
