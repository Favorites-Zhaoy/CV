import { Play, Shuffle, Sparkles } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { CanvasView, Loading } from '@/components/common/Figure'
import { LabCard } from '@/components/common/LabCard'
import { Button, Segmented, Slider, Stat } from '@/components/common/controls'
import { categoricalRGB } from '@/lib/canvas'
import { meanShiftCluster, meanShiftPath } from '@/lib/cv/cluster'
import { rgb2lab } from '@/lib/cv/color'
import { useAsync } from '@/lib/hooks'
import { fitSize, loadImage, readPixels } from '@/lib/image'
import { mulberry32 } from '@/lib/rng'

const IMAGES = [
  { value: 'assets/ch4/km-2007_000175.jpg', label: '草地上的羊', ref: 'PASCAL VOC 2012 · 2007_000175' },
  { value: 'assets/ch4/km-2007_001289.jpg', label: '水面上的鸟', ref: 'PASCAL VOC 2012 · 2007_001289' },
  { value: 'assets/ch4/km-2007_000549.jpg', label: '猫', ref: 'PASCAL VOC 2012 · 2007_000549' },
]
const PW = 460
const PH = 340

export default function MeanShiftLab() {
  const [src, setSrc] = useState(IMAGES[0].value)
  const [h, setH] = useState(9)
  const [path, setPath] = useState<number[][] | null>(null)
  const [shown, setShown] = useState(0)
  const [result, setResult] = useState<{ modes: number[][]; labels: Int32Array } | null>(null)
  const [busy, setBusy] = useState(false)

  const data = useAsync(async () => {
    const im = await loadImage(src)
    const [w, hh] = fitSize(im.width, im.height, 200)
    const full = readPixels(im, w, hh)
    const [sw, sh] = fitSize(im.width, im.height, 64)
    const small = readPixels(im, sw, sh)
    // feature: chroma plane (a*, b*) of CIE Lab
    const toAB = (id: ImageData) => {
      const n = id.width * id.height
      const f = new Float32Array(n * 2)
      for (let i = 0; i < n; i++) {
        const [, a, b] = rgb2lab(id.data[i * 4], id.data[i * 4 + 1], id.data[i * 4 + 2])
        f[i * 2] = a
        f[i * 2 + 1] = b
      }
      return f
    }
    return { full, small, pts: toAB(small), fullAB: toAB(full) }
  }, [src])

  useEffect(() => {
    setPath(null)
    setResult(null)
  }, [src, h])

  const ext = useMemo(() => {
    if (!data.data) return null
    let a0 = Infinity
    let a1 = -Infinity
    let b0 = Infinity
    let b1 = -Infinity
    const p = data.data.pts
    for (let i = 0; i < p.length; i += 2) {
      a0 = Math.min(a0, p[i])
      a1 = Math.max(a1, p[i])
      b0 = Math.min(b0, p[i + 1])
      b1 = Math.max(b1, p[i + 1])
    }
    const pad = 6
    return { a0: a0 - pad, a1: a1 + pad, b0: b0 - pad, b1: b1 + pad }
  }, [data.data])

  // animate the path one mean-shift vector at a time
  useEffect(() => {
    if (!path) return
    setShown(0)
    let k = 0
    const t = setInterval(() => {
      k++
      setShown(k)
      if (k >= path.length - 1) clearInterval(t)
    }, 420)
    return () => clearInterval(t)
  }, [path])

  const seg = useMemo(() => {
    if (!result || !data.data) return null
    const { full, fullAB } = data.data
    const out = new ImageData(full.width, full.height)
    for (let i = 0; i < full.width * full.height; i++) {
      let best = 0
      let bd = Infinity
      result.modes.forEach((m, k) => {
        const d = (fullAB[i * 2] - m[0]) ** 2 + (fullAB[i * 2 + 1] - m[1]) ** 2
        if (d < bd) {
          bd = d
          best = k
        }
      })
      const [r, g, b] = categoricalRGB(best)
      out.data[i * 4] = full.data[i * 4] * 0.35 + r * 0.65
      out.data[i * 4 + 1] = full.data[i * 4 + 1] * 0.35 + g * 0.65
      out.data[i * 4 + 2] = full.data[i * 4 + 2] * 0.35 + b * 0.65
      out.data[i * 4 + 3] = 255
    }
    return out
  }, [result, data.data])

  if (!data.data || !ext) return <LabCard eyebrow="LAB 4.2b · Mean Shift" title="均值漂移"><Loading /></LabCard>
  const { small, pts } = data.data
  const X = (a: number) => ((a - ext.a0) / (ext.a1 - ext.a0)) * PW
  const Y = (b: number) => PH - ((b - ext.b0) / (ext.b1 - ext.b0)) * PH
  const scale = PW / (ext.a1 - ext.a0)
  const cur = path?.[Math.min(shown, path.length - 1)]
  const start = (a: number, b: number) => setPath(meanShiftPath(pts, 2, [a, b], h))
  const runAll = () => {
    setBusy(true)
    setTimeout(() => {
      setResult(meanShiftCluster(pts, 2, h))
      setBusy(false)
    }, 30)
  }

  return (
    <LabCard
      eyebrow="LAB 4.2b · Mean Shift 爬山"
      title="以 r 为半径做圆 → 圆内向量相加得 Mean Shift 向量 → 移到终点 → 收敛到模点"
      subtitle="散点是图像中每个像素在色度平面 (a*, b*) 上的位置（点的颜色即像素颜色）。点击散点图任意位置作为起点，观察窗口如何一步步爬向密度最大处；再对所有像素运行，收敛到同一模点的像素归为一类——聚类数是自动得到的。"
      accent="jade"
      toolbar={
        <div className="flex flex-wrap gap-1.5">
          <Button
            size="sm"
            icon={<Shuffle size={13} />}
            onClick={() => {
              const r = mulberry32(Date.now() & 0xffff)
              const i = Math.floor(r() * (pts.length / 2))
              start(pts[i * 2], pts[i * 2 + 1])
            }}
          >
            随机起点
          </Button>
          <Button size="sm" variant="primary" accent="jade" icon={busy ? <Sparkles size={13} className="animate-spin" /> : <Play size={13} />} onClick={runAll} disabled={busy}>
            对所有像素运行
          </Button>
        </div>
      }
      notes="采用平坦核（圆内等权）以便与讲义图示一致；为在二维中直观展示，特征空间取 CIE Lab 的色度平面 (a*, b*)（讲义中的完整做法是“颜色 + 空间”的高维特征）。全体聚类在 64 px 缩略图的像素上运行，再把原图像素分配到最近的模点。"
      source={IMAGES.find((x) => x.value === src)?.ref}
    >
      <div className="mb-4 grid gap-4 md:grid-cols-[auto_minmax(0,320px)] md:items-end">
        <Segmented size="sm" value={src} onChange={setSrc} accent="jade" options={IMAGES.map((x) => ({ value: x.value, label: x.label }))} />
        <Slider label="窗口半径 r（带宽 h）" value={h} min={3} max={24} step={0.5} onChange={setH} accent="jade" hint="r 越大，模点越少、分割越粗" />
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div>
          <svg
            viewBox={`0 0 ${PW} ${PH}`}
            className="w-full cursor-crosshair rounded-[10px] border border-line bg-white"
            onPointerDown={(e) => {
              const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect()
              const px = ((e.clientX - r.left) / r.width) * PW
              const py = ((e.clientY - r.top) / r.height) * PH
              start(ext.a0 + (px / PW) * (ext.a1 - ext.a0), ext.b0 + ((PH - py) / PH) * (ext.b1 - ext.b0))
            }}
          >
            <line x1={X(0)} x2={X(0)} y1={0} y2={PH} stroke="#e4e4e7" />
            <line x1={0} x2={PW} y1={Y(0)} y2={Y(0)} stroke="#e4e4e7" />
            <text x={PW - 6} y={Y(0) - 5} textAnchor="end" fontSize={10.5} fill="#a1a1aa">a*（绿 → 红）</text>
            <text x={X(0) + 5} y={12} fontSize={10.5} fill="#a1a1aa">b*（蓝 → 黄）</text>
            {Array.from({ length: pts.length / 2 }, (_, i) => (
              <circle
                key={i}
                cx={X(pts[i * 2])}
                cy={Y(pts[i * 2 + 1])}
                r={1.7}
                fill={result ? (() => { const [r, g, b] = categoricalRGB(result.labels[i]); return `rgb(${r},${g},${b})` })() : `rgb(${small.data[i * 4]},${small.data[i * 4 + 1]},${small.data[i * 4 + 2]})`}
                opacity={0.75}
              />
            ))}
            {path && cur && (
              <g>
                <circle cx={X(cur[0])} cy={Y(cur[1])} r={h * scale} fill="#059669" fillOpacity={0.08} stroke="#059669" strokeWidth={1.5} />
                {path.slice(0, shown + 1).map((p, i) =>
                  i === 0 ? null : (
                    <line key={i} x1={X(path[i - 1][0])} y1={Y(path[i - 1][1])} x2={X(p[0])} y2={Y(p[1])} stroke="#ea580c" strokeWidth={2.2} markerEnd="url(#msa)" />
                  ),
                )}
                <circle cx={X(path[0][0])} cy={Y(path[0][1])} r={4} fill="#fff" stroke="#18181b" strokeWidth={1.5} />
                {shown >= path.length - 1 && <circle cx={X(cur[0])} cy={Y(cur[1])} r={5.5} fill="#059669" stroke="#fff" strokeWidth={2} />}
              </g>
            )}
            {result &&
              result.modes.map((m, k) => (
                <g key={k} transform={`translate(${X(m[0])},${Y(m[1])})`}>
                  <path d="M0,-8 L2.4,-2.4 L8,0 L2.4,2.4 L0,8 L-2.4,2.4 L-8,0 L-2.4,-2.4Z" fill="#18181b" stroke="#fff" strokeWidth={1} />
                </g>
              ))}
            <defs>
              <marker id="msa" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
                <path d="M0,0L10,5L0,10z" fill="#ea580c" />
              </marker>
            </defs>
          </svg>
          <div className="mt-1.5 text-[12px] text-muted">白圈 = 起点，绿圈 = 当前窗口（半径 r），橙色箭头 = 每一步的 Mean Shift 向量，绿点 = 收敛到的模点，黑色星形 = 全体运行得到的模点。</div>
        </div>
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            <Stat label="单次轨迹步数" value={path ? path.length - 1 : '—'} />
            <Stat label="像素样本" value={pts.length / 2} />
            <Stat label="模点（类别数）" value={result ? result.modes.length : '—'} accent="jade" sub="自动确定" />
          </div>
          {seg ? (
            <CanvasView image={seg} label="收敛到同一模点 → 同一区域" />
          ) : (
            <div className="flex aspect-[4/3] items-center justify-center rounded-[10px] border border-dashed border-line text-[12.5px] text-muted">
              {busy ? '正在对所有像素做均值漂移…' : '点击“对所有像素运行”查看分割结果'}
            </div>
          )}
        </div>
      </div>
    </LabCard>
  )
}
