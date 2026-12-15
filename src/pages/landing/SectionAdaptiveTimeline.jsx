import React, { useState } from 'react';
import { Calendar, CheckCircle, AlertTriangle, RefreshCw, Award, Activity } from 'lucide-react';

const TIMELINE_DAYS = [
  {
    day: 'Monday',
    title: 'Learn CPU Architecture',
    status: 'COMPLETED',
    tag: 'INITIAL INGESTION',
    icon: CheckCircle,
    color: '#38bdf8',
    summary: 'Student covers basic CPU cycle: Fetch, Decode, Execute, Store, and pipelined execution.',
    twinAction: 'ANVIX establishes baseline cognitive parameters. Time spent: 42 mins. Initial quiz score: 82%.',
    retentionVal: '100% Ingestion',
  },
  {
    day: 'Tuesday',
    title: 'Weakness Detected',
    status: 'DIAGNOSED',
    tag: 'FRICTION ISOLATION',
    icon: AlertTriangle,
    color: '#f87171',
    summary: 'During practice, student hesitates for 14.8 seconds on Branch Delay Slots and flushes.',
    twinAction: 'Twin isolates exact root cause: student assumes pipeline flushes invalidate register values.',
    retentionVal: '72% Normal Decay',
  },
  {
    day: 'Wednesday',
    title: 'Targeted Revision',
    status: 'INTERVENED',
    tag: 'SOCRATIC REPAIR',
    icon: RefreshCw,
    color: '#facc15',
    summary: 'Instead of re-reading the entire chapter, student receives a custom 4-minute interactive challenge.',
    twinAction: 'ANVIX launches interactive silicon pipeline debugger focusing strictly on register state recovery.',
    retentionVal: '92% Boosted',
  },
  {
    day: 'Thursday',
    title: 'Scenario Stress Test',
    status: 'TESTED',
    tag: 'SYNTHESIS VERIFICATION',
    icon: Activity,
    color: '#c084fc',
    summary: 'Real-world simulation: resolve speculative branch mispredictions in high-frequency trading kernel.',
    twinAction: 'Student achieves 100% deduction accuracy. Logic evaluator validates zero conceptual leaks.',
    retentionVal: '95% Consolidated',
  },
  {
    day: 'Friday',
    title: 'Mastery & Permanent Retention',
    status: 'MASTERY ACHIEVED',
    tag: 'LONG-TERM SYNAPSE',
    icon: Award,
    color: '#4ade80',
    summary: 'Concept is committed to long-term memory graph. Spaced repetition interval set to 30 days.',
    twinAction: 'Cognitive Twin updates CPU Mastery from 40% -> 96%. System unlocks Advanced Out-of-Order Execution.',
    retentionVal: '96% Persistent',
  },
];

export default function SectionAdaptiveTimeline() {
  const [selectedDay, setSelectedDay] = useState(1); // Default Tuesday to show the friction detection

  return (
    <section className="section-adaptive" id="adaptive">
      <div className="section-inner">
        {/* Editorial Subheader */}
        <div className="section-meta-header">
          <div className="meta-tag">
            <span className="meta-index">SECTION 07</span>
            <span className="meta-bar">/</span>
            <span className="meta-title">DYNAMIC TRAJECTORY</span>
          </div>
          <div className="meta-date">ADAPTIVE TIMELINE PROTOCOL</div>
        </div>

        <div className="adaptive-hero-header">
          <h2 className="editorial-huge-title">
            Your next lesson<br />
            should know what<br />
            <span className="highlight-text-editorial">you struggled with today.</span>
          </h2>
          <p className="editorial-lead-para">
            Traditional learning follows a rigid calendar. ANVIX recomputes your curriculum
            daily based on real-time neural decay, hesitation analysis, and targeted remediation.
          </p>
        </div>

        {/* 5-Day Horizontal Timeline Track */}
        <div className="adaptive-timeline-grid">
          {TIMELINE_DAYS.map((item, idx) => {
            const Icon = item.icon;
            const isSelected = selectedDay === idx;
            return (
              <div
                key={item.day}
                className={`timeline-col-card ${isSelected ? 'is-selected' : ''}`}
                onClick={() => setSelectedDay(idx)}
              >
                <div className="timeline-day-header">
                  <span className="day-name">{item.day}</span>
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
                    <span className="metric-k">RETENTION:</span>
                    <span className="metric-v" style={{ color: item.color }}>
                      {item.retentionVal}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Deep Dive on Selected Day */}
        <div className="adaptive-deep-dive">
          <div className="dive-header">
            <div className="dive-badge">
              <span className="dive-dot" />
              <span>COGNITIVE TWIN INTERVENTION TRACE</span>
            </div>
            <span className="dive-day-meta">
              {TIMELINE_DAYS[selectedDay].day.toUpperCase()} // REASONING AUDIT
            </span>
          </div>

          <div className="dive-body">
            <div className="dive-main-info">
              <h3 className="dive-title">{TIMELINE_DAYS[selectedDay].title}</h3>
              <p className="dive-action-text">{TIMELINE_DAYS[selectedDay].twinAction}</p>
            </div>

            {/* Retention Comparison Graph Graphic */}
            <div className="dive-retention-graph">
              <div className="graph-label-row">
                <span className="graph-title">RETENTION CURVE COMPARISON</span>
                <span className="graph-legend">
                  <span className="legend-anvix">■ ANVIX ADAPTIVE</span>
                  <span className="legend-standard">■ STANDARD FORGETTING</span>
                </span>
              </div>

              <div className="retention-svg-wrap">
                <svg viewBox="0 0 600 120" className="retention-chart-svg" preserveAspectRatio="none">
                  {/* Grid lines */}
                  <line x1="0" y1="30" x2="600" y2="30" stroke="rgba(23,23,23,0.06)" strokeDasharray="4 4" />
                  <line x1="0" y1="70" x2="600" y2="70" stroke="rgba(23,23,23,0.06)" strokeDasharray="4 4" />

                  {/* Standard decay curve (falls to 20%) */}
                  <path
                    d="M 20 20 Q 150 90, 580 105"
                    fill="none"
                    stroke="#94A3B8"
                    strokeWidth="2"
                    strokeDasharray="6 4"
                  />

                  {/* ANVIX Adaptive curve with reinforcement pulses */}
                  <path
                    d="M 20 20 L 140 45 L 145 25 L 280 40 L 285 18 L 420 28 L 425 15 L 580 18"
                    fill="none"
                    stroke="#050505"
                    strokeWidth="2.5"
                  />

                  {/* Day marker pulses */}
                  <circle cx="20" cy="20" r="4" fill="#050505" />
                  <circle cx="145" cy="25" r="4" fill="#f87171" />
                  <circle cx="285" cy="18" r="4" fill="#facc15" />
                  <circle cx="425" cy="15" r="4" fill="#c084fc" />
                  <circle cx="580" cy="18" r="4" fill="#4ade80" />
                </svg>
              </div>

              <div className="graph-days-labels">
                <span>MON</span>
                <span>TUE (FRICTION)</span>
                <span>WED (PULSE)</span>
                <span>THU (SIM)</span>
                <span>FRI (MASTERY)</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
