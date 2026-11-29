import { useEffect, useMemo, useRef, useState } from 'react'
import { LineChart } from '@/components/common/Charts'
import { ImageOverlay, Loading } from '@/components/common/Figure'
import { LabCard } from '@/components/common/LabCard'
import { Legend, Segmented, Slider, Stat } from '@/components/common/controls'
import { fetchJson } from '@/lib/assets'
import { nms, type Box } from '@/lib/cv/detect'
import { useAsync } from '@/lib/hooks'
import { loadImage } from '@/lib/image'
import { evalWider, RF_IMAGES, type RF } from '../ch5/NMSLab'

const WIDER_KEYS = RF_IMAGES.filter((x) => x.value.startsWith('wider')).map((x) => x.value)
/* ArcFace / InsightFace 112×112 reference landmarks (eyes, nose, mouth corners) */
const TEMPLATE: [number, number][] = [
  [38.2946, 51.6963],
  [73.5318, 51.5014],
  [56.0252, 71.7366],
  [41.5493, 92.3655],
  [70.7299, 92.2041],
]

/** least-squares similarity transform src → dst: [a −b tx; b a ty] */
function similarity(src: [number, number][], dst: [number, number][]) {
  // unknowns p = [a, b, tx, ty]; build normal equations
  const A: number[][] = []
  const y: number[] = []
  src.forEach(([x, yy], i) => {
    A.push([x, -yy, 1, 0])
    y.push(dst[i][0])
    A.push([yy, x, 0, 1])
    y.push(dst[i][1])
  })
  const AtA = Array.from({ length: 4 }, (_, r) => Array.from({ length: 4 }, (_, c) => A.reduce((s, row) => s + row[r] * row[c], 0)))
  const Aty = Array.from({ length: 4 }, (_, r) => A.reduce((s, row, k) => s + row[r] * y[k], 0))
  // Gaussian elimination
  const M = AtA.map((row, r) => [...row, Aty[r]])
  for (let c = 0; c < 4; c++) {
    let p = c
    for (let r = c + 1; r < 4; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r
    ;[M[c], M[p]] = [M[p], M[c]]
    for (let r = 0; r < 4; r++) {
      if (r === c) continue
      const f = M[r][c] / M[c][c]
      for (let k = c; k < 5; k++) M[r][k] -= f * M[c][k]
    }
  }
  const [a, b, tx, ty] = M.map((row, r) => row[4] / row[r])
  return { a, b, tx, ty }
}

function Aligned({ src, lm }: { src: string; lm: [number, number][] }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const img = useAsync(() => loadImage(src), [src])
  useEffect(() => {
    const c = ref.current
    if (!c || !img.data) return
    c.width = 112
    c.height = 112
    const ctx = c.getContext('2d')!
    const T = similarity(lm, TEMPLATE)
    ctx.setTransform(T.a, T.b, -T.b, T.a, T.tx, T.ty)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img.data, 0, 0)
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = '#10b981'
    TEMPLATE.forEach(([x, y]) => {
      ctx.beginPath()
      ctx.arc(x, y, 1.6, 0, Math.PI * 2)
      ctx.fill()
    })
  }, [img.data, lm])
  return <canvas ref={ref} className="h-28 w-28 rounded-md border border-line" />
}

