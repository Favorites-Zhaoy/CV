import { useState } from 'react'
import { LabCard } from '@/components/common/LabCard'
import { Segmented } from '@/components/common/controls'

/* chp6 p46–p50 (recognition) and p53 (detection) */
const REC = [
  { k: '几何特征', idea: '测量眼角、鼻尖、嘴角等关键点之间的距离和角度，作为面部“指纹”。', pro: '简单、易理解、速度快、内存小', con: '没有统一的特征标准；遮挡、表情、姿态变化下难以稳定提取', lab: '—' },
  { k: '相关匹配', idea: '模板匹配：直接比较图像（或区域）的相关性；等强度线法：用多级灰度等高线刻画面部凹凸。', pro: '识别率优于几何特征法', con: '等强度线法要求背景与头发为黑色、光照均匀', lab: '—' },
  { k: '子空间', idea: 'PCA（Eigenfaces）把人脸投影到前 N 个主成分；LDA（Fisherfaces）最大化类间散度；ICA 提取统计独立的基。', pro: '降维后表示更鲁棒', con: '线性子空间难以刻画大姿态、大光照变化', lab: '—' },
  { k: '局部特征', idea: 'LBP 统计 3×3 邻域的二值编码；Gabor 小波多尺度多方向滤波；SIFT / SURF 尺度不变特征。', pro: '对局部光照、表情变化更稳健', con: '特征仍需人工设计', lab: '本节 LBP 人脸识别实验台' },
  { k: '深度学习', idea: '端到端学习嵌入：DeepFace（3D 对齐 + 局部卷积，LFW 97.35%）→ FaceNet（三元组损失，LFW 99.63%）→ ArcFace（角度间隔损失）。', pro: '把 LFW 识别率从约 92% 提升到 99.63%', con: '依赖海量数据与算力；可解释性弱', lab: '本节 FaceNet / ArcFace 实验台' },
]
const DET = [
  { k: '2001–2012', t: '手工特征 + 级联分类器', d: 'Viola-Jones：Haar 特征、积分图、AdaBoost 与级联，第一次让普通 CPU 实时运行人脸检测。', ap: '—' },
  { k: '2013–2018', t: '可变形部件模型与浅层 CNN 级联', d: 'DPM 用“部件 + 空间关系”缓解姿态问题但计算代价高；Cascade CNN、MTCNN 用小型卷积网络替换手工特征。', ap: 'WIDER Hard ≈ 60%' },
  { k: '2019–', t: '单阶段检测器 + 特征金字塔', d: 'RetinaNet 的 focal loss 解决正负样本不平衡；RetinaFace 再加入关键点与稠密 3D 监督。', ap: 'WIDER Hard 88.16%' },
]

export default function FaceErasLab() {
  const [tab, setTab] = useState<'rec' | 'det'>('rec')
  const [i, setI] = useState(4)
  return (
    <LabCard
      eyebrow="LAB 6.5a · 人脸识别五代方法"
      title={tab === 'rec' ? '从量距离到学嵌入：人脸识别的五代方法' : '人脸检测的三个阶段'}
      subtitle={tab === 'rec' ? '点击时间轴上的每一代，查看它的基本思想与优缺点，以及本站对应的实验台。' : '人脸识别之前要先找到人脸。检测器的发展与第 5 章目标检测同步。'}
      accent="jade"
      toolbar={
        <Segmented
          size="sm"
          value={tab}
          onChange={setTab}
          accent="jade"
          options={[
            { value: 'rec', label: '识别方法' },
            { value: 'det', label: '检测方法' },
          ]}
        />
      }
      notes="内容整理自第 6 章讲义 p46–p50、p53；准确率为讲义与原论文给出的数值。"
    >
      {tab === 'rec' ? (
        <div>
          <div className="relative mb-5 grid grid-cols-5 gap-2">
            <div className="absolute top-[15px] right-[10%] left-[10%] h-[2px] bg-line" />
            {REC.map((r, k) => (
              <button key={r.k} type="button" onClick={() => setI(k)} className="relative flex flex-col items-center gap-2">
                <span className={`z-10 flex h-8 w-8 items-center justify-center rounded-full border-2 font-mono text-[12px] font-semibold transition-all ${k === i ? 'border-jade bg-jade text-white' : k < i ? 'border-jade bg-white text-jade' : 'border-line bg-white text-muted'}`}>{k + 1}</span>
                <span className={`text-[13px] ${k === i ? 'font-semibold text-ink' : 'text-muted'}`}>{r.k}</span>
              </button>
            ))}
          </div>
          <div key={i} className="animate-fade-up grid gap-3 md:grid-cols-[1.4fr_1fr]">
            <div className="rounded-[12px] border border-jade-line bg-jade-soft/60 p-4">
              <div className="eyebrow text-jade">第 {i + 1} 代 · {REC[i].k}</div>
              <p className="mt-2 text-[14px] leading-relaxed text-ink-2">{REC[i].idea}</p>
            </div>
            <div className="space-y-2 text-[12.5px]">
              <div className="rounded-[10px] border border-line-soft bg-white p-3">
                <span className="text-jade">✓ 优点</span> <span className="text-ink-2">{REC[i].pro}</span>
              </div>
              <div className="rounded-[10px] border border-line-soft bg-white p-3">
                <span className="text-signal">✗ 缺点</span> <span className="text-ink-2">{REC[i].con}</span>
              </div>
              <div className="rounded-[10px] border border-line-soft bg-white p-3">
                <span className="text-muted">动手</span> <span className="text-ink-2">{REC[i].lab}</span>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-3">
          {DET.map((d, k) => (
            <div key={d.k} className="rounded-[12px] border border-line-soft bg-[#fcfcfb] p-4">
              <div className="font-mono text-[11.5px] text-jade">{d.k}</div>
              <div className="mt-1 text-[15px] font-semibold text-ink">{d.t}</div>
              <p className="mt-2 text-[12.5px] leading-relaxed text-ink-2">{d.d}</p>
              <div className="mt-3 flex items-center justify-between border-t border-line-soft pt-2 text-[12px]">
                <span className="text-muted">代表性能</span>
                <span className="font-mono text-ink">{d.ap}</span>
              </div>
              <div className="mt-2 text-[11.5px] text-muted">{k === 0 ? '→ 第 5 章 Viola-Jones 实验台' : k === 2 ? '→ 本节 RetinaFace 实验台' : '→ 第 5 章 DPM 实验台'}</div>
            </div>
          ))}
        </div>
      )}
    </LabCard>
  )
}
