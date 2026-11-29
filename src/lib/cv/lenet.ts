/**
 * LeNet-5 forward pass (architecture of the course lab, weights trained by
 * scripts/build_ch3_lenet.py on MNIST). PyTorch layouts:
 *   conv weight [out, in, 5, 5], linear weight [out, in], flatten order C·H·W.
 */
export interface LeNetWeights {
  c1w: Float32Array // 6×1×5×5
  c1b: Float32Array
  c3w: Float32Array // 16×6×5×5
  c3b: Float32Array
  f5w: Float32Array // 120×400
  f5b: Float32Array
  f6w: Float32Array // 84×120
  f6b: Float32Array
  f7w: Float32Array // 10×84
  f7b: Float32Array
}

export interface LayerInfo {
  name: string
  shape: number[]
  offset: number
  length: number
}

export function parseWeights(buf: ArrayBuffer, layers: LayerInfo[]): LeNetWeights {
  const all = new Float32Array(buf)
  const get = (n: string) => {
    const l = layers.find((x) => x.name === n)!
    return all.subarray(l.offset, l.offset + l.length)
  }
  return {
    c1w: get('c1.w'),
    c1b: get('c1.b'),
    c3w: get('c3.w'),
    c3b: get('c3.b'),
    f5w: get('f5.w'),
    f5b: get('f5.b'),
    f6w: get('f6.w'),
    f6b: get('f6.b'),
    f7w: get('f7.w'),
    f7b: get('f7.b'),
  }
}

export interface Activations {
  c1: Float32Array[] // 6 × 28×28 (after tanh)
  s2: Float32Array[] // 6 × 14×14
  c3: Float32Array[] // 16 × 10×10
  s4: Float32Array[] // 16 × 5×5
  f5: Float32Array // 120
  f6: Float32Array // 84
  logits: Float32Array // 10
  prob: Float32Array // 10
}

function conv(input: Float32Array[], size: number, w: Float32Array, b: Float32Array, outC: number, pad: number): Float32Array[] {
  const inC = input.length
  const o = size + 2 * pad - 4
  const out: Float32Array[] = []
  for (let oc = 0; oc < outC; oc++) {
    const m = new Float32Array(o * o)
    for (let y = 0; y < o; y++)
      for (let x = 0; x < o; x++) {
        let s = b[oc]
        for (let ic = 0; ic < inC; ic++) {
          const src = input[ic]
          const wb = (oc * inC + ic) * 25
          for (let ky = 0; ky < 5; ky++) {
            const yy = y + ky - pad
            if (yy < 0 || yy >= size) continue
            for (let kx = 0; kx < 5; kx++) {
              const xx = x + kx - pad
              if (xx < 0 || xx >= size) continue
              s += src[yy * size + xx] * w[wb + ky * 5 + kx]
            }
          }
        }
        m[y * o + x] = Math.tanh(s)
      }
    out.push(m)
  }
  return out
}

function avgpool(maps: Float32Array[], size: number): Float32Array[] {
  const h = size / 2
  return maps.map((m) => {
    const o = new Float32Array(h * h)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < h; x++) o[y * h + x] = (m[2 * y * size + 2 * x] + m[2 * y * size + 2 * x + 1] + m[(2 * y + 1) * size + 2 * x] + m[(2 * y + 1) * size + 2 * x + 1]) / 4
    return o
  })
}

function dense(x: Float32Array, w: Float32Array, b: Float32Array, out: number, act: boolean): Float32Array {
  const n = x.length
  const y = new Float32Array(out)
  for (let i = 0; i < out; i++) {
    let s = b[i]
    for (let j = 0; j < n; j++) s += w[i * n + j] * x[j]
    y[i] = act ? Math.tanh(s) : s
  }
  return y
}

/** input: 28×28 in [0,1], white digit on black (MNIST convention). */
export function forward(W: LeNetWeights, input: Float32Array): Activations {
  const c1 = conv([input], 28, W.c1w, W.c1b, 6, 2)
  const s2 = avgpool(c1, 28)
  const c3 = conv(s2, 14, W.c3w, W.c3b, 16, 0)
  const s4 = avgpool(c3, 10)
  const flat = new Float32Array(400)
  s4.forEach((m, c) => flat.set(m, c * 25))
  const f5 = dense(flat, W.f5w, W.f5b, 120, true)
  const f6 = dense(f5, W.f6w, W.f6b, 84, true)
  const logits = dense(f6, W.f7w, W.f7b, 10, false)
  const mx = Math.max(...logits)
  const e = logits.map((v) => Math.exp(v - mx))
  const sum = e.reduce((a, b) => a + b, 0)
  return { c1, s2, c3, s4, f5, f6, logits, prob: e.map((v) => v / sum) }
}

/**
 * MNIST-style preprocessing of a hand drawing: crop to the ink bounding box,
 * scale the longer side to 20 px, then centre by centre of mass in a 28×28 frame.
 */
export function mnistify(id: ImageData): Float32Array | null {
  const { width: w, height: h, data } = id
  let x0 = w
  let y0 = h
  let x1 = -1
  let y1 = -1
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (data[(y * w + x) * 4] > 30) {
        x0 = Math.min(x0, x)
        y0 = Math.min(y0, y)
        x1 = Math.max(x1, x)
        y1 = Math.max(y1, y)
      }
  if (x1 < 0) return null
  const bw = x1 - x0 + 1
  const bh = y1 - y0 + 1
  const s = 20 / Math.max(bw, bh)
  const tw = Math.max(1, Math.round(bw * s))
  const th = Math.max(1, Math.round(bh * s))
  const c = document.createElement('canvas')
  c.width = tw
  c.height = th
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  const src = document.createElement('canvas')
  src.width = w
  src.height = h
  src.getContext('2d')!.putImageData(id, 0, 0)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(src, x0, y0, bw, bh, 0, 0, tw, th)
  const small = ctx.getImageData(0, 0, tw, th).data
  let mx = 0
  let my = 0
  let m = 0
  for (let y = 0; y < th; y++)
    for (let x = 0; x < tw; x++) {
      const v = small[(y * tw + x) * 4] / 255
      mx += x * v
      my += y * v
      m += v
    }
  const ox = Math.round(14 - mx / m)
  const oy = Math.round(14 - my / m)
  const out = new Float32Array(28 * 28)
  for (let y = 0; y < th; y++)
    for (let x = 0; x < tw; x++) {
      const X = x + ox
      const Y = y + oy
      if (X >= 0 && Y >= 0 && X < 28 && Y < 28) out[Y * 28 + X] = small[(y * tw + x) * 4] / 255
    }
  return out
}
