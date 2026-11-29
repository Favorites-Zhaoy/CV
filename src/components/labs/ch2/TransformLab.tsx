import { useMemo, useState } from 'react'
import { CanvasView, Loading } from '@/components/common/Figure'
import { LabCard } from '@/components/common/LabCard'
import { MathBlock } from '@/components/common/MathBlock'
import { Segmented, Slider } from '@/components/common/controls'
import { apply, inv3, type Mat3 } from '@/lib/cv/homography'
import { useAsync } from '@/lib/hooks'
import { loadImage, readPixels } from '@/lib/image'

type Kind = 'translate' | 'rotate' | 'scale' | 'mirrorY' | 'mirrorXY' | 'affine' | 'projective'

const KINDS: { value: Kind; label: string }[] = [
  { value: 'translate', label: '平移' },
  { value: 'rotate', label: '旋转' },
  { value: 'scale', label: '缩放' },
  { value: 'mirrorY', label: '沿 y 轴对称' },
  { value: 'mirrorXY', label: '沿 y=x 对称' },
  { value: 'affine', label: '仿射' },
  { value: 'projective', label: '射影' },
]

const V = 400 // viewport size
const SRC = 200 // source image drawn at 200×200

const fmt = (v: number) => (Math.abs(v) < 5e-4 ? '0' : Math.abs(v - Math.round(v)) < 5e-4 ? String(Math.round(v)) : v.toFixed(Math.abs(v) < 0.01 ? 4 : 2))

