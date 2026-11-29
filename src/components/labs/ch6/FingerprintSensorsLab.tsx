import { useState } from 'react'
import { Loading } from '@/components/common/Figure'
import { LabCard } from '@/components/common/LabCard'
import { Badge, Segmented } from '@/components/common/controls'
import { asset } from '@/lib/assets'
import { useJson } from '@/lib/hooks'

interface FVC {
  competition: string
  db: string
  kind: string
  zh: string
  device: string
  spec: string
  images: { src: string; file: string; w: number; h: number }[]
}

/* chp6 p15–p17 */
const PHONE = [
  {
    k: '电容式',
    how: '手指的脊（凸起）与谷（凹陷）接触传感器时电容值不同，传感器“感受”指纹起伏。',
    pro: '功耗极低、低温稳定、技术成熟、成本最低',
    con: '受外观和交互限制，不适合追求极高屏占比的全面屏',
    use: '中低端（LCD 屏）与折叠屏手机',
    fvc: 'capacitive',
  },
  {
    k: '光学式',
    how: '利用 OLED 屏幕自身发光照亮手指，屏下微型传感器拍下指纹反射光形成的 2D 图像。',
    pro: '成本较低、产业链成熟，是最普及的屏下方案',
    con: '湿手或强光下识别率显著下降；基于 2D 图像，更易被伪造',
    use: '中高端机型主流（OLED 屏）',
    fvc: 'optical',
  },
  {
    k: '超声波式',
    how: '发射高频超声波穿透屏幕，根据脊与谷对声波的不同反射构建 3D 指纹模型。',
    pro: '湿手、油污、贴膜下依然稳定；3D 信息更难伪造；速度快',
    con: '成本最高；对贴膜厚度较敏感',
    use: '高端旗舰标配，并向中端下沉',
    fvc: null,
  },
]

export default function FingerprintSensorsLab() {
  const meta = useJson<FVC[]>('assets/ch6/fvc/fvc.json')
  const [sel, setSel] = useState(0)
  if (!meta.data) return <LabCard eyebrow="LAB 6.3a" title="指纹采集"><Loading /></LabCard>
  const p = PHONE[sel]
  return (
    <LabCard
      eyebrow="LAB 6.3a · 采集传感器"
      title="同样是指纹，不同传感器“看到”的图像差别很大"
      subtitle="上排：FVC 竞赛中四种真实传感器采集的指纹（每列同一根手指的两次按压）。下排：讲义中手机指纹传感器的三种类型。"
      accent="jade"
      notes="FVC 每届的 4 个数据库来自不同的志愿者，因此不同列中编号相同的手指并不是同一根手指。FVC 中没有超声波传感器的数据；第 4 个合成库（SFinGe）本站未使用。"
      source="FVC2000 Db1_b / Db2_b · FVC2004 DB1_B / DB3_B（各取手指 101 的第 1、2 次按压）"
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {meta.data.map((d) => (
          <div key={d.db + d.competition} className={`rounded-[12px] border p-2 transition-colors ${PHONE[sel].fvc === d.kind ? 'border-jade-line bg-jade-soft' : 'border-line-soft bg-[#fcfcfb]'}`}>
            <div className="mb-1.5 flex items-center justify-between gap-1">
              <span className="text-[12.5px] font-semibold text-ink">{d.zh}</span>
              <Badge accent={d.kind === 'thermal' ? 'signal' : d.kind === 'capacitive' ? 'cobalt' : 'jade'}>{d.kind}</Badge>
            </div>
            <div className="grid grid-cols-2 gap-1">
              {d.images.slice(0, 2).map((im) => (
                <img key={im.src} src={asset(im.src)} className="aspect-[3/4] w-full rounded-md border border-line bg-white object-contain" alt={im.file} title={im.file} />
              ))}
            </div>
            <div className="mt-1.5 text-[11px] leading-snug text-muted">
              {d.device}
              <br />
              <span className="font-mono">{d.spec}</span>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-5 grid gap-4 border-t border-line-soft pt-4 md:grid-cols-[auto_minmax(0,1fr)]">
        <Segmented size="sm" value={sel} onChange={setSel} accent="jade" options={PHONE.map((x, i) => ({ value: i, label: x.k }))} />
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="text-[13px] leading-relaxed text-ink-2">
            <b className="text-ink">工作原理：</b>
            {p.how}
          </div>
          <div className="space-y-1 text-[12.5px] leading-relaxed">
            <div>
              <span className="text-jade">✓ 优势</span> <span className="text-ink-2">{p.pro}</span>
            </div>
            <div>
              <span className="text-signal">✗ 局限</span> <span className="text-ink-2">{p.con}</span>
            </div>
            <div>
              <span className="text-muted">适用</span> <span className="text-ink-2">{p.use}</span>
            </div>
            {p.fvc && <div className="text-[12px] text-jade-strong">上排已高亮同类传感器的 FVC 样本。</div>}
          </div>
        </div>
      </div>
    </LabCard>
  )
}
