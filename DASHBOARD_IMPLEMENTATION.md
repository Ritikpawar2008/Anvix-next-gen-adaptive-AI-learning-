# Dashboard and navigation

Created: `src/pages/dashboard/Dashboard.jsx`, `src/pages/dashboard/dashboard.css`,
`backend/routers/dashboard.py`, `backend/tests/test_dashboard.py`, and this report.
Modified: `src/App.jsx`, `src/auth/validation.js`, `backend/main.py`.
No dependency changes. Existing landing, authentication UI, and Konva files were not edited.

The reference `Downloads/navbar-animation.mp4` was inspected with the Video
Understanding skill. The upright adaptation uses a sculptural dark rail, diagonal
layer, moving curved recess and cyan indicator, with 550ms transform transitions.
NavLink supplies active states and ordinary keyboard/browser-history navigation.
Mobile uses a bottom bar, with sign-out available on the profile placeholder.
Reduced-motion preferences disable transitions.

All five routes are protected: `/dashboard`, `/mentor`, `/notes`, `/practice`,
`/profile`. Only Dashboard is implemented. Mentor's placeholder explicitly groups
conversation, voice, and the future Fabric.js whiteboard; there is no whiteboard route.
Profile editing/settings and the other workspaces are placeholders.

Dashboard includes a personalized greeting/date/profile shortcut, five learning
indicators, recent sessions, scheduled reviews with due labels, and quick links.
Missing configuration and request failures show explanatory notices with Retry.
Pending requests show loading status. Successful empty responses show onboarding
copy; unavailable statistics are dashes, not fabricated numbers.

`GET /api/v1/dashboard` uses the existing Supabase token-validation dependency.
The verified ID controls every query. The caller's token is forwarded to Supabase
REST, preserving RLS. No client-supplied user ID is accepted. Requests time out;
missing tables return 503 rather than successful empty data. Responses use no-store.

The connected project provides `profiles`, `mentor_sessions` and
`twin_concept_states` with user ownership and RLS. No migration was applied.
Progress averages assessed topics. Needs attention counts assessed topics below 60%.
Exam readiness remains unassessed because no exam-goal model exists. Reads are capped
at 1,000 records and the UI discloses when that limit is reached. Recent sessions and
reviews show four items each. Links reopen a saved Mentor session or start
Revision mode for the selected topic.

Configuration: frontend `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`,
`VITE_API_BASE_URL`; backend `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and appropriate
`CORS_ORIGINS`. The older migrations 0001 and 0002 target a different schema.
Never put service-role credentials in frontend variables. Restart services after
configuration changes. No cloud changes, commits, or pushes were made.

Verification: production build passed (existing large-bundle advisory); scoped
ESLint passed; 18 backend tests passed (existing AnyIO deprecation warning); seven
frontend auth regression tests passed. Browser checked 1366x768, 1440x900, 390x844,
all five destinations, mobile navigation/profile, active states, back/forward, and
the actual unauthenticated dashboard redirect. Login/signup, landing, and Konva
rendered. Dashboard layout/navigation used a clearly labeled temporary test fixture,
removed after inspection. This did not bypass authentication in the application.

See [the integration report](MENTOR_IMPLEMENTATION.md) for subsequent live tests of
identity isolation, an empty Dashboard, a graded answer and a scheduled review.
The uploaded standalone dark A symbol was not substituted for the existing light
ANVIX asset; the existing original logo remains in use on the dark rail.
