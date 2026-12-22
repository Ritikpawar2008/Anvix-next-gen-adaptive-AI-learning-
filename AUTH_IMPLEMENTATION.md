# ANVIX authentication implementation

## Scope and visual design

Login and signup use the visible Pinterest reference's split-panel composition,
rounded inner panel edge and matching forms. The full reference motion was hidden
by Pinterest's login overlay. With user approval, restrained CSS motion was added:
a 600ms entrance, 700ms panel slide between login/signup, short form fades, button
sheen/press feedback, input focus transitions, and an authentication loading spinner.
Reduced-motion preferences disable these animations. Mobile uses stacked panels.

All colors use existing `src/index.css` tokens: off-white `#F4F4F1`, white `#FFFFFF`,
near-black `#05070A`, existing text/border tokens and cyan `#38BDF8`. Existing ANVIX
logos and fonts are reused. Landing and Konva source files are unchanged; Fabric.js
and all dependency versions are unchanged. The original landing CTA behavior is
preserved; use `/login` and `/signup` directly to access the new authentication pages.

## Routes and behavior

| Route | Behavior |
| --- | --- |
| `/` | Original landing page |
| `/prototype/konva` and `/#/prototype/konva` | Original public prototype |
| `/login`, `/signup` | Guest forms; authenticated users redirect to dashboard |
| `/forgot-password` | Sends Supabase recovery email with neutral account-existence messaging |
| `/reset-password` | Accepts recovery session and updates password; missing session shows link instructions |
| `/dashboard/*` | Protected placeholder only, with sign out; no dashboard features |

Forms include required labels, autocomplete, keyboard focus, show/hide controls,
inline validation, loading/disabled states, configuration-required messaging and
mapped provider/network errors. Signup adds full name, confirmation and strength
feedback. Passwords require 8–128 characters, mixed case and a number or symbol.
Login accepts existing passwords without enforcing the new-signup complexity rule.
Sessions persist by default; there is no misleading remember-me checkbox.

## Supabase configuration still required

Create ignored `Anvix/.env.local` using `.env.example`:

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_OR_PUBLISHABLE_KEY
```

Restart Vite after changing environment variables. Missing, placeholder, malformed,
private/secret or service-role configuration is rejected. UI/validation remains usable.
Never supply private keys in any VITE variable: Vite values are embedded in frontend
bundles. Configuration checking is a mistake detector, not a secret-management boundary.

In Supabase, enable email/password authentication, configure password policy to match
or exceed the UI rule, keep email confirmation enabled as appropriate, and configure
SMTP/email delivery. Add these exact redirect URLs (and production equivalents):

- `http://127.0.0.1:5173/login`
- `http://127.0.0.1:5173/reset-password`
- `http://localhost:5173/login`
- `http://localhost:5173/reset-password`

Set Site URL to the deployed application origin. Deployment must serve `index.html`
for frontend routes. The SPA uses Supabase's implicit email redirect flow. Signup
passes `full_name` as metadata, never inserts profiles from the browser, and handles
both confirmation-required and immediate-session responses. Duplicate signup may be
deliberately obscured by Supabase; the UI does not infer account existence from a
successful signup response. No live signup, email delivery, recovery or login has
been verified without a configured project.

## FastAPI

Configure ignored `backend/.env`:

```dotenv
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_OR_PUBLISHABLE_KEY
```

No service-role key or JWT signing secret is needed for this implementation.
`GET /api/v1/auth/me` requires `Authorization: Bearer <access_token>`. The backend
asks the project's `/auth/v1/user` endpoint to verify the token over HTTPS, with a
10-second timeout and redirects disabled. It returns only the verified ID, email,
and display metadata. Query-string user IDs are ignored. Metadata is never used for
authorization. Missing/invalid/expired tokens receive 401; unavailable/unconfigured
authentication returns 503; malformed successful upstream responses return 502.
`Cache-Control: no-store` prevents caching the successful identity response.

The existing health and engine scaffold status routes remain public and unchanged.
Future endpoints that read/write user data must depend on `get_current_user` and
enforce ownership. Frontend route guards alone are not a backend authorization check.
The placeholder deliberately does not fetch profile data or implement dashboard UI.

## Connected Supabase project

Treat `0001_initial_schema.sql` and `0002_auth_profiles.sql` as historical drafts.
Do not apply them to the connected nine-table project. Its profiles already provision
automatically on signup, with the email address held in Auth. Two disposable users
verified profile creation and isolated reads. See [the integration report](MENTOR_IMPLEMENTATION.md)
for the current verification scope and the public email confirmation limitation.

## Files

Created:
- `src/auth/AuthContext.js`, `AuthProvider.jsx`, `AuthRoutes.jsx`, `observeSession.js`, `service.js`, `validation.js`
- `src/pages/auth/AuthPage.jsx`, `DashboardPlaceholder.jsx`, `auth.css`
- `backend/core/auth.py`, `backend/routers/auth.py`, `backend/tests/test_auth.py`
- `supabase/migrations/0002_auth_profiles.sql`
- `tests/auth.test.mjs`
- `AUTH_IMPLEMENTATION.md`

Modified for this task:
- `src/App.jsx`: React Router routes, shared auth provider, guards
- `src/lib/supabase.js`: configuration validation and explicit redirect flow
- `backend/main.py`: authenticated identity router
- `package.json`: dependency-free Node test script
- `README.md`, `supabase/AUTH_AND_MIGRATION_PLAN.md`: implementation/setup documentation

The repository had pre-existing uncommitted scaffolding and changes to package files,
global CSS and configuration. They were preserved. No commit or push was made.

## Verification

- `npm run build`: passed; Vite reports a large-bundle advisory.
- `npm test`: 7 passed; validation/configuration/redirect/error tests, restoration-race tests,
  and real Supabase SDK contracts using mocked HTTP/storage (not live auth).
- Scoped ESLint for auth files and `src/App.jsx`: passed.
- Backend `python -m pytest -q`: 15 passed; one existing Starlette/AnyIO deprecation warning.
- Uvicorn startup: passed; health endpoint retained.
- Browser: login/signup, empty/invalid inputs, password visibility, mismatch/strength,
  missing configuration, recovery navigation, missing recovery session, protected
  dashboard redirect, original landing and Konva rendering.
- Responsive checks: desktop, 768px tablet, 390px and 320px mobile; no horizontal overflow.
- SHA-256 preservation check: all 17 landing/prototype source files unchanged.

Authenticated redirects, session restore/refresh/logout are covered by code and
mocked SDK/session tests; live account and token verification remains a configuration
blocker. Database policies/trigger were reviewed but not executed. Browser loading
and success paths require a configured provider for live verification.

Provider references: [signup](https://supabase.com/docs/reference/javascript/auth-signup),
[password recovery](https://supabase.com/docs/reference/javascript/auth-resetpasswordforemail),
[verified user lookup](https://supabase.com/docs/reference/javascript/auth-getuser),
[auth state events](https://supabase.com/docs/reference/javascript/auth-onauthstatechange).
