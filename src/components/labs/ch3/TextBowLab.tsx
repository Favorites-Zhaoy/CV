import { useMemo, useState } from 'react'
import { LabCard } from '@/components/common/LabCard'
import { MathBlock } from '@/components/common/MathBlock'
import { Segmented, Toggle } from '@/components/common/controls'
import { categorical } from '@/lib/canvas'

/* The example of chp3 p11, verbatim. */
const DICT = ['鸟', '以为', '鱼', '举', '在空中', '是', '慈善', '举动', '人们', '可以', '争取', '自由', '不能', '恢复', '生命', '漫长', '短暂']
const DB = ['鸟以为把鱼举在空中是一种慈善的举动。', '人们可以争取自由，但却永远不能恢复自由。', '生命漫长也短暂。']
const QUERY = '海很宽阔任凭鱼儿游来游去，天空很高任凭鸟儿飞来飞去'

interface Tok {
  text: string
  word: number // -1 = not in dictionary
}

/** forward maximum matching against the dictionary (+ optional synonym used by the slide) */
function tokenize(s: string, synonym: boolean): Tok[] {
  const pats: { p: string; w: number }[] = DICT.map((p, w) => ({ p, w }))
  if (synonym) pats.push({ p: '天空', w: DICT.indexOf('在空中') })
  pats.sort((a, b) => b.p.length - a.p.length)
  const out: Tok[] = []
  let i = 0
  let buf = ''
  while (i < s.length) {
    const m = pats.find((x) => s.startsWith(x.p, i))
    if (m) {
      if (buf) out.push({ text: buf, word: -1 })
      buf = ''
      out.push({ text: m.p, word: m.w })
      i += m.p.length
    } else {
      buf += s[i]
      i++
    }
  }
  if (buf) out.push({ text: buf, word: -1 })
  return out
}

const hist = (t: Tok[]) => {
  const h = new Array(DICT.length).fill(0)
  t.forEach((x) => x.word >= 0 && h[x.word]++)
  return h
}

function Sentence({ toks }: { toks: Tok[] }) {
  return (
    <span className="text-[14px] leading-loose">
      {toks.map((t, i) =>
        t.word < 0 ? (
          <span key={i} className="text-faint">
            {t.text}
          </span>
        ) : (
          <span key={i} className="mx-px rounded px-0.5 font-medium" style={{ background: `${categorical(t.word)}22`, color: categorical(t.word), boxShadow: `inset 0 -2px 0 ${categorical(t.word)}` }}>
            {t.text}
          </span>
        ),
      )}
    </span>
  )
}

function HistRow({ h, label, highlight }: { h: number[]; label: string; highlight?: boolean }) {
  return (
    <div className={`grid grid-cols-[86px_minmax(0,1fr)] items-center gap-2 rounded-md px-2 py-1 ${highlight ? 'bg-jade-soft' : ''}`}>
      <span className="text-[12px] font-medium text-ink-2">{label}</span>
      <div className="grid gap-[2px]" style={{ gridTemplateColumns: `repeat(${DICT.length}, minmax(0,1fr))` }}>
        {h.map((v, i) => (
          <div key={i} className="flex h-7 flex-col items-center justify-end rounded-[3px] bg-[#f4f4f5]">
            <div className="w-full rounded-[3px]" style={{ height: `${v * 45}%`, background: categorical(i), opacity: v ? 1 : 0 }} />
          </div>
        ))}
      </div>
      <span />
      <div className="grid font-mono text-[10.5px] text-ink-2" style={{ gridTemplateColumns: `repeat(${DICT.length}, minmax(0,1fr))` }}>
        {h.map((v, i) => (
          <span key={i} className="text-center">
            {v}
          </span>
        ))}
      </div>
    </div>
  )
}

