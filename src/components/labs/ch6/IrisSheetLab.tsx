import { RotateCcw } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { CanvasView, Loading, type PointerInfo } from '@/components/common/Figure'
import { LabCard } from '@/components/common/LabCard'
import { Badge, Button, Segmented, Stat } from '@/components/common/controls'
import { encode, equalise, GRID, NBITS, noiseMask, NR, NT, rubberSheet, unpack, weightedHD, type Circle, type IrisCode } from '@/lib/cv/iris'
import { useAsync, useJson } from '@/lib/hooks'
import { loadImage, readPixels } from '@/lib/image'

interface Sample {
  src: string
  file: string
  eye: number
  pupil: number[]
  iris: number[]
  code: string
  mask: string
  valid: number
}
interface IrisMeta {
  samples: Sample[]
  beta: number[]
}

function stripImage(strip: Float32Array, mask?: Uint8Array) {
  const id = new ImageData(NT, NR)
  for (let i = 0; i < NR * NT; i++) {
    const v = strip[i]
    const o = i * 4
    if (mask && !mask[i]) {
      id.data[o] = 234
      id.data[o + 1] = 88
      id.data[o + 2] = 12
    } else id.data[o] = id.data[o + 1] = id.data[o + 2] = v
    id.data[o + 3] = 255
  }
  return id
}

function codeImage(c: IrisCode, orient: number) {
  const [gr, gc] = GRID
  const id = new ImageData(gc * 2, gr)
  for (let a = 0; a < gr; a++)
    for (let b = 0; b < gc; b++) {
      const l = a * gc + b
      for (let k = 0; k < 2; k++) {
        const bit = c.bits[l * NBITS + 2 * orient + k]
        const o = (a * gc * 2 + b * 2 + k) * 4
        const masked = !c.mask[l]
        const v = bit ? 24 : 250
        id.data[o] = masked ? 251 : v
        id.data[o + 1] = masked ? 206 : v
        id.data[o + 2] = masked ? 160 : v
        id.data[o + 3] = 255
      }
    }
  return id
}

