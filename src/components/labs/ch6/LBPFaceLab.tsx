import { useMemo, useState } from 'react'
import { Loading } from '@/components/common/Figure'
import { LabCard } from '@/components/common/LabCard'
import { Badge, Slider, Stat } from '@/components/common/controls'
import { asset } from '@/lib/assets'
import { chiSquare, lbpImage, UNIFORM_MAP } from '@/lib/cv/lbp'
import { useAsync, useJson } from '@/lib/hooks'
import { loadImage, readPixels, toGray } from '@/lib/image'

export interface FaceMeta {
  dim: number
  sprite: string
  tile: number
  cols: number
  faces: { person: string; file: string }[]
  embeddings: number[][]
  pca: [number, number][]
  pcaVar: number[]
  hopkins: number
  genuine: number[]
  impostor: number[]
}

export function Tile({ meta, i, size = 64, ring }: { meta: FaceMeta; i: number; size?: number; ring?: string }) {
  const rows = Math.ceil(meta.faces.length / meta.cols)
  return (
    <span
      className="block shrink-0 rounded-[6px]"
      title={meta.faces[i].file}
      style={{
        width: size,
        height: size,
        backgroundImage: `url(${asset(meta.sprite)})`,
        backgroundSize: `${meta.cols * 100}% ${rows * 100}%`,
        backgroundPosition: `${((i % meta.cols) / (meta.cols - 1)) * 100}% ${(Math.floor(i / meta.cols) / (rows - 1)) * 100}%`,
        boxShadow: ring ? `0 0 0 2.5px ${ring}` : undefined,
      }}
    />
  )
}