export default function TextBowLab() {
  const [synonym, setSynonym] = useState(true)
  const [step, setStep] = useState<1 | 2 | 3>(3)
  const dbT = useMemo(() => DB.map((s) => tokenize(s, synonym)), [synonym])
  const qT = useMemo(() => tokenize(QUERY, synonym), [synonym])
  const hs = dbT.map(hist)
  const hq = hist(qT)
  const d2 = hs.map((h) => h.reduce((s, v, i) => s + (v - hq[i]) ** 2, 0))
  const best = d2.indexOf(Math.min(...d2))

  return (
    <LabCard
      eyebrow="LAB 3.2a · 文本词袋"
      title="在 3 个句子中检索与查询句最相近的一句"
      subtitle="讲义 p11 的例子原样复现：计算词典 → 每句表示成词典直方图 → 比较欧氏距离。"
      accent="signal"
      toolbar={
        <Segmented
          size="sm"
          value={step}
          onChange={setStep}
          accent="signal"
          options={[
            { value: 1, label: '① 计算词典' },
            { value: 2, label: '② 直方图' },
            { value: 3, label: '③ 欧氏距离' },
          ]}
        />
      }
      notes={
        <>
          分词用词典的正向最大匹配。讲义把查询句中的“天空”计为词典项“在空中”；关掉开关改为严格字符串匹配，最近的句子会从第 1 句变为第 3 句——词袋表示对词典与匹配规则非常敏感，而且完全丢失了词序与语义。
        </>
      }
    >
      <div className="mb-3 flex flex-wrap items-center gap-4">
        <Toggle checked={synonym} onChange={setSynonym} label="按讲义把“天空”计入“在空中”" accent="signal" />
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div className="space-y-2">
          <div className="rounded-[12px] border border-signal-line bg-signal-soft px-3 py-2">
            <div className="eyebrow text-signal">查询句</div>
            <Sentence toks={qT} />
          </div>
          {dbT.map((t, i) => (
            <div key={i} className={`rounded-[12px] border px-3 py-2 transition-colors ${step === 3 && i === best ? 'border-jade-line bg-jade-soft' : 'border-line-soft bg-[#fcfcfb]'}`}>
              <div className="eyebrow text-faint">句子 {i + 1}</div>
              <Sentence toks={t} />
            </div>
          ))}
        </div>
        <div>
          {step === 1 && (
            <div>
              <div className="mb-2 text-[12.5px] text-muted">词典（17 个词，按讲义顺序）</div>
              <div className="flex flex-wrap gap-1.5">
                {DICT.map((w, i) => (
                  <span key={w} className="rounded-md border px-2 py-1 text-[13px]" style={{ borderColor: `${categorical(i)}55`, color: categorical(i), background: `${categorical(i)}10` }}>
                    <span className="mr-1 font-mono text-[10.5px] opacity-70">{i + 1}</span>
                    {w}
                  </span>
                ))}
              </div>
            </div>
          )}
          {step >= 2 && (
            <div className="space-y-1">
              <HistRow h={hq} label="查询句" />
              {hs.map((h, i) => (
                <HistRow key={i} h={h} label={`句子 ${i + 1}`} highlight={step === 3 && i === best} />
              ))}
            </div>
          )}
          {step === 3 && (
            <div className="mt-3 space-y-1">
              {d2.map((v, i) => (
                <div key={i} className={`flex items-center justify-between rounded-md px-3 py-1.5 ${i === best ? 'bg-jade text-white' : 'bg-[#f4f4f5] text-ink-2'}`}>
                  <span className="text-[13px]">查询句 ↔ 句子 {i + 1}</span>
                  <MathBlock tex={`\\sqrt{${v}}\\approx${Math.sqrt(v).toFixed(3)}`} className={i === best ? '[&_.katex]:text-white' : ''} />
                </div>
              ))}
              <div className="pt-1 text-[12.5px] text-ink-2">
                距离最小的是<b>句子 {best + 1}</b>，因此返回它。
              </div>
            </div>
          )}
        </div>
      </div>
    </LabCard>
  )
}
