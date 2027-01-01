import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowRight, ClipboardPenLine, Link2, ScanText } from 'lucide-react'
import Button from '../common/Button'
import { useAuth } from '../../auth/useAuth'
import { errorMessage } from '../../services/api'

const empty = { title: '', company: '', location: '', description: '' }

export default function JobForm({ initial, seed, busy, setBusy, onSave, onCancel }) {
  const { career } = useAuth()
  const [job, setJob] = useState(initial?.job ?? seed ?? empty)
  const [byUrl, setByUrl] = useState(false)
  const [url, setUrl] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [importError, setImportError] = useState('')
  const titleRef = useRef(null)
  const focusAfterImport = useRef(false)

  useLayoutEffect(() => {
    if (!byUrl && !busy && focusAfterImport.current) {
      titleRef.current?.focus()
      focusAfterImport.current = false
    }
  }, [byUrl, busy])

  async function extract(event) {
    event.preventDefault()
    setBusy('import')
    setImportError('')
    setError('')
    setNotice('')
    try {
      const { data } = await career.importJob(url)
      const { truncated, ...fields } = data.job
      setJob(fields)
      setNotice(truncated ? 'Imported the first 20,000 characters. Review the shortened text before analyzing.'
        : 'Posting imported. Review the details below and fill in anything missing.')
    } catch (err) {
      setImportError(errorMessage(err))
    } finally {
      focusAfterImport.current = true
      setByUrl(false)
      setBusy('')
    }
  }

  async function submit(event) {
    event.preventDefault()
    setError('')
    setImportError('')
    setNotice('')
    if (job.description.trim().length < 60 || !job.title.trim()) {
      setError('Enter a job title and at least 60 characters of job description.')
      return
    }
    setBusy('analyze')
    try {
      const { data } = await career.analyze(job, initial?.id)
      onSave(data.analysis)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy('')
    }
  }

  function field(name) {
    return {
      value: job[name],
      onChange: event => setJob({ ...job, [name]: event.target.value }),
      maxLength: 160,
    }
  }

  return (
    <section className="card job-panel" aria-labelledby="job-details">
      <h2 id="job-details">{initial ? 'Edit job details' : 'Job details'}</h2>
      <div className="job-switch" role="group" aria-label="Input method">
        <button disabled={!!busy} aria-pressed={!byUrl} onClick={() => setByUrl(false)}>
          <ClipboardPenLine size={17} />Paste text
        </button>
        <button disabled={!!busy} aria-pressed={byUrl} onClick={() => setByUrl(true)}>
          <Link2 size={17} />Job URL
        </button>
      </div>
      {byUrl ? (
        <form className="fields" onSubmit={extract}>
          <label>Job posting URL
            <input type="url" required maxLength={2048} placeholder="https://…" value={url}
              disabled={!!busy} onChange={event => setUrl(event.target.value)} />
          </label>
          <p>Use a public link without sign-in or access tokens. Importing replaces the form fields for your review.</p>
          <Button type="submit" disabled={!!busy}>{busy ? 'Reading posting…' : 'Import details'} <ArrowRight size={18} /></Button>
          <p role="status">{busy === 'import' && 'Looking for a public job description…'}</p>
        </form>
      ) : (
        <form className="fields" onSubmit={submit}>
          {importError && <p role="alert">{importError}</p>}
          {notice && <p className="success" role="status">{notice}</p>}
          <fieldset disabled={!!busy}>
            <label>Job title
              <input ref={titleRef} {...field('title')} required placeholder="e.g. Product designer" />
            </label>
            <div className="job-pair">
              <label>Company <span>(optional)</span>
                <input {...field('company')} placeholder="Company name" />
              </label>
              <label>Location <span>(optional)</span>
                <input {...field('location')} placeholder="City or remote" />
              </label>
            </div>
            <label>Job description
              <textarea {...field('description')} required minLength={60} maxLength={20000}
                rows={8} aria-describedby="job-length" placeholder="Paste the responsibilities, requirements and preferred qualifications here…" />
            </label>
            <small id="job-length">60–20,000 characters · {job.description.length.toLocaleString()} entered</small>
          </fieldset>
          <p>Only the description goes to the AI provider. Resumr compares it with your saved profile on the server.</p>
          {initial && <p>Reanalyzing replaces this result using your current profile. Start a new analysis to keep both.</p>}
          {error && <p role="alert">{error}</p>}
          <div className="job-actions">
            <Button type="submit" disabled={!!busy}><ScanText size={18} />
              {busy ? 'Analyzing…' : initial ? 'Reanalyze and replace' : 'Analyze job'}
            </Button>
            {initial && <Button variant="outline" disabled={!!busy} onClick={onCancel}>Cancel</Button>}
          </div>
          {busy === 'analyze' && <div role="status">Checking the requirements… <progress aria-label="Analysis in progress" /></div>}
        </form>
      )}
    </section>
  )
}
