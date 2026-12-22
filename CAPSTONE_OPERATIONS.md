# ANVIX capstone operations

ANVIX is a learning aid. Its generated explanations, assessments and illustrations need academic review before use in a high-stakes setting. This guide accompanies [the examiner report](EXAMINER_READINESS.md).

## Student walkthrough

1. Sign in and add domains, goals and level. In Profile & settings → Learning preferences, choose English, Hindi or Hinglish. Marathi explanations remain text only.
2. Under Academic syllabus, upload one document per course or semester, or open a private Notes document. Compare the proposed outline with the original, correct the units and subjects, resolve doubtful text, then confirm. To replace, confirm the replacement, remove the earlier outline from context and keep or delete its original in Notes. Editing extracted text invalidates its confirmed outline. Removing an outline leaves its original file in Notes.
3. In Mentor, start a lesson, ask a follow-up and use Finish & recap when appropriate. The schedule uses published completion records. It does not use time spent listening as a grade. Captions come from the narration script. Cloud timing is proportional to estimated segment lengths. Device audio policies can require a Play gesture.
4. In Practice Lab, select a suggested situation, inspect constraints, explain decisions and review consequences. Use pause and History to return later. Optional custom situations remain available. Role-play is fictional educational practice.
5. Check the Dashboard or Practice & Assessments after Monday midnight IST. The previous teaching week generates a required paper on access. Answer all questions. History retains the result. Missed weeks stay outstanding with a late preparation option. No active lesson is interrupted.
6. Profile → About us lists the supplied team identifiers. Edit the member list in src/pages/profile/Team.jsx after responsibilities are confirmed.

## Architecture and boundaries

React 19, Vite and Tailwind serve the protected workspaces. Supabase Auth owns identity. The shared frontend client supplies a bearer token. FastAPI checks the token and scopes Store reads and writes to that identity. AI calls and private file operations go through the backend. The Mentor planner produces validated commands for Fabric.js. Interactive controls and Three.js models come from the existing registry. The student can zoom, pan and edit the board. No model output runs as code.

| Storage | Purpose |
|---|---|
| profiles | Auth-linked identity, versioned learning profile, language and settings |
| smart_notes | Notes, decks, guides, document text and versioned metadata including the reviewed syllabus |
| mentor_sessions, mentor_messages | Session identity and conversation, assistant language, completion, commands, subtitle script and validation metadata |
| mentor_canvas_states | Saved board, playback checkpoint and authoritative ordered turn IDs |
| mentor_session_events | Session, question and completion evidence |
| simulation_runs | Revisioned scenario state, assessment, weekly and challenge attempts, responses and feedback |
| logic_evaluations | Completed evaluation records |
| twin_concept_states | Observed attempts, correctness, mastery and next revision |

No additional table, migration, bucket or change to RLS is required for this upgrade. The connected schema differs from the early draft migrations. Compare the nine tables above against a schema-only backup before deploying a fresh project. Never replay drafts blindly. Keep the existing anvix-study bucket private. Use the owner token for data access. Privileged storage and account operations stay on the server. Check access with two disposable accounts and direct RLS queries after policy changes. The application redacts answer keys from normal responses. Owners with direct access to their own Supabase records may be able to inspect private rubrics or change their own data. Use server-only rubrics and immutable grading records before using scores for any examination.

## API additions

Paths are relative to /api/v1. Auth is required. Interactive docs in a development deployment are at /docs. An expired token needs sign-in, a revision conflict needs reopening and a provider failure needs an explicit retry. Do not log authorization headers, student content or API keys.

