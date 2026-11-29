import { ArrowLeft, ArrowRight, BookOpen, Database, FlaskConical, Layers } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { LazyLab } from '@/components/common/LazyLab'
import { MathBlock, RichText } from '@/components/common/MathBlock'
import { CHAPTERS, getChapter, HALL_IDS } from '@/data/chapters'
import { DATASETS } from '@/data/datasets'
import type { Accent, ChapterMeta, SectionMeta } from '@/types/curriculum'

const ACC: Record<Accent, { text: string; bg: string; soft: string; line: string; dot: string }> = {
  cobalt: { text: 'text-cobalt', bg: 'bg-cobalt', soft: 'bg-cobalt-soft', line: 'border-cobalt-line', dot: '#2563eb' },
  signal: { text: 'text-signal', bg: 'bg-signal', soft: 'bg-signal-soft', line: 'border-signal-line', dot: '#ea580c' },
  jade: { text: 'text-jade', bg: 'bg-jade', soft: 'bg-jade-soft', line: 'border-jade-line', dot: '#059669' },
}

function ChapterHero({ ch }: { ch: ChapterMeta }) {
  const labs = ch.sections.reduce((n, s) => n + s.labs.length, 0)
  const datasets = new Set(ch.sections.flatMap((s) => s.specimens?.map((x) => x.dataset) ?? []))
  const a = ACC[ch.accent]
  return (
    <div className="grid-paper border-b border-line bg-white">
      <div className="mx-auto grid max-w-[1320px] gap-8 px-4 pt-12 pb-10 sm:px-6 lg:grid-cols-[1.35fr_1fr] lg:pt-16">
        <div className="animate-fade-up">
          <div className={`eyebrow ${a.text}`}>
            Chapter {String(ch.no).padStart(2, '0')} · {ch.en}
          </div>
          <h1 className="mt-3 text-[38px] leading-[1.1] font-semibold tracking-[-0.02em] text-ink sm:text-[46px]">{ch.title}</h1>
          <p className="mt-3 text-[18px] text-ink-2">{ch.tagline}</p>
          <p className="prose-atlas mt-4 max-w-2xl">{ch.summary}</p>
        </div>
        <div className="grid grid-cols-2 gap-3 self-end">
          {[
            { icon: <Layers size={15} />, k: '知识小节', v: ch.sections.length },
            { icon: <FlaskConical size={15} />, k: '白盒实验台', v: labs },
            { icon: <Database size={15} />, k: '真实数据集', v: datasets.size },
            { icon: <BookOpen size={15} />, k: '讲义来源', v: ch.ppt.split('·')[0].trim(), small: ch.ppt.split('·').slice(1).join('·') },
          ].map((s) => (
            <div key={s.k} className="card px-4 py-3">
              <div className="flex items-center gap-1.5 text-[12px] text-muted">
                <span className={a.text}>{s.icon}</span>
                {s.k}
              </div>
              <div className="mt-1 font-mono text-[24px] font-semibold text-ink">{s.v}</div>
              {s.small && <div className="text-[11.5px] text-muted">{s.small}</div>}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function SectionNav({ ch, active }: { ch: ChapterMeta; active: string }) {
  const a = ACC[ch.accent]
  return (
    <div className="sticky top-14 z-30 border-b border-line bg-paper/90 backdrop-blur-md">
      <div className="scrollbar-thin mx-auto flex max-w-[1320px] gap-1 overflow-x-auto px-4 py-2 sm:px-6">
        {ch.sections.map((s) => {
          const on = s.id === active
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => document.getElementById(`sec-${s.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-[12.5px] transition-all ${
                on ? `${a.line} ${a.soft} ${a.text} font-semibold` : 'border-transparent text-muted hover:bg-white hover:text-ink-2'
              }`}
            >
              <span className="font-mono text-[11px] opacity-70">{s.no}</span>
              {s.title.split('：')[0]}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function PartLabel({ n, title, en, accent }: { n: string; title: string; en: string; accent: Accent }) {
  return (
    <div className="mb-3 flex items-center gap-3">
      <span className={`flex h-6 w-6 items-center justify-center rounded-full font-mono text-[11px] font-semibold text-white ${ACC[accent].bg}`}>{n}</span>
      <span className="text-[14px] font-semibold text-ink">{title}</span>
      <span className="eyebrow text-faint">{en}</span>
      <span className="h-px flex-1 bg-line" />
    </div>
  )
}

function Principle({ s, accent }: { s: SectionMeta; accent: Accent }) {
  const p = s.principle
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <div className="card min-w-0 p-5">
        {p.steps && (
          <ol className="mb-4 flex flex-wrap items-center gap-1.5">
            {p.steps.map((t, i) => (
              <li key={i} className="flex items-center gap-1.5">
                <span className={`rounded-md border px-2 py-0.5 text-[12px] ${ACC[accent].line} ${ACC[accent].soft} ${ACC[accent].text}`}>
                  <span className="mr-1 font-mono text-[10.5px] opacity-70">{i + 1}</span>
                  {t}
                </span>
                {i < p.steps!.length - 1 && <ArrowRight size={12} className="text-faint" />}
              </li>
            ))}
          </ol>
        )}
        <ul className="prose-atlas space-y-2.5">
          {p.points.map((t, i) => (
            <li key={i} className="flex gap-2.5">
              <span className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: ACC[accent].dot }} />
              <span>
                <RichText text={t} />
              </span>
            </li>
          ))}
        </ul>
      </div>
      {p.formulas && p.formulas.length > 0 && (
        <div className="flex min-w-0 flex-col gap-3">
          {p.formulas.map((f, i) => (
            <div key={i} className="card px-4 py-4">
              <MathBlock tex={f.tex} caption={f.caption ? <RichText text={f.caption} /> : undefined} />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function Specimens({ s }: { s: SectionMeta }) {
  if (!s.specimens?.length) return null
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {s.specimens.map((sp) => {
        const d = DATASETS[sp.dataset]
        return (
          <Link
            key={sp.dataset}
            to={`/datasets?focus=${sp.dataset}`}
            className="group card flex items-start gap-3 p-4 transition-all hover:-translate-y-0.5 hover:shadow-[var(--shadow-lift)]"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#f4f4f5] text-ink-2">
              <Database size={16} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-2">
                <span className="font-semibold text-ink">{d.name}</span>
                <span className="font-mono text-[11px] text-faint">{d.year}</span>
              </div>
              <div className="mt-0.5 text-[12.5px] leading-relaxed text-muted">{sp.note}</div>
            </div>
            <ArrowRight size={15} className="mt-1 shrink-0 text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-ink-2" />
          </Link>
        )
      })}
    </div>
  )
}

function SectionBlock({ s, ch }: { s: SectionMeta; ch: ChapterMeta }) {
  return (
    <section id={`sec-${s.id}`} className="scroll-mt-28 border-b border-line-soft py-14 first:pt-10">
      <header className="mb-7 grid gap-4 md:grid-cols-[auto_1fr_auto] md:items-end">
        <div className={`font-mono text-[40px] leading-none font-semibold tracking-tight ${ACC[ch.accent].text}`}>{s.no}</div>
        <div>
          <div className="eyebrow text-faint">{s.en}</div>
          <h2 className="mt-1 text-[24px] leading-tight font-semibold tracking-[-0.01em] text-ink">{s.title}</h2>
          <p className="mt-1.5 max-w-3xl text-[14.5px] leading-relaxed text-ink-2">{s.lead}</p>
        </div>
        {s.ppt && (
          <span className="inline-flex items-center gap-1.5 self-start rounded-full border border-line bg-white px-2.5 py-1 text-[11.5px] text-muted md:self-end">
            <BookOpen size={12} /> {s.ppt}
          </span>
        )}
      </header>

      <PartLabel n="1" title="原理图解" en="Principle" accent={ch.accent} />
      <Principle s={s} accent={ch.accent} />

      <div className="mt-10">
        <PartLabel n="2" title="白盒实验台" en="White-box Lab" accent={ch.accent} />
        <div className="space-y-6">
          {s.labs.map((k) => (
            <LazyLab key={k} name={k} />
          ))}
        </div>
      </div>

      {s.specimens && s.specimens.length > 0 && (
        <div className="mt-10">
          <PartLabel n="3" title="数据集标本" en="Specimens" accent={ch.accent} />
          <Specimens s={s} />
        </div>
      )}
    </section>
  )
}

function useActiveSection(ids: string[]) {
  const [active, setActive] = useState(ids[0])
  useEffect(() => {
    setActive(ids[0])
    const els = ids.map((id) => document.getElementById(`sec-${id}`)).filter(Boolean) as HTMLElement[]
    const io = new IntersectionObserver(
      (entries) => {
        const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
        if (vis[0]) setActive(vis[0].target.id.replace('sec-', ''))
      },
      { rootMargin: '-120px 0px -60% 0px' },
    )
    els.forEach((e) => io.observe(e))
    return () => io.disconnect()
  }, [ids])
  return active
}

export default function ChapterPage() {
  const { id } = useParams()
  const ch = getChapter(id)
  const ids = useMemo(() => ch?.sections.map((s) => s.id) ?? [], [ch])
  const active = useActiveSection(ids)
  if (!ch || ch.id === 'ch1') return <Navigate to="/" replace />
  const k = HALL_IDS.indexOf(ch.id)
  const prev = k > 0 ? CHAPTERS.find((c) => c.id === HALL_IDS[k - 1]) : CHAPTERS[0]
  const next = k < HALL_IDS.length - 1 ? CHAPTERS.find((c) => c.id === HALL_IDS[k + 1]) : null

  return (
    <div>
      <ChapterHero ch={ch} />
      <SectionNav ch={ch} active={active} />
      <div className="mx-auto max-w-[1320px] px-4 sm:px-6">
        {ch.sections.map((s) => (
          <SectionBlock key={s.id} s={s} ch={ch} />
        ))}

        <nav className="mt-12 grid gap-4 md:grid-cols-2">
          {prev && (
            <Link to={prev.id === 'ch1' ? '/' : `/chapter/${prev.id}`} className="group card flex items-center gap-4 p-5 hover:shadow-[var(--shadow-lift)]">
              <ArrowLeft size={18} className="text-faint transition-transform group-hover:-translate-x-0.5" />
              <div>
                <div className="eyebrow text-faint">Previous · Ch.{prev.no}</div>
                <div className="font-semibold text-ink">{prev.title}</div>
              </div>
            </Link>
          )}
          {next ? (
            <Link to={`/chapter/${next.id}`} className="group card flex items-center justify-end gap-4 p-5 text-right hover:shadow-[var(--shadow-lift)] md:col-start-2">
              <div>
                <div className="eyebrow text-faint">Next · Ch.{next.no}</div>
                <div className="font-semibold text-ink">{next.title}</div>
              </div>
              <ArrowRight size={18} className="text-faint transition-transform group-hover:translate-x-0.5" />
            </Link>
          ) : (
            <Link to="/datasets" className="group card flex items-center justify-end gap-4 p-5 text-right hover:shadow-[var(--shadow-lift)] md:col-start-2">
              <div>
                <div className="eyebrow text-faint">Next · Data</div>
                <div className="font-semibold text-ink">数据集显微镜</div>
              </div>
              <ArrowRight size={18} className="text-faint transition-transform group-hover:translate-x-0.5" />
            </Link>
          )}
        </nav>
      </div>
    </div>
  )
}
