# ANVIX release candidate

This working tree extends main at `12a89d146ecbeaa48f26e48cf1ae8cc7bc69c43c`. It has no release commit or new production deployment. The earlier [operations guide](CAPSTONE_OPERATIONS.md) and [examiner baseline](EXAMINER_READINESS.md) describe the previous release.

## Student workflow

1. Sign up with a full name. After authentication, choose one or more interests and goals, expand the relevant education fields, and set a teaching language, style and minutes per day. Update these in Profile. The first domain is the primary focus.
2. In Profile → Academic syllabus, upload a document or reuse an existing Notes document. Check the original and extracted text. Correct the proposed outline and uncertainty before confirming. Use one topic per line and match those lines exactly for prerequisite and difficulty entries. Keep separate exam dates in separate outlines. A proposal is untrusted input. OCR can misread handwriting, symbols and page structure.
3. Dashboard → Today’s plan assigns study topics, reviews and practice within the saved time budget. Click a topic to take it to Mentor, or open practice. Marking Done records self-reported work. Only reviewed evidence affects mastery. The forecast is a projection, recalculated on access, return to the tab and completion. A late target should prompt a review of the student's time budget. Short budgets cap the suggested session length. A completion requires a deliberate check, even for a short session.
4. Mentor → Transcript → Report or check with source selects an earlier teacher answer. Attach a book excerpt, note or reference image and submit. The server compares only material accessible in that lesson. It retains a quote and source label only when the excerpt matches after whitespace normalisation. A matched quote supports attribution, never automatic factual certification. Scope corrections to the conversation. If retrieval missed the passage, attach just that page.
5. Weekly assessments cover completed, published Mentor recaps from the previous Monday–Sunday IST interval. Assignment happens when the schedule opens. Students can return after Sunday’s deadline and submit late. Separate explicitly timed practice submits saved responses at expiry while open, or on reopening. An empty attempt stays incomplete. All items count equally, with half marks for partial answers. Objective grading uses exact choice sets. Numerical items require a number in the stated units and a bounded absolute tolerance. Descriptive evaluation uses the private rubric and Gemini. These are formative scores.
6. Choose a simulation interval of 7–14 days. The first activity is due immediately. Each completed simulation moves the due day. Dashboard launch generates a scenario for the current cycle, rotates through profile domains and uses weak topics when matched. The scheduled run key derives from the learner and last completed simulation. Reopening resumes the same saved activity. Practice Lab still offers independent scenarios, challenges, pauses, history and reports.
7. Profile → Notifications shows the current plan and reminders. Browser push needs separate activation below. Profile → Appearance offers installation or platform guidance. The automatic prompt appears on Dashboard only when the browser supplies an install event. Dismissal has a 14-day cooldown. Installed or standalone clients suppress the invitation.

## Data and API

All paths below use the existing FastAPI service under `/api/v1`. User routes use Supabase access tokens. The backend derives identity and applies ownership filters. Service credentials never belong in Vite.

| Route | Purpose |
|---|---|
| GET, PUT /auth/settings | Existing version-checked learning profile, education, teaching and reminder settings |
| POST, PUT /notes/{id}/syllabus | Propose then review an outline, now including marks, dates, estimated difficulty and prerequisites |
| GET /twin/plan | Local day, tasks, forecast, deadlines, coverage, streak, weekly work, pending activities, feedback and attempt counts |
| POST /twin/plan/complete | Accept task id, local day and profile version. Reject stale, other-day or unknown tasks |
| POST /mentor/chat | Optional review_index points at a teacher turn in this session. Requires linked material |
| POST /simulation/scheduled | Create or resume the due practical activity |
| GET /reminders | In-app digest and targets. Delivery history and the public subscription key when configured |
| POST /reminders/subscribe, /reminders/unsubscribe | Enrol or remove an owner-bound browser endpoint |
| POST /reminders/dispatch | Scheduler bearer secret only. Returns aggregated outcomes |

