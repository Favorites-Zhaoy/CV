import { Pause, Play, RotateCcw, StepForward } from 'lucide-react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import type { Accent } from '@/types/curriculum'

export const accentVar: Record<Accent, string> = {
  cobalt: 'var(--color-cobalt)',
  signal: 'var(--color-signal)',
  jade: 'var(--color-jade)',
}

/* ------------------------------------------------------------------ */
/* Slider                                                              */
/* ------------------------------------------------------------------ */
export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  format,
  accent = 'cobalt',
  hint,
  disabled,
}: {
  label: ReactNode
  value: number
  min: number
  max: number
  step?: number
  onChange: (v: number) => void
  format?: (v: number) => ReactNode
  accent?: Accent
  hint?: ReactNode
  disabled?: boolean
}) {
  const fill = max === min ? 0 : ((value - min) / (max - min)) * 100
  return (
    <label className={`block select-none ${disabled ? 'opacity-60' : ''}`}>
      <div className="mb-1 flex items-baseline justify-between gap-3 text-[12.5px]">
        <span className="font-medium text-ink-2">{label}</span>
        <span className="font-mono text-[12px] tabular-nums text-ink" style={{ color: accentVar[accent] }}>
          {format ? format(value) : value}
        </span>
      </div>
      <input
        type="range"
        className="atlas-range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ ['--fill' as string]: `${fill}%`, ['--accent' as string]: accentVar[accent] }}
      />
      {hint && <div className="mt-0.5 text-[11.5px] leading-snug text-muted">{hint}</div>}
    </label>
  )
}

/* ------------------------------------------------------------------ */
/* Segmented control                                                   */
/* ------------------------------------------------------------------ */
export interface SegOption<T extends string | number> {
  value: T
  label: ReactNode
  title?: string
}

