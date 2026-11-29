import { Eraser } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BarChart, LineChart, Matrix } from '@/components/common/Charts'
import { Loading } from '@/components/common/Figure'
import { LabCard } from '@/components/common/LabCard'
import { Badge, Button, Segmented, Stat } from '@/components/common/controls'
import { asset } from '@/lib/assets'
import { cmap } from '@/lib/canvas'
import { forward, mnistify, parseWeights, type Activations, type LayerInfo, type LeNetWeights } from '@/lib/cv/lenet'
import { useAsync } from '@/lib/hooks'
import { fetchBin, fetchJson } from '@/lib/assets'
import { loadImage, readPixels } from '@/lib/image'

interface Meta {
  params: number
  weights: string
  layers: LayerInfo[]
  history: { epoch: number; trainLoss: number; trainAcc: number; testLoss: number; testAcc: number }[]
  testAccuracy: number
  testCount: number
  confusion: number[][]
}
interface Gallery {
  grid: string
  tile: number
  cols: number
  samples: { index: number; label: number; pred: number }[]
}

/** draw a single-channel map (values in [-1,1] for tanh layers) */
function MapCanvas({ data, size, scale = 3, title }: { data: Float32Array; size: number; scale?: number; title?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current
    if (!c) return
    c.width = size
    c.height = size
    const id = new ImageData(size, size)
    for (let i = 0; i < size * size; i++) {
      const [r, g, b] = cmap('diverge', (data[i] + 1) / 2)
      id.data[i * 4] = r
      id.data[i * 4 + 1] = g
      id.data[i * 4 + 2] = b
      id.data[i * 4 + 3] = 255
    }
    c.getContext('2d')!.putImageData(id, 0, 0)
  }, [data, size])
  return <canvas ref={ref} title={title} className="pixelated rounded-[3px] border border-line" style={{ width: size * scale, height: size * scale }} />
}

function Strip({ data, title }: { data: Float32Array; title: string }) {
  return (
    <div>
      <div className="mb-1 font-mono text-[10.5px] text-muted">{title}</div>
      <div className="flex h-4 overflow-hidden rounded-[3px] border border-line">
        {Array.from(data).map((v, i) => {
          const [r, g, b] = cmap('diverge', (v + 1) / 2)
          return <span key={i} className="flex-1" style={{ background: `rgb(${r | 0},${g | 0},${b | 0})` }} />
        })}
      </div>
    </div>
  )
}

function DrawPad({ onInput }: { onInput: (x: Float32Array | null, preview: Float32Array | null) => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const drawing = useRef(false)
  const last = useRef<[number, number] | null>(null)
  const S = 280
  const clear = useCallback(() => {
    const ctx = ref.current!.getContext('2d')!
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, S, S)
    onInput(null, null)
  }, [onInput])
  useEffect(() => {
    const c = ref.current!
    c.width = S
    c.height = S
    clear()
  }, [clear])
  const pos = (e: React.PointerEvent): [number, number] => {
    const r = ref.current!.getBoundingClientRect()
    return [((e.clientX - r.left) / r.width) * S, ((e.clientY - r.top) / r.height) * S]
  }
  const emit = () => {
    const id = ref.current!.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, S, S)
    const x = mnistify(id)
    onInput(x, x)
  }
  return (
    <div>
      <canvas
        ref={ref}
        className="w-full cursor-crosshair touch-none rounded-[10px] border border-line"
        style={{ aspectRatio: '1' }}
        onPointerDown={(e) => {
          drawing.current = true
          last.current = pos(e)
          ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          if (!drawing.current) return
          const p = pos(e)
          const ctx = ref.current!.getContext('2d')!
          ctx.strokeStyle = '#fff'
          ctx.lineWidth = 20
          ctx.lineCap = 'round'
          ctx.lineJoin = 'round'
          ctx.beginPath()
          ctx.moveTo(...last.current!)
          ctx.lineTo(...p)
          ctx.stroke()
          last.current = p
        }}
        onPointerUp={() => {
          drawing.current = false
          emit()
        }}
      />
      <div className="mt-2 flex items-center justify-between">
        <span className="text-[12px] text-muted">在黑底上用鼠标 / 手指写一个数字</span>
        <Button size="sm" variant="ghost" icon={<Eraser size={13} />} onClick={clear}>
          清空
        </Button>
      </div>
    </div>
  )
}

