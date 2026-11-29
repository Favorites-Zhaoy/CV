import { Play } from 'lucide-react'
import { useMemo, useState } from 'react'
import { BarChart } from '@/components/common/Charts'
import { ImageOverlay, Loading, type PointerInfo } from '@/components/common/Figure'
import { LabCard } from '@/components/common/LabCard'
import { MathBlock } from '@/components/common/MathBlock'
import { Badge, Button, Legend, Segmented, Slider, Stat } from '@/components/common/controls'
import { detectMultiScale, groupRectangles, integral, rectSum, type Cascade, type DetectStats } from '@/lib/cv/haar'
import { useAsync, useJson } from '@/lib/hooks'
import { loadImage, readPixels } from '@/lib/image'
import { fetchJson } from '@/lib/assets'

interface Imgs {
  solvay: { src: string; w: number; h: number; opencv: number[][] }
  lfw: { src: string; file: string; w: number; h: number; opencv: number[][] }
}

/** OpenCV's BGR2GRAY: Y = 0.299R + 0.587G + 0.114B, rounded */
function cvGray(id: ImageData) {
  const g = new Float32Array(id.width * id.height)
  for (let i = 0; i < g.length; i++) g[i] = Math.round(0.299 * id.data[i * 4] + 0.587 * id.data[i * 4 + 1] + 0.114 * id.data[i * 4 + 2])
  return g
}

type FType = 'edgeH' | 'edgeV' | 'line' | 'diag'
const FTYPES: { value: FType; label: string }[] = [
  { value: 'edgeH', label: '上下两矩形' },
  { value: 'edgeV', label: '左右两矩形' },
  { value: 'line', label: '三矩形（线）' },
  { value: 'diag', label: '四矩形（对角）' },
]
// each feature: list of [dx, dy, w, h, weight] in units of the base cell
function featureRects(t: FType, x: number, y: number, c: number): { r: [number, number, number, number]; white: boolean }[] {
  // eyes (top, dark) under the black rectangle, cheeks (bottom, bright) under the white one
  if (t === 'edgeH') return [{ r: [x, y, 4 * c, c], white: false }, { r: [x, y + c, 4 * c, c], white: true }]
  if (t === 'edgeV') return [{ r: [x, y, c, 2 * c], white: true }, { r: [x + c, y, c, 2 * c], white: false }]
  if (t === 'line') return [{ r: [x, y, c, 2 * c], white: true }, { r: [x + c, y, c, 2 * c], white: false }, { r: [x + 2 * c, y, c, 2 * c], white: true }]
  return [{ r: [x, y, c, c], white: true }, { r: [x + c, y, c, c], white: false }, { r: [x, y + c, c, c], white: false }, { r: [x + c, y + c, c, c], white: true }]
}

