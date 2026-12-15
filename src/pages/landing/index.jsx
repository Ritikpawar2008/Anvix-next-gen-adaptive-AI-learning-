import React from 'react';
import Navbar from './Navbar';
import HeroSection from './HeroSection';
import SectionProblem from './SectionProblem';
import SectionDigitalTwin from './SectionDigitalTwin';
import SectionHowItTeaches from './SectionHowItTeaches';
import SectionEngines from './SectionEngines';
import SectionExperience from './SectionExperience';
import SectionMultimodal from './SectionMultimodal';
import SectionAdaptiveTimeline from './SectionAdaptiveTimeline';
import SectionFinalCTA from './SectionFinalCTA';
import Footer from './Footer';
import './landing.css';

export default function LandingPage() {
  return (
    <div className="anvix-poster-wrapper">
      {/* Background Editorial Vertical Grid Guidelines */}
      <div className="poster-guidelines" aria-hidden="true">
        <div className="guide-line guide-line-25" />
        <div className="guide-line guide-line-50" />
        <div className="guide-line guide-line-75" />
      </div>

      {/* Minimal Top Navigation */}
      <Navbar />

      {/* SECTION 1: Cinematic Autonomous Hero */}
      <HeroSection />

      {/* SECTION 2: The Problem */}
      <SectionProblem />

      {/* SECTION 3: The Big Idea (ANVIX Learning Twin) */}
      <SectionDigitalTwin />

      {/* SECTION 4: How ANVIX Teaches */}
      <SectionHowItTeaches />

      {/* SECTION 5: Five Intelligent Engines */}
      <SectionEngines />

      {/* SECTION 6: The ANVIX Experience (CPU Architecture Mentor) */}
      <SectionExperience />

      {/* SECTION 7: Multimodal Learning */}
      <SectionMultimodal />

      {/* SECTION 8: Adaptive Learning Timeline */}
      <SectionAdaptiveTimeline />

      {/* SECTION 9: Final Call to Action */}
      <SectionFinalCTA />

      {/* Minimal Editorial Footer */}
      <Footer />
    </div>
  );
}