export default function IrisSheetLab() {
  const meta = useJson<IrisMeta>('assets/ch6/iris/iris.json')
  const [k, setK] = useState(0)
  const [orient, setOrient] = useState(0)
  const s = meta.data?.samples[k]
  const img = useAsync(async () => {
    if (!meta.data) return null
    const all = await Promise.all(meta.data.samples.map(async (x) => readPixels(await loadImage(x.src))))
    return all.map((id) => {
      const g = new Float32Array(id.width * id.height)
      for (let i = 0; i < g.length; i++) g[i] = id.data[i * 4]
      return { g, w: id.width, h: id.height, id }
    })
  }, [meta.data])
  const [edits, setEdits] = useState<Record<number, { pupil: Circle; iris: Circle }>>({})
  const drag = useRef<{ which: 'pupil' | 'iris' | 'pc' | 'ic' } | null>(null)

  const circles = (i: number) => {
    const x = meta.data!.samples[i]
    return edits[i] ?? { pupil: { x: x.pupil[0], y: x.pupil[1], r: x.pupil[2] }, iris: { x: x.iris[0], y: x.iris[1], r: x.iris[2] } }
  }

  const codes = useMemo(() => {
    if (!img.data || !meta.data) return null
    return meta.data.samples.map((_, i) => {
      const { g, w, h } = img.data![i]
      const c = circles(i)
      const strip = rubberSheet(g, w, h, c.pupil, c.iris)
      const mask = noiseMask(strip)
      const eq = equalise(strip, mask)
      return { strip, mask, eq, code: encode(eq, mask) }
    })
  }, [img.data, meta.data, edits]) // eslint-disable-line react-hooks/exhaustive-deps

  const pyCheck = useMemo(() => {
    if (!codes || !meta.data) return null
    const [gr, gc] = GRID
    const L = gr * gc
    return meta.data.samples.map((x, i) => {
      if (edits[i]) return null
      const bits = unpack(x.code, L * NBITS)
      const mask = unpack(x.mask, L)
      let same = 0
      for (let j = 0; j < bits.length; j++) if (bits[j] === codes[i].code.bits[j]) same++
      let ms = 0
      for (let j = 0; j < L; j++) if (mask[j] === codes[i].code.mask[j]) ms++
      return { bits: same / bits.length, mask: ms / L }
    })
  }, [codes, meta.data, edits])

  if (!meta.data || !s || !img.data || !codes) return <LabCard eyebrow="LAB 6.4a · 虹膜" title="Rubber-Sheet"><Loading /></LabCard>
  const c = circles(k)
  const cur = codes[k]
  const hd01 = weightedHD(codes[0].code, codes[1].code, meta.data.beta)
  const hd02 = weightedHD(codes[0].code, codes[2].code, meta.data.beta)
  const hd12 = weightedHD(codes[1].code, codes[2].code, meta.data.beta)
  const onPointer = (p: PointerInfo) => {
    if (p.type === 'down') {
      const dp = Math.hypot(p.x - c.pupil.x, p.y - c.pupil.y)
      const di = Math.hypot(p.x - c.iris.x, p.y - c.iris.y)
      if (dp < 6) drag.current = { which: 'pc' }
      else if (Math.abs(dp - c.pupil.r) < 6) drag.current = { which: 'pupil' }
      else if (Math.abs(di - c.iris.r) < 8) drag.current = { which: 'iris' }
      else if (di < 8) drag.current = { which: 'ic' }
      else drag.current = null
    } else if (p.type === 'move' && drag.current && p.buttons) {
      const w = drag.current.which
      const n = { pupil: { ...c.pupil }, iris: { ...c.iris } }
      if (w === 'pc') {
        n.pupil.x = p.x
        n.pupil.y = p.y
      } else if (w === 'ic') {
        n.iris.x = p.x
        n.iris.y = p.y
      } else if (w === 'pupil') n.pupil.r = Math.max(10, Math.min(n.iris.r - 10, Math.hypot(p.x - c.pupil.x, p.y - c.pupil.y)))
      else n.iris.r = Math.max(n.pupil.r + 10, Math.hypot(p.x - c.iris.x, p.y - c.iris.y))
      setEdits((e) => ({ ...e, [k]: n }))
    } else if (p.type === 'up') drag.current = null
  }
  const theta = [0, 90, 180, 270]
  return (
    <LabCard
      eyebrow="LAB 6.4a · 虹膜预处理与编码"
      title="Rubber-Sheet 归一化 → 噪声模板 → 直方图均衡 → Gabor 相位编码"
      subtitle="三张真实的 CASIA 近红外虹膜：前两张是同一只眼，第三张是同一个人的另一只眼。拖动圆（或圆心）修改定位结果，归一化、编码与海明距离都会实时重算。"
      accent="jade"
      toolbar={
        <Button size="sm" variant="ghost" icon={<RotateCcw size={13} />} onClick={() => setEdits({})} disabled={!Object.keys(edits).length}>
          恢复自动定位
        </Button>
      }
      notes={
        <>
          定位（瞳孔暗区 + 积分微分算子）由 scripts/iris_lib.py 完成；归一化（32×256）、噪声模板（灰度阈值 + 固定眼睑扇区）、均衡化、2 个频率 × 3 个方向的复 Gabor 相位编码（每处取幅值较大的频率，按相位象限编 2 位）与加权海明距离（±8 列循环移位补偿旋转）在浏览器中运行。
          {pyCheck && pyCheck.every((x) => x) && (
            <span className="ml-1">
              与 Python 端编码逐位比对：{pyCheck.map((x) => `${((x!.bits) * 100).toFixed(2)}%`).join(' / ')} 一致 <Badge accent="jade">已验证</Badge>
            </span>
          )}
        </>
      }
      source={`CASIA-Iris-Interval · ${meta.data.samples.map((x) => x.file).join('、')}`}
    >
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Segmented size="sm" value={k} onChange={setK} accent="jade" options={meta.data.samples.map((x, i) => ({ value: i, label: `${i + 1} · ${x.file.split('/').pop()}` }))} />
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
        <div>
          <CanvasView image={img.data[k].id} onPointer={onPointer} cursor="grab">
            <circle cx={c.iris.x} cy={c.iris.y} r={c.iris.r} fill="none" stroke="#10b981" strokeWidth={2} />
            <circle cx={c.pupil.x} cy={c.pupil.y} r={c.pupil.r} fill="none" stroke="#ef4444" strokeWidth={2} />
            <circle cx={c.pupil.x} cy={c.pupil.y} r={3} fill="#ef4444" />
            <circle cx={c.iris.x} cy={c.iris.y} r={3} fill="#10b981" />
            {theta.map((t) => {
              const a = (t * Math.PI) / 180
              return <line key={t} x1={c.pupil.x + c.pupil.r * Math.cos(a)} y1={c.pupil.y - c.pupil.r * Math.sin(a)} x2={c.iris.x + c.iris.r * Math.cos(a)} y2={c.iris.y - c.iris.r * Math.sin(a)} stroke="#facc15" strokeWidth={1} strokeDasharray="3 2" />
            })}
          </CanvasView>
          <div className="mt-1 text-[11.5px] text-muted">红：瞳孔边界；绿：虹膜外边界；黄线：θ = 0°, 90°, 180°, 270° 的半径方向（r 从 0 到 1）。</div>
        </div>
        <div className="space-y-3">
          <div>
            <div className="mb-1 flex justify-between text-[11.5px] text-muted">
              <span>① 归一化 I(r, θ)：32 × 256（纵轴 r：瞳孔 → 外边界，横轴 θ：0° → 360°）</span>
            </div>
            <CanvasView image={stripImage(cur.strip)} pixelated />
          </div>
          <div>
            <div className="mb-1 text-[11.5px] text-muted">② 噪声模板（橙色 = 眼睑、睫毛、光斑，被屏蔽）+ ③ 直方图均衡</div>
            <CanvasView image={stripImage(cur.eq, cur.mask)} pixelated />
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between gap-2 text-[11.5px] text-muted">
              <span>④ 虹膜码（16 × 128 个位置 × 2 位，黑 = 1）</span>
              <Segmented size="sm" value={orient} onChange={setOrient} accent="jade" options={[{ value: 0, label: '0°' }, { value: 1, label: '45°' }, { value: 2, label: '135°' }]} />
            </div>
            <CanvasView image={codeImage(cur.code, orient)} pixelated />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Stat label="1 ↔ 2（同一只眼）" value={hd01.hd.toFixed(3)} accent="jade" sub={`最佳移位 ${hd01.shift} 列`} />
            <Stat label="1 ↔ 3（另一只眼）" value={hd02.hd.toFixed(3)} accent="signal" sub={`最佳移位 ${hd02.shift} 列`} />
            <Stat label="2 ↔ 3（另一只眼）" value={hd12.hd.toFixed(3)} accent="signal" sub={`有效位置 ${hd12.valid}`} />
          </div>
          <div className="rounded-[12px] border border-line-soft bg-[#fcfcfb] p-3 text-[12.5px] leading-relaxed text-ink-2">
            同一只眼的海明距离明显小于不同眼。试着把绿色外边界拖偏几个像素：归一化图像发生错位，同一只眼的海明距离随之上升——定位误差是虹膜识别错误的主要来源之一。
          </div>
        </div>
      </div>
    </LabCard>
  )
}
