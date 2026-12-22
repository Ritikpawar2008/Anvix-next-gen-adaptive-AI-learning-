// Proposed short descriptions are kept editable; confirm with each team member before final submission.
const members = [
  [
    'Deep Dinesh Birwardkar',
    '2509',
    '24111000401',
    'Backend & Database Development',
    'FastAPI backend, Supabase database, authentication, API integration and data security.',
  ],
  [
    'Harshali Jitendra Kudu',
    '2531',
    '24111000426',
    'Frontend & User Experience',
    'Frontend interface, responsive UI, Notes & Study, Profile & Settings and user experience.',
  ],
  [
    'Ritik Santosh Pawar',
    '2547',
    '24111000443',
    'AI Integration & Learning Intelligence',
    'AI Mentor, Gemini integration, Learning Twin, personalized teaching and voice-based learning.',
  ],
  [
    'Ambuj Shyampath Yadav',
    '2563',
    '24111000460',
    'Practice & Visualization Systems',
    'Practice Lab, interactive simulations, assessments, diagrams, visualizations and testing.',
  ],
];

export default function Team() {
  return (
    <div className="capstone-team">
      <h3>ANVIX</h3>
      <strong>Next-Gen Adaptive AI Learning Twin Platform</strong>
      <p>MSBTE Final Year Capstone Project</p>
      <p>
        ANVIX connects narrated lessons, interactive diagrams, study materials and practical
        scenarios. The Learning Twin uses assessed work to guide revision.
      </p>
      <h3>Our team</h3>
      <p>
        Four students collaborated across backend, frontend, AI integration, practice and
        visualization. Descriptions below remain editable.
      </p>
      <ol>
        {members.map(([name, roll, enrollment, area, contribution], i) => (
          <li key={enrollment}>
            <span aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
            <div>
              <strong>{name}</strong>
              <div>
                Roll No. {roll} · Enrollment No. {enrollment}
              </div>
              <div className="capstone-team-role">{area}</div>
              <small>{contribution}</small>
            </div>
          </li>
        ))}
      </ol>
      <h3>Project technologies</h3>
      <p>
        React 19, Vite, Tailwind CSS, FastAPI, Supabase Auth, PostgreSQL, Supabase Storage, Gemini,
        Fabric.js and Three.js.
      </p>
    </div>
  );
}
