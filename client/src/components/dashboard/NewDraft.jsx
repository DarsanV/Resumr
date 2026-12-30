import { useState } from 'react'
import { Link } from 'react-router-dom'
import { templates } from '../../data/resumes'
import { useAuth } from '../../auth/useAuth'
import { errorMessage } from '../../services/api'
import Dialog from '../common/Dialog'
import Button from '../common/Button'

export default function NewDraft({ initialTemplate, onClose, onCreate }) {
  const { career } = useAuth()
  const [title, setTitle] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event) {
    event.preventDefault()
    if (!title.trim() || busy) return
    const template = event.currentTarget.elements.template.value
    setBusy(true)
    setError('')
    try {
      const { data } = await career.createResume({ title: title.trim(), template })
      onCreate(data.resume)
    } catch (err) {
      setError(errorMessage(err))
      setBusy(false)
    }
  }

  return (
    <Dialog title="Create resume" onClose={onClose} busy={busy}>
      <form className="draft-form" onSubmit={submit}>
        <label>Resume title
          <input required maxLength={60} value={title} placeholder="e.g. Product Designer" disabled={busy}
            onChange={event => setTitle(event.target.value)} />
        </label>
        <label>Template
          <select name="template" defaultValue={initialTemplate} disabled={busy}>
            {templates.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <p>This draft saves a copy of your current <Link to="/dashboard/profile">career profile</Link>.
          Without a saved profile, you’ll get a blank layout. Later profile changes only affect new drafts.</p>
        {error && <p role="alert">{error}</p>}
        <Button type="submit" disabled={busy || !title.trim()}>{busy ? 'Saving…' : 'Create draft'}</Button>
      </form>
    </Dialog>
  )
}
