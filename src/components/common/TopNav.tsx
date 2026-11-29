import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'

const LINKS = [
  { to: '/', label: '总览', tag: 'Ch.1', end: true },
  { to: '/chapter/ch2', label: '基础', tag: 'Ch.2' },
  { to: '/chapter/ch3', label: '分类', tag: 'Ch.3' },
  { to: '/chapter/ch4', label: '分割', tag: 'Ch.4' },
  { to: '/chapter/ch5', label: '检测', tag: 'Ch.5' },
  { to: '/chapter/ch6', label: '识别', tag: 'Ch.6' },
  { to: '/datasets', label: '数据集显微镜', tag: 'Data' },
]

export function BrandMark({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <rect width="32" height="32" rx="8" fill="#18181b" />
      <g fill="none" strokeWidth="2.2">
        <circle cx="16" cy="16" r="8.5" stroke="#2563eb" />
        <circle cx="16" cy="16" r="3.2" stroke="#ea580c" />
      </g>
      <path d="M4 16h3M25 16h3M16 4v3M16 25v3" stroke="#fafafa" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

/** Thin reading-progress bar pinned under the nav. */
function ScrollProgress() {
  const [p, setP] = useState(0)
  useEffect(() => {
    const on = () => {
      const h = document.documentElement
      const max = h.scrollHeight - h.clientHeight
      setP(max > 0 ? h.scrollTop / max : 0)
    }
    on()
    window.addEventListener('scroll', on, { passive: true })
    window.addEventListener('resize', on)
    return () => {
      window.removeEventListener('scroll', on)
      window.removeEventListener('resize', on)
    }
  }, [])
  return (
    <div className="absolute inset-x-0 -bottom-px h-[2px]">
      <div className="h-full bg-cobalt transition-[width] duration-100" style={{ width: `${p * 100}%` }} />
    </div>
  )
}

export function TopNav() {
  const { pathname } = useLocation()
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white/85 backdrop-blur-md supports-[backdrop-filter]:bg-white/75">
      <div className="mx-auto flex h-14 max-w-[1320px] items-center gap-4 px-4 sm:px-6">
        <Link to="/" className="flex shrink-0 items-center gap-2.5">
          <BrandMark />
          <span className="leading-tight">
            <span className="block text-[14px] font-semibold tracking-[-0.01em] text-ink">CV Visual Atlas</span>
            <span className="block text-[11px] text-muted">计算机视觉知识图鉴</span>
          </span>
        </Link>

        <nav className="scrollbar-thin -mx-1 ml-auto flex min-w-0 items-center gap-0.5 overflow-x-auto px-1">
          {LINKS.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              end={l.end}
              className={({ isActive }) =>
                `group relative flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] transition-colors ${
                  isActive ? 'text-ink' : 'text-muted hover:bg-[#f4f4f5] hover:text-ink-2'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={`font-mono text-[10.5px] ${isActive ? 'text-cobalt' : 'text-faint group-hover:text-muted'}`}
                  >
                    {l.tag}
                  </span>
                  <span className={isActive ? 'font-semibold' : 'font-medium'}>{l.label}</span>
                  {isActive && <span className="absolute inset-x-2.5 -bottom-[11px] h-[2px] rounded-full bg-ink" />}
                </>
              )}
            </NavLink>
          ))}
        </nav>
      </div>
      {pathname !== '/' && <ScrollProgress />}
    </header>
  )
}
