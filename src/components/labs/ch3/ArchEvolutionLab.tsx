import { useState } from 'react'
import { LabCard } from '@/components/common/LabCard'
import { MathBlock } from '@/components/common/MathBlock'
import { Segmented, Slider } from '@/components/common/controls'
import { asset } from '@/lib/assets'

type BType = 'conv' | 'pool' | 'fc' | 'incep' | 'res' | 'attn' | 'embed'
interface Block {
  t: BType
  label: string
  n?: number
}
interface Arch {
  key: string
  name: string
  year: number
  depth: number
  params: number // millions
  top5: number | null
  top5Note?: string
  idea: string
  blocks: Block[]
}

const COLORS: Record<BType, string> = {
  conv: '#2563eb',
  pool: '#a1a1aa',
  fc: '#ea580c',
  incep: '#7c3aed',
  res: '#059669',
  attn: '#db2777',
  embed: '#0891b2',
}
const TNAME: Record<BType, string> = { conv: '卷积', pool: '池化', fc: '全连接', incep: 'Inception 模块', res: '残差块', attn: 'Transformer 编码器', embed: '图块嵌入' }

/* layer specs from the original papers; params / ILSVRC top-5 error as published */
const ARCHS: Arch[] = [
  {
    key: 'lenet',
    name: 'LeNet-5',
    year: 1998,
    depth: 5,
    params: 0.0617,
    top5: null,
    idea: '2 个卷积池化层 + 3 个全连接层，奠定“卷积 → 池化 → 全连接”的基本范式（本页参数量为本站训练的版本）。',
    blocks: [
      { t: 'conv', label: '5×5, 6' },
      { t: 'pool', label: 'avg 2×2' },
      { t: 'conv', label: '5×5, 16' },
      { t: 'pool', label: 'avg 2×2' },
      { t: 'fc', label: '120' },
      { t: 'fc', label: '84' },
      { t: 'fc', label: '10' },
    ],
  },
  {
    key: 'alexnet',
    name: 'AlexNet',
    year: 2012,
    depth: 8,
    params: 60,
    top5: 16.4,
    top5Note: '讲义数据',
    idea: '更大更深的 LeNet：输入 224，首层 11×11 卷积、步长 4；ReLU 缓解梯度消失，Dropout 与数据增强抑制过拟合，双 GPU 训练。',
    blocks: [
      { t: 'conv', label: '11×11, 96, /4' },
      { t: 'pool', label: 'max 3×3' },
      { t: 'conv', label: '5×5, 256' },
      { t: 'pool', label: 'max 3×3' },
      { t: 'conv', label: '3×3, 384' },
      { t: 'conv', label: '3×3, 384' },
      { t: 'conv', label: '3×3, 256' },
      { t: 'pool', label: 'max 3×3' },
      { t: 'fc', label: '4096' },
      { t: 'fc', label: '4096' },
      { t: 'fc', label: '1000' },
    ],
  },
  {
    key: 'vgg',
    name: 'VGG-16',
    year: 2014,
    depth: 16,
    params: 138,
    top5: 7.3,
    idea: '只用 3×3 小卷积核堆叠加深网络：两个 3×3 的感受野等于一个 5×5，参数更少、非线性更多。结构规整，但全连接层带来巨大参数量。',
    blocks: [
      { t: 'conv', label: '3×3, 64', n: 2 },
      { t: 'pool', label: 'max' },
      { t: 'conv', label: '3×3, 128', n: 2 },
      { t: 'pool', label: 'max' },
      { t: 'conv', label: '3×3, 256', n: 3 },
      { t: 'pool', label: 'max' },
      { t: 'conv', label: '3×3, 512', n: 3 },
      { t: 'pool', label: 'max' },
      { t: 'conv', label: '3×3, 512', n: 3 },
      { t: 'pool', label: 'max' },
      { t: 'fc', label: '4096' },
      { t: 'fc', label: '4096' },
      { t: 'fc', label: '1000' },
    ],
  },
  {
    key: 'googlenet',
    name: 'GoogLeNet',
    year: 2014,
    depth: 22,
    params: 6.8,
    top5: 6.67,
    idea: 'Inception 模块并行使用 1×1、3×3、5×5 卷积与池化捕获多尺度特征；用 1×1 卷积先降维，去掉全连接层、改用全局平均池化，参数量只有 AlexNet 的约 1/9。',
    blocks: [
      { t: 'conv', label: '7×7, 64, /2' },
      { t: 'pool', label: 'max' },
      { t: 'conv', label: '1×1 + 3×3' },
      { t: 'pool', label: 'max' },
      { t: 'incep', label: '3a–3b', n: 2 },
      { t: 'pool', label: 'max' },
      { t: 'incep', label: '4a–4e', n: 5 },
      { t: 'pool', label: 'max' },
      { t: 'incep', label: '5a–5b', n: 2 },
      { t: 'pool', label: 'global avg' },
      { t: 'fc', label: '1000' },
    ],
  },
  {
    key: 'resnet',
    name: 'ResNet-152',
    year: 2015,
    depth: 152,
    params: 60.2,
    top5: 3.57,
    top5Note: '集成模型',
    idea: '残差连接 y = F(x) + x：网络只需学习残差，梯度可以沿恒等捷径直接回传，使上百层的网络得以训练。至今仍是最常用的骨干网络。',
    blocks: [
      { t: 'conv', label: '7×7, 64, /2' },
      { t: 'pool', label: 'max' },
      { t: 'res', label: 'bottleneck 256', n: 3 },
      { t: 'res', label: 'bottleneck 512', n: 8 },
      { t: 'res', label: 'bottleneck 1024', n: 36 },
      { t: 'res', label: 'bottleneck 2048', n: 3 },
      { t: 'pool', label: 'global avg' },
      { t: 'fc', label: '1000' },
    ],
  },
  {
    key: 'vit',
    name: 'ViT-B/16',
    year: 2020,
    depth: 12,
    params: 86,
    top5: null,
    idea: '把图像切成 16×16 的图块当作“单词”，线性嵌入后加位置编码，送入 Transformer 编码器，用自注意力建模全局依赖；需要大规模预训练数据。',
    blocks: [
      { t: 'embed', label: '16×16 patch → 768' },
      { t: 'attn', label: 'MSA + MLP', n: 12 },
      { t: 'fc', label: 'MLP head' },
    ],
  },
]

