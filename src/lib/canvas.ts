import type { Gray } from './image'

export type RGBTuple = [number, number, number]

/* --------------------------------------------------------------------------
 * Colormaps (perceptually ordered). Sampled stops, linearly interpolated.
 * ------------------------------------------------------------------------ */
const STOPS = {
  viridis: ['#440154', '#482878', '#3e4989', '#31688e', '#26828e', '#1f9e89', '#35b779', '#6ece58', '#b5de2b', '#fde725'],
  inferno: ['#000004', '#1b0c41', '#4a0c6b', '#781c6d', '#a52c60', '#cf4446', '#ed6925', '#fb9b06', '#f7d13d', '#fcffa4'],
  // diverging: cobalt -> paper -> signal
  diverge: ['#1d4ed8', '#3b82f6', '#93c5fd', '#e0ecff', '#f8fafc', '#ffedd5', '#fdba74', '#f97316', '#c2410c'],
  blues: ['#f8fafc', '#dbeafe', '#bfdbfe', '#93c5fd', '#60a5fa', '#3b82f6', '#2563eb', '#1d4ed8', '#1e3a8a'],
  oranges: ['#fffaf5', '#ffedd5', '#fed7aa', '#fdba74', '#fb923c', '#f97316', '#ea580c', '#c2410c', '#7c2d12'],
}
export type CmapName = keyof typeof STOPS

const parsed: Partial<Record<CmapName, RGBTuple[]>> = {}
export function hex(h: string): RGBTuple {
  const n = parseInt(h.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** t in [0,1] -> rgb */
export function cmap(name: CmapName, t: number): RGBTuple {
  const s = (parsed[name] ??= STOPS[name].map(hex))
  const x = Math.min(1, Math.max(0, t)) * (s.length - 1)
  const i = Math.min(s.length - 2, Math.floor(x))
  const f = x - i
  return [s[i][0] + (s[i + 1][0] - s[i][0]) * f, s[i][1] + (s[i + 1][1] - s[i][1]) * f, s[i][2] + (s[i + 1][2] - s[i][2]) * f]
}

export function cmapCss(name: CmapName, t: number) {
  const [r, g, b] = cmap(name, t)
  return `rgb(${r | 0},${g | 0},${b | 0})`
}

export function cmapGradient(name: CmapName, dir = 'to right') {
  return `linear-gradient(${dir}, ${STOPS[name].join(',')})`
}

const PRESET = ['#2563eb', '#ea580c', '#059669', '#7c3aed', '#e11d48', '#0891b2', '#d97706', '#4f46e5', '#65a30d', '#db2777']

/** Distinct categorical colours for segment / cluster ids (preset, then golden-angle hues). */
export function categorical(i: number): string {
  if (i >= 0 && i < PRESET.length) return PRESET[i]
  const h = (Math.abs(i) * 137.508) % 360
  return `hsl(${h.toFixed(1)} 62% 56%)`
}

export function categoricalRGB(i: number): RGBTuple {
  if (i >= 0 && i < PRESET.length) return hex(PRESET[i])
  return hslToRgb((Math.abs(i) * 137.508) % 360, 0.62, 0.56)
}

export function hslToRgb(h: number, s: number, l: number): RGBTuple {
  const k = (n: number) => (n + h / 30) % 12
  const a = s * Math.min(l, 1 - l)
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  return [f(0) * 255, f(8) * 255, f(4) * 255]
}

/* --------------------------------------------------------------------------
 * ImageData builders
 * ------------------------------------------------------------------------ */
export function grayToImageData(g: Gray, opts: { min?: number; max?: number; map?: CmapName; abs?: boolean } = {}): ImageData {
  let lo = opts.min
  let hi = opts.max
  if (lo === undefined || hi === undefined) {
    let a = Infinity
    let b = -Infinity
    for (let i = 0; i < g.data.length; i++) {
      const v = opts.abs ? Math.abs(g.data[i]) : g.data[i]
      if (v < a) a = v
      if (v > b) b = v
    }
    lo ??= a
    hi ??= b
  }
  const span = hi - lo || 1
  const id = new ImageData(g.w, g.h)
  for (let i = 0; i < g.data.length; i++) {
    const v = opts.abs ? Math.abs(g.data[i]) : g.data[i]
    const t = (v - lo) / span
    const o = i * 4
    if (opts.map) {
      const [r, gg, b] = cmap(opts.map, t)
      id.data[o] = r
      id.data[o + 1] = gg
      id.data[o + 2] = b
    } else {
      const c = Math.max(0, Math.min(255, t * 255))
      id.data[o] = id.data[o + 1] = id.data[o + 2] = c
    }
    id.data[o + 3] = 255
  }
  return id
}

export function labelsToImageData(
  labels: ArrayLike<number>,
  w: number,
  h: number,
  colorOf: (l: number) => RGBTuple,
): ImageData {
  const id = new ImageData(w, h)
  const cache = new Map<number, RGBTuple>()
  for (let i = 0; i < w * h; i++) {
    const l = labels[i]
    let c = cache.get(l)
    if (!c) {
      c = colorOf(l)
      cache.set(l, c)
    }
    id.data[i * 4] = c[0]
    id.data[i * 4 + 1] = c[1]
    id.data[i * 4 + 2] = c[2]
    id.data[i * 4 + 3] = 255
  }
  return id
}

/** Put ImageData on a canvas element, resizing the backing store to match. */
export function paint(canvas: HTMLCanvasElement | null, id: ImageData | null) {
  if (!canvas || !id) return
  if (canvas.width !== id.width) canvas.width = id.width
  if (canvas.height !== id.height) canvas.height = id.height
  canvas.getContext('2d')!.putImageData(id, 0, 0)
}

/** Prepare a hi-dpi drawing context of css size (w,h). */
export function hidpi(canvas: HTMLCanvasElement, w: number, h: number) {
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
  }
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  return ctx
}

/** Boundary pixels of a label map (4-neighbourhood), as a mask. */
export function labelBoundaries(labels: ArrayLike<number>, w: number, h: number): Uint8Array {
  const b = new Uint8Array(w * h)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      const l = labels[i]
      if ((x + 1 < w && labels[i + 1] !== l) || (y + 1 < h && labels[i + w] !== l)) b[i] = 1
    }
  return b
}
