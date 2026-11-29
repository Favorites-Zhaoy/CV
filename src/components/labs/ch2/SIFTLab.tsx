import { useMemo, useState } from 'react'
import { CanvasView, Loading } from '@/components/common/Figure'
import { LabCard } from '@/components/common/LabCard'
import { Legend, Segmented, Slider, Stat, Toggle } from '@/components/common/controls'
import { asset } from '@/lib/assets'
import { grayToImageData } from '@/lib/canvas'
import { gaussianBlur } from '@/lib/cv/filters'
import { useAsync, useJson } from '@/lib/hooks'
import { loadImage, readPixels, resizeGray, toGray, type Gray } from '@/lib/image'

const S = 3 // intervals per octave
const SIGMA0 = 1.6

interface Octave {
  gauss: Gray[]
  dog: Gray[]
  sigmas: number[]
}

function buildOctave(base: Gray): Octave {
  const k = Math.pow(2, 1 / S)
  const sigmas = Array.from({ length: S + 3 }, (_, i) => SIGMA0 * Math.pow(k, i))
  // blur the base incrementally so that image i has total blur sigmas[i]
  const gauss: Gray[] = [gaussianBlur(base, SIGMA0)]
  for (let i = 1; i < sigmas.length; i++) {
    const inc = Math.sqrt(sigmas[i] ** 2 - sigmas[i - 1] ** 2)
    gauss.push(gaussianBlur(gauss[i - 1], inc))
  }
  const dog = gauss.slice(1).map((g, i) => {
    const d = new Float32Array(g.data.length)
    for (let j = 0; j < d.length; j++) d[j] = g.data[j] - gauss[i].data[j]
    return { w: g.w, h: g.h, data: d }
  })
  return { gauss, dog, sigmas }
}

interface Kp {
  x: number
  y: number
  s: number
  v: number
  max: boolean
}

function extrema(o: Octave, thr: number): Kp[] {
  const out: Kp[] = []
  const { w, h } = o.dog[0]
  const B = 4 // ignore a thin border: blur near the edge creates spurious extrema
  for (let s = 1; s < o.dog.length - 1; s++)
    for (let y = B; y < h - B; y++)
      for (let x = B; x < w - B; x++) {
        const v = o.dog[s].data[y * w + x]
        if (Math.abs(v) < thr) continue
        let isMax = true
        let isMin = true
        for (let ds = -1; ds <= 1 && (isMax || isMin); ds++)
          for (let dy = -1; dy <= 1; dy++)
            for (let dx = -1; dx <= 1; dx++) {
              if (!ds && !dy && !dx) continue
              const u = o.dog[s + ds].data[(y + dy) * w + x + dx]
              if (u >= v) isMax = false
              if (u <= v) isMin = false
            }
        if (isMax || isMin) out.push({ x, y, s, v, max: isMax })
      }
  return out
}

function NeighbourCube({ o, kp }: { o: Octave; kp: Kp }) {
  const w = o.dog[0].w
  return (
    <div className="flex items-end gap-2">
      {[-1, 0, 1].map((ds) => (
        <div key={ds}>
          <div className="mb-1 text-center font-mono text-[10px] text-muted">DoG{kp.s + ds}</div>
          <div className="grid grid-cols-3 gap-[2px]">
            {[-1, 0, 1].flatMap((dy) =>
              [-1, 0, 1].map((dx) => {
                const v = o.dog[kp.s + ds].data[(kp.y + dy) * w + kp.x + dx]
                const c = ds === 0 && dx === 0 && dy === 0
                return (
                  <div key={`${dx}${dy}`} className={`flex h-9 w-9 items-center justify-center rounded font-mono text-[10px] ${c ? 'bg-signal text-white' : 'bg-[#f4f4f5] text-ink-2'}`}>
                    {v.toFixed(1)}
                  </div>
                )
              }),
            )}
          </div>
        </div>
      ))}
    </div>
  )
}