export default function TransformLab() {
  const src = useAsync(async () => readPixels(await loadImage('assets/ch2/lena-256.jpg'), SRC, SRC), [])
  const [kind, setKind] = useState<Kind>('rotate')
  const [origin, setOrigin] = useState<'center' | 'corner'>('corner')
  const [tx, setTx] = useState(40)
  const [ty, setTy] = useState(20)
  const [th, setTh] = useState(20)
  const [sx, setSx] = useState(1.3)
  const [sy, setSy] = useState(0.8)
  const [aff, setAff] = useState([1, 0.3, 10, 0.15, 0.9, 0])
  const [gh, setGh] = useState([0.0012, 0.0006])

  const T: Mat3 = useMemo(() => {
    const t = (th * Math.PI) / 180
    switch (kind) {
      case 'translate':
        return [1, 0, tx, 0, 1, ty, 0, 0, 1]
      case 'rotate':
        // counter-clockwise by θ, as on the slide: [cosθ −sinθ; sinθ cosθ] (image y axis points down)
        return [Math.cos(t), -Math.sin(t), 0, Math.sin(t), Math.cos(t), 0, 0, 0, 1]
      case 'scale':
        return [sx, 0, 0, 0, sy, 0, 0, 0, 1]
      case 'mirrorY':
        return [-1, 0, 0, 0, 1, 0, 0, 0, 1]
      case 'mirrorXY':
        return [0, 1, 0, 1, 0, 0, 0, 0, 1]
      case 'affine':
        return [aff[0], aff[1], aff[2], aff[3], aff[4], aff[5], 0, 0, 1]
      case 'projective':
        return [aff[0], aff[1], aff[2], aff[3], aff[4], aff[5], gh[0], gh[1], 1]
    }
  }, [kind, tx, ty, th, sx, sy, aff, gh])

  // viewport pixel (u,v) -> transformed-plane coords (x', y')
  const O = origin === 'center' ? { x: V / 2, y: V / 2, sx: -SRC / 2, sy: -SRC / 2 } : { x: 100, y: 100, sx: 0, sy: 0 }
  const out = useMemo(() => {
    if (!src.data) return null
    const id = new ImageData(V, V)
    const Ti = inv3(T)
    for (let v = 0; v < V; v++)
      for (let u = 0; u < V; u++) {
        const [x, y] = apply(Ti, u - O.x, v - O.y)
        const xs = x - O.sx
        const ys = y - O.sy
        const o = (v * V + u) * 4
        if (xs >= 0 && ys >= 0 && xs < SRC - 1 && ys < SRC - 1) {
          const xi = xs | 0
          const yi = ys | 0
          const so = (yi * SRC + xi) * 4
          id.data[o] = src.data.data[so]
          id.data[o + 1] = src.data.data[so + 1]
          id.data[o + 2] = src.data.data[so + 2]
          id.data[o + 3] = 255
        } else {
          const chk = ((u >> 4) + (v >> 4)) & 1
          id.data[o] = id.data[o + 1] = id.data[o + 2] = chk ? 246 : 240
          id.data[o + 3] = 255
        }
      }
    return id
  }, [src.data, T, O.x, O.y, O.sx, O.sy])

  // the source outline and a probe point, transformed
  const corners = [
    [O.sx, O.sy],
    [O.sx + SRC, O.sy],
    [O.sx + SRC, O.sy + SRC],
    [O.sx, O.sy + SRC],
  ].map(([x, y]) => apply(T, x, y))
  const P: [number, number] = [O.sx + 150, O.sy + 60]
  const Pp = apply(T, P[0], P[1])
  const w = T[6] * P[0] + T[7] * P[1] + T[8]
  const tex = `\\begin{bmatrix}x'\\\\y'\\\\1\\end{bmatrix}\\sim\\begin{bmatrix}${fmt(T[0])}&${fmt(T[1])}&${fmt(T[2])}\\\\${fmt(T[3])}&${fmt(T[4])}&${fmt(T[5])}\\\\${fmt(T[6])}&${fmt(T[7])}&${fmt(T[8])}\\end{bmatrix}\\begin{bmatrix}${fmt(P[0])}\\\\${fmt(P[1])}\\\\1\\end{bmatrix}=\\begin{bmatrix}${fmt(Pp[0] * w)}\\\\${fmt(Pp[1] * w)}\\\\${fmt(w)}\\end{bmatrix}`

  const setA = (i: number, v: number) => setAff((a) => a.map((x, k) => (k === i ? v : x)))
  const linear = kind === 'rotate' || kind === 'scale' || kind === 'mirrorY' || kind === 'mirrorXY'

  return (
    <LabCard
      eyebrow="LAB 2.4a · 齐次坐标变换"
      title="一个 3×3 矩阵统一平移、旋转、缩放、对称、仿射与射影"
      subtitle="选择变换类型并拖动参数：左图为变换后的图像，右侧显示齐次矩阵和一个点 p 的计算过程。"
      toolbar={
        <Segmented
          size="sm"
          value={origin}
          onChange={setOrigin}
          options={[
            { value: 'corner', label: '原点：左上角' },
            { value: 'center', label: '原点：中心' },
          ]}
        />
      }
      notes="旋转按讲义“沿左上角 (0,0) 逆时针旋转 θ”的矩阵定义（图像坐标 y 轴向下，所以屏幕上看起来是顺时针）。变换用逆映射 + 最近邻采样实时计算；射影变换的结果需除以第三个分量 w 才回到图像平面。"
      source="课程上机素材 lena.png"
    >
      <div className="mb-4">
        <Segmented size="sm" value={kind} onChange={setKind} options={KINDS} />
      </div>
      {!out ? (
        <Loading height={360} />
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)]">
          <CanvasView image={out}>
            <line x1={O.x} x2={V} y1={O.y} y2={O.y} stroke="#2563eb" strokeWidth={1} strokeDasharray="4 3" />
            <line x1={O.x} x2={O.x} y1={O.y} y2={V} stroke="#2563eb" strokeWidth={1} strokeDasharray="4 3" />
            <circle cx={O.x} cy={O.y} r={4} fill="#2563eb" />
            <text x={O.x + 6} y={O.y - 6} fontSize={11} fill="#2563eb" fontFamily="var(--font-mono)">
              (0,0)
            </text>
            <polygon points={corners.map(([x, y]) => `${x + O.x},${y + O.y}`).join(' ')} fill="none" stroke="#ea580c" strokeWidth={1.5} />
            <rect x={O.x + O.sx} y={O.y + O.sy} width={SRC} height={SRC} fill="none" stroke="#a1a1aa" strokeDasharray="3 3" />
            <circle cx={O.x + P[0]} cy={O.y + P[1]} r={4.5} fill="none" stroke="#a1a1aa" strokeWidth={1.5} />
            <line x1={O.x + P[0]} y1={O.y + P[1]} x2={O.x + Pp[0]} y2={O.y + Pp[1]} stroke="#059669" strokeDasharray="3 2" />
            <circle cx={O.x + Pp[0]} cy={O.y + Pp[1]} r={5} fill="#059669" stroke="#fff" strokeWidth={1.5} />
          </CanvasView>
          <div className="space-y-4">
            <div className="rounded-[12px] border border-line-soft bg-white px-3 py-3">
              <MathBlock tex={tex} />
              <div className="mt-1 text-center text-[12px] text-muted">
                灰圈 p = ({fmt(P[0])}, {fmt(P[1])}) → 绿点 p′ = ({Pp[0].toFixed(1)}, {Pp[1].toFixed(1)})
                {kind === 'projective' && <>（除以 w = {w.toFixed(3)}）</>}
              </div>
            </div>
            <div className="grid gap-x-5 gap-y-3 sm:grid-cols-2">
              {kind === 'translate' && (
                <>
                  <Slider label="t_x" value={tx} min={-120} max={120} onChange={setTx} />
                  <Slider label="t_y" value={ty} min={-120} max={120} onChange={setTy} />
                </>
              )}
              {kind === 'rotate' && <Slider label="θ" value={th} min={-180} max={180} onChange={setTh} format={(v) => `${v}°`} />}
              {kind === 'scale' && (
                <>
                  <Slider label="s_x" value={sx} min={0.3} max={2} step={0.05} onChange={setSx} format={(v) => v.toFixed(2)} />
                  <Slider label="s_y" value={sy} min={0.3} max={2} step={0.05} onChange={setSy} format={(v) => v.toFixed(2)} />
                </>
              )}
              {(kind === 'affine' || kind === 'projective') &&
                ['a', 'b', 'c', 'd', 'e', 'f'].map((n, i) => (
                  <Slider
                    key={n}
                    label={n}
                    value={aff[i]}
                    min={i === 2 || i === 5 ? -80 : -1.5}
                    max={i === 2 || i === 5 ? 80 : 1.5}
                    step={i === 2 || i === 5 ? 1 : 0.01}
                    onChange={(v) => setA(i, v)}
                    format={(v) => v.toFixed(i === 2 || i === 5 ? 0 : 2)}
                  />
                ))}
              {kind === 'projective' && (
                <>
                  <Slider label="g" value={gh[0]} min={-0.004} max={0.004} step={0.0001} onChange={(v) => setGh([v, gh[1]])} format={(v) => v.toFixed(4)} accent="signal" />
                  <Slider label="h" value={gh[1]} min={-0.004} max={0.004} step={0.0001} onChange={(v) => setGh([gh[0], v])} format={(v) => v.toFixed(4)} accent="signal" />
                </>
              )}
            </div>
            <div className="rounded-[12px] border border-cobalt-line bg-cobalt-soft p-3 text-[12.5px] leading-relaxed text-ink-2">
              {kind === 'translate' && <>平移 p′ = p + t 不是线性变换（原点也被移动了）；写成齐次坐标后，它也变成了一次矩阵乘法。</>}
              {linear && <>旋转、缩放与对称都是线性变换：矩阵右上角的平移分量为 0，原点保持不动。</>}
              {kind === 'affine' && <>仿射变换有 6 个自由度：保持平行线仍然平行，但长度与角度可以改变。</>}
              {kind === 'projective' && <>射影变换（单应矩阵）有 8 个自由度：最后一行不再是 (0, 0, 1)，平行线会汇聚——图像拼接正是要估计这样一个矩阵。</>}
            </div>
          </div>
        </div>
      )}
    </LabCard>
  )
}
