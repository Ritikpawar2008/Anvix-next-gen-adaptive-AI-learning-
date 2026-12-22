const PROBLEM_POINTS = [
  'Fixed lessons teach every student at the same pace.',
  'Complex concepts are hard to grasp from static text alone.',
  'Generic feedback rarely pinpoints the exact gap in understanding.',
  'Little practical application or clear tracking of real progress.',
];

const SOLUTION_POINTS = [
  'Adapts explanations to your level, goals, and chosen language.',
  'Pairs narration with diagrams, math plots, and an interactive whiteboard.',
  'Evaluates practice attempts and highlights topics needing revision.',
  'Connects study material, simulations, and history in one workspace.',
];

export default function SectionProblem() {
  return (
    <section className="section-problem compact-section" id="about-anvix">
      <div className="section-inner">
        <div className="section-meta-header">
          <div className="meta-tag">
            <span className="meta-index">SECTION 02</span>
            <span className="meta-bar">/</span>
            <span className="meta-title">ABOUT ANVIX</span>
          </div>
          <div className="meta-date">PROBLEM &amp; APPROACH</div>
        </div>

        <div className="compact-header-block">
          <h2 className="editorial-huge-title">
            One method doesn&apos;t <span className="strikethrough-accent">fit everyone</span>.
          </h2>
          <p className="editorial-lead-para">
            Conventional courses deliver the same static material to every learner. ANVIX brings
            adaptive teaching, visual clarity, and structured practice together around you.
          </p>
        </div>

        <div className="about-contrast-grid">
          <article className="about-contrast-card">
            <div className="problem-card-top">
              <span className="problem-card-num">01</span>
              <span className="problem-card-meta">THE PROBLEM</span>
            </div>
            <h3 className="problem-card-title">Where conventional learning falls short</h3>
            <ul className="compact-bullet-list">
              {PROBLEM_POINTS.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </article>

          <article className="about-contrast-card about-contrast-card--dark">
            <div className="problem-card-top">
              <span className="problem-card-num">02</span>
              <span className="problem-card-meta">HOW ANVIX HELPS</span>
            </div>
            <h3 className="problem-card-title">Built to adapt as you learn</h3>
            <ul className="compact-bullet-list">
              {SOLUTION_POINTS.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </article>
        </div>
      </div>
    </section>
  );
}
