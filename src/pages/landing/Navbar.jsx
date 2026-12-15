import React, { useState, useEffect } from 'react';
import { Search, Menu, X, ArrowUpRight, ArrowRight, BookOpen, Cpu, Sparkles, Compass } from 'lucide-react';

export default function Navbar({ onOpenCta }) {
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

  const searchResults = [
    { title: 'Von Neumann Architecture & CPU Execution', cat: 'Computer Science', id: '#experience' },
    { title: 'Multivariate Calculus & Gradient Flow', cat: 'Mathematics', id: '#multimodal' },
    { title: 'Adaptive Cognitive Twin Modeling', cat: 'ANVIX Core', id: '#digital-twin' },
    { title: 'Spaced Repetition & Retention Vectors', cat: 'Pedagogy', id: '#adaptive' },
  ].filter(item => item.title.toLowerCase().includes(searchQuery.toLowerCase()) || item.cat.toLowerCase().includes(searchQuery.toLowerCase()));

  return (
    <>
      <header className={`anvix-nav ${scrolled ? 'is-scrolled' : ''}`}>
        <div className="nav-container">
          {/* Brand Logo */}
          <a href="#" className="nav-brand" aria-label="ANVIX - Your Adaptive Learning Twin">
            <img
              src={scrolled ? "/anvix-logo-dark.png" : "/anvix-logo-light.png"}
              alt="ANVIX - Your Adaptive Learning Twin"
              className="anvix-nav-logo"
            />
          </a>

          {/* Desktop Navigation Links */}
          <nav className="nav-links hide-mobile">
            <a href="#problem" className="nav-link">
              <span className="link-num">01</span>
              <span>Learn</span>
            </a>
            <a href="#experience" className="nav-link">
              <span className="link-num">02</span>
              <span>Experience</span>
            </a>
            <a href="#engines" className="nav-link">
              <span className="link-num">03</span>
              <span>Technology</span>
            </a>
            <a href="#digital-twin" className="nav-link">
              <span className="link-num">04</span>
              <span>About</span>
            </a>
          </nav>

          {/* Action Buttons */}
          <div className="nav-actions">
            <button
              type="button"
              className="nav-icon-btn"
              onClick={() => setSearchOpen(true)}
              aria-label="Search topics"
              title="Search knowledge graph"
            >
              <Search size={17} strokeWidth={1.75} />
            </button>

            <a href="#final-cta" className="nav-cta-btn hide-mobile">
              <span>Start Learning</span>
              <ArrowRight size={14} className="cta-arrow" />
            </a>

            <button
              type="button"
              className="nav-menu-toggle"
              onClick={() => setMenuOpen(!menuOpen)}
              aria-label="Open navigation menu"
            >
              {menuOpen ? <X size={19} /> : <Menu size={19} />}
            </button>
          </div>
        </div>
      </header>

      {/* Interactive Search Modal */}
      {searchOpen && (
        <div className="anvix-modal-backdrop" onClick={() => setSearchOpen(false)}>
          <div className="anvix-search-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="search-dialog-header">
              <Search size={18} className="search-dialog-icon" />
              <input
                type="text"
                autoFocus
                placeholder="Query knowledge base (e.g. CPU instruction cycle, calculus)..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="search-dialog-input"
              />
              <button
                type="button"
                className="search-dialog-close"
                onClick={() => setSearchOpen(false)}
              >
                <kbd>ESC</kbd>
              </button>
            </div>

            <div className="search-dialog-body">
              <div className="search-group-label">SYSTEM CONCEPTS</div>
              <div className="search-results-list">
                {searchResults.map((res, i) => (
                  <a
                    key={i}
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
                  <div className="search-empty">No direct match. ANVIX twin will synthesize topic on launch.</div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Slide-over Mobile/Editorial Drawer */}
      {menuOpen && (
        <div className="nav-drawer-overlay" onClick={() => setMenuOpen(false)}>
          <div className="nav-drawer-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="drawer-header">
              <div className="drawer-brand">ANVIX PLATFORM</div>
              <button className="drawer-close" onClick={() => setMenuOpen(false)}>
                <X size={20} />
              </button>
            </div>
            <div className="drawer-nav">
              <a href="#problem" onClick={() => setMenuOpen(false)}>
                <span>01</span> Learn Differently
              </a>
              <a href="#digital-twin" onClick={() => setMenuOpen(false)}>
                <span>02</span> Learning Twin
              </a>
              <a href="#how-it-teaches" onClick={() => setMenuOpen(false)}>
                <span>03</span> Pedagogical Flow
              </a>
              <a href="#engines" onClick={() => setMenuOpen(false)}>
                <span>04</span> 5 Intelligent Engines
              </a>
              <a href="#experience" onClick={() => setMenuOpen(false)}>
                <span>05</span> CPU Experience Demo
              </a>
              <a href="#multimodal" onClick={() => setMenuOpen(false)}>
                <span>06</span> Multimodal Matrix
              </a>
              <a href="#adaptive" onClick={() => setMenuOpen(false)}>
                <span>07</span> Adaptive Timeline
              </a>
            </div>
            <div className="drawer-footer">
              <a href="#final-cta" className="drawer-cta" onClick={() => setMenuOpen(false)}>
                Start Learning Now →
              </a>
              <div className="drawer-meta">
                <span>STATUS: OPERATIONAL</span>
                <span>SYSTEM ARCH: v2.4</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
