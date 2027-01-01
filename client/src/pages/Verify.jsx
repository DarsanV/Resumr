import { LinkAction } from '../components/applications/Links'
import { useCallback, useEffect, useState } from 'react'
import { History, Plus, RotateCw, Trash2 } from 'lucide-react'
import { Link, useSearchParams, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { errorMessage } from '../services/api'
import useResource from '../services/useResource'
import Button from '../components/common/Button'
import Dialog from '../components/common/Dialog'
import LoadState from '../components/common/LoadState'
import VerificationForm from '../components/verify/VerificationForm'
import VerificationReport from '../components/verify/VerificationReport'
import './Verify.css'

export default function Verify() {
  const { career, user } = useAuth()
  const [params, setParams] = useSearchParams()
  const id = params.get('report')
  const history = useResource(career.verifications, 'verifications')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { state } = useLocation()
  const [draft, setDraft] = useState(state?.owner === user.id ? state.verification : null)
  const [notice, setNotice] = useState('')
  const refresh = history.retry
  const pendingHistory = history.data?.some(item => item.status === 'running' && item.id !== id)
  useEffect(() => {
    if (!pendingHistory || history.error || history.loading) return
    const timer = setTimeout(refresh, 5000)
    return () => clearTimeout(timer)
  }, [pendingHistory, history.error, history.loading, refresh])

  function reset(initial = null) {
    setDraft(initial)
    setError('')
    setNotice('')
    setParams({})
  }

  async function submit(values, parentId) {
    setError('')
    setNotice('')
    setBusy(true)
    try {
      const { data } = await career.verify(values, parentId)
      setParams({ report: data.verification.id })
      history.retry()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="verify">
      <title>Verify AI — Resumr</title>
      <div className="verify-heading">
        <div><h1>Verify AI</h1><p>Check a company’s identity and look for warning signs in a job offer.</p></div>
        {(id || draft) && <Button variant="outline" onClick={() => reset()} disabled={busy}><Plus size={17} />New check</Button>}
      </div>
      {notice && <p className="success" role="status">{notice}</p>}
      <div className="verify-layout">
        {id ? <Saved key={id} id={id} submit={submit} busy={busy} error={error} refresh={refresh}
          refine={reset} deleted={() => { reset(); setNotice('Report deleted.'); history.retry() }} />
          : <VerificationForm key={params.get('analysis') || (draft ? 'refine' : 'new')} initial={draft || {}}
            analysis={params.get('analysis')} submit={submit} busy={busy} error={error} />}
        <section className="card verify-card verify-history">
          <h2><History size={19} />Verification history</h2>
          {history.loading || history.error ? <LoadState {...history} /> : !history.data.length
            ? <p>Your saved checks will appear here. Checking a company is optional.</p>
            : <nav aria-label="Verification history">
              {history.data.map(item => <Link key={item.id} to={'?report=' + item.id} onClick={() => { setNotice(''); setError('') }}
                aria-current={item.id === id ? 'page' : undefined}>
                <strong>{item.name}</strong>
                <small>{item.companyOutcome || (item.status === 'running' ? 'Checking…' : 'Interrupted')}</small>
                <small>{new Date(item.createdAt).toLocaleString()}</small>
              </Link>)}
            </nav>}
        </section>
      </div>
    </div>
  )
}

function Saved({ id, submit, busy, error, refresh, deleted, refine }) {
  const { career } = useAuth()
  const load = useCallback(signal => /^[a-f0-9]{24}$/i.test(id) ? career.verification(id, signal)
    : Promise.reject(new Error()), [career, id])
  const { data, setData, loading, error: loadError, retry } = useResource(load, 'verification')
  const [failure, setFailure] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [requestId] = useState(() => crypto.randomUUID())

  useEffect(() => {
    if (data?.status !== 'running' || failure) return
    const controller = new AbortController()
    const { signal } = controller
    let timer
    async function poll() {
      try {
        const status = await career.verificationStatus(id, signal)
        if (signal.aborted) return
        if (status.data.status === 'running') timer = setTimeout(poll, 1800)
        else {
          const result = await career.verification(id, signal)
          if (!signal.aborted) { setData(result.data.verification); refresh() }
        }
      } catch (err) {
        if (!signal.aborted) setFailure(errorMessage(err))
      }
    }
    timer = setTimeout(poll, 1200)
    return () => { clearTimeout(timer); controller.abort() }
  }, [career, data, failure, id, refresh, setData])

  async function remove() {
    setRemoving(true)
    try { await career.deleteVerification(id); deleted() }
    catch (err) { setFailure(errorMessage(err)); setRemoving(false) }
  }

  if (loading || loadError) return <LoadState loading={loading} error={loadError} retry={retry} />
  if (data.status === 'running') return <div className="card verify-card">
    {failure ? <LoadState error={failure} retry={() => setFailure('')} /> : <>
      <h2 role="status">Checking public evidence…</h2>
      <progress aria-label="Verification in progress" />
      <p>You can leave this page and reopen the check from your history.</p>
    </>}
  </div>
  return (
    <div className="verify-result">
      <div className="verify-actions">
        {data.status !== 'failed' && <LinkAction resource="verification" id={id} />}
        <Button disabled={busy} onClick={() => submit({ requestId }, id)}><RotateCw size={16} />Re-verify</Button>
        <Button disabled={busy} variant="outline" onClick={() => refine(data.input)}>Add details</Button>
        <button disabled={busy} className="danger" onClick={() => setConfirm(true)}><Trash2 size={16} />Delete report</button>
      </div>
      {error && <p role="alert">{error}</p>}
      {data.status === 'failed' ? <p role="alert">The check was interrupted. Re-verify to create a new report.</p> : <VerificationReport record={data} />}
      {confirm && <Dialog title="Delete report?" busy={removing} onClose={() => { setConfirm(false); setFailure('') }}>
        <p>Delete this report permanently? Other checks will stay in your history.</p>
        {failure && <p role="alert">{failure}</p>}
        <div className="verify-actions">
          <Button disabled={removing} variant="outline" onClick={() => { setConfirm(false); setFailure('') }}>Cancel</Button>
          <Button disabled={removing} className="delete-button" onClick={remove}>Delete</Button>
        </div>
      </Dialog>}
    </div>
  )
}
