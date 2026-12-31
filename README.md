# Kinefold

[Printable clinic guide](docs/Kinefold-Clinic-Guide.pdf) | [Clinic staff guide](docs/CLINIC_GUIDE.md) | [Native phone setup](mobile/README.md) | [Release checks](docs/RELEASE_QA.md)

React and Vite serve the clinic workspace. Express checks Supabase Auth identities and uses a restricted PostgreSQL login. The [React Native client](mobile/README.md) runs on Android and iOS. The existing Capacitor client is available separately. Use Node 24 and npm.

## Try it on this computer

Run `npm ci` in a clean checkout, then `npm run local`. Open http://127.0.0.1:5187 and select Clinic → Create account. Use fictional details and a unique test password. The local sign-in simulator and persistent PGlite store are for synthetic testing only. Never expose this server publicly. See [Mobile](docs/MOBILE.md) for device setup.

## Stage a hosted release

1. Create a separate, empty Supabase staging project. The supplied project was for the prior app, so keep it unchanged and create a fresh Kinefold project. Follow [Database setup](docs/DATABASE.md).
2. Enable email/password, confirmation and authenticator MFA in Supabase. Configure SMTP and use the code placeholder `{{ .Token }}` for confirmation and recovery. Set the Site URL to the final HTTPS web origin. Test delivery, recovery, TOTP enrollment and sign-out.
3. Create one Render Node Web Service using [render.yaml](render.yaml). It serves both UI and API. The free template is for evaluation. Choose always-on hosting for scheduled work. Set SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and DATABASE_URL in the service environment. The build reads the first two as public configuration. Keep DATABASE_URL server-only. Do not add a Supabase service-role key. Gemini is not enabled for clinical use; see [Integrations](docs/INTEGRATIONS.md).
4. Build with `npm ci --include=dev && npm run build:release`, start with `npm start`, and require /api/ready to return 200. Use NODE_ENV=production. Verify TRUST_PROXY_HOPS against the actual network path. For a custom domain set APP_URL and API_PUBLIC_URL to the HTTPS origin without a path. Otherwise Render supplies its URL. For local hosted development see .env.example and .env.server.example. Keep secrets outside VITE variables.
5. Test with two fictional clinic owners and separate staff. Confirm isolation across patients, exports, calendar, payments and links. Test a failed network request, reconnect, logout and account recovery. Verify backups by restoring to a separate test instance. Run `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:postgres` and `npm run test:e2e` before promoting.
6. Review [Calendar](docs/CALENDAR.md), [Messages](docs/MESSAGES.md), [Reports](docs/REPORTS.md), [Import](docs/IMPORT.md) and [Exercise demonstrations](docs/EXERCISE_DEMONSTRATIONS.md). Start without messaging or Google credentials. Test each integration separately with authorized test identities. Clinical drafts use local text selection. The app intentionally keeps clinical AI disabled because the Gemini API terms exclude clinical practice. Review [Integrations](docs/INTEGRATIONS.md) before enabling any external provider.
7. Before real data, approve the hosting region, processor agreements, retention, deletion, incident response and restore procedures. Customize public/privacy.html with the operator identity and contact, rights and retention policy. Rotate previously exposed credentials. Test signed native builds on real devices and check printing, keyboard, links and background lock. Monitor readiness and failures without logging patient data. Retain the prior application artifact for rollback. Review migration compatibility before reverting.

Track implementation in IMPLEMENTATION_PLAN.md and PROGRESS.md.
