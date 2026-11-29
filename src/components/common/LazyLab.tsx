import { Component, Suspense, type ReactNode } from 'react'
import { LABS } from '@/components/labs/registry'
import { useInView } from '@/lib/hooks'
import { LabLoader } from './Loaders'

class LabBoundary extends Component<{ name: string; children: ReactNode }, { error: string | null }> {
  state = { error: null as string | null }
  static getDerivedStateFromError(e: unknown) {
    return { error: String((e as Error)?.message ?? e) }
  }
  render() {
    if (this.state.error)
      return (
        <div className="card border-signal-line bg-signal-soft p-4 text-[13px] text-signal-strong">
          实验台 <code>{this.props.name}</code> 运行出错：{this.state.error}
        </div>
      )
    return this.props.children
  }
}

/** Mounts a registered lab only when it approaches the viewport. */
export function LazyLab({ name, minHeight = 360 }: { name: string; minHeight?: number }) {
  const [ref, seen] = useInView<HTMLDivElement>('600px')
  const Lab = LABS[name]
  return (
    <div ref={ref} style={seen ? undefined : { minHeight }}>
      {!Lab ? (
        <div className="card p-4 text-[13px] text-muted">未注册的实验台：{name}</div>
      ) : seen ? (
        <LabBoundary name={name}>
          <Suspense fallback={<LabLoader height={minHeight} />}>
            <Lab />
          </Suspense>
        </LabBoundary>
      ) : (
        <LabLoader height={minHeight} />
      )}
    </div>
  )
}