function HaarPart({ meta, cas }: { meta: Imgs['lfw']; cas: Cascade }) {
  const img = useAsync(async () => cvGray(readPixels(await loadImage(meta.src))), [meta.src])
  const [t, setT] = useState<FType>('edgeH')
  const [cell, setCell] = useState(20)
  const [pos, setPos] = useState({ x: 85, y: 104 })
  const ii = useMemo(() => (img.data ? integral(img.data, meta.w, meta.h) : null), [img.data, meta.w, meta.h])
  // cascade on the OpenCV-detected face window: per-stage sums vs thresholds
  const stages = useMemo(() => {
    if (!img.data || !meta.opencv[0]) return null
    const [fx, fy, fw] = meta.opencv[0]
    const scale = fw / 24
    const sw = Math.round(meta.w / scale)
    const sh = Math.round(meta.h / scale)
    const c = document.createElement('canvas')
    c.width = meta.w
    c.height = meta.h
    const id = new ImageData(meta.w, meta.h)
    img.data.forEach((v, i) => {
      id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = v
      id.data[i * 4 + 3] = 255
    })
    c.getContext('2d')!.putImageData(id, 0, 0)
    const r = document.createElement('canvas')
    r.width = sw
    r.height = sh
    const ctx = r.getContext('2d', { willReadFrequently: true })!
    ctx.drawImage(c, 0, 0, sw, sh)
    const sd = ctx.getImageData(0, 0, sw, sh)
    const g = new Float32Array(sw * sh)
    for (let i = 0; i < g.length; i++) g[i] = sd.data[i * 4]
    const I = integral(g, sw, sh)
    const x = Math.round(fx / scale)
    const y = Math.round(fy / scale)
    const A = 22 * 22
    const sum = rectSum(I, x + 1, y + 1, 22, 22)
    const sq = rectSum(I, x + 1, y + 1, 22, 22, I.sq)
    const nf = Math.sqrt(Math.max(1, A * sq - sum * sum))
    const out = cas.stages.map((st) => {
      let acc = 0
      for (const [fi, thr, l, rr] of st.w) {
        let v = 0
        for (const [rx, ry, rw, rh, wt] of cas.features[fi]) v += wt * rectSum(I, x + rx, y + ry, rw, rh)
        acc += v < thr * nf ? l : rr
      }
      return { acc, t: st.t, n: st.w.length }
    })
    return { out, stage0: cas.stages[0].w.map(([fi]) => cas.features[fi]), box: meta.opencv[0], scale }
  }, [img.data, meta, cas])

  if (!img.data || !ii || !stages) return <Loading height={300} />
  const rects = featureRects(t, pos.x, pos.y, cell)
  const sums = rects.map((q) => rectSum(ii, q.r[0], q.r[1], q.r[2], q.r[3]))
  const white = sums.filter((_, i) => rects[i].white).reduce((a, b) => a + b, 0)
  const black = sums.filter((_, i) => !rects[i].white).reduce((a, b) => a + b, 0)
  const r0 = rects[0].r
  const W = meta.w + 1
  const look = (x: number, y: number) => ii.s[y * W + x]
  const onPointer = (p: PointerInfo) => p.type !== 'leave' && p.buttons && setPos({ x: Math.max(0, Math.min(meta.w - 4 * cell, Math.round(p.x - cell))), y: Math.max(0, Math.min(meta.h - 2 * cell, Math.round(p.y - cell / 2))) })
  const [bx, by, bw] = stages.box
  const k = bw / 24
  return (
    <div className="space-y-6">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
        <ImageOverlay src={meta.src} w={meta.w} h={meta.h} onPointer={onPointer} cursor="grab">
          {rects.map((q, i) => (
            <rect key={i} x={q.r[0]} y={q.r[1]} width={q.r[2]} height={q.r[3]} fill={q.white ? '#fff' : '#000'} fillOpacity={0.55} stroke={q.white ? '#fff' : '#18181b'} strokeWidth={1.2} />
          ))}
          {(['A', 'B', 'C', 'D'] as const).map((n, i) => {
            const x = r0[0] + (i % 2) * r0[2]
            const y = r0[1] + (i > 1 ? r0[3] : 0)
            return (
              <g key={n}>
                <circle cx={x} cy={y} r={3.5} fill="#ea580c" />
                <text x={x + 4} y={y - 4} fontSize={11} fill="#ea580c" fontWeight={700} style={{ paintOrder: 'stroke', stroke: '#fff', strokeWidth: 3 }}>
                  {n}
                </text>
              </g>
            )
          })}
        </ImageOverlay>
        <div className="space-y-3">
          <Segmented size="sm" value={t} onChange={setT} accent="signal" options={FTYPES} />
          <Slider label="矩形单元大小" value={cell} min={8} max={40} onChange={setCell} format={(v) => `${v} px`} accent="signal" />
          <div className="grid grid-cols-3 gap-2">
            <Stat label="白色区域像素和" value={white.toFixed(0)} />
            <Stat label="黑色区域像素和" value={black.toFixed(0)} />
            <Stat label="特征值 = 白 − 黑" value={(white - black).toFixed(0)} accent="signal" />
          </div>
          <MathBlock tex={`\\sum_{\\text{第1个矩形}}=ii(D)-ii(B)-ii(C)+ii(A)=${look(r0[0] + r0[2], r0[1] + r0[3]).toFixed(0)}-${look(r0[0] + r0[2], r0[1]).toFixed(0)}-${look(r0[0], r0[1] + r0[3]).toFixed(0)}+${look(r0[0], r0[1]).toFixed(0)}=${sums[0].toFixed(0)}`} />
          <div className="text-[12.5px] leading-relaxed text-ink-2">按住鼠标在人脸上拖动特征模板。把“上下两矩形”放在眼睛与脸颊之间：眼睛区域比下面的皮肤暗，特征值显著为正（白减黑）——这正是讲义说 Haar 特征能刻画“眼睛比周围皮肤暗”的原因。无论矩形多大，求和都只需 4 次查表。</div>
        </div>
      </div>

      <div className="grid gap-5 border-t border-line-soft pt-5 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
        <div>
          <div className="mb-1 text-[12.5px] font-semibold text-ink">真实级联第 1 级的 {stages.stage0.length} 个 Haar 特征</div>
          <ImageOverlay src={meta.src} w={meta.w} h={meta.h}>
            <rect x={bx} y={by} width={bw} height={bw} fill="none" stroke="#10b981" strokeWidth={2} />
            {stages.stage0.map((f, i) =>
              f.map(([rx, ry, rw, rh, wt], j) => (
                <rect key={`${i}-${j}`} x={bx + rx * k} y={by + ry * k} width={rw * k} height={rh * k} fill={wt > 0 ? '#fff' : '#000'} fillOpacity={0.16} stroke={wt > 0 ? '#fff' : '#18181b'} strokeWidth={0.7} />
              )),
            )}
          </ImageOverlay>
          <div className="mt-1 text-[11.5px] text-muted">绿框为 OpenCV 在该图上检测到的人脸窗口（24×24 的 {stages.scale.toFixed(2)} 倍）。</div>
        </div>
        <div>
          <div className="mb-1 text-[12.5px] font-semibold text-ink">该窗口在 25 级强分类器上的余量（柱 = 本级弱分类器投票和 − 本级阈值，高于虚线即通过）</div>
          <svg viewBox="0 0 500 170" className="w-full">
            {(() => {
              const margins = stages.out.map((x) => x.acc - x.t)
              const m = Math.max(...margins.map(Math.abs), 1e-6)
              const zero = 85
              return (
                <>
                  <line x1={4} x2={496} y1={zero} y2={zero} stroke="#ef4444" strokeWidth={1.2} strokeDasharray="4 3" />
                  <text x={496} y={zero - 4} fontSize={9} textAnchor="end" fill="#ef4444">
                    本级阈值
                  </text>
                  {margins.map((v, i) => {
                    const x = 10 + i * 19.5
                    const h = (Math.abs(v) / m) * 70
                    return (
                      <g key={i}>
                        <rect x={x} y={v >= 0 ? zero - h : zero} width={14} height={Math.max(1, h)} rx={2} fill={v >= 0 ? '#10b981' : '#ef4444'} />
                        <text x={x + 7} y={166} fontSize={8.5} textAnchor="middle" fill="#a1a1aa">
                          {i + 1}
                        </text>
                      </g>
                    )
                  })}
                </>
              )
            })()}
          </svg>
          <div className="text-[12px] leading-relaxed text-muted">
            每级特征数：{stages.out.map((s) => s.n).join(' · ')}。浅层只用很少的特征就能拒绝大量非人脸窗口，深层用更多特征做精细判别；只有通过全部 25 级的窗口才被判为人脸。
            {stages.out.every((s) => s.acc >= s.t) ? <Badge accent="jade">通过全部 25 级</Badge> : <Badge accent="signal">在第 {stages.out.findIndex((s) => s.acc < s.t) + 1} 级被拒绝</Badge>}
          </div>
        </div>
      </div>
    </div>
  )
}