Profile settings and completed tasks reuse versioned JSON in `profiles.learning_goal`. A compact forecast snapshot is written on completion. Confirmed syllabus entries remain on existing private Study documents. Lesson comparisons are retained in teacher message metadata. Practice and weekly work reuse simulation runs, logic evaluations and Twin evidence. First observations have half weight and subsequent results use the existing 70/30 moving average. Confidence labels distinguish early evidence from three or more observations. They do not guarantee understanding. Coverage uses title matches and self-reports. Duplicate course titles or differently phrased topics require review. The streak counts local days with checked tasks or scored completions. Profile statistics currently use up to 500 recent practice runs and 50 confirmed documents. No attempt to infer qualifications.

## Optional scheduled delivery

1. Review [0003_private_reminders.sql](supabase/migrations/0003_private_reminders.sql) against the connected project. It adds only push_devices and notification_deliveries for private credentials, unique daily claims and history. It references profiles and enables RLS, revoking browser access. Do not replay the obsolete initial schema on the connected project. The cloud migration was not applied here.
2. In the backend environment set VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY (Web Push key pair accepted by pywebpush), VAPID_SUBJECT (a valid operator mailto contact), and a separately generated CRON_SECRET of at least 32 characters. Retain the existing Supabase server key only on the backend. Keep the same VAPID pair across deploys.
3. Once the endpoint is live, set the GitHub Actions secret ANVIX_CRON_SECRET equal to the backend scheduler secret. Set repository variable ANVIX_REMINDERS_ENABLED to true. Run [the workflow](.github/workflows/reminders.yml) manually once, inspect only aggregate outcomes, then observe a scheduled invocation. The workflow is disabled without the explicit switch. Its ten-minute cadence can be delayed. No browser or persistent FastAPI process is required.
4. In an HTTPS browser enrol a test device, set a study preference and time with pending tasks, and close the tab. Check notification click-through and history. Repeat the same local day to confirm duplicate prevention. Verify a second account cannot read the first account's records. Revoke permission, remove registration and retire expired endpoints. Keep the switch off until these checks can be supervised.
5. Lock-screen payloads contain a generic reminder. One daily digest per device is attempted after the chosen local time outside quiet hours. The database claims before sending, so a worker interruption can leave a claimed row without a send. Investigate claimed or failed rows before replaying. Accepted means the push service acknowledged the send. It does not prove a person saw it. For a larger cohort, shard the bounded parallel batches and monitor function duration. Product announcements are preference storage only.

## Build and deployment checks

- Use the existing backend environment and install backend/requirements.txt. Run FastAPI from backend with `python -m uvicorn main:app`. The browser needs VITE_SUPABASE_URL and the public VITE_SUPABASE_ANON_KEY at build time. Leave VITE_API_BASE_URL unset for same-origin Vercel routing. Keep local CORS origins specific. The existing multi-service vercel.json and landing page remain unchanged.
- Production Study uploads on the Vercel domain are capped at 4 MiB before upload. Larger local originals need splitting for hosted use. Mentor input has its own 4 MiB cap. Original downloads, exports and WAV responses use chunked responses. Some payloads are still assembled in server memory. Verify the actual deployment's size and duration limits, including large lesson restores, before release. [Vercel function limits](https://vercel.com/docs/functions/limitations)
- The service worker never caches account HTML, JSON, authentication, audio, documents or lesson streams. Only the static offline page and two logo icons are allowlisted. Bump the cache version when changing those resources. After deployment check the manifest MIME type, script response, Chrome installability, offline restore and standalone launch.
- No secrets in screenshots, issue reports, browser traces or client bundles. Keep enrolment and generated account credentials out of logs. Passing the checks below does not guarantee error-free usage. Verify the deployed commit and inspect build and runtime logs before advertising the release.

## Regression record

Commands run from the project root unless noted. Live scripts create dedicated disposable users and clean up. Never pass a real student's credentials. The disposable Chrome harness uses playwright-core under the Windows temporary directory anvix-exam-qa. The SQL harness uses @electric-sql/pglite under anvix-master-db. Neither is a project runtime dependency.