export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  size = 'md',
  accent = 'cobalt',
  full,
}: {
  options: SegOption<T>[]
  value: T
  onChange: (v: T) => void
  size?: 'sm' | 'md'
  accent?: Accent
  full?: boolean
}) {
  return (
    <div
      role="radiogroup"
      className={`inline-flex max-w-full flex-wrap gap-0.5 rounded-[10px] border border-line bg-[#f4f4f5] p-0.5 ${full ? 'w-full' : 'w-fit self-start'}`}
    >
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={active}
            title={o.title}
            onClick={() => onChange(o.value)}
            className={`${full ? 'flex-1' : ''} rounded-[8px] font-medium whitespace-nowrap transition-all duration-150 ${
              size === 'sm' ? 'px-2.5 py-1 text-[12px]' : 'px-3 py-1.5 text-[13px]'
            } ${active ? 'bg-white shadow-[0_1px_2px_rgba(24,24,27,0.12)]' : 'text-muted hover:text-ink-2'}`}
            style={active ? { color: accentVar[accent] } : undefined}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Buttons                                                             */
/* ------------------------------------------------------------------ */
type BtnVariant = 'primary' | 'soft' | 'ghost' | 'outline'

export function Button({
  variant = 'outline',
  icon,
  children,
  className = '',
  accent = 'cobalt',
  size = 'md',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: BtnVariant
  icon?: ReactNode
  accent?: Accent
  size?: 'sm' | 'md'
}) {
  const base =
    'inline-flex items-center justify-center gap-1.5 rounded-[9px] font-medium transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-45 active:translate-y-px'
  const sz = size === 'sm' ? 'h-7 px-2.5 text-[12px]' : 'h-8.5 px-3.5 text-[13px]'
  const tone: Record<Accent, Record<BtnVariant, string>> = {
    cobalt: {
      primary: 'bg-cobalt text-white hover:bg-cobalt-strong shadow-[0_1px_2px_rgba(37,99,235,0.35)]',
      soft: 'bg-cobalt-soft text-cobalt hover:bg-[#e2ebff]',
      ghost: 'text-ink-2 hover:bg-[#f4f4f5]',
      outline: 'border border-line bg-white text-ink-2 hover:border-[#d4d4d8] hover:text-ink',
    },
    signal: {
      primary: 'bg-signal text-white hover:bg-signal-strong shadow-[0_1px_2px_rgba(234,88,12,0.35)]',
      soft: 'bg-signal-soft text-signal hover:bg-[#ffeadb]',
      ghost: 'text-ink-2 hover:bg-[#f4f4f5]',
      outline: 'border border-line bg-white text-ink-2 hover:border-[#d4d4d8] hover:text-ink',
    },
    jade: {
      primary: 'bg-jade text-white hover:bg-jade-strong shadow-[0_1px_2px_rgba(5,150,105,0.35)]',
      soft: 'bg-jade-soft text-jade hover:bg-[#dcfaee]',
      ghost: 'text-ink-2 hover:bg-[#f4f4f5]',
      outline: 'border border-line bg-white text-ink-2 hover:border-[#d4d4d8] hover:text-ink',
    },
  }
  return (
    <button type="button" className={`${base} ${sz} ${tone[accent][variant]} ${className}`} {...rest}>
      {icon}
      {children}
    </button>
  )
}

/** 单步 / 自动播放 / 重置 — the standard pacing bar of every step-wise lab. */
export function StepControls({
  onStep,
  playing,
  onTogglePlay,
  onReset,
  stepLabel = '单步',
  disabled,
  accent = 'cobalt',
}: {
  onStep: () => void
  playing: boolean
  onTogglePlay: () => void
  onReset: () => void
  stepLabel?: string
  disabled?: boolean
  accent?: Accent
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Button variant="outline" size="sm" icon={<StepForward size={14} />} onClick={onStep} disabled={disabled || playing}>
        {stepLabel}
      </Button>
      <Button
        variant={playing ? 'soft' : 'primary'}
        accent={accent}
        size="sm"
        icon={playing ? <Pause size={14} /> : <Play size={14} />}
        onClick={onTogglePlay}
        disabled={disabled}
      >
        {playing ? '暂停' : '自动播放'}
      </Button>
      <Button variant="ghost" size="sm" icon={<RotateCcw size={14} />} onClick={onReset}>
        重置
      </Button>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Toggle                                                              */
/* ------------------------------------------------------------------ */
export function Toggle({
  checked,
  onChange,
  label,
  accent = 'cobalt',
}: {
  checked: boolean
  onChange: (v: boolean) => void
  label: ReactNode
  accent?: Accent
}) {
  return (
    <label className="inline-flex cursor-pointer select-none items-center gap-2 text-[12.5px] text-ink-2">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className="relative h-[18px] w-[32px] shrink-0 rounded-full transition-colors duration-200"
        style={{ background: checked ? accentVar[accent] : '#d4d4d8' }}
      >
        <span
          className="absolute top-[2px] h-[14px] w-[14px] rounded-full bg-white shadow-sm transition-all duration-200"
          style={{ left: checked ? 16 : 2 }}
        />
      </button>
      {label}
    </label>
  )
}

/* ------------------------------------------------------------------ */
/* Small display atoms                                                 */
/* ------------------------------------------------------------------ */
export function Stat({
  label,
  value,
  unit,
  accent,
  sub,
}: {
  label: ReactNode
  value: ReactNode
  unit?: ReactNode
  accent?: Accent
  sub?: ReactNode
}) {
  return (
    <div className="rounded-[10px] border border-line-soft bg-[#fcfcfb] px-3 py-2">
      <div className="text-[11.5px] text-muted">{label}</div>
      <div className="mt-0.5 flex items-baseline gap-1">
        <span
          className="font-mono text-[19px] font-semibold tabular-nums leading-none"
          style={{ color: accent ? accentVar[accent] : 'var(--color-ink)' }}
        >
          {value}
        </span>
        {unit && <span className="text-[11.5px] text-muted">{unit}</span>}
      </div>
      {sub && <div className="mt-1 text-[11px] leading-snug text-muted">{sub}</div>}
    </div>
  )
}

/** Titled sub-panel inside a lab. */
export function Panel({
  title,
  eyebrow,
  children,
  className = '',
  right,
  bodyClassName = '',
}: {
  title?: ReactNode
  eyebrow?: ReactNode
  children: ReactNode
  className?: string
  right?: ReactNode
  bodyClassName?: string
}) {
  return (
    <div className={`rounded-[12px] border border-line-soft bg-[#fcfcfb] ${className}`}>
      {(title || eyebrow || right) && (
        <div className="flex items-center justify-between gap-2 border-b border-line-soft px-3 py-2">
          <div className="min-w-0">
            {eyebrow && <div className="eyebrow text-[10px] text-faint">{eyebrow}</div>}
            {title && <div className="truncate text-[13px] font-semibold text-ink">{title}</div>}
          </div>
          {right}
        </div>
      )}
      <div className={`p-3 ${bodyClassName}`}>{children}</div>
    </div>
  )
}

export function Legend({ items }: { items: { color: string; label: ReactNode; shape?: 'dot' | 'line' | 'box' }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[12px] text-ink-2">
      {items.map((it, i) => (
        <span key={i} className="inline-flex items-center gap-1.5">
          {it.shape === 'line' ? (
            <span className="inline-block h-[2px] w-4 rounded" style={{ background: it.color }} />
          ) : it.shape === 'box' ? (
            <span className="inline-block h-3 w-3 rounded-[3px] border-2" style={{ borderColor: it.color }} />
          ) : (
            <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: it.color }} />
          )}
          {it.label}
        </span>
      ))}
    </div>
  )
}

export function Badge({ children, accent }: { children: ReactNode; accent?: Accent }) {
  const cls = accent
    ? {
        cobalt: 'bg-cobalt-soft text-cobalt border-cobalt-line',
        signal: 'bg-signal-soft text-signal border-signal-line',
        jade: 'bg-jade-soft text-jade border-jade-line',
      }[accent]
    : 'bg-[#f4f4f5] text-ink-2 border-line'
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-[1px] text-[11.5px] font-medium ${cls}`}>
      {children}
    </span>
  )
}