function CascadePart({ meta, cas }: { meta: Imgs['solvay']; cas: Cascade }) {
  const img = useAsync(async () => cvGray(readPixels(await loadImage(meta.src))), [meta.src])
  const [stats, setStats] = useState<DetectStats | null>(null)
  const [busy, setBusy] = useState(false)
  const [minN, setMinN] = useState(3)
  const [show, setShow] = useState<'raw' | 'grouped'>('grouped')
  const run = () => {
    if (!img.data) return
    setBusy(true)
    setTimeout(() => {
      const t0 = performance.now()
      const s = detectMultiScale(cas, img.data!, meta.w, meta.h, 1.1, 24)
      ;(s as DetectStats & { ms: number }).ms = performance.now() - t0
      setStats(s)
      setBusy(false)
    }, 40)
  }
  const grouped = useMemo(() => (stats ? groupRectangles(stats.raw, minN) : []), [stats, minN])
  const funnel = useMemo(() => {
    if (!stats) return []
    let left = stats.windows
    return stats.rejectedAt.map((r) => {
      left -= r
      return left
    })
  }, [stats])
  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
      <div>
        <ImageOverlay src={meta.src} w={meta.w} h={meta.h}>
          {meta.opencv.map((b, i) => (
            <rect key={`o${i}`} x={b[0]} y={b[1]} width={b[2]} height={b[3]} fill="none" stroke="#38bdf8" strokeWidth={2} strokeDasharray="5 3" />
          ))}
          {stats &&
            (show === 'raw' ? stats.raw.map((b, i) => <rect key={i} x={b[0]} y={b[1]} width={b[2]} height={b[3]} fill="none" stroke="#fde047" strokeWidth={0.8} opacity={0.7} />) : grouped.map((g, i) => <rect key={i} x={g.box[0]} y={g.box[1]} width={g.box[2]} height={g.box[3]} fill="none" stroke="#10b981" strokeWidth={2.4} />))}
        </ImageOverlay>
        <div className="mt-2">
          <Legend
            items={[
              { color: '#38bdf8', label: 'OpenCV detectMultiScale 的结果（参考）', shape: 'box' },
              { color: '#10b981', label: '本页浏览器级联 + 分组结果', shape: 'box' },
              { color: '#fde047', label: '分组前的原始命中窗口', shape: 'box' },
            ]}
          />
        </div>
      </div>
      <div className="space-y-3">
        <Button variant="primary" accent="signal" icon={<Play size={14} />} onClick={run} disabled={busy || !img.data}>
          {busy ? '正在扫描所有窗口…' : stats ? '重新运行级联' : '在浏览器中运行级联'}
        </Button>
        {stats ? (
          <>
            <div className="grid grid-cols-2 gap-2">
              <Stat label="评估的窗口" value={stats.windows.toLocaleString()} sub={`${stats.scales} 个尺度，用时 ${((stats as DetectStats & { ms: number }).ms / 1000).toFixed(2)} s`} />
              <Stat label="第 1 级就被拒绝" value={`${((stats.rejectedAt[0] / stats.windows) * 100).toFixed(1)}%`} accent="signal" />
              <Stat label="通过全部 25 级" value={stats.raw.length} />
              <Stat label="分组后的人脸" value={grouped.length} accent="jade" sub={`OpenCV：${meta.opencv.length}`} />
            </div>
            <div>
              <div className="mb-1 text-[11.5px] text-muted">每一级之后剩余的窗口数（对数刻度）</div>
              <BarChart values={funnel.map((v) => Math.log10(Math.max(1, v)))} height={80} labels={funnel.map((_, i) => (i % 4 === 0 ? String(i + 1) : ''))} color="#ea580c" />
            </div>
            <Slider label="minNeighbors（分组阈值）" value={minN} min={0} max={8} onChange={setMinN} accent="signal" />
            <Segmented size="sm" value={show} onChange={setShow} accent="signal" options={[{ value: 'grouped', label: '分组后' }, { value: 'raw', label: '原始窗口' }]} />
          </>
        ) : (
          <div className="rounded-[12px] border border-line-soft bg-[#fcfcfb] p-3 text-[12.5px] leading-relaxed text-ink-2">
            级联来自 OpenCV 的 haarcascade_frontalface_default.xml：25 级、共 2,913 个 Haar 特征。点击按钮后，浏览器以 1.1 的缩放因子构建图像金字塔，在每个尺度上滑动 24×24 窗口，逐级判别。
          </div>
        )}
      </div>
    </div>
  )
}

