import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { useBlocker } from 'react-router-dom'
import { useAuth } from '../../auth/useAuth'
import { errorMessage } from '../../services/api'
import { initialDocument } from './document'

function history(state, { type, next }) {
  const { past, current, future } = state
  if (type === 'undo') return past.length ? { past: past.slice(0, -1), current: past.at(-1), future: [current, ...future] } : state
  if (type === 'redo') return future.length ? { past: [...past, current], current: future[0], future: future.slice(1) } : state
  return { past: [...past.slice(-59), current], current: next, future: [] }
}

export default function useDraft(resume, busy, exporting) {
  const { career } = useAuth()
  const [stack, dispatch] = useReducer(history, resume, source => ({
    past: [], current: initialDocument(source), future: [],
  }))
  const { current } = stack
  const [saved, setSaved] = useState({ model: current, updatedAt: resume.updatedAt })
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState(null)
  const revision = useRef(resume.revision)
  const inFlight = useRef(null)
  const dirty = saved.model !== current
  const bypass = useRef(false)
  const blocker = useBlocker(() => !bypass.current && (dirty || saving))

  const update = useCallback(action => {
    dispatch(action)
    setFailure(last => last?.conflict ? last : null)
  }, [])

  // Serialize writes. A response acknowledges only the exact immutable model
  // sent, so typing (or undo) during a request schedules a later save.
  const save = useCallback(async () => {
    if (inFlight.current || failure?.conflict) return
    setSaving(true)
    setFailure(null)
    try {
      const pending = career.saveEdits(resume.id, current, revision.current)
      inFlight.current = pending
      const { data } = await pending
      revision.current = data.revision
      setSaved({ model: current, updatedAt: data.updatedAt })
      return true
    } catch (err) {
      setFailure({ message: errorMessage(err), conflict: err.response?.status === 409 })
    } finally {
      inFlight.current = null
      setSaving(false)
    }
  }, [career, current, failure?.conflict, resume.id])

  useEffect(() => {
    if (exporting || !dirty || saving || failure) return
    const timer = setTimeout(save, 900)
    return () => clearTimeout(timer)
  }, [dirty, saving, failure, save, exporting])

  useEffect(() => {
    function warn(event) {
      if (!bypass.current && (dirty || saving)) {
        event.preventDefault()
        event.returnValue = true
      }
    }
    function shortcut(event) {
      if (busy || !(event.ctrlKey || event.metaKey) || event.altKey || document.querySelector('dialog[open]')) return
      const key = event.key.toLowerCase()
      if (!['s', 'y', 'z'].includes(key)) return
      event.preventDefault()
      if (key === 's') save()
      else update({ type: key === 'y' || event.shiftKey ? 'redo' : 'undo' })
    }
    window.addEventListener('beforeunload', warn)
    window.addEventListener('keydown', shortcut)
    return () => {
      window.removeEventListener('beforeunload', warn)
      window.removeEventListener('keydown', shortcut)
    }
  }, [dirty, saving, save, update, busy])

  return {
    model: current, change: next => update({ type: 'change', next }), dirty, save, saving, failure, blocker,
    status: saving ? 'Saving…' : failure ? 'Save failed' : dirty ? 'Unsaved' : 'Saved',
    savedAt: saved.updatedAt,
    getRevision: () => revision.current,
    allowLeave: () => { bypass.current = true },
    undo: stack.past.length ? () => update({ type: 'undo' }) : null,
    redo: stack.future.length ? () => update({ type: 'redo' }) : null,
  }
}
