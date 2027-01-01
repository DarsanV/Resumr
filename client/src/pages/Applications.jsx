import useNow from '../components/applications/useNow'
import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Columns3, FileCheck2, List, Plus, Search } from 'lucide-react'
import { useAuth } from '../auth/useAuth'
import { errorMessage } from '../services/api'
import useResource from '../services/useResource'
import Button from '../components/common/Button'
import LoadState from '../components/common/LoadState'
import { ApplicationForm, Options } from '../components/applications/Forms'
import { Status, Outcomes, When, Pager } from '../components/applications/Shared'
import { stages, priorities, employment, outcomes } from '../data/tracker'

function Filters({ onApply, busy }) {
  function submit(event) {
    event.preventDefault()
    onApply(Object.fromEntries([...new FormData(event.currentTarget)].filter(([, value]) => value)))
  }
  return <form className="card track-filters fields" onSubmit={submit} onReset={() => onApply({})}>
    <fieldset disabled={busy} className="track-actions">
      <input type="search" aria-label="Company or job title" name="q" placeholder="Company or job title" maxLength={160} />
      <select name="sort" aria-label="Sort by">
        <option value="updatedAt">Recently updated</option><option value="appliedOn">Application date</option>
        <option value="deadline">Earliest deadline</option><option value="company">Company name</option>
      </select>
      <select name="archived" aria-label="Archive filter"><option value="false">Current</option><option value="true">Archived</option></select>
      <Button type="submit"><Search size={16} />Apply filters</Button>
      <button type="reset">Reset</button>
    </fieldset>
    <details>
      <summary>More filters</summary>
      <div className="track-grid">
        {[['status', 'Status', stages], ['priority', 'Priority', priorities], ['employment', 'Employment type', employment],
          ['outcome', 'Either verification outcome', outcomes]].map(([name, label, items]) =>
          <label key={name}>{label}<select name={name}><option value="">All</option><Options items={items} /></select></label>)}
        <label>Applied from<input type="date" name="from" /></label>
        <label>Applied through<input type="date" name="to" /></label>
      </div>
    </details>
  </form>
}

function Opportunity({ app, move, busy, board, now }) {
  const first = items => items.sort((a, b) => Date.parse(a.at) - Date.parse(b.at))[0]
  const interview = first(app.interviews.filter(i => i.state === 'Scheduled' && Date.parse(i.at) >= now))
  const follow = first(app.reminders.filter(r => !r.done && r.kind === 'Recruiter follow-up'))
  const overdue = follow && Date.parse(follow.at) < now
  return <article className="card opportunity" id={'card-' + app._id} draggable={board && !busy}
    onDragStart={event => {
      event.dataTransfer.setData('application/x-resumr', app._id)
      event.dataTransfer.effectAllowed = 'move'
    }}>
    <div>
      <Link draggable={false} to={'/dashboard/applications/' + app._id}><strong>{app.title}</strong>{app.company}</Link>
      <p>{app.priority ? app.priority + ' priority' : 'No priority'}{app.employment && ' · ' + app.employment}</p>
    </div>
    <div>
      {app.appliedOn && <p>Applied · {app.appliedOn}</p>}
      {app.deadline && <p>Due · {app.deadline}</p>}
      {interview && <p>Interview · <When item={interview} /></p>}
      {follow && <p className={overdue ? 'danger' : ''}>{overdue ? 'Overdue follow-up' : 'Follow-up'} · <When item={follow} /></p>}
      {app.resume && <span className="track-actions"><FileCheck2 size={15} />Resume v{app.resume.version}</span>}
      <Outcomes link={app.verification} />
    </div>
    <Status app={app} busy={busy} change={status => move(app, status)} />
  </article>
}

