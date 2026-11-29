import type { Gray } from '../image'
import { gaussianBlur } from './filters'

/** mean/variance normalisation to (m0, v0) — Hong et al. 1998 */
export function normalise(g: Gray, m0 = 100, v0 = 100): Gray {
  let m = 0
  for (const v of g.data) m += v
  m /= g.data.length
  let s = 0
  for (const v of g.data) s += (v - m) ** 2
  s /= g.data.length
  const out = new Float32Array(g.data.length)
  for (let i = 0; i < out.length; i++) {
    const d = Math.sqrt((v0 * (g.data[i] - m) ** 2) / (s || 1))
    out[i] = g.data[i] > m ? m0 + d : m0 - d
  }
  return { w: g.w, h: g.h, data: out }
}

/** foreground mask from block standard deviation */
export function segment(g: Gray, block: number, ratio: number): Uint8Array {
  const { w, h } = g
  let gm = 0
  for (const v of g.data) gm += v
  gm /= g.data.length
  let gs = 0
  for (const v of g.data) gs += (v - gm) ** 2
  gs = Math.sqrt(gs / g.data.length)
  const mask = new Uint8Array(w * h)
  for (let by = 0; by < h; by += block)
    for (let bx = 0; bx < w; bx += block) {
      let m = 0
      let n = 0
      for (let y = by; y < Math.min(h, by + block); y++) for (let x = bx; x < Math.min(w, bx + block); x++) (m += g.data[y * w + x]), n++
      m /= n
      let s = 0
      for (let y = by; y < Math.min(h, by + block); y++) for (let x = bx; x < Math.min(w, bx + block); x++) s += (g.data[y * w + x] - m) ** 2
      const fg = Math.sqrt(s / n) > ratio * gs ? 1 : 0
      for (let y = by; y < Math.min(h, by + block); y++) for (let x = bx; x < Math.min(w, bx + block); x++) mask[y * w + x] = fg
    }
  // close small holes / remove specks with a block-level majority filter
  return mask
}

/**
 * Ridge orientation field (least-squares gradient method), smoothed as a vector field.
 * Returns per-pixel ridge direction in radians, in [0, π).
 */
export function orientation(g: Gray, block: number): Float32Array {
  const { w, h } = g
  const gx = new Float32Array(w * h)
  const gy = new Float32Array(w * h)
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x
      gx[i] = (g.data[i - w + 1] + 2 * g.data[i + 1] + g.data[i + w + 1] - g.data[i - w - 1] - 2 * g.data[i - 1] - g.data[i + w - 1]) / 8
      gy[i] = (g.data[i + w - 1] + 2 * g.data[i + w] + g.data[i + w + 1] - g.data[i - w - 1] - 2 * g.data[i - w] - g.data[i - w + 1]) / 8
    }
  const vx = new Float32Array(w * h)
  const vy = new Float32Array(w * h)
  for (let i = 0; i < w * h; i++) {
    vx[i] = 2 * gx[i] * gy[i]
    vy[i] = gx[i] * gx[i] - gy[i] * gy[i]
  }
  const sig = block / 3
  const VX = gaussianBlur({ w, h, data: vx }, sig).data
  const VY = gaussianBlur({ w, h, data: vy }, sig).data
  // doubled-angle vector, smoothed again
  const c2 = new Float32Array(w * h)
  const s2 = new Float32Array(w * h)
  for (let i = 0; i < w * h; i++) {
    const t = 0.5 * Math.atan2(VX[i], VY[i])
    c2[i] = Math.cos(2 * t)
    s2[i] = Math.sin(2 * t)
  }
  const C = gaussianBlur({ w, h, data: c2 }, sig).data
  const S = gaussianBlur({ w, h, data: s2 }, sig).data
  const out = new Float32Array(w * h)
  for (let i = 0; i < w * h; i++) {
    // gradient direction + 90° = ridge direction
    let t = 0.5 * Math.atan2(S[i], C[i]) + Math.PI / 2
    t = ((t % Math.PI) + Math.PI) % Math.PI
    out[i] = t
  }
  return out
}

/** ridge wavelength per block from the x-signature along the ridge normal; median over the image */
export function ridgeWavelength(g: Gray, theta: Float32Array, mask: Uint8Array, block = 32): number {
  const { w, h } = g
  const ws: number[] = []
  for (let by = 0; by + block <= h; by += block / 2)
    for (let bx = 0; bx + block <= w; bx += block / 2) {
      const cy = by + block / 2
      const cx = bx + block / 2
      const i = Math.round(cy) * w + Math.round(cx)
      if (!mask[i]) continue
      const t = theta[i]
      // sample along the normal of the ridge direction
      const nx = Math.cos(t + Math.PI / 2)
      const ny = Math.sin(t + Math.PI / 2)
      const sig: number[] = []
      for (let k = -block / 2; k < block / 2; k++) {
        let s = 0
        let c = 0
        for (let d = -6; d <= 6; d++) {
          const x = Math.round(cx + k * nx + d * Math.cos(t))
          const y = Math.round(cy + k * ny + d * Math.sin(t))
          if (x < 0 || y < 0 || x >= w || y >= h) continue
          s += g.data[y * w + x]
          c++
        }
        sig.push(c ? s / c : 0)
      }
      const peaks: number[] = []
      for (let k = 1; k < sig.length - 1; k++) if (sig[k] > sig[k - 1] && sig[k] >= sig[k + 1]) peaks.push(k)
      if (peaks.length >= 2) {
        const wl = (peaks[peaks.length - 1] - peaks[0]) / (peaks.length - 1)
        if (wl >= 4 && wl <= 16) ws.push(wl)
      }
    }
  ws.sort((a, b) => a - b)
  return ws.length ? ws[Math.floor(ws.length / 2)] : 9
}

