import React from 'react';
import { ArrowUpRight, Globe, Shield, Terminal } from 'lucide-react';

export default function Footer() {
  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <footer className="anvix-footer">
      <div className="footer-inner">
        {/* Top Editorial Row */}
        <div className="footer-top-grid">
          <div className="footer-brand-col">
            <div className="footer-logo">
              <img
                src="/anvix-logo-dark.png"
                alt="ANVIX - Your Adaptive Learning Twin"
                className="anvix-footer-logo"
              />
            </div>
            <div className="footer-status-pill">
              <span className="status-dot-live" />
              <span>SYSTEM STATUS: OPERATIONAL (99.98%)</span>
            </div>
          </div>

          <div className="footer-links-grid">
            <div className="links-col">
              <span className="links-header">PRODUCT</span>
              <a href="#digital-twin" className="footer-link">Learning Twin</a>
              <a href="#how-it-teaches" className="footer-link">Pedagogical Flow</a>
              <a href="#engines" className="footer-link">5 Intelligent Engines</a>
              <a href="#experience" className="footer-link">Experience Studio</a>
            </div>

            <div className="links-col">
              <span className="links-header">TECHNOLOGY</span>
              <a href="#multimodal" className="footer-link">Multimodal Matrix</a>
              <a href="#adaptive" className="footer-link">Cognitive Decay Models</a>
              <a href="#hero" className="footer-link">Knowledge Universe</a>
              <a href="#" className="footer-link">API & Enclaves</a>
            </div>

            <div className="links-col">
              <span className="links-header">COMPANY</span>
              <a href="#problem" className="footer-link">About ANVIX</a>
              <a href="#" className="footer-link">Research Papers</a>
              <a href="#" className="footer-link">Editorial Manifesto</a>
              <a href="#" className="footer-link">Careers</a>
            </div>

            <div className="links-col">
              <span className="links-header">NETWORK</span>
              <a href="https://x.com" target="_blank" rel="noreferrer" className="footer-link link-external">
                <span>X / Twitter</span>
                <ArrowUpRight size={12} />
              </a>
              <a href="https://github.com" target="_blank" rel="noreferrer" className="footer-link link-external">
                <span>GitHub</span>
                <ArrowUpRight size={12} />
              </a>
              <a href="https://discord.com" target="_blank" rel="noreferrer" className="footer-link link-external">
                <span>Discord Research</span>
                <ArrowUpRight size={12} />
              </a>
              <a href="#" className="footer-link">Contact</a>
            </div>
          </div>
        </div>

        {/* Bottom Bar: Copyright & System Coordinates */}
        <div className="footer-bottom-bar">
          <div className="footer-copyright">
            © {new Date().getFullYear()} ANVIX RESEARCH SYSTEMS INC. ALL RIGHTS RESERVED.
          </div>

          <div className="footer-coordinates">
            <span>LAT: 37.7749° N</span>
            <span>LON: 122.4194° W</span>
            <span>UTC: {new Date().toISOString().substring(11, 16)} Z</span>
          </div>

          <button type="button" onClick={scrollToTop} className="footer-back-top">
            <span>BACK TO TOP ↑</span>
          </button>
        </div>
      </div>
    </footer>
  );
}
