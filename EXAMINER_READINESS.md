# ANVIX external evaluation report

**MSBTE Final Year Capstone Project**  
**Next-Gen Adaptive AI Learning Twin Platform**

This is a local audit of the existing application connected to its configured Supabase and Gemini services. Tests used temporary accounts, generated material and local Chrome. No cloud schema changes were made. This is not a production certification or three months of uptime evidence.

## Findings

| Feature and implementation | Test performed | Actual result | Verdict | Issue and severity | Recommended correction |
|---|---|---|---|---|---|
| Supabase Auth and protected routes | Chrome opened Dashboard unauthenticated, signed in and reloaded protected routes. Live profile and study suites exercised password changes, recovery, logout, deletion and cleanup | Access redirected correctly, account data survived login, recovery and deletion checks passed | Pass for tested flows | Public signup delivery and inbox confirmation untested, medium | Run with an approved deliverable test mailbox before external rollout |
| Profile and settings | Live photo lifecycle, custom domains, recommendations, optimistic conflict, export and RLS. Chrome preferences and team at 1366, 820, 390 | Persistence, owner isolation and responsive section layout passed | Pass for tested flows | Individual contributions pending confirmation, low | Team to confirm roles before replacing placeholders |
| Dashboard and Twin | Completed ordinary assessment, queried Dashboard and linked note, checked another account | Stored evidence appeared and cross-account access was denied | Pass | Exact syllabus topic matching can miss synonyms, medium | Confirm topic mappings against a faculty-approved course vocabulary |
| Academic upload | Chrome uploaded a TXT syllabus, reviewed Gemini outline, saved, queried and deleted. Exercised shared validator and parser on additional local fixtures | TXT confirmation and retrieval passed. PDF, scan PDF, DOCX, PPTX, Markdown, TXT, JPG, PNG and WebP yielded text. Generated handwriting was read as F=ma with spacing or math delimiter differences | Pass for fixtures | Complex OCR and full review UI on every format untested, medium | Compare representative multi-semester documents with originals |
| Teaching and conversation | Real Newton lesson with opening and follow-up recap, Quick Doubt in both Indian language modes, streaming graph lesson | Greeting occurred on first turn, recap continued without a second greeting. Eight Hindi and seven Hinglish segments matched their subtitle scripts in the successful run | Pass for samples | Earlier Hinglish sample missed script requirement, medium | Keep bilingual regression examples and human review. Prompt guidance cannot guarantee all outputs |
| Speech | Chrome played each authenticated Gemini WAV, paused, resumed and reached ended. Continuous playback and failure tests also ran | English 4.11 s, Hindi 3.40 s, Hinglish 4.46 s. English provider style retained. Hindi and Hinglish use hi-IN | Pass for playback | No human naturalness rating. Cloud boundaries estimated, high for precise synchronisation | Listen with a native speaker on examiner hardware. Verify browser autoplay permission. Use time-coded speech if exact word timing is required |
| Fabric.js and graphs | Streamed a real quadratic, checked the rendered curve, roots, vertex, section and stored marks. Reopened on mobile | 33 generated commands, roots ±2 and vertex (0, −4) for y=x²−4. A mobile checkpoint restored the section on reload | Pass for this plot | Long labels and animation alignment need more samples, medium | Inspect annotations on actual devices and verify exports |
| Templates, images, interactive and 3D | Registry, command and deterministic curve tests, controlled image verification and rejection tests | Existing 32-template and 20-plot test loops passed, including frontend parity checks | Partial | No universal diagram accuracy proof, no live licence review or exhaustive WebGL/export test, high | Compare screenshots with subject references and review attribution before demonstrating specialty topics |
| Notes & Study | Live note editing, search, storage, logout, relogin, Gemini summary with source IDs, guide creation, deck generation and review | Stored content and file survived login, rejected malformed upload, flashcard review advanced streak and next date after correction | Pass for tested flows | Browser autosave during extended network outages untested, medium | Test tab close, reconnection and concurrent edits |
| Automated simulations | Chrome selected a generated Science experiment, API ran a separate Business learner scenario through pause, resume, two actions, reload and evaluation | Three choices displayed without a user-written scenario. State and 50-point formative result persisted | Pass for samples | Some initial suggestions chose an unsuitable environment. Additional live law, clinical and engineering reviews pending, high | Review task suitability, constraints and feedback with domain teachers |
| Weekly schedule | Created real Mentor lesson, checked incomplete exclusion, requested recap, advanced only the test process clock by seven days, requested twice, submitted blank then answered | Same paper ID, blank rejected, four questions graded and result retrieved. Successful test attempts scored 88 and 75 on different generated papers | Pass for controlled week | Access-triggered generation. No background scheduling, push, or closed-book exam protection, high for formal testing | Monitor Mondays. Add a server scheduler only if delivery while offline is needed. Protect answer keys outside owner-readable JSON before formal use |
| Practice and Challenge Lab | Live regular paper, grading, duplicate revision guard, challenge generation, submission and worked solutions | Ordinary test scored 50, challenge deliberately reused the same generic response and scored 0. Both produced reports | Pass for workflow | Scores are generated feedback. Accuracy has not been independently calibrated, medium | Compare with human-marked answers |
| Backend authorisation | Seven new route guards, live two-user denial and direct Supabase RLS checks, photo and note cleanup | Guards rejected unauthenticated requests and owner isolation checks passed | Pass for tested records | No exhaustive audit of all deployed policies and grants, high | Export and audit deployed schema and storage policies under change control |
| Provider availability | Live Gemini responses plus controlled 429, 503, unavailable model, retry and malformed output tests | Real logs included primary 429 quota exhaustion, fallback 503 overload and successful validated fallback responses | Partial | Remaining quota and availability can change, high | Check quotas before demonstrations, monitor fallback success and route limits |
| UX and stability | Chrome keyboard navigation across five protected workspaces four times, mobile widths, tablet and desktop team views | 20 keyboard transitions, exactly one Fabric wrapper in Mentor and zero outside it. All five mobile views had 390 px document width at 390 px viewport | Pass for short run | No sustained heap profiling, load campaign, assistive technology audit or three-month soak, medium | Run a longer monitored class session and the maintenance checklist |