function Pyramid() {
  const base = useAsync(async () => toGray(readPixels(await loadImage('assets/ch2/lena-256.jpg'))), [])
  const [oct, setOct] = useState(0)
  const [thr, setThr] = useState(3)
  const [pick, setPick] = useState(0)
  const octaves = useMemo(() => {
    if (!base.data) return null
    const o1 = buildOctave(resizeGray(base.data, 128, 128))
    // next octave: downsample the image with blur 2σ0
    const g = o1.gauss[S]
    const half = resizeGray(g, 64, 64)
    return [o1, buildOctave(half)]
  }, [base.data])
  const kps = useMemo(() => (octaves ? extrema(octaves[oct], thr) : []), [octaves, oct, thr])
  const dogRange = 12
  const imgs = useMemo(
    () =>
      octaves
        ? {
            g: octaves[oct].gauss.map((g) => grayToImageData(g, { min: 0, max: 255 })),
            d: octaves[oct].dog.map((d) => grayToImageData(d, { min: -dogRange, max: dogRange, map: 'diverge' })),
          }
        : null,
    [octaves, oct],
  )
  if (!octaves || !imgs) return <Loading height={300} />
  const o = octaves[oct]
  const kp = kps[Math.min(pick, kps.length - 1)]
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4">
        <Segmented size="sm" value={oct} onChange={(v) => (setOct(v), setPick(0))} options={[{ value: 0, label: '第 1 组 128×128' }, { value: 1, label: '第 2 组 64×64' }]} />
        <div className="w-56">
          <Slider label="对比度阈值 |D|" value={thr} min={0.5} max={8} step={0.5} onChange={(v) => (setThr(v), setPick(0))} accent="signal" />
        </div>
        <Stat label="检测到的极值点" value={kps.length} accent="signal" />
      </div>
      <div>
        <div className="mb-1 text-[12px] font-medium text-ink-2">高斯尺度空间 L(x, y, σ) = G(x, y, σ) ∗ I(x, y)，每组 s+3 = 6 层，k = 2^(1/3)</div>
        <div className="grid grid-cols-6 gap-2">
          {o.gauss.map((_, i) => (
            <div key={i}>
              <CanvasView image={imgs.g[i]} pixelated />
              <div className="mt-0.5 text-center font-mono text-[10px] text-muted">σ={(o.sigmas[i] * (oct + 1)).toFixed(2)}</div>
            </div>
          ))}
        </div>
      </div>
      <div>
        <div className="mb-1 text-[12px] font-medium text-ink-2">高斯差分 DoG：相邻两层相减（蓝负、橙正）；中间 3 层上的橙 / 蓝圆点为 26 邻域极大 / 极小值</div>
        <div className="grid grid-cols-6 gap-2">
          {o.dog.map((_, i) => (
            <div key={i}>
              <CanvasView image={imgs.d[i]} pixelated>
                {kps
                  .filter((k) => k.s === i)
                  .map((k, j) => (
                    <circle key={j} cx={k.x + 0.5} cy={k.y + 0.5} r={o.dog[0].w / 64} fill={k.max ? '#ea580c' : '#2563eb'} stroke="#fff" strokeWidth={o.dog[0].w / 260} />
                  ))}
                {kp && kp.s === i && <rect x={kp.x - 1} y={kp.y - 1} width={3} height={3} fill="none" stroke="#18181b" strokeWidth={o.dog[0].w / 160} />}
              </CanvasView>
              <div className="mt-0.5 text-center font-mono text-[10px] text-muted">DoG{i}</div>
            </div>
          ))}
        </div>
      </div>
      {kp && (
        <div className="grid gap-4 rounded-[12px] border border-line-soft bg-[#fcfcfb] p-3 md:grid-cols-[auto_1fr]">
          <NeighbourCube o={o} kp={kp} />
          <div className="space-y-2 text-[12.5px] text-ink-2">
            <div>
              极值点 #{Math.min(pick, kps.length - 1) + 1} / {kps.length}：位置 ({kp.x}, {kp.y})，所在层 DoG{kp.s}，D = {kp.v.toFixed(2)}
            </div>
            <div>
              中心值比同层 8 个邻居、上一层 9 个、下一层 9 个都{kp.max ? '大' : '小'}——共 26 次比较，因此是{kp.max ? '极大' : '极小'}值。
            </div>
            <Slider label="浏览极值点" value={Math.min(pick, kps.length - 1)} min={0} max={Math.max(0, kps.length - 1)} onChange={setPick} format={(v) => `#${v + 1}`} />
          </div>
        </div>
      )}
    </div>
  )
}

interface SiftPair {
  a: string
  b: string
  sizeA: [number, number]
  sizeB: [number, number]
  keypointsA: number[][]
  keypointsB: number[][]
  countA: number
  countB: number
  matches: number[][]
}

