import Navbar from './Navbar';
import HeroSection from './HeroSection';
import SectionProblem from './SectionProblem';
import SectionDigitalTwin from './SectionDigitalTwin';
import SectionExperience from './SectionExperience';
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

      {/* SECTION 1: Hero */}
      <HeroSection />

      {/* SECTION 2: About ANVIX */}
      <SectionProblem />

      {/* SECTION 3: Our Intelligence */}
      <SectionDigitalTwin />

      {/* SECTION 4: Learning Experience */}
      <SectionExperience />

      {/* SECTION 5: Final CTA & Footer */}
      <SectionFinalCTA />
      <Footer />
    </div>
  );
}
