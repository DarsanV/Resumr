import { useEffect, useState } from 'react'
import { getHealth } from '../../services/api'

export default function ApiStatus() {
  const [status, setStatus] = useState({ state: 'pending', message: 'Checking API…' })

  useEffect(() => {
    const controller = new AbortController()
    getHealth(controller.signal)
      .then(message => setStatus({ state: 'online', message }))
      .catch(() => {
        if (!controller.signal.aborted) {
          setStatus({ state: 'offline', message: 'Backend connection failed' })
        }
      })
    return () => controller.abort()
  }, [])

  return <span role="status" className={`api-status ${status.state}`}>{status.message}</span>
}
