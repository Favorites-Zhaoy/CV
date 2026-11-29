import { useMemo, useState } from 'react'
import { ImageCompareSlider } from '@/components/common/ImageCompareSlider'
import { Loading } from '@/components/common/Figure'
import { LabCard } from '@/components/common/LabCard'
import { Segmented, Stat } from '@/components/common/controls'
import { asset } from '@/lib/assets'
import { useAsync, useJson } from '@/lib/hooks'
import { loadImage, readPixels } from '@/lib/image'

interface ModelOut {
  src: string
  pixelAcc: number
  iou: Record<string, number>
  mIoU: number
}
interface Sample {
  id: string
  src: string
  gt: string
  w: number
  h: number
  models: { fcn: ModelOut; deeplab: ModelOut }
}
interface Data {
  classes: string[]
  samples: Sample[]
}

type View = 'gt' | 'fcn' | 'deeplab'
const NAMES: Record<View, string> = { gt: '真值 GT', fcn: 'FCN-ResNet50', deeplab: 'DeepLabV3-ResNet50' }

function blend(img: ImageData, mask: ImageData) {
  const out = new ImageData(img.width, img.height)
  for (let i = 0; i < img.width * img.height; i++) {
    const o = i * 4
    const r = mask.data[o]
    const g = mask.data[o + 1]
    const b = mask.data[o + 2]
    const bgr = r === 0 && g === 0 && b === 0
    for (let k = 0; k < 3; k++) out.data[o + k] = bgr ? img.data[o + k] * 0.45 + 255 * 0.55 : img.data[o + k] * 0.4 + mask.data[o + k] * 0.6
    out.data[o + 3] = 255
  }
  return out
}

