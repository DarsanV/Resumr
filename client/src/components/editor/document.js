export const templates = { modern: 'Modern', classic: 'Classic', minimal: 'Minimal', studio: 'Studio' }
export const colors = {
  '#5135ba': 'Violet', '#20304a': 'Navy', '#066355': 'Forest', '#8c3152': 'Berry', '#21558d': 'Blue', '#292929': 'Graphite',
}

export function defaults(template) {
  const base = { font: 'Arial', size: 11, heading: 15, accent: '#5135ba', line: 1.4, spacing: 14, margin: 17 }
  if (template === 'classic') return { ...base, font: 'Georgia', accent: '#20304a', margin: 21 }
  if (template === 'minimal') return { ...base, size: 10, heading: 13, accent: '#292929', line: 1.25, spacing: 8, margin: 14 }
  return template === 'studio' ? { ...base, accent: '#066355' } : base
}

const description = ['description', 'Description', 6000, 'textarea']
const dates = ['dates', 'Dates', 80]
export const definitions = {
  personal: ['Personal details', [
    ['fullName', 'Full name'], ['headline', 'Professional headline'], ['email', 'Email', 254, 'email'],
    ['phone', 'Phone', 40], ['location', 'Location'], ['website', 'Website', 500, 'url'],
    ['linkedin', 'LinkedIn', 500, 'url'], ['github', 'GitHub', 500, 'url'],
  ]],
  summary: ['Professional summary', [['description', 'Summary', 6000, 'textarea']]],
  skills: ['Technical skills', [['name', 'Skill', 100]]],
  softSkills: ['Soft skills', [['name', 'Soft skill', 100]]],
  experience: ['Work experience', [['role', 'Job title'], ['company', 'Employer'], dates, description]],
  projects: ['Projects', [['name', 'Project name'], ['link', 'Project link', 500, 'url'], description]],
  education: ['Education', [['school', 'School'], ['degree', 'Degree or course'], dates, description]],
  certifications: ['Certifications', [['name', 'Certification'], ['issuer', 'Issuer'], dates]],
  achievements: ['Achievements', [['name', 'Achievement', 600, 'textarea']]],
  custom: ['Custom section', [['name', 'Entry title'], dates, description]],
}

export function newEntry(kind, initial) {
  const values = typeof initial === 'string' ? { name: initial } : initial
  const fields = definitions[kind][1].map(([field]) => [field, values?.[field] ?? ''])
  return { id: crypto.randomUUID(), hidden: false, ...Object.fromEntries(fields) }
}

export function newSection(kind, values = []) {
  return { id: crypto.randomUUID(), hidden: false, label: definitions[kind][0], kind,
    entries: values.map(value => newEntry(kind, value)) }
}

function rows(profile, kind) {
  if (kind === 'personal') return [profile?.personal]
  if (kind === 'summary') return [{ description: profile?.personal?.summary }]
  return profile?.[kind] ?? []
}

export function initialDocument({ title, template, layout, content, snapshot }) {
  if (layout) return { title, template, layout }
  const sections = Object.keys(definitions).filter(kind => kind !== 'custom')
    .map(kind => newSection(kind, rows(content ?? snapshot, kind)))
  return { title, template, layout: { sections, design: defaults(template) } }
}

export function origin(resume, kind, entry) {
  const matches = (profile, keys) => rows(profile, kind).some(value => keys.every(key =>
    (entry[key] ?? '') === (typeof value === 'string' ? value : value?.[key] ?? '')))
  const keys = definitions[kind][1].map(([key]) => key)
  if (entry.proof) {
    const fields = keys.filter(key => key !== 'description')
    const labels = { manual: 'Your text', generated: 'Generated text', profile: 'Profile text' }
    const basis = labels[entry.proof.split('.')[0]]
    const changed = fields.length && !matches(resume.snapshot, fields)
    return 'AI rewrite · ' + basis + (changed ? ' · Your details' : '')
  }
  if (keys.every(key => !entry[key])) return ''
  if (matches(resume.snapshot, keys) || (kind === 'softSkills' && resume.snapshot?.skills.includes(entry.name))) return 'Profile'
  if (resume.content && matches(resume.content, keys)) return 'AI generated'
  if (resume.content && entry.description && matches(resume.content, ['description'])) return 'AI wording · Your details'
  return 'Your edits · Check facts'
}

const join = values => values.filter(value => value?.trim()).join(' · ')

export function blocksFor(sections) {
  return sections.flatMap(({ label, kind, entries, hidden }) => {
    if (hidden) return []
    const visible = entries.filter(entry => !entry.hidden)
    if (kind === 'skills' || kind === 'softSkills') {
      const body = join(visible.map(item => item.name))
      return body ? [{ label, body }] : []
    }
    return visible.map(entry => {
      if (kind === 'personal') return {
        personal: true, name: entry.fullName, detail: entry.headline,
        body: join([entry.email, entry.phone, entry.location, entry.website, entry.linkedin, entry.github]),
      }
      if (kind === 'achievements') return { body: entry.name.trim() ? '• ' + entry.name : '' }
      return {
        name: entry.role || entry.name || entry.school,
        detail: join([entry.company, entry.degree, entry.issuer, entry.link]),
        dates: entry.dates, body: entry.description,
      }
    }).filter(block => join([block.name, block.detail, block.dates, block.body]))
      .map((block, index) => ({ ...block, label: !index && !block.personal ? label : '' }))
  })
}

// Keep existing layout keys stable across the move to bundled typefaces.
export const fonts = { Arial: 'Noto Sans', Georgia: 'Noto Serif', Verdana: 'Open Sans', 'Times New Roman': 'Source Serif 4' }
export const sheetWidth = 210 * 96 / 25.4
export const pageLimit = 20

export function sheetData({ template, layout }) {
  const { design, sections } = layout
  return { template, design, family: fonts[design.font], width: sheetWidth, blocks: blocksFor(sections) }
}

export function pdfName(value) {
  const stem = value.normalize('NFKC').trim().replace(/\.pdf$/i, '')
    .replace(/[^\p{L}\p{N}\p{M}-]+/gu, '_').slice(0, 80).replace(/[\uD800-\uDBFF]$/, '').replace(/^_+|_+$/g, '')
  const reserved = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(stem)
  return (reserved ? '_' : '') + (stem || 'Resume') + '.pdf'
}
