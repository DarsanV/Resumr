import { useCallback, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowRight, CheckCircle2, FileText, ListChecks, Sparkles } from 'lucide-react'
import Button from '../components/common/Button'
import Dialog from '../components/common/Dialog'
import LoadState from '../components/common/LoadState'
import ResumePaper from '../components/resume/ResumePaper'
import { useAuth } from '../auth/useAuth'
import useResource from '../services/useResource'
import { errorMessage } from '../services/api'
import './Generator.css'

export default function Generate() {
  const [params] = useSearchParams()
  return <Setup key={params.toString()} from={params.get('from')} analysis={params.get('analysis')} />
}

function Setup({ from, analysis }) {
  const { career } = useAuth()
  const load = useCallback(async signal => {
    if (from && !/^[a-f0-9]{24}$/.test(from)) throw new Error('Invalid version')
    const [source, jobs] = await Promise.all([
      career.getProfile(signal), from ? career.getResume(from, signal) : career.listAnalyses(signal),
    ])
    return { data: { setup: { ...source.data, ...jobs.data } } }
  }, [career, from])
  const resource = useResource(load, 'setup')
  if (resource.loading || resource.error) return <LoadState {...resource} />
  if (from && !resource.data.resume?.seriesId) return <p role="alert">Select a generated version to regenerate.</p>
  return <GenerationForm {...resource.data} initialId={analysis} />
}