function BlockRow({ a }: { a: Arch }) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      <span className="mr-1 rounded bg-[#f4f4f5] px-1.5 py-1 font-mono text-[10.5px] text-muted">input</span>
      {a.blocks.map((b, i) => (
        <span
          key={i}
          className="relative rounded-[6px] px-2 py-1.5 text-[11px] font-medium whitespace-nowrap text-white"
          style={{ background: COLORS[b.t], opacity: b.t === 'pool' ? 0.85 : 1 }}
          title={TNAME[b.t]}
        >
          {b.label}
          {b.n && b.n > 1 && <span className="ml-1 rounded bg-white/25 px-1 font-mono text-[10px]">×{b.n}</span>}
        </span>
      ))}
    </div>
  )
}

function InceptionCalc() {
  const [red, setRed] = useState(16)
  const direct = 28 * 28 * 32 * 5 * 5 * 192
  const withRed = 28 * 28 * red * 192 + 28 * 28 * 32 * 5 * 5 * red
  return (
    <div className="space-y-2">
      <div className="text-[12.5px] text-ink-2">输入 28×28×192，用 32 个 5×5 卷积核得到 28×28×32 的输出：</div>
      <Slider label="1×1 降维后的通道数" value={red} min={4} max={96} step={4} onChange={setRed} accent="signal" />
      <MathBlock tex={`\\underbrace{28^2\\cdot 32\\cdot 5^2\\cdot 192}_{\\text{直接 }5\\times5}=${(direct / 1e6).toFixed(1)}\\text{M}\\quad\\text{vs}\\quad \\underbrace{28^2\\cdot ${red}\\cdot192}_{1\\times1}+\\underbrace{28^2\\cdot32\\cdot5^2\\cdot ${red}}_{5\\times5}=${(withRed / 1e6).toFixed(1)}\\text{M}`} />
      <div className="text-[12px] text-muted">乘加次数降为原来的 {((withRed / direct) * 100).toFixed(1)}%。</div>
    </div>
  )
}

