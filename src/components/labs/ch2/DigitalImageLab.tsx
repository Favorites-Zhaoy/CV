import { RotateCw } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { BarChart } from '@/components/common/Charts'
import { CanvasView, Caption, Loading, type PointerInfo } from '@/components/common/Figure'
import { LabCard } from '@/components/common/LabCard'
import { Button, Segmented, Slider, Toggle } from '@/components/common/controls'
import { cmap, cmapGradient, grayToImageData } from '@/lib/canvas'
import { rgb2hsv } from '@/lib/cv/color'
import { useAsync, useJson } from '@/lib/hooks'
import { loadImage, readPixels, toGray } from '@/lib/image'

type Tab = 'gray' | 'rgb' | 'hsv' | 'rgbd' | 'cloud'

interface Mid {
  scene: string
  rgb: string
  disp: string
  width: number
  height: number
  dispScale: number
}

function channelImage(id: ImageData, c: number, tint: boolean): ImageData {
  const out = new ImageData(id.width, id.height)
  for (let i = 0; i < id.width * id.height; i++) {
    const v = id.data[i * 4 + c]
    out.data[i * 4] = tint ? (c === 0 ? v : 0) : v
    out.data[i * 4 + 1] = tint ? (c === 1 ? v : 0) : v
    out.data[i * 4 + 2] = tint ? (c === 2 ? v : 0) : v
    out.data[i * 4 + 3] = 255
  }
  return out
}

function hsvImages(id: ImageData) {
  const n = id.width * id.height
  const H = new ImageData(id.width, id.height)
  const S = new ImageData(id.width, id.height)
  const V = new ImageData(id.width, id.height)
  for (let i = 0; i < n; i++) {
    const [h, s, v] = rgb2hsv(id.data[i * 4], id.data[i * 4 + 1], id.data[i * 4 + 2])
    // hue shown as fully saturated colour of that hue
    const k = (x: number) => (x + h / 60) % 6
    const f = (x: number) => 255 * (1 - Math.max(0, Math.min(k(x), 4 - k(x), 1)))
    H.data[i * 4] = f(5)
    H.data[i * 4 + 1] = f(3)
    H.data[i * 4 + 2] = f(1)
    S.data[i * 4] = S.data[i * 4 + 1] = S.data[i * 4 + 2] = s * 255
    V.data[i * 4] = V.data[i * 4 + 1] = V.data[i * 4 + 2] = v * 255
    H.data[i * 4 + 3] = S.data[i * 4 + 3] = V.data[i * 4 + 3] = 255
  }
  return { H, S, V }
}

