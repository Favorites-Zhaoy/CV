import { useEffect, useMemo, useState } from 'react'
import { CanvasView, Loading, type PointerInfo } from '@/components/common/Figure'
import { LabCard } from '@/components/common/LabCard'
import { Segmented, Slider, Stat } from '@/components/common/controls'
import { asset } from '@/lib/assets'
import { useAsync, useJson } from '@/lib/hooks'
import { loadImage, readPixels } from '@/lib/image'

type Mode = 'viewpoint' | 'light' | 'scale' | 'occlusion' | 'deform' | 'clutter'

const MODES: { value: Mode; label: string; hint: string }[] = [
  { value: 'viewpoint', label: '视角变化', hint: '旋转 + 剪切：同一只猫换个角度看' },
  { value: 'light', label: '光照变化', hint: 'Gamma 变暗 + 偏暖色温' },
  { value: 'scale', label: '尺度变化', hint: '目标在画面中变小' },
  { value: 'occlusion', label: '遮挡', hint: '用另一张真实照片的局部挡住猫脸' },
  { value: 'deform', label: '形变', hint: '非刚性的正弦扭曲' },
  { value: 'clutter', label: '背景杂乱', hint: '用 VOC 官方猫掩码把猫合成到杂乱的真实餐桌场景' },
]

const W = 300
const H = 400

interface Assets {
  cat: ImageData
  mask: Uint8ClampedArray
  bg: ImageData
}

function bilinear(src: ImageData, x: number, y: number, out: Uint8ClampedArray, o: number, fill = 228) {
  if (x < 0 || y < 0 || x > src.width - 1 || y > src.height - 1) {
    out[o] = out[o + 1] = out[o + 2] = fill
    out[o + 3] = 255
    return
  }
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const x1 = Math.min(src.width - 1, x0 + 1)
  const y1 = Math.min(src.height - 1, y0 + 1)
  const fx = x - x0
  const fy = y - y0
  for (let c = 0; c < 3; c++) {
    const a = src.data[(y0 * src.width + x0) * 4 + c] * (1 - fx) + src.data[(y0 * src.width + x1) * 4 + c] * fx
    const b = src.data[(y1 * src.width + x0) * 4 + c] * (1 - fx) + src.data[(y1 * src.width + x1) * 4 + c] * fx
    out[o + c] = a * (1 - fy) + b * fy
  }
  out[o + 3] = 255
}

function transform(a: Assets, mode: Mode, s: number): ImageData {
  const src = a.cat
  const out = new ImageData(W, H)
  const d = out.data
  const cx = W / 2
  const cy = H / 2
  if (mode === 'viewpoint') {
    const th = (s * 28 * Math.PI) / 180
    const sh = s * 0.35
    const c = Math.cos(th)
    const sn = Math.sin(th)
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        // inverse map: undo rotation, then undo shear
        const dx = x - cx
        const dy = y - cy
        let u = c * dx + sn * dy
        const v = -sn * dx + c * dy
        u -= sh * v
        bilinear(src, u + cx, v + cy, d, (y * W + x) * 4)
      }
  } else if (mode === 'scale') {
    const f = 1 - 0.62 * s
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) bilinear(src, (x - cx) / f + cx, (y - cy) / f + cy, d, (y * W + x) * 4)
  } else if (mode === 'deform') {
    const A = 16 * s
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++)
        bilinear(src, x + A * Math.sin((2 * Math.PI * y) / 90), y + A * Math.sin((2 * Math.PI * x) / 110), d, (y * W + x) * 4)
  } else {
    d.set(src.data)
    if (mode === 'light') {
      const gamma = 1 + 1.7 * s
      const gain = 1 - 0.35 * s
      for (let i = 0; i < W * H; i++) {
        const o = i * 4
        d[o] = 255 * Math.pow(src.data[o] / 255, gamma) * gain * (1 + 0.12 * s)
        d[o + 1] = 255 * Math.pow(src.data[o + 1] / 255, gamma) * gain
        d[o + 2] = 255 * Math.pow(src.data[o + 2] / 255, gamma) * gain * (1 - 0.25 * s)
      }
    } else if (mode === 'occlusion') {
      // occluder: a real patch of the clutter photo sliding in from the left over the face
      const ow = Math.round(W * 0.92 * s)
      const y0 = Math.round(H * 0.18)
      const y1 = Math.round(H * 0.56)
      for (let y = y0; y < y1; y++)
        for (let x = 0; x < ow; x++) {
          const o = (y * W + x) * 4
          const ob = (y * W + Math.min(W - 1, x + 40)) * 4
          d[o] = a.bg.data[ob]
          d[o + 1] = a.bg.data[ob + 1]
          d[o + 2] = a.bg.data[ob + 2]
        }
    } else if (mode === 'clutter') {
      for (let i = 0; i < W * H; i++) {
        const o = i * 4
        const m = a.mask[i] / 255
        for (let c = 0; c < 3; c++) {
          const back = s * a.bg.data[o + c] + (1 - s) * src.data[o + c]
          d[o + c] = m * src.data[o + c] + (1 - m) * back
        }
      }
    }
  }
  return out
}