function PatchDemo() {
  const [p, setP] = useState(16)
  const S = 224
  const n = S / p
  return (
    <div className="flex flex-wrap items-start gap-4">
      <div className="relative" style={{ width: 224, height: 224 }}>
        <img src={asset('assets/ch3/granularity/cat-n03028079.jpg')} className="h-full w-full rounded-md object-cover" alt="" />
        <svg viewBox={`0 0 ${S} ${S}`} className="absolute inset-0 h-full w-full">
          {Array.from({ length: n + 1 }, (_, i) => (
            <g key={i} stroke="#fff" strokeWidth={0.8}>
              <line x1={i * p} x2={i * p} y1={0} y2={S} />
              <line y1={i * p} y2={i * p} x1={0} x2={S} />
            </g>
          ))}
        </svg>
      </div>
      <div className="min-w-[200px] flex-1 space-y-2">
        <Slider label="图块边长 P" value={p} min={8} max={56} step={8} onChange={setP} format={(v) => `${v} px`} accent="signal" />
        <MathBlock tex={`N=\\left(\\frac{224}{${p}}\\right)^2=${n * n}\\ \\text{个图块（token）}`} />
        <div className="text-[12px] leading-relaxed text-muted">
          每个图块展平为 {p}×{p}×3 = {p * p * 3} 维，线性投影为 768 维向量，再加上 [CLS] 与位置编码。自注意力的计算量随 token 数平方增长：P=16 时为 {(196 + 1) ** 2} 对。
        </div>
      </div>
    </div>
  )
}

