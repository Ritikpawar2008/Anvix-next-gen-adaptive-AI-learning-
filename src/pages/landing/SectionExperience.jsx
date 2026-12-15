import React, { useState, useEffect } from 'react';
import { Play, Pause, RotateCcw, Volume2, Eye, Cpu, Sliders, CheckCircle2, ChevronRight } from 'lucide-react';

const CPU_STAGES = [
  {
    key: 'FETCH',
    name: '01 / FETCH',
    sub: 'Instruction Acquisition',
    mentorQuote:
      'First, the Program Counter (PC) emits memory address 0x0040_1020 onto the address bus. System RAM latches the byte sequence and returns the raw machine code to the Instruction Register (IR).',
    activeComponents: ['PC', 'BUS', 'RAM', 'IR'],
    registerState: { PC: '0x0040_1024', IR: '0x05A2 (ADD R1, R2)', ALU: 'IDLE', ACC: '0x0000' },
    busActivity: 'RAM -> DATA BUS -> INSTRUCTION REGISTER',
  },
  {
    key: 'DECODE',
    name: '02 / DECODE',
    sub: 'Control Matrix Decomposition',
    mentorQuote:
      'The Control Unit breaks the binary word into operational semantics: Opcode 0x05 signals an ADD, while operands select general registers R1 and R2. Gate logic prepares ALU lines.',
    activeComponents: ['IR', 'CONTROL_UNIT', 'REGISTERS'],
    registerState: { PC: '0x0040_1024', IR: 'OP: ADD | R1, R2', ALU: 'PREPPED', ACC: '0x0000' },
    busActivity: 'CONTROL UNIT ENABLING ALU ADD MATRIX',
  },
  {
    key: 'EXECUTE',
    name: '03 / EXECUTE',
    sub: 'Silicon Arithmetic Transition',
    mentorQuote:
      'The Arithmetic Logic Unit (ALU) receives operands from R1 (42) and R2 (18). Full-adder transistors settle across propagation delay, computing binary sum 60.',
    activeComponents: ['REGISTERS', 'ALU'],
    registerState: { PC: '0x0040_1024', IR: 'OP: ADD', ALU: 'CALCULATING (42 + 18)', ACC: '60 (0x003C)' },
    busActivity: 'ALU COMPUTATION COMPLETE: SUM = 60',
  },
  {
    key: 'STORE',
    name: '04 / STORE',
    sub: 'Register Writeback & PC Increment',
    mentorQuote:
      'The result 60 is written back into destination Register R3. Flags register clears zero-bit. The Program Counter is primed for the subsequent fetch cycle.',
    activeComponents: ['ALU', 'REGISTERS', 'FLAGS'],
    registerState: { PC: '0x0040_1028', IR: 'WRITEBACK', ALU: 'STANDBY', ACC: 'R3 = 60' },
    busActivity: 'WRITEBACK TO REGISTER R3 COMPLETE',
  },
];

