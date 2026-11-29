import { asset } from './assets'

/** Single-channel float image, row-major. */
export interface Gray {
  w: number
  h: number
  data: Float32Array
}

/** Interleaved RGB float image (0–255). */
export interface RGB {
  w: number
  h: number
  data: Float32Array // length w*h*3
}

const imgCache = new Map<string, Promise<HTMLImageElement>>()

export function loadImage(path: string): Promise<HTMLImageElement> {
  let p = imgCache.get(path)
  if (!p) {
    p = new Promise((resolve, reject) => {
      const im = new Image()
      im.decoding = 'async'
      im.onload = () => resolve(im)
      im.onerror = () => reject(new Error(`image failed: ${path}`))
      im.src = asset(path)
    })
    imgCache.set(path, p)
    p.catch(() => imgCache.delete(path))
  }
  return p
}

export function makeCanvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

/** Draw an image (optionally rescaled) and read back its pixels. */
export function readPixels(img: CanvasImageSource & { width: number; height: number }, w = img.width, h = img.height): ImageData {
  const c = makeCanvas(w, h)
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, 0, 0, w, h)
  return ctx.getImageData(0, 0, w, h)
}

/** Fit (w,h) inside maxSide keeping the aspect ratio. */
export function fitSize(w: number, h: number, maxSide: number): [number, number] {
  const s = Math.min(1, maxSide / Math.max(w, h))
  return [Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s))]
}

export function toRGB(id: ImageData): RGB {
  const n = id.width * id.height
  const out = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    out[i * 3] = id.data[i * 4]
    out[i * 3 + 1] = id.data[i * 4 + 1]
    out[i * 3 + 2] = id.data[i * 4 + 2]
  }
  return { w: id.width, h: id.height, data: out }
}

/** Gray = 0.3R + 0.59G + 0.11B — the conversion given in the Ch.2 slides. */
export function toGray(id: ImageData): Gray {
  const n = id.width * id.height
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) out[i] = 0.3 * id.data[i * 4] + 0.59 * id.data[i * 4 + 1] + 0.11 * id.data[i * 4 + 2]
  return { w: id.width, h: id.height, data: out }
}

export function grayFromRGB(im: RGB): Gray {
  const n = im.w * im.h
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) out[i] = 0.3 * im.data[i * 3] + 0.59 * im.data[i * 3 + 1] + 0.11 * im.data[i * 3 + 2]
  return { w: im.w, h: im.h, data: out }
}

export function rgbToImageData(im: RGB): ImageData {
  const id = new ImageData(im.w, im.h)
  for (let i = 0; i < im.w * im.h; i++) {
    id.data[i * 4] = im.data[i * 3]
    id.data[i * 4 + 1] = im.data[i * 3 + 1]
    id.data[i * 4 + 2] = im.data[i * 3 + 2]
    id.data[i * 4 + 3] = 255
  }
  return id
}

export function cloneGray(g: Gray): Gray {
  return { w: g.w, h: g.h, data: new Float32Array(g.data) }
}

/** Bilinear sample with edge clamping. */
export function sampleBilinear(g: Gray, x: number, y: number): number {
  const xc = Math.min(Math.max(x, 0), g.w - 1.001)
  const yc = Math.min(Math.max(y, 0), g.h - 1.001)
  const x0 = Math.floor(xc)
  const y0 = Math.floor(yc)
  const fx = xc - x0
  const fy = yc - y0
  const i = y0 * g.w + x0
  const a = g.data[i] * (1 - fx) + g.data[i + 1] * fx
  const b = g.data[i + g.w] * (1 - fx) + g.data[i + g.w + 1] * fx
  return a * (1 - fy) + b * fy
}

export function resizeGray(g: Gray, w: number, h: number): Gray {
  const out = new Float32Array(w * h)
  const sx = g.w / w
  const sy = g.h / h
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) out[y * w + x] = sampleBilinear(g, (x + 0.5) * sx - 0.5, (y + 0.5) * sy - 0.5)
  return { w, h, data: out }
}

export function minMax(a: ArrayLike<number>): [number, number] {
  let lo = Infinity
  let hi = -Infinity
  for (let i = 0; i < a.length; i++) {
    const v = a[i]
    if (v < lo) lo = v
    if (v > hi) hi = v
  }
  return [lo, hi]
}

export function clamp(v: number, lo: number, hi: number) {
  return v < lo ? lo : v > hi ? hi : v
}