function diffStats(a: ImageData, b: ImageData) {
  let sum = 0
  let changed = 0
  const n = a.width * a.height
  for (let i = 0; i < n; i++) {
    const o = i * 4
    const dd = (Math.abs(a.data[o] - b.data[o]) + Math.abs(a.data[o + 1] - b.data[o + 1]) + Math.abs(a.data[o + 2] - b.data[o + 2])) / 3
    sum += dd
    if (dd > 25) changed++
  }
  return { mean: sum / n, changed: changed / n }
}

function PixelMatrix({ img, x, y, channel }: { img: ImageData; x: number; y: number; channel: 'rgb' | 'gray' }) {
  const R = 3
  const rows = []
  for (let j = -R; j <= R; j++) {
    const cells = []
    for (let i = -R; i <= R; i++) {
      const xx = Math.min(img.width - 1, Math.max(0, x + i))
      const yy = Math.min(img.height - 1, Math.max(0, y + j))
      const o = (yy * img.width + xx) * 4
      const r = img.data[o]
      const g = img.data[o + 1]
      const b = img.data[o + 2]
      const gray = Math.round(0.3 * r + 0.59 * g + 0.11 * b)
      const center = i === 0 && j === 0
      cells.push(
        <div
          key={i}
          className={`flex aspect-square flex-col items-center justify-center rounded-[5px] font-mono leading-[1.15] ${center ? 'ring-2 ring-signal' : ''}`}
          style={{ background: `rgb(${r},${g},${b})`, color: gray > 140 ? '#18181b' : '#fafafa' }}
        >
          {channel === 'gray' ? (
            <span className="text-[11px] font-semibold">{gray}</span>
          ) : (
            <>
              <span className="text-[9.5px]">{r}</span>
              <span className="text-[9.5px]">{g}</span>
              <span className="text-[9.5px]">{b}</span>
            </>
          )}
        </div>,
      )
    }
    rows.push(
      <div key={j} className="grid grid-cols-7 gap-[3px]">
        {cells}
      </div>,
    )
  }
  return <div className="space-y-[3px]">{rows}</div>
}

