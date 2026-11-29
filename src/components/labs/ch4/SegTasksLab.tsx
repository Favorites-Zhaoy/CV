import { useMemo, useState } from 'react'
import { ImageCompareSlider } from '@/components/common/ImageCompareSlider'
import { Loading } from '@/components/common/Figure'
import { LabCard } from '@/components/common/LabCard'
import { asset } from '@/lib/assets'
import { categorical } from '@/lib/canvas'
import { useAsync, useJson } from '@/lib/hooks'
import { loadImage, readPixels } from '@/lib/image'

interface VocS {
  id: string
  src: string
  cls: string
  obj: string
  w: number
  h: number
  objects: { name: string; box: number[] }[]
  pixelClasses: number[]
}
interface DS {
  voc: { classes: string[]; palette: number[][]; samples: VocS[] }
}

function overlay(img: ImageData, mask: ImageData, colorOf: (r: number, g: number, b: number) => [number, number, number] | null, alpha: number) {
  const out = new ImageData(img.width, img.height)
  for (let i = 0; i < img.width * img.height; i++) {
    const o = i * 4
    const c = colorOf(mask.data[o], mask.data[o + 1], mask.data[o + 2])
    for (let k = 0; k < 3; k++) out.data[o + k] = c ? img.data[o + k] * (1 - alpha) + c[k] * alpha : img.data[o + k] * 0.55 + 255 * 0.45
    out.data[o + 3] = 255
  }
  return out
}

function Canvas({ id }: { id: ImageData }) {
  return (
    <canvas
      ref={(c) => {
        if (!c) return
        c.width = id.width
        c.height = id.height
        c.getContext('2d')!.putImageData(id, 0, 0)
      }}
      className="block h-full w-full"
    />
  )
}

export default function SegTasksLab() {
  const ds = useJson<DS>('assets/datasets/datasets.json')
  const [k, setK] = useState(0)
  const s = ds.data?.voc.samples[k]
  const imgs = useAsync(async () => {
    if (!s) return null
    const [a, b, c] = await Promise.all([loadImage(s.src), loadImage(s.cls), loadImage(s.obj)])
    return { img: readPixels(a), cls: readPixels(b), obj: readPixels(c) }
  }, [s?.id])
  const pal = ds.data?.voc.palette
  const views = useMemo(() => {
    if (!imgs.data || !pal) return null
    const key = (r: number, g: number, b: number) => (r << 16) | (g << 8) | b
    const clsIdx = new Map(pal.map((c, i) => [key(c[0], c[1], c[2]), i]))
    // semantic: VOC class colour; instance: one colour per object id (palette index of the object png)
    const sem = overlay(imgs.data.img, imgs.data.cls, (r, g, b) => {
      const i = clsIdx.get(key(r, g, b))
      if (i === undefined || i === 0) return null
      if (i === 21) return [255, 255, 255]
      return pal[i] as [number, number, number]
    }, 0.62)
    const inst = overlay(imgs.data.img, imgs.data.obj, (r, g, b) => {
      const i = clsIdx.get(key(r, g, b))
      if (i === undefined || i === 0) return null
      if (i === 21) return [255, 255, 255]
      const c = categorical(i - 1)
      const n = parseInt(c.slice(1), 16)
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
    }, 0.62)
    return { sem, inst }
  }, [imgs.data, pal])

  if (!ds.data || !s) return <LabCard eyebrow="LAB 4.1" title="语义分割与实例分割"><Loading /></LabCard>
  const counts = s.objects.reduce<Record<string, number>>((m, o) => ((m[o.name] = (m[o.name] ?? 0) + 1), m), {})
  return (
    <LabCard
      eyebrow="LAB 4.1 · 语义 vs 实例"
      title="同一张图的两种真值：每个像素“是什么” vs “是哪一个”"
      subtitle="左右拖动对比帘：左侧为语义分割真值（同类同色），右侧为实例分割真值（每个个体一种颜色）。白色描边是 VOC 中“难以判定”的边界像素，不参与评测。"
      accent="jade"
      notes="颜色直接取自 VOC 官方 SegmentationClass / SegmentationObject 调色板 PNG；未标注的背景被淡化显示。"
      source={`PASCAL VOC 2012 · ${s.id}`}
    >
      <div className="mb-3 flex flex-wrap gap-2">
        {ds.data.voc.samples.map((x, i) => (
          <button key={x.id} type="button" onClick={() => setK(i)} className={`overflow-hidden rounded-md border-2 transition-all ${i === k ? 'border-jade' : 'border-transparent opacity-70 hover:opacity-100'}`}>
            <img src={asset(x.src)} className="h-12 w-16 object-cover" alt={x.id} />
          </button>
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_260px]">
        {views ? (
          <ImageCompareSlider aspect={s.w / s.h} left={<Canvas id={views.sem} />} right={<Canvas id={views.inst} />} leftLabel="语义分割" rightLabel="实例分割" />
        ) : (
          <Loading height={360} />
        )}
        <div className="space-y-3">
          <div className="rounded-[12px] border border-line-soft bg-[#fcfcfb] p-3">
            <div className="text-[12px] text-muted">语义类别（像素级）</div>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {s.pixelClasses.map((c) => (
                <span key={c} className="flex items-center gap-1.5 rounded-full border border-line bg-white px-2 py-0.5 text-[12px]">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: `rgb(${pal![c].join(',')})` }} />
                  {ds.data!.voc.classes[c]}
                </span>
              ))}
            </div>
          </div>
          <div className="rounded-[12px] border border-line-soft bg-[#fcfcfb] p-3">
            <div className="text-[12px] text-muted">实例（XML 中的目标个数）</div>
            <div className="mt-1.5 space-y-1">
              {Object.entries(counts).map(([n, c]) => (
                <div key={n} className="flex justify-between font-mono text-[12.5px] text-ink-2">
                  <span>{n}</span>
                  <span>×{c}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-[12px] border border-jade-line bg-jade-soft p-3 text-[12.5px] leading-relaxed text-ink-2">
            语义分割回答“每个像素属于哪一类”，因此同类的多个个体连成一片；实例分割还要把它们分开——这正是第 5 章 Mask R-CNN 要解决的问题。
          </div>
        </div>
      </div>
    </LabCard>
  )
}
