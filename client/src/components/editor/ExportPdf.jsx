import { useCallback, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Download } from 'lucide-react'
import { useAuth } from '../../auth/useAuth'
import useResource from '../../services/useResource'
import { errorMessage } from '../../services/api'
import Button from '../common/Button'
import Dialog from '../common/Dialog'
import LoadState from '../common/LoadState'
import A4Preview from './A4Preview'
import { initialDocument, pdfName, templates } from './document'
import './ExportPdf.css'

export default function ExportPdf({ id, snapshot, draft, onOpenChange, onReview }) {
  const [step, setStep] = useState('')
  const [busy, setBusy] = useState(false)
  function show(next) {
    setStep(next)
    onOpenChange?.(!!next)
  }

  async function saveLatest() {
    setBusy(true)
    if (await draft.save()) show('preview')
    setBusy(false)
  }

  return <>
    <Button variant="outline" className="pdf-action" aria-label="Export PDF" title="Export PDF"
      onClick={() => show(draft?.dirty ? 'choose' : 'preview')} disabled={draft?.saving}>
      <Download size={16} />PDF
    </Button>
    {step && createPortal(
      <Dialog title="Export PDF" className={step === 'choose' ? 'pdf-choice' : 'pdf-dialog'}
        busy={busy} onClose={() => show('')}>
        {step === 'choose' ? <div className="fields">
          <p>Your changes haven’t been saved. Autosave will resume when you close this dialog.</p>
          {draft.failure && <p role="alert">{draft.failure.message}</p>}
          <Button disabled={busy || draft.failure?.conflict} onClick={saveLatest}>{busy ? 'Saving…' : 'Save and export latest'}</Button>
          <Button variant="outline" disabled={busy} onClick={() => show('previous')}>Export last saved revision</Button>
        </div> : <SavedPreview id={id} snapshot={snapshot} previous={step === 'previous'} busy={busy} setBusy={setBusy}
          onReview={onReview && (() => { show(''); onReview() })} />}
      </Dialog>, document.body)}
  </>
}

function SavedPreview({ id, snapshot, ...props }) {
  const { career } = useAuth()
  const load = useCallback(signal => snapshot ? career.snapshot(snapshot, signal) : career.getResume(id, signal), [career, id, snapshot])
  const resource = useResource(load, 'resume')
  return resource.loading || resource.error ? <LoadState {...resource} />
    : <DownloadForm snapshot={snapshot} resume={resource.data} {...props} />
}

function DownloadForm({ snapshot, resume, previous, busy, setBusy, onReview }) {
  const { career } = useAuth()
  const model = useMemo(() => initialDocument(resume), [resume])
  const [filename, setFilename] = useState(() => {
    const personal = model.layout.sections.find(section => section.kind === 'personal' && !section.hidden)
      ?.entries.find(entry => !entry.hidden)
    return pdfName([personal?.fullName, resume.targetRole || personal?.headline, 'Resume'].filter(Boolean).join('_'))
  })
  const [ready, setReady] = useState(false)
  const [confirmed, setConfirmed] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const draft = resume.status === 'draft'
  const safeName = pdfName(filename)

  async function download(event) {
    event.preventDefault()
    if (busy || !ready) return
    setBusy(true)
    setStatus('Generating PDF…')
    setError('')
    try {
      const { data } = await career.exportPdf(resume.id, {
        filename: safeName, revision: resume.revision, confirmed,
      }, () => setStatus('Downloading PDF…'), snapshot)
      if (data.type !== 'application/pdf' || !data.size) {
        setStatus('')
        setError('Invalid PDF response. Please try again.')
        return
      }
      const link = document.createElement('a')
      link.href = URL.createObjectURL(data)
      link.download = safeName
      document.body.append(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(link.href), 30000)
      setStatus('PDF ready. Check your downloads for ' + safeName + '.')
    } catch (err) {
      setStatus('')
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="pdf-grid">
      <A4Preview document={model} onReady={setReady} />
      <form className="fields pdf-options" onSubmit={download}>
        <div>
          <h3>{resume.title}</h3>
          <p>{templates[model.template]} · {resume.version ? 'Version ' + resume.version : 'Saved revision ' + resume.revision}</p>
          {previous && <p>Unsaved changes are excluded.</p>}
        </div>
        <label>PDF filename
          <input required pattern=".*\S.*" value={filename} maxLength={100} disabled={busy}
            onChange={event => setFilename(event.target.value)} />
        </label>
        {filename !== safeName && <p>Downloads as {safeName}</p>}
        {resume.status === 'review' ? <>
          <p>Factual review required. Compare the generated wording with your profile before exporting.</p>
          {onReview ? <Button onClick={onReview}>Review facts</Button>
            : <Button to={'/dashboard/resumes/' + resume.id}>Open version for review</Button>}
        </> : <>
          {draft ? <label className="pdf-check">
            <input type="checkbox" required checked={confirmed} disabled={busy}
              onChange={event => setConfirmed(event.target.checked)} />
            I reviewed this saved draft and confirm the facts are accurate.
          </label> : <p className="success">Facts reviewed</p>}
          <Button type="submit" disabled={!ready || busy || (draft && !confirmed)}>
            <Download size={17} />Download PDF
          </Button>
          <p role="status">{status}</p>
          {error && <p role="alert">{error}</p>}
        </>}
      </form>
    </div>
  )
}
