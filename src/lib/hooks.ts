import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchBin, fetchJson } from './assets'
import { loadImage } from './image'

export interface Async<T> {
  data: T | null
  error: string | null
  loading: boolean
}

export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]): Async<T> {
  const [state, setState] = useState<Async<T>>({ data: null, error: null, loading: true })
  useEffect(() => {
    let alive = true
    setState((s) => ({ ...s, loading: true, error: null }))
    fn().then(
      (data) => alive && setState({ data, error: null, loading: false }),
      (e) => alive && setState({ data: null, error: String(e?.message ?? e), loading: false }),
    )
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return state
}

export const useJson = <T,>(path: string | null) =>
  useAsync<T>(() => (path ? fetchJson<T>(path) : Promise.resolve(null as T)), [path])

export const useBin = (path: string | null) =>
  useAsync<ArrayBuffer | null>(() => (path ? fetchBin(path) : Promise.resolve(null)), [path])

export const useImage = (path: string | null) =>
  useAsync<HTMLImageElement | null>(() => (path ? loadImage(path) : Promise.resolve(null)), [path])

/** requestAnimationFrame-driven ticker; calls `step` every `interval` ms while `running`. */
export function useTicker(running: boolean, step: () => boolean | void, interval = 400) {
  const ref = useRef(step)
  ref.current = step
  useEffect(() => {
    if (!running) return
    let raf = 0
    let last = performance.now()
    const loop = (t: number) => {
      if (t - last >= interval) {
        last = t
        if (ref.current() === false) return
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [running, interval])
}

/** Observe element width (for responsive canvases). */
export function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null)
  const [w, setW] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver((es) => setW(Math.round(es[0].contentRect.width)))
    ro.observe(el)
    setW(Math.round(el.getBoundingClientRect().width))
    return () => ro.disconnect()
  }, [])
  return [ref, w]
}

/** Run a callback once the element scrolls near the viewport (lazy heavy labs). */
export function useInView<T extends HTMLElement>(margin = '200px'): [React.RefObject<T | null>, boolean] {
  const ref = useRef<T>(null)
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || seen) return
    const io = new IntersectionObserver(
      (es) => {
        if (es.some((e) => e.isIntersecting)) {
          setSeen(true)
          io.disconnect()
        }
      },
      { rootMargin: margin },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [seen, margin])
  return [ref, seen]
}

export function useStable<T extends (...a: never[]) => unknown>(fn: T): T {
  const ref = useRef(fn)
  ref.current = fn
  return useCallback(((...a: never[]) => ref.current(...a)) as T, [])
}
