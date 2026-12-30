import { ArrowRight, Check, FileCheck2, LayoutGrid, PanelsTopLeft, Sparkles, WandSparkles } from 'lucide-react'
import { useAuth } from '../auth/useAuth'
import Button from '../components/common/Button'
import ResumePaper from '../components/resume/ResumePaper'
import TemplateGallery from '../components/resume/TemplateGallery'
import './Landing.css'

const features = [
  { icon: WandSparkles, title: 'Writing tips', text: 'See how a stronger verb and a clear result can sharpen a bullet point.' },
  { icon: FileCheck2, title: 'ATS-friendly layouts', text: 'Keep your experience easy to scan with simple, single-column layouts.' },
  { icon: PanelsTopLeft, title: 'Professional templates', text: 'Find a design that fits your field, from classic to modern.' },
]

function HeroPreview() {
  return (
    <figure className="hero-art" aria-label="Example resume with an illustrative ATS score and AI writing tip">
      <div className="artboard" aria-hidden="true">
        <div className="hero-sheet"><ResumePaper /></div>
        <svg className="rays" viewBox="0 0 62 62" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round">
          <path d="M55 22 48 4M36 34 14 14M24 51 4 48" />
        </svg>
        <div className="score-float">
          <div className="score">92</div>
          <div>ATS score<strong>Example</strong></div>
        </div>
        <div className="tip-float">
          <div><Sparkles size={18} fill="currentColor" />Sample AI tip</div>
          <p>Try adding a metric to highlight the impact of your work.</p>
        </div>
        <svg className="curly-arrow" viewBox="0 0 115 95" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <path d="M110 6C104 40 65 63 56 41C49 20 94 14 79 48C70 69 36 82 6 76M20 64 5 76 19 89" />
        </svg>
      </div>
    </figure>
  )
}

export default function Landing() {
  const { user } = useAuth()
  return (
    <>
      <title>Resumr — Resume Builder</title>
      <section className="hero">
        <div className="wrap hero-inner">
          <div className="hero-copy">
            <span className="eyebrow"><Sparkles size={16} fill="currentColor" /> Resume builder</span>
            <h1>Build a resume<br />that <span>stands out.<svg viewBox="0 0 360 21" preserveAspectRatio="none" aria-hidden="true">
              <path d="M4 17Q150 -8 355 11Q192 3 4 20Z" fill="currentColor" />
            </svg></span></h1>
            <p>Explore professional templates and learn how to highlight your best work.</p>
            <div className="hero-actions">
              <Button to={user ? '/dashboard' : '/register'}>{user ? 'My resumes' : 'Get started free'} <ArrowRight size={19} /></Button>
              <Button variant="outline" to="/#templates"><LayoutGrid size={18} />View templates</Button>
            </div>
            <span className="hero-note"><Check size={16} /> Preview templates without signing up</span>
          </div>
          <HeroPreview />
        </div>
      </section>

      <section className="features" id="features" tabIndex={-1} aria-label="Features">
        <div className="wrap feature-row">
          {features.map(({ icon: Icon, title, text }) => (
            <article key={title}>
              <div className="feature-icon"><Icon size={24} /></div>
              <div><h2>{title}</h2><p>{text}</p></div>
            </article>
          ))}
        </div>
      </section>

      <section className="wrap landing-section" id="how-it-works" tabIndex={-1}>
        <h2>How it works</h2>
        <ol className="steps">
          <li><h3>Choose a template</h3><p>Preview each layout with a sample resume before you decide.</p></li>
          <li><h3>Name your draft</h3><p>Use a job title or company name to keep your drafts organized.</p></li>
          <li><h3>Review the layout</h3><p>Check the details copied from your career profile when you created the draft.</p></li>
        </ol>
        <p className="preview-note">Each draft keeps its own copy of your profile. The AI tip and ATS score above are examples only.</p>
      </section>
      <section className="template-section" id="templates" tabIndex={-1}>
        <div className="wrap landing-section">
          <h2>Resume templates</h2>
          <p>Choose a design to preview it with sample content.</p>
          <TemplateGallery />
        </div>
      </section>
    </>
  )
}
