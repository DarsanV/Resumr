import Button from '../components/common/Button'

export default function NotFound() {
  return (
    <div className="wrap not-found">
      <title>Page not found — Resumr</title>
      <h1>Page not found</h1>
      <p>We couldn’t find the page you requested.</p>
      <Button to="/">Back to home</Button>
    </div>
  )
}
