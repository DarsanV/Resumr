import useNow from '../components/applications/useNow'
import { useCallback, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Plus, Trash2 } from 'lucide-react'
import { useAuth } from '../auth/useAuth'
import { errorMessage } from '../services/api'
import useResource from '../services/useResource'
import LoadState from '../components/common/LoadState'
import Button from '../components/common/Button'
import ExportPdf from '../components/editor/ExportPdf'
import { ActionDialog, ApplicationForm, EventForm } from '../components/applications/Forms'
import { ChooseResource } from '../components/applications/Links'
import { Status, When, Pager, Outcomes } from '../components/applications/Shared'
import { wallTime } from '../data/tracker'

const home = '/dashboard/applications'
const byDate = (a, b) => Date.parse(a.at) - Date.parse(b.at)

function External({ href, children }) {
  return href && <a className="track-link" href={href} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">{children} ↗</a>
}

function Timeline({ id }) {
  const { career } = useAuth()
  const [page, setPage] = useState(1)
  const load = useCallback(signal => career.activity(id, page, signal), [career, id, page])
  const result = useResource(load, 'activity')
  if (result.loading || result.error) return <LoadState {...result} />
  return <>
    <ol className="track-history">
      {result.data.items.map(row => <li key={row._id}>
        <strong>{row.events.join(' · ')}</strong>
        <p>{new Date(row.at).toLocaleString()}</p>
        {row.link && <div className="track-actions">
          {row.link.title}
          {row.resource === 'resume' && <>v{row.link.version}<ExportPdf snapshot={id + '/snapshots/' + row.link.snapshot} /></>}
          {row.resource === 'analysis' && <Link className="track-link" to={'/dashboard/jobs?analysis=' + row.link.source}>Open analysis</Link>}
          {row.resource === 'verification' && <>
            <Outcomes link={row.link} />
            <Link className="track-link" to={'/dashboard/verify?report=' + row.link.source}>Report · {new Date(row.link.at).toLocaleString()}</Link>
          </>}
        </div>}
      </li>)}
    </ol>
    <Pager page={page} more={result.data.more} change={next => { setPage(next); result.retry() }} />
  </>
}

function Resources({ app, open, run, busy }) {
  const { career, user } = useAuth()
  const navigate = useNavigate()
  const { resume, analysis, verification, title, company, location = '', description = '', website, postingUrl } = app
  const snapshot = resume && app._id + '/snapshots/' + resume.snapshot
  const job = { title, company, location, description }
  const check = { company, role: title, location, description, website, postingUrl }
  const link = resource => <Button variant="outline" onClick={() => open({ resource })}>Link {resource}</Button>
  return <section className="track-panel card">
    <h2>Linked records</h2>
    <h3>Resume</h3>
    {resume ? <>
      <p>{resume.title} · Version {resume.version} · Frozen copy</p>
      {!resume.available && <p>Original unavailable. The saved copy is still accessible.</p>}
      <div className="track-actions">
        {resume.available && <Button variant="outline" to={'/dashboard/resumes/' + resume.source}>Open version</Button>}
        <ExportPdf snapshot={snapshot} />
        <Button variant="outline" disabled={busy} onClick={() => run(async () => {
          const result = await career.copySnapshot(snapshot)
          navigate('/dashboard/editor/' + result.data.resume.id)
        })}>Edit a copy</Button>
      </div>
    </> : <p>No resume linked. Choose a reviewed version.</p>}
    <div className="track-actions">
      {link('resume')}
      <Button variant="outline" to={'/dashboard/generate' + (analysis?.available ? '?analysis=' + analysis.source : '')}>
        {analysis?.available ? 'Generate tailored resume' : 'Generate resume'}
      </Button>
    </div>
    <h3>Job analysis</h3>
    {analysis ? <>
      <p>{analysis.title}{analysis.score != null && ' · ' + analysis.score + '% match'} · {new Date(analysis.at).toLocaleString()}</p>
      {!analysis.available ? <p>Original unavailable. Saved summary retained.</p>
        : <Link className="track-link" to={'/dashboard/jobs?analysis=' + analysis.source}>{analysis.changed ? 'Open updated analysis' : 'Open analysis'}</Link>}
    </> : <p>Link an analysis to tailor a resume to this job.</p>}
    <div className="track-actions">
      {link('analysis')}
      <Button variant="outline" to="/dashboard/jobs" state={{ job, owner: user.id }}>Analyze job</Button>
    </div>
    <h3>Verify AI</h3>
    {verification ? <>
      <p>{verification.title} · {new Date(verification.at).toLocaleString()}</p>
      <Outcomes link={verification} />
      {verification.available ? <Link className="track-link" to={'/dashboard/verify?report=' + verification.source}>Open report or re-verify</Link>
        : <p>Original unavailable. Saved outcomes retained.</p>}
    </> : <p>No verification linked.</p>}
    <div className="track-actions">
      {link('verification')}
      <Button variant="outline" to="/dashboard/verify" state={{ verification: check, owner: user.id }}>Verify company</Button>
    </div>
  </section>
}

