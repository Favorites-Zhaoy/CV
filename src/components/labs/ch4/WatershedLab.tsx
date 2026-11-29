import { useMemo, useState } from 'react'
import { CanvasView, Loading } from '@/components/common/Figure'
import { LabCard } from '@/components/common/LabCard'
import { Segmented, Slider, Stat } from '@/components/common/controls'
import { categoricalRGB, cmap } from '@/lib/canvas'
import { gaussianBlur, sobel } from '@/lib/cv/filters'
import { adaptiveThreshold, distanceTransform, regionalMinima, watershed, type Flood } from '@/lib/cv/segment'
import { useAsync } from '@/lib/hooks'
import { loadImage, readPixels, toGray, type Gray } from '@/lib/image'

type Mode = 'gradient' | 'marker'

function cc(bin: Uint8Array, w: number, h: number) {
  const lab = new Int32Array(w * h)
  let n = 0
  for (let s = 0; s < w * h; s++) {
    if (!bin[s] || lab[s]) continue
    n++
    const st = [s]
    lab[s] = n
    while (st.length) {
      const i = st.pop()!
      const x = i % w
      const y = (i / w) | 0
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
        if (bin[j] && !lab[j]) {
          lab[j] = n
          st.push(j)
        }
      }
    }
  }
  return { lab, n }
}

function prepare(g: Gray, mode: Mode) {
  const { w, h } = g
  if (mode === 'gradient') {
    // terrain = gradient magnitude of the smoothed image, quantised to 0..255 (plateaus as in real images)
    const s = sobel(gaussianBlur(g, 1.2))
    let mx = 0
    for (const v of s.mag.data) mx = Math.max(mx, v)
    const relief = new Float32Array(w * h)
    for (let i = 0; i < w * h; i++) relief[i] = Math.round((s.mag.data[i] / mx) * 255)
    const markers = regionalMinima(relief, w, h)
    return { relief, markers, flood: watershed(relief, w, h, markers), binN: 0 }
  }
  // marker-controlled: binary grains -> distance transform -> one marker per distance peak
  const bin = adaptiveThreshold(gaussianBlur(g, 1), 41, -6)
  const d = distanceTransform(bin, w, h)
  const ds = gaussianBlur({ w, h, data: d }, 1.5).data
  const peak = new Uint8Array(w * h)
  const R = 4
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      if (ds[i] < 2.5) continue
      let isMax = true
      for (let dy = -R; dy <= R && isMax; dy++)
        for (let dx = -R; dx <= R; dx++) {
          const xx = x + dx
          const yy = y + dy
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue
          if (ds[yy * w + xx] > ds[i]) {
            isMax = false
            break
          }
        }
      if (isMax) peak[i] = 1
    }
  const pk = cc(peak, w, h)
  const markers = new Int32Array(w * h)
  let mx = 0
  for (const v of ds) mx = Math.max(mx, v)
  const relief = new Float32Array(w * h)
  for (let i = 0; i < w * h; i++) {
    relief[i] = bin[i] ? Math.round(((mx - ds[i]) / mx) * 254) : 255
    if (pk.lab[i]) markers[i] = pk.lab[i]
    else if (!bin[i] && d[i] === 0) markers[i] = pk.n + 1 // background basin
  }
  const flood = watershed(relief, w, h, markers)
  return { relief, markers, flood, binN: cc(bin, w, h).n, bg: pk.n + 1 }
}

function render(g: Gray, f: Flood, relief: Float32Array, level: number, bg?: number): ImageData {
  const out = new ImageData(g.w, g.h)
  for (let i = 0; i < g.w * g.h; i++) {
    const o = i * 4
    const r = relief[i]
    let c: [number, number, number]
    if (f.dam[i] >= 0 && f.dam[i] <= level) c = [220, 38, 38]
    else if (f.labels[i] > 0 && f.level[i] <= level) {
      if (bg && f.labels[i] === bg) c = [30, 41, 59]
      else {
        const [R, G, B] = categoricalRGB(f.labels[i] + 3)
        c = [R * 0.75 + g.data[i] * 0.25, G * 0.75 + g.data[i] * 0.25, B * 0.75 + g.data[i] * 0.25]
      }
    } else {
      const [R, G, B] = cmap('viridis', 1 - r / 255)
      c = [R * 0.5 + 120, G * 0.5 + 120, B * 0.5 + 120]
    }
    out.data[o] = c[0]
    out.data[o + 1] = c[1]
    out.data[o + 2] = c[2]
    out.data[o + 3] = 255
  }
  return out
}