function Board({ items, move, render }) {
  const [target, setTarget] = useState('')
  const board = useRef(null)
  useLayoutEffect(() => {
    const node = board.current
    const first = node.querySelector('.opportunity')?.parentElement
    if (first && first.getBoundingClientRect().right > node.getBoundingClientRect().right) {
      node.scrollLeft = first.getBoundingClientRect().left - node.getBoundingClientRect().left
    }
  }, [])
  return <div ref={board} className="track-board" tabIndex={0} role="region" aria-label="Application stages" onDragEnd={() => setTarget('')}>
    {stages.map(status => {
      const group = items.filter(app => app.status === status)
      return <section key={status} className={target === status ? 'drop-target' : ''}
        onDragOver={event => {
          if (event.dataTransfer.types.includes('application/x-resumr')) {
            event.preventDefault()
            setTarget(status)
          }
        }} onDrop={event => {
          event.preventDefault()
          setTarget('')
          const app = items.find(item => item._id === event.dataTransfer.getData('application/x-resumr'))
          if (app) move(app, status)
        }}>
        <h2>{status} <span>{group.length}</span></h2>
        {group.map(render)}
      </section>
    })}
  </div>
}

export default function Applications() {
  const { career, user } = useAuth()
  const { state } = useLocation()
  const pref = 'resumr-view-' + user.id
  const [board, setBoard] = useState(() => {
    try { return localStorage.getItem(pref) !== 'list' } catch { return true }
  })
  const [adding, setAdding] = useState(false)
  const [query, setQuery] = useState({})
  const [busy, setBusy] = useState(false)
  const focus = useRef(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState(state?.notice || '')
  const now = useNow()
  const load = useCallback(signal => career.applications(query, signal), [career, query])
  const resource = useResource(load, 'applications')
  const { data, loading, error: failure } = resource
  useLayoutEffect(() => {
    if (busy || !focus.current) return
    const card = document.getElementById('card-' + focus.current)
    focus.current = null
    card?.querySelector('select')?.focus()
  }, [busy, data])
  function view(next) {
    setBoard(next)
    try { localStorage.setItem(pref, next ? 'board' : 'list') } catch { /* Session only */ }
  }
  function filter(next) {
    if (busy) return
    setQuery(next)
    setError('')
    setNotice('')
    resource.retry()
  }
  async function move(app, status) {
    if (busy || app.status === status) return
    focus.current = app._id
    setBusy(true)
    setNotice('')
    setError('')
    try {
      // Leave the card in its confirmed column until the server commits.
      const { data: saved } = await career.change(app, '/status', { status })
      resource.setData(previous => ({ ...previous, items: previous.items.map(item =>
        item._id === app._id ? { ...item, status, revision: saved.application.revision } : item) }))
      setNotice(app.title + ' moved to ' + status + '.')
      const result = await career.applications(query)
      resource.setData(result.data.applications)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }
  const render = app => <Opportunity key={app._id} {...{ app, move, busy, board, now }} />
  return <div className="tracker">
    <title>Applications — Resumr</title>
    <div className="dashboard-title">
      <div><h1>Applications</h1><p>Track opportunities from first look to final decision.</p></div>
      <Button onClick={() => setAdding(true)}><Plus size={18} />New opportunity</Button>
    </div>
    <Filters onApply={filter} busy={busy} />
    <div className="dashboard-title">
      <div className="filters" role="group" aria-label="Application view">
        <button aria-pressed={board} onClick={() => view(true)}><Columns3 size={16} /> Board</button>
        <button aria-pressed={!board} onClick={() => view(false)}><List size={16} /> List</button>
      </div>
      {data && <p>{data.total} {query.archived === 'true' && 'archived '}{data.total === 1 ? 'opportunity' : 'opportunities'} · {data.items.length} on this page</p>}
    </div>
    <p>{board && 'Drag a card or use its status menu. '}Selecting a hiring stage records a submission. Saved and Withdrawn alone do not.</p>
    {notice && <p role="status" className="success">{notice}</p>}
    {error && <div role="alert">{error} <Button variant="outline" onClick={() => filter(query)}>Reload</Button></div>}
    {loading || failure ? <LoadState {...resource} /> : <>
      {!data.items.length ? <section className="card empty-state"><h2>{Object.keys(query).length ? 'No matching opportunities' : 'Your pipeline is empty'}</h2>
        <p>Save a role here or from a job analysis. You can update the stage whenever you’re ready.</p></section>
        : board ? <Board items={data.items} move={move} render={render} /> : <div className="track-list">{data.items.map(render)}</div>}
      <Pager page={data.page} more={data.page * data.limit < data.total} change={page => filter({ ...query, page })} />
    </>}
    {adding && <ApplicationForm onClose={() => setAdding(false)} />}
  </div>
}
