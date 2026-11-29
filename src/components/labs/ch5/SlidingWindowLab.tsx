import { useEffect, useMemo, useRef, useState } from 'react'
import { Loading } from '@/components/common/Figure'
import { LabCard } from '@/components/common/LabCard'
import { Badge, Legend, Segmented, Slider, Stat, StepControls } from '@/components/common/controls'
import { asset, fetchBin, fetchJson } from '@/lib/assets'
import { cmap } from '@/lib/canvas'
import { blockDescriptors, cellHistograms, windowFeature, yuvPlanes } from '@/lib/cv/hog'
import { useAsync, useTicker } from '@/lib/hooks'
import { loadImage, makeCanvas, readPixels } from '@/lib/image'

interface Meta {
  weights: string
  bias: number
  dims: number
  trainAcc: number
  testAcc: number
  trainCount: number
  testCount: number
  cars: number
  notcars: number
  patches: string
  refImage: string
  refScore: number
  roads: { src: string; file: string; w: number; h: number }[]
  search: { ystart: number; ystop: number }
}

interface Win {
  x: number
  y: number
  s: number
  score: number
  scale: number
}

const SCALES = [1, 1.5, 2]

function scan(img: ImageData, W: Float32Array, b: number, ystart: number, ystop: number, scales: number[]): Win[] {
  const out: Win[] = []
  for (const scale of scales) {
    const rw = Math.round(img.width / scale)
    const rh = Math.round((ystop - ystart) / scale)
    // crop the search band and resize it (HOG sub-sampling, as in the course notebook's find_cars)
    const c = makeCanvas(img.width, ystop - ystart)
    c.getContext('2d')!.putImageData(img, 0, -ystart)
    const r = makeCanvas(rw, rh)
    const ctx = r.getContext('2d', { willReadFrequently: true })!
    ctx.drawImage(c, 0, 0, rw, rh)
    const band = ctx.getImageData(0, 0, rw, rh)
    const planes = yuvPlanes(band)
    const blocks = planes.map((p) => {
      const h = cellHistograms(p)
      return blockDescriptors(h.cw, h.chh, h.hist)
    })
    const { bw, bh } = blocks[0]
    for (let by = 0; by + 7 <= bh; by += 2)
      for (let bx = 0; bx + 7 <= bw; bx += 2) {
        let s = b
        for (let ch = 0; ch < 3; ch++) {
          const v = blocks[ch].v
          for (let i = 0; i < 7; i++)
            for (let j = 0; j < 7; j++) {
              const vo = ((by + i) * bw + bx + j) * 36
              const wo = ch * 1764 + (i * 7 + j) * 36
              for (let k = 0; k < 36; k++) s += v[vo + k] * W[wo + k]
            }
        }
        out.push({ x: bx * 8 * scale, y: by * 8 * scale + ystart, s: 64 * scale, score: s, scale })
      }
  }
  return out
}

function heatBoxes(heat: Float32Array, w: number, h: number, thr: number) {
  const lab = new Int32Array(w * h)
  const boxes: [number, number, number, number][] = []
  let n = 0
  for (let s = 0; s < w * h; s++) {
    if (heat[s] <= thr || lab[s]) continue
    n++
    let x0 = w
    let y0 = h
    let x1 = 0
    let y1 = 0
    const st = [s]
    lab[s] = n
    while (st.length) {
      const i = st.pop()!
      const x = i % w
      const y = (i / w) | 0
      x0 = Math.min(x0, x)
      y0 = Math.min(y0, y)
      x1 = Math.max(x1, x)
      y1 = Math.max(y1, y)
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
        if (heat[j] > thr && !lab[j]) {
          lab[j] = n
          st.push(j)
        }
      }
    }
    boxes.push([x0, y0, x1 + 1, y1 + 1])
  }
  return boxes
}

