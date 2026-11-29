import { useEffect, useMemo, useState } from 'react'
import { ImageOverlay, Loading } from '@/components/common/Figure'
import { LabCard } from '@/components/common/LabCard'
import { Legend, Segmented, Slider, Stat, StepControls, Toggle } from '@/components/common/controls'
import { iou, matchDetections, nms, type Box } from '@/lib/cv/detect'
import { useJson, useTicker } from '@/lib/hooks'

export interface RF {
  image: string
  width: number
  height: number
  totalAnchors: number
  levels: { stride: number; grid: number[]; sizes: number[]; anchors: number }[]
  candidates: number[][]
  wider?: { name: string; gt: { box: number[]; blur: number; occlusion: number; invalid: number; pose: number }[] }
}

export const RF_IMAGES = [
  { value: 'wider-group', label: 'WIDER · Group' },
  { value: 'wider-parade', label: 'WIDER · Parade' },
  { value: 'wider-sports-fan', label: 'WIDER · Sports Fan' },
  { value: 'wider-press-conference', label: 'WIDER · Press' },
  { value: 'solvay', label: '索尔维会议' },
]

/** WIDER-style evaluation subset: GT faces at least 16 px tall and not marked invalid */
export function evalWider(rf: RF, dets: { box: Box; score: number }[]) {
  if (!rf.wider) return null
  const gts = rf.wider.gt.map((g) => [g.box[0], g.box[1], g.box[0] + g.box[2], g.box[1] + g.box[3]] as Box)
  const valid = rf.wider.gt.map((g) => g.invalid === 0 && g.box[3] >= 16)
  const vg = gts.filter((_, i) => valid[i])
  const ig = gts.filter((_, i) => !valid[i])
  const m = matchDetections(dets, vg, 0.5)
  // unmatched detections that land on an ignored (tiny / invalid) face are not counted as false positives
  let fp = 0
  dets.forEach((d, i) => {
    if (m.isTp[i]) return
    if (!ig.some((g) => iou(d.box, g) > 0.4)) fp++
  })
  return { tp: m.tp, fp, fn: vg.length - m.tp, valid: vg.length, all: gts.length, gtHit: m.gtHit, vg }
}

