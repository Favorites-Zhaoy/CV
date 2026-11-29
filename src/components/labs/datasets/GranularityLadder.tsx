import { useState } from 'react'
import { ImageOverlay } from '@/components/common/Figure'
import { categorical } from '@/lib/canvas'
import type { CocoSample } from './types'

type Level = 'image' | 'box' | 'pixel' | 'instance'
const LEVELS: { k: Level; zh: string; en: string; q: string; ds: string; cost: string }[] = [
  { k: 'image', zh: '图像级', en: 'Image-level', q: '图里有什么？', ds: 'MNIST · CIFAR-10 · ImageNet', cost: '标注成本 ●○○○' },
  { k: 'box', zh: '框级', en: 'Box-level', q: '每个目标在哪里？', ds: 'VOC · COCO · WIDER FACE', cost: '标注成本 ●●○○' },
  { k: 'pixel', zh: '像素级', en: 'Pixel-level', q: '每个像素是什么？', ds: 'VOC Seg · Stanford Background', cost: '标注成本 ●●●○' },
  { k: 'instance', zh: '实例 / 关键点级', en: 'Instance & keypoints', q: '是哪一个？姿态如何？', ds: 'COCO 实例 + 关键点 · LFW 身份', cost: '标注成本 ●●●●' },
]

export function GranularityLadder({ s, skeleton }: { s: CocoSample; skeleton: number[][] }) {
  const [lv, setLv] = useState<Level>('instance')
  const cats = Array.from(new Set(s.instances.map((i) => i.cat)))
  const sw = Math.max(1.5, s.w / 320)
  return (
    <div className="grid gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
      <div className="space-y-2">
        {LEVELS.map((L, i) => (
          <button
            key={L.k}
            type="button"
            onClick={() => setLv(L.k)}
            className={`relative block w-full rounded-[12px] border p-3 text-left transition-all ${lv === L.k ? 'border-cobalt-line bg-cobalt-soft shadow-sm' : 'border-line-soft bg-white hover:border-line'}`}
            style={{ marginLeft: i * 10, width: `calc(100% - ${i * 10}px)` }}
          >
            <div className="flex items-baseline justify-between">
              <span className="text-[14.5px] font-semibold text-ink">{L.zh}</span>
              <span className="font-mono text-[10.5px] text-faint">{L.en}</span>
            </div>
            <div className="mt-0.5 text-[12.5px] text-ink-2">“{L.q}”</div>
            <div className="mt-1.5 flex items-center justify-between text-[11.5px] text-muted">
              <span>{L.ds}</span>
              <span>{L.cost}</span>
            </div>
          </button>
        ))}
        <div className="pl-1 text-[11.5px] leading-relaxed text-muted">越往下，标注越精细、越昂贵，模型能回答的问题也越具体。点击任一级，右图切换为同一张 COCO 图像在该粒度下的官方标注。</div>
      </div>
      <div>
        <ImageOverlay src={s.src} w={s.w} h={s.h}>
          {lv === 'box' &&
            s.instances.map((it) => (
              <g key={it.id}>
                <rect x={it.bbox[0]} y={it.bbox[1]} width={it.bbox[2]} height={it.bbox[3]} fill="none" stroke={categorical(cats.indexOf(it.cat))} strokeWidth={sw * 1.5} />
                <rect x={it.bbox[0]} y={it.bbox[1] - 15 * (sw / 1.5)} width={(it.cat.length * 7 + 8) * (sw / 1.5)} height={15 * (sw / 1.5)} fill={categorical(cats.indexOf(it.cat))} />
                <text x={it.bbox[0] + 4 * (sw / 1.5)} y={it.bbox[1] - 4 * (sw / 1.5)} fontSize={11 * (sw / 1.5)} fill="#fff" fontFamily="var(--font-mono)">
                  {it.cat}
                </text>
              </g>
            ))}
          {lv === 'pixel' && (
            <>
              <rect width={s.w} height={s.h} fill="#18181b" opacity={0.55} />
              {s.instances.map((it) => it.poly.map((p, k) => <polygon key={`${it.id}-${k}`} points={p.reduce((acc, v, j) => acc + (j % 2 ? `,${v} ` : `${v}`), '')} fill={categorical(cats.indexOf(it.cat))} opacity={0.85} />))}
            </>
          )}
          {lv === 'instance' && (
            <>
              {s.instances.map((it, n) =>
                it.poly.map((p, k) => <polygon key={`${it.id}-${k}`} points={p.reduce((acc, v, j) => acc + (j % 2 ? `,${v} ` : `${v}`), '')} fill={categorical(n + 3)} fillOpacity={0.45} stroke={categorical(n + 3)} strokeWidth={sw} />),
              )}
              {s.keypoints.map((kp) => (
                <g key={kp.id}>
                  {skeleton.map(([a, b], i) => {
                    const va = kp.kp[(a - 1) * 3 + 2]
                    const vb = kp.kp[(b - 1) * 3 + 2]
                    if (!va || !vb) return null
                    return <line key={i} x1={kp.kp[(a - 1) * 3]} y1={kp.kp[(a - 1) * 3 + 1]} x2={kp.kp[(b - 1) * 3]} y2={kp.kp[(b - 1) * 3 + 1]} stroke="#fff" strokeWidth={sw * 1.2} />
                  })}
                  {Array.from({ length: 17 }, (_, j) =>
                    kp.kp[j * 3 + 2] ? <circle key={j} cx={kp.kp[j * 3]} cy={kp.kp[j * 3 + 1]} r={sw * 1.8} fill={kp.kp[j * 3 + 2] === 2 ? '#facc15' : '#f97316'} stroke="#18181b" strokeWidth={sw * 0.4} /> : null,
                  )}
                </g>
              ))}
            </>
          )}
        </ImageOverlay>
        <div className="mt-2 min-h-[44px] text-[12.5px] text-ink-2">
          {lv === 'image' && (
            <div className="flex flex-wrap items-center gap-1.5">
              图像级标签：
              {cats.map((c, i) => (
                <span key={c} className="rounded-full px-2 py-0.5 font-mono text-[12px] text-white" style={{ background: categorical(i) }}>
                  {c}
                </span>
              ))}
              <span className="text-muted">——只回答“有什么”，不回答“在哪里”。</span>
            </div>
          )}
          {lv === 'box' && <>共 {s.instances.length} 个包围盒 [x, y, w, h]（COCO 格式为左上角 + 宽高）。</>}
          {lv === 'pixel' && <>把实例多边形按类别着色即得到像素级的语义分割：同类的多个个体连成一片，无法区分彼此。</>}
          {lv === 'instance' && (
            <>
              每个实例一种颜色的多边形掩码；人体还标注了 17 个关键点（黄 = 可见，橙 = 被遮挡但已标注）共 {s.keypoints.length} 人。
            </>
          )}
        </div>
      </div>
    </div>
  )
}
