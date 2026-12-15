import React, { useState, useEffect } from 'react';
import { Brain, Cpu, Database, Zap, ShieldCheck, Target, Activity, RefreshCw } from 'lucide-react';

const COGNITIVE_VECTORS = [
  {
    id: 'memory',
    label: 'Memory',
    metric: '92.4%',
    desc: 'Deep associative recall graph mapping concept durability across time',
    detail: 'Consolidates short-term working memory into semantic permanence through non-intrusive retrieval cues.',
    x: 20,
    y: 25,
    icon: Database,
    color: '#38bdf8',
  },
  {
    id: 'weak-areas',
    label: 'Weak Areas',
    metric: '3 Isolated',
    desc: 'Granular diagnosis of prerequisite gaps down to sub-atomic concept primitives',
    detail: 'Isolates hidden friction points: e.g. struggles with Fourier inversion stems from complex plane trigonometry.',
    x: 80,
    y: 22,
    icon: Target,
    color: '#f87171',
  },
  {
    id: 'learning-speed',
    label: 'Learning Speed',
    metric: '2.4x Velocity',
    desc: 'Dynamic pacing that decelerates at friction and accelerates through mastery',
    detail: 'Never bogs you down on concepts you grasp instinctively; expands time precisely when intuition falters.',
    x: 15,
    y: 72,
    icon: Zap,
    color: '#facc15',
  },
  {
    id: 'confidence',
    label: 'Confidence',
    metric: '94% Calibrated',
    desc: 'Evaluates certainty vs accuracy to eliminate false illusions of competence',
    detail: 'Distinguishes between "I know this" and "I recognize this in multiple-choice". Builds genuine conviction.',
    x: 85,
    y: 70,
    icon: ShieldCheck,
    color: '#4ade80',
  },
  {
    id: 'retention',
    label: 'Retention',
    metric: '89.6% at 30d',
    desc: 'Predictive neuro-spaced reinforcement calculated on cognitive half-life',
    detail: 'Triggers active micro-simulations exactly 1 hour before memory entropy triggers neural pruning.',
    x: 32,
    y: 90,
    icon: RefreshCw,
    color: '#38bdf8',
  },
  {
    id: 'progress',
    label: 'Progress',
    metric: 'Tier 5 Synthesis',
    desc: 'Bloom taxonomy ascension from rote recall to creative algorithmic creation',
    detail: 'Tracks depth of reasoning: moving from syntax to execution, architecture, and system-level design.',
    x: 68,
    y: 90,
    icon: Activity,
    color: '#c084fc',
  },
];