export default function DigitalImageLab() {
  const [tab, setTab] = useState<Tab>('gray')
  const lena = useAsync(async () => readPixels(await loadImage('assets/ch2/lena-256.jpg')), [])
  const [probe, setProbe] = useState({ x: 128, y: 128 })
  const onPointer = (p: PointerInfo) => p.type !== 'leave' && setProbe({ x: Math.max(0, Math.min(255, Math.round(p.x))), y: Math.max(0, Math.min(255, Math.round(p.y))) })

  const gray = useMemo(() => (lena.data ? toGray(lena.data) : null), [lena.data])
  const grayImg = useMemo(() => (gray ? grayToImageData(gray, { min: 0, max: 255 }) : null), [gray])
  const hist = useMemo(() => {
    if (!gray) return []
    const h = new Array(32).fill(0)
    for (const v of gray.data) h[Math.min(31, (v / 8) | 0)]++
    return h
  }, [gray])
  const chans = useMemo(() => (lena.data ? [0, 1, 2].map((c) => channelImage(lena.data!, c, true)) : null), [lena.data])
  const hsv = useMemo(() => (lena.data && tab === 'hsv' ? hsvImages(lena.data) : null), [lena.data, tab])

  const px = lena.data ? (probe.y * 256 + probe.x) * 4 : 0
  const R = lena.data?.data[px] ?? 0
  const G = lena.data?.data[px + 1] ?? 0
  const B = lena.data?.data[px + 2] ?? 0
  const [h, s, v] = rgb2hsv(R, G, B)

  return (
    <LabCard
      eyebrow="LAB 2.1 · 数字图像四态浏览器"
      title="同一个世界的四种数字形态"
      subtitle="移动鼠标查看任一像素在不同表示下的数值；RGB-D 与点云使用 Middlebury 立体数据集的真实视差，点云可拖拽旋转。"
      toolbar={
        <Segmented
          size="sm"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'gray', label: '灰度' },
            { value: 'rgb', label: 'RGB' },
            { value: 'hsv', label: 'HSV' },
            { value: 'rgbd', label: 'RGB-D' },
            { value: 'cloud', label: '点云' },
          ]}
        />
      }
      notes={
        tab === 'rgbd' || tab === 'cloud' ? (
          <>视差 d 来自结构光测得的真值（quarter-size 数据中存储值 = 4d，0 表示未知）。深度按 Z = f·B/d 反投影；本数据未提供 1/4 尺寸下的标定，故 f·B 取统一常数，点云形状与真实场景成比例。</>
        ) : (
          <>灰度按讲义公式 Gray = 0.3R + 0.59G + 0.11B 计算；HSV 按讲义 p7 的分段公式逐像素计算。</>
        )
      }
      source={tab === 'rgbd' || tab === 'cloud' ? 'Middlebury Stereo 2003 · Cones / Teddy（im2 + disp2）' : '课程上机素材 lena.png（256×256）'}
    >
      {tab === 'rgbd' || tab === 'cloud' ? (
        <DepthViews mode={tab} />
      ) : !lena.data ? (
        <Loading height={300} />
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_260px]">
          <div>
            {tab === 'gray' && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <CanvasView image={lena.data} onPointer={onPointer} cursor="crosshair" label="原始 RGB">
                    <circle cx={probe.x} cy={probe.y} r={5} fill="none" stroke="#ea580c" strokeWidth={1.6} />
                  </CanvasView>
                </div>
                <div>
                  <CanvasView image={grayImg} onPointer={onPointer} cursor="crosshair" label="灰度">
                    <circle cx={probe.x} cy={probe.y} r={5} fill="none" stroke="#ea580c" strokeWidth={1.6} />
                  </CanvasView>
                </div>
              </div>
            )}
            {tab === 'rgb' && chans && (
              <div className="grid grid-cols-3 gap-3">
                {['R 通道', 'G 通道', 'B 通道'].map((l, c) => (
                  <CanvasView key={l} image={chans[c]} onPointer={onPointer} cursor="crosshair" label={l}>
                    <circle cx={probe.x} cy={probe.y} r={6} fill="none" stroke="#fff" strokeWidth={1.6} />
                  </CanvasView>
                ))}
              </div>
            )}
            {tab === 'hsv' && hsv && (
              <div className="grid grid-cols-3 gap-3">
                {(
                  [
                    ['H 色调', hsv.H],
                    ['S 饱和度', hsv.S],
                    ['V 明度', hsv.V],
                  ] as const
                ).map(([l, im]) => (
                  <CanvasView key={l} image={im} onPointer={onPointer} cursor="crosshair" label={l}>
                    <circle cx={probe.x} cy={probe.y} r={6} fill="none" stroke="#ea580c" strokeWidth={1.6} />
                  </CanvasView>
                ))}
              </div>
            )}
            {tab === 'gray' && (
              <div className="mt-3">
                <div className="mb-1 text-[12px] text-muted">灰度直方图（32 个区间）</div>
                <BarChart values={hist} height={70} color="#a1a1aa" highlight={Math.min(31, ((0.3 * R + 0.59 * G + 0.11 * B) / 8) | 0)} barGap={0.1} />
              </div>
            )}
          </div>
          <div className="space-y-2">
            <div className="rounded-[12px] border border-line-soft bg-[#fcfcfb] p-3">
              <div className="eyebrow text-faint">像素 ({probe.x}, {probe.y})</div>
              <div className="mt-2 flex items-center gap-3">
                <span className="h-12 w-12 rounded-lg border border-line" style={{ background: `rgb(${R},${G},${B})` }} />
                <div className="font-mono text-[12.5px] leading-relaxed">
                  <div>
                    <span className="text-[#dc2626]">R</span> {R} <span className="text-[#16a34a]">G</span> {G} <span className="text-[#2563eb]">B</span> {B}
                  </div>
                  <div className="text-muted">Gray = {(0.3 * R + 0.59 * G + 0.11 * B).toFixed(1)}</div>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 font-mono text-[12px]">
                <div className="rounded-md bg-white p-2 text-center">
                  <div className="text-[10.5px] text-muted">H</div>
                  {h.toFixed(1)}°
                </div>
                <div className="rounded-md bg-white p-2 text-center">
                  <div className="text-[10.5px] text-muted">S</div>
                  {s.toFixed(3)}
                </div>
                <div className="rounded-md bg-white p-2 text-center">
                  <div className="text-[10.5px] text-muted">V</div>
                  {v.toFixed(3)}
                </div>
              </div>
            </div>
            <div className="rounded-[12px] border border-line-soft bg-[#fcfcfb] p-3 text-[12.5px] leading-relaxed text-ink-2">
              {tab === 'gray' && <>灰度图只记录强度：每个像素 1 个数，256×256 的图共 65,536 个数。</>}
              {tab === 'rgb' && <>RGB 图每个像素 3 个数；三个通道分别显示时，越亮表示该颜色分量越强。</>}
              {tab === 'hsv' && (
                <>
                  max = {Math.max(R, G, B)}，min = {Math.min(R, G, B)}，最大分量为 {['R', 'G', 'B'][[R, G, B].indexOf(Math.max(R, G, B))]}，代入对应分支得 H；S = (max−min)/max；V = max/255。
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </LabCard>
  )
}