function C({ id }: { id: ImageData }) {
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

function Arch({ kind }: { kind: 'fcn' | 'unet' | 'deeplab' }) {
  if (kind === 'fcn')
    return (
      <svg viewBox="0 0 620 150" className="w-full">
        {['conv1', 'pool1', 'pool2', 'pool3', 'pool4', 'pool5'].map((n, i) => (
          <g key={n}>
            <rect x={10 + i * 58} y={20 + i * 8} width={44} height={110 - i * 16} rx={4} fill={i >= 3 ? '#059669' : '#a7f3d0'} />
            <text x={32 + i * 58} y={146} fontSize={10} textAnchor="middle" fill="#52525b">
              {n}
            </text>
            <text x={32 + i * 58} y={14 + i * 8} fontSize={9.5} textAnchor="middle" fill="#71717a">
              /{2 ** i}
            </text>
          </g>
        ))}
        <g fontSize={10.5} fill="#ea580c">
          <path d="M320,70 C360,70 380,40 420,40" fill="none" stroke="#ea580c" strokeWidth={1.5} />
          <text x={428} y={44}>×32 上采样 → FCN-32s</text>
          <path d="M260,75 C330,90 380,80 420,75" fill="none" stroke="#2563eb" strokeWidth={1.5} />
          <text x={428} y={79} fill="#2563eb">+pool4，×16 → FCN-16s</text>
          <path d="M200,80 C320,120 380,110 420,110" fill="none" stroke="#7c3aed" strokeWidth={1.5} />
          <text x={428} y={114} fill="#7c3aed">+pool3，×8 → FCN-8s</text>
        </g>
      </svg>
    )
  if (kind === 'unet')
    return (
      <svg viewBox="0 0 520 160" className="w-full">
        {[0, 1, 2, 3].map((i) => (
          <g key={i}>
            <rect x={20 + i * 48} y={10 + i * 30} width={30} height={30} rx={4} fill="#059669" />
            <rect x={470 - i * 48} y={10 + i * 30} width={30} height={30} rx={4} fill="#2563eb" />
            <line x1={50 + i * 48} y1={25 + i * 30} x2={470 - i * 48} y2={25 + i * 30} stroke="#a1a1aa" strokeDasharray="4 3" />
          </g>
        ))}
        <rect x={233} y={130} width={54} height={26} rx={4} fill="#18181b" />
        <text x={260} y={147} fontSize={10} fill="#fff" textAnchor="middle">bottleneck</text>
        <text x={260} y={20} fontSize={10.5} fill="#71717a" textAnchor="middle">跳跃连接：同分辨率特征拼接</text>
        <text x={36} y={154} fontSize={10.5} fill="#059669">编码器（下采样）</text>
        <text x={400} y={154} fontSize={10.5} fill="#2563eb">解码器（上采样）</text>
      </svg>
    )
  return (
    <svg viewBox="0 0 520 150" className="w-full">
      <rect x={10} y={45} width={90} height={60} rx={6} fill="#059669" />
      <text x={55} y={72} fontSize={10.5} fill="#fff" textAnchor="middle">ResNet</text>
      <text x={55} y={88} fontSize={9.5} fill="#fff" textAnchor="middle">空洞卷积 输出 /8</text>
      {['1×1', '3×3 r=6', '3×3 r=12', '3×3 r=18', '图像池化'].map((t, i) => (
        <g key={t}>
          <line x1={100} y1={75} x2={150} y2={14 + i * 28} stroke="#a1a1aa" />
          <rect x={150} y={2 + i * 28} width={96} height={22} rx={4} fill={i === 4 ? '#7c3aed' : '#2563eb'} />
          <text x={198} y={17 + i * 28} fontSize={10} fill="#fff" textAnchor="middle">
            {t}
          </text>
          <line x1={246} y1={13 + i * 28} x2={300} y2={75} stroke="#a1a1aa" />
        </g>
      ))}
      <rect x={300} y={60} width={70} height={30} rx={4} fill="#ea580c" />
      <text x={335} y={79} fontSize={10} fill="#fff" textAnchor="middle">拼接 + 1×1</text>
      <line x1={370} y1={75} x2={410} y2={75} stroke="#a1a1aa" />
      <rect x={410} y={60} width={96} height={30} rx={4} fill="#18181b" />
      <text x={458} y={79} fontSize={10} fill="#fff" textAnchor="middle">上采样 → 像素类别</text>
      <text x={198} y={146} fontSize={10.5} fill="#71717a" textAnchor="middle">ASPP：并行多采样率空洞卷积</text>
    </svg>
  )
}

export default function DeepSegLab() {
  const d = useJson<Data>('assets/ch4/deepseg/deepseg.json')
  const [k, setK] = useState(1)
  const [left, setLeft] = useState<View>('fcn')
  const [right, setRight] = useState<View>('deeplab')
  const [arch, setArch] = useState<'fcn' | 'unet' | 'deeplab'>('fcn')
  const s = d.data?.samples[k]
  const imgs = useAsync(async () => {
    if (!s) return null
    const [im, gt, f, dl] = await Promise.all([loadImage(s.src), loadImage(s.gt), loadImage(s.models.fcn.src), loadImage(s.models.deeplab.src)])
    const base = readPixels(im)
    return { gt: blend(base, readPixels(gt)), fcn: blend(base, readPixels(f)), deeplab: blend(base, readPixels(dl)) }
  }, [s?.id])
  const ious = useMemo(() => {
    if (!s) return []
    const names = Array.from(new Set([...Object.keys(s.models.fcn.iou), ...Object.keys(s.models.deeplab.iou)]))
    return names.map((n) => ({ n, f: s.models.fcn.iou[n] ?? 0, d: s.models.deeplab.iou[n] ?? 0 }))
  }, [s])
  if (!d.data || !s) return <LabCard eyebrow="LAB 4.6b" title="FCN 与 DeepLab"><Loading /></LabCard>
  const opts = (['gt', 'fcn', 'deeplab'] as View[]).map((v) => ({ value: v, label: NAMES[v] }))
  return (
    <LabCard
      eyebrow="LAB 4.6b · 真实模型对比"
      title="FCN vs DeepLabV3：同一张 VOC 图像上的真实预测"
      subtitle="两个模型都用 ResNet-50 主干、在 COCO 的 VOC 20 类子集上训练（torchvision 官方权重）。拖动对比帘查看任意两种结果，下方是逐类 IoU。"
      accent="jade"
      notes="预测由 scripts/build_misc.py 在本机用 PyTorch 推理得到，IoU 与像素准确率按 VOC 规则计算（忽略值为 255 的边界像素）。两个模型的训练数据是 COCO，没有使用 VOC 图像；6 张图中 DeepLabV3 有 5 张的 mIoU 更高。"
      source={`PASCAL VOC 2012 · ${s.id} 官方 SegmentationClass 真值`}
    >
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {d.data.samples.map((x, i) => (
          <button key={x.id} type="button" onClick={() => setK(i)} className={`overflow-hidden rounded-md border-2 ${i === k ? 'border-jade' : 'border-transparent opacity-70 hover:opacity-100'}`}>
            <img src={asset(x.src)} className="h-12 w-16 object-cover" alt={x.id} />
          </button>
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,340px)]">
        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <Segmented size="sm" value={left} onChange={setLeft} accent="jade" options={opts} />
            <span className="text-[12px] text-muted">⟷</span>
            <Segmented size="sm" value={right} onChange={setRight} accent="jade" options={opts} />
          </div>
          {imgs.data ? (
            <ImageCompareSlider aspect={s.w / s.h} left={<C id={imgs.data[left]} />} right={<C id={imgs.data[right]} />} leftLabel={NAMES[left]} rightLabel={NAMES[right]} />
          ) : (
            <Loading height={340} />
          )}
        </div>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <Stat label="FCN mIoU" value={(s.models.fcn.mIoU * 100).toFixed(1)} unit="%" sub={`像素准确率 ${(s.models.fcn.pixelAcc * 100).toFixed(1)}%`} />
            <Stat label="DeepLabV3 mIoU" value={(s.models.deeplab.mIoU * 100).toFixed(1)} unit="%" accent="jade" sub={`像素准确率 ${(s.models.deeplab.pixelAcc * 100).toFixed(1)}%`} />
          </div>
          <div className="space-y-1.5">
            {ious.map((r) => (
              <div key={r.n} className="grid grid-cols-[86px_minmax(0,1fr)] items-center gap-2 text-[11.5px]">
                <span className="truncate text-muted">{r.n}</span>
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5">
                    <div className="h-2 rounded-full bg-[#93c5fd]" style={{ width: `${r.f * 100}%` }} />
                    <span className="font-mono text-[10.5px] text-faint">{(r.f * 100).toFixed(0)}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="h-2 rounded-full bg-jade" style={{ width: `${r.d * 100}%` }} />
                    <span className="font-mono text-[10.5px] text-faint">{(r.d * 100).toFixed(0)}</span>
                  </div>
                </div>
              </div>
            ))}
            <div className="flex gap-3 pt-1 text-[11px] text-muted">
              <span className="flex items-center gap-1">
                <span className="h-2 w-3 rounded-full bg-[#93c5fd]" /> FCN
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-3 rounded-full bg-jade" /> DeepLabV3
              </span>
            </div>
          </div>
        </div>
      </div>
      <div className="mt-6 border-t border-line-soft pt-4">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[13px] font-semibold text-ink">三种结构的核心思路</span>
          <Segmented size="sm" value={arch} onChange={setArch} accent="jade" options={[{ value: 'fcn', label: 'FCN 跳跃层' }, { value: 'unet', label: 'U-Net' }, { value: 'deeplab', label: 'DeepLab ASPP' }]} />
        </div>
        <div className="grid gap-4 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <div className="rounded-[12px] border border-line-soft bg-white p-3">
            <Arch kind={arch} />
          </div>
          <div className="text-[12.5px] leading-relaxed text-ink-2">
            {arch === 'fcn' && '5 次池化后分辨率缩小 32 倍。直接把 pool5 的预测上采样 32 倍（FCN-32s）边界粗糙；把 pool4、pool3 的预测依次融合（16s、8s），深层的全局语义与浅层的局部细节结合，结果更精细。'}
            {arch === 'unet' && 'U-Net 是对称的编码器-解码器：编码器逐级下采样提取语义，解码器逐级上采样恢复分辨率，并把编码器同分辨率的特征通过跳跃连接拼接进来，常用于医学图像分割。'}
            {arch === 'deeplab' && 'DeepLab 用空洞卷积保持较高的特征分辨率（输出步长 8 或 16），并用 ASPP 在多个采样率上并行提取上下文；v3 去掉了 CRF，v3+ 再加上一个轻量解码器细化边界。上图对比中 DeepLabV3 的边界与小目标通常更准确。'}
          </div>
        </div>
      </div>
    </LabCard>
  )
}
