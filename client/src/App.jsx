import { useEffect } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import AuthProvider from './auth/AuthProvider'
import AuthGate from './auth/AuthGate'
import PublicLayout from './layouts/PublicLayout'
import DashboardLayout from './layouts/DashboardLayout'
import Landing from './pages/Landing'
import Dashboard from './pages/Dashboard'
import AuthPage from './pages/AuthPage'
import Verify from './pages/Verify'
import JobAnalyzer from './pages/JobAnalyzer'
import Editor from './pages/Editor'
import Generate from './pages/Generate'
import ResumeVersion from './pages/ResumeVersion'
import Profile from './pages/Profile'
import NotFound from './pages/NotFound'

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
            <Route path="generate" element={<Generate />} />
            <Route path="resumes/:id" element={<ResumeVersion />} />
            <Route path="verify" element={<Verify />} />
            <Route path="jobs" element={<JobAnalyzer />} />
            <Route path="profile" element={<Profile />} />
          </Route>
        </Route>
      </Routes>
    </AuthProvider>
  )
}
