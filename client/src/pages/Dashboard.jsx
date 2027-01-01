import Overview from '../components/dashboard/Overview'
import { useState } from 'react'
import { Link, useLocation, useOutletContext, useSearchParams } from 'react-router-dom'
import { Plus, Search, Sparkles, FileText, ChevronRight } from 'lucide-react'
import { samples, templates } from '../data/resumes'
import { useAuth } from '../auth/useAuth'
import useResource from '../services/useResource'
import LoadState from '../components/common/LoadState'
import Button from '../components/common/Button'
import EmptyState from '../components/common/EmptyState'
import NewDraft from '../components/dashboard/NewDraft'
import ResumeCard from '../components/dashboard/ResumeCard'
import ExportPdf from '../components/editor/ExportPdf'
import TemplateGallery from '../components/resume/TemplateGallery'

export default function Dashboard() {
  const { career } = useAuth()
  const resource = useResource(career.getResumes, 'resumes')
  const { state } = useLocation()
  const [notice, setNotice] = useState(state?.deleted ? 'Version deleted.' : '')
  const { templates: showTemplates } = useOutletContext()
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const template = templates.find(item => item.id === params.get('template'))
  function closeForm() {
    setParams({}, { replace: true })
  }

  function addDraft(draft) {
    setFilter('drafts')
    resource.setData(current => [draft, ...current])
    setNotice('Draft saved.')
    setQuery('')
    closeForm()
  }

  if (showTemplates) {
    return (
      <section className="dashboard-templates">
        <title>Templates — Resumr</title>
        <h1>Templates</h1>
        <p>Preview a design and use it for a new draft.</p>
        <TemplateGallery />
      </section>
    )
  }

  if (resource.loading || resource.error) return <LoadState {...resource} />

  const showOverview = params.get('view') !== 'resumes' && !template
  const drafts = resource.data.filter(item => !item.seriesId)
  const versions = resource.data.filter(item => item.seriesId)
  const generated = versions.filter(item => item.status !== 'edited')
  const edited = versions.filter(item => item.status === 'edited')
  const resumes = filter === 'edited' ? edited : filter === 'generated' ? generated : filter === 'drafts' ? drafts : [...resource.data, ...samples]
  const visible = resumes.filter(item => item.title.toLowerCase().includes(query.trim().toLowerCase()))

  return (
    <>
      <title>Dashboard — Resumr</title>
      {showOverview && <Overview />}
      <div className="dashboard-title">
        <div>
          {showOverview ? <h2 id="resumes">My resumes</h2> : <h1>My resumes</h1>}
          <p>Fill in your <Link to="/dashboard/profile">career profile</Link> to add your details to new drafts.</p>
        </div>
        <div className="dashboard-actions">
          <Button to="?template=modern" variant="outline"><Plus size={19} />Create resume</Button>
          <Button to="/dashboard/generate"><Sparkles size={18} />Generate resume</Button>
        </div>
      </div>
      {notice && <p className="success draft-note" role="status">{notice}</p>}
      <div className="resume-tools">
        <div className="filters" role="group" aria-label="Filter resumes">
          <button aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All resumes</button>
          <button aria-pressed={filter === 'drafts'} onClick={() => setFilter('drafts')}>My drafts ({drafts.length})</button>
          <button aria-pressed={filter === 'generated'} onClick={() => setFilter('generated')}>Generated ({generated.length})</button>
          {edited.length > 0 && <button aria-pressed={filter === 'edited'} onClick={() => setFilter('edited')}>Edited ({edited.length})</button>}
        </div>
        <label className="search"><Search size={18} />
          <input type="search" aria-label="Search resumes" placeholder="Search resumes" value={query}
            onChange={event => { setNotice(''); setQuery(event.target.value) }} />
        </label>
      </div>
      {visible.length > 0 ? (
        <section className="gallery" aria-label="Recent resumes">
          {visible.map(resume => resume.seriesId ? (
            <div key={resume.id} className="card version-item">
              <Link to={'/dashboard/resumes/' + resume.id} className="version-card">
                <span><FileText size={18} />Version {resume.version} · {resume.status === 'review' ? 'Needs review' : 'Reviewed'}</span>
                <strong>{resume.title}</strong>
                <p>{resume.targetRole || 'Edited resume'}</p>
                <span>{resume.analysisId ? 'Job-specific' : 'General'} · {new Date(resume.createdAt).toLocaleDateString()}<ChevronRight size={18} /></span>
              </Link>
              <ExportPdf id={resume.id} />
            </div>
          ) : <ResumeCard key={resume.id} resume={resume} />)}
        </section>
      ) : query.trim() ? (
        <EmptyState title="No matching resumes">
          <Button variant="outline" onClick={() => setQuery('')}>Clear search</Button>
        </EmptyState>
      ) : filter === 'generated' ? (
        <EmptyState title="No generated resumes yet">
          <Button to="/dashboard/generate">Start from your profile</Button>
        </EmptyState>
      ) : (
        <EmptyState title="No drafts yet">
          <Button to="?view=templates" variant="outline">Browse templates</Button>
        </EmptyState>
      )}
      {template && <NewDraft initialTemplate={template.id} onClose={closeForm} onCreate={addDraft} />}
    </>
  )
}
