import { Link } from 'react-router-dom'
import ApiStatus from '../common/ApiStatus'
import Brand from './Brand'

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="wrap footer-inner">
        <Brand />
        <Link to="/dashboard">Dashboard</Link>
        <ApiStatus />
      </div>
    </footer>
  )
}
