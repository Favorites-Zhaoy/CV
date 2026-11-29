import { ArrowRight, Boxes, Building2, Car, Clapperboard, Cpu, Factory, HeartPulse, Microscope, Plane, ShieldCheck, ShoppingBag, Trophy } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { LazyLab } from '@/components/common/LazyLab'
import { CHAPTERS, HALL_IDS, PREVIEWS } from '@/data/chapters'
import { DATASETS, FEATURED } from '@/data/datasets'
import { asset } from '@/lib/assets'
import { useJson } from '@/lib/hooks'

/* ------------------------------------------------------------------ hero visual */
interface VocSample {
  id: string
  src: string
  cls: string
  w: number
  h: number
  objects: { name: string; box: number[] }[]
}

const QUESTIONS = [
  { ch: 'Ch.3', q: '图中有什么？', task: '图像分类', color: '#ea580c' },
  { ch: 'Ch.4', q: '每个像素属于什么？', task: '语义分割', color: '#059669' },
  { ch: 'Ch.5', q: '它们分别在哪里？', task: '目标检测', color: '#2563eb' },
  { ch: 'Ch.6', q: '这个人是谁？', task: '识别技术', color: '#7c3aed' },
]

function HeroVisual() {
  const ds = useJson<{ voc: { samples: VocSample[] } }>('assets/datasets/datasets.json')
  const [k, setK] = useState(0)
  const [paused, setPaused] = useState(false)
  useEffect(() => {
    if (paused) return
    const t = setInterval(() => setK((v) => (v + 1) % QUESTIONS.length), 3200)
    return () => clearInterval(t)
  }, [paused])
  const s = ds.data?.voc.samples.find((x) => x.id === '2007_000129')
  const counts = s ? Object.entries(s.objects.reduce<Record<string, number>>((m, o) => ((m[o.name] = (m[o.name] ?? 0) + 1), m), {})) : []

  return (
    <div className="card overflow-hidden" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="grid grid-cols-4 border-b border-line-soft">
        {QUESTIONS.map((q, i) => (
          <button
            key={q.ch}
            type="button"
            onClick={() => setK(i)}
            className={`relative px-2 py-2.5 text-left transition-colors ${i === k ? 'bg-white' : 'bg-[#fafafa] hover:bg-white'}`}
          >
            <div className="font-mono text-[10.5px]" style={{ color: q.color }}>
              {q.ch}
            </div>
            <div className={`truncate text-[12.5px] ${i === k ? 'font-semibold text-ink' : 'text-muted'}`}>{q.task}</div>
            {i === k && <span className="absolute inset-x-0 bottom-0 h-[2px]" style={{ background: q.color }} />}
          </button>
        ))}
      </div>
      <div className="grid gap-0 sm:grid-cols-[1fr_200px]">
        <div className="relative aspect-[4/5] bg-[#f4f4f5] sm:aspect-auto sm:h-[400px]">
          {s && k < 3 && (
            <svg viewBox={`0 0 ${s.w} ${s.h}`} className="absolute inset-0 h-full w-full" preserveAspectRatio="xMidYMid meet">
              <image href={asset(s.src)} width={s.w} height={s.h} />
              {k === 1 && <image href={asset(s.cls)} width={s.w} height={s.h} opacity={0.9} style={{ mixBlendMode: 'screen' }} />}
              {k === 2 &&
                s.objects.map((o, i) => (
                  <g key={i}>
                    <rect
                      x={o.box[0]}
                      y={o.box[1]}
                      width={o.box[2] - o.box[0]}
                      height={o.box[3] - o.box[1]}
                      fill="none"
                      stroke={o.name === 'person' ? '#2563eb' : '#ea580c'}
                      strokeWidth={3}
                      rx={3}
                    />
                    <rect x={o.box[0]} y={o.box[1] - 17} width={o.name.length * 8 + 10} height={17} fill={o.name === 'person' ? '#2563eb' : '#ea580c'} rx={3} />
                    <text x={o.box[0] + 5} y={o.box[1] - 5} fontSize={12} fill="#fff" fontFamily="var(--font-mono)">
                      {o.name}
                    </text>
                  </g>
                ))}
            </svg>
          )}
          {k === 3 && (
            <div className="absolute inset-0 grid grid-cols-2 gap-2 p-4">
              {['assets/ch3/granularity/lfw-Colin_Powell_0008.jpg', 'assets/ch3/granularity/lfw-Colin_Powell_0019.jpg'].map((p) => (
                <img key={p} src={asset(p)} className="h-full w-full rounded-lg object-cover" alt="" />
              ))}
            </div>
          )}
        </div>
        <div className="flex flex-col justify-between border-t border-line-soft p-4 sm:border-t-0 sm:border-l">
          <div key={k} className="animate-fade-up">
            <div className="eyebrow" style={{ color: QUESTIONS[k].color }}>
              {QUESTIONS[k].ch} · {QUESTIONS[k].task}
            </div>
            <div className="mt-1.5 text-[18px] font-semibold text-ink">{QUESTIONS[k].q}</div>
            <div className="mt-3 text-[12.5px] leading-relaxed text-ink-2">
              {k === 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {counts.map(([n, c]) => (
                    <span key={n} className="rounded-full border border-signal-line bg-signal-soft px-2 py-0.5 font-mono text-[12px] text-signal-strong">
                      {n} ×{c}
                    </span>
                  ))}
                </div>
              )}
              {k === 1 && <>每个像素被染成所属类别的颜色——VOC 官方 SegmentationClass 真值。</>}
              {k === 2 && <>{s?.objects.length ?? 0} 个包围盒 ⟨类别, 位置⟩——VOC 官方 XML 标注。</>}
              {k === 3 && <>两张不同场合的照片，同一个人：Colin Powell（LFW 实例级标注）。</>}
            </div>
          </div>
          <div className="mt-4 font-mono text-[10.5px] leading-relaxed text-faint">
            {k < 3 ? 'PASCAL VOC 2012 · 2007_000129' : 'LFW · Colin_Powell_0008 / 0019'}
          </div>
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ pieces */
function SectionTitle({ no, title, en, lead }: { no: string; title: string; en: string; lead?: string }) {
  return (
    <div className="mb-6 grid gap-3 md:grid-cols-[auto_1fr] md:items-end">
      <div className="font-mono text-[34px] leading-none font-semibold text-cobalt">{no}</div>
      <div>
        <div className="eyebrow text-faint">{en}</div>
        <h2 className="mt-1 text-[23px] font-semibold tracking-[-0.01em] text-ink">{title}</h2>
        {lead && <p className="mt-1 max-w-3xl text-[14px] text-ink-2">{lead}</p>}
      </div>
    </div>
  )
}

const APPS = [
  { icon: Plane, name: '航空航天和军事' },
  { icon: HeartPulse, name: '医学影像' },
  { icon: Factory, name: '工业智能制造' },
  { icon: ShieldCheck, name: '安防与智慧城市' },
  { icon: Car, name: '智能交通与自动驾驶' },
  { icon: Trophy, name: '体育' },
  { icon: Clapperboard, name: '娱乐与内容生成' },
  { icon: ShoppingBag, name: '商业' },
  { icon: Building2, name: '公众服务' },
]

const HALL_ICON: Record<string, string> = { ch2: '像素 · 成像 · 特征 · 卷积', ch3: '词袋 · LeNet · CNN 演进', ch4: '聚类 · 边缘 · 区域 · FCN', ch5: 'IoU · 滑窗 · R-CNN · YOLO', ch6: '指纹 · 虹膜 · 人脸' }

export default function OverviewPage() {
  const halls = HALL_IDS.map((id) => CHAPTERS.find((c) => c.id === id)!)
  return (
    <div>
      {/* ------------------------------------------------------------ hero */}
      <section className="grid-paper border-b border-line bg-white">
        <div className="mx-auto grid max-w-[1320px] gap-10 px-4 pt-14 pb-14 sm:px-6 lg:grid-cols-[1fr_1.05fr] lg:pt-20">
          <div className="animate-fade-up self-center">
            <div className="eyebrow text-cobalt">Computer Vision · Interactive Atlas</div>
            <h1 className="mt-4 text-[40px] leading-[1.08] font-semibold tracking-[-0.025em] text-ink sm:text-[54px]">
              从像素到
              <br />
              <span className="text-cobalt">“看懂”</span>世界
            </h1>
            <p className="mt-5 max-w-xl text-[16px] leading-relaxed text-ink-2">
              计算机视觉研究如何利用计算机对数字图像或视频进行自动分析，以获取对视觉世界的<b>语义理解</b>和<b>三维结构信息</b>。
              本图鉴依据课程第 1–6 章讲义与上机实验编写：每一个知识点都配有可以单步运行的白盒实验台，每一张样本都来自公开的真实数据集。
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link to="/chapter/ch2" className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-ink px-4 text-[14px] font-medium text-white shadow-sm transition-transform hover:-translate-y-0.5">
                从第 2 章开始 <ArrowRight size={16} />
              </Link>
              <Link to="/datasets" className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-line bg-white px-4 text-[14px] font-medium text-ink-2 hover:text-ink">
                <Microscope size={16} /> 数据集显微镜
              </Link>
            </div>
            <dl className="mt-9 grid max-w-lg grid-cols-3 gap-4">
              {[
                ['5', '章节展厅'],
                [String(CHAPTERS.reduce((n, c) => n + c.sections.reduce((m, s) => m + s.labs.length, 0), 0) + 2), '白盒实验台'],
                [String(Object.keys(DATASETS).length), '真实数据集'],
              ].map(([v, k]) => (
                <div key={k} className="border-l-2 border-line pl-3">
                  <dt className="font-mono text-[26px] font-semibold text-ink">{v}</dt>
                  <dd className="text-[12.5px] text-muted">{k}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="animate-fade-up [animation-delay:120ms]">
            <HeroVisual />
            <p className="mt-2 text-center text-[12px] text-muted">同一张图，不同的问题——对应第 3 至 6 章的四类核心任务</p>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1320px] px-4 sm:px-6">
        {/* ---------------------------------------------------------- 1.1 / 1.5 */}
        <section className="py-14">
          <SectionTitle no="1.1" en="Definition & Difficulty" title="计算机视觉的定义与特点" lead="输入是图像或视频，要回答：有什么物体、在什么地方、物体之间有什么关系。难点在于 RGB 图像易受环境影响，又不具备三维深度信息；很多问题本身还很主观（表情、美观）。" />
          <LazyLab name="ch1-pixels" minHeight={520} />
        </section>

        {/* ---------------------------------------------------------- 1.2 */}
        <section className="border-t border-line-soft py-14">
          <SectionTitle no="1.2" en="History" title="计算机视觉的发展历史" lead="从早期几何建模和二维图像分析，经过手工特征与统计学习的长期积累，在深度学习时代实现质的飞跃；正在从“理解图像”走向“理解三维世界”，从“感知”走向“生成与交互”。" />
          <LazyLab name="ch1-timeline" minHeight={420} />
        </section>

        {/* ---------------------------------------------------------- 1.3 halls */}
        <section className="border-t border-line-soft py-14">
          <SectionTitle no="1.3" en="Research Content · Exhibition Halls" title="主要研究内容与展厅入口" lead="图像分类、图像分割、物体检测、识别技术、运动物体跟踪、多目视觉、视觉问答——第 2 至 6 章已建成展厅，第 7 至 9 章为预告。" />
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {halls.map((c) => {
              const labs = c.sections.reduce((n, s) => n + s.labs.length, 0)
              const accent = { cobalt: '#2563eb', signal: '#ea580c', jade: '#059669' }[c.accent]
              return (
                <Link key={c.id} to={`/chapter/${c.id}`} className="group card relative overflow-hidden p-5 transition-all hover:-translate-y-0.5 hover:shadow-[var(--shadow-lift)]">
                  <span className="absolute inset-x-0 top-0 h-[3px]" style={{ background: accent }} />
                  <div className="flex items-start justify-between">
                    <div className="font-mono text-[12px] font-semibold" style={{ color: accent }}>
                      CH.{String(c.no).padStart(2, '0')}
                    </div>
                    <ArrowRight size={16} className="text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-ink" />
                  </div>
                  <div className="mt-2 text-[20px] font-semibold text-ink">{c.title}</div>
                  <div className="text-[12px] text-muted">{c.en}</div>
                  <p className="mt-2 text-[13px] leading-relaxed text-ink-2">{c.tagline}</p>
                  <div className="mt-4 flex items-center justify-between border-t border-line-soft pt-3 text-[12px] text-muted">
                    <span>{HALL_ICON[c.id]}</span>
                    <span className="font-mono">
                      {c.sections.length} 节 · {labs} 台
                    </span>
                  </div>
                </Link>
              )
            })}
            <Link to="/datasets" className="group card relative overflow-hidden bg-ink p-5 text-white transition-all hover:-translate-y-0.5">
              <div className="font-mono text-[12px] font-semibold text-[#93c5fd]">DATA</div>
              <div className="mt-2 text-[20px] font-semibold">数据集显微镜</div>
              <div className="text-[12px] text-white/60">Dataset Microscope</div>
              <p className="mt-2 text-[13px] leading-relaxed text-white/80">图像级 → 框级 → 像素级 → 实例 / 关键点级：在 8 个经典数据集上比较标注粒度。</p>
              <div className="mt-4 flex flex-wrap gap-1.5 border-t border-white/15 pt-3">
                {FEATURED.map((d) => (
                  <span key={d} className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10.5px] text-white/80">
                    {DATASETS[d].name}
                  </span>
                ))}
              </div>
            </Link>
          </div>
        </section>

        {/* ---------------------------------------------------------- 1.4 apps */}
        <section className="border-t border-line-soft py-14">
          <SectionTitle no="1.4" en="Applications" title="计算机视觉的主要应用" />
          <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
            <div className="grid grid-cols-3 gap-2.5">
              {APPS.map(({ icon: I, name }) => (
                <div key={name} className="card flex flex-col items-start gap-2 p-3.5">
                  <I size={18} className="text-cobalt" />
                  <span className="text-[13px] font-medium text-ink-2">{name}</span>
                </div>
              ))}
            </div>
            <div className="grid gap-3">
              <div className="card p-4">
                <div className="flex items-center gap-2 font-semibold text-ink">
                  <Cpu size={16} className="text-signal" /> 工业智能制造：高精度、高鲁棒、可量产
                </div>
                <p className="mt-1.5 text-[13px] leading-relaxed text-ink-2">
                  落地最早、场景最成熟：视觉测量（长度、角度、体积）、缺陷检测、定位与分拣、产线监控。容错率极低、需求碎片化，常以嵌入式边缘计算部署。
                </p>
              </div>
              <div className="card p-4">
                <div className="flex items-center gap-2 font-semibold text-ink">
                  <Car size={16} className="text-signal" /> 智能交通与自动驾驶：毫秒级推理
                </div>
                <p className="mt-1.5 text-[13px] leading-relaxed text-ink-2">
                  辅助驾驶、路侧智能交通管理。难点：雨雪雾与逆光等极端天气、夜间弱光、高速行驶下多目标的实时推理（第 5 章的滑窗车辆检测即来自这一场景）。
                </p>
              </div>
              <div className="card p-4">
                <div className="flex items-center gap-2 font-semibold text-ink">
                  <Boxes size={16} className="text-signal" /> 安防与智慧城市：生物特征与行为分析
                </div>
                <p className="mt-1.5 text-[13px] leading-relaxed text-ink-2">
                  人脸、虹膜等生物特征识别（第 6 章），电子围栏、入侵检测、目标跟踪、遗留 / 移走物体检测。
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ---------------------------------------------------------- previews */}
        <section className="border-t border-line-soft py-14">
          <SectionTitle no="7–9" en="Coming Next" title="后续章节预告" />
          <div className="grid gap-4 md:grid-cols-3">
            {PREVIEWS.map((p) => (
              <div key={p.no} className="rounded-[14px] border border-dashed border-[#d4d4d8] bg-white/60 p-5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[12px] font-semibold text-faint">CH.{String(p.no).padStart(2, '0')}</span>
                  <span className="rounded-full bg-[#f4f4f5] px-2 py-0.5 text-[11px] text-muted">预告</span>
                </div>
                <div className="mt-2 text-[18px] font-semibold text-ink">{p.title}</div>
                <div className="text-[12px] text-muted">{p.en}</div>
                <p className="mt-2 text-[13px] leading-relaxed text-ink-2">{p.blurb}</p>
                <ul className="mt-3 space-y-1 text-[12.5px] text-muted">
                  {p.topics.map((t) => (
                    <li key={t} className="flex items-center gap-2">
                      <span className="h-1 w-1 rounded-full bg-faint" />
                      {t}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}
