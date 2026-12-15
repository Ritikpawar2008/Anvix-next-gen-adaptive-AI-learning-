import React, { useState } from 'react';
import { Brain, FileText, Play, Layers, CheckSquare, ArrowUpRight } from 'lucide-react';

const ENGINES = [
  {
    num: '01',
    title: 'LEARNING TWIN',
    tagline: 'Learns how you learn.',
    summary:
      'A personal neurological digital twin that maps your comprehension velocity, concept decay curves, and prerequisite dependencies across every discipline.',
    specs: ['Real-time cognitive telemetry', 'Prerequisite gap auto-isolation', 'Subconscious decay tracking'],
    schematic: 'TWIN_STATE { decay_rate: 0.041, retention_half_life: 14.2d, cognitive_load: 42% }',
    icon: Brain,
  },
  {
    num: '02',
    title: 'SMART NOTES',
    tagline: 'Turn handwritten knowledge into intelligent study material.',
    summary:
      'Drop photographed scribbles, tablet sketches, or messy whiteboard equations. ANVIX reconstructs them into interactive vector diagrams, verified proofs, and dynamic flash simulations.',
    specs: ['Handwritten LaTeX synthesis', 'Dynamic OCR vectorization', 'Auto-generated counter-proofs'],
    schematic: 'OCR_SYNTHESIS: \\oint E \\cdot dl = -d\\Phi_B / dt -> VECTOR GRAPH COMPILED',
    icon: FileText,
  },
  {
    num: '03',
    title: 'SCENARIO & SIMULATION',
    tagline: "Don't just answer. Prove you understand.",
    summary:
      'Escape the passivity of multiple-choice tests. Step into live simulated environments where you control variables, break physical laws, debug memory leaks, and stress-test systems.',
    specs: ['Physics & silicon sandboxes', 'Edge-case stress testing', 'Failure-mode feedback loops'],
    schematic: 'SIM_ENV: KERNEL_PANIC_INJECTED -> USER_REASONING_RECOVERY_ENGAGED',
    icon: Play,
  },
  {
    num: '04',
    title: 'VISUAL AI & 3D',
    tagline: "See what you're learning.",
    summary:
      'Instant spatial representations of abstract mathematics, quantum mechanics, organic molecules, and distributed cloud topologies. Rotate, slice, and interact with complex geometries.',
    specs: ['Spatial 3D geometric projections', 'Volumetric tensor visualizer', 'Wavefunction collapse rendering'],
    schematic: '3D_TOPOLOGY: RIEMANNIAN_MANIFOLD { curvature: +0.72, geodesics: 128 }',
    icon: Layers,
  },
  {
    num: '05',
    title: 'LOGIC & ANSWER EVALUATOR',
    tagline: 'Understand the quality of your reasoning.',
    summary:
      'ANVIX scores the logical architecture of your response, identifying hidden assumptions, fallacious inferences, and semantic ambiguities before validating the conclusion.',
    specs: ['Deductive validity parsing', 'Hidden bias identification', 'Mathematical proof step verification'],
    schematic: 'LOGIC_GRAPH: PREMISE_1 [VALID] -> STEP_2 [LEAP DETECTED] -> CONCLUSION',
    icon: CheckSquare,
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
            <span className="meta-index">SECTION 04</span>
            <span className="meta-bar">/</span>
            <span className="meta-title">MODULAR ARCHITECTURE</span>
          </div>
          <div className="meta-date">5 INTELLIGENT ENGINES</div>
        </div>

        <div className="engines-hero-title-row">
          <h2 className="editorial-huge-title">
            Five engines.<br />
            <span className="highlight-text-editorial">One unified intelligence.</span>
          </h2>
          <p className="editorial-lead-para">
            Traditional platforms patch together disconnected tools. ANVIX operates
            five specialized cognitive engines working in seamless synchrony.
          </p>
        </div>

        {/* 5 Editorial Cards with thin borders and expansion effects */}
        <div className="engines-accordion-grid">
          {ENGINES.map((engine, idx) => {
            const Icon = engine.icon;
            const isHovered = activeEngine === idx;
            return (
              <div
                key={idx}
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
                  <div className="engine-card-tagline">“{engine.tagline}”</div>
                  <p className="engine-card-summary">{engine.summary}</p>

                  {/* Expanded Blueprint Schematic */}
                  <div className="engine-schematic-drawer">
                    <div className="schematic-specs-list">
                      {engine.specs.map((spec, sIdx) => (
                        <div key={sIdx} className="spec-row">
                          <span className="spec-bullet">■</span>
                          <span className="spec-text">{spec}</span>
                        </div>
                      ))}
                    </div>

                    <div className="schematic-code-box">
                      <span className="schematic-label">INTERNAL TELEMETRY:</span>
                      <code>{engine.schematic}</code>
                    </div>
                  </div>
                </div>

                <div className="engine-card-footer">
                  <span className="engine-status-text">ACTIVE COGNITIVE SUBSYSTEM</span>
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
