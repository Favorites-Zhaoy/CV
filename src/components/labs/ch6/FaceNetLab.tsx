import { useMemo, useState } from 'react'
import { LineChart } from '@/components/common/Charts'
import { Loading } from '@/components/common/Figure'
import { LabCard } from '@/components/common/LabCard'
import { MathBlock } from '@/components/common/MathBlock'
import { Badge, Segmented, Slider, Stat } from '@/components/common/controls'
import { categorical } from '@/lib/canvas'
import { useJson } from '@/lib/hooks'
import { decidability, rocStats } from './IrisROCLab'
import { Tile, type FaceMeta } from './LBPFaceLab'

const dist = (a: number[], b: number[]) => Math.sqrt(a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0))

export default function FaceNetLab() {
  const meta = useJson<FaceMeta>('assets/ch6/facenet/facenet-lfw.json')
  const [tab, setTab] = useState<'verify' | 'space' | 'triplet' | 'roc'>('verify')
  const [a, setA] = useState(0)
  const [b, setB] = useState(1)
  const [thr, setThr] = useState(1.1)
  const [alpha, setAlpha] = useState(0.2)
  const [hover, setHover] = useState<number | null>(null)
  const eer = useMemo(() => {
    if (!meta.data) return null
    let best = { t: 0, e: 1, far: 0, frr: 0 }
    for (let t = 0.4; t <= 1.6; t += 0.005) {
      const r = rocStats(meta.data.genuine, meta.data.impostor, t)
      const e = Math.abs(r.far - r.frr)
      if (e < Math.abs(best.far - best.frr) || t === 0.4) best = { t, e: (r.far + r.frr) / 2, ...r }
    }
    return best
  }, [meta.data])
  const persons = useMemo(() => (meta.data ? Array.from(new Set(meta.data.faces.map((f) => f.person))) : []), [meta.data])
  // a real triplet: anchor = selected face, positive = farthest same identity, negative = closest other identity
  const triplet = useMemo(() => {
    if (!meta.data) return null
    const E = meta.data.embeddings
    const p = meta.data.faces[a].person
    let pos = -1
    let dp = -1
    let neg = -1
    let dn = Infinity
    E.forEach((e, j) => {
      if (j === a) return
      const d = dist(E[a], e)
      if (meta.data!.faces[j].person === p) {
        if (d > dp) {
          dp = d
          pos = j
        }
      } else if (d < dn) {
        dn = d
        neg = j
      }
    })
    return { pos, neg, dp, dn }
  }, [meta.data, a])

  if (!meta.data || !eer || !triplet) return <LabCard eyebrow="LAB 6.5d · FaceNet" title="FaceNet"><Loading /></LabCard>
  const m = meta.data
  const d = dist(m.embeddings[a], m.embeddings[b])
  const same = m.faces[a].person === m.faces[b].person
  const accept = d < thr
  const { far, frr } = rocStats(m.genuine, m.impostor, thr)
  const dd = decidability(m.genuine, m.impostor)
  const norm = Math.sqrt(m.embeddings[a].reduce((s, v) => s + v * v, 0))
  const xs = m.pca.map((p) => p[0])
  const ys = m.pca.map((p) => p[1])
  const X = (v: number) => 20 + ((v - Math.min(...xs)) / (Math.max(...xs) - Math.min(...xs))) * 520
  const Y = (v: number) => 340 - ((v - Math.min(...ys)) / (Math.max(...ys) - Math.min(...ys))) * 320
  const loss = Math.max(0, triplet.dp ** 2 - triplet.dn ** 2 + alpha)
  const gallery = (sel: number, set: (i: number) => void, ring: string) => (
    <div className="scrollbar-thin grid max-h-[180px] grid-cols-12 gap-1 overflow-y-auto rounded-[10px] border border-line-soft p-1.5">
      {m.faces.map((_, i) => (
        <button key={i} type="button" onClick={() => set(i)}>
          <Tile meta={m} i={i} size={36} ring={i === sel ? ring : undefined} />
        </button>
      ))}
    </div>
  )

  return (
    <LabCard
      eyebrow="LAB 6.5d · FaceNet 度量学习"
      title="把人脸映射为 L2 归一化的嵌入向量，用欧氏距离判断是不是同一个人"
      subtitle={`上机 6 练习 3 使用的 FaceNet 模型（20180402-114759，Inception-ResNet-v1，VGGFace2 训练，输出 ${m.dim} 维）对 130 张真实 LFW 人脸的嵌入。`}
      accent="jade"
      toolbar={
        <Segmented
          size="sm"
          value={tab}
          onChange={setTab}
          accent="jade"
          options={[
            { value: 'verify', label: '人脸验证' },
            { value: 'space', label: '嵌入空间' },
            { value: 'triplet', label: '三元组损失' },
            { value: 'roc', label: 'ROC / 阈值' },
          ]}
        />
      }
      notes={
        <>
          嵌入由 scripts/build_ch6_facenet.py 用课程上机代码里的 MTCNN 对齐（margin 44，160×160）与 prewhiten 预处理后计算。复现检验：Anthony_Hopkins_0001 与 0002 的距离为 <b>{m.hopkins.toFixed(4)}</b>，与上机报告中 compare.py 的输出 0.7742 完全一致。讲义中原始 FaceNet 论文为 128 维，此预训练版本为 512 维。
        </>
      }
      source="LFW · 17 位人物 130 张（含上机素材 Anthony_Hopkins_0001/0002）"
    >
      {tab === 'verify' && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="space-y-3">
            <div>
              <div className="mb-1 text-[12px] text-muted">选择人脸 A（橙）</div>
              {gallery(a, setA, '#ea580c')}
            </div>
            <div>
              <div className="mb-1 text-[12px] text-muted">选择人脸 B（蓝）</div>
              {gallery(b, setB, '#2563eb')}
            </div>
          </div>
          <div className="space-y-3">
            <div className="flex items-center justify-center gap-3">
              <Tile meta={m} i={a} size={96} ring="#ea580c" />
              <div className="text-center">
                <div className="font-mono text-[22px] font-semibold text-ink">{d.toFixed(3)}</div>
                <div className="text-[11px] text-muted">欧氏距离</div>
              </div>
              <Tile meta={m} i={b} size={96} ring="#2563eb" />
            </div>
            <Slider label="判决阈值（距离 < 阈值 → 同一人）" value={thr} min={0.5} max={1.5} step={0.01} onChange={setThr} format={(v) => v.toFixed(2)} accent="jade" />
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Badge accent={accept ? 'jade' : 'signal'}>系统判决：{accept ? '同一人' : '不同人'}</Badge>
              <Badge>真实：{same ? '同一人' : '不同人'}</Badge>
              {accept === same ? <Badge accent="jade">判决正确</Badge> : <Badge accent="signal">{accept ? '错误接受' : '错误拒绝'}</Badge>}
            </div>
            <div className="text-center font-mono text-[11.5px] text-muted">
              {m.faces[a].file} vs {m.faces[b].file}
            </div>
            <MathBlock tex={`\\lVert f(x)\\rVert_2=${norm.toFixed(4)}\\;\\Rightarrow\\;\\text{嵌入位于单位超球面上}`} />
          </div>
        </div>
      )}
      {tab === 'space' && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_240px]">
          <svg viewBox="0 0 560 360" className="w-full rounded-[10px] border border-line bg-white">
            {m.pca.map((p, i) => {
              const k = persons.indexOf(m.faces[i].person)
              return <circle key={i} cx={X(p[0])} cy={Y(p[1])} r={hover === k ? 7 : 5} fill={categorical(k)} opacity={hover == null || hover === k ? 0.9 : 0.15} stroke="#fff" strokeWidth={1} />
            })}
          </svg>
          <div>
            <div className="mb-1 text-[12px] text-muted">17 个身份（悬停高亮）</div>
            <div className="space-y-0.5">
              {persons.map((p, k) => (
                <div key={p} onMouseEnter={() => setHover(k)} onMouseLeave={() => setHover(null)} className="flex cursor-default items-center gap-2 rounded px-1 text-[12px] hover:bg-[#f4f4f5]">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: categorical(k) }} />
                  {p.replace(/_/g, ' ')}
                </div>
              ))}
            </div>
            <div className="mt-2 text-[11.5px] leading-relaxed text-muted">
              512 维嵌入的前两个主成分（仅占总方差的 {(m.pcaVar.reduce((t, v) => t + v, 0) * 100).toFixed(1)}%），同一人的照片已明显聚在一起。
            </div>
          </div>
        </div>
      )}
      {tab === 'triplet' && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div>
            <div className="mb-1 text-[12px] text-muted">选择锚点（Anchor）；正样本取同一人中距离最远者，负样本取其他人中距离最近者（最难的三元组）</div>
            {gallery(a, setA, '#ea580c')}
            <div className="mt-4 flex items-end justify-around">
              {[
                { i: a, l: '锚点 a', c: '#ea580c' },
                { i: triplet.pos, l: '正样本 p', c: '#10b981' },
                { i: triplet.neg, l: '负样本 n', c: '#ef4444' },
              ].map((x) => (
                <div key={x.l} className="flex flex-col items-center gap-1">
                  <Tile meta={m} i={x.i} size={88} ring={x.c} />
                  <span className="text-[12px] font-medium" style={{ color: x.c }}>
                    {x.l}
                  </span>
                  <span className="text-[11px] text-muted">{m.faces[x.i].person.replace(/_/g, ' ')}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <Stat label="‖f(a) − f(p)‖" value={triplet.dp.toFixed(3)} accent="jade" />
              <Stat label="‖f(a) − f(n)‖" value={triplet.dn.toFixed(3)} accent="signal" />
            </div>
            <Slider label="间隔 α" value={alpha} min={0} max={1} step={0.05} onChange={setAlpha} accent="jade" />
            <MathBlock tex={`\\mathcal L=\\big[${triplet.dp.toFixed(3)}^2-${triplet.dn.toFixed(3)}^2+${alpha.toFixed(2)}\\big]_+=${loss.toFixed(3)}`} />
            <div className="rounded-[12px] border border-line-soft bg-[#fcfcfb] p-3 text-[12.5px] leading-relaxed text-ink-2">
              三元组损失要求“锚点到正样本的距离 + α ≤ 锚点到负样本的距离”。损失为 0 表示这个三元组已经满足间隔要求，不再产生梯度；训练时专门挑选“难”三元组（像这里一样），才能持续推动嵌入空间变得更有区分度。
            </div>
          </div>
        </div>
      )}
      {tab === 'roc' && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div>
            <LineChart
              height={230}
              xDomain={[0.2, 1.8]}
              yDomain={[0, 3.2]}
              xLabel="嵌入距离"
              yLabel="概率密度"
              fmtY={(v) => v.toFixed(1)}
              series={(['genuine', 'impostor'] as const).map((key, si) => {
                const arr = m[key]
                const bins = 40
                const h = new Array(bins).fill(0)
                arr.forEach((v) => h[Math.max(0, Math.min(bins - 1, Math.floor(((v - 0.2) / 1.6) * bins)))]++)
                return { points: h.map((v, i) => [0.2 + ((i + 0.5) * 1.6) / bins, v / arr.length / (1.6 / bins)] as [number, number]), color: si ? '#ea580c' : '#059669', area: true }
              })}
            >
              {(sx, sy) => <line x1={sx(thr)} x2={sx(thr)} y1={sy(0)} y2={sy(3.2)} stroke="#18181b" strokeDasharray="5 3" strokeWidth={1.5} />}
            </LineChart>
            <div className="mt-1 flex gap-4 text-[12px]">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-4 rounded-sm bg-jade/60" /> 同一人 {m.genuine.length} 对
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-4 rounded-sm bg-signal/60" /> 不同人 {m.impostor.length.toLocaleString()} 对
              </span>
            </div>
            <div className="mt-3 max-w-md">
              <Slider label="判决阈值" value={thr} min={0.5} max={1.5} step={0.01} onChange={setThr} format={(v) => v.toFixed(2)} accent="jade" />
            </div>
          </div>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <Stat label="FAR" value={(far * 100).toFixed(2)} unit="%" accent="signal" />
              <Stat label="FRR" value={(frr * 100).toFixed(2)} unit="%" accent="jade" />
              <Stat label="EER" value={(eer.e * 100).toFixed(2)} unit="%" sub={`阈值 ≈ ${eer.t.toFixed(3)}`} />
              <Stat label="可分性 d′" value={dd.d.toFixed(2)} sub="对比虹膜实验台" />
            </div>
            <div className="rounded-[12px] border border-line-soft bg-[#fcfcfb] p-3 text-[12.5px] leading-relaxed text-ink-2">
              这是在 17 个人、130 张照片的两两组合上测得的真实分布（不是 LFW 官方 6000 对协议）。两类距离几乎不重叠——深度度量学习把“同一人”与“不同人”拉开得非常远，这就是 FaceNet 能在 LFW 上达到 99.63% 的原因。
            </div>
          </div>
        </div>
      )}
    </LabCard>
  )
}
