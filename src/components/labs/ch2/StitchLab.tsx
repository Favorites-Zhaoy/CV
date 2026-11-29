import { FastForward, Layers } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { CanvasView, Loading } from '@/components/common/Figure'
import { LabCard } from '@/components/common/LabCard'
import { MathBlock } from '@/components/common/MathBlock'
import { Button, Legend, Segmented, Slider, Stat, StepControls } from '@/components/common/controls'
import { asset } from '@/lib/assets'
import { apply, homographyDLT, inv3, ransacN, ransacStep, reprojError, type Corr, type Mat3, type RansacIter } from '@/lib/cv/homography'
import { useAsync, useJson, useTicker } from '@/lib/hooks'
import { loadImage, readPixels } from '@/lib/image'
import { mulberry32 } from '@/lib/rng'

interface SiftPair {
  a: string
  b: string
  sizeA: [number, number]
  sizeB: [number, number]
  matches: number[][]
  opencvReference: { H_b_to_a: number[][]; inliers: number; of: number } | null
}

const fmt = (v: number) => (Math.abs(v) < 1e-3 ? v.toExponential(1) : v.toFixed(Math.abs(v) < 1 ? 4 : 2))

function panorama(A: ImageData, B: ImageData, H: Mat3, blend: 'avg' | 'overlay') {
  const corners = [
    [0, 0],
    [B.width, 0],
    [B.width, B.height],
    [0, B.height],
  ].map(([x, y]) => apply(H, x, y))
  const xs = [0, A.width, ...corners.map((c) => c[0])]
  const ys = [0, A.height, ...corners.map((c) => c[1])]
  const x0 = Math.floor(Math.max(-A.width, Math.min(...xs)))
  const y0 = Math.floor(Math.max(-A.height, Math.min(...ys)))
  const x1 = Math.ceil(Math.min(2 * A.width, Math.max(...xs)))
  const y1 = Math.ceil(Math.min(2 * A.height, Math.max(...ys)))
  const W = x1 - x0
  const Hh = y1 - y0
  const out = new ImageData(W, Hh)
  const Hi = inv3(H)
  let overlap = 0
  for (let y = 0; y < Hh; y++)
    for (let x = 0; x < W; x++) {
      const ax = x + x0
      const ay = y + y0
      const o = (y * W + x) * 4
      const inA = ax >= 0 && ay >= 0 && ax < A.width && ay < A.height
      const [bx, by] = apply(Hi, ax, ay)
      const inB = bx >= 0 && by >= 0 && bx < B.width - 1 && by < B.height - 1
      let r = 0
      let g = 0
      let b = 0
      let n = 0
      if (inA) {
        const k = ((ay | 0) * A.width + (ax | 0)) * 4
        r += A.data[k]
        g += A.data[k + 1]
        b += A.data[k + 2]
        n++
      }
      if (inB && (blend === 'avg' || !inA)) {
        const k = ((by | 0) * B.width + (bx | 0)) * 4
        r += B.data[k]
        g += B.data[k + 1]
        b += B.data[k + 2]
        n++
      } else if (inB && blend === 'overlay') {
        const k = ((by | 0) * B.width + (bx | 0)) * 4
        r = B.data[k]
        g = B.data[k + 1]
        b = B.data[k + 2]
        n = 1
      }
      if (inA && inB) overlap++
      if (n) {
        out.data[o] = r / n
        out.data[o + 1] = g / n
        out.data[o + 2] = b / n
        out.data[o + 3] = 255
      } else {
        out.data[o] = out.data[o + 1] = out.data[o + 2] = 244
        out.data[o + 3] = 255
      }
    }
  return { img: out, offset: [x0, y0], corners, overlap }
}

