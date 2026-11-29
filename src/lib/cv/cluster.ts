import { rgb2lab } from './color'

/* ------------------------------------------------------------------ K-Means */
export interface KMState {
  k: number
  dim: number
  centers: Float64Array // k*dim
  labels: Int32Array
  iter: number
  objective: number[]
  moved: number
}

/** features: n*dim, row-major */
export function kmeansInit(features: Float32Array, dim: number, k: number, rnd: () => number): KMState {
  const n = features.length / dim
  // step 1 of the slides: pick K samples at random as initial centres
  const centers = new Float64Array(k * dim)
  const used = new Set<number>()
  for (let c = 0; c < k; c++) {
    let i = Math.floor(rnd() * n)
    while (used.has(i)) i = Math.floor(rnd() * n)
    used.add(i)
    for (let d = 0; d < dim; d++) centers[c * dim + d] = features[i * dim + d]
  }
  return { k, dim, centers, labels: new Int32Array(n).fill(-1), iter: 0, objective: [], moved: n }
}

/** one assign + update round */
export function kmeansStep(features: Float32Array, s: KMState): KMState {
  const { k, dim } = s
  const n = features.length / dim
  const labels = new Int32Array(n)
  let J = 0
  let moved = 0
  for (let i = 0; i < n; i++) {
    let best = 0
    let bd = Infinity
    for (let c = 0; c < k; c++) {
      let d2 = 0
      for (let d = 0; d < dim; d++) {
        const t = features[i * dim + d] - s.centers[c * dim + d]
        d2 += t * t
      }
      if (d2 < bd) {
        bd = d2
        best = c
      }
    }
    labels[i] = best
    J += bd
    if (best !== s.labels[i]) moved++
  }
  const sums = new Float64Array(k * dim)
  const cnt = new Float64Array(k)
  for (let i = 0; i < n; i++) {
    const c = labels[i]
    cnt[c]++
    for (let d = 0; d < dim; d++) sums[c * dim + d] += features[i * dim + d]
  }
  const centers = new Float64Array(s.centers)
  for (let c = 0; c < k; c++) if (cnt[c] > 0) for (let d = 0; d < dim; d++) centers[c * dim + d] = sums[c * dim + d] / cnt[c]
  return { ...s, centers, labels, iter: s.iter + 1, objective: [...s.objective, J / n], moved }
}

/** pixels whose 4 neighbours all carry a different label ("离散的点") */
export function isolatedCount(labels: Int32Array, w: number, h: number) {
  let n = 0
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x
      const l = labels[i]
      if (labels[i - 1] !== l && labels[i + 1] !== l && labels[i - w] !== l && labels[i + w] !== l) n++
    }
  return n
}

/* ------------------------------------------------------------------ SLIC */
export interface SlicState {
  w: number
  h: number
  S: number
  m: number
  centers: Float64Array // per centre: L a b x y
  labels: Int32Array
  dist: Float64Array
  iter: number
  residual: number[]
}

export function labImage(id: ImageData): Float32Array {
  const n = id.width * id.height
  const out = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    const [L, a, b] = rgb2lab(id.data[i * 4], id.data[i * 4 + 1], id.data[i * 4 + 2])
    out[i * 3] = L
    out[i * 3 + 1] = a
    out[i * 3 + 2] = b
  }
  return out
}

export function slicInit(lab: Float32Array, w: number, h: number, K: number, m: number): SlicState {
  const S = Math.sqrt((w * h) / K)
  const cs: number[] = []
  const grad = (x: number, y: number) => {
    const g = (xx: number, yy: number, c: number) => lab[(Math.min(h - 1, Math.max(0, yy)) * w + Math.min(w - 1, Math.max(0, xx))) * 3 + c]
    let s = 0
    for (let c = 0; c < 3; c++) s += (g(x + 1, y, c) - g(x - 1, y, c)) ** 2 + (g(x, y + 1, c) - g(x, y - 1, c)) ** 2
    return s
  }
  for (let y = S / 2; y < h; y += S)
    for (let x = S / 2; x < w; x += S) {
      // step 3: move the seed to the lowest-gradient position in its 3×3 neighbourhood
      let bx = Math.round(x)
      let by = Math.round(y)
      let bg = Infinity
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const xx = Math.round(x) + dx
          const yy = Math.round(y) + dy
          if (xx < 1 || yy < 1 || xx >= w - 1 || yy >= h - 1) continue
          const gv = grad(xx, yy)
          if (gv < bg) {
            bg = gv
            bx = xx
            by = yy
          }
        }
      const i = (by * w + bx) * 3
      cs.push(lab[i], lab[i + 1], lab[i + 2], bx, by)
    }
  return { w, h, S, m, centers: new Float64Array(cs), labels: new Int32Array(w * h).fill(-1), dist: new Float64Array(w * h).fill(Infinity), iter: 0, residual: [] }
}

