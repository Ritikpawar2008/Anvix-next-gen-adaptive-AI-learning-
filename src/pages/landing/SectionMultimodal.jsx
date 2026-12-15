import React, { useState } from 'react';
import { Type, Mic, PenTool, GitBranch, Box, PlayCircle, ArrowRight } from 'lucide-react';

const MODALITIES = [
  {
    id: 'text',
    name: 'TEXT',
    icon: Type,
    badge: 'SYNTATIC DEDUCTION',
    title: 'Precise Mathematical & Algorithmic Rigor',
    desc: 'Dense notation, algorithmic pseudocode, and dialectic philosophical arguments rendered with typographical perfection.',
    preview: {
      type: 'code',
      content: `def gradient_descent(theta, alpha, m):\n    gradient = (1/m) * X.T @ (X @ theta - y)\n    theta = theta - alpha * gradient\n    return theta  # Converges to global minima`,
      note: 'Formal mathematical formulation with asymptotic complexity',
    },
  },
  {
    id: 'voice',
    name: 'VOICE',
    icon: Mic,
    badge: 'SOCRATIC INTONATION',
    title: 'Adaptive Audio Dialogue with Conversational Cadence',
    desc: 'Low-latency natural audio with vocal inflection. Listens to your pauses, responds without interrupting your train of thought.',
    preview: {
      type: 'audio',
      waveform: [35, 60, 20, 80, 95, 45, 70, 30, 85, 100, 60, 40, 75, 90, 50, 65, 80, 40, 25, 60],
      transcript: '“Notice how the gradient vector points in the direction of steepest ascent... so subtracting it forces us downhill.”',
      note: 'Realtime speech synthesis with dynamic pauses and emphasis',
    },
  },
  {
    id: 'notes',
    name: 'HANDWRITTEN NOTES',
    icon: PenTool,
    badge: 'SPATIAL OCR',
    title: 'Analog Ink to Intelligent Interactive Systems',
    desc: 'Photograph your handwritten margins or tablet sketches. ANVIX compiles ink strokes into living computational objects.',
    preview: {
      type: 'notes',
      ink: '∫ [ ∇ × E ] · dA = - ∂/∂t ∬ B · dA',
      detected: 'STOKES THEOREM EXTENSION DETECTED :: CONVERTED TO INTERACTIVE FLUX SURFACE',
      note: 'Preserves your original intuition while validating steps',
    },
  },
  {
    id: 'diagram',
    name: 'DIAGRAM',
    icon: GitBranch,
    badge: 'DYNAMIC TOPOLOGY',
    title: 'Relational Mind-Maps & State Machine Graphs',
    desc: 'Causal flowcharts and architecture diagrams that update dynamically as your comprehension expands.',
    preview: {
      type: 'diagram',
      nodes: ['Loss Surface L(θ)', 'Negative Gradient -∇L', 'Param Step Δθ', 'Convergence Criteria'],
      note: 'Topological state progression with dependency edges',
    },
  },
  {
    id: '3d',
    name: '3D',
    icon: Box,
    badge: 'VOLUMETRIC SPATIAL',
    title: 'Interactive 3D Geometric Projections',
    desc: 'Rotate, orbit, and cross-section complex mathematical manifolds, molecular orbitals, and crystal lattices in true 3D space.',
    preview: {
      type: 'spatial',
      shape: 'HYPERBOLIC PARABOLOID :: SADDLE POINT GEOMETRY',
      coord: 'z = x² - y² | Hessian Det < 0',
      note: 'Full interactive 6-DOF spatial rotation',
    },
  },
  {
    id: 'simulation',
    name: 'SIMULATION',
    icon: PlayCircle,
    badge: 'KINETIC LAB',
    title: 'Parametric Sandboxes & Stress Testing',
    desc: 'Tweak physical constants, learning rates, or memory buffer sizes to witness real-time system failure and stabilization.',
    preview: {
      type: 'sim',
      params: 'Learning Rate = 0.08 | Momentum = 0.9 | Batch Size = 64',
      status: 'CONVERGING TO SADDLE POINT -> ESCAPE VECTOR TRIGGERED',
      note: 'Interactive parameter manipulation with zero latency',
    },
  },
];

