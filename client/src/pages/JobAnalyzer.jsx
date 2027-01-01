import { useLocation, useSearchParams } from 'react-router-dom'
import { useCallback, useRef, useState } from 'react'
import { History, Plus } from 'lucide-react'
import { useAuth } from '../auth/useAuth'
import { errorMessage } from '../services/api'
import useResource from '../services/useResource'
import Button from '../components/common/Button'
import Dialog from '../components/common/Dialog'
import LoadState from '../components/common/LoadState'
import JobForm from '../components/jobs/JobForm'
import JobReport from '../components/jobs/JobReport'
import './JobAnalyzer.css'

export default function JobAnalyzer() {
  const [params] = useSearchParams()
  const id = params.get('analysis')
  return id ? <Selected key={id} id={id} /> : <Analyzer />
}

function Selected({ id }) {
  const { career } = useAuth()
  const load = useCallback(() => /^[a-f0-9]{24}$/.test(id) ? career.getAnalysis(id) : Promise.reject(new Error()), [career, id])
  const result = useResource(load, 'analysis')
  return result.loading || result.error ? <LoadState {...result} /> : <Analyzer initial={result.data} />
}

function Analyzer({ initial }) {
  const { career } = useAuth()
  const history = useResource(career.listAnalyses, 'analyses')
  const { state } = useLocation()
  const { user } = useAuth()
  const [seed, setSeed] = useState(state?.owner === user.id ? state.job : null)
  const [report, setReport] = useState(initial)
  const [editing, setEditing] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const heading = useRef(null)

  function show(next, message = '', edit = false) {
    setSeed(null)
    setReport(next)
    setEditing(edit)
    setNotice(message)
    setError('')
    requestAnimationFrame(() => {
      heading.current?.focus({ preventScroll: true })
      heading.current?.scrollIntoView({ block: 'nearest' })
    })
  }

  async function open(id) {
    setBusy('load')
    setNotice('')
    setError('')
    try {
      const { data } = await career.getAnalysis(id)
      show(data.analysis)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy('')
    }
  }

  async function remove() {
    setBusy('delete')
    setError('')
    try {
      await career.deleteAnalysis(report.id)
      setConfirm(false)
      show(null, 'Analysis deleted.')
      history.retry()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="jobs">
      <title>Job analyzer — Resumr</title>
      <div className="job-heading">
        <div>
          <h1 ref={heading} tabIndex={-1}>Job analyzer</h1>
          <p>Compare a job description with your career profile.</p>
        </div>
        {report && <Button disabled={!!busy} onClick={() => show(null)}><Plus size={18} />New analysis</Button>}
      </div>
      {notice && <p className="success" role="status">{notice}</p>}
      <div className="job-layout">
        {report && !editing ? (
          <JobReport report={report} busy={!!busy} onEdit={() => show(report, '', true)}
            onDelete={() => { setError(''); setConfirm(true) }} />
        ) : (
          <JobForm seed={seed} key={report?.id || 'new'} initial={report} busy={busy} setBusy={setBusy}
            onCancel={() => show(report)} onSave={analysis => {
              show(analysis, 'Analysis saved.')
              history.retry()
            }} />
        )}
        <section className="card job-panel job-history" aria-label="Analysis history">
          <h2><History size={19} />Previous analyses</h2>
          {busy === 'load' && <p role="status">Opening analysis…</p>}
          {error && !confirm && <p role="alert">{error}</p>}
          {history.loading || history.error ? <LoadState {...history} /> : history.data.length ? (
            <ul>
              {history.data.map(item => (
                <li key={item.id}>
                  <button disabled={!!busy} aria-current={report?.id === item.id ? 'true' : undefined}
                    onClick={() => open(item.id)}>
                    <span>{item.title}{item.score !== null && <b>{item.score}%</b>}</span>
                    <small>{[item.company, new Date(item.updatedAt).toLocaleDateString()].filter(Boolean).join(' · ')}</small>
                  </button>
                </li>
              ))}
            </ul>
          ) : <p>Your saved analyses will appear here. Each keeps the profile used at the time.</p>}
        </section>
      </div>
      {confirm && (
        <Dialog title="Delete this analysis?" busy={!!busy} onClose={() => { setConfirm(false); setError('') }}>
          <p>This permanently removes the report and its saved profile copy. Your master profile stays unchanged.</p>
          {error && <p role="alert">{error}</p>}
          <div className="job-actions">
            <Button disabled={!!busy} variant="outline" onClick={() => { setConfirm(false); setError('') }}>Cancel</Button>
            <Button disabled={!!busy} className="delete-button" onClick={remove}>{busy ? 'Deleting…' : 'Delete analysis'}</Button>
          </div>
        </Dialog>
      )}
    </div>
  )
}
