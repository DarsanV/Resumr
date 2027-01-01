import { LinkAction } from '../applications/Links'
import { Link } from 'react-router-dom'
import { Check, ShieldCheck, Pencil, Sparkles, Trash2 } from 'lucide-react'
import Button from '../common/Button'

const sections = [
  ['requiredSkills', 'Required technical skills'],
  ['preferredSkills', 'Preferred technical skills'],
  ['softSkills', 'Soft skills'],
  ['experience', 'Experience requirements'],
  ['education', 'Education'],
  ['certifications', 'Certifications'],
  ['responsibilities', 'Responsibilities'],
  ['keywords', 'Keywords'],
]

function Tags({ items, tone = '' }) {
  return items.length ? (
    <ul className={'job-tags ' + tone}>
      {items.map(item => <li key={item}>{tone === 'found' && <Check size={14} />}{item}</li>)}
    </ul>
  ) : <p>None identified.</p>
}

function List({ items, empty = 'None identified.' }) {
  return items.length ? <ul className="job-list">{items.map((item, i) => <li key={i}>{item}</li>)}</ul> : <p>{empty}</p>
}

function ProfileMatch({ match }) {
  if (!match) return (
    <section className="card job-panel">
      <h2>No profile at analysis time</h2>
      <p><Link to="/dashboard/profile">Save a career profile</Link> and run the analysis again to estimate your compatibility.</p>
    </section>
  )
  return (
    <section className="card job-panel job-match">
      <div className="job-heading">
        <h2>Estimated compatibility</h2>
        {match.score !== null && <strong>{match.score}%</strong>}
      </div>
      {match.score === null ? <p>No skills were identified to score.</p> : (
        <>
          <progress aria-label="Estimated compatibility" max="100" value={match.score} />
          <p>{match.earned} of {match.possible} skill points · This estimate is independent of any employer’s ATS.</p>
        </>
      )}
      <details>
        <summary>How is this calculated?</summary>
        <p>Each required technical skill is worth 2 points. Preferred and soft skills are worth 1 each.
          We count a skill once when its name or a recognized spelling appears in your saved skills, projects or roles.
          We divide earned points by available points and round to the nearest percent.</p>
        <p>Mentions don’t establish proficiency. Education, years of experience and certificates need separate review and do not affect the score.</p>
      </details>
      <h3>Matching skills</h3>
      <Tags items={match.matchingSkills} tone="found" />
      <h3>Missing from your profile</h3>
      <Tags items={match.missingSkills} tone="missing" />
      <h3>Relevant projects</h3>
      <List items={match.relevantProjects.map(item => item.name + ' · ' + item.skills.join(', '))} />
      <h3>Relevant experience</h3>
      <List items={match.relevantExperience.map(item => item.name + ' · ' + item.skills.join(', '))} />
      <h3>Potential qualification gaps</h3>
      <p>These phrases weren’t found in the corresponding profile sections. Check equivalent wording and dates yourself.</p>
      <List items={match.gaps} />
      <h3>Recommendations</h3>
      <List items={match.recommendations} />
    </section>
  )
}

export default function JobReport({ report, onEdit, onDelete, busy }) {
  const { job, match, requirements, updatedAt } = report
  return (
    <div className="job-report">
      <section className="card job-panel">
        <h2>{job.title}</h2>
        <p>{[job.company, job.location, new Date(updatedAt).toLocaleDateString()].filter(Boolean).join(' · ')}</p>
        {report.omittedCount > 0 && (
          <p className="job-warning" role="status">
            We excluded {report.omittedCount} {report.omittedCount === 1 ? 'phrase' : 'phrases'} we couldn’t
            verify in the posting. Review the original description for any missed requirements.
          </p>
        )}
        <details>
          <summary>Reviewed job description</summary>
          <p className="job-description">{job.description}</p>
        </details>
        <div className="job-actions">
          {!busy && <LinkAction resource="analysis" id={report.id} report={report} />}
          {!busy && <Button to={'/dashboard/generate?analysis=' + report.id}><Sparkles size={16} />Generate resume</Button>}
          {!busy && <Button variant="outline" to={'/dashboard/verify?analysis=' + report.id}><ShieldCheck size={16} />Verify company</Button>}
          <Button variant="outline" disabled={busy} onClick={onEdit}><Pencil size={16} />Edit job</Button>
          <button className="danger" disabled={busy} onClick={onDelete}><Trash2 size={16} />Delete</button>
        </div>
      </section>
      <ProfileMatch match={match} />
      <section className="card job-panel">
        <h2>Job requirements</h2>
        <p>AI-extracted phrases from the posting. Check them against the reviewed description.</p>
        {sections.map(([key, label]) => (
          <div key={key}>
            <h3>{label}</h3>
            {key.endsWith('Skills') || key === 'keywords'
              ? <Tags items={requirements[key]} />
              : <List items={requirements[key]} />}
          </div>
        ))}
      </section>
    </div>
  )
}