| Feature | Check | Observed result | Issue and recommended action |
|---|---|---|---|
| Local regression | backend `python -m pytest -q --tb=short`, `python -m pip check`, root `npm test`, `npm run lint`, `npm run build` | 139 Python, 32 Node passed. Dependency check, lint and build passed | Low. Starlette test warning and large lazy chunks. Profile real-device loading |
| Accounts | backend `python -m tests.profile_live --disposable-user` and Chrome | Fresh login, recovery, password changes, both sign-out scopes, photos, export, version conflicts, cross-user isolation, deletion and cleanup passed | Registration confirmation email delivery remains unverified |
| Notes | backend tests.study_live | Login, edited note, file rejection, corrected upload, original download, logout and reopen passed | Check near-limit files on the hosted API |
| Syllabus and plan | Chrome --academic --master | Real text upload, Gemini proposal, review, task completion, refresh, preference save passed | Test additional representative scans by semester. Handwriting requires manual review |
| Mentor | Chrome --mentor and backend tests.source_live | Real streamed quadratic lesson, 33 marks and reload passed. Live image OCR failed once before recovery integration and passed on retest with attributed source and reload | Verify ambiguous and erroneous references with educators before relying on them |
| Practice | backend tests.capstone_live and tests.practice_live | Real four-question test, blank rejection, save, grading and history passed with only the week clock advanced. Practice scoring, Twin, Notes, Dashboard, conflicts and cross-account RLS passed | Late submissions remain open by design |
| Simulations | backend tests.scheduled_live and tests.scenario_live | Due run, duplicate suppression and dashboard link passed. Meeting and Business two-turn runs persisted and received feedback | High. Primary model hit a daily quota and alternates returned intermittent overload. Business retest passed using verified fallback models with the primary on cooldown. Keep monitoring quota |
| Mobile and browser | `node --env-file=backend/.env tests/exam-browser.mjs --disposable-user` with --onboard, --layouts, --voice, --soak, --mentor, --academic and --master in separate runs | Login, onboarding, settings, 390px routes, 820px and 1366px team layout, 20 keyboard transitions and Fabric wrapper counts checked. English, Hindi and Hinglish playback reached ended after pause/resume | Physical iOS and Android installation remain untested |
| PWA | `node tests/pwa-browser.mjs` with Vite preview on localhost:5190 | Clean Chrome profile reported no installability issues. Static allowlist, offline fallback, API exclusion and reconnect passed after fixing a reconnect timeout. Dismissal and installed suppression exercised with controlled browser events | Native installation and OS relaunch still need direct verification |
| Delivery | `node tests/reminder-sql.mjs` and backend tests | Disposable PostgreSQL replay, grants, RLS flags, unique claims and cascade passed. Workflow YAML parsed | Release blocker. No cloud migration, live device delivery or scheduler run |
| Production | Read-only URL and branch checks | Existing site and health endpoint reachable. Protected settings rejected anonymous access. Existing production returned HTML for PWA resources | Release blocker. No push, new build logs or production verification for these changes |

## Files in this working tree

**Modified**

