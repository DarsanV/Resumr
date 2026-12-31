import { Globe, Mail, MapPin } from 'lucide-react'
import { samples } from '../../data/resumes'
import './ResumePaper.css'

export default function ResumePaper({ resume = samples[0], template = resume.template }) {
  const profile = resume.content ?? resume.snapshot
  return (
    <div className="paper-container">
      <div className={`paper paper--${template}`}>
        <div className="paper-header">
          <strong>{resume.name || profile?.personal.fullName || 'Your name'}</strong>
          <div>{profile?.personal.headline || (!resume.content && resume.title)}</div>
        </div>
        {profile ? <SavedDetails profile={profile} generated={!!resume.content} /> : resume.name ? (
          <>
            <div className="contact-line">
              <span><Mail /> {resume.name.split(' ')[0].toLowerCase()}@example.com</span>
              <span><MapPin /> San Francisco, CA</span>
              <span><Globe /> Portfolio</span>
            </div>
            <div className="paper-label">Experience</div>
            <Job title={`Senior ${resume.title}`} company="Orbit Labs" dates="2023 – Present">
              <li>{resume.achievement}</li>
              <li>{resume.project}</li>
            </Job>
            <Job title={resume.title} company="Layers Studio" dates="2020 – 2023">
              <li>Partnered with product teams to launch a new mobile app.</li>
              <li>Used customer research to improve retention by 18%.</li>
            </Job>
            <div className="paper-label">Education</div>
            <Job title="University of California, Berkeley" company="Bachelor of Arts" dates="2016 – 2020" />
            <div className="paper-label">Skills</div>
            <div className="paper-skills">
              {[resume.skill, 'Research', 'Strategy', 'Analytics', 'Leadership'].map(skill =>
                <span key={skill}>{skill}</span>)}
            </div>
          </>
        ) : (
          ['Contact', 'Experience', 'Education', 'Skills'].map(section =>
            <div key={section} className="paper-label blank-section">{section}</div>)
        )}
      </div>
    </div>
  )
}

function Job({ title, company, dates, children }) {
  return (
    <div className="paper-job">
      <div><b>{title}</b><span>{dates}</span></div>
      {company}
      {children && <ul>{children}</ul>}
    </div>
  )
}

function SavedDetails({ profile, generated }) {
  const { personal, skills = [], experience = [], projects = [], education = [], certifications = [] } = profile
  const sections = [
    ['Experience', experience, 'role', 'company'],
    ['Education', education, 'school', 'degree'],
    ['Projects', projects, 'name', 'link'],
    ['Certifications', certifications, 'name', 'issuer'],
  ]
  return (
    <>
      <div className="contact-line">
        {[personal.email, personal.phone, personal.location, personal.website].map((value, index) =>
          value && <span key={index}>{value}</span>)}
      </div>
      {generated && personal.summary && <div className="paper-label">Professional summary</div>}
      {personal.summary && <div className="paper-summary">{personal.summary}</div>}
      {generated && skills.length > 0 && (
        <>
          <div className="paper-label">Skills</div>
          <div>{skills.join(' · ')}</div>
        </>
      )}
      {sections.map(([title, entries, main, detail]) => entries?.length > 0 && (
        <div key={title}>
          <div className="paper-label">{title}</div>
          {entries.map((entry, index) => (
            <Job key={index} title={entry[main]} company={entry[detail]} dates={entry.dates}>
              {entry.description && <li>{entry.description}</li>}
            </Job>
          ))}
        </div>
      ))}
      {profile.achievements?.length > 0 && (
        <div className="paper-job">
          <div className="paper-label">Achievements</div>
          <ul>{profile.achievements.map((value, i) => <li key={i}>{value}</li>)}</ul>
        </div>
      )}
      {!generated && skills.length > 0 && (
        <>
          <div className="paper-label">Skills</div>
          <div className="paper-skills">{skills.map((skill, index) => <span key={index}>{skill}</span>)}</div>
        </>
      )}
    </>
  )
}
