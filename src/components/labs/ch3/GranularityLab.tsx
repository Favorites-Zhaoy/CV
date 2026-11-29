import { useState } from 'react'
import { Loading } from '@/components/common/Figure'
import { LabCard } from '@/components/common/LabCard'
import { asset } from '@/lib/assets'
import { useJson } from '@/lib/hooks'

interface Item {
  src: string
  label: string
  ref: string
}
type G = Record<'category' | 'subcategory' | 'instance', Item[]>

const LEVELS = [
  {
    key: 'category' as const,
    title: '类别级',
    en: 'Category',
    q: '这是什么东西？',
    desc: '类间差别大、类内差别相对小。PASCAL VOC 20 类、ImageNet 1000 类都属此类。',
    gap: 0.9,
    color: '#2563eb',
  },
  {
    key: 'subcategory' as const,
    title: '子类别级（细粒度）',
    en: 'Fine-grained',
    q: '它是哪一个品种？',
    desc: '标签都从属于同一个更大的类别（这里都是猫），类间差别更小：英短与俄蓝都是灰猫，埃及猫与孟加拉猫都有斑点。',
    gap: 0.45,
    color: '#ea580c',
  },
  {
    key: 'instance' as const,
    title: '实例级',
    en: 'Instance',
    q: '这是哪一个人？',
    desc: '对物理世界中的个体分类，如人脸识别门禁打卡：同一人的两张照片要归为一类，不同人哪怕很像也要分开。',
    gap: 0.18,
    color: '#7c3aed',
  },
]

export default function GranularityLab() {
  const g = useJson<G>('assets/ch3/granularity/granularity.json')
  const [hover, setHover] = useState<Item | null>(null)
  return (
    <LabCard
      eyebrow="LAB 3.1 · 分类粒度阶梯"
      title="类别级 → 子类别级 → 实例级：类间差异越来越小"
      subtitle="三组真实样本分别来自三个数据集。悬停图片查看其原始文件编号。"
      notes="竖条长度示意“类间差异”的相对大小（定性示意，非测量值）。"
      source="ImageNet（Imagenette）· Oxford-IIIT Pet · LFW"
    >
      {!g.data ? (
        <Loading height={300} />
      ) : (
        <div className="space-y-4">
          {LEVELS.map((L, li) => (
            <div key={L.key} className="grid gap-4 rounded-[12px] border border-line-soft bg-[#fcfcfb] p-3 md:grid-cols-[220px_minmax(0,1fr)]">
              <div className="flex gap-3">
                <div className="flex w-2 flex-col justify-end rounded-full bg-[#ececec]">
                  <div className="rounded-full" style={{ height: `${L.gap * 100}%`, background: L.color }} />
                </div>
                <div>
                  <div className="font-mono text-[11px]" style={{ color: L.color }}>
                    {String(li + 1).padStart(2, '0')} · {L.en}
                  </div>
                  <div className="text-[16px] font-semibold text-ink">{L.title}</div>
                  <div className="mt-0.5 text-[13px] text-ink-2">“{L.q}”</div>
                  <p className="mt-1.5 text-[12px] leading-relaxed text-muted">{L.desc}</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {g.data![L.key].map((it) => (
                  <figure key={it.src} onMouseEnter={() => setHover(it)} onMouseLeave={() => setHover(null)} className="group relative overflow-hidden rounded-[10px] border border-line bg-white">
                    <img src={asset(it.src)} alt={it.label} className="aspect-[4/3] w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
                    <figcaption className="px-2 py-1.5 text-[12px] font-medium text-ink-2">{it.label}</figcaption>
                  </figure>
                ))}
              </div>
            </div>
          ))}
          <div className="h-5 font-mono text-[11px] text-faint">{hover ? hover.ref : ' '}</div>
        </div>
      )}
    </LabCard>
  )
}