export default function WatershedLab() {
  const g = useAsync(async () => toGray(readPixels(await loadImage('assets/ch2/rice.png'))), [])
  const [mode, setMode] = useState<Mode>('marker')
  const [level, setLevel] = useState(255)
  const prep = useMemo(() => (g.data ? prepare(g.data, mode) : null), [g.data, mode])
  const view = useMemo(() => (g.data && prep ? render(g.data, prep.flood, prep.relief, level, prep.bg) : null), [g.data, prep, level])
  const terrain = useMemo(() => {
    if (!g.data || !prep) return null
    const out = new ImageData(g.data.w, g.data.h)
    prep.relief.forEach((r, i) => {
      const [R, G, B] = cmap('viridis', 1 - r / 255)
      out.data[i * 4] = R
      out.data[i * 4 + 1] = G
      out.data[i * 4 + 2] = B
      out.data[i * 4 + 3] = 255
    })
    return out
  }, [g.data, prep])
  if (!g.data || !prep || !view || !terrain) return <LabCard eyebrow="LAB 4.4b · 分水岭" title="分水岭"><Loading /></LabCard>
  const basins = prep.flood.basins - (mode === 'marker' ? 1 : 0)
  return (
    <LabCard
      eyebrow="LAB 4.4b · 分水岭洪水模拟"
      title="把灰度看作海拔：水从极小值涌出，两盆地相遇处筑坝"
      subtitle="拖动水位，观察洪水逐渐淹没地形：彩色为已淹没的集水盆，红色为堤坝（分水岭）。对比“所有局部极小值都出水”与“标记控制”两种做法。"
      accent="jade"
      toolbar={
        <Segmented
          size="sm"
          value={mode}
          onChange={(v) => (setMode(v), setLevel(255))}
          accent="jade"
          options={[
            { value: 'gradient', label: '梯度地形（无标记）' },
            { value: 'marker', label: '标记控制（距离变换）' },
          ]}
        />
      }
      notes={
        mode === 'gradient'
          ? '地形取平滑后图像的梯度幅值（量化到 0–255），每个区域极小值都作为一个出水口——噪声和纹理产生大量极小值，这就是讲义所说的“过分割”。'
          : '先用自适应阈值得到米粒二值图，再做距离变换：米粒中心离背景最远。以每个距离峰值为一个标记、背景为另一个标记，在“倒置的距离图”上淹没，粘连的米粒沿“腰部”被分开。'
      }
      source="课程上机素材 rice.png"
    >
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_260px]">
        <div>
          <CanvasView image={terrain} pixelated label={mode === 'gradient' ? '地形：梯度幅值（亮 = 低洼）' : '地形：倒置距离（亮 = 米粒中心）'} />
        </div>
        <div>
          <CanvasView image={view} pixelated label={`水位 ${level}`} />
        </div>
        <div className="space-y-3">
          <Slider label="水位（海拔）" value={level} min={0} max={255} onChange={setLevel} accent="jade" />
          <div className="grid grid-cols-2 gap-2">
            <Stat label="集水盆（区域）" value={basins} accent="jade" />
            {mode === 'marker' ? <Stat label="阈值连通域" value={prep.binN} sub="粘连米粒算作一个" /> : <Stat label="出水口" value={prep.flood.basins} sub="所有区域极小值" />}
          </div>
          <div className="rounded-[12px] border border-line-soft bg-[#fcfcfb] p-3 text-[12.5px] leading-relaxed text-ink-2">
            {mode === 'gradient'
              ? `${basins} 个区域远多于米粒数——这正是分水岭的缺点：对噪声敏感、容易过分割，因此通常需要去噪、标记与区域合并等配合。`
              : `标记控制后得到 ${basins} 个区域；直接对阈值结果做连通域分析只有 ${prep.binN} 个——差值主要来自相互接触的米粒被分水岭成功分开（也可能有少量过分割）。`}
          </div>
        </div>
      </div>
    </LabCard>
  )
}
