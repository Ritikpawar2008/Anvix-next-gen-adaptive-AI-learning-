import { Link } from 'react-router';
import { ArrowRight } from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';

export default function SectionFinalCTA() {
  const { session } = useAuth();
  const startDestination = session ? '/dashboard' : '/login';

  return (
    <section className="section-final-cta dark-section compact-cta" id="final-cta">
      <div className="section-inner">
        <div className="cta-ambient-glow" aria-hidden="true" />

        <div className="cta-content-wrapper">
          <div className="cta-editorial-pill">
            <span className="pill-dot" />
            <span>SECTION 05 · START LEARNING</span>
          </div>

          <h2 className="cta-huge-title compact-cta-title">
            <span className="title-white">YOUR NEXT CHAPTER</span>
            <span className="title-highlight">STARTS HERE.</span>
          </h2>

          <p className="cta-brand-subtitle compact-cta-sub">
            Understand more. Practise better. Grow continuously.
          </p>

          <div className="cta-buttons-row">
            <Link to={startDestination} className="hero-primary-btn">
              <span>{session ? 'Open Dashboard' : 'Start Learning'}</span>
              <ArrowRight size={17} className="btn-arrow" />
            </Link>
            {session ? (
              <Link to="/profile" className="hero-secondary-btn">
                <span>Profile &amp; Settings</span>
              </Link>
            ) : (
              <Link to="/signup" className="hero-secondary-btn">
                <span>Sign Up</span>
              </Link>
            )}
          </div>

          <p className="cta-security-note cta-note-centered">
            {session
              ? 'Signed in — continue straight to your Dashboard.'
              : 'Already have an account? Sign in via Login below or create a free account.'}
          </p>
        </div>
      </div>
    </section>
  );
}
