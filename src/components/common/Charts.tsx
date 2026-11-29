import type { ReactNode } from 'react'

/** Minimal vertical bar chart (SVG). Values are drawn to scale from 0. */
export function BarChart({
  values,
  labels,
  height = 120,
  color = 'var(--color-cobalt)',
  highlight,
  highlightColor = 'var(--color-signal)',
  max,
  showValues,
  format = (v) => (Number.isInteger(v) ? String(v) : v.toFixed(2)),
  labelEvery = 1,
  onHover,
  barGap = 0.18,
}: {
  values: number[]
  labels?: ReactNode[]
  height?: number
  color?: string | ((i: number) => string)
  highlight?: number | number[] | null
  highlightColor?: string
  max?: number
  showValues?: boolean
  format?: (v: number) => string
  labelEvery?: number
  onHover?: (i: number | null) => void
  barGap?: number
}) {
  const n = values.length
  const W = 100 * n
  const top = showValues ? 14 : 4
  const H = height
  const m = max ?? Math.max(1e-9, ...values)
  const hl = new Set(highlight == null ? [] : Array.isArray(highlight) ? highlight : [highlight])
  return (
    <div className="w-full">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block w-full" style={{ height }} onMouseLeave={() => onHover?.(null)}>
        <line x1={0} x2={W} y1={H - 0.5} y2={H - 0.5} stroke="#d4d4d8" strokeWidth={1} vectorEffect="non-scaling-stroke" />
        {values.map((v, i) => {
          const bh = (Math.max(0, v) / m) * (H - top)
          const c = hl.has(i) ? highlightColor : typeof color === 'function' ? color(i) : color
          return (
            <g key={i} onMouseEnter={() => onHover?.(i)}>
              <rect x={i * 100} y={0} width={100} height={H} fill="transparent" />
              <rect
                x={i * 100 + 50 * barGap}
                y={H - bh}
                width={100 - 100 * barGap}
                height={bh}
                rx={8}
                fill={c}
                style={{ transition: 'y .25s ease, height .25s ease, fill .2s' }}
              />
            </g>
          )
        })}
      </svg>
      {(labels || showValues) && (
        <div className="mt-1 grid text-center font-mono text-[10px] leading-tight text-muted" style={{ gridTemplateColumns: `repeat(${n}, minmax(0,1fr))` }}>
          {values.map((v, i) => (
            <div key={i} className="truncate">
              {showValues && <div className="text-ink-2">{format(v)}</div>}
              {labels && i % labelEvery === 0 ? labels[i] : ''}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/** Simple line chart; series share axes. x and y domains are explicit. */
export function LineChart({
  series,
  xDomain,
  yDomain,
  height = 200,
  xLabel,
  yLabel,
  xTicks = 5,
  yTicks = 5,
  children,
  fmtX = (v) => v.toFixed(2),
  fmtY = (v) => v.toFixed(2),
}: {
  series: { points: [number, number][]; color: string; width?: number; dash?: string; area?: boolean; label?: string }[]
  xDomain: [number, number]
  yDomain: [number, number]
  height?: number
  xLabel?: string
  yLabel?: string
  xTicks?: number
  yTicks?: number
  /** extra SVG in data coordinates via the provided scale fns */
  children?: (sx: (x: number) => number, sy: (y: number) => number) => ReactNode
  fmtX?: (v: number) => string
  fmtY?: (v: number) => string
}) {
  const W = 520
  const H = height
  const pad = { l: 40, r: 10, t: 8, b: 30 }
  const sx = (x: number) => pad.l + ((x - xDomain[0]) / (xDomain[1] - xDomain[0])) * (W - pad.l - pad.r)
  const sy = (y: number) => H - pad.b - ((y - yDomain[0]) / (yDomain[1] - yDomain[0])) * (H - pad.t - pad.b)
  const xt = Array.from({ length: xTicks + 1 }, (_, i) => xDomain[0] + ((xDomain[1] - xDomain[0]) * i) / xTicks)
  const yt = Array.from({ length: yTicks + 1 }, (_, i) => yDomain[0] + ((yDomain[1] - yDomain[0]) * i) / yTicks)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" style={{ maxHeight: H + 40 }}>
      {yt.map((v, i) => (
        <g key={`y${i}`}>
          <line x1={pad.l} x2={W - pad.r} y1={sy(v)} y2={sy(v)} stroke="#efefed" />
          <text x={pad.l - 6} y={sy(v) + 3.5} textAnchor="end" fontSize={10} fill="#a1a1aa" fontFamily="var(--font-mono)">
            {fmtY(v)}
          </text>
        </g>
      ))}
      {xt.map((v, i) => (
        <text key={`x${i}`} x={sx(v)} y={H - pad.b + 14} textAnchor="middle" fontSize={10} fill="#a1a1aa" fontFamily="var(--font-mono)">
          {fmtX(v)}
        </text>
      ))}
      <line x1={pad.l} x2={W - pad.r} y1={H - pad.b} y2={H - pad.b} stroke="#d4d4d8" />
      <line x1={pad.l} x2={pad.l} y1={pad.t} y2={H - pad.b} stroke="#d4d4d8" />
      {xLabel && (
        <text x={(pad.l + W - pad.r) / 2} y={H - 3} textAnchor="middle" fontSize={10.5} fill="#71717a">
          {xLabel}
        </text>
      )}
      {yLabel && (
        <text x={11} y={(pad.t + H - pad.b) / 2} textAnchor="middle" fontSize={10.5} fill="#71717a" transform={`rotate(-90 11 ${(pad.t + H - pad.b) / 2})`}>
          {yLabel}
        </text>
      )}
      {series.map((s, i) => {
        const d = s.points.map((p, k) => `${k ? 'L' : 'M'}${sx(p[0]).toFixed(1)},${sy(p[1]).toFixed(1)}`).join('')
        return (
          <g key={i}>
            {s.area && s.points.length > 1 && (
              <path
                d={`${d}L${sx(s.points[s.points.length - 1][0])},${sy(yDomain[0])}L${sx(s.points[0][0])},${sy(yDomain[0])}Z`}
                fill={s.color}
                opacity={0.14}
              />
            )}
            <path d={d} fill="none" stroke={s.color} strokeWidth={s.width ?? 2} strokeDasharray={s.dash} strokeLinejoin="round" />
          </g>
        )
      })}
      {children?.(sx, sy)}
    </svg>
  )
}

/** Small heat-matrix (e.g. confusion matrix). */
export function Matrix({
  data,
  rowLabels,
  colLabels,
  color = (t: number) => `rgba(37,99,235,${0.06 + 0.9 * t})`,
  cell = 26,
  fmt = (v: number) => String(v),
  highlightDiag = true,
}: {
  data: number[][]
  rowLabels: ReactNode[]
  colLabels: ReactNode[]
  color?: (t: number, r: number, c: number) => string
  cell?: number
  fmt?: (v: number) => string
  highlightDiag?: boolean
}) {
  const max = Math.max(...data.flat(), 1e-9)
  return (
    <div className="scrollbar-thin overflow-x-auto">
      <table className="border-separate border-spacing-[2px] font-mono text-[10.5px]">
        <thead>
          <tr>
            <th />
            {colLabels.map((c, i) => (
              <th key={i} className="px-0.5 pb-1 text-center font-medium text-muted" style={{ minWidth: cell }}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((row, r) => (
            <tr key={r}>
              <th className="pr-1.5 text-right font-medium whitespace-nowrap text-muted">{rowLabels[r]}</th>
              {row.map((v, c) => {
                const t = v / max
                return (
                  <td
                    key={c}
                    className="rounded-[4px] text-center tabular-nums"
                    style={{
                      width: cell,
                      height: cell,
                      background: color(t, r, c),
                      color: t > 0.55 ? '#fff' : '#3f3f46',
                      outline: highlightDiag && r === c ? '1px solid rgba(24,24,27,.25)' : undefined,
                    }}
                  >
                    {v ? fmt(v) : ''}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
