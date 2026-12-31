import { useRef } from 'react'
import { Search } from 'lucide-react'
import { useAuth } from '../../auth/useAuth'
import useResource from '../../services/useResource'
import Button from '../common/Button'
import LoadState from '../common/LoadState'

export default function VerificationForm({ initial = {}, analysis, submit, busy, error }) {
  const { career } = useAuth()
  const analyses = useResource(career.listAnalyses, 'analyses')
  const request = useRef(null)
  function start(event) {
    event.preventDefault()
    const values = Object.fromEntries([...new FormData(event.currentTarget)].map(([k, v]) => [k, v.trim()]).filter(([, v]) => v))
    if (values.references) values.references = values.references.split(/\s+/)
    request.current ??= crypto.randomUUID()
    submit({ ...values, requestId: request.current })
  }
  return (
    <form className="card verify-card fields" onSubmit={start} onChange={() => { request.current = null }}>
      <div>
        <h2>What would you like to check?</h2>
        <p>Start with a name, a public link, a job description or a saved analysis.</p>
      </div>
      <fieldset disabled={busy}>
        {analyses.loading || analyses.error ? <LoadState {...analyses} /> : (
          <label>Saved job analysis
            <select name="analysisId" defaultValue={analysis || ''}>
              <option value="">Enter details below</option>
              {analyses.data.map(item => <option key={item.id} value={item.id}>{[item.title, item.company].filter(Boolean).join(' · ')}</option>)}
            </select>
            <small>Saved details fill any blank fields. Your career profile stays private.</small>
          </label>
        )}
        <div className="verify-pair">
          <label>Company name<input name="company" maxLength={160} defaultValue={initial.company} placeholder="Full legal or trading name" /></label>
          <label>Company website<input name="website" type="url" defaultValue={initial.website} maxLength={2048} placeholder="https://company.com" /></label>
        </div>
        <label>Job posting URL<input name="postingUrl" type="url" defaultValue={initial.postingUrl} maxLength={2048} placeholder="https://company.com/jobs/…" /></label>
        <label>Job description<textarea name="description" maxLength={20000} rows={5} defaultValue={initial.description} placeholder="Paste the public listing without personal details." /></label>
        <details open={!!initial.role || !!initial.recruiter || !!initial.location || !!initial.references?.length}>
          <summary>More details and public sources</summary>
          <div className="verify-pair">
            <label>Job title<input name="role" maxLength={160} defaultValue={initial.role} /></label>
            <label>Business or job location<input name="location" maxLength={160} defaultValue={initial.location} /></label>
          </div>
          <label>Recruiter email or domain<input name="recruiter" maxLength={254} defaultValue={initial.recruiter} placeholder="company.com" />
            <small>Only the domain is retained.</small>
          </label>
          <label>Additional public URLs<textarea name="references" defaultValue={initial.references?.join('\n')} rows={3} />
            <small>Up to three, one per line. Supports UK Companies House, LinkedIn company pages, Reuters, AP, BBC, The Guardian, FTC, CFPB, SEC, FCA and Action Fraud.</small>
          </label>
        </details>
      </fieldset>
      <p className="verify-note">Public searches use the company name and domain. AI receives selected findings. Leave out confidential information, personal data and private links.</p>
      {error && <p role="alert">{error}</p>}
      <Button type="submit" disabled={busy}><Search size={18} />{busy ? 'Starting…' : 'Check evidence'}</Button>
    </form>
  )
}
