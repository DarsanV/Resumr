import { Link } from 'react-router-dom'

export default function Brand() {
  return (
    <Link to="/" className="brand" aria-label="Resumr home">
      <img src="/favicon.svg" width="36" height="36" alt="" />
      Resumr
    </Link>
  )
}