function Schedule({ app, collection, open, busy, run, update, now }) {
  const meeting = collection === 'interviews'
  const name = meeting ? 'interview' : 'reminder'
  const items = [...app[collection]].sort(byDate)
  return <section className="track-panel card">
    <div className="dashboard-title">
      <h2>{meeting ? 'Interviews & assessments' : 'Reminders'}</h2>
      <Button variant="outline" onClick={() => open({ collection })}><Plus size={16} />Add {name}</Button>
    </div>
    {!meeting && <p>In-app only. No notification is guaranteed when Resumr is closed. Use Recruiter follow-up to set a follow-up date.</p>}
    {!items.length && <p>No {collection} yet.</p>}
    {items.map(item => {
      const path = '/' + collection + '/' + item._id
      const overdue = !meeting && !item.done && Date.parse(item.at) < now
      const { _id, at, ...fields } = item
      return <div className="track-event" key={_id}>
        <strong>{item.title}</strong>
        <p>{[item.kind, item.round, item.mode].filter(Boolean).join(' · ')}</p>
        <p className={overdue ? 'danger' : ''}>{meeting ? item.state : item.done ? 'Completed' : overdue ? 'Overdue' : 'Due'} · <When item={item} /></p>
        {meeting && <>
          <p>{item.location} <External href={item.url}>Meeting link</External></p>
          {item.preparation && <p className="track-copy">{item.preparation}</p>}
          {item.outcome && <p>Outcome · {item.outcome}</p>}
        </>}
        <div className="track-actions">
          <Button variant="outline" onClick={() => open({ collection, item })}>Edit {name}</Button>
          {!meeting && <Button disabled={busy} onClick={() => run(() => update(path, {
            item: { ...fields, local: wallTime(at, item.zone), done: !item.done },
          }))}>{item.done ? 'Reopen' : 'Complete'}</Button>}
          <button className="danger" onClick={() => open({ remove: path, name })}>Delete {name}</button>
        </div>
      </div>
    })}
  </section>
}

function Detail({ id }) {
  const { career } = useAuth()
  const navigate = useNavigate()
  const { state } = useLocation()
  const load = useCallback(signal => career.application(id, signal), [career, id])
  const resource = useResource(load, 'application')
  const [dialog, open] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState(state?.notice || '')
  const now = useNow()
  const app = resource.data
  function close() { open(null) }
  async function run(action) {
    setBusy(true)
    setError('')
    setNotice('')
    try { await action() } catch (err) { setError(errorMessage(err)) }
    finally { setBusy(false) }
  }
  async function update(path, data, method) {
    await career.change(app, path, data, method)
    if (!path && method === 'delete') {
      navigate(home, { replace: true, state: { notice: 'Application deleted.' } })
      return
    }
    setNotice('Changes saved.')
    setError('')
    resource.retry()
  }
  if (resource.loading || resource.error) return <LoadState {...resource} />
  const info = [
    ['Priority', app.priority], ['Application date', app.appliedOn], ['Deadline', app.deadline], ['Source', app.source],
    ['Location', app.location], ['Employment', app.employment], ['Arrangement', app.arrangement],
    ['Salary', [app.salary, app.currency].filter(Boolean).join(' ')], ['Recruiter', app.recruiter], ['Contact', app.contact],
  ]
  const props = { onUpdate: update, onClose: close }
  return <>
    <title>{app.title + ' — ' + app.company + ' — Resumr'}</title>
    <div className="dashboard-title">
      <div><h1>{app.title}</h1><p>{app.company} · {app.archived ? 'Archived' : 'Tracking'} · {id.slice(-6)}</p></div>
      <Status app={app} busy={busy} change={status => run(() => update('/status', { status }))} />
    </div>
    <p>Choosing a hiring stage records submission history. Saved and Withdrawn alone do not.</p>
    <div className="track-actions">
      <Button onClick={() => open({ edit: true })}>Edit application</Button>
      <Button variant="outline" disabled={busy} onClick={() => run(() => update('/archive', { archived: !app.archived }))}>
        {app.archived ? 'Restore' : 'Archive'}
      </Button>
      <button className="danger track-actions" onClick={() => open({ remove: '', name: 'application' })}><Trash2 size={16} />Delete application</button>
    </div>
    {notice && <p role="status" className="success">{notice}</p>}
    {error && <div role="alert">{error} <Button variant="outline" onClick={resource.retry}>Reload</Button></div>}
    <div className="track-columns">
      <div className="track-stack">
        <section className="track-panel card">
          <h2>Job details</h2>
          <dl>{info.filter(([, value]) => value).map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
          <div className="track-actions"><External href={app.postingUrl}>Job posting</External><External href={app.website}>Company website</External></div>
          {app.description && <details><summary>Job description</summary><p className="track-copy">{app.description}</p></details>}
          <h3>Personal notes</h3><p className="track-copy">{app.notes || 'No notes yet.'}</p>
        </section>
        {['interviews', 'reminders'].map(collection =>
          <Schedule key={collection} {...{ app, collection, open, busy, run, update, now }} />)}
      </div>
      <div className="track-stack">
        <Resources {...{ app, open, run, busy }} />
        <section className="track-panel card"><h2>Activity timeline</h2><Timeline key={app.revision} id={id} /></section>
      </div>
    </div>
    {dialog?.edit && <ApplicationForm application={app} {...props} />}
    {dialog?.resource && <ChooseResource resource={dialog.resource} {...props} />}
    {dialog?.collection && <EventForm {...dialog} {...props} />}
    {dialog?.name && <ActionDialog title={'Delete ' + dialog.name + '?'} save="Delete" danger onClose={close}
      submit={() => update(dialog.remove, {}, 'delete')}>
      <p>{dialog.remove ? 'This permanently removes the ' + dialog.name + '.' :
        'This deletes the opportunity, frozen resumes, interviews, reminders and history. Original linked records stay saved.'}</p>
    </ActionDialog>}
  </>
}

export default function ApplicationDetail() {
  const { id } = useParams()
  return <div className="tracker">
    <Link to={home} className="track-link track-actions"><ArrowLeft size={16} />Applications</Link>
    {/^[a-f0-9]{24}$/.test(id) ? <Detail key={id} id={id} /> : <p role="alert">Application unavailable.</p>}
  </div>
}
