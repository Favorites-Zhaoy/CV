import { useMemo, useState } from 'react'
import { BarChart } from '@/components/common/Charts'
import { CanvasView, Loading, type PointerInfo } from '@/components/common/Figure'
import { LabCard } from '@/components/common/LabCard'
import { Badge, Segmented, Slider } from '@/components/common/controls'
import { categoricalRGB } from '@/lib/canvas'
import { lbpAt, lbpHist, lbpImage, LBP_OFFSETS, transitions, UNIFORM_CODES, UNIFORM_MAP } from '@/lib/cv/lbp'
import { useAsync } from '@/lib/hooks'
import { loadImage, readPixels, toGray } from '@/lib/image'

/** 8 dots on a ring, filled = 1. Bit p follows LBP_OFFSETS (clockwise from top-left). */
function Ring({ code, size = 26, active }: { code: number; size?: number; active?: boolean }) {
  const r = size / 2 - 3
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      {LBP_OFFSETS.map(([dx, dy], p) => {
        const a = Math.atan2(dy, dx)
        const on = (code >> p) & 1
        return (
          <circle
            key={p}
            cx={size / 2 + r * Math.cos(a)}
            cy={size / 2 + r * Math.sin(a)}
            r={2.4}
            fill={on ? (active ? '#ea580c' : '#18181b') : '#fff'}
            stroke={active ? '#ea580c' : '#a1a1aa'}
            strokeWidth={1}
          />
        )
      })}
    </svg>
  )
}

