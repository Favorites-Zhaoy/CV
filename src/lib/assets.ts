/** Resolve a path under public/ against the deployed base (vite base = './'). */
export function asset(path: string): string {
  const base = import.meta.env.BASE_URL || './'
  return base.endsWith('/') ? base + path.replace(/^\//, '') : `${base}/${path.replace(/^\//, '')}`
}

const jsonCache = new Map<string, Promise<unknown>>()
const binCache = new Map<string, Promise<ArrayBuffer>>()

export function fetchJson<T>(path: string): Promise<T> {
  let p = jsonCache.get(path)
  if (!p) {
    p = fetch(asset(path)).then((r) => {
      if (!r.ok) throw new Error(`${r.status} ${path}`)
      return r.json()
    })
    jsonCache.set(path, p)
    p.catch(() => jsonCache.delete(path))
  }
  return p as Promise<T>
}

export function fetchBin(path: string): Promise<ArrayBuffer> {
  let p = binCache.get(path)
  if (!p) {
    p = fetch(asset(path)).then((r) => {
      if (!r.ok) throw new Error(`${r.status} ${path}`)
      return r.arrayBuffer()
    })
    binCache.set(path, p)
    p.catch(() => binCache.delete(path))
  }
  return p
}