export default function SectionMultimodal() {
  const [activeModality, setActiveModality] = useState(MODALITIES[0]);

  return (
    <section className="section-multimodal" id="multimodal">
      <div className="section-inner">
        {/* Editorial Subheader */}
        <div className="section-meta-header">
          <div className="meta-tag">
            <span className="meta-index">SECTION 06</span>
            <span className="meta-bar">/</span>
            <span className="meta-title">COGNITIVE MULTIMODALITY</span>
          </div>
          <div className="meta-date">6 INTEGRATED MEDIUMS</div>
        </div>

        <div className="multimodal-hero-header">
          <h2 className="editorial-huge-title">
            Knowledge has more than<br />
            <span className="highlight-text-editorial">one language.</span>
          </h2>
          <p className="editorial-lead-para">
            Human cognition does not exist purely in strings of text. ANVIX shifts
            seamlessly between voice, handwritten scribbles, state diagrams, 3D manifolds,
            and interactive kinetic simulations.
          </p>
        </div>

        {/* Horizontal Ribbon Navigation */}
        <div className="modalities-horizontal-rail">
          {MODALITIES.map((mod, idx) => {
            const Icon = mod.icon;
            const isSelected = activeModality.id === mod.id;
            return (
              <React.Fragment key={mod.id}>
                <button
                  type="button"
                  className={`modality-tab-chip ${isSelected ? 'is-selected' : ''}`}
                  onClick={() => setActiveModality(mod)}
                >
                  <Icon size={16} className="modality-chip-icon" />
                  <span className="modality-chip-name">{mod.name}</span>
                </button>
                {idx < MODALITIES.length - 1 && (
                  <span className="modality-rail-arrow">→</span>
                )}
              </React.Fragment>
            );
          })}
        </div>

        {/* Active Modality Showcase Terminal */}
        <div className="modality-stage-card">
          <div className="modality-stage-header">
            <div className="modality-stage-badge">
              <span className="badge-dot" />
              <span>ACTIVE MODALITY: {activeModality.name}</span>
            </div>
            <div className="modality-stage-meta">{activeModality.badge}</div>
          </div>

          <div className="modality-stage-content">
            <div className="stage-left-info">
              <h3 className="stage-info-title">{activeModality.title}</h3>
              <p className="stage-info-desc">{activeModality.desc}</p>
              <div className="stage-info-hint">
                <span className="hint-label">COGNITIVE SYNERGY:</span>
                <span className="hint-text">{activeModality.preview.note}</span>
              </div>
            </div>

            {/* Right Preview Interactive Sandbox */}
            <div className="stage-right-preview">
              {activeModality.preview.type === 'code' && (
                <div className="preview-code-block">
                  <div className="code-header">
                    <span className="code-title">GRADIENT_FLOW.PY</span>
                    <span className="code-lang">PYTHON 3.12</span>
                  </div>
                  <pre className="code-pre">{activeModality.preview.content}</pre>
                </div>
              )}

              {activeModality.preview.type === 'audio' && (
                <div className="preview-audio-block">
                  <div className="audio-wave-visualizer">
                    {activeModality.preview.waveform.map((h, i) => (
                      <div
                        key={i}
                        className="wave-bar"
                        style={{ height: `${h}%`, animationDelay: `${i * 0.05}s` }}
                      />
                    ))}
                  </div>
                  <div className="audio-quote">{activeModality.preview.transcript}</div>
                  <div className="audio-status">
                    <span className="audio-live-dot" />
                    <span>SYNTHESIZING NATURAL CADENCE (16ms LATENCY)</span>
                  </div>
                </div>
              )}

              {activeModality.preview.type === 'notes' && (
                <div className="preview-notes-block">
                  <div className="notes-paper">
                    <div className="handwriting-sample">{activeModality.preview.ink}</div>
                  </div>
                  <div className="ocr-translation-badge">
                    <code>&gt; {activeModality.preview.detected}</code>
                  </div>
                </div>
              )}

              {activeModality.preview.type === 'diagram' && (
                <div className="preview-diagram-block">
                  <div className="diagram-flow-nodes">
                    {activeModality.preview.nodes.map((n, i) => (
                      <div key={i} className="diagram-node">
                        <span className="node-step">0{i + 1}</span>
                        <span className="node-text">{n}</span>
                        {i < activeModality.preview.nodes.length - 1 && (
                          <span className="node-link-arrow">↓</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeModality.preview.type === 'spatial' && (
                <div className="preview-spatial-block">
                  <div className="spatial-wireframe-cube">
                    <div className="wireframe-face front" />
                    <div className="wireframe-face back" />
                    <div className="wireframe-face left" />
                    <div className="wireframe-face right" />
                  </div>
                  <div className="spatial-label">{activeModality.preview.shape}</div>
                  <code className="spatial-equation">{activeModality.preview.coord}</code>
                </div>
              )}

              {activeModality.preview.type === 'sim' && (
                <div className="preview-sim-block">
                  <div className="sim-sliders-preview">
                    <div className="sim-spec-row">
                      <span className="sim-k">SIMULATION PARAMETERS</span>
                      <code className="sim-v">{activeModality.preview.params}</code>
                    </div>
                    <div className="sim-status-banner">
                      <code>&gt; {activeModality.preview.status}</code>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
