-- ANVIX Phase 1E — Initial Supabase Schema & RLS Migration Plan
-- STATUS: DRAFT FOR REVIEW. Do NOT apply to cloud Supabase until reviewed
-- against the approved ANVIX synopsis.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. Shared updated_at trigger helper
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. Learner Profiles (1:1 with auth.users)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text,
  email text,
  learning_goal text,
  preferred_modality text NOT NULL DEFAULT 'mixed',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER set_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Automatically provision a profile row on auth.users signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', '')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- ---------------------------------------------------------------------------
-- 3. Learning Sessions
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.learning_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  topic text NOT NULL,
  active_engine text NOT NULL DEFAULT 'learning_twin',
  session_metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  started_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_learning_sessions_user_id
  ON public.learning_sessions (user_id, updated_at DESC);

CREATE TRIGGER set_learning_sessions_updated_at
  BEFORE UPDATE ON public.learning_sessions
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 4. Engine 01: Learning Twin — Concept Mastery & Retention States
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.twin_concept_states (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  concept_key text NOT NULL,
  concept_title text NOT NULL,
  mastery_score double precision NOT NULL DEFAULT 0.0 CHECK (mastery_score >= 0.0 AND mastery_score <= 1.0),
  confidence_score double precision NOT NULL DEFAULT 0.0 CHECK (confidence_score >= 0.0 AND confidence_score <= 1.0),
  decay_rate double precision NOT NULL DEFAULT 0.05 CHECK (decay_rate >= 0.0),
  retention_half_life_days double precision NOT NULL DEFAULT 3.0 CHECK (retention_half_life_days > 0.0),
  hesitation_ms_avg integer NOT NULL DEFAULT 0 CHECK (hesitation_ms_avg >= 0),
  prerequisite_gaps jsonb NOT NULL DEFAULT '[]'::jsonb,
  last_reviewed_at timestamptz,
  next_review_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, concept_key)
);

CREATE INDEX IF NOT EXISTS idx_twin_concept_states_user_review
  ON public.twin_concept_states (user_id, next_review_at);

CREATE TRIGGER set_twin_concept_states_updated_at
  BEFORE UPDATE ON public.twin_concept_states
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 5. Engine 02: Smart Notes (OCR + LaTeX + Fabric.js Canvas State)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.smart_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  session_id uuid REFERENCES public.learning_sessions(id) ON DELETE SET NULL,
  title text NOT NULL,
  source_type text NOT NULL DEFAULT 'handwritten',
  raw_text text,
  latex_blocks jsonb NOT NULL DEFAULT '[]'::jsonb,
  fabric_canvas_json jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_smart_notes_user_id
  ON public.smart_notes (user_id, created_at DESC);

CREATE TRIGGER set_smart_notes_updated_at
  BEFORE UPDATE ON public.smart_notes
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 6. Engine 03 (Scenario & Simulation) & Engine 04 (Visual AI & 3D)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.simulation_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  session_id uuid REFERENCES public.learning_sessions(id) ON DELETE SET NULL,
  engine_type text NOT NULL CHECK (engine_type IN ('scenario_simulation', 'visual_3d')),
  scenario_key text NOT NULL,
  parameters jsonb NOT NULL DEFAULT '{}'::jsonb,
  scene_spec jsonb NOT NULL DEFAULT '{}'::jsonb,
  outcome_summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  completed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_simulation_runs_user_id
  ON public.simulation_runs (user_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- 7. Engine 05: Logic & Answer Evaluator
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.logic_evaluations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  session_id uuid REFERENCES public.learning_sessions(id) ON DELETE SET NULL,
  question_prompt text NOT NULL,
  learner_reasoning text NOT NULL,
  reasoning_score double precision CHECK (reasoning_score >= 0.0 AND reasoning_score <= 100.0),
  detected_assumptions jsonb NOT NULL DEFAULT '[]'::jsonb,
  evaluation_steps jsonb NOT NULL DEFAULT '[]'::jsonb,
  feedback text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_logic_evaluations_user_id
  ON public.logic_evaluations (user_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- 8. Row Level Security (RLS) Policies
-- ---------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learning_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.twin_concept_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.smart_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.simulation_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.logic_evaluations ENABLE ROW LEVEL SECURITY;

-- profiles
CREATE POLICY "profiles_select_own" ON public.profiles
  FOR SELECT USING (auth.uid() = id);
CREATE POLICY "profiles_insert_own" ON public.profiles
  FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);
CREATE POLICY "profiles_delete_own" ON public.profiles
  FOR DELETE USING (auth.uid() = id);

-- learning_sessions
CREATE POLICY "learning_sessions_all_own" ON public.learning_sessions
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- twin_concept_states
CREATE POLICY "twin_concept_states_all_own" ON public.twin_concept_states
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- smart_notes
CREATE POLICY "smart_notes_all_own" ON public.smart_notes
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- simulation_runs
CREATE POLICY "simulation_runs_all_own" ON public.simulation_runs
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- logic_evaluations
CREATE POLICY "logic_evaluations_all_own" ON public.logic_evaluations
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
