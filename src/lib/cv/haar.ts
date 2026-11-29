/**
 * Viola-Jones evaluation compatible with OpenCV's HaarEvaluator for the
 * (old-format) haarcascade_frontalface_default.xml exported to JSON.
 *   feature value = Σ wᵢ·sum(rectᵢ) / nf,  nf = sqrt(A·Σx² − (Σx)²) over the window shrunk by 1 px
 *   stump: value < t ? left : right;   stage passes if Σ leaves ≥ stage threshold
 */
export interface Cascade {
  size: [number, number]
  features: [number, number, number, number, number][][]
  stages: { t: number; w: [number, number, number, number][] }[]
}

export interface Integral {
  w: number
  h: number
  s: Float64Array // (w+1)*(h+1)
  sq: Float64Array
}

export function integral(gray: Uint8ClampedArray | Float32Array, w: number, h: number): Integral {
  const W = w + 1
  const s = new Float64Array(W * (h + 1))
  const sq = new Float64Array(W * (h + 1))
  for (let y = 0; y < h; y++) {
    let row = 0
    let rowq = 0
    for (let x = 0; x < w; x++) {
      const v = gray[y * w + x]
      row += v
      rowq += v * v
      s[(y + 1) * W + x + 1] = s[y * W + x + 1] + row
      sq[(y + 1) * W + x + 1] = sq[y * W + x + 1] + rowq
    }
  }
  return { w, h, s, sq }
}

/** sum of the rectangle [x, x+w) × [y, y+h) with four look-ups */
export function rectSum(ii: Integral, x: number, y: number, w: number, h: number, arr: Float64Array = ii.s) {
  const W = ii.w + 1
  return arr[(y + h) * W + x + w] - arr[y * W + x + w] - arr[(y + h) * W + x] + arr[y * W + x]
}

export interface WindowResult {
  /** index of the stage that rejected the window, or stages.length if accepted */
  stage: number
}

export function evalWindow(c: Cascade, ii: Integral, x: number, y: number): number {
  const [ww, wh] = c.size
  const A = (ww - 2) * (wh - 2)
  const sum = rectSum(ii, x + 1, y + 1, ww - 2, wh - 2)
  const sq = rectSum(ii, x + 1, y + 1, ww - 2, wh - 2, ii.sq)
  let nf = A * sq - sum * sum
  nf = nf > 0 ? Math.sqrt(nf) : 1
  for (let s = 0; s < c.stages.length; s++) {
    const st = c.stages[s]
    let acc = 0
    for (const [fi, thr, l, r] of st.w) {
      const f = c.features[fi]
      let v = 0
      for (const [rx, ry, rw, rh, wt] of f) v += wt * rectSum(ii, x + rx, y + ry, rw, rh)
      acc += v < thr * nf ? l : r
    }
    if (acc < st.t) return s
  }
  return c.stages.length
}

export interface DetectStats {
  windows: number
  rejectedAt: number[] // count of windows rejected by each stage
  raw: [number, number, number, number][] // x, y, w, h in original image coords
  scales: number
}

function resizeGray(g: Float32Array, w: number, h: number, nw: number, nh: number): Float32Array {
  // area-average downscaling (like cv::resize INTER_LINEAR for factors close to 1)
  const out = new Float32Array(nw * nh)
  const sx = w / nw
  const sy = h / nh
  for (let y = 0; y < nh; y++)
    for (let x = 0; x < nw; x++) {
      const fx = (x + 0.5) * sx - 0.5
      const fy = (y + 0.5) * sy - 0.5
      const x0 = Math.max(0, Math.min(w - 1, Math.floor(fx)))
      const y0 = Math.max(0, Math.min(h - 1, Math.floor(fy)))
      const x1 = Math.min(w - 1, x0 + 1)
      const y1 = Math.min(h - 1, y0 + 1)
      const ax = Math.min(1, Math.max(0, fx - x0))
      const ay = Math.min(1, Math.max(0, fy - y0))
      out[y * nw + x] = (g[y0 * w + x0] * (1 - ax) + g[y0 * w + x1] * ax) * (1 - ay) + (g[y1 * w + x0] * (1 - ax) + g[y1 * w + x1] * ax) * ay
    }
  for (let i = 0; i < out.length; i++) out[i] = Math.round(out[i])
  return out
}

/** detectMultiScale: shrink the image by `factor` each level and slide the 24×24 window */
export function detectMultiScale(c: Cascade, gray: Float32Array, w: number, h: number, factor = 1.1, minSize = 24): DetectStats {
  const [ww, wh] = c.size
  const rejectedAt = new Array(c.stages.length).fill(0)
  const raw: [number, number, number, number][] = []
  let windows = 0
  let scales = 0
  for (let scale = 1; ; scale *= factor) {
    const sw = Math.round(w / scale)
    const sh = Math.round(h / scale)
    if (sw < ww || sh < wh) break
    if (ww * scale < minSize) continue
    scales++
    const g = scale === 1 ? gray : resizeGray(gray, w, h, sw, sh)
    const ii = integral(g, sw, sh)
    const step = scale > 2 ? 1 : 2
    for (let y = 0; y + wh < sh; y += step)
      for (let x = 0; x + ww < sw; x += step) {
        windows++
        const s = evalWindow(c, ii, x, y)
        if (s < c.stages.length) rejectedAt[s]++
        else raw.push([Math.round(x * scale), Math.round(y * scale), Math.round(ww * scale), Math.round(wh * scale)])
      }
  }
  return { windows, rejectedAt, raw, scales }
}

/** cv::groupRectangles (eps = 0.2): cluster similar rectangles, keep clusters with > minNeighbors members */
export function groupRectangles(rects: [number, number, number, number][], minNeighbors: number, eps = 0.2) {
  const n = rects.length
  const parent = Array.from({ length: n }, (_, i) => i)
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])))
  const similar = (a: number[], b: number[]) => {
    const d = eps * 0.5 * (Math.min(a[2], b[2]) + Math.min(a[3], b[3]))
    return Math.abs(a[0] - b[0]) <= d && Math.abs(a[1] - b[1]) <= d && Math.abs(a[0] + a[2] - b[0] - b[2]) <= d && Math.abs(a[1] + a[3] - b[1] - b[3]) <= d
  }
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (similar(rects[i], rects[j])) parent[find(i)] = find(j)
  const groups = new Map<number, number[]>()
  rects.forEach((_, i) => {
    const r = find(i)
    if (!groups.has(r)) groups.set(r, [])
    groups.get(r)!.push(i)
  })
  const out: { box: [number, number, number, number]; n: number }[] = []
  groups.forEach((idx) => {
    if (idx.length <= minNeighbors) return
    const avg = [0, 0, 0, 0]
    idx.forEach((i) => rects[i].forEach((v, k) => (avg[k] += v)))
    out.push({ box: avg.map((v) => Math.round(v / idx.length)) as [number, number, number, number], n: idx.length })
  })
  // drop small rectangles that sit inside a bigger, better supported one
  return out.filter((a) =>
    !out.some((b) => {
      if (a === b) return false
      const dx = Math.round(b.box[2] * eps)
      const dy = Math.round(b.box[3] * eps)
      return b.n > Math.max(3, a.n) && a.box[0] >= b.box[0] - dx && a.box[1] >= b.box[1] - dy && a.box[0] + a.box[2] <= b.box[0] + b.box[2] + dx && a.box[1] + a.box[3] <= b.box[1] + b.box[3] + dy
    }),
  )
}
