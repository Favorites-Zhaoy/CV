import { useEffect, useMemo, useState } from 'react'
import { LabCard } from '@/components/common/LabCard'
import { MathBlock } from '@/components/common/MathBlock'
import { Segmented, Slider, StepControls } from '@/components/common/controls'
import { useTicker } from '@/lib/hooks'

const KER = [
  [1, 2, 1],
  [2, 4, 2],
  [1, 2, 1],
]

function Grid({ n, cell, fill, text, title }: { n: number; cell: number; fill: (r: number, c: number) => string; text?: (r: number, c: number) => string; title?: string }) {
  return (
    <div>
      {title && <div className="mb-1 text-[11.5px] font-medium text-muted">{title}</div>}
      <div className="inline-grid gap-[2px]" style={{ gridTemplateColumns: `repeat(${n}, ${cell}px)` }}>
        {Array.from({ length: n * n }, (_, i) => {
          const r = Math.floor(i / n)
          const c = i % n
          return (
            <div key={i} className="flex items-center justify-center rounded-[3px] font-mono text-[10.5px] text-ink-2 transition-colors" style={{ height: cell, background: fill(r, c) }}>
              {text?.(r, c)}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function Transposed() {
  const [i, setI] = useState(2)
  const [s, setS] = useState(1)
  const [p, setP] = useState(0)
  const [k, setK] = useState(0)
  const [playing, setPlaying] = useState(false)
  const input = useMemo(() => Array.from({ length: i * i }, (_, n) => (n % 4) + 1), [i])
  const full = s * (i - 1) + 3 // before cropping the padding
  const o = full - 2 * p
  useEffect(() => setK(0), [i, s, p])
  useTicker(playing, () => {
    setK((v) => {
      if (v >= i * i) {
        setPlaying(false)
        return v
      }
      return v + 1
    })
  }, 650)
  // accumulate contributions of the first k input elements
  const acc = useMemo(() => {
    const a = new Array(full * full).fill(0)
    for (let n = 0; n < k; n++) {
      const r = Math.floor(n / i)
      const c = n % i
      for (let u = 0; u < 3; u++) for (let v = 0; v < 3; v++) a[(r * s + u) * full + c * s + v] += input[n] * KER[u][v]
    }
    return a
  }, [k, input, i, s, full])
  const cur = k > 0 && k <= i * i ? k - 1 : -1
  const cr = Math.floor(cur / i)
  const cc = cur % i
  const inWin = (r: number, c: number) => cur >= 0 && r >= cr * s && r < cr * s + 3 && c >= cc * s && c < cc * s + 3
  const mx = Math.max(1, ...acc)
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <Slider label="输入尺寸 input" value={i} min={2} max={4} onChange={setI} accent="jade" />
        <Slider label="步长 stride" value={s} min={1} max={3} onChange={setS} accent="jade" />
        <Slider label="填充 padding" value={p} min={0} max={1} onChange={setP} accent="jade" />
      </div>
      <div className="flex flex-wrap items-start gap-6">
        <Grid n={i} cell={40} title={`输入 ${i}×${i}`} fill={(r, c) => (r * i + c === cur ? '#ea580c' : r * i + c < k ? '#d1fae5' : '#f4f4f5')} text={(r, c) => String(input[r * i + c])} />
        <Grid n={3} cell={30} title="卷积核 3×3（示意数值）" fill={() => '#ecfdf5'} text={(r, c) => String(KER[r][c])} />
        <div>
          <div className="mb-1 text-[11.5px] font-medium text-muted">
            输出 {o}×{o}
            {p > 0 && `（先得到 ${full}×${full}，再裁掉 padding 的 ${p} 圈）`}
          </div>
          <div className="inline-grid gap-[2px]" style={{ gridTemplateColumns: `repeat(${full}, 30px)` }}>
            {Array.from({ length: full * full }, (_, n) => {
              const r = Math.floor(n / full)
              const c = n % full
              const cropped = r < p || c < p || r >= full - p || c >= full - p
              const v = acc[n]
              return (
                <div
                  key={n}
                  className={`flex items-center justify-center rounded-[3px] font-mono text-[10.5px] transition-colors ${inWin(r, c) ? 'ring-2 ring-signal ring-inset' : ''}`}
                  style={{ height: 30, background: cropped ? 'repeating-linear-gradient(45deg,#f4f4f5,#f4f4f5 3px,#e4e4e7 3px,#e4e4e7 6px)' : `rgba(5,150,105,${0.06 + 0.8 * (v / mx)})`, color: v / mx > 0.55 ? '#fff' : '#3f3f46' }}
                >
                  {v || ''}
                </div>
              )
            })}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <StepControls onStep={() => setK((v) => Math.min(i * i, v + 1))} playing={playing} onTogglePlay={() => setPlaying((v) => !v)} onReset={() => (setPlaying(false), setK(0))} stepLabel="下一个输入元素" accent="jade" />
        <MathBlock tex={`o=s(i-1)+k-2p=${s}\\times(${i}-1)+3-2\\times${p}=${o}`} />
      </div>
      <div className="text-[12.5px] leading-relaxed text-ink-2">每个输入元素把“自身值 × 整个卷积核”散布到输出的一个 3×3 区域（橙框），相邻区域重叠的地方累加。步长越大，散布的位置间隔越远，输出越大——这就是 FCN 用来把特征图放大回原图尺寸的“反卷积”。</div>
    </div>
  )
}

function Dilated() {
  const [rates, setRates] = useState([1, 2, 4])
  const N = 31
  const c = 15
  // receptive field of the centre output through the stacked layers
  const layersRF = useMemo(() => {
    const sets: Set<number>[] = []
    let cur = new Set([c * N + c])
    for (let l = rates.length - 1; l >= 0; l--) {
      const r = rates[l]
      const nx = new Set<number>()
      cur.forEach((idx) => {
        const y = Math.floor(idx / N)
        const x = idx % N
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const yy = y + dy * r
            const xx = x + dx * r
            if (yy >= 0 && xx >= 0 && yy < N && xx < N) nx.add(yy * N + xx)
          }
      })
      sets.unshift(nx)
      cur = nx
    }
    return sets
  }, [rates])
  const rf = 1 + rates.reduce((s, r) => s + 2 * r, 0)
  const top = rates[rates.length - 1]
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        {rates.map((r, i) => (
          <Slider key={i} label={`第 ${i + 1} 层空洞率 r`} value={r} min={1} max={5} onChange={(v) => setRates((a) => a.map((x, k) => (k === i ? v : x)))} accent="jade" />
        ))}
      </div>
      <div className="flex flex-wrap items-start gap-6">
        <div>
          <div className="mb-1 text-[11.5px] font-medium text-muted">单层：r = {top} 的 3×3 卷积在输入上的采样点</div>
          <div className="inline-grid gap-px" style={{ gridTemplateColumns: `repeat(11, 16px)` }}>
            {Array.from({ length: 121 }, (_, n) => {
              const y = Math.floor(n / 11) - 5
              const x = (n % 11) - 5
              const on = Math.abs(y) % top === 0 && Math.abs(x) % top === 0 && Math.abs(y) <= top && Math.abs(x) <= top
              return <div key={n} className="rounded-[2px]" style={{ height: 16, background: on ? '#059669' : '#f1f1f0' }} />
            })}
          </div>
          <div className="mt-1 text-[11.5px] text-muted">
            等效核大小 k_eff = 3 + 2({top}−1) = {3 + 2 * (top - 1)}，参数仍只有 9 个
          </div>
        </div>
        <div>
          <div className="mb-1 text-[11.5px] font-medium text-muted">三层堆叠后，中心输出像素的感受野（颜色深 = 被更多路径用到）</div>
          <div className="inline-grid gap-px" style={{ gridTemplateColumns: `repeat(${N}, 9px)` }}>
            {Array.from({ length: N * N }, (_, n) => {
              const inFirst = layersRF[0].has(n)
              const inSecond = layersRF[1]?.has(n)
              const isC = n === c * N + c
              return <div key={n} style={{ height: 9, background: isC ? '#ea580c' : inSecond ? '#047857' : inFirst ? '#6ee7b7' : '#f4f4f5' }} />
            })}
          </div>
          <div className="mt-1 text-[11.5px] text-muted">
            感受野 {rf}×{rf}（浅绿：输入层受影响的位置；深绿：第一层输出受影响的位置）
          </div>
        </div>
      </div>
      <MathBlock tex={`RF = 1+\\sum_{l} 2r_l = 1+2(${rates.join('+')}) = ${rf}`} />
      <div className="text-[12.5px] leading-relaxed text-ink-2">
        空洞卷积在不增加参数和计算量、也不降低特征图分辨率的前提下扩大感受野。DeepLab 去掉最后两次池化的下采样，改用空洞卷积；ASPP 并行使用多个采样率捕捉多尺度上下文。注意 r 取值若有公共因子（如 2, 2, 2）会出现“网格效应”：感受野内有规律地漏掉一些位置。
      </div>
    </div>
  )
}

export default function UpsampleLab() {
  const [tab, setTab] = useState<'deconv' | 'dilated'>('deconv')
  return (
    <LabCard
      eyebrow="LAB 4.6a · 上采样与感受野"
      title={tab === 'deconv' ? '反卷积（转置卷积）：把小特征图放大' : '空洞卷积：不降分辨率地扩大感受野'}
      subtitle={tab === 'deconv' ? '逐个输入元素单步，观察它如何把“值 × 卷积核”散布并累加到输出上；调节 stride 与 padding 验证讲义的尺寸公式。' : '调节三层的空洞率，观察单层采样点与三层堆叠后的感受野。'}
      accent="jade"
      toolbar={
        <Segmented
          size="sm"
          value={tab}
          onChange={setTab}
          accent="jade"
          options={[
            { value: 'deconv', label: '反卷积' },
            { value: 'dilated', label: '空洞卷积' },
          ]}
        />
      }
      notes="该实验台演示运算本身，输入与卷积核使用小整数示意值；讲义例：input = 2，kernel = 3，stride = 1，padding = 0 → output = 4。"
    >
      {tab === 'deconv' ? <Transposed /> : <Dilated />}
    </LabCard>
  )
}