| Method and path | Contract |
|---|---|
| GET /notes/academic/syllabi | Reviewed outlines attached to the owner's original documents |
| GET /notes/academic/progress | Exact topic-name matches against completed recaps and assessed concepts, plus an unmatched study suggestion |
| POST /notes/{rid}/syllabus | Send version after normal Notes upload and extraction. Returns an editable proposed outline. No automatic confirmation |
| PUT /notes/{rid}/syllabus | Send version and outline with institution, course, semester, subjects, units, outcomes and uncertainty. Send null for outline to remove |
| POST /simulation/suggestions | Domain and level return three choices. Existing /simulation/runs starts the chosen decision environment |
| GET /evaluator/weekly | Teaching-week start, deadline, topics, status, existing attempt and score |
| POST /evaluator/weekly/{week} | Closed Monday ISO date. Returns the same attempt for that owner and week |
| PUT /evaluator/assessment/{rid} and POST /evaluator/assessment/{rid}/submit | Existing draft and submit APIs with revision checks. Multi-select uses a JSON array encoded as an answer string. A required paper rejects blanks |
| POST /mentor/voice/speak and /mentor/voice/speak-lesson | Optional language English, Hindi or Hinglish. WAV playback, lesson timing header on batches |
| POST /mentor/chat and PUT /auth/settings | Language-aware instructions, saved language, greeting policy and reviewed scope. Existing session and settings contracts remain |

A reviewed syllabus is untrusted context. For prompt size, retrieval ranks up to 50 outlines and selects up to five, with up to 900 characters of unit lines per outline. Relevance uses term overlap. Coverage counts exact topic matches, not inferred mastery. Weekly generation samples up to 24 completed turns and 2,400 characters per recap. Eligibility requires a completed assistant message in the committed canvas turn list. The paper uses server-selected source excerpts, an additional Gemini review, and local checks for unanswered, duplicate and invalid choices. The review is not independent expert verification. The same student and week map to a deterministic attempt ID. No background worker, email or push delivery is assumed.

Learning Twin uses evaluated attempts only. The first observation contributes half its evidence, then the stored score uses 70 percent previous and 30 percent new evidence. Correct, partial and incorrect contribute 1, 0.5 and 0 respectively. Review intervals are 7, 3 and 1 days. Simulation evidence needs at least two decisions. Assessment grades are formative. Profile selections and syllabus coverage do not award mastery.

## Deployment and maintenance

- Install project dependencies with npm ci and the existing backend requirements in a Python virtual environment. Configure the local example environment files separately. Never commit filled environment files. Use VITE_API_BASE_URL, VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY for the frontend. Restrict CORS_ORIGINS to the actual web origin.
- Set SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY and GEMINI_API_KEY only in the backend environment where required. Keep privileged credentials out of the web build. Verify GEMINI_DEFAULT_MODEL, GEMINI_FALLBACK_MODEL, MENTOR_TTS_MODEL, MENTOR_TTS_FALLBACK_MODEL, MENTOR_STT_MODEL and MENTOR_VOICE against provider availability. Keep the existing image settings. Check audio quota separately from text.
- Run the existing API from backend with python -m uvicorn main:app. Serve the Vite build with HTTPS, history routing and a reverse proxy that passes streaming responses without buffering. Set upstream timeouts above the configured generation budget. Configure Auth recovery and confirmation redirect allowlists. Limit body size and request rates at the gateway. Run a smoke test on the deployed origin.
- Gemini recovery uses bounded delays, model verification and fallback candidates. Server-side schema validation rejects invalid outputs. English can use the existing Windows voice when installed. Hindi and Hinglish require cloud speech availability. No cross-language audio fallback is used. Diagrams may be suppressed. Reference links lead to an external search, with no guarantee of accuracy or licensing.
- Daily during demonstrations check sign-in, service status, model availability, audio playback and the redacted failure counters. Review quota and billing limits before heavy use. Keep a spare verified provider model configured.
- Each Monday for 13 weeks verify one closed teaching week, deadline, grading, late access, duplicate protection and evidence. Check backups, file storage usage, RLS denials, provider errors and slow requests. Review a sample of answers and diagrams with faculty. Record failures and remediation.
- At weeks 4, 8 and 12 run a restore drill on an isolated copy, repeat cross-user isolation and account deletion, audit dependencies and support windows, test keyboard and mobile layouts and run a long-session memory and latency test. Review quota before changing models. Re-test language pronunciation and grading with a human reviewer.
- At week 13 export the evaluation evidence, compare performance with baseline, verify retention and remove disposable test data. Roll back a failing web/API release together using a known tested artifact. Preserve existing records and storage. Do not disable RLS for recovery.
