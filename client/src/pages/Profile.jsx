import { useRef, useState } from 'react'
import { BookOpen, BriefcaseBusiness, Folder, Award, Plus, Trash2, UserRound, Wrench, Save } from 'lucide-react'
import { useAuth } from '../auth/useAuth'
import { errorMessage } from '../services/api'
import useResource from '../services/useResource'
import LoadState from '../components/common/LoadState'
import Button from '../components/common/Button'
import Dialog from '../components/common/Dialog'
import './Profile.css'

const personal = [
  ['fullName', 'Full name', 'text', 100, 'name'],
  ['headline', 'Professional headline'],
  ['email', 'Contact email', 'email', 254, 'email'],
  ['phone', 'Phone', 'tel', 40, 'tel'],
  ['location', 'Location'],
  ['website', 'Portfolio or website', 'url', 500, 'url'],
  ['summary', 'Professional summary', 'textarea', 2000],
]
const dates = ['dates', 'Dates', 'text', 80]
const description = ['description', 'Description', 'textarea', 2000]
const sections = [
  { key: 'education', title: 'Education', item: 'education', icon: BookOpen,
    fields: [['school', 'School'], ['degree', 'Degree or course'], dates, description] },
  { key: 'experience', title: 'Experience', item: 'experience', icon: BriefcaseBusiness,
    fields: [['role', 'Job title'], ['company', 'Company'], dates, description] },
  { key: 'projects', title: 'Projects', item: 'project', icon: Folder,
    fields: [['name', 'Project name'], ['link', 'Project link', 'url', 500], description] },
  { key: 'certifications', title: 'Certifications and achievements', item: 'certification', icon: Award,
    fields: [['name', 'Certification name'], ['issuer', 'Issuer'], dates] },
]

function Fields({ fields, values, update }) {
  return (
    <div className="fields">
      {fields.map(([key, label, type = 'text', maxLength = 120, autoComplete], index) => {
        const required = index === 0 || key === 'email'
        const props = {
          value: values[key] ?? '', maxLength, required, autoComplete,
          onChange: event => update({ ...values, [key]: event.target.value }),
        }
        return (
          <label key={key} className={type === 'textarea' ? 'wide' : undefined}>
            {label}{required && ' *'}
            {type === 'textarea' ? <textarea {...props} /> : (
              <input {...props} type={type} pattern={required && type === 'text' ? '.*\\S.*' : undefined}
                placeholder={type === 'url' ? 'https://' : key === 'dates' ? 'e.g. 2024 – Present' : undefined} />
            )}
          </label>
        )
      })}
    </div>
  )
}

