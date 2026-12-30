import { Files } from 'lucide-react'

export default function EmptyState({ title, children }) {
  return (
    <div className="empty-state">
      <Files size={36} aria-hidden="true" />
      <h3>{title}</h3>
      {children}
    </div>
  )
}
