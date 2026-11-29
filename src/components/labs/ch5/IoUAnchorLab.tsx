import { useMemo, useRef, useState } from 'react'
import { ImageOverlay, Loading, type PointerInfo } from '@/components/common/Figure'
import { LabCard } from '@/components/common/LabCard'
import { MathBlock } from '@/components/common/MathBlock'
import { Legend, Segmented, Slider, Stat } from '@/components/common/controls'
import { anchorsAt, area, intersect, iou, type Box } from '@/lib/cv/detect'
import { useJson } from '@/lib/hooks'

interface VS {
  id: string
  src: string
  w: number
  h: number
  objects: { name: string; box: number[] }[]
}

const RATIOS = [0.5, 1, 2]

function IoUPart({ s }: { s: VS }) {
  const gts = s.objects.map((o) => o.box as Box)
  const [gi, setGi] = useState(0)
  const g = gts[gi]
  const [pred, setPred] = useState<Box>([g[0] + 40, g[1] + 30, g[2] + 20, g[3] - 10])
  const drag = useRef<{ mode: 'move' | 'resize'; x: number; y: number; b: Box } | null>(null)
  const inter = intersect(pred, g)
  const ia = Math.max(0, area(inter))
  const u = area(pred) + area(g) - ia
  const v = iou(pred, g)
  const onPointer = (p: PointerInfo) => {
    if (p.type === 'down') {
      const nearCorner = Math.hypot(p.x - pred[2], p.y - pred[3]) < 22
      const inside = p.x > pred[0] && p.x < pred[2] && p.y > pred[1] && p.y < pred[3]
      if (nearCorner) drag.current = { mode: 'resize', x: p.x, y: p.y, b: pred }
      else if (inside) drag.current = { mode: 'move', x: p.x, y: p.y, b: pred }
      else {
        drag.current = { mode: 'resize', x: p.x, y: p.y, b: [p.x, p.y, p.x + 2, p.y + 2] }
        setPred([p.x, p.y, p.x + 2, p.y + 2])
      }
    } else if (p.type === 'move' && drag.current && p.buttons) {
      const d = drag.current
      const dx = p.x - d.x
      const dy = p.y - d.y
      if (d.mode === 'move') setPred([d.b[0] + dx, d.b[1] + dy, d.b[2] + dx, d.b[3] + dy])
      else setPred([d.b[0], d.b[1], Math.max(d.b[0] + 8, d.b[2] + dx), Math.max(d.b[1] + 8, d.b[3] + dy)])
    } else if (p.type === 'up') drag.current = null
  }
  const f = (x: number) => x.toFixed(0)
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div>
        <ImageOverlay src={s.src} w={s.w} h={s.h} onPointer={onPointer} cursor="move">
          {gts.map((b, i) => (
            <rect key={i} x={b[0]} y={b[1]} width={b[2] - b[0]} height={b[3] - b[1]} fill="none" stroke={i === gi ? '#2563eb' : '#93c5fd'} strokeWidth={i === gi ? 3 : 1.5} strokeDasharray={i === gi ? undefined : '6 4'} />
          ))}
          {ia > 0 && <rect x={inter[0]} y={inter[1]} width={inter[2] - inter[0]} height={inter[3] - inter[1]} fill="#059669" fillOpacity={0.35} />}
          <rect x={pred[0]} y={pred[1]} width={pred[2] - pred[0]} height={pred[3] - pred[1]} fill="#ea580c" fillOpacity={0.08} stroke="#ea580c" strokeWidth={3} />
          <circle cx={pred[2]} cy={pred[3]} r={7} fill="#fff" stroke="#ea580c" strokeWidth={3} />
        </ImageOverlay>
        <div className="mt-2">
          <Legend
            items={[
              { color: '#2563eb', label: 'GT 真实框（VOC XML）', shape: 'box' },
              { color: '#ea580c', label: '预测框：拖动移动，拖右下角缩放，空白处拖出新框', shape: 'box' },
              { color: '#059669', label: '交集 A∩B' },
            ]}
          />
        </div>
      </div>
      <div className="space-y-3">
        <div>
          <div className="mb-1 text-[12px] text-muted">与哪个 GT 计算</div>
          <Segmented size="sm" value={gi} onChange={setGi} options={s.objects.map((o, i) => ({ value: i, label: `${o.name} #${i + 1}` }))} />
        </div>
        <Stat label="IoU" value={v.toFixed(3)} accent={v >= 0.5 ? 'jade' : 'signal'} sub={v >= 0.5 ? '≥ 0.5：PASCAL VOC 判为正确检测' : '< 0.5：判为误检'} />
        <MathBlock tex={`\\frac{|A\\cap B|}{|A\\cup B|}=\\frac{${f(ia)}}{${f(area(pred))}+${f(area(g))}-${f(ia)}}=${v.toFixed(3)}`} />
        <div className="rounded-[12px] border border-line-soft bg-[#fcfcfb] p-3 font-mono text-[11.5px] leading-relaxed text-ink-2">
          <div className="text-muted">预测框的两种格式</div>
          <div>xyxy = ({f(pred[0])}, {f(pred[1])}, {f(pred[2])}, {f(pred[3])})</div>
          <div>
            xywh = ({f((pred[0] + pred[2]) / 2)}, {f((pred[1] + pred[3]) / 2)}, {f(pred[2] - pred[0])}, {f(pred[3] - pred[1])})
          </div>
          <div className="mt-1 text-muted">并集面积 = {f(u)} px²</div>
        </div>
      </div>
    </div>
  )
}

