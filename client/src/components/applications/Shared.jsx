import { stages } from '../../data/tracker'
import Button from '../common/Button'
import { Options } from './Forms'

export function Pager({ page, more, change }) {
  return (more || page > 1) && <div className="track-actions">
    <Button variant="outline" disabled={page === 1} onClick={() => change(page - 1)}>Previous</Button>
    <span>Page {page}</span>
    <Button variant="outline" disabled={!more} onClick={() => change(page + 1)}>Next</Button>
  </div>
}

export function Status({ app, busy, change }) {
  return <select className="stage-picker" data-stage={app.status} value={app.status} disabled={busy}
    aria-label={'Status for ' + app.title + ' at ' + app.company} onChange={event => change(event.target.value)}>
    <Options items={stages} />
  </select>
}

export function When({ item }) {
  return <time dateTime={item.at}>{new Date(item.at).toLocaleString(undefined, {
    timeZone: item.zone, dateStyle: 'medium', timeStyle: 'short',
  })} · {item.zone}</time>
}

export function Outcomes({ link }) {
  return link && <div className="track-outcomes">
    <span>Company · {link.companyOutcome}</span>
    <span>Job · {link.jobOutcome}</span>
  </div>
}
