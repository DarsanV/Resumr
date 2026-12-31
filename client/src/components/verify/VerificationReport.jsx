import { ExternalLink, ShieldCheck, TriangleAlert } from 'lucide-react'

function Outcome({ title, value }) {
  return <div className="verify-outcome" data-outcome={value}><span>{title}</span><strong>{value}</strong></div>
}

function Facts({ rows }) {
  return <dl>{rows.map(([key, value, citation]) => (
    <div key={key}><dt>{key}</dt><dd>{value || 'Unconfirmed'}{citation && <small> [{citation}]</small>}</dd></div>
  ))}</dl>
}

function Findings({ items }) {
  return <ul>{items.map(item => <li key={item.id}>{item.text} <small>[{item.sources.join(', ')}]</small></li>)}</ul>
}

function Source({ source }) {
  const { url, id, title, summary, supplied, category, retrievedAt } = source
  const link = URL.parse(url)
  return (
    <details>
      <summary>{id} · {category} — {title}</summary>
      <p>{summary}</p>
      <p>{supplied ? 'Submitted link, retrieved independently' : 'Retrieved from a public source'} · {new Date(retrievedAt).toLocaleString()}</p>
      {link && ['https:', 'http:'].includes(link.protocol) && !link.username && !link.password && !link.port &&
        <a href={url} target="_blank" rel="noopener noreferrer nofollow" referrerPolicy="no-referrer">
          <ExternalLink size={15} /> Open {link.hostname} in a new tab
        </a>}
      <small>{url}</small>
    </details>
  )
}

export default function VerificationReport({ record }) {
  const { report, name, finishedAt, input, parentId, status } = record
  const { company, domain, posting, findings, sources, limits, ai, steps } = report
  const { registry } = company
  const { registration } = domain
  const warnings = findings.filter(item => item.kind === 'warning')
  const facts = findings.filter(item => item.kind !== 'warning')
  const highlights = ai?.highlights.map(id => findings.find(f => f.id === id))
  const ordered = [...new Set([...(ai?.nextSteps || []), ...steps.keys()])]
  return <>
    <section className="card verify-card">
      <p role="status">{status === 'partial' ? 'Partial results' : 'Check complete'} · {new Date(finishedAt).toLocaleString()}</p>
      <h2>{name}</h2>
      {parentId && <p>Re-verified using the earlier inputs. Previous results are unchanged.</p>}
      <div className="verify-pair">
        <Outcome title="Company identity" value={report.companyOutcome} />
        <Outcome title="Job posting" value={posting.provided ? report.jobOutcome : 'Not requested'} />
      </div>
      <p>A real company can be impersonated. Even a matching listing cannot authenticate an offer or a recruiter.</p>
      <h3>Evidence summary</h3>
      {highlights ? <><p>AI selected these findings from the cited checks.</p><Findings items={highlights} />
          {ai.gaps?.map(index => <p key={index}>{limits[index]}</p>)}</>
        : <p>{sources.length ? 'Review the rule-based checks and source details below.' : 'No independent evidence was available. Add the legal name, location or a public website to check again.'}</p>}
      <div className={warnings.length ? 'verify-warning' : 'verify-note'}>
        <h3><TriangleAlert size={17} />Potential warning signs</h3>
        {warnings.length ? <Findings items={warnings} /> : <p>{posting.provided ? 'No specific pattern was flagged in the available text. This does not establish safety.' : 'Add a job posting to check its wording.'}</p>}
        {!!warnings.length && <p>These are prompts for follow-up. They do not establish fraud.</p>}
      </div>
      <h3>Recommended next steps</h3>
      <ol>{ordered.map(i => <li key={i}>{steps[i]}</li>)}</ol>
    </section>
    <section className="card verify-card">
      <h2><ShieldCheck size={20} />Supporting evidence</h2>
      {facts.length ? <Findings items={facts} /> : <p>No corroborating company evidence was found.</p>}
      <h3>Company identity</h3>
      <Facts rows={[
        ['Legal name', registry?.name, registry?.id], ['Industry', company.industry, company.labelId],
        ['Headquarters', company.headquarters, company.labelId], ['Registered location', registry?.location, registry?.id],
        ['Legal entity ID', registry?.lei, registry?.id], ['Registration number', registry?.number, registry?.id],
        ['Official website', company.website, company.websiteId], ['Careers page', company.careers, company.careers && company.careerId],
      ]} />
      {posting.provided && <>
        <h3>Job posting</h3>
        <Facts rows={[
          ['Role', posting.role, input.role ? 'Input' : posting.source], ['Listed employer', posting.employer, posting.source],
          ['Listed location', posting.location, posting.source],
          ['Careers match', posting.exactPosting ? 'Linked posting and role' : posting.roleListed ? 'Role text only' : 'Unconfirmed', company.careerId],
        ]} />
      </>}
      <h3>Domain intelligence</h3>
      <Facts rows={[
        ['Website host', domain.host, domain.source || (input.website && 'Input')], ['Domain wording', domain.similarity],
        ['HTTPS', domain.https === undefined ? 'Unknown' : domain.https ? 'Responded over HTTPS' : 'HTTP only observed'],
        ['Redirects', domain.redirects?.length ? [...domain.redirects, domain.host].join(' → ') : domain.source ? 'None observed' : 'Unknown'],
        ['Registration date', registration?.registered?.slice(0, 10), registration?.id],
        ['Age at check', registration?.ageDays === undefined ? '' : registration.ageDays.toLocaleString() + ' days', registration?.id],
        ['RDAP status', registration?.statuses?.join(', '), registration?.id],
        ['Recruiter domain', domain.recruiter], ['Recruiter comparison', domain.recruiterMatch],
      ]} />
      <p>Age, HTTPS, registration privacy and name similarity are context only. None proves who operates a site.</p>
    </section>
    <section className="card verify-card">
      <h2>Coverage and limitations</h2>
      <p>Search covers structured public directories and accessible linked or supplied pages. It does not cover the entire web.</p>
      {limits.length > 0 && <ul>{limits.map((text, i) => <li key={i}>{text}</li>)}</ul>}
      <h3>Sources · {sources.length}</h3>
      <details>
        <summary>Input · Submitted details and saved job data</summary>
        <p>These details have not been independently verified.</p>
        {Object.entries(input).filter(([, value]) => value?.length).map(([key, value]) =>
          <p className="verify-input" key={key}><strong>{key}</strong> {Array.isArray(value) ? value.join('\n') : value}</p>)}
      </details>
      {sources.map(source => <Source key={source.id} source={source} />)}
    </section>
  </>
}
