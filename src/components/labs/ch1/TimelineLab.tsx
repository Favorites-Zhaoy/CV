import { useState } from 'react'
import { LabCard } from '@/components/common/LabCard'
import { Segmented } from '@/components/common/controls'

interface Milestone {
  year: number
  name: string
  note: string
}
interface Stage {
  key: string
  title: string
  span: [number, number]
  color: string
  paradigm: string
  points: string[]
  milestones: Milestone[]
}

/* chp1 p11–p17 */
const STAGES: Stage[] = [
  {
    key: 's1',
    title: '萌芽与早期探索',
    span: [1955, 1979],
    color: '#a1a1aa',
    paradigm: '简单的边缘检测、角点提取和几何推理，处理高度简化的场景',
    points: ['神经科学发现视觉系统分层处理，深刻影响了后来卷积神经网络的设计。', '“积木世界”被认为是计算机视觉作为独立方向的起点之一。'],
    milestones: [
      { year: 1959, name: 'Hubel & Wiesel', note: '猫视觉皮层：简单细胞对边缘、方向敏感，复杂细胞对更大范围模式敏感' },
      { year: 1963, name: '积木世界', note: 'Larry Roberts 在 MIT 博士论文中尝试从图像恢复三维方块结构' },
      { year: 1966, name: 'MIT 夏季视觉项目', note: 'Papert 希望一个夏天解决视觉问题——远没那么简单，却推动领域起步' },
    ],
  },
  {
    key: 's2',
    title: '理论奠基与几何视觉',
    span: [1980, 1992],
    color: '#2563eb',
    paradigm: '强调数学建模与几何关系，自底向上：先提取边缘、角点、深度，再组合成物体',
    points: ['Marr 视觉计算理论三层次：计算理论层、表示与算法层、硬件实现层。', '多视图几何、相机标定、立体视觉、光流成为核心。'],
    milestones: [
      { year: 1981, name: 'Horn–Schunck 光流', note: '提出光流计算模型' },
      { year: 1982, name: 'Marr《Vision》', note: '视觉处理的三个层次长期主导研究框架' },
      { year: 1987, name: 'Tsai 标定法', note: '推动三维测量走向实用（张正友标定法 1998）' },
      { year: 1988, name: 'Snake 主动轮廓', note: 'Kass 等提出，用于图像分割' },
    ],
  },
  {
    key: 's3',
    title: '统计学习与手工特征',
    span: [1993, 2011],
    color: '#059669',
    paradigm: '手工设计特征 + 浅层学习模型：有效，但依赖专家经验、泛化有限',
    points: ['纯几何方法在真实图像上不够鲁棒，开始引入统计学习、概率图模型与更丰富的特征。', '词袋模型 + SVM 成为图像分类主流；MRF / CRF 用于分割与立体匹配。'],
    milestones: [
      { year: 1998, name: 'LeNet-5', note: 'LeCun 在 MNIST 上实现 99% 以上的手写数字识别（第 3 章）' },
      { year: 1999, name: 'SIFT', note: 'Lowe 1999/2004：对尺度、旋转、光照具有一定不变性（第 2 章）' },
      { year: 2001, name: 'Viola-Jones', note: 'Haar + AdaBoost + 级联，首次实现实时人脸检测（第 5 章）' },
      { year: 2005, name: 'HOG + SVM', note: 'Dalal & Triggs 行人检测；PASCAL VOC 挑战赛开始（第 2、5 章）' },
      { year: 2008, name: 'DPM', note: '可变形部件模型（第 5 章）' },
    ],
  },
  {
    key: 's4',
    title: '深度学习革命',
    span: [2012, 2026],
    color: '#ea580c',
    paradigm: '端到端学习：大规模标注数据 + GPU 并行计算 + 网络结构改进',
    points: [
      '目标检测：R-CNN → Fast R-CNN → Faster R-CNN → YOLO → SSD；语义分割：FCN、U-Net、DeepLab。',
      '2020 年 ViT 把 Transformer 引入视觉；CLIP 连接视觉与语言；NeRF 与 3D Gaussian Splatting 推动三维视觉。',
    ],
    milestones: [
      { year: 2012, name: 'AlexNet', note: 'ILSVRC top-5 错误率 16.4%，远超第二名' },
      { year: 2014, name: 'VGG · GoogLeNet · GAN · R-CNN', note: '更深的网络、多尺度模块、生成模型、两阶段检测' },
      { year: 2015, name: 'ResNet · YOLO · FCN · U-Net', note: '残差连接、单阶段检测、全卷积分割' },
      { year: 2017, name: 'Mask R-CNN', note: '检测与实例分割一体化，RoIAlign' },
      { year: 2020, name: 'ViT · NeRF · RetinaFace', note: 'Transformer 进入视觉；神经辐射场' },
      { year: 2021, name: 'CLIP', note: '图文对比预训练，零样本分类' },
      { year: 2023, name: '3D Gaussian Splatting · SAM', note: '实时高质量新视角合成；可提示的通用分割' },
    ],
  },
]