function Matching() {
  const pair = useJson<SiftPair>('assets/ch2/eiffel-sift.json')
  const [ratio, setRatio] = useState(0.7)
  const [showKp, setShowKp] = useState(false)
  if (!pair.data) return <Loading height={300} />
  const p = pair.data
  const [wa, ha] = p.sizeA
  const [wb, hb] = p.sizeB
  // lay out side by side, both scaled to the same height
  const H = 460
  const sa = H / ha
  const sb = H / hb
  const W = wa * sa + 16 + wb * sb
  const ox = wa * sa + 16
  const shown = p.matches.filter((m) => m[4] < ratio)
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-5">
        <div className="w-64">
          <Slider label="比值阈值 r（最近 / 次近）" value={ratio} min={0.4} max={0.9} step={0.01} onChange={setRatio} format={(v) => v.toFixed(2)} accent="signal" />
        </div>
        <Stat label="关键点 A / B" value={`${p.countA} / ${p.countB}`} />
        <Stat label="通过比值检验的匹配" value={shown.length} accent="jade" />
        <Toggle checked={showKp} onChange={setShowKp} label="显示关键点（尺度 + 主方向）" />
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-[10px] border border-line bg-[#f4f4f5]">
        <image href={asset(p.a)} width={wa * sa} height={H} />
        <image href={asset(p.b)} x={ox} width={wb * sb} height={H} />
        {showKp &&
          p.keypointsA.slice(0, 160).map((k, i) => {
            const r = (k[2] / 2) * sa
            const a = (-k[3] * Math.PI) / 180
            return (
              <g key={`a${i}`} stroke="#facc15" strokeWidth={1} fill="none" opacity={0.8}>
                <circle cx={k[0] * sa} cy={k[1] * sa} r={r} />
                <line x1={k[0] * sa} y1={k[1] * sa} x2={k[0] * sa + r * Math.cos(a)} y2={k[1] * sa + r * Math.sin(a)} />
              </g>
            )
          })}
        {showKp &&
          p.keypointsB.slice(0, 160).map((k, i) => {
            const r = (k[2] / 2) * sb
            const a = (-k[3] * Math.PI) / 180
            return (
              <g key={`b${i}`} stroke="#facc15" strokeWidth={1} fill="none" opacity={0.8}>
                <circle cx={ox + k[0] * sb} cy={k[1] * sb} r={r} />
                <line x1={ox + k[0] * sb} y1={k[1] * sb} x2={ox + k[0] * sb + r * Math.cos(a)} y2={k[1] * sb + r * Math.sin(a)} />
              </g>
            )
          })}
        {shown.map((m, i) => {
          const t = (m[4] - 0.4) / 0.5
          const col = t < 0.5 ? '#10b981' : t < 0.75 ? '#f59e0b' : '#ef4444'
          return (
            <g key={i}>
              <line x1={m[0] * sa} y1={m[1] * sa} x2={ox + m[2] * sb} y2={m[3] * sb} stroke={col} strokeWidth={1.2} opacity={0.8} />
              <circle cx={m[0] * sa} cy={m[1] * sa} r={2.6} fill={col} />
              <circle cx={ox + m[2] * sb} cy={m[3] * sb} r={2.6} fill={col} />
            </g>
          )
        })}
      </svg>
      <Legend
        items={[
          { color: '#10b981', label: 'r 较小：最近邻明显优于次近邻（可靠）', shape: 'line' },
          { color: '#f59e0b', label: 'r 中等', shape: 'line' },
          { color: '#ef4444', label: 'r 接近 1：容易是误匹配', shape: 'line' },
        ]}
      />
    </div>
  )
}

export default function SIFTLab() {
  const [tab, setTab] = useState<'pyramid' | 'match'>('pyramid')
  return (
    <LabCard
      eyebrow="LAB 2.3c · SIFT"
      title={tab === 'pyramid' ? '多尺度空间极值检测：高斯金字塔与 DoG' : '关键点匹配：最近邻 / 次近邻比值检验'}
      subtitle={
        tab === 'pyramid'
          ? '在浏览器中实时构建两组高斯尺度空间与 DoG，逐点做 26 邻域比较；拖动阈值观察低对比度点被剔除。'
          : '两张视角差异很大的埃菲尔铁塔照片，使用 OpenCV SIFT 的真实 128 维描述符做 2-NN 匹配；调节比值阈值观察可靠匹配与误匹配。'
      }
      toolbar={
        <Segmented
          size="sm"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'pyramid', label: '① 尺度空间极值' },
            { value: 'match', label: '② 关键点匹配' },
          ]}
        />
      }
      notes={
        tab === 'pyramid'
          ? '为保持交互流畅，金字塔在 128×128 的灰度图上计算，省略了亚像素插值与 Hessian 边缘响应剔除；方向分配与 128 维描述符见讲义 p23–p26。'
          : '关键点检测与描述符由 OpenCV 4.13 的 SIFT 计算（scripts/build_ch2.py），浏览器只做比值筛选与可视化。'
      }
      source={tab === 'pyramid' ? '课程上机素材 lena.png' : '上机 2 素材 Eiffel_1.jpg / Eiffel_2.jpg'}
    >
      {tab === 'pyramid' ? <Pyramid /> : <Matching />}
    </LabCard>
  )
}
