import { useMemo, useState } from 'react'
import { LineChart } from '@/components/common/Charts'
import { Loading } from '@/components/common/Figure'
import { LabCard } from '@/components/common/LabCard'
import { MathBlock } from '@/components/common/MathBlock'
import { Segmented, Slider, Stat } from '@/components/common/controls'
import { useJson } from '@/lib/hooks'

interface Scores {
  genuine: number[]
  impostor: number[]
  eer: number
  threshold: number
}
interface IrisMeta {
  images: number
  designEyes: number
  testEyes: number
  beta: number[]
  dprime: number[]
  scores: { uniform: Scores; weighted: Scores }
}

export function rocStats(gen: number[], imp: number[], t: number) {
  const far = imp.filter((v) => v <= t).length / imp.length
  const frr = gen.filter((v) => v > t).length / gen.length
  return { far, frr }
}

export function decidability(gen: number[], imp: number[]) {
  const m = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length
  const v = (a: number[], mu: number) => a.reduce((s, x) => s + (x - mu) ** 2, 0) / a.length
  const mg = m(gen)
  const mi = m(imp)
  return { mg, mi, d: Math.abs(mi - mg) / Math.sqrt((v(gen, mg) + v(imp, mi)) / 2) }
}

export default function IrisROCLab() {
  const meta = useJson<IrisMeta>('assets/ch6/iris/iris.json')
  const [mode, setMode] = useState<'uniform' | 'weighted'>('uniform')
  const [t, setT] = useState(0.4)
  const sc = meta.data?.scores[mode]
  const hist = useMemo(() => {
    if (!sc) return null
    const bins = 60
    const lo = 0.1
    const hi = 0.55
    const hg = new Array(bins).fill(0)
    const hi_ = new Array(bins).fill(0)
    const put = (arr: number[], h: number[]) => arr.forEach((v) => h[Math.max(0, Math.min(bins - 1, Math.floor(((v - lo) / (hi - lo)) * bins)))]++)
    put(sc.genuine, hg)
    put(sc.impostor, hi_)
    const ng = hg.map((v) => v / sc.genuine.length / ((hi - lo) / bins))
    const ni = hi_.map((v) => v / sc.impostor.length / ((hi - lo) / bins))
    return { ng, ni, lo, hi, bins }
  }, [sc])
  const roc = useMemo(() => {
    if (!sc) return []
    const pts: [number, number][] = []
    for (let x = 0.1; x <= 0.56; x += 0.002) {
      const r = rocStats(sc.genuine, sc.impostor, x)
      pts.push([r.far, 1 - r.frr])
    }
    return pts
  }, [sc])
  if (!meta.data || !sc || !hist) return <LabCard eyebrow="LAB 6.4b" title="FAR / FRR / EER"><Loading /></LabCard>
  const { far, frr } = rocStats(sc.genuine, sc.impostor, t)
  const dd = decidability(sc.genuine, sc.impostor)
  const ymax = Math.max(...hist.ng, ...hist.ni) * 1.05
  const xs = (i: number) => hist.lo + ((i + 0.5) * (hist.hi - hist.lo)) / hist.bins
  return (
    <LabCard
      eyebrow="LAB 6.4b · 决策：FAR · FRR · ROC · EER"
      title="同类匹配与异类匹配的距离分布——阈值放在哪里？"
      subtitle={`对 ${meta.data.testEyes} 只“测试眼”（与选权重用的 ${meta.data.designEyes} 只眼不重叠）的全部两两组合计算加权海明距离：${sc.genuine.length} 对同类匹配、${sc.impostor.length.toLocaleString()} 对异类匹配。拖动阈值：wh < 阈值则接受。`}
      accent="jade"
      toolbar={
        <Segmented
          size="sm"
          value={mode}
          onChange={setMode}
          accent="jade"
          options={[
            { value: 'uniform', label: '均匀权重 βᵢ = 1' },
            { value: 'weighted', label: '按区域可分性加权' },
          ]}
        />
      }
      notes={`共编码 ${meta.data.images} 张 CASIA-Iris-Interval 图像（70 只眼 × 6 张）。加权方案的 βᵢ 由前 35 只眼上每个角度区域的可分性 d′ 归一化得到：${meta.data.beta.map((b) => b.toFixed(2)).join(' / ')}；在测试眼上两种方案的 EER 几乎相同（${(meta.data.scores.uniform.eer * 100).toFixed(2)}% vs ${(meta.data.scores.weighted.eer * 100).toFixed(2)}%），说明此处区域加权没有带来明显收益。`}
      source="CASIA-Iris-Interval（CASIA-IrisV4），中国科学院自动化研究所"
    >
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div>
          <LineChart
            height={230}
            xDomain={[hist.lo, hist.hi]}
            yDomain={[0, ymax]}
            xLabel="加权海明距离 wh"
            yLabel="概率密度"
            fmtY={(v) => v.toFixed(0)}
            series={[
              { points: hist.ng.map((v, i) => [xs(i), v]), color: '#059669', area: true },
              { points: hist.ni.map((v, i) => [xs(i), v]), color: '#ea580c', area: true },
            ]}
          >
            {(sx, sy) => (
              <g>
                <rect x={sx(t)} y={sy(ymax)} width={Math.max(0, sx(hist.hi) - sx(t))} height={sy(0) - sy(ymax)} fill="#a1a1aa" opacity={0.08} />
                <line x1={sx(t)} x2={sx(t)} y1={sy(0)} y2={sy(ymax)} stroke="#18181b" strokeWidth={1.5} strokeDasharray="5 3" />
                <text x={sx(t) + 4} y={sy(ymax) + 12} fontSize={11} fill="#18181b">
                  阈值 {t.toFixed(3)}
                </text>
                <line x1={sx(sc.threshold)} x2={sx(sc.threshold)} y1={sy(0)} y2={sy(ymax * 0.15)} stroke="#7c3aed" strokeWidth={2} />
                <text x={sx(sc.threshold)} y={sy(ymax * 0.15) - 4} fontSize={10.5} fill="#7c3aed" textAnchor="middle">
                  EER
                </text>
              </g>
            )}
          </LineChart>
          <div className="mt-1 flex flex-wrap gap-4 text-[12px]">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-4 rounded-sm bg-jade/60" /> 同类匹配（同一只眼）
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-4 rounded-sm bg-signal/60" /> 异类匹配（不同的眼）
            </span>
            <span className="text-muted">阈值右侧的同类匹配被错误拒绝（FRR），左侧的异类匹配被错误接受（FAR）</span>
          </div>
          <div className="mt-4 max-w-xl">
            <Slider label="判决阈值" value={t} min={0.2} max={0.5} step={0.001} onChange={setT} format={(v) => v.toFixed(3)} accent="signal" />
          </div>
        </div>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <Stat label="错误接受率 FAR" value={(far * 100).toFixed(3)} unit="%" accent="signal" sub="异类被接受 / 全部异类" />
            <Stat label="错误拒绝率 FRR" value={(frr * 100).toFixed(2)} unit="%" accent="jade" sub="同类被拒绝 / 全部同类" />
            <Stat label="等错误率 EER" value={(sc.eer * 100).toFixed(2)} unit="%" sub={`阈值 ≈ ${sc.threshold.toFixed(3)}`} />
            <Stat label="可分性 d′" value={dd.d.toFixed(2)} sub={`均值 ${dd.mg.toFixed(3)} vs ${dd.mi.toFixed(3)}`} />
          </div>
          <LineChart
            height={220}
            xDomain={[0, 0.3]}
            yDomain={[0.7, 1]}
            xLabel="FAR"
            yLabel="1 − FRR"
            fmtX={(v) => v.toFixed(2)}
            fmtY={(v) => v.toFixed(2)}
            series={[{ points: roc.filter(([x, y]) => x <= 0.3 && y >= 0.7), color: '#2563eb', width: 2.2 }]}
          >
            {(sx, sy) => (
              <g>
                <line x1={sx(0)} y1={sy(1)} x2={sx(0.3)} y2={sy(0.7)} stroke="#d4d4d8" strokeDasharray="4 3" />
                {far <= 0.3 && 1 - frr >= 0.7 && <circle cx={sx(far)} cy={sy(1 - frr)} r={5} fill="#ea580c" stroke="#fff" strokeWidth={2} />}
                <circle cx={sx(sc.eer)} cy={sy(1 - sc.eer)} r={4} fill="#7c3aed" />
              </g>
            )}
          </LineChart>
          <MathBlock tex="d'=\frac{|\mu_{\text{异}}-\mu_{\text{同}}|}{\sqrt{(\sigma_{\text{同}}^2+\sigma_{\text{异}}^2)/2}}" />
          <div className="text-[12px] leading-relaxed text-muted">讲义的阈值确定步骤：设定指标 → 画出 ROC 曲线 → 找出状态点对应的阈值。门禁这类安全场景应把阈值左移以压低 FAR；考勤这类便利场景可右移以压低 FRR。紫点为 FAR = FRR 的 EER 点。</div>
        </div>
      </div>
    </LabCard>
  )
}
