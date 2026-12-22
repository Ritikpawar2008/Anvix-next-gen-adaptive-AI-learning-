import { useState, useEffect } from 'react';
import { Link } from 'react-router';
import { Search, Menu, X, ArrowUpRight, ArrowRight } from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import AnvixLogo from '../../components/AnvixLogo';

const SEARCH_ITEMS = [
  { title: 'About ANVIX — Problem & Approach', cat: 'Section 02', id: '#about-anvix' },
  { title: 'Our Intelligence — Twin, Mentor & Visuals', cat: 'Section 03', id: '#intelligence' },
  { title: 'Learning Experience — Notes, Practice & Labs', cat: 'Section 04', id: '#experience' },
  { title: 'Start Learning — Get Started', cat: 'Section 05', id: '#final-cta' },
  { title: 'Capstone Project & Our Team', cat: 'Footer', id: '#about-team' },
];

export default function Navbar() {
  const { session } = useAuth();
  const [scrolled, setScrolled] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 30);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    if (!searchOpen && !menuOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [searchOpen, menuOpen]);

  const searchResults = SEARCH_ITEMS.filter(
    (item) =>
      item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.cat.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <>
      <header className={`anvix-nav ${scrolled ? 'is-scrolled' : ''}`}>
        <div className="nav-container">
          <a href="#hero" className="nav-brand" aria-label="ANVIX - Your Adaptive Learning Twin">
            <AnvixLogo
              variant={scrolled ? 'dark' : 'light'}
              showTagline
              decorative
              className="anvix-nav-logo"
            />
          </a>

          <nav className="nav-links hide-mobile" aria-label="Primary navigation">
            <a href="#hero" className="nav-link">
              <span className="link-num">01</span>
              <span>Home</span>
            </a>
            <a href="#about-anvix" className="nav-link">
              <span className="link-num">02</span>
              <span>About</span>
            </a>
            <a href="#intelligence" className="nav-link">
              <span className="link-num">03</span>
              <span>Intelligence</span>
            </a>
            <a href="#experience" className="nav-link">
              <span className="link-num">04</span>
              <span>Experience</span>
            </a>
          </nav>

          <div className="nav-actions">
            <button
              type="button"
              className="nav-icon-btn"
              onClick={() => setSearchOpen(true)}
              aria-label="Search sections"
              title="Search page sections"
            >
              <Search size={17} strokeWidth={1.75} />
            </button>

            {session ? (
              <Link to="/dashboard" className="nav-cta-btn hide-mobile">
                <span>Dashboard</span>
                <ArrowRight size={14} className="cta-arrow" />
              </Link>
            ) : (
              <>
                <Link to="/login" className="nav-login-btn hide-mobile">
                  <span>Login</span>
                </Link>
                <Link to="/signup" className="nav-cta-btn hide-mobile">
                  <span>Sign Up</span>
                  <ArrowRight size={14} className="cta-arrow" />
                </Link>
              </>
            )}

            <button
              type="button"
              className="nav-menu-toggle"
              onClick={() => setMenuOpen(!menuOpen)}
              aria-label="Open navigation menu"
              aria-expanded={menuOpen}
            >
              {menuOpen ? <X size={19} /> : <Menu size={19} />}
            </button>
          </div>
        </div>
      </header>

      {searchOpen && (
        <div className="anvix-modal-backdrop" onClick={() => setSearchOpen(false)}>
          <div
            className="anvix-search-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Search ANVIX sections"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="search-dialog-header">
              <Search size={18} className="search-dialog-icon" />
              <input
                type="text"
                autoFocus
                placeholder="Jump to a section (e.g. Intelligence, Experience, Team)..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="search-dialog-input"
              />
              <button
                type="button"
                className="search-dialog-close"
                onClick={() => setSearchOpen(false)}
                aria-label="Close search"
              >
                <kbd>ESC</kbd>
              </button>
            </div>

            <div className="search-dialog-body">
              <div className="search-group-label">PAGE SECTIONS</div>
              <div className="search-results-list">
                {searchResults.map((res) => (
                  <a
                    key={res.id}
                    href={res.id}
                    className="search-result-item"
                    onClick={() => setSearchOpen(false)}
                  >
                    <div className="result-info">
                      <span className="result-title">{res.title}</span>
                      <span className="result-cat">{res.cat}</span>
                    </div>
                    <ArrowUpRight size={15} className="result-arrow" />
                  </a>
                ))}
                {searchResults.length === 0 && (
                  <div className="search-empty">No matching section found on this page.</div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {menuOpen && (
        <div className="nav-drawer-overlay" onClick={() => setMenuOpen(false)}>
          <div
            className="nav-drawer-sheet"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="drawer-header">
              <div className="drawer-brand">ANVIX PLATFORM</div>
              <button
                type="button"
                className="drawer-close"
                onClick={() => setMenuOpen(false)}
                aria-label="Close menu"
              >
                <X size={20} />
              </button>
            </div>
            <div className="drawer-nav">
              <a href="#hero" onClick={() => setMenuOpen(false)}>
                <span>01</span> Home
              </a>
              <a href="#about-anvix" onClick={() => setMenuOpen(false)}>
                <span>02</span> About ANVIX
              </a>
              <a href="#intelligence" onClick={() => setMenuOpen(false)}>
                <span>03</span> Our Intelligence
              </a>
              <a href="#experience" onClick={() => setMenuOpen(false)}>
                <span>04</span> Learning Experience
              </a>
              <a href="#about-team" onClick={() => setMenuOpen(false)}>
                <span>05</span> Team &amp; Project
              </a>
            </div>
            <div className="drawer-footer">
              {session ? (
                <Link to="/dashboard" className="drawer-cta" onClick={() => setMenuOpen(false)}>
                  Open Dashboard →
                </Link>
              ) : (
                <>
                  <Link to="/login" className="drawer-cta" onClick={() => setMenuOpen(false)}>
                    Login to ANVIX →
                  </Link>
                  <Link to="/signup" className="drawer-cta-secondary" onClick={() => setMenuOpen(false)}>
                    Create Account (Sign Up)
                  </Link>
                </>
              )}
              <div className="drawer-meta">
                <span>ANVIX PLATFORM</span>
                <span>MSBTE CAPSTONE</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
