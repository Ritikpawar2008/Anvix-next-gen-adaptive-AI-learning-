import React from 'react';
import { Compass, AlertCircle, RefreshCw, Cpu } from 'lucide-react';

const PROBLEMS = [
  {
    num: '01',
    headline: 'Everyone learns differently.',
    subtext:
      'Standardized curricula force diverse neural pathways into rigid pacing. What takes one person 5 minutes through geometric visualization takes another 3 hours through dense abstract notation.',
    meta: 'COGNITIVE DIVERGENCE',
  },
  {
    num: '02',
    headline: 'Generic AI gives answers, not understanding.',
    subtext:
      'Autocompleting text is not pedagogy. Conversational chatbots output static solutions that rob learners of the struggle, reasoning leap, and mental model synthesis required for actual mastery.',
    meta: 'PASSIVE CONSUMPTION ILLUSION',
  },
  {
    num: '03',
    headline: 'What you learn today can be forgotten tomorrow.',
    subtext:
      'Without algorithmic reinforcement timed to your unique neurological forgetting curve, 70% of acquired knowledge evaporates within 48 hours. Cramming leaves zero residual intuition.',
    meta: 'MEMORY DECAY ENTROPY',
  },
  {
    num: '04',
    headline: 'Static content cannot adapt to you.',
    subtext:
      'Textbooks, recorded lectures, and fixed MOOCs remain inert. When you hesitate, stumble on a prerequisite, or crave an interactive 3D simulation, static formats remain indifferent.',
    meta: 'PEDAGOGICAL RIGIDITY',
  },
];

export default function SectionProblem() {
  return (
    <section className="section-problem" id="problem">
      <div className="section-inner">
        {/* Editorial Section Header */}
        <div className="section-meta-header">
          <div className="meta-tag">
            <span className="meta-index">SECTION 01</span>
            <span className="meta-bar">/</span>
            <span className="meta-title">THE ARCHITECTURAL FAILURE OF MODERN LEARNING</span>
          </div>
          <div className="meta-date">SYSTEM AUDIT 2026</div>
        </div>

        <div className="problem-hero-statement">
          <h2 className="editorial-huge-title">
            Learning was never<br />
            <span className="strikethrough-accent">one-size-fits-all</span>.
          </h2>
          <p className="editorial-lead-para">
            Traditional education treats human intelligence as an identical container to fill.
            Generic chatbots repeat the same error with conversational speed. We deconstructed
            the systemic bottlenecks.
          </p>
        </div>

        {/* 4 Editorial Problem Cards with Thin Borders */}
        <div className="problem-cards-grid">
          {PROBLEMS.map((prob, idx) => (
            <div key={idx} className="problem-card">
              <div className="problem-card-top">
                <span className="problem-card-num">{prob.num}</span>
                <span className="problem-card-meta">{prob.meta}</span>
              </div>
              <div className="problem-card-content">
                <h3 className="problem-card-title">{prob.headline}</h3>
                <p className="problem-card-sub">{prob.subtext}</p>
              </div>
              <div className="problem-card-footer">
                <span className="problem-indicator-dot" />
                <span className="problem-footer-label">UNRESOLVED BY TRADITIONAL AI</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
