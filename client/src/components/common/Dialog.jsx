import { useLayoutEffect, useRef } from 'react'
import { X } from 'lucide-react'

export default function Dialog({ title, onClose, busy = false, children, className = '' }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])

  return (
    <dialog className={className} ref={ref} aria-label={title}
      onCancel={event => busy ? event.preventDefault() : onClose()} onClick={event => {
        if (!busy && event.target === event.currentTarget) onClose()
      }}>
      <div className="dialog-body">
        <div className="dialog-heading">
          <h2>{title}</h2>
          <button className="icon-button" disabled={busy} aria-label="Close" onClick={onClose}><X /></button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