export default function ArchEvolutionLab() {
  const [sel, setSel] = useState('resnet')
  const [metric, setMetric] = useState<'params' | 'depth' | 'top5'>('params')
  const a = ARCHS.find((x) => x.key === sel)!
  const vals = ARCHS.map((x) => (metric === 'params' ? x.params : metric === 'depth' ? x.depth : x.top5 ?? 0))
  const maxLog = Math.log10(200)
  return (
    <LabCard
      eyebrow="LAB 3.4b · 架构积木"
      title="LeNet → AlexNet → VGG → GoogLeNet → ResNet → ViT"
      subtitle="点击一个网络查看它的积木式结构与关键思想；右侧对比参数量、深度与 ILSVRC top-5 错误率。"
      accent="signal"
      notes="结构按各原始论文绘制（同类连续层合并显示为 ×n）。参数量与 top-5 错误率为论文 / 竞赛公布值：AlexNet 采用讲义给出的 16.4%，ResNet-152 的 3.57% 为集成模型结果；ViT 未参加 ILSVRC。"
    >
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="space-y-2">
          {ARCHS.map((x) => (
            <button
              key={x.key}
              type="button"
              onClick={() => setSel(x.key)}
              className={`block w-full rounded-[12px] border p-3 text-left transition-all ${x.key === sel ? 'border-signal-line bg-signal-soft/60 shadow-sm' : 'border-line-soft bg-white hover:border-line'}`}
            >
              <div className="mb-2 flex items-baseline gap-2">
                <span className="font-semibold text-ink">{x.name}</span>
                <span className="font-mono text-[11px] text-faint">{x.year}</span>
                <span className="ml-auto font-mono text-[11px] text-muted">
                  {x.depth} 层 · {x.params < 1 ? `${(x.params * 1000).toFixed(0)}K` : `${x.params}M`} 参数
                </span>
              </div>
              <BlockRow a={x} />
            </button>
          ))}
          <div className="flex flex-wrap gap-3 pt-1 text-[11.5px] text-muted">
            {(Object.keys(COLORS) as BType[]).map((t) => (
              <span key={t} className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm" style={{ background: COLORS[t] }} />
                {TNAME[t]}
              </span>
            ))}
          </div>
        </div>
        <div className="space-y-4">
          <div className="rounded-[12px] border border-line-soft bg-[#fcfcfb] p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[12.5px] font-semibold text-ink">横向对比</span>
              <Segmented
                size="sm"
                value={metric}
                onChange={setMetric}
                accent="signal"
                options={[
                  { value: 'params', label: '参数量' },
                  { value: 'depth', label: '深度' },
                  { value: 'top5', label: 'top-5 错误' },
                ]}
              />
            </div>
            <div className="space-y-1.5">
              {ARCHS.map((x, i) => {
                const v = vals[i]
                const w = metric === 'params' ? (Math.log10(Math.max(0.01, v) * 100) / (maxLog + 2)) * 100 : metric === 'depth' ? (v / 152) * 100 : (v / 17) * 100
                return (
                  <div key={x.key} className="grid grid-cols-[84px_minmax(0,1fr)_64px] items-center gap-2 text-[12px]">
                    <span className={x.key === sel ? 'font-semibold text-ink' : 'text-muted'}>{x.name}</span>
                    <div className="h-3.5 rounded-full bg-[#f1f1f0]">
                      {(metric !== 'top5' || x.top5) && <div className="h-full rounded-full transition-all duration-300" style={{ width: `${Math.max(2, w)}%`, background: x.key === sel ? '#ea580c' : '#93c5fd' }} />}
                    </div>
                    <span className="text-right font-mono text-ink-2">{metric === 'params' ? (v < 1 ? `${(v * 1000).toFixed(0)}K` : `${v}M`) : metric === 'depth' ? v : x.top5 ? `${v}%` : '—'}</span>
                  </div>
                )
              })}
            </div>
            {metric === 'params' && <div className="mt-1 text-[11px] text-faint">参数量为对数刻度</div>}
          </div>
          <div className="rounded-[12px] border border-signal-line bg-white p-3">
            <div className="eyebrow text-signal">
              {a.name} · {a.year}
            </div>
            <p className="mt-1 text-[13px] leading-relaxed text-ink-2">{a.idea}</p>
            {a.key === 'googlenet' && (
              <div className="mt-3 border-t border-line-soft pt-3">
                <InceptionCalc />
              </div>
            )}
            {a.key === 'resnet' && (
              <div className="mt-3 border-t border-line-soft pt-3">
                <svg viewBox="0 0 360 110" className="w-full">
                  <defs>
                    <marker id="ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                      <path d="M0,0L10,5L0,10z" fill="#3f3f46" />
                    </marker>
                  </defs>
                  <text x={8} y={62} fontSize={13} fontFamily="var(--font-mono)">x</text>
                  <line x1={22} y1={58} x2={60} y2={58} stroke="#3f3f46" markerEnd="url(#ar)" />
                  <rect x={62} y={42} width={70} height={32} rx={6} fill="#059669" />
                  <text x={97} y={62} fontSize={11} fill="#fff" textAnchor="middle">权重层</text>
                  <line x1={132} y1={58} x2={160} y2={58} stroke="#3f3f46" markerEnd="url(#ar)" />
                  <rect x={162} y={42} width={70} height={32} rx={6} fill="#059669" />
                  <text x={197} y={62} fontSize={11} fill="#fff" textAnchor="middle">权重层</text>
                  <line x1={232} y1={58} x2={268} y2={58} stroke="#3f3f46" markerEnd="url(#ar)" />
                  <circle cx={282} cy={58} r={13} fill="#fff" stroke="#3f3f46" />
                  <text x={282} y={63} fontSize={15} textAnchor="middle">+</text>
                  <line x1={295} y1={58} x2={335} y2={58} stroke="#3f3f46" markerEnd="url(#ar)" />
                  <text x={340} y={62} fontSize={12} fontFamily="var(--font-mono)">y</text>
                  <path d="M40,58 C40,10 282,10 282,44" fill="none" stroke="#ea580c" strokeWidth={2} markerEnd="url(#ar)" />
                  <text x={160} y={18} fontSize={11} fill="#ea580c" textAnchor="middle">恒等捷径 x</text>
                  <text x={147} y={98} fontSize={11} fill="#71717a" textAnchor="middle">F(x)：只需拟合残差</text>
                </svg>
              </div>
            )}
            {a.key === 'vit' && (
              <div className="mt-3 border-t border-line-soft pt-3">
                <PatchDemo />
              </div>
            )}
          </div>
        </div>
      </div>
    </LabCard>
  )
}
