import { useState } from 'react';
import { Brain, ScanText, Play, Layers, LayoutDashboard, ArrowUpRight } from 'lucide-react';

const ENGINES = [
  {
    num: '01',
    title: 'LEARNING TWIN CORE',
    tagline: 'Builds context from your learning activity.',
    summary:
      'Maintains your evolving learning profile using saved evidence, subject progress, strengths, weak areas, and editable preferences so recommendations adjust as you learn.',
    specs: [
      'Stores versioned learning preferences and domains',
      'Tracks recorded strengths and attention areas',
      'Connects Mentor, Notes, and Practice Lab signals',
    ],
    schematic: 'Evidence + Subject Progress + Preferences -> Adaptive Recommendations',
    icon: Brain,
  },
  {
    num: '02',
    title: 'MULTIMODAL OCR ENGINE',
    tagline: 'Turns supported study material into usable text.',
    summary:
      'Extracts text from supported document and syllabus uploads inside Notes & Study so your academic material can ground summaries, study guides, and flashcards.',
    specs: [
      'Supports academic document and syllabus uploads',
      'Text extraction and OCR where supported',
      'Feeds extracted content into review and study tools',
    ],
    schematic: 'Supported Uploads -> Text Extraction / OCR -> Summaries & Flashcards',
    icon: ScanText,
  },
  {
    num: '03',
    title: 'INTERACTIVE SCENARIO SIMULATOR',
    tagline: 'Practise decisions in realistic contexts.',
    summary:
      'Generates structured real-world scenarios and interactive parameter explorations inside Practice Lab and Mentor labs so learners test how concepts behave under changing inputs.',
    specs: [
      'System-generated scenario practice in Practice Lab',
      'Interactive parameter models where supported',
      'Feedback tied back to concept understanding',
    ],
    schematic: 'Scenario Inputs + Learner Decisions -> Evaluation & Feedback',
    icon: Play,
  },
  {
    num: '04',
    title: 'VISUAL 3D CANVAS',
    tagline: 'Pairs visual explanations with interactive geometry.',
    summary:
      'Combines an interactive Fabric.js whiteboard, structured educational diagrams, mathematical graphs, 3D visual models where supported, and retrieved educational reference images where needed.',
    specs: [
      'Fabric.js whiteboard with annotations and continuous sections',
      'Subject-appropriate diagrams, math plots, and supported 3D views',
      'Educational image retrieval with attribution where available',
    ],
    schematic: 'Visual Plan -> Diagram / Graph / 3D / Reference -> Fabric.js Board',
    icon: Layers,
  },
  {
    num: '05',
    title: 'LOGIC DASHBOARD',
    tagline: 'Brings progress, evaluations, and review into focus.',
    summary:
      'Unifies assessment scoring, evaluation history, topic progress, and upcoming attention items so students can clearly see what they have completed and what needs review.',
    specs: [
      'Summarizes tracked topics and attention areas',
      'Displays assessment history and evaluation feedback',
      'Surfaces next suggested actions from saved records',
    ],
    schematic: 'Evaluations + History + Topic Signals -> Actionable Learner View',
    icon: LayoutDashboard,
  },
];

export default function SectionEngines() {
  const [activeEngine, setActiveEngine] = useState(0);

  return (
    <section className="section-engines" id="engines">
      <div className="section-inner">
        {/* Editorial Subheader */}
        <div className="section-meta-header">
          <div className="meta-tag">
            <span className="meta-index">SECTION 05</span>
            <span className="meta-bar">/</span>
            <span className="meta-title">FIVE INTEGRATED ENGINES</span>
          </div>
          <div className="meta-date">CORE PLATFORM ARCHITECTURE</div>
        </div>

        <div className="engines-hero-title-row">
          <h2 className="editorial-huge-title">
            Five engines.<br />
            <span className="highlight-text-editorial">One learning platform.</span>
          </h2>
          <p className="editorial-lead-para">
            ANVIX brings five integrated learning engines together inside one authenticated
            application — connecting your profile, study material, visual explanations, practice
            scenarios, and progress tracking.
          </p>
        </div>

        {/* 5 Editorial Cards */}
        <div className="engines-accordion-grid">
          {ENGINES.map((engine, idx) => {
            const Icon = engine.icon;
            const isHovered = activeEngine === idx;
            return (
              <div
                key={engine.num}
                className={`engine-card ${isHovered ? 'is-expanded' : ''}`}
                onMouseEnter={() => setActiveEngine(idx)}
                onClick={() => setActiveEngine(idx)}
              >
                <div className="engine-card-header">
                  <div className="engine-num-badge">
                    <span className="engine-num">{engine.num}</span>
                    <Icon size={18} className="engine-card-icon" />
                  </div>
                  <ArrowUpRight size={18} className="engine-expand-arrow" />
                </div>

                <div className="engine-card-body">
                  <h3 className="engine-card-title">{engine.title}</h3>
                  <div className="engine-card-tagline">&ldquo;{engine.tagline}&rdquo;</div>
                  <p className="engine-card-summary">{engine.summary}</p>

                  <div className="engine-schematic-drawer">
                    <div className="schematic-specs-list">
                      {engine.specs.map((spec) => (
                        <div key={spec} className="spec-row">
                          <span className="spec-bullet">■</span>
                          <span className="spec-text">{spec}</span>
                        </div>
                      ))}
                    </div>

                    <div className="schematic-code-box">
                      <span className="schematic-label">PLATFORM FLOW:</span>
                      <code>{engine.schematic}</code>
                    </div>
                  </div>
                </div>

                <div className="engine-card-footer">
                  <span className="engine-status-text">INTEGRATED LEARNING ENGINE</span>
                  <div className="engine-foot-indicator" />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