export default function PixelVsSemanticLab() {
  const st = useAsync<Assets>(async () => {
    const [c, m, b] = await Promise.all([loadImage('assets/ch1/cat.jpg'), loadImage('assets/ch1/cat-mask.png'), loadImage('assets/ch1/clutter-bg.jpg')])
    const mi = readPixels(m, W, H)
    const mask = new Uint8ClampedArray(W * H)
    for (let i = 0; i < W * H; i++) mask[i] = mi.data[i * 4]
    return { cat: readPixels(c, W, H), mask, bg: readPixels(b, W, H) }
  }, [])
  const [mode, setMode] = useState<Mode>('light')
  const [strength, setStrength] = useState(0.6)
  const [view, setView] = useState<'orig' | 'trans'>('trans')
  const [probe, setProbe] = useState({ x: 196, y: 212 })
  const [channel, setChannel] = useState<'rgb' | 'gray'>('rgb')

  const trans = useMemo(() => (st.data ? transform(st.data, mode, strength) : null), [st.data, mode, strength])
  const stats = useMemo(() => (st.data && trans ? diffStats(st.data.cat, trans) : null), [st.data, trans])
  useEffect(() => setView('trans'), [mode])

  const shown = view === 'orig' ? st.data?.cat ?? null : trans
  const onPointer = (p: PointerInfo) => {
    if (p.type === 'leave') return
    setProbe({ x: Math.round(Math.min(W - 1, Math.max(0, p.x))), y: Math.round(Math.min(H - 1, Math.max(0, p.y))) })
  }

  return (
    <LabCard
      eyebrow="LAB 1.1 · 视觉认知差异器"
      title="我们看到“一只猫”，计算机看到的是 120,000 个数"
      subtitle="把鼠标移到图像上，右侧放大镜显示该处 7×7 邻域的原始像素值；切换六种干扰，观察像素改变了多少——而语义从未改变。"
      notes={
        <>
          所有干扰都在浏览器中对同一张真实照片实时计算；“背景杂乱”使用 VOC 官方分割掩码把猫抠出后合成到另一张 VOC 照片上，“遮挡”用该照片的局部作为遮挡物。像素差异 = 三通道平均绝对差。
        </>
      }
      source={<>PASCAL VOC 2012 · 2007_000549（猫）与 2007_000762（餐桌场景）</>}
      toolbar={
        <Segmented
          size="sm"
          value={channel}
          onChange={setChannel}
          options={[
            { value: 'rgb', label: 'RGB' },
            { value: 'gray', label: '灰度' },
          ]}
        />
      }
    >
      {!st.data ? (
        <Loading height={420} />
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,300px)_minmax(0,1fr)]">
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="eyebrow text-faint">我们看到的</span>
              <Segmented
                size="sm"
                value={view}
                onChange={setView}
                options={[
                  { value: 'orig', label: '原图' },
                  { value: 'trans', label: '施加干扰' },
                ]}
              />
            </div>
            <CanvasView image={shown} onPointer={onPointer} cursor="crosshair">
              <rect x={probe.x - 3.5} y={probe.y - 3.5} width={7} height={7} fill="none" stroke="#ea580c" strokeWidth={1.5} />
              <circle cx={probe.x} cy={probe.y} r={14} fill="none" stroke="#fff" strokeWidth={1} strokeDasharray="3 3" />
            </CanvasView>
            <div className="mt-2 rounded-lg border border-jade-line bg-jade-soft px-3 py-2 text-[12.5px] text-jade-strong">
              语义标签始终是：<b>猫（VOC 类别 8 · cat）</b>
            </div>
          </div>

          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-[minmax(0,360px)_minmax(0,220px)]">
              <div>
                <div className="mb-2 flex items-baseline justify-between">
                  <span className="eyebrow text-faint">计算机看到的</span>
                  <span className="font-mono text-[11.5px] text-muted">
                    ({probe.x}, {probe.y}) · {W}×{H}×3
                  </span>
                </div>
                {shown && <PixelMatrix img={shown} x={probe.x} y={probe.y} channel={channel} />}
              </div>
              <div className="grid content-start gap-2">
                <Stat label="像素平均变化" value={stats ? ((stats.mean / 255) * 100).toFixed(1) : '–'} unit="%" accent="signal" sub="相对 0–255 量程" />
                <Stat label="显著改变的像素" value={stats ? (stats.changed * 100).toFixed(1) : '–'} unit="%" accent="signal" sub="平均差 > 25 的像素占比" />
                <Stat label="语义变化" value="0" accent="jade" sub="仍然是同一只猫" />
              </div>
            </div>

            <div className="rounded-[12px] border border-line-soft bg-[#fcfcfb] p-3">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span className="text-[12.5px] font-semibold text-ink">六大干扰</span>
                <span className="text-[12px] text-muted">{MODES.find((m) => m.value === mode)?.hint}</span>
              </div>
              <Segmented size="sm" value={mode} onChange={setMode} options={MODES.map((m) => ({ value: m.value, label: m.label }))} />
              <div className="mt-3 max-w-md">
                <Slider label="干扰强度" value={strength} min={0} max={1} step={0.01} onChange={setStrength} format={(v) => v.toFixed(2)} accent="signal" />
              </div>
            </div>
            <IntraClass />
          </div>
        </div>
      )}
    </LabCard>
  )
}

/** Real cats from VOC and CIFAR-10: the seventh difficulty, intra-class variation. */
function IntraClass() {
  const st = useJson<{ vocCats: { src: string; ref: string }[]; cifarCats: { src: string } }>('assets/ch1/ch1.json')
  if (!st.data) return null
  const d = st.data
  return (
    <div>
      <div className="mb-1.5 flex items-baseline gap-2">
        <span className="text-[12.5px] font-semibold text-ink">类内差异</span>
        <span className="text-[12px] text-muted">同属“猫”的真实样本：品种、姿态、分辨率都不同</span>
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {d.vocCats.map((c) => (
          <img key={c.src} src={asset(c.src)} title={c.ref} className="h-20 shrink-0 rounded-md border border-line object-cover" alt="" />
        ))}
        <img src={asset(d.cifarCats.src)} title="CIFAR-10 test · cat" className="pixelated h-20 shrink-0 rounded-md border border-line" style={{ width: 'auto' }} alt="" />
      </div>
      <div className="mt-1 font-mono text-[10.5px] text-faint">VOC 2012 · 2007_000528 / 000876 / 001185 / 000549 ｜ CIFAR-10 test · cat（32×32）</div>
    </div>
  )
}