export default function LBPFaceLab() {
  const meta = useJson<FaceMeta>('assets/ch6/facenet/facenet-lfw.json')
  const sprite = useAsync(async () => (meta.data ? readPixels(await loadImage(meta.data.sprite)) : null), [meta.data?.sprite])
  const [grid, setGrid] = useState(7)
  const [probe, setProbe] = useState(10)

  const feats = useMemo(() => {
    if (!meta.data || !sprite.data) return null
    const T = meta.data.tile
    return meta.data.faces.map((_, i) => {
      const x0 = (i % meta.data!.cols) * T
      const y0 = Math.floor(i / meta.data!.cols) * T
      const id = new ImageData(T, T)
      for (let y = 0; y < T; y++)
        for (let x = 0; x < T; x++) {
          const s = ((y0 + y) * sprite.data!.width + x0 + x) * 4
          const d = (y * T + x) * 4
          id.data[d] = sprite.data!.data[s]
          id.data[d + 1] = sprite.data!.data[s + 1]
          id.data[d + 2] = sprite.data!.data[s + 2]
          id.data[d + 3] = 255
        }
      const codes = lbpImage(toGray(id))
      const f: number[] = []
      const cs = T / grid
      for (let gy = 0; gy < grid; gy++)
        for (let gx = 0; gx < grid; gx++) {
          const h = new Array(59).fill(0)
          let n = 0
          for (let y = Math.round(gy * cs); y < Math.round((gy + 1) * cs); y++)
            for (let x = Math.round(gx * cs); x < Math.round((gx + 1) * cs); x++) {
              h[UNIFORM_MAP[codes[y * T + x]]]++
              n++
            }
          f.push(...h.map((v) => v / n))
        }
      return f
    })
  }, [meta.data, sprite.data, grid])

  const evalRes = useMemo(() => {
    if (!feats || !meta.data) return null
    const n = feats.length
    const D: number[][] = Array.from({ length: n }, () => new Array(n).fill(0))
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) D[i][j] = D[j][i] = chiSquare(feats[i], feats[j])
    const persons = meta.data.faces.map((f) => f.person)
    const emb = meta.data.embeddings
    let lbpOk = 0
    let fnOk = 0
    let counted = 0
    for (let i = 0; i < n; i++) {
      if (persons.filter((p) => p === persons[i]).length < 2) continue
      counted++
      let best = -1
      let bd = Infinity
      let bestE = -1
      let be = Infinity
      for (let j = 0; j < n; j++) {
        if (j === i) continue
        if (D[i][j] < bd) {
          bd = D[i][j]
          best = j
        }
        const e = Math.hypot(...emb[i].map((v, k) => v - emb[j][k]))
        if (e < be) {
          be = e
          bestE = j
        }
      }
      if (persons[best] === persons[i]) lbpOk++
      if (persons[bestE] === persons[i]) fnOk++
    }
    return { D, lbp: lbpOk / counted, fn: fnOk / counted, counted }
  }, [feats, meta.data])

  if (!meta.data || !evalRes) return <LabCard eyebrow="LAB 6.5b · LBP 人脸识别" title="LBP 人脸识别"><Loading /></LabCard>
  const m = meta.data
  const ranked = evalRes.D[probe]
    .map((d, j) => [d, j] as const)
    .filter(([, j]) => j !== probe)
    .sort((a, b) => a[0] - b[0])
    .slice(0, 6)
  return (
    <LabCard
      eyebrow="LAB 6.5b · 基于 LBP 的人脸识别"
      title="对齐 → 分块 LBP → 直方图拼接 → 卡方距离"
      subtitle="在 130 张已对齐的真实 LFW 人脸上运行讲义 p63–p65 的方法。点击任意人脸作为查询，右侧按卡方距离列出最相似的 6 张；并对所有人脸做留一法测试，与 FaceNet 嵌入对比。"
      accent="jade"
      notes={`人脸由 FaceNet 项目的 MTCNN 对齐裁剪（160→80 px）。每块计算 59 维均衡 LBP 直方图（归一化），${grid}×${grid} 块共 ${grid * grid * 59} 维。留一法：每张脸在其余 129 张中找最近邻，看是否为同一人（只统计库中有同一人其他照片的 ${evalRes.counted} 张）。`}
      source="LFW · 17 位人物 130 张照片"
    >
      <div className="mb-4 grid gap-4 md:grid-cols-[minmax(0,280px)_auto_auto] md:items-end">
        <Slider label="分块网格 m × m" value={grid} min={2} max={10} onChange={setGrid} format={(v) => `${v}×${v}`} accent="jade" />
        <Stat label="LBP 留一法 Rank-1" value={(evalRes.lbp * 100).toFixed(1)} unit="%" accent="jade" />
        <Stat label="FaceNet 嵌入 Rank-1" value={(evalRes.fn * 100).toFixed(1)} unit="%" accent="signal" sub="同一批人脸，欧氏距离" />
      </div>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="scrollbar-thin grid max-h-[340px] grid-cols-10 gap-1 overflow-y-auto rounded-[10px] border border-line-soft p-1.5">
          {m.faces.map((_, i) => (
            <button key={i} type="button" onClick={() => setProbe(i)} className="aspect-square">
              <Tile meta={m} i={i} size={44} ring={i === probe ? '#ea580c' : undefined} />
            </button>
          ))}
        </div>
        <div>
          <div className="mb-2 flex items-center gap-3">
            <Tile meta={m} i={probe} size={72} ring="#ea580c" />
            <div>
              <div className="text-[13px] font-semibold text-ink">查询：{m.faces[probe].person.replace(/_/g, ' ')}</div>
              <div className="font-mono text-[11px] text-muted">{m.faces[probe].file}</div>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {ranked.map(([d, j], r) => {
              const same = m.faces[j].person === m.faces[probe].person
              return (
                <div key={j} className="flex flex-col items-center gap-1">
                  <Tile meta={m} i={j} size={64} ring={same ? '#10b981' : '#ef4444'} />
                  <span className="font-mono text-[10.5px] text-muted">
                    #{r + 1} χ²={d.toFixed(2)}
                  </span>
                  {same ? <Badge accent="jade">同一人</Badge> : <Badge accent="signal">不同人</Badge>}
                </div>
              )
            })}
          </div>
          <div className="mt-3 rounded-[12px] border border-line-soft bg-[#fcfcfb] p-3 text-[12.5px] leading-relaxed text-ink-2">
            LBP 对单调光照变化稳健、计算简单，但它只描述局部纹理：姿态、表情、拍摄条件差异大时（LFW 的典型情况），同一人的两张照片纹理可能相差很远。网格太粗丢失空间信息，太细则对未对齐误差敏感——试着拖动网格大小观察 Rank-1 的变化。
          </div>
        </div>
      </div>
    </LabCard>
  )
}
