import { useMemo, useState } from 'react'
import { CanvasView, Loading } from '@/components/common/Figure'
import { LabCard } from '@/components/common/LabCard'
import { Segmented, Slider, Stat } from '@/components/common/controls'
import { grayToImageData } from '@/lib/canvas'
import { adaptiveThreshold, bimodalThreshold, histogram, iterativeThreshold } from '@/lib/cv/segment'
import { useAsync } from '@/lib/hooks'
import { loadImage, readPixels, toGray } from '@/lib/image'

type M = 'fixed' | 'bimodal' | 'iterative' | 'adaptive'

function components(bin: Uint8Array, w: number, h: number, minArea = 20) {
  const lab = new Int32Array(w * h)
  let n = 0
  for (let s = 0; s < w * h; s++) {
    if (!bin[s] || lab[s]) continue
    n++
    const st = [s]
    lab[s] = n
    let area = 0
    while (st.length) {
      const i = st.pop()!
      area++
      const x = i % w
      const y = (i / w) | 0
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const xx = x + dx
        const yy = y + dy
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue
        const j = yy * w + xx
        if (bin[j] && !lab[j]) {
          lab[j] = n
          st.push(j)
        }
      }
    }
    if (area < minArea) n-- // ignore specks
  }
  return n
}

export default function ThresholdLab() {
  const g = useAsync(async () => toGray(readPixels(await loadImage('assets/ch2/rice.png'))), [])
  const [m, setM] = useState<M>('iterative')
  const [T, setT] = useState(128)
  const [iter, setIter] = useState(99)
  const [win, setWin] = useState(41)
  const [C, setC] = useState(-6)
  const hist = useMemo(() => (g.data ? histogram(g.data) : null), [g.data])
  const its = useMemo(() => (hist ? iterativeThreshold(hist, 128) : []), [hist])
  const bim = useMemo(() => (hist ? bimodalThreshold(hist) : null), [hist])

  const thr = m === 'fixed' ? T : m === 'bimodal' ? bim?.t ?? 128 : m === 'iterative' ? its[Math.min(iter, its.length - 1)] : null
  const bin = useMemo(() => {
    if (!g.data) return null
    if (m === 'adaptive') return adaptiveThreshold(g.data, win, C)
    const out = new Uint8Array(g.data.data.length)
    g.data.data.forEach((v, i) => (out[i] = v > thr! ? 1 : 0))
    return out
  }, [g.data, m, thr, win, C])
  const view = useMemo(() => {
    if (!bin || !g.data) return null
    const id = new ImageData(g.data.w, g.data.h)
    for (let i = 0; i < bin.length; i++) {
      const v = bin[i] ? 255 : 0
      id.data[i * 4] = bin[i] ? 255 : 18
      id.data[i * 4 + 1] = v ? 255 : 18
      id.data[i * 4 + 2] = v ? 255 : 24
      id.data[i * 4 + 3] = 255
    }
    return id
  }, [bin, g.data])
  const orig = useMemo(() => (g.data ? grayToImageData(g.data, { min: 0, max: 255 }) : null), [g.data])
  const stats = useMemo(() => (bin && g.data ? { fg: bin.reduce((a, b) => a + b, 0) / bin.length, cc: components(bin, g.data.w, g.data.h) } : null), [bin, g.data])
  // mean background brightness of top vs bottom rows (uneven illumination)
  const illum = useMemo(() => {
    if (!g.data) return null
    const { w, h, data } = g.data
    const rowMed = (y0: number, y1: number) => {
      const vs: number[] = []
      for (let y = y0; y < y1; y++) for (let x = 0; x < w; x++) vs.push(data[y * w + x])
      vs.sort((a, b) => a - b)
      return vs[Math.floor(vs.length * 0.25)]
    }
    return { top: rowMed(0, 30), bottom: rowMed(h - 30, h) }
  }, [g.data])

  if (!g.data || !hist || !view || !orig) return <LabCard eyebrow="LAB 4.4a · 阈值分割" title="阈值分割"><Loading /></LabCard>
  const hmax = Math.max(...hist)
  const shownHist = m === 'bimodal' && bim ? bim.smoothed : hist
  const smax = Math.max(...shownHist)
  return (
    <LabCard
      eyebrow="LAB 4.4a · 阈值分割"
      title="四种求阈值的方法，以及全局阈值为什么不够"
      subtitle="米粒图像的光照上亮下暗。比较固定阈值、直方图双峰法、迭代阈值和自适应阈值得到的二值图与“米粒”连通域个数。"
      accent="jade"
      toolbar={
        <Segmented
          size="sm"
          value={m}
          onChange={setM}
          accent="jade"
          options={[
            { value: 'fixed', label: '固定阈值' },
            { value: 'bimodal', label: '双峰法' },
            { value: 'iterative', label: '迭代阈值' },
            { value: 'adaptive', label: '自适应阈值' },
          ]}
        />
      }
      notes="双峰法：对直方图反复做 3 点平滑直到只剩两个峰，取两峰之间的谷底。迭代阈值从 T₀=128 出发，按前景、背景均值的中点更新直到不变。自适应阈值：像素大于其邻域均值减 C 即为前景（用积分图计算邻域均值）。连通域只统计面积 ≥ 20 的区域。"
      source="课程上机素材 rice.png（254×257）"
    >
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <div>
          <CanvasView image={orig} label="原图" />
          {illum && (
            <div className="mt-2 text-[12px] leading-relaxed text-muted">
              背景亮度（下四分位）：顶部 {illum.top.toFixed(0)}，底部 {illum.bottom.toFixed(0)}——同一个全局阈值很难同时适合上下两部分。
            </div>
          )}
        </div>
        <div>
          <CanvasView image={view} label={m === 'adaptive' ? '自适应阈值结果' : `二值化 T = ${thr}`} />
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Stat label="前景占比" value={stats ? (stats.fg * 100).toFixed(1) : '—'} unit="%" />
            <Stat label="连通域（米粒）" value={stats?.cc ?? '—'} accent="jade" />
          </div>
        </div>
        <div className="space-y-3">
          <div>
            <div className="mb-1 text-[12px] text-muted">{m === 'bimodal' ? '平滑后的灰度直方图' : '灰度直方图'}（0–255）</div>
            <svg viewBox="0 0 256 110" preserveAspectRatio="none" className="h-28 w-full rounded-md border border-line-soft bg-white">
              {shownHist.map((v, i) => (
                <rect key={i} x={i} y={108 - (v / (m === 'bimodal' ? smax : hmax)) * 100} width={1} height={(v / (m === 'bimodal' ? smax : hmax)) * 100} fill={thr != null && i > thr ? '#059669' : '#a1a1aa'} />
              ))}
              {thr != null && <line x1={thr} x2={thr} y1={0} y2={110} stroke="#ea580c" strokeWidth={1.2} vectorEffect="non-scaling-stroke" />}
              {m === 'bimodal' && bim && bim.peaks.map((p) => <circle key={p} cx={p} cy={108 - (shownHist[p] / smax) * 100} r={2.2} fill="#2563eb" />)}
              {m === 'iterative' && its.slice(0, iter + 1).map((t, i) => <line key={i} x1={t} x2={t} y1={0} y2={110} stroke="#ea580c" strokeOpacity={0.25} vectorEffect="non-scaling-stroke" />)}
            </svg>
          </div>
          {m === 'fixed' && <Slider label="阈值 T" value={T} min={0} max={255} onChange={setT} accent="signal" />}
          {m === 'bimodal' && bim && (
            <div className="rounded-md bg-[#f4f4f5] p-2 font-mono text-[12px] text-ink-2">
              两峰：{bim.peaks[0]} 与 {bim.peaks[1]} → 谷底 T = {bim.t}
            </div>
          )}
          {m === 'iterative' && (
            <div className="space-y-2">
              <Slider label="迭代步" value={Math.min(iter, its.length - 1)} min={0} max={its.length - 1} onChange={setIter} format={(v) => `k = ${v}`} accent="signal" />
              <div className="font-mono text-[12px] text-ink-2">{its.map((t, i) => (i <= iter ? t : null)).filter((v) => v !== null).join(' → ')}{iter >= its.length - 1 ? '（两次相等，停止）' : ''}</div>
            </div>
          )}
          {m === 'adaptive' && (
            <>
              <Slider label="邻域窗口" value={win} min={9} max={101} step={2} onChange={setWin} format={(v) => `${v}×${v}`} accent="jade" />
              <Slider label="偏移 C" value={C} min={-30} max={20} onChange={setC} accent="jade" />
            </>
          )}
        </div>
      </div>
    </LabCard>
  )
}