export default function SectionExperience() {
  const [activeStep, setActiveStep] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);

  // Auto progression loop for dynamic live experience
  useEffect(() => {
    if (!isPlaying) return;
    const timer = setInterval(() => {
      setActiveStep((prev) => (prev + 1) % CPU_STAGES.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [isPlaying]);

  const currentStage = CPU_STAGES[activeStep];

  return (
    <section className="section-experience dark-section" id="experience">
      <div className="section-inner">
        {/* Editorial Subheader */}
        <div className="section-meta-header dark-meta">
          <div className="meta-tag">
            <span className="meta-index">SECTION 05</span>
            <span className="meta-bar">/</span>
            <span className="meta-title">THE ANVIX EXPERIENCE</span>
          </div>
          <div className="meta-date">LIVE SOCRATIC SIMULATION</div>
        </div>

        <div className="experience-hero-title">
          <h2 className="editorial-huge-title text-white">
            Not another textbook.<br />
            <span className="twin-accent-text">A living mentor in the machine.</span>
          </h2>
          <p className="editorial-lead-para text-muted-dark">
            Experience how ANVIX transforms a classic computer science query into an
            interactive visual dialogue where theory and silicon hardware synchronize.
          </p>
        </div>

        {/* 4 Core Demonstration Pillars */}
        <div className="four-pillars-ribbon">
          <div className="pillar-item">
            <Volume2 size={16} className="pillar-icon" />
            <span className="pillar-label">SPEAKS</span>
            <span className="pillar-sub">Natural Socratic Voice</span>
          </div>
          <div className="pillar-divider" />
          <div className="pillar-item">
            <Eye size={16} className="pillar-icon" />
            <span className="pillar-label">SEES</span>
            <span className="pillar-sub">Visualizes Reasoning Gaps</span>
          </div>
          <div className="pillar-divider" />
          <div className="pillar-item">
            <Cpu size={16} className="pillar-icon" />
            <span className="pillar-label">VISUALIZES</span>
            <span className="pillar-sub">Live Interactive Simulations</span>
          </div>
          <div className="pillar-divider" />
          <div className="pillar-item">
            <Sliders size={16} className="pillar-icon" />
            <span className="pillar-label">ADAPTS</span>
            <span className="pillar-sub">Calibrates to Your Velocity</span>
          </div>
        </div>

        {/* Main Interactive Studio Canvas */}
        <div className="experience-studio-frame">
          {/* Left Column: Socratic AI Dialogue */}
          <div className="studio-dialogue-pane">
            <div className="pane-header">
              <div className="chat-status-dot" />
              <span className="pane-header-title">ANVIX ADAPTIVE MENTOR CONSOLE</span>
              <span className="pane-header-meta">SESSION #8941</span>
            </div>

            <div className="dialogue-thread">
              {/* Student Query */}
              <div className="chat-bubble student-bubble">
                <div className="bubble-meta">
                  <span className="bubble-author">STUDENT INQUIRY</span>
                  <span className="bubble-time">10:42 AM</span>
                </div>
                <div className="bubble-body">
                  “Explain how a CPU executes an instruction.”
                </div>
              </div>

              {/* ANVIX Mentor Response */}
              <div className="chat-bubble mentor-bubble">
                <div className="bubble-meta">
                  <span className="bubble-author">ANVIX TWIN</span>
                  <span className="bubble-badge">SOCRATIC MODE</span>
                </div>
                <div className="bubble-body">
                  “Let’s understand it step by step. Rather than memorizing definitions,
                  let’s trace the voltage wave through the silicon machine cycle.”
                </div>
              </div>

              {/* Active Stage Narration Card */}
              <div className="mentor-active-explanation">
                <div className="stage-explanation-header">
                  <span className="stage-pill-active">{currentStage.name}</span>
                  <span className="stage-desc-title">{currentStage.sub}</span>
                </div>
                <p className="stage-quote-text">{currentStage.mentorQuote}</p>
                <div className="stage-bus-alert">
                  <span className="bus-alert-label">BUS TELEMETRY:</span>
                  <span className="bus-alert-text">{currentStage.busActivity}</span>
                </div>
              </div>
            </div>

            {/* Stepper Controls */}
            <div className="studio-stepper-controls">
              <div className="step-tabs">
                {CPU_STAGES.map((st, i) => (
                  <button
                    key={st.key}
                    type="button"
                    className={`step-tab-btn ${activeStep === i ? 'is-active' : ''}`}
                    onClick={() => {
                      setActiveStep(i);
                      setIsPlaying(false);
                    }}
                  >
                    {st.key}
                  </button>
                ))}
              </div>

              <div className="step-play-toggle">
                <button
                  type="button"
                  className="step-ctrl-icon-btn"
                  onClick={() => setIsPlaying(!isPlaying)}
                  title={isPlaying ? 'Pause Auto-Cycle' : 'Play Auto-Cycle'}
                >
                  {isPlaying ? <Pause size={14} /> : <Play size={14} />}
                </button>
                <button
                  type="button"
                  className="step-ctrl-icon-btn"
                  onClick={() => setActiveStep(0)}
                  title="Restart Cycle"
                >
                  <RotateCcw size={14} />
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: Visual CPU Micro-Architecture Simulator */}
          <div className="studio-visual-pane">
            <div className="pane-header">
              <span className="pane-header-title">VON NEUMANN EXECUTION PIPELINE</span>
              <span className="pane-header-meta">REALTIME ARCHITECTURE SIMULATOR</span>
            </div>

            <div className="cpu-schematic-sandbox">
              {/* CPU Core Grid */}
              <div className="cpu-units-grid">
                {/* Program Counter */}
                <div
                  className={`cpu-block ${currentStage.activeComponents.includes('PC') ? 'is-highlighted' : ''}`}
                >
                  <div className="cpu-block-tag">PC</div>
                  <div className="cpu-block-name">Program Counter</div>
                  <div className="cpu-block-val">{currentStage.registerState.PC}</div>
                </div>

                {/* Instruction Register */}
                <div
                  className={`cpu-block ${currentStage.activeComponents.includes('IR') ? 'is-highlighted' : ''}`}
                >
                  <div className="cpu-block-tag">IR</div>
                  <div className="cpu-block-name">Instruction Register</div>
                  <div className="cpu-block-val">{currentStage.registerState.IR}</div>
                </div>

                {/* Control Unit */}
                <div
                  className={`cpu-block ${currentStage.activeComponents.includes('CONTROL_UNIT') ? 'is-highlighted' : ''}`}
                >
                  <div className="cpu-block-tag">CU</div>
                  <div className="cpu-block-name">Control Unit & Decoder</div>
                  <div className="cpu-block-val">Micro-Seq Active</div>
                </div>

                {/* ALU */}
                <div
                  className={`cpu-block alu-block ${currentStage.activeComponents.includes('ALU') ? 'is-highlighted' : ''}`}
                >
                  <div className="cpu-block-tag">ALU</div>
                  <div className="cpu-block-name">Arithmetic Logic Unit</div>
                  <div className="cpu-block-val">{currentStage.registerState.ALU}</div>
                </div>

                {/* General Registers */}
                <div
                  className={`cpu-block ${currentStage.activeComponents.includes('REGISTERS') ? 'is-highlighted' : ''}`}
                >
                  <div className="cpu-block-tag">REG</div>
                  <div className="cpu-block-name">Register Bank (R1-R8)</div>
                  <div className="cpu-block-val">R1: 42 | R2: 18 | R3: 60</div>
                </div>

                {/* Accumulator / State */}
                <div
                  className={`cpu-block ${currentStage.activeComponents.includes('FLAGS') ? 'is-highlighted' : ''}`}
                >
                  <div className="cpu-block-tag">ACC</div>
                  <div className="cpu-block-name">Accumulator / Flags</div>
                  <div className="cpu-block-val">{currentStage.registerState.ACC}</div>
                </div>
              </div>

              {/* Data Flow Bus Graphic */}
              <div className="cpu-bus-diagram">
                <div className="bus-line horizontal-bus">
                  <div className="bus-packet" />
                </div>
                <div className="bus-telemetry-strip">
                  <span className="bus-strip-label">DATA BUS:</span>
                  <span className="bus-strip-code">32-BIT SYSTEM CLOCK [ 3.2 GHz SYNTHETIC ]</span>
                  <span className="bus-strip-status">CYCLE ACTIVE</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
