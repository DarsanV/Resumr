import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Dialog from '../common/Dialog'
import Button from '../common/Button'
import { errorMessage } from '../../services/api'
import { useAuth } from '../../auth/useAuth'
import { stages, priorities, employment, arrangements, wallTime, categories, types, modes, states } from '../../data/tracker'

export function Options({ items }) {
  return items.map(value => <option key={value}>{value}</option>)
}

export function ActionDialog({ title, submit, children, onClose, save = 'Save', danger, disabled }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [duplicate, setDuplicate] = useState(false)
  async function handle(event) {
    event.preventDefault()
    if (busy) return
    const data = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    setError('')
    try {
      await submit(data, duplicate)
      onClose()
    } catch (err) {
      setDuplicate(!!err.response?.data?.duplicate)
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }
  return <Dialog title={title} className="track-dialog" onClose={onClose} busy={busy}>
    <form className="fields" onSubmit={handle} onChange={() => { setDuplicate(false); setError('') }}>
      <fieldset disabled={busy}>{children}</fieldset>
      {error && <p role="alert">{error}</p>}
      <div className="track-actions">
        <Button variant="outline" disabled={busy} onClick={onClose}>Cancel</Button>
        <Button type="submit" className={danger ? 'delete-button' : ''} disabled={busy || disabled}>
          {busy ? 'Saving…' : duplicate ? 'Save another' : save}
        </Button>
      </div>
    </form>
  </Dialog>
}

function Field({ name, label, data, items, type = 'text', max = 160, required, ...props }) {
  const attrs = { name, defaultValue: data?.[name] || '', required, ...props }
  return <label>{label}{required && ' *'}
    {items ? <select {...attrs}>{!required && <option value="">Unspecified</option>}<Options items={items} /></select>
      : type === 'area' ? <textarea {...attrs} maxLength={max} />
        : <input {...attrs} type={type} maxLength={max} />}
  </label>
}

export function ApplicationForm({ application, report, onClose, onUpdate }) {
  const { career } = useAuth()
  const navigate = useNavigate()
  const [requestId] = useState(() => crypto.randomUUID())
  const data = application || report?.job
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  async function submit(fields, allowDuplicate) {
    if (application) return onUpdate('', fields)
    const { followUp, ...job } = fields
    const reminder = followUp ? { local: followUp, zone, title: 'Recruiter follow-up', kind: 'Recruiter follow-up' } : undefined
    const result = await career.track({ ...job, reminder, requestId, analysisId: report?.id, allowDuplicate })
    navigate('/dashboard/applications/' + result.data.application._id, { state: { notice: 'Opportunity saved.' } })
  }
  return <ActionDialog title={application ? 'Edit application' : 'New opportunity'} submit={submit} onClose={onClose}
    save={application ? 'Save changes' : 'Save opportunity'}>
    <p>{report && 'The saved analysis will be linked. '}Only company and job title are required.</p>
    <div className="track-grid">
      <Field data={data} name="company" label="Company" required />
      <Field data={data} name="title" label="Job title" required />
      {!application && <label>Status<select name="status"><Options items={stages} /></select></label>}
      <Field data={data} name="priority" label="Priority" items={priorities} />
      <Field data={data} name="appliedOn" label="Application date" type="date" />
      <Field data={data} name="deadline" label="Deadline" type="date" />
    </div>
    {!application && <p>Selecting Applied or a later hiring stage records a submission. Dates alone leave the status unchanged.</p>}
    <Field data={data} name="description" label="Job description" type="area" max={20000} />
    <div className="track-grid">
      <Field data={data} name="postingUrl" label="Job posting URL" type="url" max={2048} />
      <Field data={data} name="website" label="Company website" type="url" max={2048} />
      <Field data={data} name="location" label="Location" />
      <Field data={data} name="source" label="Application source" />
      <Field data={data} name="employment" label="Employment type" items={employment} />
      <Field data={data} name="arrangement" label="Work arrangement" items={arrangements} />
      <Field data={data} name="salary" label="Expected salary range" />
      <Field data={data} name="currency" label="Currency" max={3} pattern="[A-Za-z]{3}" placeholder="e.g. INR" />
      <Field data={data} name="recruiter" label="Recruiter name" />
      <Field data={data} name="contact" label="Recruiter contact" max={500} />
    </div>
    <Field data={data} name="notes" label="Personal notes" type="area" max={10000} />
    {!application && <Field name="followUp" type="datetime-local" label={'Recruiter follow-up · ' + zone} />}
    <p>Manage follow-up dates under Reminders. These are in-app only. Notifications aren’t guaranteed while Resumr is closed.</p>
  </ActionDialog>
}

export function EventForm({ item, collection, onUpdate, onClose }) {
  const meeting = collection === 'interviews'
  const zone = item?.zone || Intl.DateTimeFormat().resolvedOptions().timeZone
  const data = { ...item, zone, local: item && wallTime(item.at, zone) }
  const title = (item ? 'Edit ' : 'Add ') + (meeting ? 'interview' : 'reminder')
  async function submit(fields) {
    if (!meeting) fields.done = !!fields.done
    await onUpdate('/' + collection + (item ? '/' + item._id : ''), { item: fields }, item ? 'put' : 'post')
  }
  return <ActionDialog title={title} onClose={onClose} submit={submit}>
    <Field data={data} name="title" label="Title" required />
    <div className="track-grid">
      <Field data={data} name="kind" label="Type" items={meeting ? types : categories} required />
      {meeting && <Field data={data} name="round" label="Round" />}
      <Field data={data} name="local" label={meeting ? 'Date and time' : 'Due date and time'} type="datetime-local" required />
      <Field data={data} name="zone" label="Time zone" list="track-zones" required />
      <datalist id="track-zones"><Options items={['UTC', ...Intl.supportedValuesOf('timeZone')]} /></datalist>
      {meeting && <>
        <Field data={data} name="mode" label="Mode" items={modes} required />
        <Field data={data} name="state" label="Status" items={states} required />
        <Field data={data} name="url" label="Meeting URL" type="url" max={2048} />
        <Field data={data} name="location" label="Location" max={500} />
      </>}
    </div>
    <p>Use a time zone such as Asia/Kolkata. For a repeated hour at the end of daylight saving, the earlier time is used.</p>
    {meeting ? <>
      <Field data={data} name="preparation" label="Preparation notes" type="area" max={4000} />
      <Field data={data} name="outcome" label="Outcome" type="area" max={1000} />
    </> : <label className="track-check"><input type="checkbox" name="done" defaultChecked={item?.done} /> Completed</label>}
  </ActionDialog>
}
