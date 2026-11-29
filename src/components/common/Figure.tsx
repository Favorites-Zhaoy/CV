import { AlertTriangle } from 'lucide-react'
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { asset } from '@/lib/assets'
import { paint } from '@/lib/canvas'

export interface PointerInfo {
  x: number
  y: number
  type: 'down' | 'move' | 'up' | 'leave'
  buttons: number
}

function usePointerMapper(w: number, h: number, onPointer?: (p: PointerInfo) => void) {
  const ref = useRef<HTMLDivElement>(null)
  const handler = (type: PointerInfo['type']) => (e: React.PointerEvent) => {
    if (!onPointer || !ref.current) return
    const r = ref.current.getBoundingClientRect()
    const x = ((e.clientX - r.left) / r.width) * w
    const y = ((e.clientY - r.top) / r.height) * h
    if (type === 'down') (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
    onPointer({ x, y, type, buttons: e.buttons })
  }
  return {
    ref,
    props: onPointer
      ? {
          onPointerDown: handler('down'),
          onPointerMove: handler('move'),
          onPointerUp: handler('up'),
          onPointerLeave: handler('leave'),
        }
      : {},
  }
}

/**
 * Responsive canvas showing an ImageData at its aspect ratio, with an optional
 * SVG overlay whose viewBox is the image's pixel grid.
 */
export function CanvasView({
  image,
  width,
  height,
  pixelated,
  children,
  onPointer,
  className = '',
  style,
  cursor,
  label,
  frame = true,
  maxHeight = 600,
}: {
  image: ImageData | null
  /** logical size; defaults to the ImageData size */
  width?: number
  height?: number
  pixelated?: boolean
  children?: ReactNode
  onPointer?: (p: PointerInfo) => void
  className?: string
  style?: CSSProperties
  cursor?: string
  label?: ReactNode
  frame?: boolean
  /** cap the displayed height (px); the width follows the aspect ratio */
  maxHeight?: number
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const w = width ?? image?.width ?? 1
  const h = height ?? image?.height ?? 1
  const { ref, props } = usePointerMapper(w, h, onPointer)
  useEffect(() => paint(canvas.current, image), [image])
  return (
    <div
      ref={ref}
      className={`relative mx-auto w-full touch-none select-none overflow-hidden ${frame ? 'rounded-[10px] border border-line bg-[#f4f4f5]' : ''} ${className}`}
      style={{ aspectRatio: `${w} / ${h}`, maxWidth: (maxHeight * w) / h, cursor, ...style }}
      {...props}
    >
      <canvas ref={canvas} className={`absolute inset-0 h-full w-full ${pixelated ? 'pixelated' : ''}`} />
      {children && (
        <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
          {children}
        </svg>
      )}
      {label && (
        <span className="pointer-events-none absolute top-2 left-2 rounded-md bg-white/88 px-1.5 py-0.5 text-[11px] font-medium text-ink-2 shadow-sm backdrop-blur">
          {label}
        </span>
      )}
    </div>
  )
}

/** <img> from public/ with an SVG overlay in image pixel coordinates. */
export function ImageOverlay({
  src,
  w,
  h,
  children,
  onPointer,
  className = '',
  cursor,
  label,
  imgStyle,
  pixelated,
  maxHeight = 600,
}: {
  src: string
  w: number
  h: number
  children?: ReactNode
  onPointer?: (p: PointerInfo) => void
  className?: string
  cursor?: string
  label?: ReactNode
  imgStyle?: CSSProperties
  pixelated?: boolean
  maxHeight?: number
}) {
  const { ref, props } = usePointerMapper(w, h, onPointer)
  return (
    <div
      ref={ref}
      className={`relative mx-auto w-full touch-none select-none overflow-hidden rounded-[10px] border border-line bg-[#f4f4f5] ${className}`}
      style={{ aspectRatio: `${w} / ${h}`, maxWidth: (maxHeight * w) / h, cursor }}
      {...props}
    >
      <img
        src={asset(src)}
        alt=""
        draggable={false}
        className={`absolute inset-0 h-full w-full ${pixelated ? 'pixelated' : ''}`}
        style={imgStyle}
      />
      {children && (
        <svg className="absolute inset-0 h-full w-full" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
          {children}
        </svg>
      )}
      {label && (
        <span className="pointer-events-none absolute top-2 left-2 rounded-md bg-white/88 px-1.5 py-0.5 text-[11px] font-medium text-ink-2 shadow-sm backdrop-blur">
          {label}
        </span>
      )}
    </div>
  )
}

export function Caption({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`mt-1.5 text-[12px] leading-snug text-muted ${className}`}>{children}</div>
}

export function Loading({ height = 240, text = '加载真实数据…' }: { height?: number; text?: string }) {
  return (
    <div className="flex items-center justify-center rounded-[10px] border border-dashed border-line bg-[#fcfcfb]" style={{ height }}>
      <span className="flex items-center gap-2 text-[12.5px] text-muted">
        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-line border-t-cobalt" />
        {text}
      </span>
    </div>
  )
}

export function ErrorNote({ error }: { error: string }) {
  return (
    <div className="flex items-center gap-2 rounded-[10px] border border-signal-line bg-signal-soft px-3 py-2 text-[12.5px] text-signal-strong">
      <AlertTriangle size={14} /> 数据加载失败：{error}
    </div>
  )
}

/** Inline monospace data-source tag. */
export function SourceTag({ children }: { children: ReactNode }) {
  return <span className="font-mono text-[11px] text-faint">{children}</span>
}
