import { useMemo, useState } from 'react'
import { CanvasView, Loading, type PointerInfo } from '@/components/common/Figure'
import { LabCard } from '@/components/common/LabCard'
import { Legend, Segmented, Slider, Stat } from '@/components/common/controls'
import { grayToImageData, hslToRgb } from '@/lib/canvas'
import { canny, gradNeighbour } from '@/lib/cv/segment'
import { useAsync } from '@/lib/hooks'
import { fitSize, loadImage, readPixels, toGray } from '@/lib/image'

const IMAGES = [
  { value: 'assets/ch4/mecca06.png', label: '建筑 mecca06', ref: '参考代码 CannyEdgeDetection · mecca06.jpg' },
  { value: 'assets/ch2/lena-256.jpg', label: 'Lena', ref: '课程上机素材 lena.png' },
  { value: 'assets/ch4/shapessm.png', label: '桌面物体', ref: '参考代码 · shapessm.jpg' },
  { value: 'assets/ch2/rice.png', label: '米粒', ref: '课程上机素材 rice.png' },
]
type Step = 1 | 2 | 3 | 4

export default function CannyLab() {
  const [src, setSrc] = useState(IMAGES[0].value)
  const [step, setStep] = useState<Step>(4)
  const [sigma, setSigma] = useState(1.4)
  const [hiFrac, setHiFrac] = useState(0.22)
  const [ratio, setRatio] = useState(0.4)
  const [op, setOp] = useState<'sobel' | 'prewitt' | 'roberts'>('sobel')
  const [dirView, setDirView] = useState<'mag' | 'dir'>('mag')
  const [p, setP] = useState<{ x: number; y: number } | null>(null)
  const g = useAsync(async () => {
    const im = await loadImage(src)
    const [w, h] = fitSize(im.width, im.height, 300)
    return toGray(readPixels(im, w, h))
  }, [src])
  const maxMag = useMemo(() => {
    if (!g.data) return 1
    const r = canny(g.data, sigma, 1e9, 1e9, op)
    let m = 0
    for (const v of r.mag.data) m = Math.max(m, v)
    return m
  }, [g.data, sigma, op])
  const hi = hiFrac * maxMag
  const lo = ratio * hi
  const r = useMemo(() => (g.data ? canny(g.data, sigma, lo, hi, op) : null), [g.data, sigma, lo, hi, op])

  const view = useMemo(() => {
    if (!r || !g.data) return null
    const { w, h } = g.data
    if (step === 1) return grayToImageData(r.smooth, { min: 0, max: 255 })
    if (step === 2) {
      if (dirView === 'mag') return grayToImageData(r.mag, { min: 0, max: maxMag * 0.6 })
      const out = new ImageData(w, h)
      for (let i = 0; i < w * h; i++) {
        const t = Math.min(1, r.mag.data[i] / (maxMag * 0.5))
        const deg = ((r.ang.data[i] * 180) / Math.PI + 360) % 180
        const [R, G, B] = hslToRgb(deg * 2, 0.85, 0.5 * t)
        out.data[i * 4] = R
        out.data[i * 4 + 1] = G
        out.data[i * 4 + 2] = B
        out.data[i * 4 + 3] = 255
      }
      return out
    }
    if (step === 3) return grayToImageData(r.nms, { min: 0, max: maxMag * 0.6 })
    const out = new ImageData(w, h)
    for (let i = 0; i < w * h; i++) {
      const e = r.edges[i]
      const [R, G, B] = e === 3 ? [255, 255, 255] : e === 2 ? [251, 146, 60] : e === 1 ? [37, 60, 120] : [12, 12, 14]
      out.data[i * 4] = R
      out.data[i * 4 + 1] = G
      out.data[i * 4 + 2] = B
      out.data[i * 4 + 3] = 255
    }
    return out
  }, [r, g.data, step, dirView, maxMag])

  const counts = useMemo(() => {
    if (!r) return [0, 0, 0]
    const c = [0, 0, 0, 0]
    for (const e of r.edges) c[e]++
    return [c[3], c[2], c[1]]
  }, [r])

  if (!g.data || !r || !view) return <LabCard eyebrow="LAB 4.3 · Canny" title="Canny 边缘检测"><Loading /></LabCard>
  const { w } = g.data
  const onPointer = (e: PointerInfo) => (e.type === 'leave' ? setP(null) : setP({ x: Math.max(1, Math.min(w - 2, Math.round(e.x))), y: Math.max(1, Math.min(g.data!.h - 2, Math.round(e.y))) }))
  const pi = p ? p.y * w + p.x : 0
  const nb = p ? gradNeighbour(r.ang.data[pi]) : [1, 0]

  return (
    <LabCard
      eyebrow="LAB 4.3 · Canny 四步流水线"
      title="高斯平滑 → 梯度 → 非极大值抑制 → 双阈值滞后连接"
      subtitle="切换步骤查看每一步的中间结果；悬停任意像素，查看它沿梯度方向与两个邻居的比较（非极大值抑制的判定）。"
      accent="jade"
      toolbar={
        <Segmented
          size="sm"
          value={step}
          onChange={setStep}
          accent="jade"
          options={[
            { value: 1, label: '① 平滑' },
            { value: 2, label: '② 梯度' },
            { value: 3, label: '③ NMS' },
            { value: 4, label: '④ 滞后阈值' },
          ]}
        />
      }
      notes="全部在浏览器中计算：高斯核 σ 可调；梯度算子可在 Roberts / Prewitt / Sobel 间切换；NMS 将梯度方向量化为 0°/45°/90°/135° 后与两侧邻居比较；滞后阈值从强边缘出发沿 8 邻域连接弱边缘。阈值以最大梯度幅值的比例表示。"
      source={IMAGES.find((x) => x.value === src)?.ref}
    >
      <div className="mb-4 grid gap-4 md:grid-cols-[auto_1fr_1fr_1fr] md:items-end">
        <Segmented size="sm" value={src} onChange={setSrc} accent="jade" options={IMAGES.map((x) => ({ value: x.value, label: x.label }))} />
        <Slider label="高斯 σ" value={sigma} min={0.4} max={3} step={0.1} onChange={setSigma} format={(v) => v.toFixed(1)} accent="jade" />
        <Slider label="高阈值 T_h" value={hiFrac} min={0.05} max={0.6} step={0.01} onChange={setHiFrac} format={(v) => `${(v * 100).toFixed(0)}% · ${hi.toFixed(0)}`} accent="signal" />
        <Slider label="低阈值 T_l = k·T_h" value={ratio} min={0.1} max={0.95} step={0.05} onChange={setRatio} format={(v) => `k=${v.toFixed(2)} · ${lo.toFixed(0)}`} accent="signal" />
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,640px)_minmax(0,1fr)]">
        <div>
          {step === 2 && (
            <div className="mb-2 flex flex-wrap items-center gap-3">
              <Segmented size="sm" value={op} onChange={setOp} accent="jade" options={[{ value: 'roberts', label: 'Roberts' }, { value: 'prewitt', label: 'Prewitt' }, { value: 'sobel', label: 'Sobel' }]} />
              <Segmented size="sm" value={dirView} onChange={setDirView} accent="jade" options={[{ value: 'mag', label: '幅值' }, { value: 'dir', label: '方向（色相）' }]} />
            </div>
          )}
          <CanvasView image={view} pixelated onPointer={onPointer} cursor="crosshair">
            {p && (
              <g>
                <rect x={p.x - 1.5} y={p.y - 1.5} width={3} height={3} fill="none" stroke="#ea580c" strokeWidth={0.5} />
                <line x1={p.x + 0.5 - nb[0] * 4} y1={p.y + 0.5 - nb[1] * 4} x2={p.x + 0.5 + nb[0] * 4} y2={p.y + 0.5 + nb[1] * 4} stroke="#ea580c" strokeWidth={0.5} />
              </g>
            )}
          </CanvasView>
          {step === 4 && (
            <div className="mt-2">
              <Legend
                items={[
                  { color: '#ffffff', label: '强边缘 > T_h' },
                  { color: '#fb923c', label: '弱边缘，与强边缘相连 → 保留' },
                  { color: '#253c78', label: '弱边缘，孤立 → 舍弃' },
                ]}
              />
            </div>
          )}
        </div>
        <div className="space-y-3">
          {step === 4 && (
            <div className="grid grid-cols-3 gap-2">
              <Stat label="强边缘" value={counts[0]} />
              <Stat label="保留的弱边缘" value={counts[1]} accent="signal" />
              <Stat label="舍弃的弱边缘" value={counts[2]} />
            </div>
          )}
          <div className="rounded-[12px] border border-line-soft bg-[#fcfcfb] p-3">
            <div className="mb-2 text-[12.5px] font-semibold text-ink">像素检查器 {p ? `(${p.x}, ${p.y})` : ''}</div>
            {p ? (
              <>
                <div className="grid w-max grid-cols-3 gap-1">
                  {[-1, 0, 1].flatMap((dy) =>
                    [-1, 0, 1].map((dx) => {
                      const v = r.mag.data[(p.y + dy) * w + p.x + dx]
                      const along = (dx === nb[0] && dy === nb[1]) || (dx === -nb[0] && dy === -nb[1])
                      const c = dx === 0 && dy === 0
                      return (
                        <div key={`${dx}${dy}`} className={`flex h-11 w-14 items-center justify-center rounded font-mono text-[11.5px] ${c ? 'bg-signal text-white' : along ? 'bg-signal-soft text-signal-strong ring-1 ring-signal' : 'bg-white text-faint'}`}>
                          {v.toFixed(0)}
                        </div>
                      )
                    }),
                  )}
                </div>
                <div className="mt-2 space-y-1 font-mono text-[11.5px] text-ink-2">
                  <div>
                    I_x = {r.gx.data[pi].toFixed(1)}，I_y = {r.gy.data[pi].toFixed(1)}
                  </div>
                  <div>
                    梯度方向 θ = {(((r.ang.data[pi] * 180) / Math.PI + 360) % 360).toFixed(1)}° → 比较方向 ({nb[0]}, {nb[1]})
                  </div>
                  <div className={r.nms.data[pi] > 0 ? 'text-jade' : 'text-muted'}>{r.nms.data[pi] > 0 ? '是梯度方向上的局部最大 → 保留' : '不是局部最大 → 抑制为 0'}</div>
                </div>
              </>
            ) : (
              <div className="text-[12.5px] text-muted">把鼠标移到左图上。</div>
            )}
          </div>
          <div className="rounded-[12px] border border-jade-line bg-jade-soft p-3 text-[12.5px] leading-relaxed text-ink-2">
            {step === 1 && '边缘检测对噪声非常敏感，先用高斯滤波去噪；σ 越大越平滑，细小边缘也会被抹掉。'}
            {step === 2 && 'Sobel 在差分方向用 [1, 2, 1] 加权平滑（离中心近的像素权重大），比 Prewitt 更抗噪；Roberts 只用 2×2 对角差分，对噪声最敏感。'}
            {step === 3 && '只保留沿梯度方向的局部最大值，把粗边缘细化为单像素宽。'}
            {step === 4 && '单一阈值要么漏掉弱边缘、要么引入噪声；双阈值让与强边缘相连的弱边缘得以保留，形成完整的边缘。'}
          </div>
        </div>
      </div>
    </LabCard>
  )
}
