import React, { useState, useEffect } from 'react';
import { ArrowRight, ChevronDown } from 'lucide-react';
import HeroCanvas from './HeroCanvas';

export default function HeroSection() {
  const [mouseOffset, setMouseOffset] = useState({ x: 0, y: 0 });
  const [scrollFade, setScrollFade] = useState(0);

  useEffect(() => {
    const handleMouseMove = (e) => {
      const { innerWidth, innerHeight } = window;
      // Text layer moves less than the canvas (depth layering: 4-6px vs 24px)
      const nx = (e.clientX / innerWidth - 0.5) * 8;
      const ny = (e.clientY / innerHeight - 0.5) * 6;
      setMouseOffset({ x: nx, y: ny });
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, []);

  const handleScrollProgress = (progress) => {
    setScrollFade(progress);
  };

  return (
    <section className="hero-section" id="hero">
      {/* Background Autonomous Canvas */}
      <HeroCanvas onScrollProgress={handleScrollProgress} />

      {/* Grid crosshair markers for physical editorial poster feel */}
      <div className="editorial-grid-markers" aria-hidden="true">
        <span className="grid-cross top-left">+</span>
        <span className="grid-cross top-right">+</span>
        <span className="grid-cross bottom-left">+</span>
        <span className="grid-cross bottom-right">+</span>
        <div className="grid-v-guide guide-left" />
        <div className="grid-v-guide guide-right" />
      </div>

      {/* Foreground Hero Typography & Content */}
      <div
        className="hero-content-container"
        style={{
          transform: `translate(${mouseOffset.x}px, ${mouseOffset.y}px)`,
          opacity: Math.max(1 - scrollFade * 1.5, 0),
        }}
      >
        <h1 className="hero-headline">
          <span className="headline-line">LEARN</span>
          <span className="headline-line">BEYOND</span>
          <span className="headline-line highlight-text">LIMITS<span className="headline-dot">.</span></span>
        </h1>

        <p className="hero-subtext">
          Meet <strong>ANVIX</strong> — an adaptive AI learning twin that understands
          how you learn, teaches in real time, and evolves with you.
        </p>

        <div className="hero-cta-group">
          <a href="#final-cta" className="hero-primary-btn">
            <span>Start Learning</span>
            <ArrowRight size={17} className="btn-arrow" />
          </a>

          <a href="#problem" className="hero-secondary-btn">
            <span>Explore ANVIX</span>
            <ChevronDown size={17} className="btn-arrow-down" />
          </a>
        </div>

        {/* Hero Bottom Meta Banner */}
        <div className="hero-bottom-telemetry">
          <div className="hero-meta-item">
            <span className="meta-num">300</span>
            <span className="meta-label">DIMENSIONAL KNOWLEDGE FRAMES</span>
          </div>
          <div className="hero-meta-divider" />
          <div className="hero-meta-item">
            <span className="meta-num">0.05s</span>
            <span className="meta-label">REAL-TIME COGNITIVE RETENTION RECALIBRATION</span>
          </div>
          <div className="hero-meta-divider hide-mobile" />
          <div className="hero-meta-item hide-mobile">
            <span className="meta-num">1:1</span>
            <span className="meta-label">SYNTHETIC LEARNING TWIN MODELING</span>
          </div>
        </div>
      </div>

      {/* Hero Scroll Indicator */}
      <a href="#problem" className="hero-scroll-cue" aria-label="Scroll to learn more">
        <div className="scroll-cue-line" />
        <span className="scroll-cue-text">SCROLL TO DISCOVER</span>
      </a>
    </section>
  );
}