/** one SLIC iteration: local 2S×2S assignment, then centre update */
export function slicStep(lab: Float32Array, s: SlicState): SlicState {
  const { w, h, S, m } = s
  const nc = s.centers.length / 5
  const labels = new Int32Array(w * h).fill(-1)
  const dist = new Float64Array(w * h).fill(Infinity)
  for (let c = 0; c < nc; c++) {
    const [L, A, B, cx, cy] = s.centers.subarray(c * 5, c * 5 + 5)
    const x0 = Math.max(0, Math.floor(cx - S))
    const x1 = Math.min(w, Math.ceil(cx + S))
    const y0 = Math.max(0, Math.floor(cy - S))
    const y1 = Math.min(h, Math.ceil(cy + S))
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++) {
        const i = y * w + x
        const dc2 = (lab[i * 3] - L) ** 2 + (lab[i * 3 + 1] - A) ** 2 + (lab[i * 3 + 2] - B) ** 2
        const ds2 = (x - cx) ** 2 + (y - cy) ** 2
        const D = dc2 / (m * m) + ds2 / (S * S)
        if (D < dist[i]) {
          dist[i] = D
          labels[i] = c
        }
      }
  }
  const acc = new Float64Array(nc * 6)
  for (let i = 0; i < w * h; i++) {
    const c = labels[i]
    if (c < 0) continue
    acc[c * 6] += lab[i * 3]
    acc[c * 6 + 1] += lab[i * 3 + 1]
    acc[c * 6 + 2] += lab[i * 3 + 2]
    acc[c * 6 + 3] += i % w
    acc[c * 6 + 4] += Math.floor(i / w)
    acc[c * 6 + 5]++
  }
  const centers = new Float64Array(s.centers)
  let E = 0
  for (let c = 0; c < nc; c++) {
    const n = acc[c * 6 + 5]
    if (!n) continue
    const nx = acc[c * 6 + 3] / n
    const ny = acc[c * 6 + 4] / n
    E += Math.hypot(nx - centers[c * 5 + 3], ny - centers[c * 5 + 4])
    for (let d = 0; d < 5; d++) centers[c * 5 + d] = acc[c * 6 + d] / n
  }
  return { ...s, centers, labels, dist, iter: s.iter + 1, residual: [...s.residual, E / nc] }
}

/* ------------------------------------------------------------------ Mean Shift */
/** flat-kernel mean shift of point p over pts (n×dim), returns trajectory */
export function meanShiftPath(pts: Float32Array, dim: number, start: number[], h: number, maxIter = 40): number[][] {
  const n = pts.length / dim
  const path = [start.slice()]
  let x = start.slice()
  for (let it = 0; it < maxIter; it++) {
    const sum = new Array(dim).fill(0)
    let cnt = 0
    for (let i = 0; i < n; i++) {
      let d2 = 0
      for (let d = 0; d < dim; d++) d2 += (pts[i * dim + d] - x[d]) ** 2
      if (d2 <= h * h) {
        cnt++
        for (let d = 0; d < dim; d++) sum[d] += pts[i * dim + d]
      }
    }
    if (!cnt) break
    const nx = sum.map((v) => v / cnt)
    const shift = Math.hypot(...nx.map((v, d) => v - x[d]))
    x = nx
    path.push(x.slice())
    if (shift < 1e-3 * h) break
  }
  return path
}

/** run mean shift from every point; merge modes closer than h/2 */
export function meanShiftCluster(pts: Float32Array, dim: number, h: number) {
  const n = pts.length / dim
  const modes: number[][] = []
  const labels = new Int32Array(n)
  for (let i = 0; i < n; i++) {
    const p = meanShiftPath(pts, dim, Array.from(pts.subarray(i * dim, i * dim + dim)), h, 30)
    const end = p[p.length - 1]
    let found = -1
    for (let k = 0; k < modes.length; k++)
      if (Math.hypot(...modes[k].map((v, d) => v - end[d])) < h / 2) {
        found = k
        break
      }
    if (found < 0) {
      modes.push(end)
      found = modes.length - 1
    }
    labels[i] = found
  }
  return { modes, labels }
}
