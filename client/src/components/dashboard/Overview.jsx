import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, Clock3, ArrowUpRight } from 'lucide-react'
import { useAuth } from '../../auth/useAuth'
import useResource from '../../services/useResource'
import LoadState from '../common/LoadState'
import { When } from '../applications/Shared'

const labels = {
  tracked: 'Tracked', submitted: 'Submitted', awaiting: 'Awaiting response', active: 'In interview',
  offers: 'Offers received', accepted: 'Accepted', rejected: 'Rejected', followUps: 'Pending follow-ups',
  resumes: 'Resumes created', jobs: 'Jobs analyzed', reports: 'Verification reports',
}
const tracker = '/dashboard/applications'
function Agenda({ title, count, items, late }) {
  return <section className="track-panel card">
    <h3 className={'track-actions' + (late ? ' danger' : '')}>
      {late ? <Clock3 size={18} /> : <CalendarDays size={18} />}{title} · {count}
    </h3>
    {items.length ? items.map(item => <Link className="agenda-item" key={item.itemId} to={tracker + '/' + item._id}>
      <strong>{item.name} · {item.company}</strong>
      <p>{item.title} · <When item={item} /></p>
    </Link>) : <p>Nothing scheduled.</p>}
    {count > items.length && <p>Showing the first {items.length} by date.</p>}
  </section>
}

function Bars({ rows, max, percent = false }) {
  return <ul className="track-bars">
    {rows.map(([label, value]) => <li key={label}>
      <span>{label}</span>
      <span className="track-bar" aria-hidden="true"><span style={{ width: (max ? 100 * value / max : 0) + '%' }} /></span>
      <strong>{value == null ? '—' : value + (percent ? '%' : '')}</strong>
    </li>)}
  </ul>
}

function Analytics({ data }) {
  const [interval, choose] = useState('weekly')
  const series = data[interval]
  const { metrics, rates } = data
  const period = date => new Date(date).toLocaleDateString(undefined, { timeZone: 'UTC', month: 'short',
    ...(interval === 'weekly' ? { day: 'numeric' } : { year: 'numeric' }) })
  return <>
    <div className="track-columns">
      <section className="track-panel card">
        <h3>Pipeline by current status</h3>
        <Bars rows={data.distribution.map(({ status, count }) => [status, count])} max={metrics.tracked} />
      </section>
      <section className="track-panel card">
        <h3>Conversion from submission</h3>
        <Bars rows={[[ 'Response', rates.responses ], ['Interview', rates.interviews], ['Offer', rates.offers]]} max={100} percent />
        {!metrics.submitted && <p>Rates appear after your first recorded submission.</p>}
        <div className="dashboard-title">
          <h3>Activity</h3>
          <div className="filters">
            {['weekly', 'monthly'].map(key => <button key={key} aria-pressed={key === interval} onClick={() => choose(key)}>
              {key === 'weekly' ? 'Weekly' : 'Monthly'}
            </button>)}
          </div>
        </div>
        <Bars rows={series.map(row => [period(row.date), row.count])} max={Math.max(...series.map(row => row.count))} />
        <p>Timeline entries per {interval === 'weekly' ? 'week starting Monday' : 'month'} in UTC.</p>
      </section>
    </div>
    <details className="track-panel card">
      <summary>Recent activity</summary>
      {data.recent.map(row => <Link key={row._id} className="agenda-item" to={tracker + '/' + row.job._id}>
        <strong>{row.job.title} · {row.job.company}</strong>
        <p>{row.events.join(' · ')} · {new Date(row.at).toLocaleString()}</p>
      </Link>)}
    </details>
  </>
}

export default function Overview() {
  const { career } = useAuth()
  const resource = useResource(career.dashboard, 'dashboard')
  const { data, retry, error, loading } = resource
  useEffect(() => {
    if (!data || error || loading) return
    const next = Math.min(...[...data.upcoming, ...data.pending].map(item => Date.parse(item.at)))
    if (!Number.isFinite(next)) return
    const timer = setTimeout(retry, Math.min(2147483647, Math.max(1000, next - Date.now() + 500)))
    return () => clearTimeout(timer)
  }, [data, retry, error, loading])
  if (resource.loading || resource.error) return <LoadState {...resource} />
  const { metrics } = data
  return <section className="tracker overview" aria-label="Career overview">
    <div className="dashboard-title">
      <h1>Career overview</h1>
      <Link className="track-actions track-link" to={tracker}>Manage applications <ArrowUpRight size={18} /></Link>
    </div>
    <dl className="track-metrics card">
      {Object.entries(labels).map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{metrics[key]}</dd></div>)}
      <div><dt>Upcoming interviews</dt><dd>{metrics.upcoming}</dd></div>
    </dl>
    {metrics.tracked ? <>
      <div className="track-agenda">
        <Agenda title="Upcoming interviews" count={metrics.upcoming} items={data.upcoming} />
        <Agenda title="Overdue reminders" count={metrics.overdue} items={data.overdue} late />
        <Agenda title="Upcoming reminders" count={metrics.pending} items={data.pending} />
      </div>
      <p>Reminders are in-app only. Notifications aren’t guaranteed while Resumr is closed.</p>
      <Analytics data={data} />
    </> : <p><Link className="track-link" to={tracker}>Save your first opportunity</Link> to see your pipeline, interviews, reminders and conversion rates here.</p>}
    <details>
      <summary>How these numbers are calculated</summary>
      <p>Tracked includes archived records. The pipeline shows each current stage. The first selection of Applied, Screening,
        Assessment, Interview, Offer Received, Accepted or Rejected records a submission. Returning to an earlier stage keeps that history.</p>
      <p>Each rate counts distinct submissions that ever reached the relevant stage, divided by all recorded submissions.
        A response means screening, assessment, interview, offer, acceptance or rejection. Interview requires the Interview stage.
        Offers include acceptances. Accepted and rejected count recorded milestones. No recorded submissions means no rate.</p>
      <p>Awaiting response and In interview count unarchived records currently Applied or Interview. Upcoming interviews count
        scheduled future rounds, including assessments. Pending follow-ups are unfinished recruiter reminders, including overdue ones.
        Agendas exclude archives. Activity counts changes recorded in the timeline. Resumes include all saved drafts and versions.
        Jobs count saved analyses. Reports count completed and partial verifications.</p>
    </details>
  </section>
}
