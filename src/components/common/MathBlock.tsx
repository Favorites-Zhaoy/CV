import katex from 'katex'
import { Fragment, useMemo, type ReactNode } from 'react'

function render(tex: string, displayMode: boolean) {
  return katex.renderToString(tex, {
    displayMode,
    throwOnError: false,
    strict: false,
    trust: false,
    output: 'html',
  })
}

/** Display-mode formula with an optional caption underneath. */
export function MathBlock({
  tex,
  caption,
  className = '',
}: {
  tex: string
  caption?: ReactNode
  className?: string
}) {
  const html = useMemo(() => render(tex, true), [tex])
  return (
    <figure className={`math-block ${className}`}>
      <div className="text-ink" dangerouslySetInnerHTML={{ __html: html }} />
      {caption && <figcaption className="mt-1.5 text-center text-[12.5px] leading-snug text-muted">{caption}</figcaption>}
    </figure>
  )
}

/** Inline formula. */
export function Tex({ children }: { children: string }) {
  const html = useMemo(() => render(children, false), [children])
  return <span className="math-inline" dangerouslySetInnerHTML={{ __html: html }} />
}

/**
 * Renders a plain string that may contain inline math ($...$) and **bold** spans.
 * Used for every text field stored in data/chapters.ts.
 */
export function RichText({ text }: { text: string }) {
  const parts = useMemo(() => text.split(/(\$[^$]+\$|\*\*[^*]+\*\*)/g).filter(Boolean), [text])
  return (
    <>
      {parts.map((p, i) => {
        if (p.startsWith('$') && p.endsWith('$') && p.length > 2) return <Tex key={i}>{p.slice(1, -1)}</Tex>
        if (p.startsWith('**') && p.endsWith('**')) return <strong key={i}>{p.slice(2, -2)}</strong>
        return <Fragment key={i}>{p}</Fragment>
      })}
    </>
  )
}
