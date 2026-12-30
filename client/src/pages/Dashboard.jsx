import { useState } from 'react'
import { Link, useOutletContext, useSearchParams } from 'react-router-dom'
import { Plus, Search } from 'lucide-react'
import { samples, templates } from '../data/resumes'
import { useAuth } from '../auth/useAuth'
import useResource from '../services/useResource'
import LoadState from '../components/common/LoadState'
import Button from '../components/common/Button'
import EmptyState from '../components/common/EmptyState'
import NewDraft from '../components/dashboard/NewDraft'
import ResumeCard from '../components/dashboard/ResumeCard'
import TemplateGallery from '../components/resume/TemplateGallery'
import './Dashboard.css'

export default function Dashboard() {
  const { career } = useAuth()
  const resource = useResource(career.getResumes, 'resumes')
  const { data: drafts, setData: setDrafts } = resource
  const [notice, setNotice] = useState('')
  const { templates: showTemplates } = useOutletContext()
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const [draftsOnly, setDraftsOnly] = useState(false)
  const template = templates.find(item => item.id === params.get('template'))
  function closeForm() {
    setParams({}, { replace: true })
  }

  function addDraft(draft) {
    setDrafts(current => [draft, ...current])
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

  const resumes = draftsOnly ? drafts : [...drafts, ...samples]
  const visible = resumes.filter(item => item.title.toLowerCase().includes(query.trim().toLowerCase()))

  return (
    <>
      <title>My resumes — Resumr</title>
      <div className="dashboard-title">
        <div>
          <h1>My resumes</h1>
          <p>Fill in your <Link to="/dashboard/profile">career profile</Link> to add your details to new drafts.</p>
        </div>
        <Button to="?template=modern"><Plus size={19} />Create resume</Button>
      </div>
      {notice && <p className="success draft-note" role="status">{notice}</p>}
      <div className="resume-tools">
        <div className="filters" role="group" aria-label="Filter resumes">
          <button aria-pressed={!draftsOnly} onClick={() => setDraftsOnly(false)}>All resumes</button>
          <button aria-pressed={draftsOnly} onClick={() => setDraftsOnly(true)}>My drafts ({drafts.length})</button>
        </div>
        <label className="search"><Search size={18} />
          <input type="search" aria-label="Search resumes" placeholder="Search resumes" value={query}
            onChange={event => { setNotice(''); setQuery(event.target.value) }} />
        </label>
      </div>
      {visible.length > 0 ? (
        <section className="gallery" aria-label="Recent resumes">
          {visible.map(resume => <ResumeCard key={resume.id} resume={resume} />)}
        </section>
      ) : query.trim() ? (
        <EmptyState title="No matching resumes">
          <Button variant="outline" onClick={() => setQuery('')}>Clear search</Button>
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