function AnchorPart({ s }: { s: VS }) {
  const gts = s.objects.map((o) => o.box as Box)
  const [stride, setStride] = useState(32)
  const [base, setBase] = useState(64)
  const [hover, setHover] = useState<{ cx: number; cy: number } | null>(null)
  const scales = [base, base * 2, base * 4]
  const res = useMemo(() => {
    const all: { b: Box; best: number; gi: number }[] = []
    for (let cy = stride / 2; cy < s.h; cy += stride)
      for (let cx = stride / 2; cx < s.w; cx += stride)
        for (const b of anchorsAt(cx, cy, scales, RATIOS)) {
          if (b[0] < 0 || b[1] < 0 || b[2] > s.w || b[3] > s.h) continue // cross-boundary anchors are ignored in training
          let best = 0
          let gi = -1
          gts.forEach((g, k) => {
            const v = iou(b, g)
            if (v > best) {
              best = v
              gi = k
            }
          })
          all.push({ b, best, gi })
        }
    // rule (a): for every GT the anchor with the highest IoU is positive
    const forced = new Set<number>()
    gts.forEach((g) => {
      let bi = -1
      let bv = -1
      all.forEach((a, i) => {
        const v = iou(a.b, g)
        if (v > bv) {
          bv = v
          bi = i
        }
      })
      if (bi >= 0) forced.add(bi)
    })
    const label = all.map((a, i) => (a.best > 0.7 || forced.has(i) ? 'pos' : a.best < 0.3 ? 'neg' : 'ign'))
    return { all, label, forced }
  }, [s, stride, base]) // eslint-disable-line react-hooks/exhaustive-deps
  const cnt = { pos: 0, neg: 0, ign: 0 }
  res.label.forEach((l) => cnt[l as keyof typeof cnt]++)
  const hv = hover ? anchorsAt(hover.cx, hover.cy, scales, RATIOS) : []
  const onPointer = (p: PointerInfo) => {
    if (p.type === 'leave') return setHover(null)
    setHover({ cx: Math.floor(p.x / stride) * stride + stride / 2, cy: Math.floor(p.y / stride) * stride + stride / 2 })
  }
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div>
        <ImageOverlay src={s.src} w={s.w} h={s.h} onPointer={onPointer} cursor="crosshair">
          {Array.from({ length: Math.ceil(s.w / stride) }, (_, i) => (
            <line key={`v${i}`} x1={i * stride} x2={i * stride} y1={0} y2={s.h} stroke="#fff" strokeOpacity={0.25} />
          ))}
          {Array.from({ length: Math.ceil(s.h / stride) }, (_, i) => (
            <line key={`h${i}`} y1={i * stride} y2={i * stride} x1={0} x2={s.w} stroke="#fff" strokeOpacity={0.25} />
          ))}
          {gts.map((b, i) => (
            <rect key={i} x={b[0]} y={b[1]} width={b[2] - b[0]} height={b[3] - b[1]} fill="none" stroke="#2563eb" strokeWidth={3} />
          ))}
          {res.all.map((a, i) =>
            res.label[i] === 'pos' ? (
              <rect key={i} x={a.b[0]} y={a.b[1]} width={a.b[2] - a.b[0]} height={a.b[3] - a.b[1]} fill="none" stroke={res.forced.has(i) && a.best <= 0.7 ? '#facc15' : '#10b981'} strokeWidth={1.6} />
            ) : null,
          )}
          {hv.map((b, i) => {
            const v = Math.max(0, ...gts.map((g) => iou(b, g)))
            return (
              <g key={`h${i}`}>
                <rect x={b[0]} y={b[1]} width={b[2] - b[0]} height={b[3] - b[1]} fill="none" stroke="#ea580c" strokeWidth={1.4} strokeDasharray="5 3" opacity={0.9} />
                <text x={b[0] + 3} y={b[1] + 13} fontSize={11} fill="#fff" style={{ paintOrder: 'stroke', stroke: '#ea580c', strokeWidth: 3 }}>
                  {v.toFixed(2)}
                </text>
              </g>
            )
          })}
          {hover && <circle cx={hover.cx} cy={hover.cy} r={4} fill="#ea580c" />}
        </ImageOverlay>
        <div className="mt-2">
          <Legend
            items={[
              { color: '#10b981', label: '正样本：IoU > 0.7', shape: 'box' },
              { color: '#facc15', label: '正样本：某个 GT 的最佳锚框（IoU 未达 0.7 也强制为正）', shape: 'box' },
              { color: '#ea580c', label: '悬停位置的 9 个锚框及其最大 IoU', shape: 'box' },
            ]}
          />
        </div>
      </div>
      <div className="space-y-3">
        <Slider label="特征图步长（锚点间距）" value={stride} min={16} max={64} step={16} onChange={setStride} format={(v) => `${v} px`} />
        <Slider label="基础尺度" value={base} min={32} max={96} step={16} onChange={setBase} format={(v) => `${v}, ${v * 2}, ${v * 4}`} />
        <div className="grid grid-cols-3 gap-2">
          <Stat label="正样本" value={cnt.pos} accent="jade" />
          <Stat label="负样本" value={cnt.neg} />
          <Stat label="忽略" value={cnt.ign} accent="signal" />
        </div>
        <div className="rounded-[12px] border border-line-soft bg-[#fcfcfb] p-3 text-[12.5px] leading-relaxed text-ink-2">
          每个锚点放 3 种尺度 × 3 种长宽比（1:2, 1:1, 2:1）= 9 个锚框，越出图像边界的锚框不参与训练。正负样本极不平衡：共 {res.all.length} 个有效锚框，正样本只有 {cnt.pos} 个，因此训练时要对负样本采样（Faster R-CNN 每张图采 256 个，正负约 1:1）。
        </div>
      </div>
    </div>
  )
}

