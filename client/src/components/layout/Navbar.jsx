import { useState } from 'react'
import { ArrowUpRight, Menu } from 'lucide-react'
import { Link } from 'react-router-dom'
import Button from '../common/Button'
import Dialog from '../common/Dialog'
import { useAuth } from '../../auth/useAuth'
import Brand from './Brand'

export default function Navbar() {
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  const links = (
    <nav aria-label="Main" className="nav-links" onClick={() => setOpen(false)}>
      <Link to="/#features">Features</Link>
      <Link to="/#how-it-works">How it works</Link>
      <Link to="/#templates">Templates</Link>
    </nav>
  )

  return (
    <header className="site-header">
      <div className="wrap header-inner">
        <Brand />
        {links}
        <Button to={user ? '/dashboard' : '/login'} variant="dark">
          {user ? 'Dashboard' : 'Log in'} <ArrowUpRight size={18} />
        </Button>
        <button className="icon-button menu-toggle" aria-label="Open menu" aria-haspopup="dialog"
          onClick={() => setOpen(true)}><Menu /></button>
      </div>
      {open && <Dialog title="Menu" onClose={() => setOpen(false)}>{links}</Dialog>}
    </header>
  )
}