/** oriented even-symmetric Gabor filtering (bank of 16 orientations, one frequency) */
export function gaborEnhance(g: Gray, theta: Float32Array, mask: Uint8Array, wavelength: number, sigma = 4): Gray {
  const { w, h } = g
  const f = 1 / wavelength
  const R = Math.ceil(sigma * 2.5)
  const K = 2 * R + 1
  const NO = 16
  const bank: Float32Array[] = []
  for (let o = 0; o < NO; o++) {
    const t = (o * Math.PI) / NO
    const k = new Float32Array(K * K)
    for (let y = -R; y <= R; y++)
      for (let x = -R; x <= R; x++) {
        // x_θ along the ridge normal, y_θ along the ridge
        const xn = -x * Math.sin(t) + y * Math.cos(t)
        const yr = x * Math.cos(t) + y * Math.sin(t)
        k[(y + R) * K + x + R] = Math.exp(-0.5 * (xn * xn + yr * yr) / (sigma * sigma)) * Math.cos(2 * Math.PI * f * xn)
      }
    bank.push(k)
  }
  const out = new Float32Array(w * h)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      if (!mask[i]) continue
      const k = bank[Math.round((theta[i] / Math.PI) * NO) % NO]
      let s = 0
      for (let dy = -R; dy <= R; dy++) {
        const yy = Math.min(h - 1, Math.max(0, y + dy))
        for (let dx = -R; dx <= R; dx++) {
          const xx = Math.min(w - 1, Math.max(0, x + dx))
          s += (g.data[yy * w + xx] - 100) * k[(dy + R) * K + dx + R]
        }
      }
      out[i] = s
    }
  return { w, h, data: out }
}

/** Zhang–Suen thinning of a binary image (1 = ridge) */
export function thin(bin: Uint8Array, w: number, h: number): Uint8Array {
  const img = Uint8Array.from(bin)
  const P = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : img[y * w + x])
  let changed = true
  while (changed) {
    changed = false
    for (const pass of [0, 1]) {
      const del: number[] = []
      for (let y = 1; y < h - 1; y++)
        for (let x = 1; x < w - 1; x++) {
          if (!img[y * w + x]) continue
          const p = [P(x, y - 1), P(x + 1, y - 1), P(x + 1, y), P(x + 1, y + 1), P(x, y + 1), P(x - 1, y + 1), P(x - 1, y), P(x - 1, y - 1)]
          const B = p.reduce((a, b) => a + b, 0)
          if (B < 2 || B > 6) continue
          let A = 0
          for (let k = 0; k < 8; k++) if (p[k] === 0 && p[(k + 1) % 8] === 1) A++
          if (A !== 1) continue
          if (pass === 0 ? p[0] * p[2] * p[4] === 0 && p[2] * p[4] * p[6] === 0 : p[0] * p[2] * p[6] === 0 && p[0] * p[4] * p[6] === 0) del.push(y * w + x)
        }
      for (const i of del) img[i] = 0
      if (del.length) changed = true
    }
  }
  return img
}

export interface Minutia {
  x: number
  y: number
  type: 'ending' | 'bifurcation'
}

/** crossing number on the skeleton; drop points near the mask border and too-close pairs */
export function minutiae(skel: Uint8Array, mask: Uint8Array, w: number, h: number, border = 12): Minutia[] {
  // distance-to-background (Chebyshev) to reject border artefacts
  const inside = (x: number, y: number) => {
    for (let d = 0; d <= border; d += 4)
      for (const [dx, dy] of [
        [d, 0],
        [-d, 0],
        [0, d],
        [0, -d],
      ]) {
        const xx = x + dx
        const yy = y + dy
        if (xx < 0 || yy < 0 || xx >= w || yy >= h || !mask[yy * w + xx]) return false
      }
    return true
  }
  const found: Minutia[] = []
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      if (!skel[y * w + x]) continue
      const p = [skel[(y - 1) * w + x], skel[(y - 1) * w + x + 1], skel[y * w + x + 1], skel[(y + 1) * w + x + 1], skel[(y + 1) * w + x], skel[(y + 1) * w + x - 1], skel[y * w + x - 1], skel[(y - 1) * w + x - 1]]
      let cn = 0
      for (let k = 0; k < 8; k++) cn += Math.abs(p[k] - p[(k + 1) % 8])
      cn /= 2
      if ((cn === 1 || cn === 3) && inside(x, y)) found.push({ x, y, type: cn === 1 ? 'ending' : 'bifurcation' })
    }
  // remove spurious clusters (short spurs, broken ridges): any two minutiae closer than 6 px
  const keep = found.filter((m, i) => !found.some((o, j) => j !== i && Math.hypot(o.x - m.x, o.y - m.y) < 6))
  return keep
}