export default function ViolaJonesLab() {
  const imgs = useJson<Imgs>('assets/ch6/vj/images.json')
  const cas = useAsync(() => fetchJson<Cascade>('assets/ch6/vj/cascade.json'), [])
  const [tab, setTab] = useState<'haar' | 'cascade'>('haar')
  return (
    <LabCard
      eyebrow="LAB 5.2c · Viola-Jones"
      title={tab === 'haar' ? 'Haar-like 特征 + 积分图：任意矩形和只需 4 次查表' : '级联分类器：绝大多数窗口在前几级就被拒绝'}
      subtitle={tab === 'haar' ? '在真实人脸上拖动 Haar 模板，并查看 OpenCV 训练好的级联在检测到的人脸窗口上逐级投票的过程。' : '把 OpenCV 训练好的人脸级联完整地放进浏览器里运行，统计每一级拒绝了多少窗口，并与 OpenCV 自己的检测结果对照。'}
      accent="signal"
      toolbar={
        <Segmented
          size="sm"
          value={tab}
          onChange={setTab}
          accent="signal"
          options={[
            { value: 'haar', label: '① 特征与积分图' },
            { value: 'cascade', label: '② 级联检测' },
          ]}
        />
      }
      notes="评估方式与 OpenCV 的 HaarEvaluator 一致：特征值按窗口（内缩 1 像素）的标准差归一化，弱分类器为决策树桩，强分类器得分低于本级阈值即拒绝。灰度按 OpenCV 的 0.299/0.587/0.114 计算。浏览器版用双线性缩放构建金字塔，与 OpenCV 的结果会有少量差异。"
      source={tab === 'haar' ? `LFW · ${imgs.data?.lfw.file ?? ''}` : '索尔维会议（1927）照片 · 上机 6 练习 2（viola-jones.ipynb）素材'}
    >
      {!imgs.data || !cas.data ? <Loading height={360} /> : tab === 'haar' ? <HaarPart meta={imgs.data.lfw} cas={cas.data} /> : <CascadePart meta={imgs.data.solvay} cas={cas.data} />}
    </LabCard>
  )
}
