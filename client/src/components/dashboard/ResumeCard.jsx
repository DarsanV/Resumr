import { Eye } from 'lucide-react'
import { useState } from 'react'
import Card from '../common/Card'
import Dialog from '../common/Dialog'
import ResumePaper from '../resume/ResumePaper'
import Button from '../common/Button'
import ExportPdf from '../editor/ExportPdf'
import A4Preview from '../editor/A4Preview'
import { templates, blocksFor } from '../editor/document'

export default function ResumeCard({ resume }) {
  const [open, setOpen] = useState(false)
  const template = resume.template
  const blocks = resume.layout && blocksFor(resume.layout.sections)
  const kind = resume.name ? 'Sample' : 'Draft'

  return (
    <Card className="gallery-card">
      <div className={`thumbnail thumbnail--${template}`} aria-hidden="true">
        {blocks ? <div className="edited-thumbnail" style={{ color: resume.layout.design.accent }}>
          {blocks.slice(0, 5).map((block, i) => <div key={i}>
            <strong>{block.label || block.name}</strong><p>{block.body || block.detail || block.name}</p>
          </div>)}
        </div> : <ResumePaper resume={resume} />}
      </div>
      <button aria-label={`Preview ${resume.title} ${kind.toLowerCase()}`} onClick={() => setOpen(true)}>
        <span className="gallery-label">
          <span>{resume.title}</span>
          <Eye size={20} />
        </span>
      </button>
      <small className="resume-kind">{templates[template]} · {kind}</small>
      {!resume.name && <div className="draft-edit">
        <Button variant="outline" to={'/dashboard/editor/' + resume.id}>Edit draft</Button>
        <ExportPdf id={resume.id} />
      </div>}
      {open && (
        <Dialog className={blocks ? 'fullscreen-paper' : 'preview-dialog'} title={resume.title} onClose={() => setOpen(false)}>
          {blocks ? <A4Preview document={resume} /> : <>
            <p>{resume.name ? 'Sample resume' : 'Draft preview'}</p>
            <ResumePaper resume={resume} />
          </>}
          {!resume.name && <Button to={'/dashboard/editor/' + resume.id}>Edit draft</Button>}
        </Dialog>
      )}
    </Card>
  )
}
