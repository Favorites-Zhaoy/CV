import { useMemo, useState } from 'react'
import { CanvasView, Loading, type PointerInfo } from '@/components/common/Figure'
import { LabCard } from '@/components/common/LabCard'
import { Legend, Segmented, Slider, Stat } from '@/components/common/controls'
import { grayToImageData } from '@/lib/canvas'
import { gaborEnhance, minutiae, normalise, orientation, ridgeWavelength, segment, thin } from '@/lib/cv/fingerprint'
import { useAsync, useJson } from '@/lib/hooks'
import { loadImage, readPixels, toGray } from '@/lib/image'

interface FVC {
  competition: string
  db: string
  kind: string
  zh: string
  device: string
  images: { src: string; file: string; w: number; h: number }[]
}
type Step = 'raw' | 'orient' | 'gabor' | 'skeleton' | 'minutiae'

export default function FingerprintEnhanceLab() {
  const meta = useJson<FVC[]>('assets/ch6/fvc/fvc.json')
  const [db, setDb] = useState(0)
  const [imgIdx, setImgIdx] = useState(0)
  const [step, setStep] = useState<Step>('minutiae')
  const [block, setBlock] = useState(16)
  const [segRatio, setSegRatio] = useState(0.45)
  const [sigma, setSigma] = useState(4)
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null)
  const im = meta.data?.[db].images[imgIdx]
  const g = useAsync(async () => (im ? toGray(readPixels(await loadImage(im.src))) : null), [im?.src])

  const res = useMemo(() => {
    if (!g.data) return null
    const n = normalise(g.data)
    const mask = segment(n, block, segRatio)
    const th = orientation(n, block)
    const wl = ridgeWavelength(n, th, mask)
    const enh = gaborEnhance(n, th, mask, wl, sigma)
    const bin = new Uint8Array(enh.data.length)
    for (let i = 0; i < bin.length; i++) bin[i] = mask[i] && enh.data[i] < 0 ? 1 : 0
    const skel = thin(bin, g.data.w, g.data.h)
    const mins = minutiae(skel, mask, g.data.w, g.data.h)
    return { n, mask, th, wl, enh, bin, skel, mins }
  }, [g.data, block, segRatio, sigma])

  const view = useMemo(() => {
    if (!g.data || !res) return null
    const { w, h } = g.data
    if (step === 'raw' || step === 'orient') {
      const id = grayToImageData(g.data, { min: 0, max: 255 })
      for (let i = 0; i < w * h; i++) if (!res.mask[i]) for (let c = 0; c < 3; c++) id.data[i * 4 + c] = id.data[i * 4 + c] * 0.45 + 140 * 0.55
      return id
    }
    if (step === 'gabor') {
      let m = 0
      for (const v of res.enh.data) m = Math.max(m, Math.abs(v))
      const id = grayToImageData({ w, h, data: res.enh.data.map((v) => -v) }, { min: -m * 0.6, max: m * 0.6 })
      return id
    }
    const id = new ImageData(w, h)
    for (let i = 0; i < w * h; i++) {
      const o = i * 4
      const s = res.skel[i]
      const b = res.bin[i]
      const c = s ? 24 : b ? 205 : res.mask[i] ? 250 : 236
      id.data[o] = c
      id.data[o + 1] = c
      id.data[o + 2] = c
      id.data[o + 3] = 255
    }
    return id
  }, [g.data, res, step])

  if (!meta.data || !im || !g.data || !res || !view) return <LabCard eyebrow="LAB 6.3b · 指纹增强" title="指纹增强与细节点"><Loading /></LabCard>
  const { w, h } = g.data
  const endings = res.mins.filter((m) => m.type === 'ending').length
  const bifs = res.mins.length - endings
  const onPointer = (p: PointerInfo) => (p.type === 'leave' ? setZoom(null) : setZoom({ x: Math.round(p.x), y: Math.round(p.y) }))
  const ZR = 20
  return (
    <LabCard
      eyebrow="LAB 6.3b · 指纹增强与三级特征"
      title="方向场 → Gabor 增强 → 细化 → 交叉数提取细节点"
      subtitle="在真实 FVC 指纹上逐步运行 Hong 等（1998）的增强流程：第一级特征是脊线方向场与频率，第二级特征是脊线端点与分叉点。悬停查看局部放大。"
      accent="jade"
      toolbar={
        <Segmented
          size="sm"
          value={step}
          onChange={setStep}
          accent="jade"
          options={[
            { value: 'raw', label: '① 采集与分割' },
            { value: 'orient', label: '② 方向场' },
            { value: 'gabor', label: '③ Gabor 增强' },
            { value: 'skeleton', label: '④ 二值化与细化' },
            { value: 'minutiae', label: '⑤ 细节点' },
          ]}
        />
      }
      notes={`全部在浏览器中计算：均值方差归一化 → 块标准差分割前景 → 最小二乘梯度法求方向场（二倍角向量平滑）→ 沿脊线法向的 x-signature 估计脊线波长（本图中位数 ${res.wl.toFixed(1)} px）→ 16 个方向的偶对称 Gabor 滤波 → 二值化 → Zhang-Suen 细化 → 交叉数 CN=1 为端点、CN=3 为分叉点，去除前景边缘与相距 < 6 px 的伪细节点。未做更复杂的后处理，仍可能残留少量伪细节点。`}
      source={`${meta.data[db].competition} ${meta.data[db].db} · ${im.file}（${meta.data[db].zh}）`}
    >
      <div className="mb-4 grid gap-4 md:grid-cols-[auto_auto_1fr_1fr_1fr] md:items-end">
        <Segmented size="sm" value={db} onChange={(v) => (setDb(v), setImgIdx(0))} accent="jade" options={meta.data.map((d, i) => ({ value: i, label: `${d.competition.slice(3)} ${d.db}` }))} />
        <Segmented size="sm" value={imgIdx} onChange={setImgIdx} accent="jade" options={meta.data[db].images.map((x, i) => ({ value: i, label: x.file.split('/').pop()!.replace('.tif', '') }))} />
        <Slider label="块大小" value={block} min={8} max={24} step={4} onChange={setBlock} format={(v) => `${v} px`} accent="jade" />
        <Slider label="前景阈值（× 全局标准差）" value={segRatio} min={0.15} max={0.9} step={0.05} onChange={setSegRatio} format={(v) => v.toFixed(2)} accent="jade" />
        <Slider label="Gabor σ" value={sigma} min={2} max={6} step={0.5} onChange={setSigma} accent="jade" />
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="mx-auto w-full" style={{ maxWidth: Math.min(620, (w / h) * 620) }}>
          <CanvasView image={view} onPointer={onPointer} cursor="crosshair">
            {step === 'orient' &&
              Array.from({ length: Math.floor(h / block) * Math.floor(w / block) }, (_, k) => {
                const bx = (k % Math.floor(w / block)) * block + block / 2
                const by = Math.floor(k / Math.floor(w / block)) * block + block / 2
                const i = Math.round(by) * w + Math.round(bx)
                if (!res.mask[i]) return null
                const t = res.th[i]
                const L = block * 0.42
                return <line key={k} x1={bx - L * Math.cos(t)} y1={by - L * Math.sin(t)} x2={bx + L * Math.cos(t)} y2={by + L * Math.sin(t)} stroke="#ea580c" strokeWidth={Math.max(1, w / 260)} strokeLinecap="round" />
              })}
            {step === 'minutiae' &&
              res.mins.map((m, i) =>
                m.type === 'ending' ? (
                  <circle key={i} cx={m.x} cy={m.y} r={Math.max(3, w / 90)} fill="none" stroke="#e11d48" strokeWidth={Math.max(1.2, w / 230)} />
                ) : (
                  <rect key={i} x={m.x - Math.max(3, w / 90)} y={m.y - Math.max(3, w / 90)} width={2 * Math.max(3, w / 90)} height={2 * Math.max(3, w / 90)} fill="none" stroke="#2563eb" strokeWidth={Math.max(1.2, w / 230)} />
                ),
              )}
            {zoom && <rect x={zoom.x - ZR} y={zoom.y - ZR} width={2 * ZR} height={2 * ZR} fill="none" stroke="#059669" strokeWidth={Math.max(1, w / 300)} />}
          </CanvasView>
          {step === 'minutiae' && (
            <div className="mt-2">
              <Legend
                items={[
                  { color: '#e11d48', label: '脊线端点（CN = 1）' },
                  { color: '#2563eb', label: '脊线分叉点（CN = 3）', shape: 'box' },
                  { color: '#18181b', label: '骨架（单像素宽脊线）', shape: 'line' },
                ]}
              />
            </div>
          )}
        </div>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <Stat label="脊线波长" value={res.wl.toFixed(1)} unit="px" sub={`≈ ${((res.wl / 500) * 25.4).toFixed(2)} mm @500 dpi`} />
            <Stat label="前景占比" value={((res.mask.reduce((a, b) => a + b, 0) / res.mask.length) * 100).toFixed(0)} unit="%" />
            <Stat label="端点" value={endings} accent="signal" />
            <Stat label="分叉点" value={bifs} accent="cobalt" />
          </div>
          {zoom && (
            <ZoomPanel src={g.data.data} w={w} h={h} cx={zoom.x} cy={zoom.y} r={ZR} />
          )}
          <div className="rounded-[12px] border border-line-soft bg-[#fcfcfb] p-3 text-[12.5px] leading-relaxed text-ink-2">
            {step === 'raw' && '灰色区域为背景：块内灰度标准差太小（没有脊谷起伏）的区域不参与后续计算。注意同一手指两次按压的位置、旋转与压力都不同。'}
            {step === 'orient' && '第一级特征：橙色短线是每个块的脊线方向。方向场是 Gabor 增强的依据，也能用来定位中心点、三角点等奇异点。'}
            {step === 'gabor' && '沿局部脊线方向、按脊线频率滤波：与脊线同向的纹理被增强，断裂的脊线被连接，噪声被抑制——信噪比显著提高。'}
            {step === 'skeleton' && '增强结果二值化后（浅灰为脊线）用 Zhang-Suen 算法细化为单像素宽的骨架（黑线），方便逐点分析拓扑结构。'}
            {step === 'minutiae' && '第二级特征：在骨架上数交叉数 CN = ½Σ|Pᵢ − Pᵢ₊₁|。细节点的位置、类型与方向组成指纹模板，匹配时比较两组细节点。第三级特征（汗孔、脊线轮廓）需要 1000 dpi 以上的图像，500 dpi 的 FVC 图像难以可靠提取。'}
          </div>
        </div>
      </div>
    </LabCard>
  )
}

function ZoomPanel({ src, w, h, cx, cy, r }: { src: Float32Array; w: number; h: number; cx: number; cy: number; r: number }) {
  const id = useMemo(() => {
    const s = 2 * r
    const out = new ImageData(s, s)
    for (let y = 0; y < s; y++)
      for (let x = 0; x < s; x++) {
        const xx = Math.min(w - 1, Math.max(0, cx - r + x))
        const yy = Math.min(h - 1, Math.max(0, cy - r + y))
        const v = src[yy * w + xx]
        const o = (y * s + x) * 4
        out.data[o] = out.data[o + 1] = out.data[o + 2] = v
        out.data[o + 3] = 255
      }
    return out
  }, [src, w, h, cx, cy, r])
  return (
    <div>
      <div className="mb-1 text-[11.5px] text-muted">原图局部放大（{2 * r}×{2 * r} px）</div>
      <CanvasView image={id} pixelated />
    </div>
  )
}
