import { useCallback, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Link2 } from 'lucide-react'
import { useAuth } from '../../auth/useAuth'
import useResource from '../../services/useResource'
import Button from '../common/Button'
import LoadState from '../common/LoadState'
import { ActionDialog, ApplicationForm } from './Forms'
import { Pager } from './Shared'

const sources = {
  resume: ['getResumes', 'resumes', 'Reviewed resume version'],
  analysis: ['listAnalyses', 'analyses', 'Job analysis'],
  verification: ['verifications', 'verifications', 'Verification report'],
}

export function ChooseResource({ resource, onUpdate, onClose }) {
  const { career } = useAuth()
  const [load, key, label] = sources[resource]
  const result = useResource(career[load], key)
  const records = result.data?.filter(item => resource === 'resume' ? item.seriesId && item.status !== 'review'
    : resource !== 'verification' || ['complete', 'partial'].includes(item.status))
  return <ActionDialog title={'Link ' + label.toLowerCase()} save="Link to application" disabled={!records?.length}
    onClose={onClose} submit={({ id }) => onUpdate('/links', { id, resource })}>
    {result.loading || result.error ? <LoadState {...result} /> : !records.length ? <p>No eligible records yet.</p>
      : <label>{label}<select name="id" required defaultValue="">
        <option value="">Choose a record</option>
        {records.map(item => <option value={item.id} key={item.id}>
          {[item.title || item.name, item.company, item.version && 'v' + item.version,
            new Date(item.updatedAt || item.createdAt).toLocaleString()].filter(Boolean).join(' · ')}
        </option>)}
      </select></label>}
    <p>The selected link becomes current. Earlier links stay in the timeline. Linking a resume keeps a separate copy until you delete the application.</p>
  </ActionDialog>
}

function ChooseApplication({ resource, id, onClose }) {
  const { career } = useAuth()
  const navigate = useNavigate()
  const [page, setPage] = useState(1)
  const load = useCallback(signal => career.applications({ page }, signal), [career, page])
  const result = useResource(load, 'applications')
  const items = result.data?.items
  async function submit({ application }) {
    const target = items.find(item => item._id === application)
    await career.change(target, '/links', { resource, id })
    navigate('/dashboard/applications/' + target._id, { state: { notice: 'Link saved.' } })
  }
  return <ActionDialog title="Link to application" onClose={onClose} submit={submit} save="Link record"
    disabled={result.loading || !items?.length || !!result.error}>
    {result.loading || result.error ? <LoadState {...result} /> : <>
      {items.length ? <label>Application<select name="application" required defaultValue="">
        <option value="">Choose an opportunity</option>
        {items.map(item => <option key={item._id} value={item._id}>
          {item.company} · {item.title} · {item.status} · {item._id.slice(-6)}
        </option>)}
      </select></label> : <p>Create or restore an application first.</p>}
      <Pager page={page} more={page * result.data.limit < result.data.total} change={next => { setPage(next); result.retry() }} />
    </>}
    <p>This updates the current link and keeps previous links in the timeline. The application status stays unchanged.</p>
  </ActionDialog>
}

export function LinkAction({ resource, id, report }) {
  const [dialog, setDialog] = useState('')
  const close = () => setDialog('')
  return <>
    {report && <Button variant="outline" onClick={() => setDialog('create')}>Save to Applications</Button>}
    <Button variant="outline" onClick={() => setDialog('link')}><Link2 size={16} />Link to application</Button>
    {dialog === 'link' && <ChooseApplication resource={resource} id={id} onClose={close} />}
    {dialog === 'create' && <ApplicationForm report={report} onClose={close} />}
  </>
}
