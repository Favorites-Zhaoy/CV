import { useMemo, useRef, useState } from 'react'
import { ImageOverlay, Loading, type PointerInfo } from '@/components/common/Figure'
import { LabCard } from '@/components/common/LabCard'
import { Segmented, Slider, Stat } from '@/components/common/controls'
import { asset } from '@/lib/assets'
import { cmap } from '@/lib/canvas'
import { roiAlign, roiPool, type PoolCell } from '@/lib/cv/roi'
import { useAsync, useJson } from '@/lib/hooks'
import { loadImage, readPixels, type Gray } from '@/lib/image'

interface VS {
  id: string
  src: string
  w: number
  h: number
  objects: { name: string; box: number[] }[]
  feature: { src: string; w: number; h: number; stride: number; layer: string }
}

function Bins({ cells, k, title, color }: { cells: PoolCell[]; k: number; title: string; color: string }) {
  return (
    <div>
      <div className="mb-1 text-[11.5px] font-medium" style={{ color }}>
        {title}
      </div>
      <div className="inline-grid gap-[2px]" style={{ gridTemplateColumns: `repeat(${k}, 30px)` }}>
        {cells.map((c, i) => {
          const [r, g, b] = cmap('viridis', c.value)
          return (
            <div key={i} className="flex items-center justify-center rounded-[3px] font-mono text-[9.5px]" style={{ height: 30, background: `rgb(${r | 0},${g | 0},${b | 0})`, color: c.value > 0.55 ? '#18181b' : '#fff' }}>
              {c.value.toFixed(2)}
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default function RoIAlignLab() {
  const meta = useJson<Record<string, VS>>('assets/ch5/voc-samples.json')
  const s = meta.data?.roi
  const feat = useAsync(async () => {
    if (!s) return null
    const id = readPixels(await loadImage(s.feature.src))
    const g: Gray = { w: id.width, h: id.height, data: new Float32Array(id.width * id.height) }
    for (let i = 0; i < g.data.length; i++) g.data[i] = id.data[i * 4] / 255
    return g
  }, [s?.feature.src])
  const [k, setK] = useState(7)
  const [view, setView] = useState<'pool' | 'align'>('align')
  const [roi, setRoi] = useState<[number, number, number, number] | null>(null)
  const drag = useRef<{ x: number; y: number; b: [number, number, number, number]; mode: 'move' | 'new' } | null>(null)

  const box = roi ?? (s ? (s.objects[0].box as [number, number, number, number]) : null)
  const res = useMemo(() => {
    if (!feat.data || !s || !box) return null
    const st = s.feature.stride
    const fr = { x1: box[0] / st, y1: box[1] / st, x2: box[2] / st, y2: box[3] / st }
    const pool = roiPool(feat.data, fr, k)
    const align = roiAlign(feat.data, fr, k, 2)
    const q = pool.quantised
    const err = Math.max(Math.abs(q.x1 - fr.x1), Math.abs(q.y1 - fr.y1), Math.abs(q.x2 + 1 - fr.x2), Math.abs(q.y2 + 1 - fr.y2)) * st
    return { fr, pool, align, err }
  }, [feat.data, s, box, k])

  if (!s || !feat.data || !box || !res) return <LabCard eyebrow="LAB 5.3b · RoIAlign" title="RoIPool vs RoIAlign"><Loading /></LabCard>
  const st = s.feature.stride
  const onPointer = (p: PointerInfo) => {
    if (p.type === 'down') {
      const inside = p.x > box[0] && p.x < box[2] && p.y > box[1] && p.y < box[3]
      drag.current = { x: p.x, y: p.y, b: box, mode: inside ? 'move' : 'new' }
      if (!inside) setRoi([p.x, p.y, p.x + 8, p.y + 8])
    } else if (p.type === 'move' && drag.current && p.buttons) {
      const d = drag.current
      if (d.mode === 'move') {
        const dx = p.x - d.x
        const dy = p.y - d.y
        setRoi([d.b[0] + dx, d.b[1] + dy, d.b[2] + dx, d.b[3] + dy])
      } else setRoi([Math.min(d.x, p.x), Math.min(d.y, p.y), Math.max(d.x, p.x) + 1, Math.max(d.y, p.y) + 1])
    } else if (p.type === 'up') drag.current = null
  }
  const cells = view === 'pool' ? res.pool.cells : res.align
  return (
    <LabCard
      eyebrow="LAB 5.3b · RoIPool vs RoIAlign"
      title="同一个候选框，映射到步长 16 的真实特征图上：取整 vs 双线性插值"
      subtitle="特征图是 ResNet-18（ImageNet 预训练）在这张 VOC 图像上 layer3 输出的 256 个通道的均值，分辨率为原图的 1/16。拖动或重新框选候选区域，对比两种池化如何划分 bin、在哪里取值。"
      accent="signal"
      toolbar={
        <Segmented
          size="sm"
          value={view}
          onChange={setView}
          accent="signal"
          options={[
            { value: 'pool', label: 'RoIPool（两次量化）' },
            { value: 'align', label: 'RoIAlign（无量化）' },
          ]}
        />
      }
      notes="RoIPool：先把 RoI 坐标四舍五入到整数特征格，再把每个 bin 的边界向下 / 向上取整，在 bin 内取最大值。RoIAlign：保留浮点坐标，每个 bin 放 2×2 个采样点，用双线性插值取值后平均。特征图由 scripts/build_misc.py 用 torchvision 计算。"
      source={`PASCAL VOC 2012 · ${s.id} · ${s.feature.layer}`}
    >
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_300px]">
        <div>
          <div className="mb-1 text-[12px] text-muted">原图上的候选框（拖动 / 在空白处框选新框）</div>
          <ImageOverlay src={s.src} w={s.w} h={s.h} onPointer={onPointer} cursor="move">
            <rect x={box[0]} y={box[1]} width={box[2] - box[0]} height={box[3] - box[1]} fill="#ea580c" fillOpacity={0.1} stroke="#ea580c" strokeWidth={3} />
            {view === 'pool' && (
              <rect x={res.pool.quantised.x1 * st} y={res.pool.quantised.y1 * st} width={(res.pool.quantised.x2 + 1 - res.pool.quantised.x1) * st} height={(res.pool.quantised.y2 + 1 - res.pool.quantised.y1) * st} fill="none" stroke="#2563eb" strokeWidth={2.5} strokeDasharray="8 5" />
            )}
          </ImageOverlay>
        </div>
        <div>
          <div className="mb-1 text-[12px] text-muted">
            特征图 {s.feature.w}×{s.feature.h}（每格 = 原图 {st}×{st} 像素）
          </div>
          <div className="relative w-full overflow-hidden rounded-[10px] border border-line" style={{ aspectRatio: `${s.feature.w} / ${s.feature.h}` }}>
            <img src={asset(s.feature.src)} className="pixelated absolute inset-0 h-full w-full" style={{ filter: 'grayscale(1)' }} alt="" />
            <svg viewBox={`0 0 ${s.feature.w} ${s.feature.h}`} className="absolute inset-0 h-full w-full">
              {Array.from({ length: s.feature.w + 1 }, (_, i) => (
                <line key={`v${i}`} x1={i} x2={i} y1={0} y2={s.feature.h} stroke="#fff" strokeOpacity={0.25} strokeWidth={0.03} />
              ))}
              {Array.from({ length: s.feature.h + 1 }, (_, i) => (
                <line key={`h${i}`} y1={i} y2={i} x1={0} x2={s.feature.w} stroke="#fff" strokeOpacity={0.25} strokeWidth={0.03} />
              ))}
              <rect x={res.fr.x1} y={res.fr.y1} width={res.fr.x2 - res.fr.x1} height={res.fr.y2 - res.fr.y1} fill="none" stroke="#ea580c" strokeWidth={0.12} />
              {cells.map((c, i) => (
                <rect key={i} x={c.x1} y={c.y1} width={c.x2 - c.x1} height={c.y2 - c.y1} fill="none" stroke={view === 'pool' ? '#3b82f6' : '#10b981'} strokeWidth={0.06} />
              ))}
              {view === 'align' && res.align.flatMap((c, i) => (c.samples ?? []).map(([x, y], j) => <circle key={`${i}-${j}`} cx={x} cy={y} r={0.12} fill="#facc15" />))}
            </svg>
          </div>
          <div className="mt-1 text-[11.5px] text-muted">橙框 = 浮点 RoI；{view === 'pool' ? '蓝线 = 量化后的 bin（整数格边界）' : '绿线 = 等分的浮点 bin，黄点 = 双线性插值的采样点'}</div>
        </div>
        <div className="space-y-3">
          <Slider label="输出尺寸 k×k" value={k} min={2} max={7} onChange={setK} format={(v) => `${v}×${v}`} accent="signal" />
          <div className="grid grid-cols-2 gap-2">
            <Stat label="RoI（特征图坐标）" value={`${res.fr.x1.toFixed(2)}`} sub={`x1；宽 ${(res.fr.x2 - res.fr.x1).toFixed(2)} 格`} />
            <Stat label="量化带来的最大偏移" value={res.err.toFixed(1)} unit="px" accent="signal" sub="换算回原图像素" />
          </div>
          <Bins cells={res.pool.cells} k={k} title="RoIPool 输出（bin 内最大值）" color="#2563eb" />
          <Bins cells={res.align} k={k} title="RoIAlign 输出（4 点双线性平均）" color="#059669" />
        </div>
      </div>
    </LabCard>
  )
}