export default function StitchLab() {
  const pair = useJson<SiftPair>('assets/ch2/stitch-sift.json')
  const imgs = useAsync(async () => {
    if (!pair.data) return null
    const [a, b] = await Promise.all([loadImage(pair.data.a), loadImage(pair.data.b)])
    return { A: readPixels(a), B: readPixels(b) }
  }, [pair.data?.a])
  const [ratio, setRatio] = useState(0.75)
  const [thr, setThr] = useState(4)
  const [iters, setIters] = useState<RansacIter[]>([])
  const [playing, setPlaying] = useState(false)
  const [blend, setBlend] = useState<'avg' | 'overlay'>('avg')
  const [final, setFinal] = useState<Mat3 | null>(null)
  const rnd = useRef(mulberry32(7))

  // correspondences: B -> A (A is the reference frame)
  const corr: Corr[] = useMemo(
    () => (pair.data ? pair.data.matches.filter((m) => m[4] < ratio).map((m) => ({ x: m[2], y: m[3], u: m[0], v: m[1] })) : []),
    [pair.data, ratio],
  )
  const best = useMemo(() => iters.reduce<RansacIter | null>((b, it) => (!b || it.inliers.length > b.inliers.length ? it : b), null), [iters])
  const cur = iters[iters.length - 1]
  const eps = best ? 1 - best.inliers.length / corr.length : 0.5
  const N = ransacN(0.99, Math.min(0.95, eps))

  const reset = () => {
    setIters([])
    setFinal(null)
    setPlaying(false)
    rnd.current = mulberry32(7)
  }
  const step = () => {
    if (corr.length < 4) return false
    setIters((it) => [...it, ransacStep(corr, thr, rnd.current)])
    return true
  }
  useTicker(playing, () => {
    if (iters.length >= Math.min(N, 300)) {
      setPlaying(false)
      return false
    }
    return step()
  }, 160)
  const runAll = () => {
    const out: RansacIter[] = []
    let n = iters.length
    let b = best
    while (n < 300) {
      const it = ransacStep(corr, thr, rnd.current)
      out.push(it)
      if (!b || it.inliers.length > b.inliers.length) b = it
      n++
      const e = 1 - b.inliers.length / corr.length
      if (n >= ransacN(0.99, Math.min(0.95, e))) break
    }
    setIters((it) => [...it, ...out])
  }
  const refit = () => {
    if (!best) return
    const H = homographyDLT(best.inliers.map((i) => corr[i]))
    setFinal(H)
  }

  const pano = useMemo(() => (imgs.data && final ? panorama(imgs.data.A, imgs.data.B, final, blend) : null), [imgs.data, final, blend])
  const finalInliers = final ? corr.filter((c) => reprojError(final, c) < thr).length : 0
  const ref = pair.data?.opencvReference

  if (!pair.data || !imgs.data) return <LabCard eyebrow="LAB 2.4b · RANSAC" title="图像拼接"><Loading /></LabCard>
  const p = pair.data
  const [wa, ha] = p.sizeA
  const [wb, hb] = p.sizeB
  const gap = 14
  const W = wa + gap + wb
  const H = Math.max(ha, hb)
  const sampleSet = new Set(cur?.sample ?? [])
  const inl = new Set(cur?.inliers ?? [])

  return (
    <LabCard
      eyebrow="LAB 2.4b · 图像拼接：SIFT 匹配 + RANSAC"
      title="随机选 4 对点 → 求单应矩阵 → 数内点 → 重复 → 取最好"
      subtitle="上机 2 的两张室内照片。单步观察每次迭代：橙色为随机抽到的 4 对匹配，绿色为与该模型一致的内点，灰色为外点。"
      toolbar={<StepControls onStep={step} playing={playing} onTogglePlay={() => setPlaying((v) => !v)} onReset={reset} stepLabel="单次迭代" accent="signal" />}
      notes={
        <>
          SIFT 关键点与 2-NN 匹配由 OpenCV 计算；比值检验、DLT（讲义 p11 的 min‖At‖², s.t. ‖t‖=1，用 AᵀA 最小特征向量求解）、RANSAC 与平均融合都在浏览器中运行。随机数种子固定，便于复现。
        </>
      }
      source="上机 2 素材 in1.png / in2.png（缩放到 560 px 高）"
    >
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="space-y-3">
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-[10px] border border-line bg-[#f4f4f5]">
            <image href={asset(p.a)} width={wa} height={ha} />
            <image href={asset(p.b)} x={wa + gap} width={wb} height={hb} />
            <text x={8} y={20} fontSize={15} fill="#fff" fontWeight={600} style={{ paintOrder: 'stroke', stroke: '#0008', strokeWidth: 3 }}>
              A（参考）
            </text>
            <text x={wa + gap + 8} y={20} fontSize={15} fill="#fff" fontWeight={600} style={{ paintOrder: 'stroke', stroke: '#0008', strokeWidth: 3 }}>
              B
            </text>
            {corr.map((c, i) => {
              const s = sampleSet.has(i)
              const ok = inl.has(i)
              const col = s ? '#ea580c' : !cur ? '#2563eb' : ok ? '#10b981' : '#a1a1aa'
              return (
                <g key={i} opacity={s ? 1 : cur && !ok ? 0.45 : 0.85}>
                  <line x1={c.u} y1={c.v} x2={wa + gap + c.x} y2={c.y} stroke={col} strokeWidth={s ? 2.6 : 1.1} />
                  <circle cx={c.u} cy={c.v} r={s ? 5 : 2.6} fill={col} />
                  <circle cx={wa + gap + c.x} cy={c.y} r={s ? 5 : 2.6} fill={col} />
                </g>
              )
            })}
          </svg>
          <Legend
            items={[
              { color: '#ea580c', label: '本次随机样本（s = 4）', shape: 'line' },
              { color: '#10b981', label: '内点：重投影误差 < 阈值', shape: 'line' },
              { color: '#a1a1aa', label: '外点 / 误匹配', shape: 'line' },
            ]}
          />
          {iters.length > 0 && (
            <div>
              <div className="mb-1 text-[12px] text-muted">每次迭代的内点数（橙线 = 迄今最好）</div>
              <svg viewBox={`0 0 ${Math.max(40, iters.length) * 6} 60`} preserveAspectRatio="none" className="h-14 w-full rounded-md border border-line-soft bg-white">
                {iters.map((it, i) => (
                  <rect key={i} x={i * 6 + 1} width={4} y={60 - (it.inliers.length / corr.length) * 56} height={(it.inliers.length / corr.length) * 56} fill={it === best ? '#ea580c' : '#93c5fd'} />
                ))}
                {best && <line x1={0} x2={Math.max(40, iters.length) * 6} y1={60 - (best.inliers.length / corr.length) * 56} y2={60 - (best.inliers.length / corr.length) * 56} stroke="#ea580c" strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />}
              </svg>
            </div>
          )}
        </div>
        <div className="space-y-3">
          <Slider label="比值检验阈值 r" value={ratio} min={0.5} max={0.9} step={0.01} onChange={(v) => (setRatio(v), reset())} format={(v) => v.toFixed(2)} />
          <Slider label="内点阈值（像素）" value={thr} min={1} max={15} step={0.5} onChange={(v) => (setThr(v), reset())} format={(v) => `${v} px`} accent="signal" />
          <div className="grid grid-cols-2 gap-2">
            <Stat label="候选匹配" value={corr.length} />
            <Stat label="已迭代" value={iters.length} />
            <Stat label="本次内点" value={cur?.inliers.length ?? '—'} accent="jade" />
            <Stat label="最好模型内点" value={best?.inliers.length ?? '—'} accent="signal" />
          </div>
          <div className="rounded-[12px] border border-line-soft bg-[#fcfcfb] p-3">
            <MathBlock tex={`N=\\frac{\\log(1-0.99)}{\\log(1-(1-${eps.toFixed(2)})^4)}=${Number.isFinite(N) ? N : '\\infty'}`} />
            <div className="mt-1 text-center text-[11.5px] text-muted">按当前最好模型估计外点率 ε 后所需的迭代次数</div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" icon={<FastForward size={13} />} onClick={runAll} disabled={corr.length < 4}>
              运行到 N 次
            </Button>
            <Button size="sm" variant="primary" accent="jade" icon={<Layers size={13} />} onClick={refit} disabled={!best}>
              用全部内点重估 H 并拼接
            </Button>
          </div>
        </div>
      </div>

      {final && pano && (
        <div className="mt-6 grid gap-5 border-t border-line-soft pt-5 xl:grid-cols-[minmax(0,1fr)_300px]">
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[13px] font-semibold text-ink">拼接结果（以 A 为参考坐标系）</span>
              <Segmented
                size="sm"
                value={blend}
                onChange={setBlend}
                options={[
                  { value: 'avg', label: '重叠区取平均' },
                  { value: 'overlay', label: 'B 直接覆盖' },
                ]}
              />
            </div>
            <CanvasView image={pano.img}>
              <rect x={-pano.offset[0]} y={-pano.offset[1]} width={wa} height={ha} fill="none" stroke="#2563eb" strokeWidth={1.5} strokeDasharray="6 4" />
              <polygon points={pano.corners.map(([x, y]) => `${x - pano.offset[0]},${y - pano.offset[1]}`).join(' ')} fill="none" stroke="#ea580c" strokeWidth={1.5} strokeDasharray="6 4" />
            </CanvasView>
          </div>
          <div className="space-y-3">
            <div className="rounded-[12px] border border-line-soft bg-white p-3">
              <div className="mb-1 text-[12px] text-muted">浏览器估计的 H（B → A）</div>
              <MathBlock tex={`\\begin{bmatrix}${final.map(fmt).reduce((s, v, i) => s + v + (i % 3 === 2 ? (i < 8 ? '\\\\' : '') : '&'), '')}\\end{bmatrix}`} />
            </div>
            {ref && (
              <div className="rounded-[12px] border border-jade-line bg-jade-soft p-3 text-[12.5px] leading-relaxed text-ink-2">
                <b className="text-jade-strong">与 OpenCV 交叉验证</b>
                <br />
                本页：r&lt;{ratio.toFixed(2)}、阈值 {thr}px 时内点 {finalInliers} / {corr.length}
                <br />
                cv2.findHomography（r&lt;0.75、阈值 4px）：内点 {ref.inliers} / {ref.of}
                <br />
                两者在 B 的四个角上的位置差：
                {(() => {
                  const R = ref.H_b_to_a.flat()
                  const ds = [
                    [0, 0],
                    [wb, 0],
                    [wb, hb],
                    [0, hb],
                  ].map(([x, y]) => {
                    const a = apply(final, x, y)
                    const b = apply(R, x, y)
                    return Math.hypot(a[0] - b[0], a[1] - b[1])
                  })
                  return ` 最大 ${Math.max(...ds).toFixed(1)} px`
                })()}
              </div>
            )}
            <div className="text-[12px] leading-relaxed text-muted">蓝框为 A 的范围，橙框为 B 经单应矩阵变换后的范围；按讲义做法，重叠部分的像素取平均。</div>
          </div>
        </div>
      )}
    </LabCard>
  )
}
