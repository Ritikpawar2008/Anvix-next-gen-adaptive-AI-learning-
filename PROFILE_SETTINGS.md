# Profile and settings

Open `/profile` in the signed-in workspace. The existing Learning provider reads
one snapshot from `GET /api/v1/auth/settings`. Onboarding and settings update
that same snapshot. Writes include the last saved timestamp. Concurrent
changes return HTTP 409 and require reloading before editing again.

## Storage and access

The connected project already has `profiles.id`, `full_name`, `avatar_url`,
`education_level`, `updated_at` and `learning_goal`. The latter already stored
a versioned preferences document for Practice Lab. The optional `settings`
object in that document holds additional contact fields, domain education,
teaching choices, appearance and notification preferences. Previous plain
text goals and older documents remain readable. Use the new backend with
the new UI. Older backend versions do not understand the extended document.

The authenticated Supabase user supplies email and account identity. No
email or password field is writable through profile forms. The private
`anvix-study` bucket holds normalized photos in the owner's folder. Only
FastAPI uses the privileged storage credential. The profile stores a generated
object name. The private photo route derives the owner from the verified
session. It does not fetch arbitrary URLs or accept a caller-supplied user ID.

No new tables, migration, policies or environment variables are needed for
the existing deployment. Keep the current storage bucket private and the
server credential out of Vite. Supabase Auth should allow the deployed
frontend origin with paths `/reset-password` and `/profile` for recovery
and email confirmation. The public site URL should point to the frontend.
Keep email confirmation enabled and test delivery through the project's
mail provider before deployment.

## Settings scope

The interface remains in English. Mentor, Study Assistant and Practice Lab
receive bounded teaching directives. Practice Lab also receives selected
domain details and goals. Personal contact fields and the institution name
are not included in those directives. A preferred level is a default, never
assessment evidence. Hindi and Marathi apply to generated text. The English
narrator starts muted in other languages. The signed-in workspace uses the
selected theme. The whiteboard keeps its light drawing surface. Notifications
are stored choices only.

The JSON export contains profile and learning records. Original files can be
downloaded separately in Notes. Account deletion requires typed confirmation,
a valid Supabase session and password authentication in the last two minutes.
It removes private files, then deletes the authenticated identity and relies
on the project's cascading ownership relationships. Storage and database
operations are separate. A failure can leave the account with files already
removed. The operation covers active ANVIX records and files, not external
provider retention or backup expiry.

## Verification

Run `npm test` and `npm run build` from the frontend. From `backend`, use
`python -m pytest -q`. The explicit live check
`python -m tests.profile_live --disposable-user` provisions isolated test
accounts on the configured project, checks privacy, session and profile
operations, then deletes the test accounts. It uses a generated recovery
link and does not check mailbox delivery.