function ProfileForm({ saved, onSaved }) {
  const { user, career } = useAuth()
  const [profile, setProfile] = useState(saved ?? { personal: { fullName: user.name, email: user.email } })
  const [skills, setSkills] = useState(saved?.skills.join(', ') ?? '')
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const status = useRef(null)

  function update(key, value) {
    setProfile(current => ({ ...current, [key]: value }))
    setNotice('')
    setError('')
  }

  async function save(event) {
    event.preventDefault()
    const list = [...new Set(skills.split(',').map(value => value.trim()).filter(Boolean))]
    if (list.length > 100 || list.some(value => value.length > 60)) {
      setError('Enter up to 100 skills with 60 characters or fewer per skill.')
      return
    }
    const achievements = [...new Set((profile.achievements ?? []).map(value => value.trim()).filter(Boolean))]
    if (achievements.length > 30 || achievements.some(value => value.length > 400)) {
      setError('Enter up to 30 achievements with 400 characters or fewer per line.')
      return
    }
    setBusy(true)
    setNotice('')
    setError('')
    try {
      const { data } = await career.saveProfile({ ...profile, skills: list, achievements: achievements.length ? achievements : undefined })
      setProfile(data.profile)
      setSkills(data.profile.skills.join(', '))
      onSaved(data.profile)
      setNotice('Career profile saved.')
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
      status.current?.scrollIntoView({ block: 'nearest' })
    }
  }

  async function remove() {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await career.deleteProfile()
      onSaved(null)
      setProfile({ personal: { fullName: user.name, email: user.email } })
      setSkills('')
      setNotice('Career profile deleted. Your saved resumes are unchanged.')
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
      setConfirm(false)
    }
  }

  return (
    <>
      <p>{saved ? 'Changes apply to new resumes only.' : 'No profile saved yet. Add your details to use them in new resumes.'} <span className="required-note">* Required</span></p>
      <form onSubmit={save} className="profile-form">
        <fieldset disabled={busy}>
          <section className="card">
            <h2><UserRound />Personal information</h2>
            <Fields fields={personal} values={profile.personal} update={value => update('personal', value)} />
          </section>
          <section className="card">
            <h2><Wrench />Skills</h2>
            <label className="fields">Separate skills with commas
              <input value={skills} placeholder="React, JavaScript, CSS" onChange={event => {
                setSkills(event.target.value)
                setNotice('')
                setError('')
              }} />
            </label>
          </section>
          {sections.map(({ key, title, item, icon: Icon, fields }) => {
            const entries = profile[key] ?? []
            return (
              <section className="card" key={key}>
                <h2><Icon />{title}</h2>
                {key === 'certifications' && (
                  <label className="fields achievements">Achievements (one per line)
                    <textarea rows={3} value={(profile.achievements ?? []).join('\n')}
                      placeholder="e.g. Received the team service award"
                      onChange={event => update('achievements', event.target.value.split('\n'))} />
                  </label>
                )}
                {entries.length === 0 && <p>{key === 'certifications' ? 'No certifications yet.' : 'No entries yet.'}</p>}
                {entries.map((entry, index) => (
                  <div className="profile-entry" key={index}>
                    <div>
                      <h3>{key === 'certifications' ? 'Certification' : title} {index + 1}</h3>
                      <button type="button" className="icon-button danger" aria-label={`Remove ${item} ${index + 1}`}
                        onClick={() => update(key, entries.filter((_, i) => i !== index))}><Trash2 size={18} /></button>
                    </div>
                    <Fields fields={fields} values={entry} update={value =>
                      update(key, entries.map((row, i) => i === index ? value : row))} />
                  </div>
                ))}
                <Button variant="outline" disabled={entries.length >= 30} onClick={() => update(key, [...entries, {}])}>
                  <Plus size={17} />Add {item}
                </Button>
              </section>
            )
          })}
        </fieldset>
        <div className="profile-actions" ref={status}>
          {error && <p role="alert">{error}</p>}
          {notice && <p className="success" role="status">{notice}</p>}
          <Button type="submit" disabled={busy}><Save size={17} />{busy && !confirm ? 'Saving…' : 'Save profile'}</Button>
          {saved && <button disabled={busy} type="button" className="danger" onClick={() => setConfirm(true)}>Delete profile</button>}
        </div>
      </form>
      {confirm && (
        <Dialog title="Delete your career profile?" busy={busy} onClose={() => setConfirm(false)}>
          <p>This permanently removes your master profile. Existing resumes keep their saved details.</p>
          <div className="confirm-actions">
            <Button variant="outline" disabled={busy} onClick={() => setConfirm(false)}>Cancel</Button>
            <Button className="delete-button" disabled={busy} onClick={remove}>{busy ? 'Deleting…' : 'Delete profile'}</Button>
          </div>
        </Dialog>
      )}
    </>
  )
}

export default function Profile() {
  const { career } = useAuth()
  const resource = useResource(career.getProfile, 'profile')
  return (
    <div className="profile-page">
      <title>Career profile — Resumr</title>
      <h1>Career profile</h1>
      {resource.loading || resource.error ? <LoadState {...resource} /> :
        <ProfileForm saved={resource.data} onSaved={resource.setData} />}
    </div>
  )
}
