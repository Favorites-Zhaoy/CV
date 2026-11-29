import { useMemo, useRef, useState } from 'react'
import { CanvasView, Loading, type PointerInfo } from '@/components/common/Figure'
import { LabCard } from '@/components/common/LabCard'
import { MathBlock } from '@/components/common/MathBlock'
import { Slider, Stat } from '@/components/common/controls'
import { BINS, cellHistograms } from '@/lib/cv/hog'
import { useAsync } from '@/lib/hooks'
import { loadImage, readPixels, toGray, type Gray } from '@/lib/image'

/** anchor positions of 6 parts on the 2× resolution grid (128×256), in pixels — schematic */
const PARTS = [
  { name: '头', x: 44, y: 8, w: 40, h: 40 },
  { name: '左肩', x: 14, y: 46, w: 44, h: 44 },
  { name: '右肩', x: 70, y: 46, w: 44, h: 44 },
  { name: '躯干', x: 34, y: 92, w: 60, h: 60 },
  { name: '左腿', x: 22, y: 156, w: 40, h: 88 },
  { name: '右腿', x: 66, y: 156, w: 40, h: 88 },
]

function Glyphs({ g, cell, color }: { g: Gray; cell: number; color: string }) {
  const h = useMemo(() => cellHistograms(g, cell), [g, cell])
  let max = 0
  for (const v of h.hist) max = Math.max(max, v)
  const out = []
  for (let k = 0; k < h.cw * h.chh; k++) {
    const cx = (k % h.cw) * cell + cell / 2
    const cy = Math.floor(k / h.cw) * cell + cell / 2
    for (let b = 0; b < BINS; b++) {
      const v = h.hist[k * BINS + b] / max
      if (v < 0.06) continue
      const a = ((b * 20 + 90) * Math.PI) / 180
      const L = (cell / 2) * 0.95 * Math.sqrt(v)
      out.push(<line key={`${k}-${b}`} x1={cx - L * Math.cos(a)} y1={cy - L * Math.sin(a)} x2={cx + L * Math.cos(a)} y2={cy + L * Math.sin(a)} stroke={color} strokeWidth={cell / 14} strokeOpacity={0.3 + 0.7 * v} strokeLinecap="round" />)
    }
  }
  return <>{out}</>
}

