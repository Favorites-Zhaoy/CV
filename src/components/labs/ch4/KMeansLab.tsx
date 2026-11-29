import { useEffect, useMemo, useState } from 'react'
import { LineChart } from '@/components/common/Charts'
import { CanvasView, Loading } from '@/components/common/Figure'
import { LabCard } from '@/components/common/LabCard'
import { Segmented, Slider, Stat, StepControls, Toggle } from '@/components/common/controls'
import { isolatedCount, kmeansInit, kmeansStep, type KMState } from '@/lib/cv/cluster'
import { useAsync, useTicker } from '@/lib/hooks'
import { fitSize, loadImage, readPixels } from '@/lib/image'
import { mulberry32 } from '@/lib/rng'

const IMAGES = [
  { value: 'assets/ch4/km-2007_000175.jpg', label: '草地上的羊', ref: '2007_000175' },
  { value: 'assets/ch4/km-2007_001289.jpg', label: '水面上的鸟', ref: '2007_001289' },
  { value: 'assets/ch4/km-2007_000549.jpg', label: '猫', ref: '2007_000549' },
]

function features(id: ImageData, lambda: number, xy: boolean) {
  const n = id.width * id.height
  const dim = xy ? 5 : 3
  const f = new Float32Array(n * dim)
  const s = 255 / Math.max(id.width, id.height)
  for (let i = 0; i < n; i++) {
    f[i * dim] = id.data[i * 4]
    f[i * dim + 1] = id.data[i * 4 + 1]
    f[i * dim + 2] = id.data[i * 4 + 2]
    if (xy) {
      f[i * dim + 3] = (i % id.width) * s * lambda
      f[i * dim + 4] = Math.floor(i / id.width) * s * lambda
    }
  }
  return { f, dim }
}

function render(id: ImageData, st: KMState, showBorders: boolean): ImageData {
  const out = new ImageData(id.width, id.height)
  const w = id.width
  for (let i = 0; i < w * id.height; i++) {
    const c = st.labels[i]
    const o = i * 4
    if (c < 0) {
      out.data[o] = id.data[o]
      out.data[o + 1] = id.data[o + 1]
      out.data[o + 2] = id.data[o + 2]
    } else {
      out.data[o] = st.centers[c * st.dim]
      out.data[o + 1] = st.centers[c * st.dim + 1]
      out.data[o + 2] = st.centers[c * st.dim + 2]
      if (showBorders && ((i % w < w - 1 && st.labels[i + 1] !== c) || st.labels[i + w] !== undefined && st.labels[i + w] !== c)) {
        out.data[o] = 255
        out.data[o + 1] = 255
        out.data[o + 2] = 255
      }
    }
    out.data[o + 3] = 255
  }
  return out
}

