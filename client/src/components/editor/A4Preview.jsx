import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import { blocksFor } from './document'
import './A4Preview.css'

const width = 794
const height = width * 297 / 210

function Block({ value }) {
  const { label, personal, name, dates, detail, body } = value
  return (
    <div className={'sheet-block' + (personal ? ' sheet-personal' : '')}>
      {label && <div className="sheet-label">{label}</div>}
      {(name || dates) && <div className="sheet-row"><strong>{name}</strong>{dates && <span>{dates}</span>}</div>}
      {detail && <div className="sheet-detail">{detail}</div>}
      {body && <div className="sheet-body">{body}</div>}
    </div>
  )
}

// Measure at the unscaled page width. Keep each heading with its first entry,
// and find natural breaks for paragraphs that exceed an entire printable page.
function paginate(blocks, ruler, available) {
  const pages = [[]]
  let used = 0
  let split = false
  function append(block, size) {
    pages.at(-1).push(block)
    used += size
  }
  blocks.forEach((block, index) => {
    const node = ruler.children[index]
    const size = node.offsetHeight + 1
    if (used && used + size > available) {
      pages.push([])
      used = 0
    }
    if (size <= available || !block.body) return append(block, size)
    split = true
    // Only modify a disposable clone, never the React-managed measurement nodes.
    const probe = node.cloneNode(true)
    ruler.append(probe)
    let remaining = block.body
    let first = true
    while (remaining) {
      const body = probe.lastElementChild
      let low = 0
      let high = remaining.length
      while (low < high) {
        const mid = Math.ceil((low + high) / 2)
        body.textContent = remaining.slice(0, mid)
        if (probe.offsetHeight + 1 <= available) low = mid
        else high = mid - 1
      }
      let end = Math.max(low, 1)
      if (end < remaining.length) {
        const space = Math.max(remaining.lastIndexOf(' ', end - 1), remaining.lastIndexOf('\n', end - 1))
        if (space > end * .7) end = space + 1
        if (/[\uD800-\uDBFF]/.test(remaining[end - 1]) && end > 1) end--
      }
      body.textContent = remaining.slice(0, end)
      append({ ...(first ? block : {}), body: body.textContent }, probe.offsetHeight + 1)
      remaining = remaining.slice(end)
      if (remaining) {
        first = false
        probe.className = 'sheet-block'
        probe.replaceChildren(body)
        pages.push([])
        used = 0
      }
    }
    probe.remove()
  })
  return { pages, split }
}

export default function A4Preview({ document: model }) {
  const { template, layout: { design, sections } } = model
  const blocks = useMemo(() => blocksFor(sections), [sections])
  const viewport = useRef(null)
  const ruler = useRef(null)
  const [fit, setFit] = useState(1)
  const [zoom, setZoom] = useState(null)
  const [{ pages, split }, setResult] = useState({ pages: [[]], split: false })
  const scale = zoom ?? fit
  const margin = width * design.margin / 210
  const style = {
    '--sheet-font': design.font, '--sheet-size': design.size + 'pt', '--sheet-heading': design.heading + 'pt',
    '--sheet-accent': design.accent, '--sheet-line': design.line, '--sheet-space': design.spacing + 'px',
    '--sheet-margin': margin + 'px', '--sheet-width': width + 'px', '--sheet-height': height + 'px',
  }

  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width) setFit(Math.min(1, entry.contentRect.width / width))
    })
    observer.observe(viewport.current)
    return () => observer.disconnect()
  }, [])

  useLayoutEffect(() => {
    let frame
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      if (ruler.current?.offsetWidth) {
        frame = requestAnimationFrame(() => setResult(paginate(blocks, ruler.current, height - margin * 2 - 2)))
      }
    })
    observer.observe(ruler.current)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [blocks, design, margin, template])

  return (
    <div className={'a4-view a4-' + template} style={style}>
      <div className="a4-controls">
        <span aria-live="polite">{pages.length} {pages.length === 1 ? 'page' : 'pages'} · A4</span>
        <button aria-label="Zoom out" onClick={() => setZoom(Math.max(.25, scale - .1))} disabled={scale <= .25}><Minus size={16} /></button>
        <span className="zoom-level">{Math.round(scale * 100)}%</span>
        <button onClick={() => setZoom(null)} aria-label="Fit to width">Fit</button>
        <button aria-label="Zoom in" onClick={() => setZoom(Math.min(2, scale + .1))} disabled={scale >= 2}><Plus size={16} /></button>
      </div>
      {pages.length > 1 && <p className="a4-warning" role="status">{split
        ? 'A long entry continues onto another page. Check the page breaks.'
        : 'Content extends beyond one page. Check spacing and page breaks.'}</p>}
      {!blocks.length && <p className="a4-warning">Add or show an entry to fill the preview.</p>}
      <div className="sheet sheet-ruler" aria-hidden="true" ref={ruler}>
        {blocks.map((value, i) => <Block key={i} value={value} />)}
      </div>
      <div className="a4-viewport" ref={viewport} tabIndex={0} role="region" aria-label="Resume pages">
        {pages.map((page, i) => (
          <div key={i} className="page-frame" style={{ width: width * scale, height: height * scale }}>
            <article className="sheet" aria-label={'Page ' + (i + 1)} style={{ transform: 'scale(' + scale + ')' }}>
              {page.map((value, index) => <Block key={index} value={value} />)}
            </article>
          </div>
        ))}
      </div>
    </div>
  )
}
