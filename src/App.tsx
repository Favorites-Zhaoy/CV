import { lazy, Suspense, useEffect } from 'react'
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { TopNav } from '@/components/common/TopNav'
import { SiteFooter } from '@/components/common/SiteFooter'
import { PageLoader } from '@/components/common/Loaders'

const OverviewPage = lazy(() => import('@/pages/OverviewPage'))
const ChapterPage = lazy(() => import('@/pages/ChapterPage'))
const DatasetsPage = lazy(() => import('@/pages/DatasetsPage'))

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
  }, [pathname])
  return null
}

export default function App() {
  return (
    <HashRouter>
      <ScrollToTop />
      <div className="flex min-h-screen flex-col">
        <TopNav />
        <main className="flex-1">
          <Suspense fallback={<PageLoader />}>
            <Routes>
              <Route path="/" element={<OverviewPage />} />
              <Route path="/chapter/:id" element={<ChapterPage />} />
              <Route path="/datasets" element={<DatasetsPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </main>
        <SiteFooter />
      </div>
    </HashRouter>
  )
}