- [backend/.env.example](backend/.env.example)
- [backend/core/academic.py](backend/core/academic.py)
- [backend/core/assessment.py](backend/core/assessment.py)
- [backend/core/config.py](backend/core/config.py)
- [backend/core/material.py](backend/core/material.py)
- [backend/core/mentor_reliability.py](backend/core/mentor_reliability.py)
- [backend/core/profile_settings.py](backend/core/profile_settings.py)
- [backend/core/scenarios.py](backend/core/scenarios.py)
- [backend/core/study_files.py](backend/core/study_files.py)
- [backend/core/teaching.py](backend/core/teaching.py)
- [backend/core/weekly.py](backend/core/weekly.py)
- [backend/main.py](backend/main.py)
- [backend/requirements.txt](backend/requirements.txt)
- [backend/routers/auth.py](backend/routers/auth.py)
- [backend/routers/learning_twin.py](backend/routers/learning_twin.py)
- [backend/routers/mentor.py](backend/routers/mentor.py)
- [backend/routers/simulation.py](backend/routers/simulation.py)
- [backend/routers/smart_notes.py](backend/routers/smart_notes.py)
- [backend/tests/scenario_live.py](backend/tests/scenario_live.py)
- [backend/tests/test_mentor_reliability.py](backend/tests/test_mentor_reliability.py)
- [index.html](index.html)
- [src/App.jsx](src/App.jsx)
- [src/auth/AuthRoutes.jsx](src/auth/AuthRoutes.jsx)
- [src/pages/dashboard/Dashboard.jsx](src/pages/dashboard/Dashboard.jsx)
- [src/pages/mentor/Mentor.jsx](src/pages/mentor/Mentor.jsx)
- [src/pages/practice/Assessment.jsx](src/pages/practice/Assessment.jsx)
- [src/pages/practice/Learning.jsx](src/pages/practice/Learning.jsx)
- [src/pages/practice/Practice.jsx](src/pages/practice/Practice.jsx)
- [src/pages/practice/Report.jsx](src/pages/practice/Report.jsx)
- [src/pages/practice/Schedule.jsx](src/pages/practice/Schedule.jsx)
- [src/pages/profile/Profile.jsx](src/pages/profile/Profile.jsx)
- [src/pages/profile/Security.jsx](src/pages/profile/Security.jsx)
- [src/pages/profile/Syllabus.jsx](src/pages/profile/Syllabus.jsx)
- [src/pages/profile/profile.css](src/pages/profile/profile.css)
- [src/pages/study/Files.jsx](src/pages/study/Files.jsx)
- [tests/exam-browser.mjs](tests/exam-browser.mjs)

**New**

- [.github/workflows/reminders.yml](.github/workflows/reminders.yml)
- [MASTER_UPGRADE.md](MASTER_UPGRADE.md)
- [backend/core/planner.py](backend/core/planner.py)
- [backend/routers/reminders.py](backend/routers/reminders.py)
- [backend/tests/scheduled_live.py](backend/tests/scheduled_live.py)
- [backend/tests/source_live.py](backend/tests/source_live.py)
- [backend/tests/test_master.py](backend/tests/test_master.py)
- [public/anvix-192.png](public/anvix-192.png)
- [public/anvix-512.png](public/anvix-512.png)
- [public/manifest.webmanifest](public/manifest.webmanifest)
- [public/offline.html](public/offline.html)
- [public/sw.js](public/sw.js)
- [src/Install.jsx](src/Install.jsx)
- [src/install.css](src/install.css)
- [src/pages/dashboard/Plan.jsx](src/pages/dashboard/Plan.jsx)
- [src/pages/dashboard/plan.css](src/pages/dashboard/plan.css)
- [src/pages/profile/Reminders.jsx](src/pages/profile/Reminders.jsx)
- [supabase/migrations/0003_private_reminders.sql](supabase/migrations/0003_private_reminders.sql)
- [tests/pwa-browser.mjs](tests/pwa-browser.mjs)
- [tests/reminder-sql.mjs](tests/reminder-sql.mjs)

## Three-month operations

- Daily during evaluation, inspect health, authentication errors, model quota, fallback rates, voice failures, reminder job duration and failed claims. Avoid logging content.
- Weekly, exercise a disposable learner across onboarding, syllabus, Mentor, partial grading, scheduled simulations, history and isolation. Review grading samples for unsupported topics and source mismatches. Test both permission states.
- Monthly, review storage growth, private grants, dependency advisories, provider model access, backup restoration and mobile accessibility. Check job scheduling is still enabled. Keep an operator and a tested rollback plan for both services. Never roll back by deleting student data.
- Before each release rerun the full suite, review changed files and secrets, confirm native installation and actual delivery, then push only a reviewed fast-forward commit. Match its SHA to Vercel and repeat production smoke checks.