export default function DPMLab() {
  const data = useAsync(async () => {
    const im = await loadImage('assets/ch2/pedestrian-64x128.png')
    const small = readPixels(im, 64, 128)
    const big = readPixels(im, 128, 256)
    return { small, big, g1: toGray(small), g2: toGray(big) }
  }, [])
  const [off, setOff] = useState(PARTS.map(() => ({ dx: 0, dy: 0 })))
  const [d2, setD2] = useState(0.02)
  const drag = useRef<number | null>(null)
  if (!data.data) return <LabCard eyebrow="LAB 5.2d · DPM" title="可变形部件模型"><Loading /></LabCard>
  const costs = off.map((o) => d2 * (o.dx * o.dx + o.dy * o.dy))
  const total = costs.reduce((a, b) => a + b, 0)
  const onPointer = (p: PointerInfo) => {
    if (p.type === 'down') {
      const i = PARTS.findIndex((q, k) => p.x >= q.x + off[k].dx && p.x <= q.x + off[k].dx + q.w && p.y >= q.y + off[k].dy && p.y <= q.y + off[k].dy + q.h)
      drag.current = i >= 0 ? i : null
    } else if (p.type === 'move' && drag.current !== null && p.buttons) {
      const i = drag.current
      const q = PARTS[i]
      setOff((o) => o.map((v, k) => (k === i ? { dx: Math.round(Math.max(-30, Math.min(30, p.x - q.x - q.w / 2))), dy: Math.round(Math.max(-30, Math.min(30, p.y - q.y - q.h / 2))) } : v)))
    } else if (p.type === 'up') drag.current = null
  }
  return (
    <LabCard
      eyebrow="LAB 5.2d · 可变形部件模型 DPM"
      title="根滤波器看整体轮廓，部件滤波器在 2 倍分辨率上看细节，并为偏移付出形变代价"
      subtitle="左：在原分辨率（8×8 cell）上计算的 HOG，对应根滤波器；右：在 2 倍分辨率上计算的 HOG，对应部件滤波器。拖动右图中的部件框，观察二次形变代价如何随偏移增长。"
      accent="signal"
      notes="两幅 HOG 图都是对同一真实行人图像实时计算的；部件的位置与形变系数为示意（本页未加载训练好的 DPM 模型参数），用于说明得分公式中“部件响应 − 形变代价”的权衡。DPM 实际使用 31 维的改进 HOG 与 Latent SVM 训练。"
      source="PASCAL VOC 2012 · 2007_001585 中的行人"
    >
      <div className="grid gap-6 lg:grid-cols-[180px_250px_minmax(0,1fr)]">
        <div>
          <div className="mb-1 text-[12px] font-medium text-ink-2">根滤波器层（64×128，8 px cell）</div>
          <CanvasView image={data.data.small} pixelated>
            <rect x={0} y={0} width={64} height={128} fill="#000" fillOpacity={0.55} />
            <Glyphs g={data.data.g1} cell={8} color="#facc15" />
            <rect x={0.5} y={0.5} width={63} height={127} fill="none" stroke="#2563eb" strokeWidth={1.2} />
          </CanvasView>
        </div>
        <div>
          <div className="mb-1 text-[12px] font-medium text-ink-2">部件滤波器层（2 倍分辨率，同样 8 px cell）</div>
          <CanvasView image={data.data.big} pixelated onPointer={onPointer} cursor="grab">
            <rect x={0} y={0} width={128} height={256} fill="#000" fillOpacity={0.55} />
            <Glyphs g={data.data.g2} cell={8} color="#fb923c" />
            {PARTS.map((q, i) => (
              <g key={q.name}>
                <rect x={q.x} y={q.y} width={q.w} height={q.h} fill="none" stroke="#fff" strokeOpacity={0.4} strokeDasharray="3 2" />
                <line x1={q.x + q.w / 2} y1={q.y + q.h / 2} x2={q.x + q.w / 2 + off[i].dx} y2={q.y + q.h / 2 + off[i].dy} stroke="#ef4444" strokeWidth={1.2} />
                <rect x={q.x + off[i].dx} y={q.y + off[i].dy} width={q.w} height={q.h} fill="#ea580c" fillOpacity={0.08} stroke="#ea580c" strokeWidth={1.6} />
                <text x={q.x + off[i].dx + 3} y={q.y + off[i].dy + 11} fontSize={9} fill="#fff">
                  {q.name}
                </text>
              </g>
            ))}
          </CanvasView>
        </div>
        <div className="space-y-3">
          <MathBlock tex={`\\text{score}=F_0\\cdot\\phi(p_0)+\\sum_{i=1}^{6}\\Big[F_i\\cdot\\phi(p_i)-d\\,(dx_i^2+dy_i^2)\\Big]+b`} />
          <Slider label="形变系数 d（示意）" value={d2} min={0.005} max={0.08} step={0.005} onChange={setD2} format={(v) => v.toFixed(3)} accent="signal" />
          <div className="space-y-1">
            {PARTS.map((q, i) => (
              <div key={q.name} className="grid grid-cols-[48px_minmax(0,1fr)_74px] items-center gap-2 text-[12px]">
                <span className="text-ink-2">{q.name}</span>
                <div className="h-2.5 rounded-full bg-[#f1f1f0]">
                  <div className="h-full rounded-full bg-signal" style={{ width: `${Math.min(100, costs[i] * 3)}%` }} />
                </div>
                <span className="text-right font-mono text-[11px] text-muted">
                  ({off[i].dx},{off[i].dy}) {costs[i].toFixed(1)}
                </span>
              </div>
            ))}
          </div>
          <Stat label="形变代价总和" value={total.toFixed(1)} accent="signal" sub="从总得分中扣除" />
          <div className="rounded-[12px] border border-line-soft bg-[#fcfcfb] p-3 text-[12.5px] leading-relaxed text-ink-2">
            检测时，每个部件在锚点附近寻找使“响应 − 形变代价”最大的位置（距离变换可以高效完成这一步），所以人抬手、迈腿时部件可以挪动位置，但挪得越远代价越高——这就是 DPM 能适应姿态变化的原因。它的缺点是无法适应大幅旋转、特征仍需人工设计。
          </div>
        </div>
      </div>
    </LabCard>
  )
}
