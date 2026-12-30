import { Eye } from 'lucide-react'
import { useState } from 'react'
import Card from '../common/Card'
import Dialog from '../common/Dialog'
import ResumePaper from '../resume/ResumePaper'
import { templates } from '../../data/resumes'

export default function ResumeCard({ resume }) {
  const [open, setOpen] = useState(false)
  const template = templates.find(item => item.id === resume.template)
  const kind = resume.name ? 'Sample' : 'Draft'

  return (
    <Card className="gallery-card">
      <button aria-label={`Preview ${resume.title} ${kind.toLowerCase()}`} onClick={() => setOpen(true)}>
        <div className={`thumbnail thumbnail--${template.id}`} aria-hidden="true">
          <ResumePaper resume={resume} />
        </div>
        <span className="gallery-label">
          <span>{resume.title}<small>{template.name} · {kind}</small></span>
          <Eye size={20} />
        </span>
      </button>
      {open && (
        <Dialog className="preview-dialog" title={resume.title} onClose={() => setOpen(false)}>
          <p>{resume.name ? 'Sample resume' : 'Draft preview · Editing is coming soon'}</p>
          <ResumePaper resume={resume} />
        </Dialog>
      )}
    </Card>
  )
}
