// Playwright serializes this function into an isolated page. Keep DOM helpers
// inside it, and pass only data (never markup or executable source).
export async function renderSheets({ template, design, family, width, blocks, limit = Infinity },
  root = document.getElementById('pages'), signal) {
  const height = width * 297 / 210
  const margin = width * design.margin / 210
  const available = height - 2 * margin - 4

  function element(tag, className, text) {
    const node = document.createElement(tag)
    if (className) node.className = className
    if (text) node.textContent = text
    return node
  }

  function container() {
    const node = element('div', 'a4-' + template)
    const vars = {
      font: '"Resume ' + family + '"', size: design.size + 'pt', heading: design.heading + 'pt',
      accent: design.accent, line: design.line, space: design.spacing + 'px',
      margin: margin + 'px', width: width + 'px', height: height + 'px',
    }
    for (const [key, value] of Object.entries(vars)) node.style.setProperty('--sheet-' + key, value)
    return node
  }

  function destination(token) {
    if (/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(token)) return 'mailto:' + token
    if (!/^https?:\/\//i.test(token) || !URL.canParse(token)) return
    const url = new URL(token)
    if (!url.username && !url.password && !url.port) return url.href
  }

  // Resolve links before splitting a long entry. Both pieces must point
  // to the original destination, even when the URL crosses a page break.
  function linkedText(node, value, start = 0, end = value.length) {
    node.replaceChildren()
    for (const match of value.matchAll(/\S+/g)) {
      if (match.index >= end) break
      const after = match.index + match[0].length
      if (after <= start) continue
      const href = destination(match[0])
      if (!href) continue
      const from = Math.max(start, match.index)
      const to = Math.min(end, after)
      node.append(value.slice(start, from))
      const link = element('a', '', value.slice(from, to))
      link.href = href
      link.target = '_blank'
      link.rel = 'noopener noreferrer nofollow'
      node.append(link)
      start = to
    }
    node.append(value.slice(start, end))
  }

  function blockNode({ label, personal, name, dates, detail, body }) {
    const node = element('div', 'sheet-block' + (personal ? ' sheet-personal' : ''))
    if (label) node.append(element('div', 'sheet-label', label))
    if (name || dates) {
      const row = element('div', 'sheet-row')
      row.append(element('strong', '', name))
      if (dates) row.append(element('span', '', dates))
      node.append(row)
    }
    for (const [key, value] of [['detail', detail], ['body', body]]) {
      if (!value?.trim()) continue
      const part = element('div', 'sheet-' + key)
      linkedText(part, value.trim())
      node.append(part)
    }
    return node
  }

  const measurement = container()
  const ruler = element('div', 'sheet sheet-ruler')
  measurement.setAttribute('aria-hidden', 'true')
  measurement.append(ruler)
  const nodes = blocks.map(blockNode)
  ruler.append(...nodes)
  document.body.append(measurement)
  try {
    // Force style resolution first so all used weights, styles and scripts load.
    ruler.getBoundingClientRect()
    await document.fonts.ready
    if (signal?.aborted) return
    if ([...document.fonts].some(face => face.family.includes('Resume ') && face.status === 'error')) {
      return { error: 'A resume font failed to load. Reload and try again.' }
    }
    const output = container()
    let page, used = 0, split = false, overflow = false
    function nextPage() {
      if (output.childElementCount >= limit) throw new RangeError()
      const frame = element('div', 'page-frame')
      page = element('article', 'sheet')
      page.setAttribute('aria-label', 'Page ' + (output.childElementCount + 1))
      frame.append(page)
      output.append(frame)
      used = 0
    }
    function append(node) {
      used += node.offsetHeight + 1
      if (used > available || node.scrollWidth > node.clientWidth + 1) overflow = true
      page.append(node)
    }
    nextPage()
    for (const node of nodes) {
      const size = node.offsetHeight + 1
      if (used && used + size > available) nextPage()
      if (size <= available || !node.lastElementChild.classList.contains('sheet-body')) {
        append(node)
        continue
      }
      // Keep the label and first lines together. Split only oversized entries,
      // at word boundaries where possible and never inside a surrogate pair.
      split = true
      let part = node
      let body = part.lastElementChild
      const fullText = body.textContent
      let remaining = fullText
      do {
        let low = 0, high = remaining.length
        while (low < high) {
          const mid = Math.ceil((low + high) / 2)
          body.textContent = remaining.slice(0, mid)
          if (part.offsetHeight + 1 <= available) low = mid
          else high = mid - 1
        }
        let end = Math.max(low, 1)
        if (end < remaining.length) {
          const space = Math.max(remaining.lastIndexOf(' ', end - 1), remaining.lastIndexOf('\n', end - 1))
          if (space > end * .7) end = space + 1
          if (/[\uD800-\uDBFF]/.test(remaining[end - 1])) end = end === 1 ? 2 : end - 1
        }
        const start = fullText.length - remaining.length
        linkedText(body, fullText, start, start + end)
        append(part)
        remaining = remaining.slice(end).trimStart()
        if (remaining) {
          nextPage()
          part = element('div', 'sheet-block')
          body = element('div', 'sheet-body')
          part.append(body)
          ruler.append(part)
        }
      } while (remaining)
    }
    root.replaceChildren(output)
    return { count: output.childElementCount, split, overflow }
  } catch (error) {
    if (error instanceof RangeError) return { error: 'PDF export supports up to ' + limit + ' pages. Reduce the length or spacing.' }
    throw error
  } finally {
    measurement.remove()
  }
}
