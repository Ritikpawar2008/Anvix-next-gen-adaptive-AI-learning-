import React, { useState } from 'react';
import { ArrowDown, MessageSquare, Brain, Lightbulb, Eye, Code, CheckCircle, RefreshCcw } from 'lucide-react';

const TEACHING_STAGES = [
  {
    step: '01',
    name: 'ASK',
    tagline: 'Student inquiry or autonomous friction trigger',
    icon: MessageSquare,
    action: 'Learner types, speaks, or uploads a handwritten sketch',
    twinResponse:
      'ANVIX intercepts the raw query and captures not just words, but latency, hesitancy markers, and contextual intent.',
    visualSim: 'RAW QUERY: "Why does branch misprediction flush the entire CPU pipeline?"',
  },
  {
    step: '02',
    name: 'UNDERSTAND',
    tagline: 'Cognitive state & mental model gap mapping',
    icon: Brain,
    action: 'The Twin references your semantic knowledge graph',
    twinResponse:
      'Detects you already master basic pipelining (Fetch/Decode/Execute), but conflate superscalar speculation with out-of-order retirement.',
    visualSim: 'DIAGNOSTIC: Missing link identified at speculative register state rollback.',
  },
  {
    step: '03',
    name: 'EXPLAIN',
    tagline: 'Multi-layered Socratic conceptual deconstruction',
    icon: Lightbulb,
    action: 'Synthesizes an intuitive analogy rooted in your interests',
    twinResponse:
      'Explains using a physical assembly line metaphor before diving into silicon micro-architecture, avoiding cognitive overload.',
    visualSim: 'EXPLANATION: "Imagine a chef plating 10 dishes based on a guess of who sits next..."',
  },
  {
    step: '04',
    name: 'VISUALIZE',
    tagline: 'Real-time interactive 3D & schematic rendering',
    icon: Eye,
    action: 'Spins up an interactive simulation sandbox',
    twinResponse:
      'Renders an animated pipeline showing the Program Counter jumping, invalid instructions in flight, and the flush penalty clock cycles.',
    visualSim: 'SIMULATION RENDERED: Pipeline Depth = 14 stages; Penalty = 14 lost clock cycles.',
  },
  {
    step: '05',
    name: 'PRACTICE',
    tagline: 'Counter-factual challenge & edge-case scenario',
    icon: Code,
    action: 'Presents a targeted simulation challenge',
    twinResponse:
      'Asks: "If we replace the 2-bit saturating branch predictor with a gshare predictor, what happens to our tight loop penalty?"',
    visualSim: 'CHALLENGE: Write the predictor transition table for alternating T/NT sequence.',
  },
  {
    step: '06',
    name: 'EVALUATE',
    tagline: 'Multi-dimensional reasoning quality critique',
    icon: CheckCircle,
    action: 'Deep logical synthesis rather than binary scoring',
    twinResponse:
      'Evaluates your underlying deduction path. Points out subtle race conditions in your reasoning without punitive grading.',
    visualSim: 'CRITIQUE: "Your logic holds for branch target buffers, but ignores alias pollution in history tables."',
  },
  {
    step: '07',
    name: 'ADAPT',
    tagline: 'Dynamic Twin recalibration & spaced schedule',
    icon: RefreshCcw,
    action: 'Updates your cognitive twin neural weights',
    twinResponse:
      'Updates your CPU Mastery index to 84%. Dynamically schedules a 90-second micro-scenario for Thursday morning to solidify long-term retention.',
    visualSim: 'RETENTION SCHEDULED: Next targeted prompt in 48 hours. Mastery +12%.',
  },
];

