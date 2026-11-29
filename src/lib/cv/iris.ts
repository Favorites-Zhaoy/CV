/**
 * Port of scripts/iris_lib.py (normalise → mask → equalise → Gabor phase code →
 * weighted Hamming distance). Constants must stay identical to the Python side.
 */
export const NR = 32
export const NT = 256
const STEP_R = 2
const STEP_T = 2
const FREQS = [1 / 16, 1 / 8]
const THETAS = [0, Math.PI / 4, (3 * Math.PI) / 4]
const KS = 15
const HALF = 7
export const REGIONS = 8
export const SHIFTS = 8
export const GRID: [number, number] = [NR / STEP_R, NT / STEP_T] // 16 × 128
export const NBITS = 2 * THETAS.length

export interface Circle {
  x: number
  y: number
  r: number
}

/** I(x(r,θ), y(r,θ)) → I(r,θ), θ counter-clockwise with image y pointing down */
export function rubberSheet(gray: Float32Array, w: number, h: number, pupil: Circle, iris: Circle): Float32Array {
  const out = new Float32Array(NR * NT)
  for (let i = 0; i < NR; i++) {
    const r = (i + 0.5) / NR
    for (let k = 0; k < NT; k++) {
      const th = (k * 2 * Math.PI) / NT
      const xp = pupil.x + pupil.r * Math.cos(th)
      const yp = pupil.y - pupil.r * Math.sin(th)
      const xi = iris.x + iris.r * Math.cos(th)
      const yi = iris.y - iris.r * Math.sin(th)
      let X = (1 - r) * xp + r * xi
      let Y = (1 - r) * yp + r * yi
      X = Math.min(Math.max(X, 0), w - 1.001)
      Y = Math.min(Math.max(Y, 0), h - 1.001)
      const x0 = Math.floor(X)
      const y0 = Math.floor(Y)
      const fx = X - x0
      const fy = Y - y0
      const a = gray[y0 * w + x0] * (1 - fx) + gray[y0 * w + x0 + 1] * fx
      const b = gray[(y0 + 1) * w + x0] * (1 - fx) + gray[(y0 + 1) * w + x0 + 1] * fx
      out[i * NT + k] = a * (1 - fy) + b * fy
    }
  }
  return out
}

export function noiseMask(strip: Float32Array): Uint8Array {
  const m = new Uint8Array(NR * NT).fill(1)
  for (let i = 0; i < NR; i++) {
    const rr = (i + 0.5) / NR
    for (let k = 0; k < NT; k++) {
      const v = strip[i * NT + k]
      const deg = (k * 360) / NT
      if (v < 45 || v > 225) m[i * NT + k] = 0
      if (rr > 0.35 && deg > 50 && deg < 130) m[i * NT + k] = 0
      if (rr > 0.6 && deg > 240 && deg < 300) m[i * NT + k] = 0
    }
  }
  return m
}

/** histogram equalisation computed on unmasked pixels (uint8 truncation as numpy astype) */
export function equalise(strip: Float32Array, mask: Uint8Array): Float32Array {
  const v = new Uint8Array(strip.length)
  for (let i = 0; i < strip.length; i++) v[i] = Math.trunc(Math.min(255, Math.max(0, strip[i])))
  const hist = new Float64Array(256)
  let vmin = 256
  let n = 0
  for (let i = 0; i < v.length; i++)
    if (mask[i]) {
      hist[v[i]]++
      vmin = Math.min(vmin, v[i])
      n++
    }
  if (n < 10) return Float32Array.from(strip)
  const cdf = new Float64Array(256)
  let acc = 0
  for (let i = 0; i < 256; i++) cdf[i] = acc += hist[i]
  const base = cdf[vmin]
  const den = Math.max(1, cdf[255] - base)
  const lut = new Float32Array(256)
  for (let i = 0; i < 256; i++) lut[i] = Math.min(1, Math.max(0, (cdf[i] - base) / den)) * 255
  const out = new Float32Array(v.length)
  for (let i = 0; i < v.length; i++) out[i] = lut[v[i]]
  return out
}

function kernel(f: number, theta: number): [Float32Array, Float32Array] {
  const n = KS * KS
  const re = new Float64Array(n)
  const im = new Float64Array(n)
  const env = new Float64Array(n)
  const sigma = Math.min(0.56 / f, HALF / 1.5)
  let em = 0
  let rm = 0
  for (let y = -HALF; y <= HALF; y++)
    for (let x = -HALF; x <= HALF; x++) {
      const i = (y + HALF) * KS + x + HALF
      env[i] = Math.exp(-(x * x + y * y) / (2 * sigma * sigma))
      const ph = 2 * Math.PI * f * (x * Math.cos(theta) + y * Math.sin(theta))
      re[i] = env[i] * Math.cos(ph)
      im[i] = env[i] * Math.sin(ph)
      em += env[i]
      rm += re[i]
    }
  em /= n
  rm /= n
  for (let i = 0; i < n; i++) re[i] -= (rm * env[i]) / em
  return [Float32Array.from(re), Float32Array.from(im)]
}
const KERNELS = THETAS.map((t) => FREQS.map((f) => kernel(f, t)))