export default function SlidingWindowLab() {
  const res = useAsync(async () => {
    const meta = await fetchJson<Meta>('assets/ch5/vehicle-svm.json')
    const W = new Float32Array(await fetchBin(meta.weights))
    const ref = readPixels(await loadImage(meta.refImage))
    const refScore = Array.from(windowFeature(yuvPlanes(ref))).reduce((s, v, i) => s + v * W[i], meta.bias)
    return { meta, W, refScore }
  }, [])
  const [road, setRoad] = useState(1)
  const [thr, setThr] = useState(0.3)
  const [heatThr, setHeatThr] = useState(1)
  const [scales, setScales] = useState<'all' | '1' | '1.5' | '2'>('all')
  const [shown, setShown] = useState(Infinity)
  const [playing, setPlaying] = useState(false)
  const r = res.data?.meta.roads[road]
  const img = useAsync(async () => (r ? readPixels(await loadImage(r.src)) : null), [r?.src])
  const wins = useMemo(() => {
    if (!res.data || !img.data) return []
    const sc = scales === 'all' ? SCALES : [Number(scales)]
    return scan(img.data, res.data.W, res.data.meta.bias, res.data.meta.search.ystart, res.data.meta.search.ystop, sc)
  }, [res.data, img.data, scales])
  useEffect(() => {
    setShown(Infinity)
    setPlaying(false)
  }, [road, scales])
  useTicker(playing, () => {
    setShown((v) => {
      const nv = (Number.isFinite(v) ? v : 0) + 24
      if (nv >= wins.length) {
        setPlaying(false)
        return Infinity
      }
      return nv
    })
  }, 60)
  const visible = Number.isFinite(shown) ? wins.slice(0, shown) : wins
  const pos = visible.filter((w) => w.score > thr)
  const done = !Number.isFinite(shown)

  const heat = useMemo(() => {
    if (!img.data || !done) return null
    const w = img.data.width
    const h = img.data.height
    const H = new Float32Array(w * h)
    for (const p of pos) for (let y = Math.round(p.y); y < Math.min(h, p.y + p.s); y++) for (let x = Math.round(p.x); x < Math.min(w, p.x + p.s); x++) H[y * w + x]++
    return { H, boxes: heatBoxes(H, w, h, heatThr), max: Math.max(1, ...pos.map(() => 1)) }
  }, [img.data, done, pos.length, heatThr, thr]) // eslint-disable-line react-hooks/exhaustive-deps

  const heatCanvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = heatCanvas.current
    if (!c || !img.data) return
    c.width = img.data.width
    c.height = img.data.height
    const ctx = c.getContext('2d')!
    ctx.clearRect(0, 0, c.width, c.height)
    if (!heat) return
    let m = 0
    for (const v of heat.H) m = Math.max(m, v)
    const id = ctx.createImageData(c.width, c.height)
    for (let i = 0; i < heat.H.length; i++) {
      if (!heat.H[i]) continue
      const [R, G, B] = cmap('inferno', 0.35 + 0.65 * (heat.H[i] / m))
      id.data[i * 4] = R
      id.data[i * 4 + 1] = G
      id.data[i * 4 + 2] = B
      id.data[i * 4 + 3] = heat.H[i] > heatThr ? 170 : 90
    }
    ctx.putImageData(id, 0, 0)
  }, [heat, img.data, heatThr])

  if (!res.data || !r) return <LabCard eyebrow="LAB 5.2a · 滑动窗口" title="滑动窗口"><Loading /></LabCard>
  const m = res.data.meta
  const cur = !done && visible.length ? visible[visible.length - 1] : null
  const ok = Math.abs(res.data.refScore - m.refScore) < 1e-3

  return (
    <LabCard
      eyebrow="LAB 5.2a · 滑动窗口 + HOG + SVM"
      title="在真实道路图像上滑动 64×64 窗口，逐个打分，再用热力图合并"
      subtitle="分类器是在 GTI / KITTI 车辆数据上训练的线性 SVM（HOG：YUV 三通道 × 1764 维）。点击自动播放观察窗口扫描；扫描完成后，正窗口累加成热力图，阈值化后按连通域给出最终检测框——与上机 6 练习 1 的流程一致。"
      accent="signal"
      toolbar={<StepControls onStep={() => setShown((v) => Math.min(wins.length, (Number.isFinite(v) ? v : 0) + 24))} playing={playing} onTogglePlay={() => (setShown((v) => (Number.isFinite(v) ? v : 0)), setPlaying((v) => !v))} onReset={() => (setPlaying(false), setShown(0))} stepLabel="扫描 24 个窗口" accent="signal" />}
      notes={
        <>
          窗口步长 2 个 cell（16 px × 尺度），只在 y∈[{m.search.ystart}, {m.search.ystop}) 的路面带内搜索。HOG 先在整条搜索带上一次算好，窗口直接取对应的 7×7 个块（HOG 子采样），因此窗口边缘的梯度与单独裁剪 64×64 训练块时略有差别。
          <span className="ml-1">自检：浏览器对参考车辆块的 SVM 得分 {res.data.refScore.toFixed(4)}，Python 端为 {m.refScore.toFixed(4)}</span>
          <span className="ml-1">{ok ? <Badge accent="jade">一致</Badge> : <Badge accent="signal">不一致</Badge>}</span>
        </>
      }
      source={`上机 6 练习 1 · test_images/${r.file}；训练 ${m.trainCount.toLocaleString()} / 测试 ${m.testCount.toLocaleString()} 块，测试准确率 ${(m.testAcc * 100).toFixed(2)}%`}
    >
      <div className="mb-4 grid gap-4 lg:grid-cols-[auto_auto_1fr_1fr] lg:items-end">
        <Segmented size="sm" value={road} onChange={setRoad} accent="signal" options={m.roads.map((x, i) => ({ value: i, label: x.file }))} />
        <Segmented size="sm" value={scales} onChange={setScales} accent="signal" options={[{ value: 'all', label: '三种尺度' }, { value: '1', label: '×1（64px）' }, { value: '1.5', label: '×1.5' }, { value: '2', label: '×2（128px）' }]} />
        <Slider label="SVM 得分阈值" value={thr} min={-0.5} max={1.5} step={0.05} onChange={setThr} format={(v) => v.toFixed(2)} accent="signal" />
        <Slider label="热力图阈值（重叠窗口数 >）" value={heatThr} min={0} max={6} onChange={setHeatThr} accent="signal" />
      </div>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_260px]">
        <div>
          <div className="relative w-full overflow-hidden rounded-[10px] border border-line" style={{ aspectRatio: `${r.w} / ${r.h}` }}>
            <img src={asset(r.src)} className="absolute inset-0 h-full w-full" alt="" />
            <canvas ref={heatCanvas} className="absolute inset-0 h-full w-full" />
            <svg viewBox={`0 0 ${r.w} ${r.h}`} className="absolute inset-0 h-full w-full">
              <rect x={0} y={m.search.ystart} width={r.w} height={m.search.ystop - m.search.ystart} fill="none" stroke="#fff" strokeDasharray="10 6" strokeWidth={2} opacity={0.7} />
              {!done &&
                visible.map((w, i) =>
                  w.score > thr ? <rect key={i} x={w.x} y={w.y} width={w.s} height={w.s} fill="#ef4444" fillOpacity={0.12} stroke="#ef4444" strokeWidth={2} /> : null,
                )}
              {cur && <rect x={cur.x} y={cur.y} width={cur.s} height={cur.s} fill="none" stroke="#facc15" strokeWidth={4} />}
              {done && heat && heat.boxes.map((b, i) => <rect key={i} x={b[0]} y={b[1]} width={b[2] - b[0]} height={b[3] - b[1]} fill="none" stroke="#22c55e" strokeWidth={5} rx={4} />)}
            </svg>
          </div>
          <div className="mt-2">
            <Legend
              items={[
                { color: '#facc15', label: '当前窗口', shape: 'box' },
                { color: '#ef4444', label: 'SVM 判为车辆的窗口', shape: 'box' },
                { color: '#f97316', label: '热力图（窗口重叠次数）' },
                { color: '#22c55e', label: '最终检测框（热力图连通域）', shape: 'box' },
              ]}
            />
          </div>
        </div>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <Stat label="已扫描窗口" value={visible.length} sub={`共 ${wins.length}`} />
            <Stat label="正窗口" value={pos.length} accent="signal" />
            <Stat label="当前窗口得分" value={cur ? cur.score.toFixed(2) : '—'} sub={cur ? `尺度 ×${cur.scale}` : ''} />
            <Stat label="检测到的车" value={done && heat ? heat.boxes.length : '—'} accent="jade" />
          </div>
          <div>
            <div className="mb-1 text-[11.5px] text-muted">训练样本（上：车辆，下：非车辆，64×64 真实图像块）</div>
            <img src={asset(m.patches)} className="pixelated w-full rounded-md border border-line" alt="" />
          </div>
          <div className="rounded-[12px] border border-line-soft bg-[#fcfcfb] p-3 text-[12.5px] leading-relaxed text-ink-2">
            讲义：滑窗“方法简单，但计算量极大，效率低下”。这一张图只用了 3 种尺度、步长 16 px，就已经要评估 {wins.length} 个窗口；同一辆车会被多个窗口重复命中，需要热力图或 NMS 去重。
          </div>
        </div>
      </div>
    </LabCard>
  )
}
