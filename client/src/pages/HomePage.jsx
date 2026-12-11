import { ArrowRight, CalendarDays, Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import Brand from '../components/common/Brand.jsx';
import { useAuth } from '../context/auth-context.js';

export default function HomePage() {
  const { status } = useAuth();
  const signedIn = status === 'authenticated';

  return (
    <div className="home-page">
      <header className="home-nav">
        <Brand />
        <nav aria-label="Main navigation">
          <Link className="btn eventflow-secondary" to={signedIn ? '/dashboard' : '/login'}>
            {signedIn ? 'Dashboard' : 'Sign in'}
          </Link>
        </nav>
      </header>
      <main className="home-main">
        <section className="home-hero">
          <div>
            <h1>Bring people <span>together.</span></h1>
            <p>A workspace for organizations to build event pages and manage free registrations.</p>
            <Link className="btn eventflow-button" to={signedIn ? '/dashboard' : '/register'}>
              {signedIn ? 'Open workspace' : 'Create an account'} <ArrowRight size={19} aria-hidden="true" />
            </Link>
          </div>
          <div className="hero-visual" aria-hidden="true">
            <div className="hero-orbit" />
            <div className="hero-calendar">
              <CalendarDays strokeWidth={1.8} />
              <div className="hero-calendar-grid">
                <span /><span /><span /><span />
                <span /><span /><span /><span />
                <span /><span /><span /><span />
              </div>
              <div className="hero-calendar-check"><Check strokeWidth={2.4} /></div>
            </div>
          </div>
        </section>
      </main>
      <footer className="home-footer"><Link to="/status">System status</Link></footer>
    </div>
  );
}
