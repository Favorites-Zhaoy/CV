import { useState } from 'react'
import { LabCard } from '@/components/common/LabCard'
import { Segmented } from '@/components/common/controls'

type M = 'rcnn' | 'fast' | 'faster' | 'mask'
interface Stage {
  label: string
  kind: 'proposal' | 'cnn' | 'pool' | 'head' | 'svm' | 'mask'
  note?: string
  count?: string
}
const PIPE: Record<M, { name: string; year: number; stages: Stage[]; pain: string; fix: string; cnnRuns: string }> = {
  rcnn: {
    name: 'R-CNN',
    year: 2014,
    cnnRuns: '≈ 2000 次 / 图',
    stages: [
      { label: '选择性搜索', kind: 'proposal', count: '1000–2000 个候选区域' },
      { label: '缩放为固定大小', kind: 'pool', note: '227×227 warp' },
      { label: 'CNN 逐区域提特征', kind: 'cnn', count: '× 2000' },
      { label: 'SVM 分类', kind: 'svm' },
      { label: '包围盒回归', kind: 'head' },
    ],
    pain: '每个候选区域单独过一遍 CNN；区域高度重叠，计算大量重复；特征提取、SVM、回归分多段训练，误差无法回传主干网络。',
    fix: '—',
  },
  fast: {
    name: 'Fast R-CNN',
    year: 2015,
    cnnRuns: '1 次 / 图',
    stages: [
      { label: '选择性搜索', kind: 'proposal', count: '≈ 2000 个候选区域' },
      { label: '整图过一次 CNN', kind: 'cnn', count: '× 1' },
      { label: 'RoI Pooling', kind: 'pool', note: '候选区域映射到特征图 → 7×7' },
      { label: 'Softmax 分类 + 回归', kind: 'head', note: '多任务损失，一起训练' },
    ],
    pain: '候选区域仍由 CPU 上的选择性搜索产生，成为速度瓶颈。',
    fix: '共享卷积计算：整图只提一次特征，用 RoI Pooling 取出每个区域的固定尺寸特征。',
  },
  faster: {
    name: 'Faster R-CNN',
    year: 2015,
    cnnRuns: '1 次 / 图',
    stages: [
      { label: '整图过一次 CNN', kind: 'cnn', count: '× 1' },
      { label: 'RPN 区域提议网络', kind: 'proposal', note: '在特征图上基于锚框预测前景 / 背景与偏移' },
      { label: 'RoI Pooling', kind: 'pool' },
      { label: '分类 + 回归', kind: 'head' },
    ],
    pain: 'RoI Pooling 的两次量化带来约 0–1 个特征图像素的错位，对小目标和像素级任务不利。',
    fix: '用 RPN 替代选择性搜索，候选区域与检测共享特征，真正端到端。',
  },
  mask: {
    name: 'Mask R-CNN',
    year: 2017,
    cnnRuns: '1 次 / 图',
    stages: [
      { label: 'ResNet + FPN', kind: 'cnn', note: '多尺度特征金字塔' },
      { label: 'RPN', kind: 'proposal' },
      { label: 'RoIAlign', kind: 'pool', note: '双线性插值，无量化' },
      { label: '分类 + 回归', kind: 'head' },
      { label: '掩码分支（小 FCN）', kind: 'mask', note: '每个 RoI 输出二值掩码' },
    ],
    pain: '掩码分支对纯检测没有直接帮助，约增加 20%–30% 的耗时。',
    fix: 'RoIAlign 消除错位：COCO 检测 AP 提升约 1.5%–3%，小目标提升更明显；新增掩码分支完成实例分割。',
  },
}
const COLOR: Record<Stage['kind'], string> = { proposal: '#7c3aed', cnn: '#2563eb', pool: '#0891b2', head: '#ea580c', svm: '#d97706', mask: '#059669' }

/* published results on PASCAL VOC 2007 test with VGG16 (Fast / Faster R-CNN papers) */
const TABLE = [
  { m: 'R-CNN', map: '66.0', t: '47 s' },
  { m: 'Fast R-CNN', map: '66.9', t: '0.32 s*' },
  { m: 'Faster R-CNN', map: '69.9', t: '0.198 s' },
]

