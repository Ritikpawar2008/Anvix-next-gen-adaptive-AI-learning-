import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Sparkles, Terminal } from 'lucide-react';

export default function SectionFinalCTA() {
  const [email, setEmail] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (email) {
      setSubmitted(true);
    }
  };

  return (
    <section className="section-final-cta dark-section" id="final-cta">
      <div className="section-inner">
        {/* Subtle background radial ambient */}
        <div className="cta-ambient-glow" aria-hidden="true" />

        <div className="cta-content-wrapper">
          <div className="cta-editorial-pill">
            <span className="pill-dot" />
            <span>THE NEW PEDAGOGICAL STANDARD</span>
          </div>

          <div className="cta-headline-block">
            <h2 className="cta-huge-title">
              <span className="title-strikethrough">Stop studying</span>
              <span className="title-muted">around the system.</span>
              <br />
              <span className="title-highlight">Build a system</span>
              <span className="title-white">that learns around you.</span>
            </h2>
          </div>

          <div className="cta-twin-brand-wrap">
            <div className="cta-brand-title">ANVIX</div>
            <div className="cta-brand-subtitle">Your Adaptive Learning Twin.</div>
          </div>

          {/* Interactive Enrollment / Start Learning Form */}
          <div className="cta-action-center">
            {!submitted ? (
              <form onSubmit={handleSubmit} className="cta-interactive-form">
                <div className="cta-input-group">
                  <Terminal size={17} className="cta-input-icon" />
                  <input
                    type="email"
                    required
                    placeholder="Enter your email to deploy your Twin..."
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="cta-email-input"
                  />
                  <button type="submit" className="cta-submit-btn">
                    <span>START LEARNING</span>
                    <ArrowRight size={16} className="submit-arrow" />
                  </button>
                </div>
                <div className="cta-security-note">
                  <span>● PRIVATE SECURE ENCLAVE</span>
                  <span>● INSTANT ADAPTIVE COGNITIVE CALIBRATION</span>
                  <span>● ZERO SUBSCRIPTION LOCK-IN</span>
                </div>
              </form>
            ) : (
              <div className="cta-success-banner">
                <CheckCircle2 size={24} color="#4ade80" />
                <div className="success-text">
                  <strong>COGNITIVE TWIN INSTANTIATED.</strong> Check your inbox for initial calibration setup.
                </div>
              </div>
            )}
          </div>

          {/* Editorial Spec Grid */}
          <div className="cta-specs-ribbon">
            <div className="spec-item">
              <span className="spec-val">0.05s</span>
              <span className="spec-lbl">SYNAPTIC LATENCY</span>
            </div>
            <div className="spec-divider" />
            <div className="spec-item">
              <span className="spec-val">100%</span>
              <span className="spec-lbl">SOCRATIC DETERMINISM</span>
            </div>
            <div className="spec-divider" />
            <div className="spec-item">
              <span className="spec-val">300+</span>
              <span className="spec-lbl">MULTIVARIATE MATRICES</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
