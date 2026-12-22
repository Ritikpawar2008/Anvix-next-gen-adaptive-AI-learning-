import { Link } from 'react-router';
import { useAuth } from '../../auth/AuthContext';
import AnvixLogo from '../../components/AnvixLogo';

// Proposed short descriptions are kept editable; confirm with each team member before final submission.
const TEAM_MEMBERS = [
  {
    index: '01',
    name: 'Deep Dinesh Birwardkar',
    roll: '2509',
    enrollment: '24111000401',
    area: 'Backend & Database Development',
    contribution:
      'FastAPI backend, Supabase database, authentication, API integration and data security.',
  },
  {
    index: '02',
    name: 'Harshali Jitendra Kudu',
    roll: '2531',
    enrollment: '24111000426',
    area: 'Frontend & User Experience',
    contribution:
      'Frontend interface, responsive UI, Notes & Study, Profile & Settings and user experience.',
  },
  {
    index: '03',
    name: 'Ritik Santosh Pawar',
    roll: '2547',
    enrollment: '24111000443',
    area: 'AI Integration & Learning Intelligence',
    contribution:
      'AI Mentor, Gemini integration, Learning Twin, personalized teaching and voice-based learning.',
  },
  {
    index: '04',
    name: 'Ambuj Shyampath Yadav',
    roll: '2563',
    enrollment: '24111000460',
    area: 'Practice & Visualization Systems',
    contribution:
      'Practice Lab, interactive simulations, assessments, diagrams, visualizations and testing.',
  },
];

export default function Footer() {
  const { session } = useAuth();

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <footer className="anvix-footer compact-footer">
      <div className="footer-inner">
        <section className="footer-about-band" id="about-team" aria-labelledby="about-team-heading">
          <div className="footer-about-intro">
            <span className="links-header">ABOUT THE PROJECT</span>
            <h2 id="about-team-heading" className="footer-about-title">
              ANVIX – Next-Gen Adaptive AI Learning Twin Platform
            </h2>
            <p className="footer-about-sub">
              MSBTE Final Year Capstone Project uniting Learning Twin, AI Mentor, Notes &amp; Study,
              Practice Lab, and Profile &amp; Settings in one web application.
            </p>
          </div>

          <div className="footer-team-header">
            <span className="links-header">OUR TEAM</span>
            <span className="footer-team-note">Contribution descriptions are editable.</span>
          </div>

          <div className="footer-team-grid">
            {TEAM_MEMBERS.map((member) => (
              <article key={member.enrollment} className="footer-team-card">
                <div className="footer-team-card-top">
                  <span className="footer-team-index">{member.index}</span>
                  <div>
                    <h3 className="footer-team-name">{member.name}</h3>
                    <p className="footer-team-area">{member.area}</p>
                  </div>
                </div>
                <dl className="footer-team-meta">
                  <div>
                    <dt>Roll No.</dt>
                    <dd>{member.roll}</dd>
                  </div>
                  <div>
                    <dt>Enrollment</dt>
                    <dd>{member.enrollment}</dd>
                  </div>
                </dl>
                <p className="footer-team-contribution-text">{member.contribution}</p>
              </article>
            ))}
          </div>
        </section>

        <div className="footer-top-grid">
          <div className="footer-brand-col">
            <div className="footer-logo">
              <AnvixLogo
                variant="dark"
                showTagline
                className="anvix-footer-logo"
                label="ANVIX - Your Adaptive Learning Twin"
              />
            </div>
            <div className="footer-status-pill">
              <span className="status-dot-live" />
              <span>MSBTE FINAL YEAR CAPSTONE PROJECT</span>
            </div>
          </div>

          <div className="footer-links-grid footer-links-grid--three">
            <div className="links-col">
              <span className="links-header">PLATFORM</span>
              <a href="#hero" className="footer-link">Home</a>
              <a href="#about-anvix" className="footer-link">About ANVIX</a>
              <a href="#intelligence" className="footer-link">Our Intelligence</a>
              <a href="#experience" className="footer-link">Learning Experience</a>
            </div>

            <div className="links-col">
              <span className="links-header">PROJECT</span>
              <a href="#about-team" className="footer-link">Our Team</a>
              <Link to={session ? '/dashboard' : '/login'} className="footer-link">
                {session ? 'Open Dashboard' : 'Start Learning'}
              </Link>
            </div>

            <div className="links-col">
              <span className="links-header">ACCOUNT</span>
              {session ? (
                <>
                  <Link to="/dashboard" className="footer-link">Dashboard</Link>
                  <Link to="/profile" className="footer-link">Profile &amp; Settings</Link>
                </>
              ) : (
                <>
                  <Link to="/login" className="footer-link">Login</Link>
                  <Link to="/signup" className="footer-link">Sign Up</Link>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="footer-bottom-bar">
          <div className="footer-copyright">
            © {new Date().getFullYear()} ANVIX — Next-Gen Adaptive AI Learning Twin Platform.
          </div>

          <button type="button" onClick={scrollToTop} className="footer-back-top">
            <span>BACK TO TOP ↑</span>
          </button>
        </div>
      </div>
    </footer>
  );
}
