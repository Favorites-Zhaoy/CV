import { MoveHorizontal } from 'lucide-react'
import { useCallback, useRef, useState, type ReactNode } from 'react'

/**
 * Before/after "curtain". Both layers are arbitrary nodes (img, canvas…) stacked
 * in the same box; the left layer is clipped to the handle position.
 */
export function ImageCompareSlider({
  left,
  right,
  leftLabel,
  rightLabel,
  aspect,
  initial = 0.5,
  className = '',
  maxHeight = 600,
}: {
  left: ReactNode
  right: ReactNode
  leftLabel?: ReactNode
  rightLabel?: ReactNode
  /** width / height */
  aspect: number
  initial?: number
  className?: string
  maxHeight?: number
}) {
  const [pos, setPos] = useState(initial)
  const box = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)

  const update = useCallback((clientX: number) => {
    const r = box.current?.getBoundingClientRect()
    if (!r) return
    setPos(Math.min(1, Math.max(0, (clientX - r.left) / r.width)))
  }, [])

  return (
    <div
      ref={box}
      className={`relative mx-auto w-full touch-none select-none overflow-hidden rounded-[10px] border border-line bg-[#f4f4f5] ${className}`}
      style={{ aspectRatio: String(aspect), maxWidth: maxHeight * aspect }}
      onPointerDown={(e) => {
        dragging.current = true
        ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
        update(e.clientX)
      }}
      onPointerMove={(e) => dragging.current && update(e.clientX)}
      onPointerUp={() => (dragging.current = false)}
      onPointerCancel={() => (dragging.current = false)}
    >
      <div className="absolute inset-0 [&>*]:h-full [&>*]:w-full">{right}</div>
      <div
        className="absolute inset-0 [&>*]:h-full [&>*]:w-full"
        style={{ clipPath: `inset(0 ${(1 - pos) * 100}% 0 0)` }}
      >
        {left}
      </div>

      {leftLabel && (
        <span className="pointer-events-none absolute top-2 left-2 rounded-md bg-ink/75 px-2 py-0.5 text-[11.5px] font-medium text-white backdrop-blur">
          {leftLabel}
        </span>
      )}
      {rightLabel && (
        <span className="pointer-events-none absolute top-2 right-2 rounded-md bg-white/85 px-2 py-0.5 text-[11.5px] font-medium text-ink backdrop-blur">
          {rightLabel}
        </span>
      )}

      <div className="pointer-events-none absolute inset-y-0" style={{ left: `${pos * 100}%` }}>
        <div className="absolute inset-y-0 -left-px w-[2px] bg-white shadow-[0_0_0_1px_rgba(24,24,27,0.15)]" />
        <button
          type="button"
          aria-label="拖动对比"
          className="pointer-events-auto absolute top-1/2 -left-4 flex h-8 w-8 -translate-y-1/2 cursor-ew-resize items-center justify-center rounded-full border border-line bg-white text-ink-2 shadow-[var(--shadow-lift)]"
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') setPos((p) => Math.max(0, p - 0.04))
            if (e.key === 'ArrowRight') setPos((p) => Math.min(1, p + 0.04))
          }}
        >
          <MoveHorizontal size={15} />
        </button>
      </div>
    </div>
  )
}