/* ------------------------------------------------------------------ RGB-D + point cloud */
function DepthViews({ mode }: { mode: 'rgbd' | 'cloud' }) {
  const meta = useJson<Mid[]>('assets/ch2/middlebury.json')
  const [scene, setScene] = useState(0)
  const m = meta.data?.[scene]
  const data = useAsync(async () => {
    if (!m) return null
    const [rgb, disp] = await Promise.all([loadImage(m.rgb), loadImage(m.disp)])
    return { rgb: readPixels(rgb), disp: readPixels(disp) }
  }, [m?.rgb])
  const [probe, setProbe] = useState({ x: 200, y: 180 })
  const dispImg = useMemo(() => {
    if (!data.data) return null
    const d = data.data.disp
    const out = new ImageData(d.width, d.height)
    for (let i = 0; i < d.width * d.height; i++) {
      const v = d.data[i * 4]
      const [r, g, b] = v === 0 ? [40, 40, 46] : cmap('inferno', v / 255)
      out.data[i * 4] = r
      out.data[i * 4 + 1] = g
      out.data[i * 4 + 2] = b
      out.data[i * 4 + 3] = 255
    }
    return out
  }, [data.data])
  if (!meta.data || !m || !data.data) return <Loading height={360} />
  const stored = data.data.disp.data[(probe.y * m.width + probe.x) * 4]
  const d = stored / m.dispScale
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Segmented size="sm" value={scene} onChange={setScene} options={meta.data.map((x, i) => ({ value: i, label: x.scene === 'cones' ? 'Cones 锥体' : 'Teddy 玩具熊' }))} />
        {mode === 'rgbd' && (
          <span className="font-mono text-[12px] text-muted">
            ({probe.x},{probe.y}) 视差 d = {stored ? d.toFixed(2) + ' px' : '未知'} · 相对深度 ∝ 1/d = {stored ? (1 / d).toFixed(4) : '—'}
          </span>
        )}
      </div>
      {mode === 'rgbd' ? (
        <div className="grid gap-3 md:grid-cols-2">
          <CanvasView image={data.data.rgb} label="RGB" onPointer={(p) => p.type !== 'leave' && setProbe({ x: Math.round(Math.min(m.width - 1, Math.max(0, p.x))), y: Math.round(Math.min(m.height - 1, Math.max(0, p.y))) })} cursor="crosshair">
            <circle cx={probe.x} cy={probe.y} r={6} fill="none" stroke="#fff" strokeWidth={2} />
          </CanvasView>
          <div>
            <CanvasView image={dispImg} label="D（视差，越亮越近）" onPointer={(p) => p.type !== 'leave' && setProbe({ x: Math.round(Math.min(m.width - 1, Math.max(0, p.x))), y: Math.round(Math.min(m.height - 1, Math.max(0, p.y))) })} cursor="crosshair">
              <circle cx={probe.x} cy={probe.y} r={6} fill="none" stroke="#2563eb" strokeWidth={2} />
            </CanvasView>
            <div className="mt-1.5 flex items-center gap-2 text-[11px] text-muted">
              远 <span className="h-2 flex-1 rounded-full" style={{ background: cmapGradient('inferno') }} /> 近
            </div>
          </div>
        </div>
      ) : (
        <PointCloud rgb={data.data.rgb} disp={data.data.disp} scale={m.dispScale} />
      )}
    </div>
  )
}

