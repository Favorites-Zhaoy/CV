import type { Gray } from '../image'

/** RoI in feature-map coordinates (already divided by the stride) */
export interface FRoI {
  x1: number
  y1: number
  x2: number
  y2: number
}

export interface PoolCell {
  /** bin extent in feature coordinates */
  x1: number
  y1: number
  x2: number
  y2: number
  value: number
  /** sample points used (RoIAlign) */
  samples?: [number, number][]
}

/**
 * RoIPool (Fast R-CNN): quantise the RoI to integer feature cells (round), split into
 * k×k bins whose borders are quantised again (floor / ceil), take the max in each bin.
 */
export function roiPool(f: Gray, r: FRoI, k: number): { quantised: FRoI; cells: PoolCell[] } {
  const q = { x1: Math.round(r.x1), y1: Math.round(r.y1), x2: Math.round(r.x2), y2: Math.round(r.y2) }
  const rw = Math.max(q.x2 - q.x1 + 1, 1)
  const rh = Math.max(q.y2 - q.y1 + 1, 1)
  const cells: PoolCell[] = []
  for (let by = 0; by < k; by++)
    for (let bx = 0; bx < k; bx++) {
      const x1 = Math.min(f.w, Math.max(0, q.x1 + Math.floor((bx * rw) / k)))
      const x2 = Math.min(f.w, Math.max(0, q.x1 + Math.ceil(((bx + 1) * rw) / k)))
      const y1 = Math.min(f.h, Math.max(0, q.y1 + Math.floor((by * rh) / k)))
      const y2 = Math.min(f.h, Math.max(0, q.y1 + Math.ceil(((by + 1) * rh) / k)))
      let m = 0
      let any = false
      for (let y = y1; y < y2; y++)
        for (let x = x1; x < x2; x++) {
          const v = f.data[y * f.w + x]
          if (!any || v > m) m = v
          any = true
        }
      cells.push({ x1, y1, x2, y2, value: any ? m : 0 })
    }
  return { quantised: q, cells }
}

function bilinear(f: Gray, x: number, y: number) {
  if (y < -1 || y > f.h || x < -1 || x > f.w) return 0
  x = Math.max(0, x)
  y = Math.max(0, y)
  const x0 = Math.min(f.w - 1, Math.floor(x))
  const y0 = Math.min(f.h - 1, Math.floor(y))
  const x1 = Math.min(f.w - 1, x0 + 1)
  const y1 = Math.min(f.h - 1, y0 + 1)
  const lx = x - x0
  const ly = y - y0
  return f.data[y0 * f.w + x0] * (1 - lx) * (1 - ly) + f.data[y0 * f.w + x1] * lx * (1 - ly) + f.data[y1 * f.w + x0] * (1 - lx) * ly + f.data[y1 * f.w + x1] * lx * ly
}

/**
 * RoIAlign (Mask R-CNN): no quantisation. Each of the k×k bins gets s×s regularly
 * spaced sample points whose values are bilinearly interpolated, then averaged.
 * Feature value at integer index i is taken to sit at continuous coordinate i + 0.5.
 */
export function roiAlign(f: Gray, r: FRoI, k: number, s = 2): PoolCell[] {
  const bw = (r.x2 - r.x1) / k
  const bh = (r.y2 - r.y1) / k
  const cells: PoolCell[] = []
  for (let by = 0; by < k; by++)
    for (let bx = 0; bx < k; bx++) {
      const samples: [number, number][] = []
      let acc = 0
      for (let iy = 0; iy < s; iy++)
        for (let ix = 0; ix < s; ix++) {
          const x = r.x1 + bx * bw + ((ix + 0.5) * bw) / s
          const y = r.y1 + by * bh + ((iy + 0.5) * bh) / s
          samples.push([x, y])
          acc += bilinear(f, x - 0.5, y - 0.5)
        }
      cells.push({ x1: r.x1 + bx * bw, y1: r.y1 + by * bh, x2: r.x1 + (bx + 1) * bw, y2: r.y1 + (by + 1) * bh, value: acc / (s * s), samples })
    }
  return cells
}
