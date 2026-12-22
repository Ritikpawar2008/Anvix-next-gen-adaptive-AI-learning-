import { useState } from 'react';
import { ArrowDown, Globe, Sliders, MessageSquare, Volume2, PenTool, RefreshCcw, History } from 'lucide-react';

const MENTOR_CAPABILITIES = [
  {
    step: '01',
    name: 'LANGUAGES',
    tagline: 'Learn in English, Hindi, or Hinglish',
    icon: Globe,
    action: 'Choose your preferred teaching language in Profile & Settings or inside Mentor',
    twinResponse:
      'Explanations, captions, and supported voice narration adapt to English, Hindi, or Hinglish while keeping technical terminology clear.',
    visualSim: 'LANGUAGE: English | Hindi (Devanagari) | Hinglish',
  },
  {
    step: '02',
    name: 'TEACHING MODES',
    tagline: 'Four modes matched to what you need right now',
    icon: Sliders,
    action: 'Switch between Learn, Quick Doubt, Practice, and Revision',
    twinResponse:
      'Use Learn for structured lessons, Quick Doubt for fast clarification, Practice for guided application, and Revision to reinforce earlier topics.',
    visualSim: 'MODES: Learn · Quick Doubt · Practice · Revision',
  },
  {
    step: '03',
    name: 'PERSONALIZED EXPLANATIONS',
    tagline: 'Built around your level and saved learning context',
    icon: MessageSquare,
    action: 'Ask any topic in your own words at your own pace',
    twinResponse:
      'ANVIX reads your profile preferences, learning domains, and conversation context to frame relatable explanations instead of rigid lectures.',
    visualSim: 'CONTEXT: Level + Preferred Language + Active Lesson History',
  },
  {
    step: '04',
    name: 'VOICE TEACHING',
    tagline: 'Audio narration synchronized with captions and controls',
    icon: Volume2,
    action: 'Play, pause, resume, replay, adjust playback speed, or interrupt',
    twinResponse:
      'Narration pairs spoken explanations with synchronized captions so you can listen naturally and pause whenever you want to inspect the board.',
    visualSim: 'CONTROLS: Play · Pause · Resume · Replay · Speed · Interrupt',
  },
  {
    step: '05',
    name: 'VISUAL WHITEBOARD',
    tagline: 'Interactive explanations rendered on a Fabric.js board',
    icon: PenTool,
    action: 'Diagrams, graphs, annotations, and highlights appear alongside narration',
    twinResponse:
      'Structured visual commands render diagrams, callouts, labels, and supported reference images on continuous whiteboard sections.',
    visualSim: 'WHITEBOARD: Fabric.js Canvas · Annotations · Continuous Sections',
  },
  {
    step: '06',
    name: 'FOLLOW-UPS',
    tagline: 'Keep the conversation moving without losing context',
    icon: RefreshCcw,
    action: 'Ask follow-up questions directly on top of the current lesson',
    twinResponse:
      'Follow-ups stay grounded in the active conversation and existing visual sections instead of restarting the lesson or wiping the board.',
    visualSim: 'FLOW: Question -> Follow-Up -> Existing Board Preserved',
  },
  {
    step: '07',
    name: 'CONTINUITY',
    tagline: 'Lesson history saved for return visits and revision',
    icon: History,
    action: 'Revisit past conversations and continue learning at your own pace',
    twinResponse:
      'Authenticated sessions persist Mentor conversations and whiteboard state so learners can pick up where they left off across visits.',
    visualSim: 'PERSISTENCE: Lesson History · Saved Sections · Self-Paced Return',
  },
];

export default function SectionHowItTeaches() {
  const [activeStage, setActiveStage] = useState(0);
  const current = MENTOR_CAPABILITIES[activeStage];

  return (
    <section className="section-how-teaches" id="how-it-teaches">
      <div className="section-inner">
        {/* Editorial Subheader */}
        <div className="section-meta-header">
          <div className="meta-tag">
            <span className="meta-index">SECTION 04</span>
            <span className="meta-bar">/</span>
            <span className="meta-title">AI MENTOR</span>
          </div>
          <div className="meta-date">A TEACHER THAT ADAPTS</div>
        </div>

        <div className="how-headline-block">
          <h2 className="editorial-huge-title">
            A mentor that<br />
            <span className="highlight-text-editorial">adapts to you.</span>
          </h2>
          <p className="editorial-lead-para">
            Inside ANVIX AI Mentor, you can learn at your own pace with English, Hindi, or
            Hinglish explanations, four teaching modes, voice narration, an interactive
            whiteboard, contextual follow-ups, and saved lesson history.
          </p>
        </div>

        {/* 7-Capability Interactive Stepper */}
        <div className="pedagogical-pipeline-wrapper">
          <div className="stages-nav-rail">
            {MENTOR_CAPABILITIES.map((item, idx) => {
              const Icon = item.icon;
              const isActive = activeStage === idx;
              return (
                <button
                  key={item.step}
                  type="button"
                  className={`stage-nav-item ${isActive ? 'is-active' : ''}`}
                  onClick={() => setActiveStage(idx)}
                >
                  <div className="stage-nav-meta">
                    <span className="stage-num">{item.step}</span>
                    <Icon size={15} className="stage-icon" />
                  </div>
                  <div className="stage-nav-name">{item.name}</div>
                  {idx < MENTOR_CAPABILITIES.length - 1 && (
                    <div className="stage-nav-connector">
                      <ArrowDown size={13} className="stage-down-arrow" />
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Active Capability Deep Dive */}
          <div className="stage-deep-panel">
            <div className="stage-panel-header">
              <div className="stage-badge">
                <span className="stage-badge-indicator" />
                <span>CAPABILITY {current.step} OF 07</span>
              </div>
              <div className="stage-header-id">ANVIX AI MENTOR</div>
            </div>

            <div className="stage-panel-body">
              <div className="stage-title-wrap">
                <h3 className="stage-active-name">{current.name}</h3>
                <p className="stage-active-tagline">{current.tagline}</p>
              </div>

              <div className="stage-detail-grid">
                <div className="stage-detail-card">
                  <span className="detail-k">WHAT YOU DO</span>
                  <p className="detail-v">{current.action}</p>
                </div>
                <div className="stage-detail-card">
                  <span className="detail-k">HOW AI MENTOR RESPONDS</span>
                  <p className="detail-v">{current.twinResponse}</p>
                </div>
              </div>

              <div className="stage-terminal-sim">
                <div className="terminal-bar">
                  <div className="terminal-dots">
                    <span className="dot dot-r" />
                    <span className="dot dot-y" />
                    <span className="dot dot-g" />
                  </div>
                  <span className="terminal-title">ANVIX_MENTOR :: CAPABILITY OVERVIEW</span>
                  <span className="terminal-status">INFO</span>
                </div>
                <div className="terminal-code">
                  <span className="code-prefix">&gt;</span> {current.visualSim}
                </div>
              </div>

              <div className="stage-panel-footer">
                <button
                  type="button"
                  disabled={activeStage === 0}
                  onClick={() => setActiveStage(Math.max(0, activeStage - 1))}
                  className="stage-ctrl-btn"
                >
                  ← Previous
                </button>
                <div className="stage-counter">
                  {activeStage + 1} / {MENTOR_CAPABILITIES.length}
                </div>
                <button
                  type="button"
                  disabled={activeStage === MENTOR_CAPABILITIES.length - 1}
                  onClick={() => setActiveStage(Math.min(MENTOR_CAPABILITIES.length - 1, activeStage + 1))}
                  className="stage-ctrl-btn"
                >
                  Next →
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