export default function KMeansLab() {
  const [src, setSrc] = useState(IMAGES[0].value)
  const [K, setK] = useState(4)
  const [lambda, setLambda] = useState(0.8)
  const [borders, setBorders] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [seed, setSeed] = useState(3)
  const [nonce, setNonce] = useState(0)
  const img = useAsync(async () => {
    const im = await loadImage(src)
    const [w, h] = fitSize(im.width, im.height, 200)
    return readPixels(im, w, h)
  }, [src])
  const feats = useMemo(() => (img.data ? { rgb: features(img.data, lambda, false), rgbxy: features(img.data, lambda, true) } : null), [img.data, lambda])
  const [runs, setRuns] = useState<{ a: KMState; b: KMState } | null>(null)

  // same K random pixels for both runs, so the only difference is the feature space
  useEffect(() => {
    if (!feats) return
    const r1 = mulberry32(seed)
    const r2 = mulberry32(seed)
    setRuns({ a: kmeansInit(feats.rgb.f, 3, K, r1), b: kmeansInit(feats.rgbxy.f, 5, K, r2) })
    setPlaying(false)
  }, [feats, K, seed, nonce])

  const done = runs ? runs.a.moved === 0 && runs.b.moved === 0 && runs.a.iter > 0 : false
  const step = () => {
    if (!feats) return
    setRuns((r) => (r ? { a: kmeansStep(feats.rgb.f, r.a), b: kmeansStep(feats.rgbxy.f, r.b) } : r))
  }
  useTicker(playing && !done && (runs?.a.iter ?? 0) < 30, () => step(), 380)
  useEffect(() => {
    if (done || (runs?.a.iter ?? 0) >= 30) setPlaying(false)
  }, [done, runs])

  const views = useMemo(() => (img.data && runs ? { a: render(img.data, runs.a, borders), b: render(img.data, runs.b, borders) } : null), [img.data, runs, borders])
  const iso = useMemo(() => (img.data && runs && runs.a.iter ? { a: isolatedCount(runs.a.labels, img.data.width, img.data.height), b: isolatedCount(runs.b.labels, img.data.width, img.data.height) } : null), [img.data, runs])

  return (
    <LabCard
      eyebrow="LAB 4.2a · K-Means 像素聚类"
      title="以 RGB 为特征 vs 在 RGB 中纳入坐标 (x, y)"
      subtitle="左右两次运行从同一组随机像素出发、同步迭代，唯一的区别是特征空间。只用颜色时会出现离散的点；加入坐标后同一簇的像素在空间上更连贯。"
      accent="jade"
      toolbar={<StepControls onStep={step} playing={playing} onTogglePlay={() => setPlaying((v) => !v)} onReset={() => setNonce((n) => n + 1)} stepLabel="分配 + 更新" accent="jade" disabled={done} />}
      notes="每个像素显示为它所属簇的中心颜色（与讲义 p11 的示意一致）。坐标先缩放到与 RGB 相同的 0–255 量程再乘以空间权重 λ。“离散的点”统计四邻域都属于其他簇的像素数。"
      source={`PASCAL VOC 2012 · ${IMAGES.find((x) => x.value === src)?.ref}（缩放到 200 px）`}
    >
      <div className="mb-4 grid gap-4 md:grid-cols-[auto_1fr_1fr_auto] md:items-end">
        <Segmented size="sm" value={src} onChange={setSrc} accent="jade" options={IMAGES.map((x) => ({ value: x.value, label: x.label }))} />
        <Slider label="聚类数 K" value={K} min={2} max={8} onChange={setK} accent="jade" />
        <Slider label="空间权重 λ（仅右图）" value={lambda} min={0.2} max={2} step={0.1} onChange={setLambda} format={(v) => v.toFixed(1)} accent="jade" />
        <div className="flex gap-3">
          <Toggle checked={borders} onChange={setBorders} label="簇边界" accent="jade" />
          <button type="button" className="text-[12px] text-cobalt hover:underline" onClick={() => setSeed((s) => s + 1)}>
            换一组初始中心
          </button>
        </div>
      </div>
      {!views || !runs ? (
        <Loading height={320} />
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_260px]">
          <div>
            <div className="mb-1.5 flex items-baseline justify-between text-[12.5px]">
              <span className="font-semibold text-ink">特征 = (R, G, B)</span>
              <span className="font-mono text-muted">迭代 {runs.a.iter}</span>
            </div>
            <CanvasView image={views.a} pixelated />
          </div>
          <div>
            <div className="mb-1.5 flex items-baseline justify-between text-[12.5px]">
              <span className="font-semibold text-ink">特征 = (R, G, B, λx, λy)</span>
              <span className="font-mono text-muted">迭代 {runs.b.iter}</span>
            </div>
            <CanvasView image={views.b} pixelated />
          </div>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <Stat label="离散点 · RGB" value={iso?.a ?? '—'} accent="signal" />
              <Stat label="离散点 · RGB+XY" value={iso?.b ?? '—'} accent="jade" />
              <Stat label="本轮改变归属" value={runs.a.iter ? runs.a.moved : '—'} sub="RGB 运行" />
              <Stat label="状态" value={done ? '收敛' : runs.a.iter ? '迭代中' : '已初始化'} accent={done ? 'jade' : undefined} />
            </div>
            {runs.a.objective.length > 1 && (
              <div>
                <div className="mb-1 text-[11.5px] text-muted">RGB 运行的平均平方误差 J/n（单调下降 → 可收敛）</div>
                <LineChart
                  height={140}
                  xDomain={[1, Math.max(2, runs.a.objective.length)]}
                  yDomain={[0, Math.max(...runs.a.objective) * 1.05]}
                  xTicks={Math.min(5, runs.a.objective.length - 1)}
                  fmtX={(v) => v.toFixed(0)}
                  fmtY={(v) => v.toFixed(0)}
                  series={[{ points: runs.a.objective.map((v, i) => [i + 1, v]), color: '#059669', area: true }]}
                />
              </div>
            )}
          </div>
        </div>
      )}
    </LabCard>
  )
}
