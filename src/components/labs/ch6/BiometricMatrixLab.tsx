import { useState } from 'react'
import { LabCard } from '@/components/common/LabCard'

/* chp6 p11 — 生物特征识别比较（高 / 中 / 低），原表照录 */
const DIMS = ['普遍性', '唯一性', '稳定性', '可采集性', '准确性', '安全性']
const TRAITS: { name: string; v: string[]; kind: '生理' | '行为' }[] = [
  { name: '脸像', v: ['高', '低', '中', '高', '低', '低'], kind: '生理' },
  { name: '指纹', v: ['中', '高', '高', '中', '高', '中'], kind: '生理' },
  { name: '手形', v: ['中', '中', '中', '高', '中', '中'], kind: '生理' },
  { name: '虹膜', v: ['高', '高', '高', '中', '高', '高'], kind: '生理' },
  { name: '视网膜', v: ['高', '高', '中', '低', '高', '高'], kind: '生理' },
  { name: '笔迹', v: ['低', '低', '低', '高', '低', '低'], kind: '行为' },
  { name: '语音', v: ['中', '低', '低', '中', '低', '低'], kind: '行为' },
  { name: '步态', v: ['中', '低', '低', '高', '低', '中'], kind: '行为' },
]
const SCORE: Record<string, number> = { 低: 1, 中: 2, 高: 3 }
const COLORS = ['#2563eb', '#ea580c', '#059669']
const BG: Record<string, string> = { 高: '#d1fae5', 中: '#fef3c7', 低: '#fee2e2' }
const FG: Record<string, string> = { 高: '#047857', 中: '#b45309', 低: '#b91c1c' }

function Radar({ sel }: { sel: string[] }) {
  const R = 110
  const C = 140
  const pt = (i: number, v: number) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / DIMS.length
    return [C + (R * v * Math.cos(a)) / 3, C + (R * v * Math.sin(a)) / 3]
  }
  return (
    <svg viewBox="0 0 280 280" className="w-full max-w-[320px]">
      {[1, 2, 3].map((l) => (
        <polygon key={l} points={DIMS.map((_, i) => pt(i, l).join(',')).join(' ')} fill="none" stroke="#e4e4e7" />
      ))}
      {DIMS.map((d, i) => {
        const [x, y] = pt(i, 3.45)
        const [x2, y2] = pt(i, 3)
        return (
          <g key={d}>
            <line x1={C} y1={C} x2={x2} y2={y2} stroke="#e4e4e7" />
            <text x={x} y={y + 4} fontSize={11} textAnchor="middle" fill="#52525b">
              {d}
            </text>
          </g>
        )
      })}
      {sel.map((n, k) => {
        const t = TRAITS.find((x) => x.name === n)!
        return <polygon key={n} points={t.v.map((v, i) => pt(i, SCORE[v]).join(',')).join(' ')} fill={COLORS[k]} fillOpacity={0.15} stroke={COLORS[k]} strokeWidth={2} />
      })}
      {['低', '中', '高'].map((l, i) => (
        <text key={l} x={C + 4} y={C - ((i + 1) * R) / 3 + 4} fontSize={9} fill="#a1a1aa">
          {l}
        </text>
      ))}
    </svg>
  )
}

export default function BiometricMatrixLab() {
  const [sel, setSel] = useState(['虹膜', '指纹', '脸像'])
  const toggle = (n: string) =>
    setSel((s) => (s.includes(n) ? s.filter((x) => x !== n) : s.length >= 3 ? [...s.slice(1), n] : [...s, n]))
  return (
    <LabCard
      eyebrow="LAB 6.2 · 生物特征多维比较"
      title="8 种生物特征 × 6 个维度：没有完美的特征，只有合适的场景"
      subtitle="点击表格中的行，最多选 3 种特征在雷达图中叠加比较（高 = 3，中 = 2，低 = 1）。"
      accent="jade"
      notes="数值为讲义第 6 章 p11 的定性评级原样照录。虹膜在唯一性、稳定性、准确性、安全性上都是“高”，但可采集性只有“中”——需要专用的近红外设备和用户配合；脸像最易采集，却最容易受光照、姿态与伪造攻击影响。"
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div className="overflow-x-auto">
          <table className="w-full border-separate border-spacing-[3px] text-[12.5px]">
            <thead>
              <tr>
                <th className="text-left text-[11.5px] font-medium text-muted">特征</th>
                {DIMS.map((d) => (
                  <th key={d} className="px-1 text-[11.5px] font-medium text-muted">
                    {d}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {TRAITS.map((t) => {
                const k = sel.indexOf(t.name)
                return (
                  <tr key={t.name} onClick={() => toggle(t.name)} className="cursor-pointer">
                    <td className="rounded-md px-2 py-1.5 font-medium whitespace-nowrap" style={{ background: k >= 0 ? `${COLORS[k]}18` : '#fafafa', color: k >= 0 ? COLORS[k] : '#3f3f46', boxShadow: k >= 0 ? `inset 3px 0 0 ${COLORS[k]}` : undefined }}>
                      {t.name}
                      <span className="ml-1.5 text-[10.5px] text-faint">{t.kind}</span>
                    </td>
                    {t.v.map((v, i) => (
                      <td key={i} className="rounded-md py-1.5 text-center font-medium" style={{ background: BG[v], color: FG[v] }}>
                        {v}
                      </td>
                    ))}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <div className="flex flex-col items-center gap-3">
          <Radar sel={sel} />
          <div className="flex flex-wrap justify-center gap-3 text-[12.5px]">
            {sel.map((n, k) => (
              <span key={n} className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: COLORS[k] }} />
                {n}（总分 {TRAITS.find((x) => x.name === n)!.v.reduce((s, v) => s + SCORE[v], 0)}）
              </span>
            ))}
          </div>
          <div className="w-full rounded-[12px] border border-line-soft bg-[#fcfcfb] p-3 text-[12.5px] leading-relaxed text-ink-2">
            <b>工作模式：</b>注册（采集模板入库）→ 验证（1:1，你是你声称的那个人吗？）→ 辨识（1:N，你是库中的谁？）。辨识要与库中每个模板比较，库越大，对 FAR 的要求越苛刻。
          </div>
        </div>
      </div>
    </LabCard>
  )
}
