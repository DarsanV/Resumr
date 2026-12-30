import { useState } from 'react'
import { LogOut, Menu } from 'lucide-react'
import { Outlet, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { errorMessage } from '../services/api'
import Sidebar from '../components/layout/Sidebar'
import Brand from '../components/layout/Brand'
import Dialog from '../components/common/Dialog'
import './layout.css'
import './DashboardLayout.css'

export default function DashboardLayout() {
  const { user, authenticate } = useAuth()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function logout() {
    setBusy(true)
    setError('')
    try {
      await authenticate('logout')
    } catch (err) {
      setError(errorMessage(err))
      setBusy(false)
    }
  }

  const [menuOpen, setMenuOpen] = useState(false)
  const [params] = useSearchParams()
  const templates = params.get('view') === 'templates'

  return (
    <div className="dashboard-layout">
      <aside><Sidebar templates={templates} /></aside>
      <div className="dashboard-content">
        <header className="dashboard-header">
          <button aria-label="Open dashboard menu" className="icon-button" aria-haspopup="dialog"
            onClick={() => setMenuOpen(true)}><Menu /></button>
          <Brand />
          <span>Dashboard</span>
          <span className="account-name">{user.name}</span>
          <button className="logout" onClick={logout} disabled={busy}>
            <LogOut size={17} />{busy ? 'Logging out…' : 'Log out'}
          </button>
        </header>
        {error && <p className="logout-error" role="alert">{error}</p>}
        <main tabIndex={-1} id="main"><Outlet context={{ templates }} /></main>
      </div>
      {menuOpen && (
        <Dialog title="Dashboard" onClose={() => setMenuOpen(false)}>
          <Sidebar templates={templates} onNavigate={() => setMenuOpen(false)} />
        </Dialog>
      )}
    </div>
  )
}
