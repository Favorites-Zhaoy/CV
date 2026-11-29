import { useMemo, useState } from 'react'
import { BarChart } from '@/components/common/Charts'
import { CanvasView, Loading, type PointerInfo } from '@/components/common/Figure'
import { LabCard } from '@/components/common/LabCard'
import { Segmented, Stat, Toggle } from '@/components/common/controls'
import { grayToImageData } from '@/lib/canvas'
import { centredGradient } from '@/lib/cv/filters'
import { blockDescriptors, BINS, cellHistograms } from '@/lib/cv/hog'
import { useAsync } from '@/lib/hooks'
import { loadImage, readPixels, toGray } from '@/lib/image'

type Layer = 'image' | 'gx' | 'gy' | 'mag'

export default function HOGLab() {
  const data = useAsync(async () => {
    const im = readPixels(await loadImage('assets/ch2/pedestrian-64x128.png'))
    return { im, g: toGray(im) }
  }, [])
  const [layer, setLayer] = useState<Layer>('image')
  const [glyph, setGlyph] = useState(true)
  const [grid, setGrid] = useState(true)
  const [cell, setCell] = useState({ cx: 3, cy: 4 })

  const hog = useMemo(() => {
    if (!data.data) return null
    const grad = centredGradient(data.data.g)
    const c = cellHistograms(data.data.g)
    const b = blockDescriptors(c.cw, c.chh, c.hist)
    let max = 0
    for (const v of c.hist) max = Math.max(max, v)
    return { grad, ...c, blocks: b, max }
  }, [data.data])

  const layerImg = useMemo(() => {
    if (!data.data || !hog) return null
    if (layer === 'image') return data.data.im
    if (layer === 'mag') return grayToImageData(hog.grad.mag, { min: 0 })
    const g = layer === 'gx' ? hog.grad.gx : hog.grad.gy
    let m = 0
    for (const v of g.data) m = Math.max(m, Math.abs(v))
    return grayToImageData(g, { min: -m, max: m, map: 'diverge' })
  }, [data.data, hog, layer])

  if (!data.data || !hog) return <LabCard eyebrow="LAB 2.3b · HOG" title="方向梯度直方图"><Loading /></LabCard>

  const { cw, chh, hist, blocks, max } = hog
  const ci = (cell.cy * cw + cell.cx) * BINS
  const cellHist = Array.from(hist.slice(ci, ci + BINS))
  const bx = Math.min(cell.cx, cw - 2)
  const by = Math.min(cell.cy, chh - 2)
  const raw: number[] = []
  for (const [yy, xx] of [
    [by, bx],
    [by, bx + 1],
    [by + 1, bx],
    [by + 1, bx + 1],
  ])
    for (let k = 0; k < BINS; k++) raw.push(hist[(yy * cw + xx) * BINS + k])
  const bo = (by * blocks.bw + bx) * 36
  const norm = Array.from(blocks.v.slice(bo, bo + 36))
  // example pixel at the centre of the selected cell
  const px = cell.cx * 8 + 4
  const py = cell.cy * 8 + 4
  const gi = py * 64 + px
  const gx = hog.grad.gx.data[gi]
  const gy = hog.grad.gy.data[gi]
  const mag = Math.hypot(gx, gy)
  const ang = (((Math.atan2(gy, gx) * 180) / Math.PI) % 180 + 180) % 180
  const pos = ang / 20
  const b0 = Math.floor(pos) % 9
  const frac = pos - Math.floor(pos)

  const onPointer = (p: PointerInfo) => p.type !== 'leave' && setCell({ cx: Math.max(0, Math.min(cw - 1, Math.floor(p.x / 8))), cy: Math.max(0, Math.min(chh - 1, Math.floor(p.y / 8))) })

  return (
    <LabCard
      eyebrow="LAB 2.3b · HOG 方向梯度直方图"
      title="64×128 行人窗口的 3780 维描述符"
      subtitle="悬停任意 8×8 子块：查看该子块 9 个方向区间的梯度幅值累加，以及包含它的 2×2 块在 L2-Hys 归一化前后的 36 维向量。"
      toolbar={
        <div className="flex flex-wrap items-center gap-3">
          <Segmented
            size="sm"
            value={layer}
            onChange={setLayer}
            options={[
              { value: 'image', label: '原图' },
              { value: 'gx', label: 'x 梯度' },
              { value: 'gy', label: 'y 梯度' },
              { value: 'mag', label: '梯度幅值' },
            ]}
          />
          <Toggle checked={glyph} onChange={setGlyph} label="方向星图" />
          <Toggle checked={grid} onChange={setGrid} label="子块网格" />
        </div>
      }
      notes="梯度模板 [−1, 0, 1]；无符号方向 0–180° 分 9 个区间（中心 0, 20, …, 160），按与相邻区间中心的距离把幅值线性分到两个区间；块归一化为 L2-Hys（截断 0.2 后再归一化）。星图中每条线段沿边缘方向（梯度方向 + 90°）绘制，长度 ∝ 该区间的累加值。"
      source="PASCAL VOC 2012 · 2007_001585 中的行人标注框，裁成 1:2 后缩放到 64×128"
    >
      <div className="grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
        <div>
          <CanvasView image={layerImg} width={64} height={128} pixelated onPointer={onPointer} cursor="crosshair">
            {grid &&
              Array.from({ length: cw + 1 }, (_, i) => <line key={`v${i}`} x1={i * 8} x2={i * 8} y1={0} y2={128} stroke="#fff" strokeOpacity={0.35} strokeWidth={0.15} />)}
            {grid &&
              Array.from({ length: chh + 1 }, (_, i) => <line key={`h${i}`} x1={0} x2={64} y1={i * 8} y2={i * 8} stroke="#fff" strokeOpacity={0.35} strokeWidth={0.15} />)}
            {glyph &&
              Array.from({ length: cw * chh }, (_, k) => {
                const cx = (k % cw) * 8 + 4
                const cy = Math.floor(k / cw) * 8 + 4
                return Array.from({ length: BINS }, (_, b) => {
                  const v = hist[k * BINS + b] / max
                  if (v < 0.04) return null
                  const a = ((b * 20 + 90) * Math.PI) / 180
                  const L = 3.8 * Math.sqrt(v)
                  return (
                    <line
                      key={`${k}-${b}`}
                      x1={cx - L * Math.cos(a)}
                      y1={cy - L * Math.sin(a)}
                      x2={cx + L * Math.cos(a)}
                      y2={cy + L * Math.sin(a)}
                      stroke={layer === 'image' ? '#facc15' : '#ea580c'}
                      strokeWidth={0.45}
                      strokeOpacity={0.35 + 0.65 * v}
                      strokeLinecap="round"
                    />
                  )
                })
              })}
            <rect x={bx * 8} y={by * 8} width={16} height={16} fill="none" stroke="#2563eb" strokeWidth={0.6} />
            <rect x={cell.cx * 8} y={cell.cy * 8} width={8} height={8} fill="none" stroke="#ea580c" strokeWidth={0.7} />
          </CanvasView>
          <div className="mt-2 font-mono text-[11px] text-muted">
            子块 ({cell.cx}, {cell.cy}) · 块 ({bx}, {by})
          </div>
        </div>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label="子块数" value={`${cw}×${chh}`} sub="8×8 像素 / 子块" />
            <Stat label="块数" value={`${blocks.bw}×${blocks.bh}`} sub="2×2 子块，步长 1" />
            <Stat label="每块维度" value="4×9=36" />
            <Stat label="描述符长度" value={blocks.v.length} accent="cobalt" sub="7 × 15 × 36" />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-[12px] border border-line-soft bg-[#fcfcfb] p-3">
              <div className="mb-1 text-[12.5px] font-semibold text-ink">① 子块方向直方图（9 区间）</div>
              <BarChart values={cellHist} labels={Array.from({ length: 9 }, (_, i) => `${i * 20}°`)} height={96} highlight={[b0, (b0 + 1) % 9]} highlightColor="#ea580c" />
              <div className="mt-2 rounded-md bg-white p-2 font-mono text-[11.5px] leading-relaxed text-ink-2">
                子块中心像素 ({px},{py})：g<sub>x</sub>={gx.toFixed(0)}，g<sub>y</sub>={gy.toFixed(0)} → g={mag.toFixed(1)}，θ={ang.toFixed(1)}°
                <br />
                投票：{(mag * (1 - frac)).toFixed(1)} → {b0 * 20}° 区间，{(mag * frac).toFixed(1)} → {((b0 + 1) % 9) * 20}° 区间
              </div>
            </div>
            <div className="rounded-[12px] border border-line-soft bg-[#fcfcfb] p-3">
              <div className="mb-1 text-[12.5px] font-semibold text-ink">② 2×2 块的 36 维向量</div>
              <div className="text-[11.5px] text-muted">归一化前（4 个子块直方图拼接）</div>
              <BarChart values={raw} height={52} color={(i) => ['#2563eb', '#0891b2', '#7c3aed', '#059669'][Math.floor(i / 9)]} barGap={0.1} />
              <div className="mt-2 text-[11.5px] text-muted">L2-Hys 归一化后（对光照变化更稳健）</div>
              <BarChart values={norm} height={52} max={0.4} color={(i) => ['#2563eb', '#0891b2', '#7c3aed', '#059669'][Math.floor(i / 9)]} barGap={0.1} />
            </div>
          </div>
          <div className="rounded-[12px] border border-cobalt-line bg-cobalt-soft p-3 text-[12.5px] leading-relaxed text-ink-2">
            归一化时每步取相邻 4 个子块，向右（下）移动一个子块的步长，所以 8×16 个子块产生 7×15 个块；把所有块的 36 维向量依次拼接，就得到讲义中长度为 <b>3780</b> 的 HOG 描述符。第 5 章的滑窗车辆检测器就使用同一实现。
          </div>
        </div>
      </div>
    </LabCard>
  )
}
