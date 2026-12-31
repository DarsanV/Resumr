import { useState } from 'react'
import { Sparkles } from 'lucide-react'
import { useAuth } from '../../auth/useAuth'
import { errorMessage } from '../../services/api'
import Button from '../common/Button'
import Dialog from '../common/Dialog'

export default function WritingAssistant({ resume, entry, kind, close, apply }) {
  const { career } = useAuth()
  const [action, setAction] = useState('improve')
  const [result, setResult] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function request() {
    setBusy(true)
    setError('')
    setResult(null)
    try {
      const { data } = await career.rewrite(resume.id, { action, kind, text: entry.description, id: entry.id })
      setResult(data)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog title="Writing assistant" className="editor-dialog" onClose={close} busy={busy}>
      <div className="fields">
        <label>Writing goal
          <select aria-label="Writing goal" disabled={busy} value={action} onChange={event => {
            setAction(event.target.value)
            setResult(null)
            setError('')
          }}>
            <option value="improve">Improve professional wording</option>
            <option value="shorten">Shorten</option>
            <option value="clarify">Improve clarity</option>
            <option value="bullets">Rewrite as bullet points</option>
            {resume.jobSnapshot && <option value="tailor">Tailor to saved job</option>}
          </select>
        </label>
        <div><h3>Original</h3><p className="writing-text">{entry.description}</p></div>
        {result ? (
          <>
            <div><h3>Suggestion</h3><p className="writing-text suggestion">{result.suggestion}</p></div>
            <p>Check the facts, dates and your role in the work before accepting. The assistant only saw this passage{action === 'tailor' && ' and matching job terms'}.</p>
          </>
        ) : <p>Remove sensitive information before sending this passage to the AI provider.</p>}
        {error && <p role="alert">{error}</p>}
        {busy && <p role="status">Preparing a suggestion…</p>}
        <div className="edit-actions">
          <Button variant="outline" disabled={busy} onClick={close}>{result ? 'Reject' : 'Cancel'}</Button>
          <Button disabled={busy} variant={result ? 'outline' : 'primary'} onClick={request}>
            <Sparkles size={16} />{result || error ? 'Retry' : 'Get suggestion'}
          </Button>
          {result && <Button onClick={() => apply({ ...entry, description: result.suggestion, proof: result.proof })}>Accept</Button>}
        </div>
      </div>
    </Dialog>
  )
}
