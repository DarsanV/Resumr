import { Columns3, ShieldCheck, Sparkles, FileSearch, Gauge, FileText, House, LayoutGrid, UserRound } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import ApiStatus from '../common/ApiStatus'
import Brand from './Brand'

export default function Sidebar({ templates, onNavigate }) {
  const { pathname, search } = useLocation()
  const applications = pathname.startsWith('/dashboard/applications')
  const resumes = new URLSearchParams(search).get('view') === 'resumes'
  const profile = pathname === '/dashboard/profile'
  const generate = pathname === '/dashboard/generate'
  const verify = pathname === '/dashboard/verify'
  const jobs = pathname === '/dashboard/jobs'

  return (
    <div className="side-content">
      <Brand />
      <nav aria-label="Dashboard" onClick={onNavigate}>
        <Link to="/dashboard" aria-current={pathname === '/dashboard' && !templates && !resumes ? 'page' : undefined}>
          <Gauge size={19} />Dashboard
        </Link>
        <Link to="/dashboard?view=resumes" aria-current={resumes || pathname.startsWith('/dashboard/resumes/') ? 'page' : undefined}>
          <FileText size={19} />My resumes
        </Link>
        <Link to="/dashboard/applications" aria-current={applications ? 'page' : undefined}>
          <Columns3 size={19} />Applications
        </Link>
        <Link to="/dashboard/generate" aria-current={generate ? 'page' : undefined}>
          <Sparkles size={19} />Resume generator
        </Link>
        <Link to="/dashboard/profile" aria-current={profile ? 'page' : undefined}>
          <UserRound size={19} />Career profile
        </Link>
        <Link to="/dashboard/jobs" aria-current={jobs ? 'page' : undefined}>
          <FileSearch size={19} />Job analyzer
        </Link>
        <Link to="/dashboard/verify" aria-current={verify ? 'page' : undefined}>
          <ShieldCheck size={19} />Verify AI
        </Link>
        <Link to="/dashboard?view=templates" aria-current={!applications && !profile && !verify && !jobs && !generate && templates ? 'page' : undefined}>
          <LayoutGrid size={19} />Templates
        </Link>
        <Link to="/"><House size={19} />Back to home</Link>
      </nav>
      <ApiStatus />
    </div>
  )
}
