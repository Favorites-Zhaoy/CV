/** 3×3 matrices are row-major number[9]. */
export type Mat3 = number[]

export const I3: Mat3 = [1, 0, 0, 0, 1, 0, 0, 0, 1]

export function mul3(a: Mat3, b: Mat3): Mat3 {
  const r = new Array(9).fill(0)
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) r[i * 3 + j] += a[i * 3 + k] * b[k * 3 + j]
  return r
}

export function inv3(m: Mat3): Mat3 {
  const [a, b, c, d, e, f, g, h, i] = m
  const A = e * i - f * h
  const B = -(d * i - f * g)
  const C = d * h - e * g
  const det = a * A + b * B + c * C
  if (Math.abs(det) < 1e-12) return I3.slice()
  const s = 1 / det
  return [A * s, -(b * i - c * h) * s, (b * f - c * e) * s, B * s, (a * i - c * g) * s, -(a * f - c * d) * s, C * s, -(a * h - b * g) * s, (a * e - b * d) * s]
}

export function apply(m: Mat3, x: number, y: number): [number, number] {
  const w = m[6] * x + m[7] * y + m[8]
  return [(m[0] * x + m[1] * y + m[2]) / w, (m[3] * x + m[4] * y + m[5]) / w]
}

/** Eigen-decomposition of a symmetric n×n matrix (cyclic Jacobi). Returns ascending eigenvalues. */
export function jacobiEigen(Ain: number[][]): { values: number[]; vectors: number[][] } {
  const n = Ain.length
  const A = Ain.map((r) => r.slice())
  const V: number[][] = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)))
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) off += A[p][q] * A[p][q]
    if (off < 1e-20) break
    for (let p = 0; p < n; p++)
      for (let q = p + 1; q < n; q++) {
        if (Math.abs(A[p][q]) < 1e-300) continue
        const theta = (A[q][q] - A[p][p]) / (2 * A[p][q])
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1))
        const c = 1 / Math.sqrt(t * t + 1)
        const s = t * c
        for (let k = 0; k < n; k++) {
          const akp = A[k][p]
          const akq = A[k][q]
          A[k][p] = c * akp - s * akq
          A[k][q] = s * akp + c * akq
        }
        for (let k = 0; k < n; k++) {
          const apk = A[p][k]
          const aqk = A[q][k]
          A[p][k] = c * apk - s * aqk
          A[q][k] = s * apk + c * aqk
        }
        for (let k = 0; k < n; k++) {
          const vkp = V[k][p]
          const vkq = V[k][q]
          V[k][p] = c * vkp - s * vkq
          V[k][q] = s * vkp + c * vkq
        }
      }
  }
  const idx = Array.from({ length: n }, (_, i) => i).sort((a, b) => A[a][a] - A[b][b])
  return { values: idx.map((i) => A[i][i]), vectors: idx.map((i) => V.map((row) => row[i])) }
}

export interface Corr {
  /** source point (image B) */
  x: number
  y: number
  /** destination point (image A) */
  u: number
  v: number
}

function normaliser(pts: [number, number][]): Mat3 {
  const n = pts.length
  const mx = pts.reduce((s, p) => s + p[0], 0) / n
  const my = pts.reduce((s, p) => s + p[1], 0) / n
  const d = pts.reduce((s, p) => s + Math.hypot(p[0] - mx, p[1] - my), 0) / n || 1
  const k = Math.SQRT2 / d
  return [k, 0, -k * mx, 0, k, -k * my, 0, 0, 1]
}

/**
 * DLT as on the slide: stack two rows per correspondence into A (2n×9) and solve
 * min ||A t||² s.t. ||t|| = 1 -> eigenvector of AᵀA with the smallest eigenvalue.
 * Hartley normalisation is applied for numerical stability.
 */
export function homographyDLT(c: Corr[]): Mat3 | null {
  if (c.length < 4) return null
  const Ts = normaliser(c.map((p) => [p.x, p.y]))
  const Td = normaliser(c.map((p) => [p.u, p.v]))
  const AtA = Array.from({ length: 9 }, () => new Array(9).fill(0))
  for (const p of c) {
    const [x, y] = apply(Ts, p.x, p.y)
    const [u, v] = apply(Td, p.u, p.v)
    const r1 = [x, y, 1, 0, 0, 0, -u * x, -u * y, -u]
    const r2 = [0, 0, 0, x, y, 1, -v * x, -v * y, -v]
    for (let i = 0; i < 9; i++)
      for (let j = 0; j < 9; j++) AtA[i][j] += r1[i] * r1[j] + r2[i] * r2[j]
  }
  const { vectors } = jacobiEigen(AtA)
  const t = vectors[0]
  const Hn: Mat3 = t
  // denormalise: H = Td^-1 * Hn * Ts
  let H = mul3(inv3(Td), mul3(Hn, Ts))
  if (Math.abs(H[8]) < 1e-12) return null
  H = H.map((v) => v / H[8])
  return H
}

export function reprojError(H: Mat3, p: Corr): number {
  const [u, v] = apply(H, p.x, p.y)
  return Math.hypot(u - p.u, v - p.v)
}

export interface RansacIter {
  sample: number[]
  H: Mat3 | null
  inliers: number[]
}

/** One RANSAC iteration: random minimal sample (s = 4) -> model -> consensus set. */
export function ransacStep(c: Corr[], thr: number, rnd: () => number): RansacIter {
  const idx = new Set<number>()
  while (idx.size < 4) idx.add(Math.floor(rnd() * c.length))
  const sample = [...idx]
  const H = homographyDLT(sample.map((i) => c[i]))
  const inliers: number[] = []
  if (H) c.forEach((p, i) => reprojError(H, p) < thr && inliers.push(i))
  return { sample, H, inliers }
}

/** Iterations needed so that with prob p at least one sample is outlier-free. */
export function ransacN(p: number, eps: number, s = 4) {
  const w = Math.pow(1 - eps, s)
  if (w <= 0) return Infinity
  if (w >= 1) return 1
  return Math.ceil(Math.log(1 - p) / Math.log(1 - w))
}