const TRENDS = [
  ['从监督走向自监督与弱监督', '利用海量无标注图像和视频，减少人工标注'],
  ['多模态融合', '视觉与语言、语音、触觉结合：视觉问答、图文生成、具身智能'],
  ['生成式视觉', '扩散模型与视觉语言大模型推动 AIGC'],
  ['三维与动态场景理解', '从二维图像走向三维世界建模：自动驾驶、机器人、AR/VR'],
  ['实时性与轻量化', '部署到手机、嵌入式、无人机，追求低功耗、低延迟'],
  ['可解释性与安全性', '提高模型透明度、防范对抗攻击'],
]

const Y0 = 1955
const Y1 = 2026

export default function TimelineLab() {
  const [active, setActive] = useState('s3')
  const [hover, setHover] = useState<Milestone | null>(null)
  const [view, setView] = useState<'timeline' | 'compare'>('timeline')
  const stage = STAGES.find((s) => s.key === active)!
  const X = (y: number) => 4 + ((y - Y0) / (Y1 - Y0)) * 92

  return (
    <LabCard
      eyebrow="LAB 1.2 · 四阶段脉络"
      title="从“积木世界”到视觉大模型"
      subtitle="点击色带切换阶段，悬停圆点查看里程碑；与后续章节对应的方法已标出章号。"
      toolbar={
        <Segmented
          size="sm"
          value={view}
          onChange={setView}
          options={[
            { value: 'timeline', label: '时间轴' },
            { value: 'compare', label: '传统 vs 深度' },
          ]}
        />
      }
      notes="内容整理自第 1 章讲义 p11–p17、p53–p56。"
    >
      {view === 'timeline' ? (
        <div>
          <div className="relative h-[132px] select-none">
            {/* stage bands */}
            {STAGES.map((s) => (
              <button
                key={s.key}
                type="button"
                onClick={() => setActive(s.key)}
                className="absolute top-[56px] h-[22px] rounded-full transition-all"
                style={{
                  left: `${X(s.span[0])}%`,
                  width: `${X(s.span[1]) - X(s.span[0])}%`,
                  background: s.color,
                  opacity: s.key === active ? 1 : 0.28,
                  boxShadow: s.key === active ? `0 0 0 3px ${s.color}33` : undefined,
                }}
                title={s.title}
              >
                <span className="absolute inset-0 flex items-center justify-center truncate px-2 text-[11px] font-semibold text-white">{s.title}</span>
              </button>
            ))}
            {/* milestones */}
            {STAGES.flatMap((s) =>
              s.milestones.map((m, i) => (
                <button
                  key={`${s.key}-${m.year}`}
                  type="button"
                  className="absolute"
                  style={{ left: `${X(m.year)}%`, top: i % 2 ? 90 : 14 }}
                  onMouseEnter={() => setHover(m)}
                  onMouseLeave={() => setHover(null)}
                  onClick={() => setActive(s.key)}
                >
                  <span
                    className="absolute left-0 w-px bg-line"
                    style={{ top: i % 2 ? -12 : 10, height: 34 }}
                  />
                  <span
                    className="relative -left-[5px] block h-[10px] w-[10px] rounded-full border-2 border-white"
                    style={{ background: s.color, top: i % 2 ? -12 : 36, boxShadow: '0 0 0 1px rgba(0,0,0,.08)' }}
                  />
                  <span
                    className="absolute -translate-x-1/2 font-mono text-[10px] whitespace-nowrap text-muted"
                    style={{ top: i % 2 ? 2 : -2 }}
                  >
                    {m.year}
                  </span>
                </button>
              )),
            )}
            {/* axis ticks */}
            <div className="absolute inset-x-0 bottom-0 h-4">
              {[1960, 1970, 1980, 1990, 2000, 2010, 2020].map((y) => (
                <span key={y} className="absolute -translate-x-1/2 font-mono text-[10px] text-faint" style={{ left: `${X(y)}%` }}>
                  {y}
                </span>
              ))}
            </div>
          </div>
          <div className="mt-1 h-10 text-[12.5px]">
            {hover ? (
              <div className="animate-fade-up rounded-lg border border-line bg-white px-3 py-1.5 shadow-sm">
                <b className="text-ink">
                  {hover.year} · {hover.name}
                </b>
                <span className="text-muted"> — {hover.note}</span>
              </div>
            ) : (
              <div className="pt-2 text-faint">悬停圆点查看里程碑</div>
            )}
          </div>

          <div className="mt-2 grid gap-4 md:grid-cols-[1.2fr_1fr]">
            <div className="rounded-[12px] border p-4" style={{ borderColor: `${stage.color}55`, background: `${stage.color}0d` }}>
              <div className="eyebrow" style={{ color: stage.color }}>
                {stage.span[0] === 1955 ? '1950s' : stage.span[0]}—{stage.span[1] >= 2025 ? '至今' : stage.span[1]}
              </div>
              <div className="mt-1 text-[17px] font-semibold text-ink">{stage.title}</div>
              <div className="mt-2 text-[13px] text-ink-2">
                <b>范式：</b>
                {stage.paradigm}
              </div>
              <ul className="mt-2 space-y-1.5 text-[13px] text-ink-2">
                {stage.points.map((p) => (
                  <li key={p} className="flex gap-2">
                    <span className="mt-[8px] h-1 w-1 shrink-0 rounded-full bg-ink-2" />
                    {p}
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-[12px] border border-line-soft bg-[#fcfcfb] p-4">
              <div className="eyebrow text-faint">Trends · 发展趋势</div>
              <ol className="mt-2 space-y-1.5">
                {TRENDS.map(([t, d], i) => (
                  <li key={t} className="text-[12.5px] leading-snug">
                    <span className="mr-1.5 font-mono text-[11px] text-faint">{i + 1}</span>
                    <b className="text-ink">{t}</b>
                    <span className="text-muted"> · {d}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      ) : (
        <CompareTable />
      )}
    </LabCard>
  )
}

function CompareTable() {
  const rows = [
    ['硬件需求', '计算量有限，一般不需 GPU 并行', '大量矩阵运算，需要 GPU 并行'],
    ['数据规模', '适合小数据量，再增加数据难以提升性能', '高维参数，海量数据下获得高性能'],
    ['问题求解', '需要将问题逐层分解', '“端到端”的学习'],
    ['特征来源', '人工进行特征选择', '算法自动提取特征'],
    ['可解释性', '特征可解释性强', '特征可解释性弱'],
  ]
  const steps = ['分析问题', '定位任务', '数据清理', '特征提取', '特征选择', '模型训练', '推理、预测和识别']
  return (
    <div className="space-y-5">
      <div>
        <div className="mb-2 text-[12.5px] text-muted">传统视觉模型的流程——“思考：可否由算法自动完成？”（chp1 p53）</div>
        <div className="flex flex-wrap items-center gap-1.5">
          {steps.map((s, i) => (
            <span key={s} className="flex items-center gap-1.5">
              <span
                className={`rounded-md border px-2.5 py-1 text-[12.5px] ${
                  i >= 3 && i <= 4 ? 'border-signal-line bg-signal-soft text-signal-strong' : 'border-line bg-white text-ink-2'
                }`}
              >
                {s}
              </span>
              {i < steps.length - 1 && <span className="text-faint">→</span>}
            </span>
          ))}
        </div>
        <div className="mt-1.5 text-[12px] text-muted">橙色两步依赖专家经验；深度学习把它们并入端到端训练。</div>
      </div>
      <div className="overflow-hidden rounded-[12px] border border-line">
        <table className="w-full text-[13px]">
          <thead className="bg-[#f6f6f5] text-left">
            <tr>
              <th className="w-28 px-3 py-2 font-medium text-muted">维度</th>
              <th className="px-3 py-2 font-semibold text-cobalt">传统机器学习</th>
              <th className="px-3 py-2 font-semibold text-signal">深度学习</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r[0]} className="border-t border-line-soft">
                <td className="px-3 py-2 text-muted">{r[0]}</td>
                <td className="px-3 py-2 text-ink-2">{r[1]}</td>
                <td className="px-3 py-2 text-ink-2">{r[2]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