export default function SectionHowItTeaches() {
  const [activeStage, setActiveStage] = useState(0);

  return (
    <section className="section-how-teaches" id="how-it-teaches">
      <div className="section-inner">
        {/* Editorial Subheader */}
        <div className="section-meta-header">
          <div className="meta-tag">
            <span className="meta-index">SECTION 03</span>
            <span className="meta-bar">/</span>
            <span className="meta-title">THE PEDAGOGICAL PIPELINE</span>
          </div>
          <div className="meta-date">SOCRATIC METHOD v2.4</div>
        </div>

        <div className="how-headline-block">
          <h2 className="editorial-huge-title">
            Not just an AI that answers.<br />
            <span className="highlight-text-editorial">An AI that teaches.</span>
          </h2>
          <p className="editorial-lead-para">
            Standard AI terminates at answering the prompt. ANVIX initiates a 7-stage
            pedagogical protocol that guides you from superficial recall to impenetrable
            intuition.
          </p>
        </div>

        {/* 7-Stage Flow Stepper & Interactive Stage Panel */}
        <div className="pedagogical-pipeline-wrapper">
          {/* Stage Buttons Rail */}
          <div className="stages-nav-rail">
            {TEACHING_STAGES.map((item, idx) => {
              const Icon = item.icon;
              const isActive = activeStage === idx;
              return (
                <button
                  key={idx}
                  type="button"
                  className={`stage-nav-item ${isActive ? 'is-active' : ''}`}
                  onClick={() => setActiveStage(idx)}
                >
                  <div className="stage-nav-meta">
                    <span className="stage-num">{item.step}</span>
                    <Icon size={15} className="stage-icon" />
                  </div>
                  <div className="stage-nav-name">{item.name}</div>
                  {idx < TEACHING_STAGES.length - 1 && (
                    <div className="stage-nav-connector">
                      <ArrowDown size={13} className="stage-down-arrow" />
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Active Stage Deep Dive Display */}
          <div className="stage-deep-panel">
            <div className="stage-panel-header">
              <div className="stage-badge">
                <span className="stage-badge-indicator" />
                <span>PHASE {TEACHING_STAGES[activeStage].step} OF 07</span>
              </div>
              <div className="stage-header-id">ANVIX PEDAGOGY PROTOCOL</div>
            </div>

            <div className="stage-panel-body">
              <div className="stage-title-wrap">
                <h3 className="stage-active-name">{TEACHING_STAGES[activeStage].name}</h3>
                <p className="stage-active-tagline">{TEACHING_STAGES[activeStage].tagline}</p>
              </div>

              <div className="stage-detail-grid">
                <div className="stage-detail-card">
                  <span className="detail-k">PROTOCOL ACTION</span>
                  <p className="detail-v">{TEACHING_STAGES[activeStage].action}</p>
                </div>
                <div className="stage-detail-card">
                  <span className="detail-k">COGNITIVE TWIN BEHAVIOR</span>
                  <p className="detail-v">{TEACHING_STAGES[activeStage].twinResponse}</p>
                </div>
              </div>

              {/* Simulated Live System Output Terminal */}
              <div className="stage-terminal-sim">
                <div className="terminal-bar">
                  <div className="terminal-dots">
                    <span className="dot dot-r" />
                    <span className="dot dot-y" />
                    <span className="dot dot-g" />
                  </div>
                  <span className="terminal-title">ANVIX_COGNITIVE_RUNNER :: EXECUTION TRACE</span>
                  <span className="terminal-status">LIVE</span>
                </div>
                <div className="terminal-code">
                  <span className="code-prefix">&gt;</span> {TEACHING_STAGES[activeStage].visualSim}
                </div>
              </div>

              {/* Navigation controls */}
              <div className="stage-panel-footer">
                <button
                  type="button"
                  disabled={activeStage === 0}
                  onClick={() => setActiveStage(Math.max(0, activeStage - 1))}
                  className="stage-ctrl-btn"
                >
                  ← Previous Stage
                </button>
                <div className="stage-counter">
                  {activeStage + 1} / {TEACHING_STAGES.length}
                </div>
                <button
                  type="button"
                  disabled={activeStage === TEACHING_STAGES.length - 1}
                  onClick={() => setActiveStage(Math.min(TEACHING_STAGES.length - 1, activeStage + 1))}
                  className="stage-ctrl-btn"
                >
                  Next Stage →
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
