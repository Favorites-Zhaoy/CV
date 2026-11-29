import { useEffect, useMemo, useState } from 'react'
import { CanvasView, Loading, type PointerInfo } from '@/components/common/Figure'
import { LabCard } from '@/components/common/LabCard'
import { MathBlock } from '@/components/common/MathBlock'
import { Segmented, StepControls } from '@/components/common/controls'
import { grayToImageData } from '@/lib/canvas'
import { correlate, KERNELS, pool, type Kernel } from '@/lib/cv/filters'
import { useAsync, useTicker } from '@/lib/hooks'
import { loadImage, readPixels, toGray, type Gray } from '@/lib/image'

const PRESETS: { value: keyof typeof KERNELS; label: string }[] = [
  { value: 'sobelX', label: 'Sobel x' },
  { value: 'sobelY', label: 'Sobel y' },
  { value: 'laplacian', label: 'Laplacian' },
  { value: 'box', label: '均值' },
  { value: 'gaussian', label: '高斯' },
  { value: 'sharpen', label: '锐化' },
]
const N = 8

function cellBg(v: number, lo: number, hi: number) {
  const t = (v - lo) / (hi - lo || 1)
  const c = Math.round(255 - t * 200)
  return `rgb(${c},${c},${c})`
}

function Matrix({
  data,
  rows,
  cols,
  hl,
  fmt = (v: number) => String(Math.round(v)),
  color,
  size = 34,
  title,
}: {
  data: number[]
  rows: number
  cols: number
  hl?: (r: number, c: number) => 'window' | 'center' | 'done' | 'current' | null
  fmt?: (v: number) => string
  color?: (v: number) => string
  size?: number
  title?: string
}) {
  const lo = Math.min(...data)
  const hi = Math.max(...data)
  return (
    <div>
      {title && <div className="mb-1 text-[11.5px] font-medium text-muted">{title}</div>}
      <div className="inline-grid gap-[2px]" style={{ gridTemplateColumns: `repeat(${cols}, ${size}px)` }}>
        {Array.from({ length: rows * cols }, (_, i) => {
          const r = Math.floor(i / cols)
          const c = i % cols
          const v = data[i]
          const h = hl?.(r, c)
          const bg = color ? color(v) : cellBg(v, lo, hi)
          const dark = !color && (v - lo) / (hi - lo || 1) > 0.55
          return (
            <div
              key={i}
              className={`flex items-center justify-center rounded-[4px] font-mono text-[10.5px] tabular-nums transition-all ${
                h === 'window' ? 'ring-2 ring-signal ring-inset' : h === 'current' ? 'ring-2 ring-cobalt ring-inset' : ''
              } ${h === null && hl ? 'opacity-55' : ''}`}
              style={{ height: size, background: h === 'current' ? '#dbeafe' : bg, color: dark ? '#fff' : '#18181b' }}
            >
              {Number.isNaN(v) ? '' : fmt(v)}
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default function ConvPoolLab() {
  const img = useAsync(async () => toGray(readPixels(await loadImage('assets/ch2/rice.png'))), [])
  const [kname, setKname] = useState<keyof typeof KERNELS>('sobelX')
  const [stride, setStride] = useState(1)
  const [pad, setPad] = useState(0)
  const [poolMode, setPoolMode] = useState<'max' | 'avg'>('max')
  const [origin, setOrigin] = useState({ x: 120, y: 96 })
  const [k, setK] = useState(0)
  const [playing, setPlaying] = useState(false)
  const kernel: Kernel = KERNELS[kname]

  const patch = useMemo(() => {
    if (!img.data) return []
    const out: number[] = []
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) out.push(img.data.data[(origin.y + y) * img.data.w + origin.x + x])
    return out
  }, [img.data, origin])

  // padded input
  const P = N + 2 * pad
  const padded = useMemo(() => {
    const out: number[] = []
    for (let y = 0; y < P; y++)
      for (let x = 0; x < P; x++) {
        const yy = y - pad
        const xx = x - pad
        out.push(yy < 0 || xx < 0 || yy >= N || xx >= N ? 0 : patch[yy * N + xx])
      }
    return out
  }, [patch, P, pad])
  const O = Math.floor((N + 2 * pad - 3) / stride) + 1
  const conv = useMemo(() => {
    const out: number[] = []
    for (let r = 0; r < O; r++)
      for (let c = 0; c < O; c++) {
        let s = 0
        for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) s += padded[(r * stride + j) * P + c * stride + i] * kernel.data[j * 3 + i]
        out.push(s)
      }
    return out
  }, [padded, O, stride, P, kernel])
  const total = O * O
  useEffect(() => setK(0), [kname, stride, pad, origin])
  useTicker(playing, () => {
    setK((v) => {
      if (v >= total - 1) {
        setPlaying(false)
        return v
      }
      return v + 1
    })
  }, 420)

  const convDone = k >= total - 1
  const r = Math.floor(k / O)
  const c = k % O
  const win = Array.from({ length: 9 }, (_, i) => padded[(r * stride + Math.floor(i / 3)) * P + c * stride + (i % 3)])
  const prods = win.map((v, i) => v * kernel.data[i])

  const PO = Math.floor(O / 2)
  const pooled = useMemo(() => {
    const out: number[] = []
    for (let y = 0; y < PO; y++)
      for (let x = 0; x < PO; x++) {
        const vs = [conv[2 * y * O + 2 * x], conv[2 * y * O + 2 * x + 1], conv[(2 * y + 1) * O + 2 * x], conv[(2 * y + 1) * O + 2 * x + 1]]
        out.push(poolMode === 'max' ? Math.max(...vs) : vs.reduce((a, b) => a + b, 0) / 4)
      }
    return out
  }, [conv, O, PO, poolMode])
  const [pk, setPk] = useState(0)

  const full = useMemo(() => {
    if (!img.data) return null
    const g = correlate(img.data, kernel)
    const edge = kname.startsWith('sobel') || kname === 'laplacian'
    const shown: Gray = edge ? { ...g, data: g.data.map(Math.abs) } : g
    const pooledImg = pool(shown, 2, poolMode)
    return { conv: grayToImageData(shown, edge ? { min: 0 } : { min: 0, max: 255 }), pool: grayToImageData(pooledImg, edge ? { min: 0 } : { min: 0, max: 255 }), pw: pooledImg.w, ph: pooledImg.h }
  }, [img.data, kernel, kname, poolMode])
  const src = useMemo(() => (img.data ? grayToImageData(img.data, { min: 0, max: 255 }) : null), [img.data])

  if (!img.data || !src || !full) return <LabCard eyebrow="LAB 2.5 · 卷积与池化" title="卷积与池化"><Loading /></LabCard>
  const onPick = (p: PointerInfo) => p.type === 'down' && setOrigin({ x: Math.max(0, Math.min(img.data!.w - N, Math.round(p.x - N / 2))), y: Math.max(0, Math.min(img.data!.h - N, Math.round(p.y - N / 2))) })
  const pr = Math.floor(pk / Math.max(1, PO))
  const pc = pk % Math.max(1, PO)

  return (
    <LabCard
      eyebrow="LAB 2.5 · 卷积与池化"
      title="r_ij = Σ i_kl · f_kl：在真实图像块上一步步算"
      subtitle="点击左下角原图选择一个 8×8 图像块；选择卷积模板、步长与填充，单步观察每个输出值的乘加过程，再对卷积结果做 2×2 池化。"
      toolbar={<StepControls onStep={() => setK((v) => Math.min(total - 1, v + 1))} playing={playing} onTogglePlay={() => setPlaying((v) => !v)} onReset={() => (setPlaying(false), setK(0))} stepLabel="下一位置" />}
      notes="与深度学习框架一致，这里的“卷积”不翻转模板（严格说是互相关）。整图结果对边缘类模板显示绝对值。填充（padding）补 0。"
      source="课程上机素材 rice.png（254×257 灰度）"
    >
      <div className="mb-4 flex flex-wrap items-center gap-4">
        <Segmented size="sm" value={kname} onChange={setKname} options={PRESETS} />
        <Segmented size="sm" value={stride} onChange={setStride} options={[{ value: 1, label: '步长 1' }, { value: 2, label: '步长 2' }]} />
        <Segmented size="sm" value={pad} onChange={setPad} options={[{ value: 0, label: '填充 0' }, { value: 1, label: '填充 1' }]} />
      </div>
      <div className="grid gap-6 xl:grid-cols-[auto_auto_minmax(0,1fr)]">
        <Matrix
          title={`输入 ${P}×${P}${pad ? '（含 0 填充）' : ''}`}
          data={padded}
          rows={P}
          cols={P}
          size={P > 8 ? 30 : 34}
          hl={(y, x) => (y >= r * stride && y < r * stride + 3 && x >= c * stride && x < c * stride + 3 ? 'window' : null)}
        />
        <div className="space-y-3">
          <Matrix title="卷积模板 f" data={kernel.data} rows={3} cols={3} fmt={(v) => (Number.isInteger(v) ? String(v) : v.toFixed(3))} color={(v) => (v > 0 ? '#ffedd5' : v < 0 ? '#dbeafe' : '#f4f4f5')} size={44} />
          <Matrix title="逐元素乘积 i·f" data={prods} rows={3} cols={3} fmt={(v) => (Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(1))} color={(v) => (v > 0 ? '#ffedd5' : v < 0 ? '#dbeafe' : '#f4f4f5')} size={44} />
          <div className="rounded-md bg-ink px-3 py-1.5 font-mono text-[12.5px] text-white">
            r[{r},{c}] = Σ = {conv[k].toFixed(1)}
          </div>
        </div>
        <div className="space-y-4">
          <div className="flex flex-wrap items-start gap-5">
            <Matrix title={`卷积输出 ${O}×${O}`} data={conv.map((v, i) => (i <= k ? v : NaN))} rows={O} cols={O} fmt={(v) => v.toFixed(0)} hl={(y, x) => (convDone ? (Math.floor(y / 2) === pr && Math.floor(x / 2) === pc && y < 2 * PO && x < 2 * PO ? 'window' : 'done') : y * O + x === k ? 'current' : null)} color={(v) => (Number.isNaN(v) ? '#f4f4f5' : v > 0 ? `rgba(234,88,12,${Math.min(0.85, Math.abs(v) / 400 + 0.08)})` : `rgba(37,99,235,${Math.min(0.85, Math.abs(v) / 400 + 0.08)})`)} />
            {PO > 0 && !convDone && (
              <div className="max-w-[200px] rounded-lg border border-dashed border-line p-3 text-[12px] text-muted">
                卷积还剩 {total - 1 - k} 个位置；完成后在这里对卷积输出做 2×2 池化。
              </div>
            )}
            {PO > 0 && convDone && (
              <div>
                <div className="mb-1 flex items-center gap-2">
                  <Segmented size="sm" value={poolMode} onChange={setPoolMode} options={[{ value: 'max', label: '最大池化' }, { value: 'avg', label: '平均池化' }]} />
                </div>
                <Matrix title={`2×2 池化，步长 2 → ${PO}×${PO}`} data={pooled} rows={PO} cols={PO} fmt={(v) => v.toFixed(0)} hl={(y, x) => (y === pr && x === pc ? 'current' : null)} color={() => '#ecfdf5'} size={40} />
                <div className="mt-1 flex gap-1">
                  {Array.from({ length: PO * PO }, (_, i) => (
                    <button key={i} type="button" onClick={() => setPk(i)} className={`h-5 w-5 rounded text-[10px] ${i === pk ? 'bg-jade text-white' : 'bg-[#f4f4f5] text-muted'}`}>
                      {i + 1}
                    </button>
                  ))}
                </div>
                <div className="mt-1 text-[11.5px] text-muted">
                  第 {pk + 1} 个输出取卷积输出第 {2 * pr}–{2 * pr + 1} 行、{2 * pc}–{2 * pc + 1} 列，各窗口互不重叠
                </div>
              </div>
            )}
          </div>
          <MathBlock tex={`o_{\\text{size}}=\\left\\lfloor\\frac{${N}+2\\times${pad}-3}{${stride}}\\right\\rfloor+1=${O}`} />
        </div>
      </div>
      <div className="mt-6 grid gap-4 border-t border-line-soft pt-5 sm:grid-cols-3">
        <div>
          <CanvasView image={src} onPointer={onPick} cursor="pointer" label="原图（点击选块）">
            <rect x={origin.x} y={origin.y} width={N} height={N} fill="none" stroke="#ea580c" strokeWidth={2} />
          </CanvasView>
        </div>
        <CanvasView image={full.conv} label="整图卷积" />
        <CanvasView image={full.pool} width={full.pw} height={full.ph} pixelated label={`池化后 ${full.pw}×${full.ph}`} />
      </div>
    </LabCard>
  )
}
