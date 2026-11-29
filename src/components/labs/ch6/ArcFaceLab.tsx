import { useRef, useState } from 'react'
import { LineChart } from '@/components/common/Charts'
import { LabCard } from '@/components/common/LabCard'
import { MathBlock } from '@/components/common/MathBlock'
import { Legend, Slider, Stat } from '@/components/common/controls'

const deg = (r: number) => (r * 180) / Math.PI

export default function ArcFaceLab() {
  const [phi, setPhi] = useState(70) // angle between the two class centres W1, W2 (degrees)
  const [m, setM] = useState(0.5)
  const [s, setS] = useState(16)
  const [x, setX] = useState(25) // feature angle (degrees), W1 at 0°
  const drag = useRef(false)
  const t1 = Math.abs(x) * (Math.PI / 180)
  const t2 = Math.abs(x - phi) * (Math.PI / 180)
  const softmaxP = Math.exp(s * Math.cos(t1)) / (Math.exp(s * Math.cos(t1)) + Math.exp(s * Math.cos(t2)))
  const arcLogit = s * Math.cos(Math.min(Math.PI, t1 + m))
  const arcP = Math.exp(arcLogit) / (Math.exp(arcLogit) + Math.exp(s * Math.cos(t2)))
  const C = 160
  const R = 120
  const pt = (a: number, r = R) => [C + r * Math.cos((-a * Math.PI) / 180), C + r * Math.sin((-a * Math.PI) / 180)]
  const arc = (a0: number, a1: number, r: number) => {
    const [x0, y0] = pt(a0, r)
    const [x1, y1] = pt(a1, r)
    const large = Math.abs(a1 - a0) > 180 ? 1 : 0
    return `M${x0},${y0} A${r},${r} 0 ${large} 0 ${x1},${y1}`
  }
  const half = phi / 2
  const md = deg(m)
  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!drag.current) return
    const r = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - r.left) / r.width) * 320 - C
    const py = ((e.clientY - r.top) / r.height) * 320 - C
    setX(Math.round(deg(Math.atan2(-py, px))))
  }
  // target-logit curves of the loss family (chp6 p75)
  const curve = (f: (t: number) => number) => Array.from({ length: 91 }, (_, i) => [i, f((i * Math.PI) / 180)] as [number, number])
  return (
    <LabCard
      eyebrow="LAB 6.5e · ArcFace 加性角度间隔"
      title="特征与类中心都归一化到超球面上，在目标角度上再加一个间隔 m"
      subtitle="二维示意：两类的权重向量 W₁（0°）与 W₂ 落在单位圆上。拖动圆上的特征点 x，比较普通 Softmax 与 ArcFace 的判决边界和预测概率。"
      accent="jade"
      notes="本实验台是几何示意（实际人脸特征为 512 维、类别数以万计），用于说明讲义 p76 的四个步骤：L2 归一化 → 计算目标角度 θ → 加角度间隔 m → 乘缩放因子 s 后做 Softmax 交叉熵。"
    >
      <div className="grid gap-6 xl:grid-cols-[340px_minmax(0,1fr)_minmax(0,1fr)]">
        <div>
          <svg
            viewBox="0 0 320 320"
            className="w-full cursor-pointer touch-none select-none"
            onPointerDown={(e) => {
              drag.current = true
              ;(e.target as Element).setPointerCapture?.(e.pointerId)
              onMove(e)
            }}
            onPointerMove={onMove}
            onPointerUp={() => (drag.current = false)}
          >
            <circle cx={C} cy={C} r={R} fill="#fafafa" stroke="#e4e4e7" />
            {/* class regions: softmax boundary at φ/2; ArcFace pulls each class inside by m */}
            <path d={arc(half - md, -180 + half + md, R + 10)} stroke="#2563eb" strokeWidth={8} fill="none" opacity={0.3} />
            <path d={arc(half + md, 180 + half - md, R + 10)} stroke="#ea580c" strokeWidth={8} fill="none" opacity={0.3} />
            <line x1={C} y1={C} x2={pt(half)[0]} y2={pt(half)[1]} stroke="#a1a1aa" strokeDasharray="4 3" />
            <line x1={C} y1={C} x2={pt(half + 180)[0]} y2={pt(half + 180)[1]} stroke="#a1a1aa" strokeDasharray="4 3" />
            {[half - md, half + md].map((a, i) => (
              <line key={i} x1={C} y1={C} x2={pt(a, R + 16)[0]} y2={pt(a, R + 16)[1]} stroke="#059669" strokeWidth={1.4} />
            ))}
            <line x1={C} y1={C} x2={pt(0)[0]} y2={pt(0)[1]} stroke="#2563eb" strokeWidth={3} />
            <text x={pt(0, R + 22)[0] - 8} y={pt(0, R + 22)[1] + 4} fontSize={12} fill="#2563eb" fontWeight={700}>
              W₁
            </text>
            <line x1={C} y1={C} x2={pt(phi)[0]} y2={pt(phi)[1]} stroke="#ea580c" strokeWidth={3} />
            <text x={pt(phi, R + 22)[0] - 6} y={pt(phi, R + 22)[1] + 4} fontSize={12} fill="#ea580c" fontWeight={700}>
              W₂
            </text>
            <line x1={C} y1={C} x2={pt(x)[0]} y2={pt(x)[1]} stroke="#18181b" strokeWidth={1.5} />
            <circle cx={pt(x)[0]} cy={pt(x)[1]} r={8} fill="#18181b" stroke="#fff" strokeWidth={2} />
            <text x={pt(x, R - 22)[0]} y={pt(x, R - 22)[1]} fontSize={12} textAnchor="middle" fill="#18181b">
              x
            </text>
          </svg>
          <Legend
            items={[
              { color: '#a1a1aa', label: 'Softmax 判决边界（θ₁ = θ₂）', shape: 'line' },
              { color: '#059669', label: 'ArcFace 两类各自的边界（相差 2m）', shape: 'line' },
            ]}
          />
        </div>
        <div className="space-y-3">
          <Slider label="特征角度 x（相对 W₁）" value={x} min={-90} max={180} onChange={setX} format={(v) => `${v}°`} />
          <Slider label="两类中心夹角 φ" value={phi} min={20} max={160} onChange={setPhi} format={(v) => `${v}°`} />
          <Slider label="角度间隔 m" value={m} min={0} max={0.8} step={0.01} onChange={setM} format={(v) => `${v.toFixed(2)} rad = ${deg(v).toFixed(1)}°`} accent="jade" />
          <Slider label="缩放因子 s" value={s} min={1} max={64} onChange={setS} accent="jade" />
          <div className="grid grid-cols-2 gap-2">
            <Stat label="θ₁（到 W₁）" value={`${deg(t1).toFixed(1)}°`} />
            <Stat label="θ₂（到 W₂）" value={`${deg(t2).toFixed(1)}°`} />
            <Stat label="Softmax P(类 1)" value={softmaxP.toFixed(3)} />
            <Stat label="ArcFace P(类 1)" value={arcP.toFixed(3)} accent="jade" sub={`损失 ${(-Math.log(Math.max(arcP, 1e-12))).toFixed(3)}`} />
          </div>
        </div>
        <div className="space-y-3">
          <div className="text-[12px] text-muted">目标类别 logit 随角度 θ 的变化（损失函数的演进）</div>
          <LineChart
            height={210}
            xDomain={[0, 90]}
            yDomain={[-0.6, 1]}
            xLabel="θ（度）"
            fmtX={(v) => v.toFixed(0)}
            fmtY={(v) => v.toFixed(1)}
            series={[
              { points: curve((t) => Math.cos(t)), color: '#a1a1aa', width: 2 },
              { points: curve((t) => Math.cos(1.35 * t)), color: '#7c3aed', width: 1.6, dash: '5 3' },
              { points: curve((t) => Math.cos(t) - 0.35), color: '#2563eb', width: 1.6, dash: '2 3' },
              { points: curve((t) => Math.cos(t + m)), color: '#059669', width: 2.4 },
            ]}
          />
          <Legend
            items={[
              { color: '#a1a1aa', label: 'Softmax: cos θ', shape: 'line' },
              { color: '#7c3aed', label: 'SphereFace: cos(mθ)，m = 1.35', shape: 'line' },
              { color: '#2563eb', label: 'CosFace: cos θ − m，m = 0.35', shape: 'line' },
              { color: '#059669', label: `ArcFace: cos(θ + m)，m = ${m.toFixed(2)}`, shape: 'line' },
            ]}
          />
          <MathBlock tex={`\\mathcal L=-\\log\\frac{e^{${s}\\cos(\\theta_1+${m.toFixed(2)})}}{e^{${s}\\cos(\\theta_1+${m.toFixed(2)})}+e^{${s}\\cos\\theta_2}}`} />
          <div className="rounded-[12px] border border-line-soft bg-[#fcfcfb] p-3 text-[12.5px] leading-relaxed text-ink-2">
            有了间隔 m，特征必须比“恰好越过边界”更靠近自己的类中心，才能得到同样高的概率——训练会把同类特征压得更紧（类内距离小）、把不同类推得更开（类间距离大）。间隔直接作用在角度上，几何意义清晰，这正是讲义所说的“几何解释性强”。
          </div>
        </div>
      </div>
    </LabCard>
  )
}