function PointCloud({ rgb, disp, scale }: { rgb: ImageData; disp: ImageData; scale: number }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [yaw, setYaw] = useState(-0.5)
  const [pitch, setPitch] = useState(0.25)
  const [spin, setSpin] = useState(true)
  const [step, setStep] = useState(2)
  const [colorMode, setColorMode] = useState<'rgb' | 'depth'>('rgb')
  const drag = useRef<{ x: number; y: number } | null>(null)
  const W = 640
  const H = 420

  // back-project once: X = (x-cx)Z/f, Y = (y-cy)Z/f, Z = fB/d
  const pts = useMemo(() => {
    const out: number[] = []
    const w = rgb.width
    const h = rgb.height
    const f = 380
    const fB = 380 * 40
    for (let y = 0; y < h; y += step)
      for (let x = 0; x < w; x += step) {
        const s = disp.data[(y * w + x) * 4]
        if (s === 0) continue
        const d = s / scale
        const Z = fB / d
        const o = (y * w + x) * 4
        out.push(((x - w / 2) * Z) / f, ((y - h / 2) * Z) / f, Z, rgb.data[o], rgb.data[o + 1], rgb.data[o + 2])
      }
    return new Float32Array(out)
  }, [rgb, disp, scale, step])

  const zRange = useMemo(() => {
    let lo = Infinity
    let hi = -Infinity
    for (let i = 2; i < pts.length; i += 6) {
      lo = Math.min(lo, pts[i])
      hi = Math.max(hi, pts[i])
    }
    return [lo, hi]
  }, [pts])

  useEffect(() => {
    if (!spin) return
    let raf = 0
    const tick = () => {
      setYaw((v) => v + 0.006)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [spin])

  useEffect(() => {
    const c = canvas.current
    if (!c) return
    c.width = W
    c.height = H
    const ctx = c.getContext('2d')!
    const img = ctx.createImageData(W, H)
    const zbuf = new Float32Array(W * H).fill(Infinity)
    const cz = (zRange[0] + zRange[1]) / 2
    const cy = Math.cos(yaw)
    const sy = Math.sin(yaw)
    const cp = Math.cos(pitch)
    const sp = Math.sin(pitch)
    const cam = (zRange[1] - zRange[0]) * 1.6 + 200
    const F = 520
    for (let i = 0; i < img.data.length; i += 4) {
      img.data[i] = 250
      img.data[i + 1] = 250
      img.data[i + 2] = 250
      img.data[i + 3] = 255
    }
    for (let i = 0; i < pts.length; i += 6) {
      const X = pts[i]
      const Y = pts[i + 1]
      const Z = pts[i + 2] - cz
      const x1 = cy * X + sy * Z
      const z1 = -sy * X + cy * Z
      const y2 = cp * Y - sp * z1
      const z2 = sp * Y + cp * z1 + cam
      if (z2 <= 1) continue
      const u = Math.round(W / 2 + (F * x1) / z2)
      const v = Math.round(H / 2 + (F * y2) / z2)
      if (u < 0 || v < 0 || u >= W - 1 || v >= H - 1) continue
      let r: number, g: number, b: number
      if (colorMode === 'rgb') {
        r = pts[i + 3]
        g = pts[i + 4]
        b = pts[i + 5]
      } else {
        ;[r, g, b] = cmap('viridis', 1 - (pts[i + 2] - zRange[0]) / (zRange[1] - zRange[0]))
      }
      for (const [du, dv] of [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
      ]) {
        const k = (v + dv) * W + u + du
        if (z2 < zbuf[k]) {
          zbuf[k] = z2
          img.data[k * 4] = r
          img.data[k * 4 + 1] = g
          img.data[k * 4 + 2] = b
        }
      }
    }
    ctx.putImageData(img, 0, 0)
  }, [pts, yaw, pitch, zRange, colorMode])

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_220px]">
      <div
        className="relative w-full cursor-grab touch-none overflow-hidden rounded-[10px] border border-line bg-[#fafafa] active:cursor-grabbing"
        style={{ aspectRatio: `${W} / ${H}` }}
        onPointerDown={(e) => {
          drag.current = { x: e.clientX, y: e.clientY }
          setSpin(false)
          ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          if (!drag.current) return
          setYaw((v) => v + (e.clientX - drag.current!.x) * 0.008)
          setPitch((v) => Math.max(-1.3, Math.min(1.3, v + (e.clientY - drag.current!.y) * 0.008)))
          drag.current = { x: e.clientX, y: e.clientY }
        }}
        onPointerUp={() => (drag.current = null)}
      >
        <canvas ref={canvas} className="absolute inset-0 h-full w-full" />
        <span className="pointer-events-none absolute bottom-2 left-2 rounded-md bg-white/85 px-2 py-0.5 text-[11px] text-muted">拖拽旋转 · {(pts.length / 6).toLocaleString()} 个点</span>
      </div>
      <div className="space-y-3">
        <Segmented size="sm" value={colorMode} onChange={setColorMode} options={[{ value: 'rgb', label: '按 RGB 着色' }, { value: 'depth', label: '按深度着色' }]} />
        <Slider label="采样步长" value={step} min={1} max={4} onChange={setStep} format={(v) => `${v} px`} hint="每隔几个像素取一个点" />
        <Toggle checked={spin} onChange={setSpin} label="自动旋转" />
        <Button size="sm" icon={<RotateCw size={13} />} onClick={() => (setYaw(-0.5), setPitch(0.25))}>
          复位视角
        </Button>
        <Caption>
          每个点由像素坐标 (x, y) 与深度 Z 反投影得到 (X, Y, Z)，并携带该像素的颜色——这正是讲义中“由点组成的图像”。
        </Caption>
      </div>
    </div>
  )
}
