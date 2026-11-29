import { ArrowLeft, ArrowRight } from 'lucide-react'
import { useMemo, useState } from 'react'
import { BarChart, Matrix } from '@/components/common/Charts'
import { ImageOverlay, Loading } from '@/components/common/Figure'
import { LabCard } from '@/components/common/LabCard'
import { Badge, Button, Segmented, Stat } from '@/components/common/controls'
import { asset } from '@/lib/assets'
import { categorical } from '@/lib/canvas'
import { useJson } from '@/lib/hooks'

interface Ex {
  cls: string
  zh: string
  src: string
  file: string
  w: number
  h: number
  points: [number, number][]
  words: number[]
  hist: number[]
  pred: string
}
interface Bow {
  classes: string[]
  zh: string[]
  K: number
  step: number
  patch: number
  trainCount: number
  testCount: number
  accuracy: number
  confusion: number[][]
  labAccuracySIFT: number
  examples: Ex[]
  atlas: { src: string; words: number[]; tile: number }
  pca: { points: [number, number][]; labels: number[]; centers: [number, number][] }
}

const STEPS = ['特征提取', '多特征融合', 'K-Means 词典', '图像量化', 'SVM 分类']

export default function BowPipelineLab() {
  const b = useJson<Bow>('assets/ch3/bow/bow.json')
  const [step, setStep] = useState(0)
  const [ex, setEx] = useState(0)
  const [word, setWord] = useState<number | null>(null)

  const topWords = useMemo(() => {
    if (!b.data) return []
    const e = b.data.examples[ex]
    return e.hist
      .map((v, i) => [v, i] as const)
      .sort((a, c) => c[0] - a[0])
      .slice(0, 6)
      .map(([, i]) => i)
  }, [b.data, ex])

  if (!b.data) return <LabCard eyebrow="LAB 3.2b · 视觉词袋" title="视觉词袋"><Loading /></LabCard>
  const d = b.data
  const e = d.examples[ex]
  const P = d.patch

  // PCA extent
  const xs = d.pca.points.map((p) => p[0])
  const ys = d.pca.points.map((p) => p[1])
  const xr = [Math.min(...xs), Math.max(...xs)]
  const yr = [Math.min(...ys), Math.max(...ys)]
  const sx = (v: number) => 20 + ((v - xr[0]) / (xr[1] - xr[0])) * 460
  const sy = (v: number) => 300 - 20 - ((v - yr[0]) / (yr[1] - yr[0])) * 260

  return (
    <LabCard
      eyebrow="LAB 3.2b · 视觉词袋五步白盒"
      title="把一幅图像变成 200 维的“视觉单词”直方图，再交给 SVM"
      subtitle="上机 3 的 7 类场景数据。逐步查看：稠密网格上的 SIFT 局部特征 → K-Means 词典 → 每个局部特征被量化成哪个单词 → 直方图 → 线性 SVM 的真实测试结果。"
      accent="signal"
      toolbar={
        <div className="flex items-center gap-1.5">
          <Button size="sm" variant="ghost" icon={<ArrowLeft size={13} />} onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>
            上一步
          </Button>
          <Button size="sm" variant="primary" accent="signal" onClick={() => setStep((s) => Math.min(4, s + 1))} disabled={step === 4}>
            下一步 <ArrowRight size={13} />
          </Button>
        </div>
      }
      notes={
        <>
          dense SIFT：每隔 {d.step} 像素取一个 {P}×{P} 的块，用 OpenCV 计算 128 维 SIFT 描述符（对应讲义中 VLFeat 的 denseSIFT）。词典大小 K={d.K}、图像边长与 SVM 参数 C 都只在训练集上用 5 折交叉验证选定，测试集只用于最终报告。
        </>
      }
      source={`上机 3 · Bag-of-Visual-Words 数据集（训练 ${d.trainCount} / 测试 ${d.testCount}）`}
    >
      <ol className="mb-5 grid grid-cols-5 gap-1.5">
        {STEPS.map((s, i) => (
          <li key={s}>
            <button
              type="button"
              onClick={() => setStep(i)}
              className={`w-full rounded-[10px] border px-2 py-2 text-left transition-all ${i === step ? 'border-signal-line bg-signal-soft' : i < step ? 'border-line bg-white' : 'border-line-soft bg-[#fafafa]'}`}
            >
              <div className={`font-mono text-[10.5px] ${i <= step ? 'text-signal' : 'text-faint'}`}>STEP {i + 1}</div>
              <div className={`truncate text-[12.5px] ${i === step ? 'font-semibold text-ink' : 'text-ink-2'}`}>{s}</div>
            </button>
          </li>
        ))}
      </ol>

      {(step === 0 || step === 3) && (
        <div className="mb-3">
          <Segmented size="sm" value={ex} onChange={(v) => (setEx(v), setWord(null))} accent="signal" options={d.examples.map((x, i) => ({ value: i, label: `${x.zh}（测试样本）` }))} />
        </div>
      )}

      {step === 0 && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)]">
          <ImageOverlay src={e.src} w={e.w} h={e.h}>
            {e.points.map(([x, y], i) => (
              <g key={i}>
                {i % 37 === 5 && <rect x={x - P / 2} y={y - P / 2} width={P} height={P} fill="none" stroke="#fff" strokeOpacity={0.7} strokeWidth={0.8} />}
                <circle cx={x} cy={y} r={1.4} fill="#ea580c" />
              </g>
            ))}
          </ImageOverlay>
          <div className="space-y-3">
            <Stat label="局部特征数" value={e.points.length} sub={`${e.w}×${e.h} 图像，步长 ${d.step} px`} accent="signal" />
            <Stat label="每个特征的维度" value="128" sub="4×4 子块 × 8 方向（见第 2 章 SIFT）" />
            <div className="rounded-[12px] border border-line-soft bg-[#fcfcfb] p-3 text-[12.5px] leading-relaxed text-ink-2">
              与第 2 章检测关键点不同，dense SIFT 在<b>规则网格</b>上采样：不依赖检测器，覆盖整幅图像，更适合场景分类。白框示意部分 {P}×{P} 的采样块。
            </div>
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="grid gap-4 md:grid-cols-2">
          {[
            { t: '早期融合（特征级）', d: '把对同一图像提取的多种特征向量直接拼接成一个更长的向量，再统一训练分类器。', f: ['SIFT 直方图', 'HOG 直方图'], out: '拼接向量 → 一个 SVM' },
            { t: '后期融合（判别器级）', d: '每种特征各训练一个分类器，再把多个分类器的判别结果按不同权重融合。', f: ['SIFT → SVM₁', 'HOG → SVM₂'], out: 'w₁·f₁ + w₂·f₂' },
          ].map((x) => (
            <div key={x.t} className="rounded-[12px] border border-line-soft bg-[#fcfcfb] p-4">
              <div className="text-[14px] font-semibold text-ink">{x.t}</div>
              <p className="mt-1 text-[12.5px] leading-relaxed text-ink-2">{x.d}</p>
              <div className="mt-3 flex items-center gap-2">
                <div className="space-y-1.5">
                  {x.f.map((f) => (
                    <div key={f} className="rounded-md border border-line bg-white px-2.5 py-1 text-[12px] text-ink-2">
                      {f}
                    </div>
                  ))}
                </div>
                <ArrowRight size={16} className="text-faint" />
                <div className="rounded-md border border-signal-line bg-signal-soft px-2.5 py-1.5 text-[12px] font-medium text-signal-strong">{x.out}</div>
              </div>
            </div>
          ))}
          <div className="text-[12.5px] text-muted md:col-span-2">
            讲义指出：一种特征只能表示有限的图像特性——SIFT 偏重边角，HOG 偏重边缘。上机 3 中 SIFT+ORB 早期融合（拼接两个 50 维直方图）比单独 SIFT 的准确率略高（62.9% vs 61.9%）。本实验台以下步骤只用 dense SIFT。
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div>
            <div className="mb-1 text-[12.5px] font-medium text-ink-2">900 个训练描述符的二维 PCA 投影（颜色 = 所属视觉单词，叉号 = 200 个聚类中心）</div>
            <svg viewBox="0 0 500 300" className="w-full rounded-[10px] border border-line bg-white">
              {d.pca.points.map(([x, y], i) => (
                <circle key={i} cx={sx(x)} cy={sy(y)} r={2.3} fill={categorical(d.pca.labels[i])} opacity={word == null || d.pca.labels[i] === word ? 0.75 : 0.08} />
              ))}
              {d.pca.centers.map(([x, y], i) => (
                <g key={i} opacity={word == null || i === word ? 0.9 : 0.15} transform={`translate(${sx(x)},${sy(y)})`}>
                  <line x1={-3} x2={3} y1={-3} y2={3} stroke="#18181b" strokeWidth={1.2} />
                  <line x1={-3} x2={3} y1={3} y2={-3} stroke="#18181b" strokeWidth={1.2} />
                </g>
              ))}
            </svg>
            <div className="mt-1 text-[11.5px] text-muted">K-Means 在 128 维空间里聚类；投影到二维后簇会相互重叠，这是降维造成的，并非聚类错误。PCA 仅占总方差的一小部分。</div>
          </div>
          <div>
            <div className="mb-1 text-[12.5px] font-medium text-ink-2">最常用的 10 个视觉单词，每个单词随机取 8 个真实训练图像块</div>
            <div className="space-y-1">
              {d.atlas.words.map((w, r) => (
                <button key={w} type="button" onMouseEnter={() => setWord(w)} onMouseLeave={() => setWord(null)} className="flex w-full items-center gap-2 rounded-md px-1 hover:bg-[#f4f4f5]">
                  <span className="w-12 shrink-0 font-mono text-[11px]" style={{ color: categorical(w) }}>
                    #{w}
                  </span>
                  <span
                    className="block h-8 flex-1 rounded-[4px]"
                    style={{
                      backgroundImage: `url(${asset(d.atlas.src)})`,
                      backgroundSize: '100% auto',
                      backgroundPosition: `0 ${(r / (d.atlas.words.length - 1)) * 100}%`,
                      imageRendering: 'pixelated',
                      aspectRatio: '8 / 1',
                      maxWidth: 256,
                    }}
                  />
                </button>
              ))}
            </div>
            <div className="mt-2 text-[11.5px] text-muted">同一行的图像块被 K-Means 分到了同一个聚类中心——它们的局部梯度结构相似（如平坦天空、水平纹理、竖直边缘），这就是“视觉单词”。悬停一行可在左图中高亮。</div>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,520px)_minmax(0,1fr)]">
          <ImageOverlay src={e.src} w={e.w} h={e.h}>
            {e.points.map(([x, y], i) => (
              <rect key={i} x={x - d.step / 2} y={y - d.step / 2} width={d.step} height={d.step} fill={categorical(e.words[i])} opacity={word == null ? 0.45 : e.words[i] === word ? 0.9 : 0.05} />
            ))}
          </ImageOverlay>
          <div>
            <div className="mb-1 text-[12.5px] font-medium text-ink-2">词典直方图（{d.K} 个单词，L1 归一化）——悬停柱子在左图中定位该单词</div>
            <BarChart values={e.hist} height={120} color={(i) => categorical(i)} barGap={0.05} onHover={setWord} highlight={word} highlightColor="#18181b" />
            <div className="mt-3 text-[12px] text-muted">该图出现最多的 6 个单词：</div>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {topWords.map((w) => (
                <button key={w} type="button" onMouseEnter={() => setWord(w)} onMouseLeave={() => setWord(null)} className="rounded-md border px-2 py-0.5 font-mono text-[12px]" style={{ borderColor: categorical(w), color: categorical(w) }}>
                  #{w} · {(e.hist[w] * 100).toFixed(1)}%
                </button>
              ))}
            </div>
            <div className="mt-3 rounded-[12px] border border-line-soft bg-[#fcfcfb] p-3 text-[12.5px] leading-relaxed text-ink-2">
              每个局部特征都与词典比较，近似为最相似的词典项；统计各词典项出现次数，图像就变成了一个与图像大小无关的固定长度向量。
            </div>
          </div>
        </div>
      )}

      {step === 4 && (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div>
            <div className="mb-2 text-[13px] font-semibold text-ink">测试集混淆矩阵（行：真实，列：预测）</div>
            <Matrix data={d.confusion} rowLabels={d.zh} colLabels={d.zh.map((z) => z.slice(0, 2))} cell={34} color={(t, r, c) => (r === c ? `rgba(234,88,12,${0.1 + 0.85 * t})` : t > 0 ? `rgba(37,99,235,${0.08 + 0.6 * t})` : '#f8f8f7')} />
          </div>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <Stat label="dense SIFT + K=200 + 线性 SVM" value={(d.accuracy * 100).toFixed(1)} unit="%" accent="signal" sub={`${Math.round(d.accuracy * d.testCount)} / ${d.testCount} 测试图像`} />
              <Stat label="上机 3 结果（SIFT 关键点，K=50）" value={(d.labAccuracySIFT * 100).toFixed(1)} unit="%" sub="同一数据集与划分" />
            </div>
            <div className="space-y-1.5">
              {d.examples.map((x) => (
                <div key={x.cls} className="flex items-center gap-3 rounded-md border border-line-soft bg-white p-1.5">
                  <img src={asset(x.src)} className="h-10 w-14 rounded object-cover" alt="" />
                  <span className="text-[12.5px] text-ink-2">真实：{x.zh}</span>
                  <span className="ml-auto">{x.pred === x.cls ? <Badge accent="jade">预测正确</Badge> : <Badge accent="signal">预测为 {d.zh[d.classes.indexOf(x.pred)]}</Badge>}</span>
                </div>
              ))}
            </div>
            <div className="rounded-[12px] border border-line-soft bg-[#fcfcfb] p-3 text-[12.5px] leading-relaxed text-ink-2">
              SVM 在每两类之间寻找最大间隔超平面（这里用一对多的线性 SVM，并对直方图开平方做 Hellinger 映射）。从矩阵看，最严重的混淆是“室内住宅”被判成“办公室”（30 张中 21 张）——两者都是室内、都有家具与直线结构，而词袋丢掉了空间布局；其次是“城市”“海景”与“绿植”之间的混淆。
            </div>
          </div>
        </div>
      )}
    </LabCard>
  )
}
