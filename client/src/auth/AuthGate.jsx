import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from './useAuth'
import Button from '../components/common/Button'

export default function AuthGate({ guest = false }) {
  const { user, loading, error, refresh } = useAuth()
  const { pathname, search, state } = useLocation()
  if (loading) return <div className="not-found" role="status">Checking your session… A sleeping server can take about a minute to start.</div>
  if (error) return (
    <div className="not-found">
      <p role="alert">{error}</p>
      <Button onClick={refresh}>Try again</Button>{' '}
      <Button variant="outline" to="/">Back to home</Button>
    </div>
  )
  if (!guest && !user) {
    return <Navigate replace to="/login" state={{ from: pathname + search }} />
  }
  if (guest && user) {
    const from = state?.from
    const destination = typeof from === 'string' && /^\/dashboard(?:\/(?:profile|jobs|verify|applications(?:\/[a-f0-9]{24})?|generate|(?:editor|resumes)\/[a-f0-9]{24}))?(?:\?|$)/.test(from)
      ? from : '/dashboard'
    return <Navigate replace to={destination} />
  }
  return <Outlet />
}
