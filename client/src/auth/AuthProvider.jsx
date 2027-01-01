import { useEffect, useMemo, useRef, useState } from 'react'
import { api, careerApi, errorMessage } from '../services/api'
import { AuthContext } from './useAuth'

export default function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const channel = useRef(null)
  const career = useMemo(() => user && careerApi(user.id), [user])

  function refresh() {
    setLoading(true)
    setError('')
    setAttempt(value => value + 1)
  }

  useEffect(() => {
    const controller = new AbortController()
    api.get('/api/auth/me', { signal: controller.signal, timeout: 75000 })
      .then(({ data }) => { if (!controller.signal.aborted) setUser(data.user) })
      .catch(err => {
        if (!controller.signal.aborted) setError(errorMessage(err))
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [attempt])

  useEffect(() => {
    const interceptor = api.interceptors.response.use(undefined, err => {
      if (err.response?.status === 401 && err.config.headers.get('X-Resumr-Account')) {
        setUser(null)
      }
      return Promise.reject(err)
    })
    if ('BroadcastChannel' in window) {
      channel.current = new BroadcastChannel('resumr-auth')
      channel.current.onmessage = refresh
    }
    return () => {
      api.interceptors.response.eject(interceptor)
      channel.current?.close()
    }
  }, [])

  async function authenticate(action, fields) {
    const { data } = await api.post('/api/auth/' + action, fields)
    setUser(data.user ?? null)
    channel.current?.postMessage('changed')
  }

  return (
    <AuthContext.Provider value={{ user, loading, error, refresh, authenticate, career }}>
      {children}
    </AuthContext.Provider>
  )
}