export default function LeNetLab() {
  const res = useAsync(async () => {
    const meta = await fetchJson<Meta>('assets/ch3/lenet.json')
    const [buf, gallery] = await Promise.all([fetchBin(meta.weights), fetchJson<Gallery>('assets/ch3/mnist-test.json')])
    const gimg = readPixels(await loadImage(gallery.grid))
    return { meta, W: parseWeights(buf, meta.layers), gallery, gimg }
  }, [])
  const [tab, setTab] = useState<'net' | 'train'>('net')
  const [source, setSource] = useState<'gallery' | 'draw'>('gallery')
  const [pick, setPick] = useState(0)
  const [drawn, setDrawn] = useState<Float32Array | null>(null)

  const tileInput = useCallback(
    (k: number) => {
      if (!res.data) return null
      const { gallery: g, gimg } = res.data
      const x0 = (k % g.cols) * g.tile
      const y0 = Math.floor(k / g.cols) * g.tile
      const out = new Float32Array(784)
      for (let y = 0; y < 28; y++) for (let x = 0; x < 28; x++) out[y * 28 + x] = gimg.data[((y0 + y) * gimg.width + x0 + x) * 4] / 255
      return out
    },
    [res.data],
  )

  // verify the browser forward pass against the PyTorch predictions of all gallery samples
  const agreement = useMemo(() => {
    if (!res.data) return null
    let ok = 0
    res.data.gallery.samples.forEach((s, k) => {
      const a = forward(res.data!.W, tileInput(k)!)
      if (a.prob.indexOf(Math.max(...a.prob)) === s.pred) ok++
    })
    return { ok, n: res.data.gallery.samples.length }
  }, [res.data, tileInput])

  const input = source === 'gallery' ? tileInput(pick) : drawn
  const act: Activations | null = useMemo(() => (res.data && input ? forward(res.data.W as LeNetWeights, input) : null), [res.data, input])

  if (!res.data) return <LabCard eyebrow="LAB 3.4 · LeNet-5" title="LeNet-5 透视"><Loading /></LabCard>
  const { meta, gallery } = res.data
  const pred = act ? act.prob.indexOf(Math.max(...act.prob)) : -1
  const sample = gallery.samples[pick]

  return (
    <LabCard
      eyebrow="LAB 3.4a · LeNet-5 透视"
      accent="signal"
      title="一张 28×28 的手写数字，如何一层层变成 10 个概率"
      subtitle="从下方真实 MNIST 测试样本中挑选，或自己手写一个数字；浏览器加载训练好的 61,706 个参数，逐层显示 tanh 特征图。"
      toolbar={
        <Segmented
          size="sm"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'net', label: '逐层透视' },
            { value: 'train', label: '训练与测试' },
          ]}
        />
      }
      notes={
        <>
          结构与上机 3 的 Keras LeNet 完全一致：Conv(6,5×5,same,tanh) → AvgPool → Conv(16,5×5,tanh) → AvgPool → FC120 → FC84 → FC10。权重由 PyTorch 在 MNIST 官方 6 万张训练集上训练 6 轮得到；
          浏览器前向推理与 PyTorch 对画廊中 {agreement?.n} 个样本的预测一致 {agreement?.ok} 个。手写输入按 MNIST 方式预处理：裁剪 → 最长边缩放到 20 px → 按质心放入 28×28。
        </>
      }
      source={`MNIST 官方测试集（${meta.testCount.toLocaleString()} 张），测试准确率 ${(meta.testAccuracy * 100).toFixed(2)}%`}
    >
      {tab === 'net' ? (
        <div className="space-y-5">
          <div className="grid gap-5 lg:grid-cols-[260px_minmax(0,1fr)]">
            <div>
              <Segmented size="sm" full value={source} onChange={setSource} options={[{ value: 'gallery', label: 'MNIST 测试样本' }, { value: 'draw', label: '自己手写' }]} />
              <div className="mt-3">
                {source === 'draw' ? (
                  <DrawPad onInput={(x) => setDrawn(x)} />
                ) : (
                  <div>
                    <div className="scrollbar-thin grid max-h-[300px] grid-cols-12 gap-[2px] overflow-y-auto rounded-[10px] border border-line bg-black p-1">
                      {gallery.samples.map((s, k) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => setPick(k)}
                          className={`relative aspect-square overflow-hidden rounded-[2px] ${k === pick ? 'ring-2 ring-signal' : ''}`}
                          title={`test #${s.index} 标签 ${s.label} 预测 ${s.pred}`}
                          style={{
                            backgroundImage: `url(${asset(gallery.grid)})`,
                            backgroundSize: `${gallery.cols * 100}% auto`,
                            backgroundPosition: `${((k % gallery.cols) / (gallery.cols - 1)) * 100}% ${(Math.floor(k / gallery.cols) / (Math.ceil(gallery.samples.length / gallery.cols) - 1)) * 100}%`,
                            imageRendering: 'pixelated',
                          }}
                        >
                          {s.label !== s.pred && <span className="absolute top-0 right-0 h-1.5 w-1.5 rounded-full bg-signal" />}
                        </button>
                      ))}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[12px] text-muted">
                      test #{sample.index} · 真实标签 <Badge>{sample.label}</Badge>
                      {sample.label !== sample.pred && <Badge accent="signal">PyTorch 误判为 {sample.pred}</Badge>}
                    </div>
                    <div className="mt-1 text-[11.5px] text-faint">最后两行是模型在测试集上真实出错的样本（右上角橙点）。</div>
                  </div>
                )}
              </div>
            </div>
            <div className="space-y-4">
              {!act ? (
                <div className="flex h-60 items-center justify-center rounded-[10px] border border-dashed border-line text-[13px] text-muted">写一个数字开始推理</div>
              ) : (
                <>
                  <div className="flex flex-wrap items-end gap-5">
                    <div>
                      <div className="mb-1 font-mono text-[10.5px] text-muted">输入 1×28×28</div>
                      <MapCanvas data={input!.map((v) => v * 2 - 1)} size={28} scale={4} />
                    </div>
                    <div>
                      <div className="mb-1 font-mono text-[10.5px] text-muted">C1 卷积 6×28×28（5×5，same）</div>
                      <div className="flex flex-wrap gap-1">
                        {act.c1.map((m, i) => (
                          <MapCanvas key={i} data={m} size={28} scale={2.4} title={`C1 #${i}`} />
                        ))}
                      </div>
                    </div>
                    <div>
                      <div className="mb-1 font-mono text-[10.5px] text-muted">S2 平均池化 6×14×14</div>
                      <div className="flex flex-wrap gap-1">
                        {act.s2.map((m, i) => (
                          <MapCanvas key={i} data={m} size={14} scale={3.3} />
                        ))}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-end gap-5">
                    <div>
                      <div className="mb-1 font-mono text-[10.5px] text-muted">C3 卷积 16×10×10（5×5，valid）</div>
                      <div className="grid grid-cols-8 gap-1">
                        {act.c3.map((m, i) => (
                          <MapCanvas key={i} data={m} size={10} scale={3.4} />
                        ))}
                      </div>
                    </div>
                    <div>
                      <div className="mb-1 font-mono text-[10.5px] text-muted">S4 池化 16×5×5 → 展平 400</div>
                      <div className="grid grid-cols-8 gap-1">
                        {act.s4.map((m, i) => (
                          <MapCanvas key={i} data={m} size={5} scale={5} />
                        ))}
                      </div>
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Strip data={act.f5} title="F5 全连接 120（tanh）" />
                    <Strip data={act.f6} title="F6 全连接 84（tanh）" />
                  </div>
                  <div>
                    <div className="mb-1 flex items-baseline justify-between">
                      <span className="font-mono text-[10.5px] text-muted">输出 10 类 Softmax 概率</span>
                      <span className="text-[13px]">
                        预测 <b className="font-mono text-[18px] text-signal">{pred}</b>
                        <span className="ml-1 font-mono text-[12px] text-muted">{(act.prob[pred] * 100).toFixed(1)}%</span>
                      </span>
                    </div>
                    <BarChart values={Array.from(act.prob)} labels={Array.from({ length: 10 }, (_, i) => String(i))} height={80} max={1} highlight={pred} showValues format={(v) => (v * 100).toFixed(v > 0.995 ? 0 : 1)} />
                  </div>
                </>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t border-line-soft pt-3 font-mono text-[11.5px] text-muted">
            {['1×28×28', '6×28×28', '6×14×14', '16×10×10', '16×5×5', '400', '120', '84', '10'].map((s, i, a) => (
              <span key={s} className="flex items-center gap-2">
                <span className="rounded bg-[#f4f4f5] px-1.5 py-0.5 text-ink-2">{s}</span>
                {i < a.length - 1 && '→'}
              </span>
            ))}
            <span className="ml-auto">参数量 {meta.params.toLocaleString()}</span>
          </div>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <div>
            <div className="mb-2 text-[13px] font-semibold text-ink">每轮的训练 / 测试准确率</div>
            <LineChart
              xDomain={[1, meta.history.length]}
              yDomain={[0.9, 1]}
              xTicks={meta.history.length - 1}
              fmtX={(v) => `${v.toFixed(0)}`}
              fmtY={(v) => `${(v * 100).toFixed(0)}%`}
              xLabel="epoch"
              series={[
                { points: meta.history.map((h) => [h.epoch, h.trainAcc]), color: '#2563eb', label: 'train' },
                { points: meta.history.map((h) => [h.epoch, h.testAcc]), color: '#ea580c', label: 'test' },
              ]}
            />
            <div className="mt-2 flex gap-4 text-[12px]">
              <span className="flex items-center gap-1.5">
                <span className="h-0.5 w-4 bg-cobalt" /> 训练集
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-0.5 w-4 bg-signal" /> 测试集（10,000 张，未参与训练）
              </span>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2">
              <Stat label="测试准确率" value={(meta.testAccuracy * 100).toFixed(2)} unit="%" accent="signal" />
              <Stat label="错误样本" value={Math.round((1 - meta.testAccuracy) * meta.testCount)} />
              <Stat label="上机 3 教师模型" value="98.32" unit="%" sub="Keras，5 轮" />
            </div>
          </div>
          <div>
            <div className="mb-2 text-[13px] font-semibold text-ink">测试集混淆矩阵（行：真实，列：预测）</div>
            <Matrix data={meta.confusion} rowLabels={Array.from({ length: 10 }, (_, i) => i)} colLabels={Array.from({ length: 10 }, (_, i) => i)} cell={30} color={(t, r, c) => (r === c ? `rgba(37,99,235,${0.1 + 0.85 * t})` : t > 0 ? `rgba(234,88,12,${0.15 + 0.85 * Math.min(1, t * 60)})` : '#f8f8f7')} />
          </div>
        </div>
      )}
    </LabCard>
  )
}
