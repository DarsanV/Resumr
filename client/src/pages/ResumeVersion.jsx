import { LinkAction } from '../components/applications/Links'
import { useCallback, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Check, History, Pencil, RefreshCw, Trash2 } from 'lucide-react'
import { useAuth } from '../auth/useAuth'
import { errorMessage } from '../services/api'
import useResource from '../services/useResource'
import Button from '../components/common/Button'
import Dialog from '../components/common/Dialog'
import LoadState from '../components/common/LoadState'
import ExportPdf from '../components/editor/ExportPdf'
import { initialDocument } from '../components/editor/document'
import A4Preview from '../components/editor/A4Preview'
import ResumePaper from '../components/resume/ResumePaper'
import './Generator.css'

export default function ResumeVersion() {
  const { id } = useParams()
  return /^[a-f0-9]{24}$/.test(id) ? <Version key={id} id={id} /> : <p role="alert">Resume not found.</p>
}

function Version({ id }) {
  const { career } = useAuth()
  const navigate = useNavigate()
  const { state } = useLocation()
  const load = useCallback(signal => career.getResume(id, signal), [career, id])
  const resource = useResource(load, 'resume')
  const [dialog, setDialog] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState(state?.created ? 'Version saved. Check the wording before you use it.' : '')
  const [error, setError] = useState('')
  const resume = resource.data
  const model = useMemo(() => resume && initialDocument(resume), [resume])

  function open(action) {
    setError('')
    setDialog(action)
  }

  async function copy(mode) {
    setBusy(true)
    setError('')
    try {
      const { data } = await career.copyResume(id, resume.revision, mode)
      navigate('/dashboard/editor/' + data.resume.id)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const title = new FormData(event.currentTarget).get('title')
    setBusy(true)
    setError('')
    try {
      if (dialog === 'delete') {
        await career.deleteResume(id)
        navigate('/dashboard', { replace: true, state: { deleted: true } })
        return
      }
      const { data } = dialog === 'review' ? await career.confirmResume(id) : await career.renameResume(id, title)
      resource.setData(data.resume)
      setNotice(dialog === 'review' ? 'Version marked as reviewed.' : 'Version renamed.')
      setDialog('')
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  if (resource.loading || resource.error) return <LoadState {...resource} />
  if (!resume.seriesId) return <Button to="/dashboard">View drafts</Button>
  const { title, targetRole, version, seriesId, jobSnapshot, match, snapshot, status } = resume
  const context = jobSnapshot ? [jobSnapshot.job.title !== targetRole && jobSnapshot.job.title,
    jobSnapshot.job.company].filter(Boolean).join(' · ') || 'Job-specific' : 'General resume'
  const labels = { review: 'Review facts', rename: 'Rename version', delete: 'Delete version' }

  return (
    <div className="generator">
      <title>{title + ' — Resumr'}</title>
      <Link to="/dashboard">My resumes</Link>
      <h1>{title}</h1>
      <p>Version {version} · {targetRole && targetRole + ' · '}{context}</p>
      <div className="generation-actions">
        {status === 'review' ? <Button onClick={() => open('review')}><Check size={18} />Review facts</Button>
          : <span className="ready"><Check size={18} />Reviewed</span>}
        {status !== 'review' && <LinkAction resource="resume" id={id} />}
        <ExportPdf id={id} onReview={() => open('review')} />
        <Button disabled={busy} onClick={() => copy('working')}>Edit a copy</Button>
        <Button disabled={busy} variant="outline" onClick={() => copy('duplicate')}>Duplicate</Button>
        {targetRole && <Button variant="outline" to={'/dashboard/generate?from=' + id}><RefreshCw size={16} />Regenerate</Button>}
        <Button variant="outline" onClick={() => open('rename')}><Pencil size={16} />Rename</Button>
        <button className="danger" onClick={() => open('delete')}><Trash2 size={17} />Delete</button>
      </div>
      {error && !dialog && <p role="alert">{error}</p>}
      {notice && <p role="status" className="success">{notice}</p>}
      {status === 'review' && <p className="review-warning">Needs review · AI can change the meaning of a claim. Compare the wording with your original entries.</p>}
      <div className="generator-grid">
        <section aria-label="Read-only resume preview" className="generated-paper">
          <A4Preview document={model} />
        </section>
        <div className="version-side">
          <VersionHistory key={resume.updatedAt} seriesId={seriesId} id={id} />
          <section className="card generator-panel">
            <h2>Recommendations</h2>
            {match ? (
              <>
                {match.missingSkills.length > 0 && <p><strong>Missing skills</strong> · {match.missingSkills.join(', ')}</p>}
                {match.gaps.length > 0 && <p><strong>Check qualifications</strong> · {match.gaps.join(' · ')}</p>}
                {match.recommendations.map(item => <p key={item}>{item}</p>)}
                <details>
                  <summary>Saved job description</summary>
                  <p>{jobSnapshot.job.description}</p>
                </details>
              </>
            ) : <p>Check your examples for specific results you can support. For job-specific suggestions, <Link to="/dashboard/jobs">analyze a job</Link>.</p>}
          </section>
        </div>
      </div>
      {dialog && (
        <Dialog title={labels[dialog]} className="generation-review" busy={busy} onClose={() => setDialog('')}>
          <form className="fields" onSubmit={submit}>
            {dialog === 'rename' && <label>Resume title<input name="title" maxLength={60} required pattern=".*\S.*" defaultValue={title} /></label>}
            {dialog === 'delete' && <p>Delete version {version} of “{title}” permanently? Other versions and frozen application copies stay saved.</p>}
            {dialog === 'review' && (
              <>
                <p>Compare the generated summary and descriptions with your saved profile. Delete this version if anything is inaccurate.</p>
                <h3>Generated wording</h3>
                <ResumePaper resume={resume} />
                <h3>Original profile</h3>
                <ResumePaper resume={{ snapshot, template: 'modern' }} />
                <label className="review-check"><input required type="checkbox" />I checked the wording and confirm that all claims are accurate.</label>
              </>
            )}
            {error && <p role="alert">{error}</p>}
            <div className="generation-actions">
              <Button disabled={busy} variant="outline" onClick={() => setDialog('')}>Cancel</Button>
              <Button disabled={busy} type="submit" className={dialog === 'delete' ? 'delete-button' : ''}>
                {busy ? 'Saving…' : dialog === 'review' ? 'Mark reviewed' : dialog === 'rename' ? 'Save title' : 'Delete version'}
              </Button>
            </div>
          </form>
        </Dialog>
      )}
    </div>
  )
}

function VersionHistory({ seriesId, id }) {
  const { career } = useAuth()
  const load = useCallback(signal => career.getVersions(seriesId, signal), [career, seriesId])
  const history = useResource(load, 'resumes')
  return (
    <section className="card generator-panel">
      <h2><History size={18} />Version history</h2>
      {history.loading || history.error ? <LoadState {...history} /> : (
        <nav aria-label="Version history">
          {history.data.map(item => (
            <Link key={item.id} aria-current={item.id === id ? 'page' : undefined} to={'/dashboard/resumes/' + item.id}>
              <strong>V{item.version} · {item.title}</strong>
              <small>{new Date(item.createdAt).toLocaleDateString()} · {item.status === 'review' ? 'Needs review' : 'Reviewed'}</small>
            </Link>
          ))}
        </nav>
      )}
    </section>
  )
}