export default function RCNNFamilyLab() {
  const [m, setM] = useState<M>('rcnn')
  const p = PIPE[m]
  return (
    <LabCard
      eyebrow="LAB 5.3a · R-CNN 家族演进"
      title="两阶段检测的主线：共享计算 → 端到端 → 像素级对齐"
      subtitle="切换四个模型，比较它们的处理流程：哪些步骤被合并、被替换、被加上。"
      accent="signal"
      toolbar={
        <Segmented
          size="sm"
          value={m}
          onChange={setM}
          accent="signal"
          options={[
            { value: 'rcnn', label: 'R-CNN' },
            { value: 'fast', label: 'Fast R-CNN' },
            { value: 'faster', label: 'Faster R-CNN' },
            { value: 'mask', label: 'Mask R-CNN' },
          ]}
        />
      }
      notes="表中数值为原论文报告（VGG16，PASCAL VOC 2007 test，训练集为 VOC 2007 trainval）。* Fast R-CNN 的 0.32 s 不含选择性搜索生成候选区域的约 2 s。"
    >
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div>
          <div className="flex flex-wrap items-stretch gap-2">
            {p.stages.map((s, i) => (
              <div key={i} className="flex items-center gap-2">
                <div className="min-w-[110px] rounded-[10px] px-3 py-2.5 text-white shadow-sm" style={{ background: COLOR[s.kind] }}>
                  <div className="text-[13px] font-semibold">{s.label}</div>
                  {s.count && <div className="mt-0.5 font-mono text-[11px] opacity-90">{s.count}</div>}
                  {s.note && <div className="mt-0.5 text-[11px] leading-snug opacity-90">{s.note}</div>}
                </div>
                {i < p.stages.length - 1 && <span className="text-faint">→</span>}
              </div>
            ))}
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <div className="rounded-[12px] border border-signal-line bg-signal-soft p-3 text-[12.5px] leading-relaxed text-ink-2">
              <div className="mb-1 font-semibold text-signal-strong">遗留问题</div>
              {p.pain}
            </div>
            <div className="rounded-[12px] border border-jade-line bg-jade-soft p-3 text-[12.5px] leading-relaxed text-ink-2">
              <div className="mb-1 font-semibold text-jade-strong">相对上一代的改进</div>
              {p.fix}
            </div>
          </div>
        </div>
        <div className="space-y-3">
          <div className="rounded-[12px] border border-line-soft bg-[#fcfcfb] p-3">
            <div className="text-[12px] text-muted">主干 CNN 前向次数</div>
            <div className="mt-1 font-mono text-[26px] font-semibold text-ink">{p.cnnRuns}</div>
            <div className="mt-2 flex h-8 items-end gap-[1px]">
              {Array.from({ length: 60 }, (_, i) => (
                <span key={i} className="flex-1 rounded-t-[2px]" style={{ height: m === 'rcnn' ? '100%' : i === 0 ? '100%' : '8%', background: m === 'rcnn' || i === 0 ? '#2563eb' : '#e4e4e7' }} />
              ))}
            </div>
          </div>
          <table className="w-full overflow-hidden rounded-[12px] border border-line text-[12.5px]">
            <thead className="bg-[#f6f6f5]">
              <tr>
                <th className="px-3 py-2 text-left font-medium text-muted">模型</th>
                <th className="px-3 py-2 text-right font-medium text-muted">mAP</th>
                <th className="px-3 py-2 text-right font-medium text-muted">测试时间 / 图</th>
              </tr>
            </thead>
            <tbody>
              {TABLE.map((r) => (
                <tr key={r.m} className={`border-t border-line-soft ${r.m === p.name ? 'bg-signal-soft font-semibold' : ''}`}>
                  <td className="px-3 py-1.5 text-ink-2">{r.m}</td>
                  <td className="px-3 py-1.5 text-right font-mono">{r.map}%</td>
                  <td className="px-3 py-1.5 text-right font-mono">{r.t}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex flex-wrap gap-3 text-[11.5px] text-muted">
            {Object.entries({ proposal: '候选区域', cnn: '主干网络', pool: '区域特征', head: '分类 / 回归', svm: 'SVM', mask: '掩码' }).map(([k, v]) => (
              <span key={k} className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm" style={{ background: COLOR[k as Stage['kind']] }} />
                {v}
              </span>
            ))}
          </div>
        </div>
      </div>
    </LabCard>
  )
}
