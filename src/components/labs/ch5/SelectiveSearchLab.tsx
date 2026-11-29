import { FastForward } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { CanvasView, Loading } from '@/components/common/Figure'
import { LabCard } from '@/components/common/LabCard'
import { Button, Legend, Slider, Stat, StepControls, Toggle } from '@/components/common/controls'
import { categoricalRGB, labelBoundaries } from '@/lib/canvas'
import { iou, type Box } from '@/lib/cv/detect'
import { felzenszwalb, similarity, ssInit, ssStep, type SSState } from '@/lib/cv/selective'
import { useAsync, useJson, useTicker } from '@/lib/hooks'
import { loadImage, readPixels } from '@/lib/image'

interface VS {
  id: string
  w: number
  h: number
  objects: { name: string; box: number[] }[]
  small: { src: string; w: number; h: number }
}

export default function SelectiveSearchLab() {
  const meta = useJson<Record<string, VS>>('assets/ch5/voc-samples.json')
  const s = meta.data?.ss
  const img = useAsync(async () => (s ? readPixels(await loadImage(s.small.src)) : null), [s?.small.src])
  const [k, setK] = useState(120)
  const [showBoxes, setShowBoxes] = useState(true)
  const [playing, setPlaying] = useState(false)
  const [, force] = useState(0)
  const st = useRef<SSState | null>(null)
  const init = useMemo(() => (img.data ? felzenszwalb(img.data, k, 20) : null), [img.data, k])
  useEffect(() => {
    if (!img.data || !init) return
    st.current = ssInit(img.data, init.labels, init.n)
    setPlaying(false)
    force((v) => v + 1)
  }, [img.data, init])
  const step = (n = 1) => {
    if (!st.current) return false
    let ok = true
    for (let i = 0; i < n && ok; i++) ok = ssStep(st.current)
    force((v) => v + 1)
    return ok
  }
  useTicker(playing, () => {
    const ok = step(1)
    if (!ok) setPlaying(false)
    return ok
  }, 220)

  const S = st.current
  const view = useMemo(() => {
    if (!img.data || !S) return null
    const { width: w, height: h } = img.data
    const owner = S.owner
    const bnd = labelBoundaries(owner, w, h)
    const out = new ImageData(w, h)
    for (let i = 0; i < w * h; i++) {
      const [r, g, b] = categoricalRGB(owner[i] + 5)
      const o = i * 4
      const a = bnd[i] ? 0 : 0.45
      out.data[o] = bnd[i] ? 255 : img.data.data[o] * (1 - a) + r * a
      out.data[o + 1] = bnd[i] ? 255 : img.data.data[o + 1] * (1 - a) + g * a
      out.data[o + 2] = bnd[i] ? 255 : img.data.data[o + 2] * (1 - a) + b * a
      out.data[o + 3] = 255
    }
    return out
  }, [img.data, S, S?.merges.length]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!s || !img.data || !S || !view) return <LabCard eyebrow="LAB 5.2b · 选择性搜索" title="选择性搜索"><Loading /></LabCard>
  const sc = s.small.w / s.w
  const gts: Box[] = s.objects.map((o) => o.box.map((v) => v * sc) as Box)
  const proposals = S.regions.map((r) => r.box)
  const bestIoU = gts.map((g) => Math.max(...proposals.map((p) => iou(p, g))))
  const last = S.merges[S.merges.length - 1]
  const lastBox = last ? S.regions[last.to].box : null
  const alive = S.regions.filter((r) => r.alive).length
  const lastSim = last ? similarity(S.regions[last.a], S.regions[last.b], S.imgArea) : null

  return (
    <LabCard
      eyebrow="LAB 5.2b · 选择性搜索"
      title="先过分割，再按相似度自底向上逐步合并，每次合并都产生一个候选框"
      subtitle="左图为当前区域划分（初始区域来自基于图的分割）；每一步合并颜色、大小、形状最相似的一对相邻区域，橙框为本步新区域的外接矩形。"
      accent="signal"
      toolbar={<StepControls onStep={() => step(1)} playing={playing} onTogglePlay={() => setPlaying((v) => !v)} onReset={() => img.data && init && ((st.current = ssInit(img.data, init.labels, init.n)), setPlaying(false), force((v) => v + 1))} stepLabel="合并一次" accent="signal" />}
      notes="实现：Felzenszwalb 图分割（σ = 0.8，最小区域 20 px）→ 相似度 = 颜色直方图交（RGB 各 25 区间）+ 大小相似度 + 形状契合度（讲义中的纹理相似度此处省略）→ 层次合并直到只剩一个区域。图像缩小到 220 px 以便实时运行。"
      source={`PASCAL VOC 2012 · ${s.id}（GT：${s.objects.map((o) => o.name).join(', ')}）`}
    >
      <div className="mb-4 grid gap-4 md:grid-cols-[minmax(0,320px)_auto_auto] md:items-end">
        <Slider label="图分割参数 k（越大初始区域越少）" value={k} min={40} max={400} step={20} onChange={setK} accent="signal" />
        <div>
          <Button size="sm" icon={<FastForward size={13} />} onClick={() => step(10000)}>
            合并到底
          </Button>
        </div>
        <Toggle checked={showBoxes} onChange={setShowBoxes} label="显示全部候选框" accent="signal" />
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_260px]">
        <CanvasView image={view} pixelated label={`当前区域 ${alive} 个`}>
          {lastBox && <rect x={lastBox[0]} y={lastBox[1]} width={lastBox[2] - lastBox[0]} height={lastBox[3] - lastBox[1]} fill="none" stroke="#ea580c" strokeWidth={2} />}
        </CanvasView>
        <CanvasView image={readPixelsCached(img.data)} label={`候选框 ${proposals.length} 个`}>
          {showBoxes &&
            proposals.map((b, i) => <rect key={i} x={b[0]} y={b[1]} width={b[2] - b[0]} height={b[3] - b[1]} fill="none" stroke="#fde68a" strokeWidth={0.6} opacity={0.55} />)}
          {gts.map((g, i) => (
            <rect key={`g${i}`} x={g[0]} y={g[1]} width={g[2] - g[0]} height={g[3] - g[1]} fill="none" stroke="#2563eb" strokeWidth={2.2} />
          ))}
          {gts.map((g, i) => {
            const b = proposals.reduce((best, p) => (iou(p, g) > iou(best, g) ? p : best), proposals[0])
            return <rect key={`b${i}`} x={b[0]} y={b[1]} width={b[2] - b[0]} height={b[3] - b[1]} fill="none" stroke="#10b981" strokeWidth={2} strokeDasharray="5 3" />
          })}
        </CanvasView>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <Stat label="初始区域" value={init?.n ?? '—'} />
            <Stat label="已合并" value={S.merges.length} />
            <Stat label="候选框总数" value={proposals.length} accent="signal" />
            <Stat label="最佳 IoU（与 GT）" value={bestIoU.length ? Math.max(...bestIoU).toFixed(2) : '—'} accent="jade" />
          </div>
          {lastSim && (
            <div className="rounded-[12px] border border-line-soft bg-[#fcfcfb] p-3 font-mono text-[11.5px] leading-relaxed text-ink-2">
              <div className="mb-1 font-sans text-[12.5px] font-semibold text-ink">本步合并的相似度</div>
              s_color = {lastSim.col.toFixed(3)}
              <br />
              s_size = {lastSim.size.toFixed(3)}
              <br />
              s_fill = {lastSim.fill.toFixed(3)}
              <br />s = {lastSim.total.toFixed(3)}
            </div>
          )}
          <Legend
            items={[
              { color: '#2563eb', label: 'GT（VOC XML）', shape: 'box' },
              { color: '#10b981', label: '与 GT 最吻合的候选框', shape: 'box' },
              { color: '#fde68a', label: '所有候选框', shape: 'box' },
            ]}
          />
        </div>
      </div>
    </LabCard>
  )
}

const cache = new WeakMap<ImageData, ImageData>()
function readPixelsCached(id: ImageData) {
  let v = cache.get(id)
  if (!v) {
    v = new ImageData(new Uint8ClampedArray(id.data), id.width, id.height)
    cache.set(id, v)
  }
  return v
}
