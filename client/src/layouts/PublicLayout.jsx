import { Outlet } from 'react-router-dom'
import Navbar from '../components/layout/Navbar'
import Footer from '../components/layout/Footer'
import './layout.css'

export default function PublicLayout() {
  return (
    <div className="public-layout">
      <Navbar />
      <main id="main" tabIndex={-1}><Outlet /></main>
      <Footer />
    </div>
  )
}
