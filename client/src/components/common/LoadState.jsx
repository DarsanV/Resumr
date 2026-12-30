import Button from './Button'

export default function LoadState({ loading, error, retry }) {
  if (loading) return <p role="status">Loading…</p>
  return (
    <div className="empty-state">
      <p role="alert">{error}</p>
      <Button onClick={retry}>Try again</Button>
    </div>
  )
}
