import { Database, FlaskConical, Info } from 'lucide-react'
import type { ReactNode } from 'react'
import type { Accent } from '@/types/curriculum'

const accentText: Record<Accent, string> = {
  cobalt: 'text-cobalt',
  signal: 'text-signal',
  jade: 'text-jade',
}
const accentDot: Record<Accent, string> = {
  cobalt: 'bg-cobalt',
  signal: 'bg-signal',
  jade: 'bg-jade',
}

/**
 * Standard white-box lab container.
 * header (eyebrow + title + subtitle | toolbar) → body → footer (how it works / data source)
 */
export function LabCard({
  eyebrow,
  title,
  subtitle,
  accent = 'cobalt',
  toolbar,
  children,
  notes,
  source,
  className = '',
  id,
}: {
  eyebrow?: string
  title: ReactNode
  subtitle?: ReactNode
  accent?: Accent
  toolbar?: ReactNode
  children: ReactNode
  /** "实验说明" — what is computed live and what is simplified */
  notes?: ReactNode
  /** "数据来源" — dataset + file ids */
  source?: ReactNode
  className?: string
  id?: string
}) {
  return (
    <section id={id} className={`card overflow-hidden ${className}`}>
      <header className="flex flex-col gap-3 border-b border-line-soft px-4 py-3.5 sm:px-5 md:flex-row md:items-start md:justify-between">
        <div className="min-w-0">
          <div className={`eyebrow flex items-center gap-1.5 ${accentText[accent]}`}>
            <FlaskConical size={12} strokeWidth={2.4} />
            {eyebrow ?? 'LAB'}
          </div>
          <h3 className="mt-1 text-[17px] font-semibold leading-snug tracking-[-0.01em] text-ink">{title}</h3>
          {subtitle && <p className="mt-0.5 max-w-3xl text-[13px] leading-relaxed text-muted">{subtitle}</p>}
        </div>
        {toolbar && <div className="flex shrink-0 flex-wrap items-center gap-2">{toolbar}</div>}
      </header>

      <div className="px-4 py-4 sm:px-5">{children}</div>

      {(notes || source) && (
        <footer className="grid gap-3 border-t border-line-soft bg-[#fcfcfb] px-4 py-3 text-[12.5px] leading-relaxed text-muted sm:px-5 md:grid-cols-[1fr_auto]">
          {notes && (
            <div className="flex gap-2">
              <Info size={14} className="mt-[3px] shrink-0 text-faint" />
              <div>{notes}</div>
            </div>
          )}
          {source && (
            <div className="flex gap-2 [overflow-wrap:anywhere] md:max-w-[380px]">
              <Database size={14} className="mt-[3px] shrink-0 text-faint" />
              <div>
                <span className={`mr-1 inline-block h-1.5 w-1.5 rounded-full align-middle ${accentDot[accent]}`} />
                {source}
              </div>
            </div>
          )}
        </footer>
      )}
    </section>
  )
}
