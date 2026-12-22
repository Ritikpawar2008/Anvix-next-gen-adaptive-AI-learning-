# ANVIX integration report

## Connected project

The live checks used the existing nine-table Supabase project. The application uses six tables for the three modules. It created no tables and applied no migrations. The repository's historical migrations 0001 and 0002 describe a different schema. **Do not apply those drafts to the connected project.** A matching baseline migration for fresh environments still needs an export of the project's actual SQL, including its policies and triggers.

Open [AI Mentor](http://127.0.0.1:5173/mentor). Old local dashboard-preview links redirect to the regular protected routes and preserve the lesson or topic. The old preview supplied a placeholder account, blocked network calls and showed Sign out without a Supabase token. That path and its fixed-answer option have been retired. The application now requires a user ID and access token, with one refresh attempt on an HTTP 401.

The frontend reads `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` and `VITE_API_BASE_URL` from the Git-ignored local configuration. The anon variable holds the browser-safe publishable key. The backend reads `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `GEMINI_API_KEY`, `GEMINI_DEFAULT_MODEL` and `CORS_ORIGINS`. The optional `GEMINI_FALLBACK_MODEL` defaults to Gemini 3.5 Flash Lite. Set it to an empty string to disable fallback. No additional credentials are missing for the tested flow. Only the separate Node live-test utility needs a server admin key for temporary account provisioning and cleanup.

## Guided lessons

The protected Mentor workspace opens on the Fabric board. The transcript drawer contains the questions, Markdown notes, sources and spoken steps. Select a mode and optionally a level, or use automatic level selection. The planner uses the question, recent history, outstanding check, board, documents and available Learning Twin evidence. The examples in the opt-in test are absent from the planner.

The browser requests a guided lesson from the existing chat route. The first notes can stream into the drawer. Only the completed, validated plan may draw. Each spoken sentence has a caption, expected duration and range in a flat list of validated commands. Coordinates are bounded to 1600 by 1000. A zero-width or zero-height line gets a one-unit box with its original axis preserved. Student objects are protected. Scripts and arbitrary Fabric JSON are rejected.

Gemini speech uses the server's existing Gemini key and a separate speech client. Optional backend settings are `MENTOR_TTS_MODEL=gemini-3.8-flash-tts`, `MENTOR_TTS_FALLBACK_MODEL=gemini-3.8-flash-lite-tts,gemini-3.1-flash-tts-preview,gemini-2.5-flash-preview-tts`, `MENTOR_STT_MODEL=gemini-3.5-flash-lite` and `MENTOR_VOICE=Kore`. Both speech endpoints require a verified user. Microphone capture needs HTTPS or localhost and permission. Recordings stop at 60 seconds and submissions are limited to 3 MiB. The draft can be edited before sending. Audio is transient. Sending a recording for transcription or using cloud voice shares that content with the speech provider.

Continuous lesson playback requests a single WAV and exact segment timeline from `POST /api/v1/mentor/voice/speak-lesson` using the restored `Kore` female voice (`MENTOR_VOICE=Kore`). When cloud Gemini TTS models return `429`/`503`/`504`, the backend can fall back locally on **Windows hosts only** via WinRT SSML synthesis using `Microsoft Heera` (`en-IN`, Female) with gentle peak normalization. That local fallback is **not available on Linux or macOS hosting** (`core/indian_voice.py` returns `None`). On non-Windows hosts (or Windows hosts missing an `en-IN` female voice), if cloud TTS is unavailable, `/voice/speak` and `/voice/speak-lesson` return an honest error stating that cloud narration is currently unavailable and no local Indian English voice fallback is available on the server host, and the frontend reports the audio failure clearly while continuing with captions and progressive board drawing. Production Linux deployments therefore require active cloud TTS quota/billing (or another server-compatible TTS provider).

Gemini voice requests one clip per sentence and can prepare the next clip while playing. Check available quota before extended use. Choose Device to use a local installed browser voice, or mute for timed captions. Cloud playback uses the audio clock and end event. Device voice uses speech events and available word boundaries, with estimated drawing timing otherwise. Device voice resumes at the start of the paused sentence. Captions are sentence-level. A new cloud clip after a reload seeks to the saved fraction, so timing can vary slightly.

Typing or starting the microphone pauses the teacher. The active mark finishes and future strokes remain queued. An interruption saves the sentence, playback fraction, committed action count and suspended lesson stack alongside the board in the existing revisioned canvas JSON. Continue lesson returns to the previous checkpoint. Select Fit to override mobile auto-framing. The model sees current and reserved board items. Listening alone never awards mastery. Existing sessions with no spoken script retain their notes and board.

Run `python -m tests.guided_live --disposable-user` from the backend directory only with authorization to create and delete a temporary account. This exercises real billable services. Append case numbers to select questions and `--no-speech` to skip cloud audio. The utility uses the server admin key only to provision and remove its own account. Application requests use the signed-in user's token.

## Architecture and behavior

- Supabase Auth handles signup, confirmation, login, persistence, refresh and local sign-out. The existing Auth provider guards Dashboard and Mentor. FastAPI verifies bearer tokens with Supabase Auth and scopes database requests to the verified user under their own token and RLS.
- Dashboard reads `profiles`, `mentor_sessions` and `twin_concept_states`. Progress averages assessed topics. Topics below 60% count toward attention only after an assessment. Upcoming review uses `next_revision_at`. Unassessed progress and exam readiness remain explicit. The API reads up to 1,000 rows and returns four recent sessions and four reviews.
- Mentor handles four teaching modes in one workspace. Requests carry recent conversation, a bounded board summary, relevant document extracts and up to twelve Twin records. Gemini streams text through FastAPI as newline-delimited JSON. The UI displays plain text during streaming and renders Markdown, fenced code and KaTeX on completion. Stop cancels the stream. A provider 503 before the first chunk can retry once on the fallback model.
- A validated teaching plan controls editable 2D objects, updates, highlights, removal and focus. The number of commands, object IDs, geometry, point coordinates, colors and content are validated on both sides. Student objects cannot be targeted by Mentor changes. Raw Fabric JSON and executable model output are never imported.
- Fabric runs on a 1600 by 1000 logical page and supports selection, moving, resizing, freehand, marker, erasing, shapes, lines, arrows, text, plain or Unicode equations, pan, zoom, fit, undo, redo, undo AI, clear, image export and board import. Existing lessons autosave after a pause. Save creates a lesson for an independent board. Without an API address, Save downloads editable JSON. The 3D viewer only accepts cube, sphere and network presets.
- `mentor_sessions` holds the lesson identity, subject, topic, title and mode. `mentor_messages` holds the conversation and plan metadata. `mentor_canvas_states.canvas_json` stores the portable board, bounded text extracts, revision and ordered turn IDs. `mentor_session_events` stores activity, elapsed wall time and evaluation. New lessons use a conditional revision update to publish a completed turn. This guards concurrent edits. These REST calls span several writes. An interruption can leave unreferenced rows, and a failed progress update raises a warning. A future database transaction could make all writes atomic.
- The Twin records the topic and last study time for completed turns. Only a graded response to a prior explicit check affects mastery. Correct earns 1, partial earns 0.5 and incorrect earns 0. The first graded answer initializes mastery. Subsequent answers use 70% previous mastery plus 30% new evidence. Reviews are due in seven, three or one day respectively. This is personal learning feedback. It is not a certified assessment. Elapsed time includes idle time.
- PDF, JPEG, PNG and UTF-8 text attachments are bounded to 4 MiB each and five per session. Gemini extracts image and PDF text. Text retrieval ranks overlapping chunks by keyword matches and supplies up to six excerpts with page or section metadata. Only selected valid source references appear in the source list. No embedding index, pgvector pipeline or handwritten OCR guarantee is included.

## Guided workspace verification

The five live API cases below used authenticated FastAPI requests, real Gemini plans, real follow-up questions and Supabase. Counts describe the successful test run. New generations will vary. For each case, the test verified streamed notes, caption equality, restoration of the suspended cursor, both message pairs, two events and the board after continuation. It exercised the saved resume point programmatically. The browser checks used separate generated lessons.

| Subject | Steps | Actions | Objects restored | First cloud voice clip |
| --- | ---: | ---: | ---: | --- |
| Integration | 4 | 8 | 6 | 4.57 s |
| Newton's second law | 7 | 26 | 25 | 7.53 s |
| Photosynthesis | 6 | 24 | 21 | 8.72 s |
| C pointers | 5 | 6 | 8 | Quota reached. Device voice tested in browser |
| French Revolution | 7 | 33 | 32 | 8.64 s |

The first programming case exposed zero-height strokes. After normalization, a cloud speech quota error and a subsequent generation timeout required separate retries. The final programming API test ran with speech disabled. A 25-second wait for the first chunk now permits the configured fallback before any text appears. A plan can still take tens of seconds. Invalid plans are rejected before applying commands.

The browser showed progressive Fabric objects, active subtitles and pause/resume on all five topics. Physics and programming also exercised typed interruptions, contextual answers and Continue lesson. The physics session retained its suspended state across a full reload. The history session restored captions and word-wrapped handwriting. Desktop review used 1366 × 768 and 1440 × 900. Mobile review used 390 × 844. The temporary accounts were removed. The microphone path was tested with a speech round trip and WAV encoding tests, without a live human microphone. No word-level alignment or general guarantee of lesson accuracy is established by these examples.

The frontend suite passed 15 tests, the backend suite passed 26, and scoped Mentor ESLint and the production build passed. Vite warned about large chunks and Starlette reported an AnyIO deprecation.

### Files changed for the guided workspace

- New frontend files in `src/pages/mentor/` include `Controls.jsx`, `player.js` and `recording.js`.
- Updated frontend files in that directory include `Mentor.jsx`, `Voice.jsx`, `Whiteboard.jsx`, `api.js`, `board.js` and `mentor.css`.
- Backend additions include `backend/core/speech.py`, `backend/tests/guided_live.py` and `backend/tests/test_guided.py`.
- Backend updates cover `backend/.env.example`, `backend/core/config.py`, `backend/core/mentor_store.py`, `backend/core/teaching.py` and `backend/routers/mentor.py`.
- Other changes cover `tests/guided.test.mjs`, `package.json`, `package-lock.json` and this report. The added package is the locally served Kalam handwriting font.

## Earlier integration checks before the guided workspace

| Check | Result |
| --- | --- |
| Real Supabase Auth | Two temporary users created by admin-generated signup links and confirmed by the admin API. Password login, restored SDK sessions using fresh clients, automatic profile names and sign-out passed for both. Both temporary users were deleted. |
| Public signup | The public path rejected the reserved test domain. The UI handles this error. Inbox delivery and confirmation-link navigation were left unverified by request. |
| FastAPI and Dashboard | Live verified tokens returned empty activity and a profile. Two real Mentor turns led to one topic, one assessed answer and one review. Missing tokens returned 401. Local CORS preflight passed. |
| Gemini and persistence | Real FastAPI requests streamed 10 and 5 text chunks. A student object survived the generated square and follow-up highlight. Readback verified saved messages and board. Events included a correct assessment. Rename and delete succeeded. Retrieval after deletion returned 404. |
| Isolation | A second authenticated account could not read the first account's profile, sessions, messages, canvas, events or Twin state. A foreign session update was blocked. Foreign-session inserts into the three child tables failed. The API returned 404 for an unowned lesson. This covers observed access paths, not every possible policy combination. |
| Browser | Signed-out Dashboard and Mentor redirected to Login. Signup validation, the landing page and Konva loaded. The labeled development harness exercised sidebar links, 1366×768, 1440×900 and 390×844 layouts, divider, drawing, moving, undo/redo, zoom, save and import, tab preservation, a fixed teaching example with highlight and undo, history restoration and 3D rendering. The local download test wrote `anvix-board.json` to Downloads. |
| Automated | 10 frontend tests and 23 backend tests passed. Scoped frontend lint and production build passed. Vite flagged chunks over 500 kB. The test client emitted an AnyIO deprecation warning. |
| Configuration hygiene | Both local environment files were Git-ignored. The configured Gemini and Supabase admin key values were absent from the checked source and production bundle. The browser publishable key was present as expected. |

A follow-up browser check used a real disposable Supabase signup link, the project frontend on an isolated local test port and the running FastAPI server. The old Mentor bookmark opened the authenticated workspace. A deliberate connection drop before the first chat reached FastAPI preserved the draft. Retry streamed a real Gemini response to “Explain CPU scheduling algorithm”. Supabase readback confirmed one lesson, one question, one assistant reply, one event and 27 saved AI objects. Fabric displayed FCFS and SJF charts. Both a browser reload and resuming from Dashboard restored the lesson. Sign-out redirected to Login, and the temporary account was removed.

Supabase reported a possible device clock difference when the test link was confirmed. It did not prevent restoration or the live chat. Earlier probes occasionally received Gemini 503 responses. Flash Lite independently returned a validated streamed diagram. Automatic failover was covered by an offline test. Live microphone use, narration, handwritten OCR and document extraction remain unverified.

## Files

Paths are relative to the Anvix project. The working tree already contained unrelated pending work.

Created for Mentor and integration testing

- `src/pages/mentor/Mentor.jsx`, `src/pages/mentor/Whiteboard.jsx`, `src/pages/mentor/Model.jsx`, `src/pages/mentor/Voice.jsx`
- `src/pages/mentor/board.js`, `src/pages/mentor/scene.js`, `src/pages/mentor/api.js`, `src/pages/mentor/mentor.css`
- `backend/core/mentor_store.py`, `backend/core/teaching.py`, `backend/core/material.py`, `backend/routers/mentor.py`, `backend/tests/test_mentor.py`
- `tests/mentor.test.mjs`, `tests/mentor-live.mjs`, `MENTOR_IMPLEMENTATION.md` and ignored `.env.local`

Updated

- `src/App.jsx`, `src/auth/validation.js`, `src/auth/AuthProvider.jsx`, `src/auth/AuthRoutes.jsx`, `src/auth/observeSession.js`, `src/lib/supabase.js`, `tests/auth.test.mjs`, `dashboard-preview.html`, `tests/dashboard-preview.jsx`
- `package.json`, `package-lock.json` for Markdown and equation rendering
- `backend/main.py`, `backend/routers/dashboard.py`, `backend/core/config.py`, `backend/core/gemini.py`, `backend/.env.example`
- `AUTH_IMPLEMENTATION.md` and `DASHBOARD_IMPLEMENTATION.md`
- The earlier sidebar label refinement was confined to `src/pages/dashboard/dashboard.css`. The Mentor integration reuses that navigation.

No cloud SQL was applied. The speculative local Mentor migration was discarded once the existing project schema was verified. The temporary formatting and database tools were installed outside the repository. No commit or push was made.

## Web image search and hybrid visual fallback

The AI Mentor visual pipeline follows a four-step hybrid priority (`routers/mentor.py` `_apply_hybrid_visual`):

1. **Verified local educational illustration** (`core/illustrations.py` `_ANNOTATED_BASES`: `heart`, `cell`, `terrain`, `cpu`, `browser`, `database`, `brain`, `lungs`, `dna`, `circuit`, `memory`). Always takes precedence even if an image query is set.
2. **Retrieved openly licensed web image** (`core/image_search.py`). Official APIs only (never HTML scraping):
   - **Google Custom Search JSON API** — active only when both `GOOGLE_CSE_API_KEY` and `GOOGLE_CSE_CX` are set in `backend/.env` (currently unconfigured; `GET /api/v1/mentor/images/providers` reports `google_custom_search: false`).
   - **Wikimedia Commons MediaWiki API** — active by default when `MENTOR_IMAGE_SEARCH_ENABLED=true`. Uses concise fallback query variants (`_query_variants`) and server-rasterized SVG→PNG thumbnails (`iiurlwidth=1200`).
   - **Openverse API** — active by default when `MENTOR_IMAGE_SEARCH_ENABLED=true`, preferring direct raster `url` fields (skipping `/thumb/`, which returned HTTP `424`).
3. **AI-generated image** (`core/image_gen.py`) — attempted only when web retrieval finds no verified image and a configured image model succeeds.
4. **Structured SVG/diagram** (`core/illustrations.py`) — Natural Earth maps, timelines, architecture, code traces, finance charts, and scientific layouts when no image is retrieved.

### Security, licensing, and caching

- Optional backend environment variables: `MENTOR_IMAGE_SEARCH_ENABLED`, `MENTOR_IMAGE_SEARCH_TIMEOUT_SECONDS`, `GOOGLE_CSE_API_KEY`, `GOOGLE_CSE_CX`. No search credentials are exposed to the frontend.
- Candidate ranking penalizes non-English language names and suffixes, tiny/extreme-aspect images, logos/icons, and restricted licenses, and boosts open licenses (`CC0`, `PD`, `CC BY`, `CC BY-SA`) and high-resolution Wikimedia diagrams. An optional AI verifier ranks approved indices and rejects niche or unrelated matches before download.
- Downloads are HTTPS-only, SSRF-checked (blocking loopback, private, and link-local IPs across redirects), size-bounded (`4 MB`), and magic-byte validated (PNG/JPEG/WebP only; raw SVG/HTML rejected).
- Validated images are cached locally under `backend/cache/images/` (git-ignored) and served via authenticated `GET /api/v1/mentor/images/{image_id}` (`Depends(get_current_user)`, `32`-char lowercase hex ID only, `X-Content-Type-Options: nosniff`, `Cache-Control: private, max-age=86400`).
- On the Fabric.js board (`src/pages/mentor/board.js`, `src/pages/mentor/illustrations.js`), `add_image` fetches via Bearer token with 401 refresh, preserves aspect ratio uniformly, stays movable and selectable, shows `Source: <attribution>` below the image, and exposes a safe `https://` `View original source ↗` link inside `.mentor-inspect`.

### Observed limitations

- `GOOGLE_CSE_API_KEY` and `GOOGLE_CSE_CX` are not configured, so web search currently relies on Wikimedia Commons and Openverse only.
- Public Wikimedia/Openverse searches can return accurate photographs (e.g., PC interior or hydroelectric station) instead of labeled schematic diagrams, and Openverse rate-limits rapid bursts with HTTP `429` (handled gracefully via Wikimedia fallback).
- For `Battle of Rajgarh`, public search did not return an English historical battle map, so the board fell back to the Natural Earth locator map and numbered timeline.
- Cloud Gemini TTS and image generation models were quota-limited during testing; local female narration (`Microsoft Heera`, `en-IN`) is Windows-only and not available on Linux hosting.
- Physical speaker output and live Supabase DB writes during the headless Chrome CDP gallery check were not verified (the CDP check used an in-process FastAPI test server with auth override).
