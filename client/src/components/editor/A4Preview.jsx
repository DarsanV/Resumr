import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import { sheetWidth, sheetData, pageLimit } from './document'
import { renderSheets } from './sheet'
import './fonts.css'
import './A4Preview.css'

export default function A4Preview({ document: model, onReady }) {
  const { template, layout } = model
  const data = useMemo(() => sheetData({ template, layout }), [template, layout])
  const viewport = useRef(null)
  const pages = useRef(null)
  const [fit, setFit] = useState(1)
  const [zoom, setZoom] = useState(null)
  const [{ count, split, error }, setResult] = useState({})
  const scale = zoom ?? fit

  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width) setFit(Math.min(1, entry.contentRect.width / sheetWidth))
    })
    observer.observe(viewport.current)
    return () => observer.disconnect()
  }, [])

  useLayoutEffect(() => {
    const controller = new AbortController()
    renderSheets(data, pages.current, controller.signal)
      .catch(() => ({ error: 'Could not format this resume. Reload and try again.' }))
      .then(result => {
        if (controller.signal.aborted) return
        let error = result.error
        if (!data.blocks.length) error = 'Add or show an entry to fill the preview.'
        if (result.overflow) error = 'An entry exceeds the page. Reduce the type size or shorten its heading or links.'
        if (result.count > pageLimit) error = 'PDF export supports up to ' + pageLimit + ' pages. Reduce the length or spacing.'
        setResult({ ...result, error })
        onReady?.(!error)
      })
    return () => controller.abort()
  }, [data, onReady])

  return (
    <div className="a4-view">
      <div className="a4-controls">
        <span aria-live="polite">{count ?? '…'} {count === 1 ? 'page' : 'pages'} · A4</span>
        <button aria-label="Zoom out" onClick={() => setZoom(Math.max(.25, scale - .1))} disabled={scale <= .25}><Minus size={16} /></button>
        <span className="zoom-level">{Math.round(scale * 100)}%</span>
        <button onClick={() => setZoom(null)} aria-label="Fit to width">Fit</button>
        <button aria-label="Zoom in" onClick={() => setZoom(Math.min(2, scale + .1))} disabled={scale >= 2}><Plus size={16} /></button>
      </div>
      {count > 1 && <p className="a4-warning" role="status">{split
        ? 'A long entry continues onto another page. Check the page breaks.'
        : 'Content extends beyond one page. Check spacing and page breaks.'}</p>}
      {error && <p className="a4-warning" role="alert">{error}</p>}
      <div className="a4-viewport" ref={viewport} tabIndex={0} role="region" aria-label="Resume pages">
        <div ref={pages} style={{ '--zoom': scale }} />
      </div>
    </div>
  )
}
