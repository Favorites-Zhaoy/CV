export function PageLoader() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="flex items-center gap-3 text-[13px] text-muted">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-line border-t-cobalt" />
        正在载入展厅…
      </div>
    </div>
  )
}

export function LabLoader({ height = 320 }: { height?: number }) {
  return (
    <div className="card flex items-center justify-center" style={{ minHeight: height }}>
      <div className="flex items-center gap-3 text-[13px] text-muted">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-line border-t-cobalt" />
        正在准备实验台…
      </div>
    </div>
  )
}
