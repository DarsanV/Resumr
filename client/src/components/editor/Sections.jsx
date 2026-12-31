import { useState } from 'react'
import { ArrowDown, ArrowUp, ChevronDown, Eye, EyeOff, Plus, Sparkles, Trash2 } from 'lucide-react'
import Button from '../common/Button'
import WritingAssistant from './WritingAssistant'
import { definitions, newEntry, newSection, origin } from './document'

function replace(list, index, value) {
  return list.map((item, i) => i === index ? value : item)
}

function ItemControls({ list, index, label, change }) {
  const item = list[index]
  function move(offset) {
    const reordered = [...list]
    reordered.splice(index, 1)
    reordered.splice(index + offset, 0, item)
    change(reordered)
  }
  return (
    <div className="item-controls">
      <button aria-label={'Move ' + label + ' up'} disabled={!index} onClick={() => move(-1)}><ArrowUp /></button>
      <button aria-label={'Move ' + label + ' down'} disabled={index === list.length - 1} onClick={() => move(1)}><ArrowDown /></button>
      <button aria-label={(item.hidden ? 'Show ' : 'Hide ') + label}
        onClick={() => change(replace(list, index, { ...item, hidden: !item.hidden }))}>
        {item.hidden ? <EyeOff /> : <Eye />}
      </button>
      <button aria-label={'Delete ' + label} onClick={() => change(list.filter(row => row !== item))}><Trash2 /></button>
    </div>
  )
}

function Entry({ resume, section, entry, update }) {
  const [writing, setWriting] = useState(false)
  const { kind } = section
  const source = origin(resume, kind, entry)
  const canWrite = ['summary', 'experience', 'projects'].includes(kind)
  return (
    <div className="fields entry-fields">
      {definitions[kind][1].map(([key, label, maxLength = 160, type = 'text']) => {
        const props = {
          'aria-label': label, value: entry[key] ?? '', maxLength,
          onChange: event => {
            const next = { ...entry, [key]: event.target.value }
            if (key === 'description') delete next.proof
            update(next)
          },
        }
        return (
          <label key={key}>{label}
            {type === 'textarea' ? <textarea rows={4} {...props} />
              : <input type={type} placeholder={type === 'url' ? 'https://' : undefined} {...props} />}
          </label>
        )
      })}
      {(source || canWrite) && (
        <div className="entry-source">
          <span>{source}</span>
          {canWrite && <button disabled={!entry.description.trim()} onClick={() => setWriting(true)}>
            <Sparkles size={15} />AI rewrite
          </button>}
        </div>
      )}
      {writing && <WritingAssistant resume={resume} entry={entry} kind={kind} close={() => setWriting(false)}
        apply={next => { update(next); setWriting(false) }} />}
    </div>
  )
}

function Section({ resume, index, sections, change }) {
  const section = sections[index]
  const { entries, kind, label, id, hidden } = section
  const [open, setOpen] = useState(kind === 'personal' || kind === 'custom')
  const name = label || definitions[kind][0]
  const single = ['personal', 'summary'].includes(kind)
  const limit = single ? 1 : ['skills', 'softSkills'].includes(kind) ? 100 : 50
  function setEntries(next) {
    change(replace(sections, index, { ...section, entries: next }))
  }

  return (
    <section className="edit-section card">
      <div className="section-bar">
        <h3>
          <button aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
            <ChevronDown size={17} />{name}
            <small>{hidden ? 'Hidden' : entries.length}</small>
          </button>
        </h3>
        <ItemControls label={name + ' section'} list={sections} index={index} change={change} />
      </div>
      <div id={id} hidden={!open} className="section-fields">
        {kind === 'custom' && <div className="fields">
          <label>Section heading<input value={label} maxLength={60}
            onChange={event => change(replace(sections, index, { ...section, label: event.target.value }))} /></label>
        </div>}
        {entries.map((entry, i) => (
          <div className="section-entry" key={entry.id}>
            <div className="entry-bar">
              <strong>{entry.hidden ? 'Hidden' : 'Entry'} {i + 1}</strong>
              <ItemControls label={name + ' entry ' + (i + 1)} list={entries} index={i} change={setEntries} />
            </div>
            <Entry resume={resume} entry={entry} section={section} update={next => setEntries(replace(entries, i, next))} />
          </div>
        ))}
        {entries.length < limit && <Button variant="outline" onClick={() => setEntries([...entries, newEntry(kind)])}>
          <Plus size={16} />Add entry
        </Button>}
      </div>
    </section>
  )
}

export default function Sections({ resume, sections, change }) {
  const [choice, setChoice] = useState('custom')
  const options = Object.keys(definitions).filter(key => key === 'custom' || !sections.some(s => s.kind === key))
  const selected = options.includes(choice) ? choice : 'custom'
  return (
    <div className="section-list">
      <h2>Resume sections</h2>
      <p>Changes stay in this draft. Hidden items stay saved and won’t appear on the page.</p>
      {sections.map((item, index) => (
        <Section key={item.id} resume={resume} index={index} sections={sections} change={change} />
      ))}
      <div className="add-section">
        <select aria-label="Section type" value={selected} onChange={event => setChoice(event.target.value)}>
          {options.map(key => <option key={key} value={key}>{definitions[key][0]}</option>)}
        </select>
        <Button disabled={sections.length >= 20} variant="outline" onClick={() => {
          change([...sections, newSection(selected, [{}])])
          setChoice('custom')
        }}><Plus size={16} />Add section</Button>
      </div>
    </div>
  )
}