export default function RetinaFaceLab() {
  const all = useAsync(() => Promise.all(WIDER_KEYS.map((k) => fetchJson<RF>(`assets/ch6/retinaface/${k}.json`))), [])
  const [k, setK] = useState(0)
  const [conf, setConf] = useState(0.5)
  const [pick, setPick] = useState(0)
  const d = all.data?.[k]
  const dets = useMemo(() => {
    if (!d) return []
    const c = d.candidates.filter((x) => x[4] >= conf)
    const r = nms(c.map((x) => [x[0], x[1], x[2], x[3]] as Box), c.map((x) => x[4]), 0.4)
    return r.keep.map((i) => c[i])
  }, [d, conf])
  const ev = useMemo(() => (d ? evalWider(d, dets.map((x) => ({ box: [x[0], x[1], x[2], x[3]] as Box, score: x[4] }))) : null), [d, dets])
  // precision-recall over all four WIDER images
  const pr = useMemo(() => {
    if (!all.data) return []
    const pts: [number, number][] = []
    for (let t = 0.98; t >= 0.05; t -= 0.03) {
      let tp = 0
      let fp = 0
      let valid = 0
      all.data.forEach((img) => {
        const c = img.candidates.filter((x) => x[4] >= t)
        const r = nms(c.map((x) => [x[0], x[1], x[2], x[3]] as Box), c.map((x) => x[4]), 0.4)
        const e = evalWider(img, r.keep.map((i) => ({ box: [c[i][0], c[i][1], c[i][2], c[i][3]] as Box, score: c[i][4] })))!
        tp += e.tp
        fp += e.fp
        valid += e.valid
      })
      pts.push([tp / valid, tp / Math.max(1, tp + fp)])
    }
    return pts
  }, [all.data])
  // recall by face size (on all WIDER GT faces, at the current threshold)
  const bySize = useMemo(() => {
    if (!all.data) return []
    const bins = [
      [16, 32],
      [32, 64],
      [64, 1e9],
    ]
    return bins.map(([lo, hi]) => {
      let hit = 0
      let n = 0
      all.data!.forEach((img) => {
        const c = img.candidates.filter((x) => x[4] >= conf)
        const r = nms(c.map((x) => [x[0], x[1], x[2], x[3]] as Box), c.map((x) => x[4]), 0.4)
        const e = evalWider(img, r.keep.map((i) => ({ box: [c[i][0], c[i][1], c[i][2], c[i][3]] as Box, score: c[i][4] })))!
        e.vg.forEach((g, gi) => {
          const hgt = g[3] - g[1]
          if (hgt >= lo && hgt < hi) {
            n++
            if (e.gtHit[gi]) hit++
          }
        })
      })
      return { label: hi > 1e8 ? `≥ ${lo}px` : `${lo}–${hi}px`, r: n ? hit / n : 0, n }
    })
  }, [all.data, conf])

  if (!all.data || !d || !ev) return <LabCard eyebrow="LAB 6.5c · RetinaFace" title="RetinaFace"><Loading /></LabCard>
  const sw = Math.max(1.5, d.width / 420)
  const sel = dets[Math.min(pick, dets.length - 1)]
  const lm = sel ? ([0, 1, 2, 3, 4].map((l) => [sel[5 + 2 * l], sel[6 + 2 * l]]) as [number, number][]) : null
  return (
    <LabCard
      eyebrow="LAB 6.5c · RetinaFace 检测与关键点对齐"
      title="一次前向同时输出人脸框与 5 个关键点，关键点再用于对齐"
      subtitle="RetinaFace（mobilenet0.25）在 4 张 WIDER FACE 验证图像上的真实输出，按置信度阈值与 NMS（IoU 0.4）筛选后与官方真值对照。点击任意检测框，右下角显示用 5 个关键点做相似变换对齐后的 112×112 人脸。"
      accent="jade"
      notes="对齐模板为 ArcFace / InsightFace 常用的 112×112 五点坐标；相似变换（旋转 + 等比缩放 + 平移）用最小二乘从 5 对点求得。召回率按人脸高度分组统计 4 张图中全部有效 GT。"
      source={`WIDER FACE val · ${d.wider?.name}`}
    >
      <div className="mb-4 grid gap-4 md:grid-cols-[auto_minmax(0,320px)] md:items-end">
        <Segmented size="sm" value={k} onChange={(v) => (setK(v), setPick(0))} accent="jade" options={WIDER_KEYS.map((v, i) => ({ value: i, label: RF_IMAGES.find((x) => x.value === v)!.label }))} />
        <Slider label="置信度阈值" value={conf} min={0.05} max={0.95} step={0.01} onChange={setConf} format={(v) => v.toFixed(2)} accent="jade" />
      </div>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div>
          <ImageOverlay
            src={d.image}
            w={d.width}
            h={d.height}
            onPointer={(p) => {
              if (p.type !== 'down') return
              const i = dets.findIndex((x) => p.x >= x[0] && p.x <= x[2] && p.y >= x[1] && p.y <= x[3])
              if (i >= 0) setPick(i)
            }}
            cursor="pointer"
          >
            {d.wider?.gt.map((g, i) => {
              const hit = ev.vg.findIndex((v) => v[0] === g.box[0] && v[1] === g.box[1])
              const valid = g.invalid === 0 && g.box[3] >= 16
              return <rect key={`g${i}`} x={g.box[0]} y={g.box[1]} width={g.box[2]} height={g.box[3]} fill="none" stroke={!valid ? '#a1a1aa' : hit >= 0 && ev.gtHit[hit] ? '#38bdf8' : '#ef4444'} strokeWidth={sw * 0.8} strokeDasharray="4 3" />
            })}
            {dets.map((x, i) => (
              <g key={i}>
                <rect x={x[0]} y={x[1]} width={x[2] - x[0]} height={x[3] - x[1]} fill="none" stroke={i === pick ? '#ea580c' : '#10b981'} strokeWidth={i === pick ? sw * 1.6 : sw} />
                {[0, 1, 2, 3, 4].map((l) => (
                  <circle key={l} cx={x[5 + 2 * l]} cy={x[6 + 2 * l]} r={sw * 0.9} fill={['#ef4444', '#3b82f6', '#22c55e', '#f59e0b', '#a855f7'][l]} />
                ))}
              </g>
            ))}
          </ImageOverlay>
          <div className="mt-2">
            <Legend
              items={[
                { color: '#10b981', label: '检测框 + 5 个关键点（左右眼、鼻尖、左右嘴角）', shape: 'box' },
                { color: '#38bdf8', label: 'GT：已检出', shape: 'box' },
                { color: '#ef4444', label: 'GT：漏检', shape: 'box' },
                { color: '#a1a1aa', label: 'GT：< 16 px 或无效，不参与评测', shape: 'box' },
              ]}
            />
          </div>
        </div>
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            <Stat label="TP" value={ev.tp} accent="jade" />
            <Stat label="FP" value={ev.fp} accent="signal" />
            <Stat label="漏检" value={ev.fn} />
          </div>
          <div>
            <div className="mb-1 text-[11.5px] text-muted">4 张图合计的 P-R 曲线（扫描置信度阈值）</div>
            <LineChart height={170} xDomain={[0, 1]} yDomain={[0.5, 1]} xLabel="Recall" yLabel="Precision" fmtX={(v) => v.toFixed(1)} fmtY={(v) => v.toFixed(1)} series={[{ points: pr, color: '#059669', width: 2.2 }]} />
          </div>
          <div>
            <div className="mb-1 text-[11.5px] text-muted">按人脸高度的召回率（当前阈值）</div>
            {bySize.map((b) => (
              <div key={b.label} className="mb-1 grid grid-cols-[72px_minmax(0,1fr)_60px] items-center gap-2 text-[12px]">
                <span className="text-muted">{b.label}</span>
                <div className="h-3 rounded-full bg-[#f1f1f0]">
                  <div className="h-full rounded-full bg-jade" style={{ width: `${b.r * 100}%` }} />
                </div>
                <span className="text-right font-mono text-[11px] text-ink-2">
                  {(b.r * 100).toFixed(0)}% · {b.n}
                </span>
              </div>
            ))}
            <div className="text-[11.5px] text-muted">小脸最难：这正是 RetinaFace 用特征金字塔（步长 8/16/32）与密集监督要解决的问题。</div>
          </div>
          {lm && sel && (
            <div className="flex items-center gap-3 rounded-[12px] border border-line-soft bg-[#fcfcfb] p-2.5">
              <Aligned src={d.image} lm={lm} />
              <div className="text-[12px] leading-relaxed text-ink-2">
                置信度 <b className="font-mono">{sel[4].toFixed(3)}</b>
                <br />
                对齐后双眼水平、位置固定（绿点为模板），可直接送入 FaceNet / ArcFace 提取特征。
              </div>
            </div>
          )}
        </div>
      </div>
    </LabCard>
  )
}