export default function NMSLab() {
  const [key, setKey] = useState('wider-group')
  const rf = useJson<RF>(`assets/ch6/retinaface/${key}.json`)
  const [conf, setConf] = useState(0.5)
  const [thr, setThr] = useState(0.4)
  const [mode, setMode] = useState<'raw' | 'step' | 'final'>('step')
  const [k, setK] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [showGt, setShowGt] = useState(false)

  const cands = useMemo(() => (rf.data ? rf.data.candidates.filter((c) => c[4] >= conf) : []), [rf.data, conf])
  const boxes = cands.map((c) => [c[0], c[1], c[2], c[3]] as Box)
  const res = useMemo(() => nms(boxes, cands.map((c) => c[4]), thr), [cands, thr]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => setK(0), [key, conf, thr])
  useTicker(playing && mode === 'step', () => {
    setK((v) => {
      if (v >= res.log.length) {
        setPlaying(false)
        return v
      }
      return v + 1
    })
  }, 380)

  const ev = useMemo(() => (rf.data ? evalWider(rf.data, res.keep.map((i) => ({ box: boxes[i], score: cands[i][4] }))) : null), [rf.data, res]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!rf.data) return <LabCard eyebrow="LAB 5.1b · NMS" title="非极大值抑制"><Loading /></LabCard>
  const d = rf.data
  // state after k steps
  const keptNow = new Set(res.log.slice(0, k).map((e) => e.keep))
  const supNow = new Set(res.log.slice(0, k).flatMap((e) => e.suppressed))
  const cur = mode === 'step' && k > 0 && k <= res.log.length ? res.log[k - 1] : null
  const sw = Math.max(1.5, d.width / 420)

  return (
    <LabCard
      eyebrow="LAB 5.1b · 非极大值抑制 NMS"
      title="同一张脸上的几十个候选框，如何只留下一个"
      subtitle="候选框是 RetinaFace（上机 6 练习 4 的 mobilenet0.25 权重）在真实图像上未经 NMS 的原始输出。调节置信度阈值与 IoU 阈值，单步观察：选出得分最高的框 → 丢弃与它 IoU 大于阈值的框 → 在剩余框中重复。"
      accent="signal"
      toolbar={<StepControls onStep={() => (setMode('step'), setK((v) => Math.min(res.log.length, v + 1)))} playing={playing} onTogglePlay={() => (setMode('step'), setPlaying((v) => !v))} onReset={() => (setPlaying(false), setK(0))} stepLabel="选下一个最高分" accent="signal" />}
      notes={
        <>
          共 {d.totalAnchors.toLocaleString()} 个先验框（{d.levels.map((l) => `步长 ${l.stride}: ${l.grid[0]}×${l.grid[1]}×${l.sizes.length}`).join('，')}），这里只保留置信度 &gt; 0.05 的前 500 个。
          {d.wider && ' 评测规则：只统计高度 ≥ 16 px 且未标记 invalid 的 GT，IoU ≥ 0.5 视为正确；落在被忽略的小脸上的检测不计为误检。'}
        </>
      }
      source={d.wider ? `WIDER FACE val · ${d.wider.name}` : '索尔维会议（1927）照片 · 上机 6 练习 2 素材'}
    >
      <div className="mb-4 grid gap-4 md:grid-cols-[auto_1fr_1fr] md:items-end">
        <Segmented size="sm" value={key} onChange={setKey} accent="signal" options={RF_IMAGES} />
        <Slider label="置信度阈值" value={conf} min={0.05} max={0.95} step={0.01} onChange={setConf} format={(v) => v.toFixed(2)} accent="signal" />
        <Slider label="NMS 的 IoU 阈值" value={thr} min={0.1} max={0.9} step={0.05} onChange={setThr} format={(v) => v.toFixed(2)} accent="signal" />
      </div>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_280px]">
        <div>
          <div className="mb-2 flex flex-wrap items-center gap-3">
            <Segmented
              size="sm"
              value={mode}
              onChange={setMode}
              accent="signal"
              options={[
                { value: 'raw', label: 'NMS 前' },
                { value: 'step', label: `单步（${Math.min(k, res.log.length)}/${res.log.length}）` },
                { value: 'final', label: 'NMS 后' },
              ]}
            />
            {d.wider && <Toggle checked={showGt} onChange={setShowGt} label="显示 WIDER 真值" />}
          </div>
          <ImageOverlay src={d.image} w={d.width} h={d.height}>
            {showGt &&
              d.wider?.gt.map((g, i) => (
                <rect key={`g${i}`} x={g.box[0]} y={g.box[1]} width={g.box[2]} height={g.box[3]} fill="none" stroke="#38bdf8" strokeWidth={sw} strokeDasharray="4 3" />
              ))}
            {cands.map((c, i) => {
              let color = '#e4e4e7'
              let width = sw * 0.6
              let op = 0.55
              if (mode === 'raw') {
                color = '#fde68a'
                op = 0.6
              } else if (mode === 'final') {
                if (!res.keep.includes(i)) return null
                color = '#10b981'
                width = sw
                op = 1
              } else {
                if (supNow.has(i) && !(cur && cur.suppressed.includes(i))) return null
                if (cur && cur.keep === i) {
                  color = '#2563eb'
                  width = sw * 1.8
                  op = 1
                } else if (cur && cur.suppressed.includes(i)) {
                  color = '#ef4444'
                  width = sw
                  op = 0.95
                } else if (keptNow.has(i)) {
                  color = '#10b981'
                  width = sw
                  op = 1
                }
              }
              return <rect key={i} x={c[0]} y={c[1]} width={c[2] - c[0]} height={c[3] - c[1]} fill="none" stroke={color} strokeWidth={width} opacity={op} />
            })}
            {mode !== 'raw' &&
              (mode === 'final' ? res.keep : [...keptNow]).map((i) =>
                [0, 1, 2, 3, 4].map((l) => <circle key={`${i}-${l}`} cx={cands[i][5 + 2 * l]} cy={cands[i][6 + 2 * l]} r={sw * 0.9} fill={['#ef4444', '#3b82f6', '#22c55e', '#f59e0b', '#a855f7'][l]} />),
              )}
          </ImageOverlay>
          <div className="mt-2">
            <Legend
              items={
                mode === 'raw'
                  ? [{ color: '#fde68a', label: '原始候选框（同一张脸被多个先验框命中）', shape: 'box' }]
                  : [
                      { color: '#2563eb', label: '本步得分最高（保留）', shape: 'box' },
                      { color: '#ef4444', label: '与它 IoU > 阈值（本步抑制）', shape: 'box' },
                      { color: '#10b981', label: '已保留', shape: 'box' },
                      { color: '#a1a1aa', label: '待处理', shape: 'box' },
                    ]
              }
            />
          </div>
        </div>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <Stat label="置信度过滤后" value={cands.length} />
            <Stat label="NMS 后保留" value={res.keep.length} accent="jade" />
          </div>
          {cur && (
            <div className="rounded-[12px] border border-cobalt-line bg-cobalt-soft p-3 text-[12.5px] leading-relaxed text-ink-2">
              第 {k} 步：保留得分 <b>{cands[cur.keep][4].toFixed(3)}</b> 的框，抑制了与它 IoU &gt; {thr} 的 <b>{cur.suppressed.length}</b> 个框。
            </div>
          )}
          {ev && (
            <div className="rounded-[12px] border border-line-soft bg-[#fcfcfb] p-3">
              <div className="text-[12.5px] font-semibold text-ink">与 WIDER 官方真值对照（NMS 后）</div>
              <div className="mt-2 grid grid-cols-3 gap-2">
                <Stat label="TP" value={ev.tp} accent="jade" />
                <Stat label="FP" value={ev.fp} accent="signal" />
                <Stat label="FN" value={ev.fn} />
              </div>
              <div className="mt-2 font-mono text-[12px] text-ink-2">
                Precision = {(ev.tp / Math.max(1, ev.tp + ev.fp)).toFixed(3)} · Recall = {(ev.tp / Math.max(1, ev.valid)).toFixed(3)}
              </div>
              <div className="mt-1 text-[11.5px] text-muted">
                参与评测的人脸 {ev.valid} / 全部标注 {ev.all}。把 IoU 阈值调得很高，重复框留下来，FP 增加；调得很低，挨得很近的两张真脸也会被误删。
              </div>
            </div>
          )}
        </div>
      </div>
    </LabCard>
  )
}