function GenerationForm({ profile, updatedAt, analyses = [], resume, initialId }) {
  const navigate = useNavigate()
  const { career } = useAuth()
  const initialJob = resume?.jobSnapshot?.job ?? analyses.find(item => item.id === initialId)
  const [specific, setSpecific] = useState(Boolean(initialJob || initialId))
  const [jobId, setJobId] = useState(initialJob?.id ?? '')
  const [role, setRole] = useState(resume?.targetRole ?? initialJob?.title ?? profile?.personal.headline ?? '')
  const [title, setTitle] = useState(resume?.title ?? initialJob?.title.slice(0, 60) ?? '')
  const [requestId, setRequestId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const job = specific && (resume?.jobSnapshot?.job ?? analyses.find(item => item.id === jobId))
  const ready = profile && Boolean(profile.personal.summary || profile.skills.length || profile.projects.length ||
    profile.experience.length || profile.education.some(item => item.degree) || profile.certifications.length || profile.achievements?.length)
  const complete = ready && title.trim() && role.trim() && (!specific || job)

  function selectJob(id) {
    const chosen = analyses.find(entry => entry.id === id)
    setJobId(id)
    if (chosen) {
      if (!title || title === job?.title.slice(0, 60)) setTitle(chosen.title.slice(0, 60))
      setRole(chosen.title)
    }
  }

  async function generate() {
    if (busy || !complete) return
    setBusy(true)
    setError('')
    try {
      const fields = { requestId, profileUpdatedAt: updatedAt }
      if (!resume) Object.assign(fields, {
        title, targetRole: role, analysisId: job?.id, analysisUpdatedAt: job?.updatedAt,
      })
      const { data } = await career.generate(fields, resume?.id)
      navigate('/dashboard/resumes/' + data.resume.id, { replace: true, state: { created: true } })
    } catch (err) {
      setError(errorMessage(err))
      setBusy(false)
    }
  }

  return (
    <div className="generator">
      <title>Resume generator — Resumr</title>
      <h1>{resume ? 'Regenerate resume' : 'Generate resume'}</h1>
      <p>{resume ? 'Use your current profile and the original target. All previous versions stay saved.'
        : 'Start with your saved career profile and choose a focus for this version.'}</p>
      <div className="generator-grid">
        <form className="card generator-panel fields" onSubmit={event => {
          event.preventDefault()
          if (complete) { setRequestId(crypto.randomUUID()); setError('') }
        }}>
          <h2>Resume details</h2>
          {!resume && (
            <div className="generation-mode" role="group" aria-label="Resume type">
              <button type="button" aria-pressed={!specific} onClick={() => setSpecific(false)}>
                <FileText size={18} />General
              </button>
              <button type="button" aria-pressed={specific} onClick={() => setSpecific(true)}>
                <ListChecks size={18} />Job-specific
              </button>
            </div>
          )}
          {specific && !resume && (
            <>
              <label>Saved job analysis
                <select required value={jobId} onChange={event => selectJob(event.target.value)}>
                  <option value="">Choose an analysis</option>
                  {analyses.map(item => <option key={item.id} value={item.id}>
                    {[item.title, item.company, new Date(item.updatedAt).toLocaleString()].filter(Boolean).join(' · ')}
                  </option>)}
                </select>
              </label>
              {!job && <p>{initialId && !initialJob ? 'That report is no longer available. ' : ''}
                {!analyses.length && 'No saved analyses yet. '}<Link to="/dashboard/jobs">Analyze a job</Link>
              </p>}
            </>
          )}
          {resume && job && <p>Saved job · {job.title} {job.company}</p>}
          <label>Resume title
            <input required maxLength={60} readOnly={!!resume} value={title} placeholder="e.g. Spring applications"
              onChange={event => setTitle(event.target.value)} />
          </label>
          <label>Target role
            <input required maxLength={160} readOnly={!!resume} list="target-roles" value={role}
              placeholder="Choose or enter a role" onChange={event => setRole(event.target.value)} />
          </label>
          <datalist id="target-roles">
            {[...new Set([profile?.personal.headline, ...(profile?.experience ?? []).map(e => e.role),
              ...analyses.map(e => e.title)].filter(Boolean))].map(value => <option key={value} value={value} />)}
          </datalist>
          <Button type="submit" disabled={!complete}>Review details <ArrowRight size={18} /></Button>
          {resume && <Button variant="outline" to={'/dashboard/resumes/' + resume.id}>Cancel</Button>}
        </form>
        <section className="card generator-panel">
          <h2>Career profile</h2>
          {ready ? (
            <>
              <p className="ready"><CheckCircle2 size={18} />Ready to generate</p>
              <p>{profile.personal.fullName}</p>
              <ul className="profile-counts">
                {['skills', 'experience', 'projects', 'education', 'certifications', 'achievements'].map(key => (
                  <li key={key}>{key}<strong>{profile[key]?.length ?? 0}</strong></li>
                ))}
              </ul>
              <p>Empty sections will be left out.</p>
            </>
          ) : <p>{profile ? 'Add skills, a summary, a degree, a certification, an achievement, experience or a project.'
            : 'Save a profile with your details and at least one skill or career entry to get started.'}</p>}
          <Link to="/dashboard/profile">{profile ? 'Update career profile' : 'Create career profile'}</Link>
        </section>
      </div>
      {requestId && (
        <Dialog title="Review before generation" className="generation-review" busy={busy} onClose={() => setRequestId('')}>
          <p><strong>{title}</strong> · {role}</p>
          <p>{job ? ['Job-specific', job.title, job.company, job.location].filter(Boolean).join(' · ') : 'General resume'}</p>
          <details>
            <summary>Review saved profile</summary>
            <ResumePaper resume={{ template: 'modern', snapshot: profile }} />
          </details>
          <p>The AI receives your target, career wording, skills, degrees, achievements, certificate names and matching job terms.
            Contact fields stay private. Check free text for sensitive details before continuing.</p>
          <p>We’ll save a new version for you to check against your profile.</p>
          {error && <p role="alert">{error}</p>}
          {busy && <div role="status">Writing your resume…<progress aria-label="Generation in progress" /></div>}
          <div className="generation-actions">
            <Button disabled={busy} variant="outline" onClick={() => setRequestId('')}>Back</Button>
            <Button disabled={busy} onClick={generate}><Sparkles size={17} />{busy ? 'Generating…' : 'Generate resume'}</Button>
          </div>
        </Dialog>
      )}
    </div>
  )
}