export default function IoUAnchorLab() {
  const d = useJson<Record<string, VS>>('assets/ch5/voc-samples.json')
  const [tab, setTab] = useState<'iou' | 'anchor'>('iou')
  if (!d.data) return <LabCard eyebrow="LAB 5.1a" title="IoU 与锚框"><Loading /></LabCard>
  const s = d.data.iou
  return (
    <LabCard
      eyebrow="LAB 5.1a · IoU 与锚框"
      title={tab === 'iou' ? '交并比：拖动预测框，实时计算与真实框的 IoU' : '锚框标签分配：IoU > 0.7 为正，< 0.3 为负，其余忽略'}
      subtitle={tab === 'iou' ? '真实框来自 VOC 官方 XML 标注。拖动橙色框，观察交集、并集与 IoU 如何变化。' : '在图像上按特征图步长铺满锚点，每个锚点 9 个锚框；与所有 GT 计算 IoU 并按讲义 p64 的规则分配正负样本。悬停查看某个锚点的 9 个锚框。'}
      accent="signal"
      toolbar={
        <Segmented
          size="sm"
          value={tab}
          onChange={setTab}
          accent="signal"
          options={[
            { value: 'iou', label: 'IoU' },
            { value: 'anchor', label: '锚框 Anchor' },
          ]}
        />
      }
      notes="锚框参数为便于观察而缩小（Faster R-CNN 原文在约 600 px 的图像上使用 128/256/512 三种尺度、步长 16）。"
      source={`PASCAL VOC 2012 · ${s.id}（${s.objects.map((o) => o.name).join(' + ')}）`}
    >
      {tab === 'iou' ? <IoUPart s={s} /> : <AnchorPart s={s} />}
    </LabCard>
  )
}
