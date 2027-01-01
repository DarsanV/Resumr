import { lazy, Suspense, useEffect } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import AuthProvider from './auth/AuthProvider'
import AuthGate from './auth/AuthGate'
import PublicLayout from './layouts/PublicLayout'
import DashboardLayout from './layouts/DashboardLayout'
import Landing from './pages/Landing'
import './pages/Dashboard.css'
import './pages/Applications.css'
import NotFound from './pages/NotFound'

const Dashboard = lazy(() => import('./pages/Dashboard'))
const JobAnalyzer = lazy(() => import('./pages/JobAnalyzer'))
const Generate = lazy(() => import('./pages/Generate'))
const ResumeVersion = lazy(() => import('./pages/ResumeVersion'))
const Profile = lazy(() => import('./pages/Profile'))
const AuthPage = lazy(() => import('./pages/AuthPage'))
const Verify = lazy(() => import('./pages/Verify'))
const ApplicationDetail = lazy(() => import('./pages/ApplicationDetail'))
const Applications = lazy(() => import('./pages/Applications'))
const Editor = lazy(() => import('./pages/Editor'))

export default function App() {
  const { pathname, hash, search } = useLocation()
  useEffect(() => {
    if (hash) {
      const section = document.getElementById(hash.slice(1))
      section?.focus({ preventScroll: true })
      section?.scrollIntoView()
    } else if (!document.querySelector('dialog[open]')) {
      window.scrollTo({ top: 0, behavior: 'instant' })
      document.getElementById('main')?.focus({ preventScroll: true })
    }
  }, [pathname, hash, search])

  return (
    <AuthProvider>
      <a href="#main" className="skip-link">Skip to content</a>
      <Suspense fallback={<p role="status">Loading…</p>}>
        <Routes>
          <Route element={<PublicLayout />}>
            <Route index element={<Landing />} />
            <Route path="*" element={<NotFound />} />
          </Route>
          <Route element={<AuthGate guest />}>
            <Route path="/login" element={<AuthPage key="login" />} />
            <Route path="/register" element={<AuthPage key="register" register />} />
          </Route>
          <Route element={<AuthGate />}>
            <Route path="/dashboard/editor/:id" element={<Editor />} />
            <Route path="/dashboard" element={<DashboardLayout />}>
              <Route index element={<Dashboard />} />
              <Route path="applications" element={<Applications />} />
              <Route path="applications/:id" element={<ApplicationDetail />} />
              <Route path="generate" element={<Generate />} />
              <Route path="resumes/:id" element={<ResumeVersion />} />
              <Route path="verify" element={<Verify />} />
              <Route path="jobs" element={<JobAnalyzer />} />
              <Route path="profile" element={<Profile />} />
            </Route>
          </Route>
        </Routes>
      </Suspense>
    </AuthProvider>
  )
}
