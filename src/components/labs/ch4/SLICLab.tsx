import { useEffect, useMemo, useState } from 'react'
import { CanvasView, Loading, type PointerInfo } from '@/components/common/Figure'
import { LabCard } from '@/components/common/LabCard'
import { MathBlock } from '@/components/common/MathBlock'
import { Segmented, Slider, Stat, StepControls } from '@/components/common/controls'
import { labelBoundaries } from '@/lib/canvas'
import { labImage, slicInit, slicStep, type SlicState } from '@/lib/cv/cluster'
import { useAsync, useTicker } from '@/lib/hooks'
import { fitSize, loadImage, readPixels } from '@/lib/image'

const IMAGES = [
  { value: 'assets/ch2/lena-256.jpg', label: 'Lena', ref: '课程上机素材 lena.png' },
  { value: 'assets/ch4/km-2007_000175.jpg', label: '羊', ref: 'PASCAL VOC 2012 · 2007_000175' },
  { value: 'assets/ch4/km-2007_000549.jpg', label: '猫', ref: 'PASCAL VOC 2012 · 2007_000549' },
]

export default function SLICLab() {
  const [src, setSrc] = useState(IMAGES[0].value)
  const [K, setK] = useState(200)
  const [m, setM] = useState(10)
  const [fill, setFill] = useState<'image' | 'mean'>('image')
  const [playing, setPlaying] = useState(false)
  const [sel, setSel] = useState<number | null>(null)
  const img = useAsync(async () => {
    const im = await loadImage(src)
    const [w, h] = fitSize(im.width, im.height, 240)
    const id = readPixels(im, w, h)
    return { id, lab: labImage(id) }
  }, [src])
  const [st, setSt] = useState<SlicState | null>(null)
  useEffect(() => {
    if (!img.data) return
    setSt(slicInit(img.data.lab, img.data.id.width, img.data.id.height, K, m))
    setPlaying(false)
    setSel(null)
  }, [img.data, K, m])
  const step = () => {
    if (img.data) setSt((s) => (s ? slicStep(img.data!.lab, s) : s))
  }
  useTicker(playing && (st?.iter ?? 0) < 10, () => step(), 450)
  useEffect(() => {
    if ((st?.iter ?? 0) >= 10) setPlaying(false)
  }, [st])

  const view = useMemo(() => {
    if (!img.data || !st) return null
    const { id } = img.data
    const w = id.width
    const out = new ImageData(w, id.height)
    const hasLabels = st.iter > 0
    const bnd = hasLabels ? labelBoundaries(st.labels, w, id.height) : null
    // mean RGB per superpixel
    let mean: Float64Array | null = null
    if (hasLabels && fill === 'mean') {
      const nc = st.centers.length / 5
      mean = new Float64Array(nc * 4)
      for (let i = 0; i < w * id.height; i++) {
        const c = st.labels[i]
        if (c < 0) continue
        mean[c * 4] += id.data[i * 4]
        mean[c * 4 + 1] += id.data[i * 4 + 1]
        mean[c * 4 + 2] += id.data[i * 4 + 2]
        mean[c * 4 + 3]++
      }
    }
    for (let i = 0; i < w * id.height; i++) {
      const o = i * 4
      if (bnd && bnd[i]) {
        out.data[o] = 255
        out.data[o + 1] = 255
        out.data[o + 2] = 255
      } else if (mean && st.labels[i] >= 0) {
        const c = st.labels[i]
        out.data[o] = mean[c * 4] / mean[c * 4 + 3]
        out.data[o + 1] = mean[c * 4 + 1] / mean[c * 4 + 3]
        out.data[o + 2] = mean[c * 4 + 2] / mean[c * 4 + 3]
      } else {
        out.data[o] = id.data[o]
        out.data[o + 1] = id.data[o + 1]
        out.data[o + 2] = id.data[o + 2]
      }
      out.data[o + 3] = 255
    }
    return out
  }, [img.data, st, fill])

  if (!img.data || !st || !view) return <LabCard eyebrow="LAB 4.2c · SLIC" title="SLIC 超像素"><Loading /></LabCard>
  const nc = st.centers.length / 5
  const S = st.S
  const onPointer = (p: PointerInfo) => {
    if (p.type !== 'down') return
    let best = 0
    let bd = Infinity
    for (let c = 0; c < nc; c++) {
      const d = (st.centers[c * 5 + 3] - p.x) ** 2 + (st.centers[c * 5 + 4] - p.y) ** 2
      if (d < bd) {
        bd = d
        best = c
      }
    }
    setSel(best)
  }
  const sc = sel != null ? [st.centers[sel * 5 + 3], st.centers[sel * 5 + 4]] : null
  return (
    <LabCard
      eyebrow="LAB 4.2c · SLIC 超像素"
      title="Lab + XY 的 5 维局部聚类：只在种子周围 2S×2S 的范围内搜索"
      subtitle="调节超像素个数 K 与紧凑度 m，单步迭代观察边界（白线）收敛；点击图像选中一个聚类中心，查看它的搜索范围。"
      accent="jade"
      toolbar={<StepControls onStep={step} playing={playing} onTogglePlay={() => setPlaying((v) => !v)} onReset={() => img.data && setSt(slicInit(img.data.lab, img.data.id.width, img.data.id.height, K, m))} stepLabel="迭代一次" accent="jade" />}
      notes="实现严格按讲义步骤：均匀撒种（步长 S=√(N/K)）→ 3×3 邻域内移到梯度最小处 → 2S×2S 局部范围计算距离 D → 每个像素取距离最小的中心 → 更新中心。未做连通性后处理，因此可能存在少量孤立碎片。"
      source={IMAGES.find((x) => x.value === src)?.ref}
    >
      <div className="mb-4 grid gap-4 md:grid-cols-[auto_1fr_1fr_auto] md:items-end">
        <Segmented size="sm" value={src} onChange={setSrc} accent="jade" options={IMAGES.map((x) => ({ value: x.value, label: x.label }))} />
        <Slider label="超像素个数 K" value={K} min={40} max={600} step={20} onChange={setK} accent="jade" />
        <Slider label="紧凑度 m" value={m} min={1} max={40} onChange={setM} accent="jade" hint="m 大 → 更规则；m 小 → 更贴合颜色边界" />
        <Segmented size="sm" value={fill} onChange={setFill} accent="jade" options={[{ value: 'image', label: '原图' }, { value: 'mean', label: '均值填充' }]} />
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,640px)_minmax(0,1fr)]">
        <CanvasView image={view} pixelated onPointer={onPointer} cursor="pointer">
          {Array.from({ length: nc }, (_, c) => (
            <circle key={c} cx={st.centers[c * 5 + 3]} cy={st.centers[c * 5 + 4]} r={0.9} fill={c === sel ? '#ea580c' : '#059669'} />
          ))}
          {sc && (
            <g>
              <rect x={sc[0] - S} y={sc[1] - S} width={2 * S} height={2 * S} fill="#ea580c" fillOpacity={0.12} stroke="#ea580c" strokeWidth={0.8} />
              <circle cx={sc[0]} cy={sc[1]} r={2.2} fill="#ea580c" stroke="#fff" strokeWidth={0.6} />
            </g>
          )}
        </CanvasView>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <Stat label="种子步长 S" value={S.toFixed(1)} unit="px" />
            <Stat label="中心数" value={nc} />
            <Stat label="迭代次数" value={st.iter} />
            <Stat label="中心平均移动" value={st.residual.length ? st.residual[st.residual.length - 1].toFixed(2) : '—'} unit="px" accent="jade" />
          </div>
          <MathBlock tex={`S=\\sqrt{N/K}=\\sqrt{${img.data.id.width * img.data.id.height}/${K}}\\approx${S.toFixed(1)}`} />
          <MathBlock tex={`D=\\sqrt{\\left(\\tfrac{d_c}{${m}}\\right)^2+\\left(\\tfrac{d_s}{${S.toFixed(1)}}\\right)^2}`} />
          <div className="rounded-[12px] border border-line-soft bg-[#fcfcfb] p-3 text-[12.5px] leading-relaxed text-ink-2">
            {sc ? (
              <>
                选中中心的搜索窗为 {Math.round(2 * S)}×{Math.round(2 * S)} = {Math.round(4 * S * S)} 个像素；若像 K-Means 一样在全图搜索则要看 {img.data.id.width * img.data.id.height} 个像素。每个像素只被附近约 4 个中心计算距离，复杂度从 O(NK) 降到 O(N)。
              </>
            ) : (
              <>点击图像中的任一位置，查看离它最近的聚类中心的 2S×2S 搜索范围（橙色）。</>
            )}
          </div>
        </div>
      </div>
    </LabCard>
  )
}
