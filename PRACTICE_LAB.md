# Practice Lab

Use `/profile` to edit interests. Open `/practice` for simulations, assessments,
challenges and history. A saved activity has a stable `/practice?run=<uuid>`
link. The existing Supabase sign-in and FastAPI configuration apply.

## Storage and recovery

The deployed Supabase schema is the target. No schema changes are needed on
that project. Check the following fields before deploying to a fresh database,
as the early draft schema differs from the connected project.

* `profiles.learning_goal` stores the learning preferences as versioned JSON
  text prefixed with `ANVIX/learning-v1:`. The profile form also reads older
  plain text goals. Deferring onboarding is a saved preference.
* `simulation_runs` stores all three activity kinds in `scenario_type`.
  `scenario_data` holds the configuration, revision, environment and grading
  material. `user_responses` holds drafts or completed turns. The final
  `result` includes feedback, weak skills and a next exercise.
* Launch requests reuse their UUID on retry. A write must match the saved
  revision. On a conflict, reopen the activity from History. Restart creates
  another run. Unsubmitted simulation text is local to the browser tab.
* `logic_evaluations` uses the run ID. The report is saved before publishing
  evaluation and Learning Twin updates. These writes are separate. If sync
  fails, the report remains available and the submitter receives a warning.
* Saving a report creates a `smart_notes` entry in Practice Lab. The Mentor
  link prepares an editable draft and leaves sending it to the learner.

FastAPI checks the current user, uses their token under RLS and filters by
owner. The activity API omits answer keys and hidden developments. The
underlying owner-readable Supabase rows contain these fields, so this is
appropriate for personal practice only. Code is reviewed as text. Numerical
consequences are model estimates checked against declared bounds.

## Evidence

Correct, partial and incorrect answers earn 100, 50 and 0 points respectively.
Unanswered items count as zero on the report but supply no mastery evidence.
Simulations require at least two submitted decisions to affect the Learning
Twin. Each evaluated skill uses the existing Twin rule of half weight on the
first observation and 70% previous score plus 30% new evidence thereafter.
Correct, partial and incorrect evidence schedules review in 7, 3 and 1 days.

## Checks

From the frontend run `npm test` and `npm run build`. From `backend` in its
virtual environment run `python -m pytest -q`. The following opt-in tests
create temporary accounts in the configured Supabase project and remove
them in cleanup. They need the backend admin credential for provisioning.

* `python -m tests.practice_live --disposable-user --storage-only` checks
  account isolation, revision conflicts and persistence using a test fixture.
* `python -m tests.practice_live --disposable-user` also calls Gemini to
  generate a real assessment. This consumes provider quota.
