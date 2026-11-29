import { useState } from 'react'
import { ImageOverlay, Loading } from '@/components/common/Figure'
import { LabCard } from '@/components/common/LabCard'
import { Badge } from '@/components/common/controls'
import { asset } from '@/lib/assets'
import { useJson } from '@/lib/hooks'

interface DS {
  voc: { samples: { id: string; src: string; cls: string; w: number; h: number; objects: { name: string; box: number[] }[] }[] }
  coco: { samples: { id: number; src: string; w: number; h: number; captions: string[] }[] }
}

const UNITS = [
  { k: 'image', t: '整图级', q: '这张图是猫还是狗？', task: '图像分类', ch: 'Ch.3', sem: '闭集分类', dec: '分类决策（类别概率）' },
  { k: 'region', t: '区域级', q: '图中哪个框是行人？', task: '目标检测中的分类', ch: 'Ch.5', sem: '闭集分类', dec: '结构化预测（框 + 类别）' },
  { k: 'pixel', t: '像素级', q: '每个像素属于道路还是天空？', task: '语义分割', ch: 'Ch.4', sem: '闭集分类', dec: '结构化预测（掩码）' },
  { k: 'instance', t: '实例级', q: '这两张脸是不是同一个人？', task: '人脸验证 / 识别', ch: 'Ch.6', sem: '验证 / 匹配、检索', dec: '度量学习（嵌入距离）' },
  { k: 'sequence', t: '序列级', q: '这段视频在做什么动作？', task: '动作识别', ch: 'Ch.7', sem: '闭集 / 开集识别', dec: '分类决策' },
  { k: 'cross', t: '跨模态', q: '这张图对应哪句文本？', task: '图文检索 / 匹配', ch: 'Ch.9', sem: '检索', dec: '多模态对齐（如 CLIP）' },
]

export default function RecognitionUnitsLab() {
  const ds = useJson<DS>('assets/datasets/datasets.json')
  const [k, setK] = useState('cross')
  const u = UNITS.find((x) => x.k === k)!
  const v = ds.data?.voc.samples.find((s) => s.id === '2007_000129')
  const c = ds.data?.coco.samples.find((s) => s.id === 406997)
  return (
    <LabCard
      eyebrow="LAB 6.1 · 识别的视觉单元"
      title="“识别”是一大类问题：先问清楚识别的单元、语义空间与决策方式"
      subtitle="点击左侧的视觉单元，右侧给出真实数据集中的对应样本与它所属的语义空间、决策方式。"
      accent="jade"
      notes="跨模态示例的 5 句英文描述是 COCO captions 的官方人工标注；序列级（视频）样本将在第 7 章目标跟踪中出现。"
      source="PASCAL VOC 2012 · 2007_000129 ｜ MS COCO val2017 · 000000406997 ｜ LFW"
    >
      {!ds.data || !v || !c ? (
        <Loading height={300} />
      ) : (
        <div className="grid gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">
          <div className="space-y-1.5">
            {UNITS.map((x) => (
              <button
                key={x.k}
                type="button"
                onClick={() => setK(x.k)}
                className={`flex w-full items-center gap-3 rounded-[10px] border px-3 py-2 text-left transition-all ${x.k === k ? 'border-jade-line bg-jade-soft' : 'border-line-soft bg-white hover:border-line'}`}
              >
                <span className="w-12 shrink-0 font-mono text-[11px] text-faint">{x.ch}</span>
                <span className="min-w-0">
                  <span className="block text-[13.5px] font-semibold text-ink">{x.t}</span>
                  <span className="block truncate text-[12px] text-muted">{x.q}</span>
                </span>
              </button>
            ))}
          </div>
          <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_240px]">
            <div>
              {k === 'image' && (
                <div className="flex flex-col gap-2">
                  <img src={asset('assets/ch1/cat.jpg')} className="max-h-[360px] w-auto self-start rounded-[10px] border border-line" alt="" />
                  <div className="flex gap-2">
                    <Badge accent="jade">cat ✓</Badge>
                    <Badge>dog</Badge>
                  </div>
                </div>
              )}
              {(k === 'region' || k === 'pixel') && (
                <ImageOverlay src={v.src} w={v.w} h={v.h}>
                  {k === 'pixel' && <image href={asset(v.cls)} width={v.w} height={v.h} opacity={0.85} style={{ mixBlendMode: 'screen' }} />}
                  {k === 'region' &&
                    v.objects.map((o, i) => (
                      <rect key={i} x={o.box[0]} y={o.box[1]} width={o.box[2] - o.box[0]} height={o.box[3] - o.box[1]} fill="none" stroke={o.name === 'person' ? '#10b981' : '#a1a1aa'} strokeWidth={o.name === 'person' ? 4 : 2} />
                    ))}
                </ImageOverlay>
              )}
              {k === 'instance' && (
                <div className="grid grid-cols-2 gap-2">
                  {['assets/ch3/granularity/lfw-Colin_Powell_0008.jpg', 'assets/ch3/granularity/lfw-Colin_Powell_0019.jpg'].map((p) => (
                    <img key={p} src={asset(p)} className="w-full rounded-[10px] border border-line" alt="" />
                  ))}
                  <div className="col-span-2 text-[12.5px] text-ink-2">
                    同一身份（Colin Powell）的两张照片 → 判为“同一人”。具体的度量方法见本节的 FaceNet 实验台。
                  </div>
                </div>
              )}
              {k === 'sequence' && (
                <div className="flex h-60 items-center justify-center rounded-[10px] border border-dashed border-line text-center text-[13px] text-muted">
                  视频序列中的动作识别需要时间维度上的建模，
                  <br />
                  将在第 7 章（运动物体跟踪）展开。
                </div>
              )}
              {k === 'cross' && (
                <div className="space-y-2">
                  <img src={asset(c.src)} className="w-full rounded-[10px] border border-line" alt="" />
                  <ol className="space-y-1">
                    {c.captions.map((t, i) => (
                      <li key={i} className="rounded-md bg-[#f4f4f5] px-2.5 py-1 text-[12.5px] text-ink-2">
                        <span className="mr-1.5 font-mono text-[10.5px] text-faint">{i + 1}</span>
                        {t}
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
            <div className="space-y-2">
              <div className="rounded-[12px] border border-line-soft bg-[#fcfcfb] p-3">
                <div className="eyebrow text-faint">视觉单元</div>
                <div className="mt-1 text-[16px] font-semibold text-ink">{u.t}</div>
                <div className="text-[12.5px] text-ink-2">{u.task}</div>
              </div>
              <div className="rounded-[12px] border border-line-soft bg-[#fcfcfb] p-3">
                <div className="eyebrow text-faint">语义空间</div>
                <div className="mt-1 text-[13px] text-ink-2">{u.sem}</div>
              </div>
              <div className="rounded-[12px] border border-line-soft bg-[#fcfcfb] p-3">
                <div className="eyebrow text-faint">决策方式</div>
                <div className="mt-1 text-[13px] text-ink-2">{u.dec}</div>
              </div>
            </div>
          </div>
        </div>
      )}
    </LabCard>
  )
}
