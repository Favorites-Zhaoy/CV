import { useMemo, useState } from 'react'
import { BarChart } from '@/components/common/Charts'
import { ImageOverlay } from '@/components/common/Figure'
import { ImageCompareSlider } from '@/components/common/ImageCompareSlider'
import { Legend, Segmented, Stat, Toggle } from '@/components/common/controls'
import { asset } from '@/lib/assets'
import { categorical } from '@/lib/canvas'
import { useJson } from '@/lib/hooks'
import type { DatasetsJson } from './types'

function Thumbs<T>({ items, sel, onSel, src }: { items: T[]; sel: number; onSel: (i: number) => void; src: (t: T) => string }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((t, i) => (
        <button key={i} type="button" onClick={() => onSel(i)} className={`overflow-hidden rounded-md border-2 transition-opacity ${i === sel ? 'border-cobalt' : 'border-transparent opacity-65 hover:opacity-100'}`}>
          <img src={asset(src(t))} className="h-11 w-14 object-cover" alt="" />
        </button>
      ))}
    </div>
  )
}

/* ------------------------------------------------------------------ MNIST */
export function MnistScope({ d }: { d: DatasetsJson['mnist'] }) {
  const g = useJson<{ grid: string; cols: number; samples: { label: number }[] }>('assets/ch3/mnist-test.json')
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div>
        <div className="mb-1 text-[12px] text-muted">10,000 张测试图逐类求平均得到的“平均数字”（真实统计）</div>
        <img src={asset(d.mean)} className="pixelated w-full rounded-md border border-line bg-black" alt="" />
        <div className="mt-1 grid grid-cols-10 text-center font-mono text-[11px] text-muted">
          {Array.from({ length: 10 }, (_, i) => (
            <span key={i}>{i}</span>
          ))}
        </div>
        {g.data && (
          <>
            <div className="mt-3 mb-1 text-[12px] text-muted">真实测试样本（每类 12 张）</div>
            <img src={asset(g.data.grid)} className="pixelated w-full rounded-md border border-line" alt="" />
          </>
        )}
      </div>
      <div>
        <div className="mb-1 text-[12px] text-muted">各类别样本数：训练集（浅）/ 测试集（深）</div>
        <BarChart values={d.countsTrain} labels={Array.from({ length: 10 }, (_, i) => String(i))} height={90} color="#bfdbfe" showValues format={(v) => String(v)} />
        <div className="h-2" />
        <BarChart values={d.countsTest} labels={Array.from({ length: 10 }, (_, i) => String(i))} height={70} color="#2563eb" showValues format={(v) => String(v)} />
        <div className="mt-3 rounded-[12px] border border-line-soft bg-[#fcfcfb] p-3 text-[12.5px] leading-relaxed text-ink-2">
          类别大致均衡（“1”最多、“5”最少）。数字经过尺寸归一化与质心居中——这也是第 3 章手写板输入要先做同样预处理的原因。
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ CIFAR-10 */
export function CifarScope({ d }: { d: DatasetsJson['cifar10'] }) {
  const [hover, setHover] = useState<{ r: number; c: number } | null>(null)
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <div className="grid grid-cols-[86px_minmax(0,1fr)] gap-2">
        <div className="grid grid-rows-10 gap-[2px]">
          {d.classes.map((c) => (
            <div key={c.label} className="flex items-center justify-end font-mono text-[11px] text-muted">
              {c.label}
            </div>
          ))}
        </div>
        <div className="relative" onMouseLeave={() => setHover(null)}>
          <img src={asset(d.sprite)} className="pixelated w-full rounded-md border border-line" alt="" />
          <div className="absolute inset-0 grid grid-cols-12 grid-rows-10">
            {Array.from({ length: 120 }, (_, i) => (
              <span key={i} onMouseEnter={() => setHover({ r: Math.floor(i / 12), c: i % 12 })} className="hover:outline-2 hover:outline-signal" />
            ))}
          </div>
        </div>
      </div>
      <div className="space-y-3">
        {hover ? (
          <div className="flex items-center gap-3">
            <div
              className="pixelated h-40 w-40 rounded-md border border-line"
              style={{ backgroundImage: `url(${asset(d.sprite)})`, backgroundSize: '1200% 1000%', backgroundPosition: `${(hover.c / 11) * 100}% ${(hover.r / 9) * 100}%`, imageRendering: 'pixelated' }}
            />
            <div className="text-[12.5px] text-ink-2">
              <div className="font-semibold text-ink">{d.classes[hover.r].label}</div>
              test 第 {d.classes[hover.r].rows[hover.c]} 张
              <br />
              32×32×3 = 3,072 个数
            </div>
          </div>
        ) : (
          <div className="flex h-40 items-center justify-center rounded-md border border-dashed border-line text-[12.5px] text-muted">悬停左图任一缩略图放大查看</div>
        )}
        <div className="rounded-[12px] border border-line-soft bg-[#fcfcfb] p-3 text-[12.5px] leading-relaxed text-ink-2">
          每类 6,000 张，类别完全均衡。只有 32×32 像素，猫与狗、汽车与卡车放大后连人都要犹豫——低分辨率与类内差异是它比 MNIST 难得多的原因。
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ ImageNet */
export function ImageNetScope({ d }: { d: DatasetsJson['imagenet'] }) {
  const byClass = useMemo(() => {
    const m = new Map<string, typeof d.samples>()
    d.samples.forEach((s) => m.set(s.wnid, [...(m.get(s.wnid) ?? []), s]))
    return [...m.entries()]
  }, [d])
  return (
    <div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {byClass.map(([wnid, ss]) => (
          <div key={wnid} className="overflow-hidden rounded-[10px] border border-line bg-white">
            <img src={asset(ss[0].src)} className="aspect-[4/3] w-full object-cover" alt="" />
            <div className="px-2 py-1.5">
              <div className="truncate text-[12px] font-medium text-ink">{ss[0].label}</div>
              <div className="font-mono text-[10.5px] text-faint">{wnid}</div>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-3 text-[12.5px] leading-relaxed text-ink-2">
        ImageNet 的类别由 WordNet 名词同义词集组织，每类用一个 wnid 标识（如 n01440764 = tench）。这里展示的是 fast.ai 整理的 Imagenette（ImageNet 中 10 个较易区分的类别，{d.split} 划分），图像均为 ImageNet 原图。
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ VOC */
export function VocScope({ d }: { d: DatasetsJson['voc'] }) {
  const [k, setK] = useState(0)
  const [layer, setLayer] = useState<'box' | 'cls' | 'obj'>('cls')
  const s = d.samples[k]
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-2">
        <Thumbs items={d.samples} sel={k} onSel={setK} src={(x) => x.src} />
        <Segmented size="sm" value={layer} onChange={setLayer} options={[{ value: 'box', label: 'XML 包围盒' }, { value: 'cls', label: 'SegmentationClass' }, { value: 'obj', label: 'SegmentationObject' }]} />
        <ImageOverlay src={s.src} w={s.w} h={s.h}>
          {layer !== 'box' && <image href={asset(layer === 'cls' ? s.cls : s.obj)} width={s.w} height={s.h} opacity={0.88} style={{ mixBlendMode: 'screen' }} />}
          {layer === 'box' &&
            s.objects.map((o, i) => (
              <g key={i}>
                <rect x={o.box[0]} y={o.box[1]} width={o.box[2] - o.box[0]} height={o.box[3] - o.box[1]} fill="none" stroke={categorical(d.classes.indexOf(o.name))} strokeWidth={2.5} strokeDasharray={o.difficult ? '6 4' : undefined} />
                <text x={o.box[0] + 3} y={o.box[1] + 14} fontSize={12} fill="#fff" style={{ paintOrder: 'stroke', stroke: '#000a', strokeWidth: 3 }}>
                  {o.name}
                </text>
              </g>
            ))}
        </ImageOverlay>
      </div>
      <div>
        <div className="mb-1 text-[12px] text-muted">Annotations/{s.id}.xml（节选，真实字段）</div>
        <pre className="scrollbar-thin max-h-[380px] overflow-auto rounded-[10px] border border-line bg-[#18181b] p-3 font-mono text-[11px] leading-relaxed text-[#e4e4e7]">
          {`<annotation>
  <filename>${s.id}.jpg</filename>
  <size><width>${s.w}</width><height>${s.h}</height></size>
  <segmented>1</segmented>
${s.objects
  .map(
    (o) => `  <object>
    <name>${o.name}</name>
    <pose>${o.pose}</pose>
    <truncated>${o.truncated}</truncated>
    <difficult>${o.difficult}</difficult>
    <bndbox>
      <xmin>${o.box[0]}</xmin><ymin>${o.box[1]}</ymin>
      <xmax>${o.box[2]}</xmax><ymax>${o.box[3]}</ymax>
    </bndbox>
  </object>`,
  )
  .join('\n')}
</annotation>`}
        </pre>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ COCO */
export function CocoScope({ d }: { d: DatasetsJson['coco'] }) {
  const [k, setK] = useState(0)
  const [show, setShow] = useState({ box: false, mask: true, kp: true })
  const s = d.samples[k]
  const cats = Array.from(new Set(s.instances.map((i) => i.cat)))
  const sw = Math.max(1.5, s.w / 320)
  const st = d.stats
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-2">
        <Thumbs items={d.samples} sel={k} onSel={setK} src={(x) => x.src} />
        <div className="flex flex-wrap gap-4">
          <Toggle checked={show.box} onChange={(v) => setShow((x) => ({ ...x, box: v }))} label="包围盒" />
          <Toggle checked={show.mask} onChange={(v) => setShow((x) => ({ ...x, mask: v }))} label="实例多边形" />
          <Toggle checked={show.kp} onChange={(v) => setShow((x) => ({ ...x, kp: v }))} label="人体关键点" />
        </div>
        <ImageOverlay src={s.src} w={s.w} h={s.h}>
          {show.mask && s.instances.map((it, n) => it.poly.map((p, j) => <polygon key={`${it.id}-${j}`} points={p.reduce((acc, v, q) => acc + (q % 2 ? `,${v} ` : `${v}`), '')} fill={categorical(n + 2)} fillOpacity={0.42} stroke={categorical(n + 2)} strokeWidth={sw * 0.8} />))}
          {show.box && s.instances.map((it) => <rect key={it.id} x={it.bbox[0]} y={it.bbox[1]} width={it.bbox[2]} height={it.bbox[3]} fill="none" stroke={categorical(cats.indexOf(it.cat))} strokeWidth={sw * 1.4} />)}
          {show.kp &&
            s.keypoints.map((kp) => (
              <g key={kp.id}>
                {d.skeleton.map(([a, b], i) => (kp.kp[(a - 1) * 3 + 2] && kp.kp[(b - 1) * 3 + 2] ? <line key={i} x1={kp.kp[(a - 1) * 3]} y1={kp.kp[(a - 1) * 3 + 1]} x2={kp.kp[(b - 1) * 3]} y2={kp.kp[(b - 1) * 3 + 1]} stroke="#fff" strokeWidth={sw * 1.2} /> : null))}
                {Array.from({ length: 17 }, (_, j) => (kp.kp[j * 3 + 2] ? <circle key={j} cx={kp.kp[j * 3]} cy={kp.kp[j * 3 + 1]} r={sw * 1.7} fill={kp.kp[j * 3 + 2] === 2 ? '#facc15' : '#f97316'} stroke="#18181b" strokeWidth={sw * 0.4} /> : null))}
              </g>
            ))}
        </ImageOverlay>
        <ol className="space-y-0.5">
          {s.captions.map((c, i) => (
            <li key={i} className="text-[12px] text-ink-2">
              <span className="mr-1.5 font-mono text-[10.5px] text-faint">caption {i + 1}</span>
              {c}
            </li>
          ))}
        </ol>
      </div>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <Stat label="val2017 图像" value={st.images.toLocaleString()} />
          <Stat label="实例标注" value={st.instances.toLocaleString()} sub={`其中 iscrowd ${st.crowd}`} />
          <Stat label="有关键点的人" value={st.persons.toLocaleString()} />
          <Stat label="图像描述" value={st.captions.toLocaleString()} />
        </div>
        <div>
          <div className="mb-1 text-[12px] text-muted">实例数最多的 12 个类别（val2017 真实统计）</div>
          {st.topCategories.map(([c, n]) => (
            <div key={c} className="grid grid-cols-[84px_minmax(0,1fr)_48px] items-center gap-2 text-[11.5px]">
              <span className="truncate text-muted">{c}</span>
              <div className="h-2.5 rounded-full bg-[#f1f1f0]">
                <div className="h-full rounded-full bg-cobalt" style={{ width: `${(n / st.topCategories[0][1]) * 100}%` }} />
              </div>
              <span className="text-right font-mono text-ink-2">{n.toLocaleString()}</span>
            </div>
          ))}
        </div>
        <div>
          <div className="mb-1 text-[12px] text-muted">目标尺寸（面积 &lt; 32² 为小目标）</div>
          <BarChart values={['small', 'medium', 'large'].map((k2) => st.sizes[k2] ?? 0)} labels={['小 < 32²', '中', '大 > 96²']} height={64} showValues format={(v) => v.toLocaleString()} color={(i) => ['#ea580c', '#2563eb', '#059669'][i]} />
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ Stanford Background */
export function StanfordScope({ d }: { d: DatasetsJson['stanford_bg'] }) {
  const [k, setK] = useState(0)
  const s = d.samples[k]
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-2">
        <Thumbs items={d.samples} sel={k} onSel={setK} src={(x) => x.src} />
        <ImageCompareSlider
          aspect={s.w / s.h}
          left={<img src={asset(s.src)} className="h-full w-full" alt="" />}
          right={<img src={asset(s.labels)} className="pixelated h-full w-full" alt="" />}
          leftLabel="原图"
          rightLabel="regions 标注"
        />
        <Legend items={d.classes.map((c, i) => ({ color: `rgb(${d.colors[i].join(',')})`, label: `${d.zh[i]} ${c}`, shape: 'box' as const }))} />
      </div>
      <div className="space-y-3">
        <div className="text-[12px] text-muted">全部 {d.images} 张图像的像素类别占比（真实统计）</div>
        {d.classes.map((c, i) => (
          <div key={c} className="grid grid-cols-[72px_minmax(0,1fr)_48px] items-center gap-2 text-[11.5px]">
            <span className="text-muted">{d.zh[i]}</span>
            <div className="h-3 rounded-full bg-[#f1f1f0]">
              <div className="h-full rounded-full" style={{ width: `${(d.pixelFreq[i] / Math.max(...d.pixelFreq)) * 100}%`, background: `rgb(${d.colors[i].join(',')})` }} />
            </div>
            <span className="text-right font-mono text-ink-2">{(d.pixelFreq[i] * 100).toFixed(1)}%</span>
          </div>
        ))}
        <div className="text-[11.5px] text-muted">另有 {(d.unknownFreq * 100).toFixed(2)}% 的像素标为“未知”（负值）。类别像素严重不均衡：山脉只占约 1%，训练分割模型时需要加权或采样。</div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ WIDER FACE */
const ATTR = {
  blur: { zh: '模糊', lv: ['清晰', '一般', '严重'] },
  occlusion: { zh: '遮挡', lv: ['无', '部分', '严重'] },
  pose: { zh: '姿态', lv: ['典型', '非典型'] },
  illumination: { zh: '光照', lv: ['正常', '极端'] },
} as const
type AttrKey = keyof typeof ATTR
export function WiderScope({ d }: { d: DatasetsJson['wider'] }) {
  const [k, setK] = useState(0)
  const [attr, setAttr] = useState<AttrKey>('blur')
  const s = d.samples[k]
  const colors = ['#10b981', '#f59e0b', '#ef4444']
  const st = d.stats
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-2">
        <Thumbs items={d.samples} sel={k} onSel={setK} src={(x) => x.src} />
        <div className="flex flex-wrap items-center gap-3">
          <Segmented size="sm" value={attr} onChange={setAttr} options={(Object.keys(ATTR) as AttrKey[]).map((a) => ({ value: a, label: `按${ATTR[a].zh}着色` }))} />
          <span className="font-mono text-[11.5px] text-muted">
            {s.event} · {s.faces.length} 张脸
          </span>
        </div>
        <ImageOverlay src={s.src} w={s.w} h={s.h}>
          {s.faces.map((f, i) => (
            <rect key={i} x={f.box[0]} y={f.box[1]} width={f.box[2]} height={f.box[3]} fill="none" stroke={f.invalid ? '#a1a1aa' : colors[f[attr]]} strokeWidth={Math.max(1.5, s.w / 400)} />
          ))}
        </ImageOverlay>
        <Legend items={[...ATTR[attr].lv.map((l, i) => ({ color: colors[i], label: l as string, shape: 'box' as const })), { color: '#a1a1aa', label: 'invalid', shape: 'box' as const }]} />
      </div>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <Stat label="val 图像" value={st.images.toLocaleString()} />
          <Stat label="val 人脸框" value={st.faces.toLocaleString()} />
        </div>
        <div>
          <div className="mb-1 text-[12px] text-muted">全部验证集人脸的“{ATTR[attr].zh}”属性分布</div>
          <BarChart values={Object.values(st[attr])} labels={ATTR[attr].lv as unknown as string[]} height={70} showValues format={(v) => v.toLocaleString()} color={(i) => colors[i]} />
        </div>
        <div>
          <div className="mb-1 text-[12px] text-muted">人脸高度分布（像素）</div>
          <BarChart values={st.heightHist} labels={st.heightBins.slice(0, -1).map((b, i) => (i === st.heightBins.length - 2 ? `≥${b}` : `${b}–${st.heightBins[i + 1]}`))} height={80} showValues format={(v) => v.toLocaleString()} color="#2563eb" />
          <div className="mt-1 text-[11.5px] text-muted">约一半（49.8%）的人脸高度不足 20 像素，三分之二不足 30 像素——这就是 WIDER FACE 被视为最难的人脸检测基准之一的原因。</div>
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ LFW */
export function LfwScope({ d }: { d: DatasetsJson['lfw'] }) {
  const people = Array.from(new Set(d.samples.map((s) => s.person)))
  return (
    <div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {people.map((p) => (
          <div key={p} className="rounded-[10px] border border-line-soft bg-[#fcfcfb] p-2">
            <div className="mb-1.5 text-[12.5px] font-medium text-ink">{p.replace(/_/g, ' ')}</div>
            <div className="grid grid-cols-4 gap-1">
              {d.samples
                .filter((s) => s.person === p)
                .map((s) => (
                  <img key={s.file} src={asset(s.src)} title={s.file} className="aspect-square w-full rounded-md object-cover" alt="" />
                ))}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-3 text-[12.5px] leading-relaxed text-ink-2">
        同一个人在不同年份、场合、光照、表情和姿态下的新闻照片——“in the wild”。实例级标注只回答“是谁”，所以 LFW 常用于验证（1:1）任务：标准协议给出 6,000 对图像，判断每对是不是同一个人。
      </div>
    </div>
  )
}
