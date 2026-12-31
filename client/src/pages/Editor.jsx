import { useCallback, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Check, Copy, Expand, FilePlus2, Redo2, Save, Undo2 } from 'lucide-react'
import { useAuth } from '../auth/useAuth'
import { errorMessage } from '../services/api'
import useResource from '../services/useResource'
import Button from '../components/common/Button'
import Dialog from '../components/common/Dialog'
import LoadState from '../components/common/LoadState'
import ExportPdf from '../components/editor/ExportPdf'
import A4Preview from '../components/editor/A4Preview'
import Design from '../components/editor/Design'
import Sections from '../components/editor/Sections'
import { blocksFor, defaults, templates } from '../components/editor/document'
import useDraft from '../components/editor/useDraft'
import './Editor.css'

export default function Editor() {
  const { id } = useParams()
  return /^[a-f0-9]{24}$/.test(id) ? <LoadEditor key={id} id={id} /> : <Navigate replace to="/dashboard" />
}

function LoadEditor({ id }) {
  const { career } = useAuth()
  const load = useCallback(signal => career.getResume(id, signal), [career, id])
  const resource = useResource(load, 'resume')
  if (resource.loading || resource.error) return (
    <main className="not-found" id="main" tabIndex={-1}>
      <LoadState {...resource} /><Button variant="outline" to="/dashboard">My resumes</Button>
    </main>
  )
  if (resource.data.seriesId) return <Navigate replace to={'/dashboard/resumes/' + id} />
  return <Workspace resume={resource.data} />
}

