# ANVIX — Supabase Schema & Authentication Integration Plan

> **Status:** Foundation prepared locally (`0001_initial_schema.sql` and `src/lib/supabase.js`). Not yet applied to cloud Supabase. Reconcile exact columns with the approved ANVIX synopsis before running in production.

## 1. Environment Variables
- **Frontend (`Anvix/.env.local`, ignored by Git):**
  - `VITE_SUPABASE_URL`
  - `VITE_SUPABASE_ANON_KEY`
  - `VITE_API_BASE_URL`
- **Backend (`Anvix/backend/.env`, ignored by Git):**
  - `SUPABASE_URL`
  - `SUPABASE_ANON_KEY` (and optional `SUPABASE_JWT_SECRET` / JWKS verification when validating user tokens)
  - `GEMINI_API_KEY`

> Never place `SUPABASE_SERVICE_ROLE_KEY` or `GEMINI_API_KEY` in `VITE_*` variables.

## 2. Authentication Flow (implemented locally)

The current implementation uses `/login`, `/signup`, `/forgot-password`,
`/reset-password`, and protected `/dashboard/*`. See
[AUTH_IMPLEMENTATION.md](../AUTH_IMPLEMENTATION.md) for the current setup,
`0002_auth_profiles.sql`, and verification limits. No migration has been applied
to cloud Supabase. The original proposal below is retained for context; `/auth`
and `/mentor` are not current authentication routes.
1. **Sign up / Sign in (`/auth`):** Use `supabase.auth.signUp()` and `supabase.auth.signInWithPassword()` via an `AuthContext` wrapping `src/App.jsx`.
2. **Automatic profile creation:** The `on_auth_user_created` trigger on `auth.users` provisions a corresponding row in `public.profiles`.
3. **Protected `/mentor` route:** `ProtectedRoute` inspects `AuthContext` session state and redirects unauthenticated users to `/auth` while keeping `/` (Landing) and `/prototype/konva` publicly accessible.
4. **Backend API authorization:** Frontend sends `Authorization: Bearer <access_token>` from `getAccessToken()` (`src/lib/supabase.js`). FastAPI validates the Supabase JWT before reading/writing user-owned state.

## 3. Migration Checklist (Before Applying to Cloud Supabase)
1. Review `supabase/migrations/0001_initial_schema.sql` against the approved ANVIX synopsis objectives.
2. Confirm Email/Password auth provider settings in the Supabase dashboard (and disable/configure email confirmation behavior for Saturday demo testing if needed).
3. Run `0001_initial_schema.sql` in the Supabase SQL Editor (or via `supabase db push` once linked).
4. Verify all 6 tables (`profiles`, `learning_sessions`, `twin_concept_states`, `smart_notes`, `simulation_runs`, `logic_evaluations`) show RLS **enabled**.
