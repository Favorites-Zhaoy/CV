import { Crosshair } from 'lucide-react'
import { useState } from 'react'
import { LabCard } from '@/components/common/LabCard'
import { MathBlock } from '@/components/common/MathBlock'
import { Button, Legend, Slider, Stat, Toggle } from '@/components/common/controls'

const VW = 960
const VH = 380
const LX = 520 // lens x in svg
const AY = 190 // optical axis y
// object side and image side use separate horizontal scales, vertical is exaggerated:
// straight rays stay straight inside each half, so the construction remains exact.
const SL = 490 / 540 // px per mm, object side
const SR = 420 / 310 // px per mm, image side
const SV = 2.3 // px per mm, vertical

const imgDist = (f: number, Z: number) => (Z <= f ? Infinity : (f * Z) / (Z - f))

export default function ThinLensLab() {
  const [f, setF] = useState(50)
  const [Z, setZ] = useState(260)
  const [d, setD] = useState(36)
  const [zs, setZs] = useState(Math.round(imgDist(50, 260)))
  const [Z2, setZ2] = useState(470)
  const [showBg, setShowBg] = useState(true)
  const [showRays, setShowRays] = useState(true)
  const h = 46 // object height mm

  const z = imgDist(f, Z)
  const z2 = imgDist(f, Z2)
  const m = -z / Z
  const blur = (zi: number) => (Number.isFinite(zi) ? (d * Math.abs(zs - zi)) / zi : Infinity)
  const c1 = blur(z)
  const c2 = blur(z2)

  const X = (mm: number) => LX + mm * (mm < 0 ? SL : SR)
  const Y = (mm: number) => AY - mm * SV
  const tip = { x: X(-Z), y: Y(h) }
  const imgTip = { x: X(z), y: Y(h * m) }
  const ap = d / 2

  // where a ray from object point (−Zo, yo) through lens point (0, yl) hits plane x = zs
  const hit = (Zo: number, yo: number, yl: number, zi: number) => {
    // after the lens the ray goes towards the image point (zi, yo * -zi/Zo)
    const yi = (-yo * zi) / Zo
    const t = zs / zi
    return yl + (yi - yl) * t
  }
  const bgY = 22

  return (
    <LabCard
      eyebrow="LAB 2.2 · 薄透镜成像"
      title="物距、像距与弥散圆"
      subtitle="调节焦距 f、物距 Z、光圈 d 与成像面位置；三条主光线交于像点，成像面不在像点处时，点会被扩散成弥散圆。"
      toolbar={
        <div className="flex flex-wrap gap-3">
          <Toggle checked={showRays} onChange={setShowRays} label="主光线" />
          <Toggle checked={showBg} onChange={setShowBg} label="背景点" accent="signal" />
        </div>
      }
      notes="几何关系按理想薄透镜计算（近轴近似），所有数值单位为毫米。为便于观察，图中物方、像方采用不同的水平比例尺，竖直方向放大 2.3 倍；弥散圆直径 c = d·|z_s − z| / z 由相似三角形得到。"
    >
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_280px]">
        <div>
          <svg viewBox={`0 0 ${VW} ${VH}`} className="w-full rounded-[10px] border border-line bg-[#fcfcfb]">
            <defs>
              <marker id="arrow-ob" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M0,0 L10,5 L0,10 z" fill="#2563eb" />
              </marker>
              <marker id="arrow-im" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M0,0 L10,5 L0,10 z" fill="#059669" />
              </marker>
              <linearGradient id="lens" x1="0" x2="1">
                <stop offset="0" stopColor="#dbeafe" />
                <stop offset="0.5" stopColor="#eff6ff" />
                <stop offset="1" stopColor="#dbeafe" />
              </linearGradient>
            </defs>
            {/* axis */}
            <line x1={0} x2={VW} y1={AY} y2={AY} stroke="#d4d4d8" strokeDasharray="4 4" />
            {/* focal points */}
            {[-f, f].map((v, i) => (
              <g key={i}>
                <circle cx={X(v)} cy={AY} r={3.5} fill="#18181b" />
                <text x={X(v)} y={AY + 18} textAnchor="middle" fontSize={12} fill="#52525b" fontFamily="var(--font-mono)">
                  {i ? "F'" : 'F'}
                </text>
              </g>
            ))}
            {/* light cone from object tip through aperture */}
            {Number.isFinite(z) && (
              <polygon
                points={`${tip.x},${tip.y} ${X(0)},${Y(ap)} ${X(zs)},${Y(hit(Z, h, ap, z))} ${X(zs)},${Y(hit(Z, h, -ap, z))} ${X(0)},${Y(-ap)}`}
                fill="#2563eb"
                opacity={0.1}
              />
            )}
            {showBg && Number.isFinite(z2) && (
              <polygon
                points={`${X(-Z2)},${Y(bgY)} ${X(0)},${Y(ap)} ${X(zs)},${Y(hit(Z2, bgY, ap, z2))} ${X(zs)},${Y(hit(Z2, bgY, -ap, z2))} ${X(0)},${Y(-ap)}`}
                fill="#ea580c"
                opacity={0.1}
              />
            )}
            {/* principal rays */}
            {showRays && Number.isFinite(z) && (
              <g stroke="#2563eb" strokeWidth={1.4} fill="none" opacity={0.85}>
                <polyline points={`${tip.x},${tip.y} ${X(0)},${tip.y} ${imgTip.x},${imgTip.y}`} />
                <line x1={tip.x} y1={tip.y} x2={imgTip.x} y2={imgTip.y} />
                <polyline points={`${tip.x},${tip.y} ${X(0)},${imgTip.y} ${imgTip.x},${imgTip.y}`} />
              </g>
            )}
            {/* lens + aperture stop */}
            <ellipse cx={X(0)} cy={AY} rx={11} ry={120} fill="url(#lens)" stroke="#93c5fd" />
            <line x1={X(0)} x2={X(0)} y1={AY - 150} y2={Y(ap)} stroke="#18181b" strokeWidth={4} />
            <line x1={X(0)} x2={X(0)} y1={Y(-ap)} y2={AY + 150} stroke="#18181b" strokeWidth={4} />
            <text x={X(0) + 8} y={AY - 135} fontSize={11.5} fill="#52525b">
              光圈 d = {d} mm
            </text>
            {/* object */}
            <line x1={X(-Z)} x2={tip.x} y1={AY} y2={tip.y + 4} stroke="#2563eb" strokeWidth={3} markerEnd="url(#arrow-ob)" />
            <text x={X(-Z)} y={AY + 20} textAnchor="middle" fontSize={12} fill="#2563eb">
              物体 P
            </text>
            {showBg && (
              <g>
                <circle cx={X(-Z2)} cy={Y(bgY)} r={5} fill="#ea580c" />
                <text x={X(-Z2)} y={Y(bgY) - 10} textAnchor="middle" fontSize={11.5} fill="#ea580c">
                  背景点
                </text>
              </g>
            )}
            {/* image */}
            {Number.isFinite(z) && z * SR < VW - LX - 10 && (
              <g opacity={Math.abs(zs - z) < 2 ? 1 : 0.55}>
                <line x1={X(z)} x2={imgTip.x} y1={AY} y2={imgTip.y - 4} stroke="#059669" strokeWidth={3} strokeDasharray={Math.abs(zs - z) < 2 ? undefined : '5 4'} markerEnd="url(#arrow-im)" />
                <text x={X(z)} y={AY - 10} textAnchor="middle" fontSize={12} fill="#059669">
                  像 p
                </text>
              </g>
            )}
            {/* sensor plane */}
            <line x1={X(zs)} x2={X(zs)} y1={30} y2={VH - 30} stroke="#18181b" strokeWidth={2.5} />
            <text x={X(zs)} y={22} textAnchor="middle" fontSize={11.5} fill="#18181b">
              成像面 z_s
            </text>
            {Number.isFinite(z) && (
              <line x1={X(zs) + 7} x2={X(zs) + 7} y1={Y(hit(Z, h, ap, z))} y2={Y(hit(Z, h, -ap, z))} stroke="#2563eb" strokeWidth={5} strokeLinecap="round" />
            )}
            {showBg && Number.isFinite(z2) && (
              <line x1={X(zs) + 15} x2={X(zs) + 15} y1={Y(hit(Z2, bgY, ap, z2))} y2={Y(hit(Z2, bgY, -ap, z2))} stroke="#ea580c" strokeWidth={5} strokeLinecap="round" />
            )}
            {/* distance annotations */}
            <g fontSize={11.5} fill="#71717a" fontFamily="var(--font-mono)">
              <line x1={X(-Z)} x2={X(0)} y1={VH - 18} y2={VH - 18} stroke="#d4d4d8" />
              <text x={(X(-Z) + X(0)) / 2} y={VH - 22} textAnchor="middle">
                Z = {Z} mm
              </text>
              {Number.isFinite(z) && z * SR < VW - LX && (
                <>
                  <line x1={X(0)} x2={X(z)} y1={VH - 18} y2={VH - 18} stroke="#d4d4d8" />
                  <text x={(X(0) + X(z)) / 2} y={VH - 22} textAnchor="middle">
                    z = {z.toFixed(1)}
                  </text>
                </>
              )}
            </g>
          </svg>
          <div className="mt-2">
            <Legend
              items={[
                { color: '#2563eb', label: '物体光锥 / 主光线', shape: 'line' },
                { color: '#059669', label: '实像（倒立）', shape: 'line' },
                { color: '#ea580c', label: '背景点光锥', shape: 'line' },
                { color: '#18181b', label: '成像面上的线段 = 弥散圆直径', shape: 'line' },
              ]}
            />
          </div>
        </div>
        <div className="space-y-3">
          <Slider label="焦距 f" value={f} min={25} max={80} onChange={setF} format={(v) => `${v} mm`} />
          <Slider label="物距 Z" value={Z} min={Math.round(f * 1.5)} max={480} onChange={setZ} format={(v) => `${v} mm`} />
          <Slider label="光圈 d" value={d} min={4} max={60} onChange={setD} format={(v) => `${v} mm`} />
          <Slider label="成像面位置 z_s" value={zs} min={f} max={300} onChange={setZs} format={(v) => `${v} mm`} accent="signal" />
          {showBg && <Slider label="背景点物距" value={Z2} min={Math.round(f * 1.5)} max={520} onChange={setZ2} format={(v) => `${v} mm`} accent="signal" />}
          <Button size="sm" variant="soft" icon={<Crosshair size={13} />} onClick={() => Number.isFinite(z) && setZs(Math.round(z))}>
            对焦到物体 P
          </Button>
          <div className="grid grid-cols-2 gap-2">
            <Stat label="像距 z" value={z.toFixed(1)} unit="mm" />
            <Stat label="放大率 m" value={m.toFixed(3)} sub="负号表示倒立" />
            <Stat label="P 的弥散圆" value={c1.toFixed(2)} unit="mm" accent="cobalt" />
            <Stat label="背景点弥散圆" value={showBg ? c2.toFixed(2) : '—'} unit="mm" accent="signal" />
          </div>
          <div className="rounded-lg border border-line-soft bg-white px-3 py-2">
            <MathBlock tex={`\\tfrac{1}{${z.toFixed(1)}}+\\tfrac{1}{${Z}}=${(1 / z + 1 / Z).toFixed(4)}=\\tfrac{1}{${f}}`} />
          </div>
        </div>
      </div>
    </LabCard>
  )
}
