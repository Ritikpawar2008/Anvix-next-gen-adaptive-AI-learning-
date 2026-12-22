import { Brain, MessageSquare, Eye } from 'lucide-react';

const INTELLIGENCE_PILLARS = [
  {
    num: '01',
    title: 'Learning Twin',
    meta: 'EVOLVING PROFILE',
    icon: Brain,
    desc: 'Tracks your saved learning evidence, subject progress, strengths, weak areas, and editable preferences so recommendations adapt over time.',
  },
  {
    num: '02',
    title: 'AI Mentor',
    meta: 'EN · HI · HINGLISH',
    icon: MessageSquare,
    desc: 'Explains concepts across Learn, Quick Doubt, Practice, and Revision modes with voice narration, captions, follow-ups, and saved history.',
  },
  {
    num: '03',
    title: 'Visual Intelligence',
    meta: 'DIAGRAMS · GRAPHS · 3D',
    icon: Eye,
    desc: 'Chooses diagrams, mathematical plots, interactive 3D models where supported, Fabric.js whiteboard annotations, or reference images by topic.',
  },
];

export default function SectionDigitalTwin() {
  return (
    <section className="section-digital-twin dark-section compact-section" id="intelligence">
      <div className="section-inner">
        <div className="section-meta-header dark-meta">
          <div className="meta-tag">
            <span className="meta-index">SECTION 03</span>
            <span className="meta-bar">/</span>
            <span className="meta-title">OUR INTELLIGENCE</span>
          </div>
          <div className="meta-date">CORE SYSTEMS</div>
        </div>

        <div className="compact-header-block">
          <h2 className="twin-headline compact-dark-title">
            Intelligence built around <span className="twin-accent-text">how you learn.</span>
          </h2>
          <p className="twin-subtext">
            Three connected systems work inside ANVIX to personalize teaching and make complex ideas
            easier to see.
          </p>
        </div>

        <div className="intelligence-cards-grid">
          {INTELLIGENCE_PILLARS.map((item) => {
            const Icon = item.icon;
            return (
              <article key={item.num} className="intelligence-card">
                <div className="intelligence-card-top">
                  <span className="intelligence-card-num">{item.num}</span>
                  <div className="intelligence-icon-box" aria-hidden="true">
                    <Icon size={18} />
                  </div>
                </div>
                <span className="intelligence-card-meta">{item.meta}</span>
                <h3 className="intelligence-card-title">{item.title}</h3>
                <p className="intelligence-card-desc">{item.desc}</p>
              </article>
            );
          })}
        </div>

        <p className="compact-footnote">
          Visuals are selected per concept; not every possible diagram is supported or guaranteed to
          be exact.
        </p>
      </div>
    </section>
  );
}