export default function LBPLab() {
  const img = useAsync(async () => toGray(readPixels(await loadImage('assets/ch2/lena-256.jpg'))), [])
  const [p, setP] = useState({ x: 132, y: 120 })
  const [view, setView] = useState<'code' | 'uniform'>('code')
  const [cell, setCell] = useState(32)
  const codes = useMemo(() => (img.data ? lbpImage(img.data) : null), [img.data])
  const lbpView = useMemo(() => {
    if (!codes || !img.data) return null
    const id = new ImageData(img.data.w, img.data.h)
    for (let i = 0; i < codes.length; i++) {
      let r: number, g: number, b: number
      if (view === 'code') r = g = b = codes[i]
      else {
        const u = UNIFORM_MAP[codes[i]]
        ;[r, g, b] = u === 58 ? [24, 24, 27] : categoricalRGB(u + 3)
      }
      id.data[i * 4] = r
      id.data[i * 4 + 1] = g
      id.data[i * 4 + 2] = b
      id.data[i * 4 + 3] = 255
    }
    return id
  }, [codes, img.data, view])
  const gray = useMemo(() => {
    if (!img.data) return null
    const id = new ImageData(img.data.w, img.data.h)
    img.data.data.forEach((v, i) => {
      id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = v
      id.data[i * 4 + 3] = 255
    })
    return id
  }, [img.data])

  if (!img.data || !codes) return <LabCard eyebrow="LAB 2.3a · LBP" title="局部二值模式"><Loading /></LabCard>
  const g = img.data
  const { code, bits, neigh } = lbpAt(g, p.x, p.y)
  const center = g.data[p.y * g.w + p.x]
  const trans = transitions(code)
  const uniform = trans <= 2
  const half = cell / 2
  const x0 = Math.max(0, Math.min(g.w - cell, p.x - half))
  const y0 = Math.max(0, Math.min(g.h - cell, p.y - half))
  const hist = lbpHist(codes, g.w, x0, y0, x0 + cell, y0 + cell)
  const uniformCount = hist.slice(0, 58).reduce((a, b) => a + b, 0)
  const onPointer = (e: PointerInfo) => e.type !== 'leave' && setP({ x: Math.max(1, Math.min(g.w - 2, Math.round(e.x))), y: Math.max(1, Math.min(g.h - 2, Math.round(e.y))) })

  // 3×3 grid in visual order with bit indices
  const grid: (number | 'c')[][] = [
    [0, 1, 2],
    [7, 'c', 3],
    [6, 5, 4],
  ]
  const bitString = bits
    .slice()
    .map(String)
    .join('')

  return (
    <LabCard
      eyebrow="LAB 2.3a · LBP 局部二值模式"
      title="3×3 邻域 → 8 位二进制 → 59 维均衡模式直方图"
      subtitle="在图上移动鼠标选择像素：邻域值 ≥ 中心记 1，否则记 0；跳变次数 ≤ 2 的为 58 种均衡模式之一，其余并为一类。"
      toolbar={
        <Segmented
          size="sm"
          value={view}
          onChange={setView}
          options={[
            { value: 'uniform', label: '均衡模式着色' },
            { value: 'code', label: 'LBP 码灰度' },
          ]}
        />
      }
      notes="比特顺序：从左上角开始顺时针 p = 0…7，LBP = Σ s(g_p − g_c)·2^p。直方图统计以所选像素为中心的方形区域。所有计算在浏览器中进行。"
      source="课程上机素材 lena.png（灰度化，256×256）"
    >
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.1fr)]">
        <div>
          <CanvasView image={gray} onPointer={onPointer} cursor="crosshair" label="灰度原图">
            <rect x={x0} y={y0} width={cell} height={cell} fill="none" stroke="#2563eb" strokeWidth={1} strokeDasharray="3 2" />
            <rect x={p.x - 1.5} y={p.y - 1.5} width={3} height={3} fill="none" stroke="#ea580c" strokeWidth={1} />
          </CanvasView>
        </div>
        <div>
          <CanvasView image={lbpView} onPointer={onPointer} cursor="crosshair" label={view === 'uniform' ? 'LBP（黑色 = 非均衡）' : 'LBP 码 0–255'}>
            <rect x={x0} y={y0} width={cell} height={cell} fill="none" stroke="#fff" strokeWidth={1} strokeDasharray="3 2" />
            <rect x={p.x - 1.5} y={p.y - 1.5} width={3} height={3} fill="none" stroke="#ea580c" strokeWidth={1} />
          </CanvasView>
        </div>
        <div className="space-y-3">
          <div className="flex items-start gap-4">
            <div className="grid grid-cols-3 gap-1">
              {grid.flat().map((k, i) => {
                const v = k === 'c' ? center : neigh[k]
                const b = k === 'c' ? null : bits[k]
                return (
                  <div
                    key={i}
                    className={`flex h-12 w-12 flex-col items-center justify-center rounded-md border font-mono ${k === 'c' ? 'border-signal bg-signal-soft' : b ? 'border-ink bg-ink text-white' : 'border-line bg-white text-ink'}`}
                  >
                    <span className="text-[12.5px] font-semibold">{Math.round(v)}</span>
                    <span className={`text-[9.5px] ${k === 'c' ? 'text-signal' : b ? 'text-white/70' : 'text-faint'}`}>{k === 'c' ? 'g_c' : `p${k} → ${b}`}</span>
                  </div>
                )
              })}
            </div>
            <div className="space-y-1.5 pt-1 font-mono text-[12px]">
              <div className="text-muted">二进制 p0…p7</div>
              <div className="text-[15px] font-semibold tracking-[0.15em] text-ink">{bitString}</div>
              <div className="text-muted">十进制 LBP = {code}</div>
              <div className="text-muted">跳变次数 = {trans}</div>
              {uniform ? <Badge accent="jade">均衡模式 #{UNIFORM_MAP[code]}</Badge> : <Badge accent="signal">非均衡 → 第 59 类</Badge>}
            </div>
          </div>
          <div>
            <div className="mb-1 flex items-baseline justify-between text-[12px]">
              <span className="font-medium text-ink-2">区域直方图（59 维）</span>
              <span className="font-mono text-muted">
                均衡占比 {((uniformCount / (cell * cell)) * 100).toFixed(1)}%
              </span>
            </div>
            <BarChart values={hist} height={80} highlight={UNIFORM_MAP[code]} barGap={0.12} color={(i) => (i === 58 ? '#52525b' : '#2563eb')} />
            <div className="mt-1 flex justify-between font-mono text-[10px] text-faint">
              <span>bin 0</span>
              <span>57</span>
              <span>58 非均衡</span>
            </div>
          </div>
          <Slider label="统计区域边长" value={cell} min={16} max={96} step={8} onChange={setCell} format={(v) => `${v} px`} />
        </div>
      </div>
      <div className="mt-5">
        <div className="mb-2 text-[12.5px] font-medium text-ink-2">58 种均衡模式（当前像素的模式以橙色高亮）</div>
        <div className="flex flex-wrap gap-1">
          {UNIFORM_CODES.map((c) => (
            <div key={c} className={`rounded-md border p-0.5 ${c === code ? 'border-signal bg-signal-soft' : 'border-transparent'}`} title={`${c} · ${c.toString(2).padStart(8, '0')}`}>
              <Ring code={c} active={c === code} />
            </div>
          ))}
        </div>
      </div>
    </LabCard>
  )
}
