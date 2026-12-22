import { BookOpen, ClipboardCheck, Activity, CalendarCheck } from 'lucide-react';

const EXPERIENCE_ITEMS = [
  {
    num: '01',
    title: 'Notes & Study',
    meta: 'MATERIAL & REVISION',
    icon: BookOpen,
    desc: 'Upload supported documents and syllabi, extract text where supported, and save grounded summaries, study guides, and flashcards.',
  },
  {
    num: '02',
    title: 'Practice Lab',
    meta: 'EVALUATION & HISTORY',
    icon: ClipboardCheck,
    desc: 'Complete structured assessments with validation, item-level feedback, scoring, and saved review history connected to your profile.',
  },
  {
    num: '03',
    title: 'System-Generated Simulations',
    meta: 'SCENARIO PRACTICE',
    icon: Activity,
    desc: 'Apply ideas in realistic scenarios and interactive parameter models to practise decision-making beyond passive reading.',
  },
  {
    num: '04',
    title: 'Weekly Assessments',
    meta: 'ONGOING CHECKPOINTS',
    icon: CalendarCheck,
    desc: 'Check retention regularly so performance feeds back into your Dashboard and helps guide what to revise next.',
  },
];

export default function SectionExperience() {
  return (
    <section className="section-experience-compact compact-section" id="experience">
      <div className="section-inner">
        <div className="section-meta-header">
          <div className="meta-tag">
            <span className="meta-index">SECTION 04</span>
            <span className="meta-bar">/</span>
            <span className="meta-title">LEARNING EXPERIENCE</span>
          </div>
          <div className="meta-date">STUDY, APPLY &amp; IMPROVE</div>
        </div>

        <div className="compact-header-block">
          <h2 className="editorial-huge-title">
            Practise, apply, and <span className="highlight-text-editorial">grow steadily.</span>
          </h2>
          <p className="editorial-lead-para">
            Move seamlessly from your own study material to guided practice, scenario simulations,
            and regular progress checks.
          </p>
        </div>

        <div className="experience-compact-grid">
          {EXPERIENCE_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <article key={item.num} className="experience-compact-card">
                <div className="experience-compact-top">
                  <span className="problem-card-num">{item.num}</span>
                  <div className="experience-compact-icon" aria-hidden="true">
                    <Icon size={18} />
                  </div>
                </div>
                <span className="problem-card-meta">{item.meta}</span>
                <h3 className="problem-card-title">{item.title}</h3>
                <p className="problem-card-sub">{item.desc}</p>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