export interface IrisCode {
  bits: Uint8Array // L × NBITS
  mask: Uint8Array // L
}

export function encode(eq: Float32Array, mask: Uint8Array): IrisCode {
  // per-row normalisation over valid pixels
  const base = new Float64Array(eq.length)
  for (let r = 0; r < NR; r++) {
    let s = 0
    let s2 = 0
    let c = 0
    for (let k = 0; k < NT; k++)
      if (mask[r * NT + k]) {
        const v = eq[r * NT + k]
        s += v
        s2 += v * v
        c++
      }
    let mu: number
    let sd: number
    if (c > 8) {
      mu = s / c
      sd = Math.sqrt(Math.max(0, s2 / c - mu * mu)) + 1e-6
    } else {
      let a = 0
      let a2 = 0
      for (let k = 0; k < NT; k++) {
        a += eq[r * NT + k]
        a2 += eq[r * NT + k] ** 2
      }
      mu = a / NT
      sd = Math.sqrt(Math.max(0, a2 / NT - mu * mu)) + 1e-6
    }
    for (let k = 0; k < NT; k++) base[r * NT + k] = (eq[r * NT + k] - mu) / sd
  }
  // padded access: edge-replicate radially, wrap angularly
  const at = (r: number, k: number) => base[Math.min(NR - 1, Math.max(0, r)) * NT + ((k % NT) + NT) % NT]
  const [gr, gc] = GRID
  const L = gr * gc
  const bits = new Uint8Array(L * NBITS)
  const cm = new Uint8Array(L)
  for (let a = 0; a < gr; a++) {
    const r = STEP_R / 2 + a * STEP_R
    for (let b = 0; b < gc; b++) {
      const c = STEP_T / 2 + b * STEP_T
      const loc = a * gc + b
      cm[loc] = mask[r * NT + c]
      KERNELS.forEach((fk, oi) => {
        let bestMag = -1
        let bre = 0
        let bim = 0
        for (const [kr, ki] of fk) {
          let re = 0
          let im = 0
          for (let dy = -HALF; dy <= HALF; dy++)
            for (let dx = -HALF; dx <= HALF; dx++) {
              const p = at(r + dy, c + dx)
              const ki_ = (dy + HALF) * KS + dx + HALF
              re += p * kr[ki_]
              im += p * ki[ki_]
            }
          const mag = re * re + im * im
          if (mag > bestMag) {
            bestMag = mag
            bre = re
            bim = im
          }
        }
        bits[loc * NBITS + 2 * oi] = bre >= 0 ? 1 : 0
        bits[loc * NBITS + 2 * oi + 1] = bim >= 0 ? 1 : 0
      })
    }
  }
  return { bits, mask: cm }
}

/** unpack np.packbits output (MSB first) */
export function unpack(b64: string, n: number): Uint8Array {
  const raw = atob(b64)
  const out = new Uint8Array(n)
  for (let i = 0; i < n; i++) out[i] = (raw.charCodeAt(i >> 3) >> (7 - (i & 7))) & 1
  return out
}

export function weightedHD(A: IrisCode, B: IrisCode, beta: number[] = new Array(REGIONS).fill(1)): { hd: number; shift: number; valid: number } {
  const [gr, gc] = GRID
  let best = { hd: 2, shift: 0, valid: 0 }
  for (let s = -SHIFTS; s <= SHIFTS; s++) {
    let num = 0
    let den = 0
    let valid = 0
    for (let a = 0; a < gr; a++)
      for (let b = 0; b < gc; b++) {
        const la = a * gc + b
        const bb = (((b - s) % gc) + gc) % gc // np.roll(B, s) → B'[b] = B[b - s]
        const lb = a * gc + bb
        if (!(A.mask[la] && B.mask[lb])) continue
        valid++
        let d = 0
        for (let k = 0; k < NBITS; k++) d += A.bits[la * NBITS + k] ^ B.bits[lb * NBITS + k]
        const reg = Math.floor((b * REGIONS) / gc)
        num += beta[reg] * (d / NBITS)
        den += beta[reg]
      }
    if (valid < 50) continue
    const hd = num / Math.max(den, 1e-9)
    if (hd < best.hd) best = { hd, shift: s, valid }
  }
  return best
}
