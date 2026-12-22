# Notes & Study

Open /notes after signing in. The route uses the existing AuthProvider, AppLayout and API base URL.
Run Vite and FastAPI as for Mentor. Reinstall the dependencies from package-lock.json and backend/requirements.txt after updating.
Keep SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY and GEMINI_API_KEY in backend configuration only. Use the existing public Supabase URL, anonymous key and VITE_API_BASE_URL for the browser.

## Persistence

The connected Supabase project has a newer smart_notes table than 0001_initial_schema.sql. Do not apply the old draft to this project. The API requires id, user_id, title, subject, source_type, content, extracted_text, file_path, summary, metadata (jsonb), created_at and updated_at. Keep RLS enabled with authenticated read, insert, update and delete restricted to auth.uid() = user_id including write checks. No cloud SQL changes were made.

A resource is one smart_notes row. Manual notes and guides use searchable plain content plus an editable Tiptap document. Documents retain originals separately and use extracted_text with form-feed page boundaries. Decks keep cards, streaks and review timestamps together. Optimistic updates compare the loaded version and last database timestamp. Browser recovery drafts are scoped by account and resource in this tab’s sessionStorage. They can be lost when the tab closes.

In a new project, create a **private** bucket named anvix-study with a 10 MiB file limit. Grant no direct anonymous or authenticated storage access to this bucket. Check for broad existing policies. FastAPI authorizes reads and writes via user-scoped PostgREST, and only the backend accesses Storage using the service key. Object paths are constructed from verified user UUID and typed resource UUID. Never use client-supplied file_path or a public URL. Before removing an account independently of the app, clean up its private objects. Storage and Postgres operations cannot be atomic together.

## Processing and review

After upload select Extract text. Text, PDF text layers and Office XML are parsed locally. Image pages go to Gemini. Review OCR against the original and save corrections before generating study material. Up to 100 pages or slides, 10 OCR pages and 250,000 characters per input. OCR uses a bounded request with two concurrent pages per job. Failed jobs can be retried while the original remains stored. Complex mixed-content PDFs, handwriting, formulas and tables may require correction. Word and PowerPoint previews show extracted text. PDF and image previews also show originals.

Select up to six sources for a guide or deck. Source IDs are checked against supplied sections. This does not verify every generated assertion. Assistant previews are transient. Guides and decks open only after persistence. Mentor links resolve under the current user's token each turn. Detach links to deleted resources before continuing the lesson.

A missed card resets its streak and becomes due tomorrow. Consecutive known answers schedule 1, 3, 7, 14 and then 30 days. Study events stay in each resource and are removed with it. GET /api/v1/twin/study exposes activity from the latest 100 resources. This activity does not raise mastery scores.

## Checks

Run npm test, npm run build and from backend run python -m pytest -q. For an explicitly authorized integration project, python -m tests.study_live --disposable-user creates a disposable account, checks login and persistence, and removes its own data. tests/study_samples.py contains generated input fixtures for optional live extraction tests. Its PDF and Office authoring libraries are test-only and not required by ANVIX.