export default function SectionDigitalTwin() {
  const [activeVector, setActiveVector] = useState(COGNITIVE_VECTORS[0]);
  const [pulseDegree, setPulseDegree] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setPulseDegree((prev) => (prev + 1) % 360);
    }, 50);
    return () => clearInterval(interval);
  }, []);

  return (
    <section className="section-digital-twin dark-section" id="digital-twin">
      <div className="section-inner">
        {/* Editorial Subheader */}
        <div className="section-meta-header dark-meta">
          <div className="meta-tag">
            <span className="meta-index">SECTION 02</span>
            <span className="meta-bar">/</span>
            <span className="meta-title">THE BIG IDEA — SYNTHETIC COGNITIVE EMULATION</span>
          </div>
          <div className="meta-date">ANVIX CORE ENGINE v2.4</div>
        </div>

        {/* Big Headline */}
        <div className="twin-headline-block">
          <h2 className="twin-headline">
            What if your AI<br />
            could understand<br />
            <span className="twin-accent-text">HOW you learn?</span>
          </h2>
          <p className="twin-subtext">
            Meet the <strong>ANVIX LEARNING TWIN</strong>. It is not an LLM persona.
            It is a deterministic mathematical simulation of your mind’s cognitive state,
            calibrating in real time with every prompt, pause, solution, and hesitation.
          </p>
        </div>

        {/* The Digital Twin Interactive Constellation */}
        <div className="twin-interactive-stage">
          {/* Core Central Brain Matrix */}
          <div className="twin-constellation-container">
            <svg className="twin-svg-connections" viewBox="0 0 1000 600" preserveAspectRatio="xMidYMid meet">
              <defs>
                <radialGradient id="coreGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.4" />
                  <stop offset="60%" stopColor="#38bdf8" stopOpacity="0.08" />
                  <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
                </radialGradient>
                <linearGradient id="lineGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="rgba(255,255,255,0.08)" />
                  <stop offset="50%" stopColor="rgba(56, 189, 248, 0.4)" />
                  <stop offset="100%" stopColor="rgba(255,255,255,0.08)" />
                </linearGradient>
              </defs>

              {/* Orbiting concentric geometry */}
              <circle cx="500" cy="300" r="160" className="twin-geom-circle" />
              <circle cx="500" cy="300" r="240" className="twin-geom-circle-dashed" />
              <circle cx="500" cy="300" r="280" className="twin-geom-circle-faint" />

              {/* Dynamic connecting lines from center to nodes */}
              {COGNITIVE_VECTORS.map((vec, i) => {
                const targetX = (vec.x / 100) * 1000;
                const targetY = (vec.y / 100) * 600;
                const isSelected = activeVector.id === vec.id;
                return (
                  <g key={vec.id}>
                    <line
                      x1="500"
                      y1="300"
                      x2={targetX}
                      y2={targetY}
                      className={`twin-ray-line ${isSelected ? 'is-selected' : ''}`}
                    />
                    {/* Animated data particle travelling along the ray */}
                    <circle
                      r={isSelected ? 3.5 : 2}
                      fill={isSelected ? '#38bdf8' : 'rgba(255,255,255,0.4)'}
                    >
                      <animateMotion
                        path={`M 500 300 L ${targetX} ${targetY}`}
                        dur={isSelected ? '1.4s' : '3s'}
                        repeatCount="indefinite"
                      />
                    </circle>
                  </g>
                );
              })}

              {/* Core Glow Center */}
              <circle cx="500" cy="300" r="120" fill="url(#coreGlow)" />
            </svg>

            {/* Central Hologram Core Element */}
            <div className="twin-center-hub">
              <div
                className="twin-hub-inner"
                style={{
                  transform: `rotate(${pulseDegree * 0.25}deg)`,
                }}
              >
                <div className="hub-ring ring-1" />
                <div className="hub-ring ring-2" />
                <div className="hub-ring ring-3" />
              </div>
              <div className="hub-core-label">
                <Brain size={28} className="hub-brain-icon" />
                <span className="hub-title">LEARNING TWIN</span>
                <span className="hub-status">SYNAPSE ACTIVE</span>
              </div>
            </div>

            {/* Orbiting Vector Nodes */}
            <div className="twin-nodes-overlay">
              {COGNITIVE_VECTORS.map((vec) => {
                const isSelected = activeVector.id === vec.id;
                const Icon = vec.icon;
                return (
                  <button
                    key={vec.id}
                    type="button"
                    className={`twin-node-btn ${isSelected ? 'is-active' : ''}`}
                    style={{
                      left: `${vec.x}%`,
                      top: `${vec.y}%`,
                    }}
                    onClick={() => setActiveVector(vec)}
                    onMouseEnter={() => setActiveVector(vec)}
                  >
                    <div className="node-icon-wrapper" style={{ borderColor: isSelected ? vec.color : undefined }}>
                      <Icon size={16} color={isSelected ? vec.color : '#94A3B8'} />
                    </div>
                    <div className="node-meta-box">
                      <span className="node-name">{vec.label}</span>
                      <span className="node-metric" style={{ color: vec.color }}>{vec.metric}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Cognitive Vector Deep Telemetry Card */}
          <div className="twin-detail-telemetry">
            <div className="telemetry-card-header">
              <div className="telemetry-badge">
                <span className="telemetry-indicator" style={{ backgroundColor: activeVector.color }} />
                <span>COGNITIVE VECTOR CALIBRATION</span>
              </div>
              <span className="telemetry-index">ID: // {activeVector.id.toUpperCase()}</span>
            </div>

            <div className="telemetry-body">
              <div className="telemetry-main-row">
                <div>
                  <h3 className="telemetry-title">{activeVector.label}</h3>
                  <div className="telemetry-sub">{activeVector.desc}</div>
                </div>
                <div className="telemetry-val-large" style={{ color: activeVector.color }}>
                  {activeVector.metric}
                </div>
              </div>

              <p className="telemetry-explanation">{activeVector.detail}</p>

              <div className="telemetry-specs-grid">
                <div className="spec-cell">
                  <span className="spec-k">ADAPTIVE REFRESH</span>
                  <span className="spec-v">Continuous (Realtime)</span>
                </div>
                <div className="spec-cell">
                  <span className="spec-k">NEURAL FIDELITY</span>
                  <span className="spec-v">99.94% Precision</span>
                </div>
                <div className="spec-cell">
                  <span className="spec-k">INTERVENTION MODEL</span>
                  <span className="spec-v">Proactive Socratic</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