## Corrections and caveats

- The original schema simplifier removed fields named title. The provider returned HTTP 400. Preserving property names and requiring three named choices fixed live suggestion generation.
- Early weekly runs rejected homogeneous questions, unsupported quotation copying and invalid index lists. Typed task slots, server-selected excerpts and per-option booleans replaced those inputs. A separate regular-assessment regression parsed ordinary choices as JSON. Multi-select grading is now restricted to weekly items.
- A duplicate Python function name interfered with flashcard review. The test now checks the stored streak, review entry and schedule. A challenge attempt returned 502 and Hinglish missed the expected script before tighter instructions and provider validation. The rerun passed.
- One early Mentor browser check timed out during startup. A development server reload also interrupted a combined browser run. Separate runs with the app ready succeeded. An initial keyboard test asserted before route mounting. The repeated run waits for actual route and canvas state.
- Browser speech tests used headless Chrome with autoplay allowed. They establish media playback and position changes, not speaker output quality. The weekly clock change was local to the test process. Test marks describe disposable attempts only.

## Reproduction

From Anvix, run the frontend checks below. Backend commands must run from Anvix/backend so Python imports the existing application. The starting baseline was 32 frontend and 108 backend tests. The final local run passed 32 frontend and 125 backend tests. Targeted ESLint passed for changed application JavaScript. Vite built with its large-chunk warning. Pytest reported one Starlette/AnyIO deprecation warning.

```powershell
npm.cmd test
npm.cmd run build
.\node_modules\.bin\eslint.cmd src/pages/dashboard/AcademicProgress.jsx src/pages/dashboard/Dashboard.jsx src/pages/mentor/Mentor.jsx src/pages/mentor/board.js src/pages/mentor/player.js src/pages/practice/Assessment.jsx src/pages/practice/Schedule.jsx src/pages/practice/Practice.jsx src/pages/profile/Profile.jsx src/pages/profile/Team.jsx src/pages/profile/Syllabus.jsx
Set-Location backend
.\.venv\Scripts\python.exe -m pytest -q --tb=short
```

Opt-in live suites require a controlled Supabase environment with disposable-user administration enabled. They call external services, consume quota and remove the accounts they create. Do not use real learner records. Run each in a clean test process.

```powershell
.\.venv\Scripts\python.exe -m tests.profile_live --disposable-user
.\.venv\Scripts\python.exe -m tests.study_live --disposable-user
.\.venv\Scripts\python.exe -m tests.practice_live --disposable-user
.\.venv\Scripts\python.exe -m tests.scenario_live --disposable-user
.\.venv\Scripts\python.exe -m tests.capstone_live --disposable-user
.\.venv\Scripts\python.exe -m tests.cross_module_live --disposable-user
```

For the Chrome suite, use a trusted local frontend at http://localhost:5187 pointing to http://127.0.0.1:8017 with the frontend origin allowed by the API. Use installed Chrome and install playwright-core under the temporary prefix below. Run from Anvix. Keep backend admin keys in the Node test process only. Avoid file edits during the tests because development reloads can interrupt active requests.

```powershell
npm.cmd install --prefix "$env:TEMP/anvix-exam-qa" playwright-core --ignore-scripts
node --env-file=backend/.env tests/exam-browser.mjs --disposable-user --voice
node --env-file=backend/.env tests/exam-browser.mjs --disposable-user --academic
node --env-file=backend/.env tests/exam-browser.mjs --disposable-user --practice
node --env-file=backend/.env tests/exam-browser.mjs --disposable-user --layouts
node --env-file=backend/.env tests/exam-browser.mjs --disposable-user --mentor --mobile
node --env-file=backend/.env tests/exam-browser.mjs --disposable-user --soak
```

## Evidence and changed modules

Screenshots are in [exam-evidence](exam-evidence/). The QA email is masked. Review [syllabus](exam-evidence/syllabus.png), [scenario choices](exam-evidence/scenarios.png), [science experiment](exam-evidence/simulation.png), [desktop graph](exam-evidence/mentor-graph.png), [restored mobile board](exam-evidence/mentor-restored-mobile.png) and [team](exam-evidence/team-1366.png). Screenshots show individual test runs taken during refinement.

- Frontend under src/pages — dashboard/AcademicProgress.jsx and Dashboard.jsx, mentor/Mentor.jsx, player.js, board.js and mentor.css, practice/Practice.jsx, Assessment.jsx, Schedule.jsx and schedule.css, profile/Profile.jsx, Syllabus.jsx, Team.jsx and profile.css.
- Backend under backend/core — academic.py, weekly.py, assessment.py, practice.py, scenarios.py, profile_settings.py, speech.py, teaching.py, conversation.py, study.py, study_extract.py, visual_engine/math_plot.py and visual_engine/validator.py.
- Routes under backend/routers — evaluator.py, mentor.py, simulation.py and smart_notes.py.
- Checks under backend/tests — test_capstone.py, test_image_search.py, capstone_live.py, scenario_live.py and cross_module_live.py. Browser suite in tests/exam-browser.mjs.
- See [operations](CAPSTONE_OPERATIONS.md) for contracts, data boundaries, environment setup and the 13-week checklist. No project dependency change, SQL migration, commit or push was performed for this upgrade.