function Workspace({ resume }) {
  const { career } = useAuth()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [exporting, setExporting] = useState(false)
  const draft = useDraft(resume, busy, exporting)
  const { model, change, dirty, saving, failure, blocker, undo, redo } = draft
  const { layout, template, title } = model
  const [designing, setDesigning] = useState(false)
  const [preview, setPreview] = useState(false)
  const [dialog, setDialog] = useState('')
  const [error, setError] = useState('')
  const [versionKey, setVersionKey] = useState('')
  const clean = !dirty && !saving && !failure
  const canVersion = clean && (resume.layout || draft.savedAt !== resume.updatedAt) && blocksFor(layout.sections).length > 0

  function open(action) {
    setError('')
    if (action === 'version') setVersionKey(crypto.randomUUID())
    setDialog(action)
  }

  async function create(action) {
    setBusy(true)
    setError('')
    try {
      const version = action === 'version'
      const { data } = version
        ? await career.saveVersion(resume.id, draft.getRevision(), versionKey)
        : await career.copyResume(resume.id, draft.getRevision(), 'duplicate', action === 'recover' ? model : undefined)
      if (action === 'recover') draft.allowLeave()
      navigate('/dashboard/' + (version ? 'resumes/' : 'editor/') + data.resume.id)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main id="main" className={'editor' + (preview ? ' show-preview' : '')} tabIndex={-1}>
      <title>{(title || 'Untitled') + ' · Editor — Resumr'}</title>
      <h1 className="editor-sr">Resume editor</h1>
      <header className="editor-bar" inert={busy}>
        <Link to="/dashboard" className="editor-back" aria-label="Back to my resumes" title="My resumes">
          <ArrowLeft size={18} /><img src="/favicon.svg" width="30" height="30" alt="" />
        </Link>
        <input aria-label="Resume title" required maxLength={60} value={title}
          onChange={event => change({ ...model, title: event.target.value })} />
        <select value={template} aria-label="Template" onChange={event => {
          const next = event.target.value
          const previous = defaults(template)
          const design = defaults(next)
          for (const key of Object.keys(design)) {
            if (layout.design[key] !== previous[key]) design[key] = layout.design[key]
          }
          change({ ...model, template: next, layout: { ...layout, design } })
        }}>
          {Object.entries(templates).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </select>
        <span className="editor-status" role="status" title={'Last saved ' + new Date(draft.savedAt).toLocaleString()}>
          {clean && <Check size={15} />}{draft.status}
        </span>
        <div className="edit-actions">
          <button className="icon-button" aria-label="Undo" title="Undo" disabled={!undo} onClick={undo}><Undo2 /></button>
          <button className="icon-button" aria-label="Redo" title="Redo" disabled={!redo} onClick={redo}><Redo2 /></button>
          <button className="icon-button" aria-label="Full-screen preview" title="Full-screen preview" onClick={() => open('preview')}><Expand /></button>
          <Button variant="outline" disabled={saving || !!failure?.conflict} onClick={draft.save}><Save size={16} />Save</Button>
          <ExportPdf id={resume.id} draft={draft} onOpenChange={setExporting} />
          <Button disabled={!canVersion} onClick={() => open('version')}><FilePlus2 size={16} />Save version</Button>
        </div>
      </header>
      {failure && (
        <div className="save-error">
          <span role="alert">{failure.message}</span>
          {failure.conflict ? <>
            <Button variant="outline" onClick={() => open('reload')}>Reload saved draft</Button>
            <Button disabled={busy} onClick={() => create('recover')}>Keep as separate copy</Button>
          </> : <Button variant="outline" onClick={draft.save}>Retry save</Button>}
          {error && <span role="alert">{error}</span>}
        </div>
      )}
      <div className="editor-tabs mobile-tabs">
        <button aria-pressed={!preview} onClick={() => setPreview(false)}>Edit</button>
        <button aria-pressed={preview} onClick={() => setPreview(true)}>Preview</button>
      </div>
      <div className="editor-grid" inert={busy}>
        <div className="editor-panel">
          <div className="editor-tabs">
            <button aria-pressed={!designing} onClick={() => setDesigning(false)}>Content</button>
            <button aria-pressed={designing} onClick={() => setDesigning(true)}>Design</button>
          </div>
          {designing ? <Design design={layout.design} template={template}
            change={design => change({ ...model, layout: { ...layout, design } })} />
            : <Sections resume={resume} sections={layout.sections}
              change={sections => change({ ...model, layout: { ...layout, sections } })} />}
          <div className="draft-footer">
            <Button variant="outline" disabled={!clean || busy} onClick={() => create('duplicate')}><Copy size={16} />Duplicate</Button>
            <span>Last saved {new Date(draft.savedAt).toLocaleTimeString()}</span>
            {error && !dialog && !failure && <p role="alert">{error}</p>}
            {!canVersion && <p>Save a draft with visible content before creating a version.</p>}
          </div>
        </div>
        <A4Preview document={model} />
      </div>
      {dialog === 'preview' && <Dialog title="Full-screen preview" className="fullscreen-paper" onClose={() => open('')}>
        <A4Preview document={model} />
      </Dialog>}
      {dialog === 'version' && <Dialog title="Save a new version" className="editor-dialog" busy={busy} onClose={() => open('')}>
        <form className="fields" onSubmit={event => { event.preventDefault(); create('version') }}>
          <p>Save a read-only copy of this draft. Check your own additions and AI wording against your records, including any hidden entries.</p>
          <label className="review-check"><input type="checkbox" required />I reviewed my edits and confirm the facts are accurate.</label>
          {error && <p role="alert">{error}</p>}
          <div className="edit-actions">
            <Button variant="outline" disabled={busy} onClick={() => open('')}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Create version'}</Button>
          </div>
        </form>
      </Dialog>}
      {(blocker.state === 'blocked' || dialog === 'reload') && (
        <Dialog title="Discard unsaved changes?" className="editor-dialog"
          onClose={() => dialog === 'reload' ? open('') : blocker.reset()}>
          <p>Leaving now will discard any changes that haven’t been saved.</p>
          <div className="edit-actions">
            <Button variant="outline" onClick={() => dialog === 'reload' ? open('') : blocker.reset()}>Keep editing</Button>
            <Button className="delete-button" onClick={() => {
              if (dialog === 'reload') { draft.allowLeave(); window.location.reload() }
              else blocker.proceed()
            }}>Discard changes</Button>
          </div>
        </Dialog>
      )}
    </main>
  )
}
