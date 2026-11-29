import { useMemo, useState } from 'react'
import { ImageOverlay, Loading, type PointerInfo } from '@/components/common/Figure'
import { LabCard } from '@/components/common/LabCard'
import { MathBlock } from '@/components/common/MathBlock'
import { Badge, Segmented, Stat } from '@/components/common/controls'
import { categorical } from '@/lib/canvas'
import { useJson } from '@/lib/hooks'

interface VS {
  id: string
  src: string
  w: number
  h: number
  objects: { name: string; box: number[] }[]
}

const VOC = ['aeroplane', 'bicycle', 'bird', 'boat', 'bottle', 'bus', 'car', 'cat', 'chair', 'cow', 'diningtable', 'dog', 'horse', 'motorbike', 'person', 'pottedplant', 'sheep', 'sofa', 'train', 'tvmonitor']

export default function YOLOGridLab() {
  const meta = useJson<Record<string, VS>>('assets/ch5/voc-samples.json')
  const [S, setS] = useState(7)
  const [sel, setSel] = useState<{ r: number; c: number } | null>(null)
  const s = meta.data?.yolo
  const enc = useMemo(() => {
    if (!s) return null
    // the image is resized to 448×448; coordinates are normalised so resizing does not change them
    const cells = new Map<string, { obj: number; x: number; y: number; w: number; h: number; cls: number }[]>()
    s.objects.forEach((o, oi) => {
      const [x1, y1, x2, y2] = o.box
      const cx = (x1 + x2) / 2 / s.w
      const cy = (y1 + y2) / 2 / s.h
      const c = Math.min(S - 1, Math.floor(cx * S))
      const r = Math.min(S - 1, Math.floor(cy * S))
      const key = `${r},${c}`
      if (!cells.has(key)) cells.set(key, [])
      cells.get(key)!.push({ obj: oi, x: cx * S - c, y: cy * S - r, w: (x2 - x1) / s.w, h: (y2 - y1) / s.h, cls: VOC.indexOf(o.name) })
    })
    return cells
  }, [s, S])
  if (!s || !enc) return <LabCard eyebrow="LAB 5.3c · YOLO" title="YOLO 网格"><Loading /></LabCard>
  const cw = s.w / S
  const ch = s.h / S
  const resp = sel ? enc.get(`${sel.r},${sel.c}`) ?? [] : []
  const collisions = [...enc.values()].filter((v) => v.length > 2).length
  const lost = [...enc.values()].reduce((n, v) => n + Math.max(0, v.length - 2), 0)
  const vec: number[] = new Array(30).fill(0)
  resp.slice(0, 2).forEach((o, j) => {
    vec[j * 5] = o.x
    vec[j * 5 + 1] = o.y
    vec[j * 5 + 2] = o.w
    vec[j * 5 + 3] = o.h
    vec[j * 5 + 4] = 1
  })
  if (resp.length) vec[10 + resp[0].cls] = 1
  const onPointer = (p: PointerInfo) => p.type === 'down' && setSel({ r: Math.floor(p.y / ch), c: Math.floor(p.x / cw) })
  const labels = ['x₁', 'y₁', 'w₁', 'h₁', 'c₁', 'x₂', 'y₂', 'w₂', 'h₂', 'c₂', ...VOC]
  return (
    <LabCard
      eyebrow="LAB 5.3c · YOLOv1 网格解析"
      title="S×S 个网格，每格一个 30 维向量：目标中心落在哪格，就由哪格负责"
      subtitle="在真实 VOC 标注上构造 YOLOv1 的训练目标。点击任意网格查看它的 30 维目标向量；切换 S 观察多个目标落入同一格时的冲突。"
      accent="signal"
      toolbar={
        <Segmented
          size="sm"
          value={S}
          onChange={(v) => (setS(v), setSel(null))}
          accent="signal"
          options={[
            { value: 5, label: 'S = 5' },
            { value: 7, label: 'S = 7（原文）' },
            { value: 13, label: 'S = 13' },
          ]}
        />
      }
      notes="训练目标中 x、y 是中心相对所在网格左上角的偏移（0–1），w、h 相对整幅图像归一化（0–1）；负责的边界框置信度目标为 1（推理时为 Pr(obj)×IoU）；类别概率属于网格而不是边界框。实际训练时一个目标只分配给与其 IoU 最大的那个预测框。"
      source={`PASCAL VOC 2012 · ${s.id}（${s.objects.length} 个标注目标）`}
    >
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div>
          <ImageOverlay src={s.src} w={s.w} h={s.h} onPointer={onPointer} cursor="pointer">
            {[...enc.entries()].map(([key, v]) => {
              const [r, c] = key.split(',').map(Number)
              return <rect key={key} x={c * cw} y={r * ch} width={cw} height={ch} fill={v.length > 2 ? '#ef4444' : '#ea580c'} fillOpacity={0.28} />
            })}
            {Array.from({ length: S + 1 }, (_, i) => (
              <g key={i}>
                <line x1={i * cw} x2={i * cw} y1={0} y2={s.h} stroke="#fff" strokeWidth={1.4} strokeOpacity={0.8} />
                <line y1={i * ch} y2={i * ch} x1={0} x2={s.w} stroke="#fff" strokeWidth={1.4} strokeOpacity={0.8} />
              </g>
            ))}
            {s.objects.map((o, i) => {
              const [x1, y1, x2, y2] = o.box
              return (
                <g key={i}>
                  <rect x={x1} y={y1} width={x2 - x1} height={y2 - y1} fill="none" stroke={categorical(i)} strokeWidth={2.5} />
                  <circle cx={(x1 + x2) / 2} cy={(y1 + y2) / 2} r={5} fill={categorical(i)} stroke="#fff" strokeWidth={1.5} />
                </g>
              )
            })}
            {sel && <rect x={sel.c * cw} y={sel.r * ch} width={cw} height={ch} fill="none" stroke="#2563eb" strokeWidth={4} />}
          </ImageOverlay>
          <div className="mt-2 grid grid-cols-3 gap-2">
            <Stat label="输出张量" value={`${S}×${S}×30`} sub={`= ${S * S * 30} 个数`} />
            <Stat label="负责的网格" value={enc.size} accent="signal" />
            <Stat label="超载网格（>2 个目标）" value={collisions} sub={lost ? `${lost} 个目标无法被预测` : '无目标丢失'} />
          </div>
        </div>
        <div className="space-y-3">
          {sel ? (
            <>
              <div className="flex items-center gap-2 text-[13px]">
                网格 (行 {sel.r}, 列 {sel.c}){' '}
                {resp.length ? <Badge accent="signal">负责 {resp.length} 个目标</Badge> : <Badge>不负责任何目标</Badge>}
              </div>
              <div className="grid grid-cols-10 gap-1">
                {vec.map((v, i) => (
                  <div key={i} className={`rounded-md border px-1 py-1 text-center ${i < 10 ? (Math.floor(i / 5) === 0 ? 'border-cobalt-line bg-cobalt-soft' : 'border-[#ddd6fe] bg-[#f5f3ff]') : v ? 'border-signal bg-signal text-white' : 'border-line-soft bg-white'}`}>
                    <div className={`truncate font-mono text-[9px] ${i >= 10 && v ? 'text-white/80' : 'text-muted'}`} title={labels[i]}>
                      {labels[i]}
                    </div>
                    <div className="font-mono text-[11px] font-semibold">{i < 10 ? v.toFixed(2) : v}</div>
                  </div>
                ))}
              </div>
              {resp.map((o, j) => (
                <div key={j} className="text-[12.5px] text-ink-2">
                  <span className="mr-1 inline-block h-2.5 w-2.5 rounded-full" style={{ background: categorical(o.obj) }} />
                  {s.objects[o.obj].name}：中心在网格内的 ({o.x.toFixed(2)}, {o.y.toFixed(2)})，宽高占全图 ({o.w.toFixed(2)}, {o.h.toFixed(2)}){j >= 2 && ' —— 超出 B=2 个框，无法被预测'}
                </div>
              ))}
            </>
          ) : (
            <div className="rounded-[12px] border border-dashed border-line p-4 text-[12.5px] text-muted">点击左图的任意网格。橙色网格包含至少一个目标中心（圆点）。</div>
          )}
          <MathBlock tex={`\\underbrace{(x,y,w,h,c)\\times 2}_{B=2\\text{ 个框}}+\\underbrace{p(c_1),\\dots,p(c_{20})}_{C=20\\text{ 类（VOC）}}=30`} />
          <div className="rounded-[12px] border border-line-soft bg-[#fcfcfb] p-3 text-[12.5px] leading-relaxed text-ink-2">
            每个网格只有 2 个框、1 组类别概率，所以 YOLOv1 对密集的小目标（如人群、鸟群）力不从心：一个网格里的多个目标只能保留两个，且必须属于同一类——这正是讲义总结的“小物体表现差、可检测的物体数量有限”。
          </div>
        </div>
      </div>
    </LabCard>
  )
}
