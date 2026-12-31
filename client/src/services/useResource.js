import { useCallback, useEffect, useState } from 'react'
import { errorMessage } from './api'

export default function useResource(load, key) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    load(controller.signal)
      .then(response => {
        if (!controller.signal.aborted) setData(response.data[key])
      })
      .catch(err => {
        if (!controller.signal.aborted) setError(errorMessage(err))
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [load, key, attempt])

  const retry = useCallback(() => {
    setLoading(true)
    setError('')
    setAttempt(value => value + 1)
  }, [])

  return { data, setData, loading, error, retry }
}
