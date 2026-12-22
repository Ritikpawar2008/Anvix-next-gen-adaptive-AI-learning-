import { useState } from 'react';
import { CheckCircle, CalendarCheck, Activity, Award, RefreshCw } from 'lucide-react';

const PRACTICE_STAGES = [
  {
    step: 'Step 01',
    title: 'Assessments',
    tag: 'CHECK UNDERSTANDING',
    icon: CheckCircle,
    color: '#38bdf8',
    summary: 'Structured assessments test concepts you have studied with submission validation and review history.',
    twinAction:
      'Responses are evaluated with item-level feedback and scores saved to your history so you can review missed ideas later.',
    statusLabel: 'Evaluated & Saved',
  },
  {
    step: 'Step 02',
    title: 'Weekly Tests',
    tag: 'REGULAR CHECKPOINTS',
    icon: CalendarCheck,
    color: '#facc15',
    summary: 'Periodic tests help revisit material over time rather than leaving revision until the night before an exam.',
    twinAction:
      'Results add ongoing evidence to your Dashboard and highlight topics that still need follow-up attention.',
    statusLabel: 'Scheduled Progress',
  },
  {
    step: 'Step 03',
    title: 'Real-World Simulations',
    tag: 'SCENARIO PRACTICE',
    icon: Activity,
    color: '#c084fc',
    summary: 'System-generated scenarios let you practise applying decisions to realistic problems and constraints.',
    twinAction:
      'Move beyond memorizing definitions by working through practical trade-offs and reflecting on feedback.',
    statusLabel: 'Scenario-Based',
  },
  {
    step: 'Step 04',
    title: 'Challenge Lab',
    tag: 'STRETCH PROBLEMS',
    icon: Award,
    color: '#4ade80',
    summary: 'Tackle deeper challenges to push reasoning once the fundamentals feel comfortable.',
    twinAction:
      'Performance evaluation captures where your explanation is solid and where extra practice can strengthen it.',
    statusLabel: 'Applied Reasoning',
  },
  {
    step: 'Step 05',
    title: 'Learning Twin Feedback',
    tag: 'CLOSED LOOP',
    icon: RefreshCw,
    color: '#f87171',
    summary: 'Practice results feed back into your Learning Twin and Dashboard to inform future focus areas.',
    twinAction:
      'Attention items and topic progress update from recorded practice submissions so your next session starts with better context.',
    statusLabel: 'Synced to Profile',
  },
];

export default function SectionAdaptiveTimeline() {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const selected = PRACTICE_STAGES[selectedIdx];

  return (
    <section className="section-adaptive" id="adaptive">
      <div className="section-inner">
        {/* Editorial Subheader */}
        <div className="section-meta-header">
          <div className="meta-tag">
            <span className="meta-index">SECTION 08</span>
            <span className="meta-bar">/</span>
            <span className="meta-title">PRACTICE LAB</span>
          </div>
          <div className="meta-date">PRACTICE, APPLY &amp; IMPROVE</div>
        </div>

        <div className="adaptive-hero-header">
          <h2 className="editorial-huge-title">
            Practice, apply,<br />
            and improve with<br />
            <span className="highlight-text-editorial">meaningful feedback.</span>
          </h2>
          <p className="editorial-lead-para">
            Practice Lab connects assessments, weekly tests, system-generated real-world
            simulations, Challenge Lab, and performance evaluation directly back to your
            Learning Twin so practice shapes what you revise next.
          </p>
        </div>

        {/* 5-Stage Practice Lab Track */}
        <div className="adaptive-timeline-grid">
          {PRACTICE_STAGES.map((item, idx) => {
            const Icon = item.icon;
            const isSelected = selectedIdx === idx;
            return (
              <div
                key={item.step}
                className={`timeline-col-card ${isSelected ? 'is-selected' : ''}`}
                onClick={() => setSelectedIdx(idx)}
              >
                <div className="timeline-day-header">
                  <span className="day-name">{item.step}</span>
                  <span className="day-tag" style={{ color: item.color }}>
                    {item.tag}
                  </span>
                </div>

                <div className="timeline-day-body">
                  <div className="timeline-icon-wrap" style={{ borderColor: item.color }}>
                    <Icon size={18} color={item.color} />
                  </div>
                  <h3 className="timeline-card-title">{item.title}</h3>
                  <p className="timeline-card-summary">{item.summary}</p>
                </div>

                <div className="timeline-day-footer">
                  <div className="timeline-metric-row">
                    <span className="metric-k">MODE:</span>
                    <span className="metric-v" style={{ color: item.color }}>
                      {item.statusLabel}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Deep Dive on Selected Practice Lab Stage */}
        <div className="adaptive-deep-dive">
          <div className="dive-header">
            <div className="dive-badge">
              <span className="dive-dot" />
              <span>PRACTICE LAB → LEARNING TWIN LOOP</span>
            </div>
            <span className="dive-day-meta">
              {selected.step.toUpperCase()} // {selected.tag}
            </span>
          </div>

          <div className="dive-body">
            <div className="dive-main-info">
              <h3 className="dive-title">{selected.title}</h3>
              <p className="dive-action-text">{selected.twinAction}</p>
            </div>

            <div className="dive-retention-graph">
              <div className="graph-label-row">
                <span className="graph-title">CONCEPTUAL REINFORCEMENT LOOP (ILLUSTRATIVE)</span>
                <span className="graph-legend">
                  <span className="legend-anvix">■ PRACTICE &amp; REVIEW</span>
                  <span className="legend-standard">■ ONE-TIME STUDY</span>
                </span>
              </div>

              <div className="retention-svg-wrap">
                <svg viewBox="0 0 600 120" className="retention-chart-svg" preserveAspectRatio="none" aria-label="Illustrative diagram comparing repeated practice and review with one-time study">
                  <line x1="0" y1="30" x2="600" y2="30" stroke="rgba(23,23,23,0.06)" strokeDasharray="4 4" />
                  <line x1="0" y1="70" x2="600" y2="70" stroke="rgba(23,23,23,0.06)" strokeDasharray="4 4" />

                  <path
                    d="M 20 20 Q 150 90, 580 105"
                    fill="none"
                    stroke="#94A3B8"
                    strokeWidth="2"
                    strokeDasharray="6 4"
                  />

                  <path
                    d="M 20 20 L 140 45 L 145 25 L 280 40 L 285 18 L 420 28 L 425 15 L 580 18"
                    fill="none"
                    stroke="#050505"
                    strokeWidth="2.5"
                  />

                  <circle cx="20" cy="20" r="4" fill="#050505" />
                  <circle cx="145" cy="25" r="4" fill="#facc15" />
                  <circle cx="285" cy="18" r="4" fill="#c084fc" />
                  <circle cx="425" cy="15" r="4" fill="#4ade80" />
                  <circle cx="580" cy="18" r="4" fill="#f87171" />
                </svg>
              </div>

              <div className="graph-days-labels">
                <span>ASSESS</span>
                <span>WEEKLY TEST</span>
                <span>SIMULATE</span>
                <span>CHALLENGE</span>
                <span>TWIN SYNC</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
