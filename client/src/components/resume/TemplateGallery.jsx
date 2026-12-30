import { useState } from 'react'
import { ArrowRight, Maximize2 } from 'lucide-react'
import { templates } from '../../data/resumes'
import Button from '../common/Button'
import Card from '../common/Card'
import Dialog from '../common/Dialog'
import ResumePaper from './ResumePaper'
import './TemplateGallery.css'

export default function TemplateGallery() {
  const [preview, setPreview] = useState(null)

  return (
    <div className="gallery">
      {templates.map(template => (
        <Card className="gallery-card" key={template.id}>
          <button aria-label={`Preview ${template.name} template`} onClick={() => setPreview(template)}>
            <div className={`thumbnail thumbnail--${template.id}`} aria-hidden="true">
              <ResumePaper template={template.id} />
            </div>
            <span className="gallery-label">{template.name}<Maximize2 size={18} /></span>
          </button>
        </Card>
      ))}
      {preview && (
        <Dialog title={`${preview.name} template`} onClose={() => setPreview(null)} className="preview-dialog">
          <ResumePaper template={preview.id} />
          <Button to={`/dashboard?template=${preview.id}`} onClick={() => setPreview(null)}>
            Use this template <ArrowRight size={18} />
          </Button>
        </Dialog>
      )}
    </div>
  )
}
