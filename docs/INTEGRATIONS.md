# Integrations and safe release configuration

Kinefold keeps credentials on the Express server. Only the Supabase URL and publishable key are included in the web or mobile client.

## Clinical assistant

The app intentionally does not send clinical information to Gemini. Google's current Gemini API Additional Terms prohibit using Gemini API or AI Studio in clinical practice or to provide medical advice. The live terms also say Unpaid Services may use submitted prompts and responses to improve products and advise against sending sensitive, confidential, or personal information. See [Gemini API Additional Terms](https://ai.google.dev/gemini-api/terms).

The visit editor continues to support ordinary notes and the local Visit guide. The Gemini-backed generated assessment and treatment assistant remains disabled in the UI and API. Do not add a Gemini key to Render for this feature. Reconsider only after selecting a provider and plan whose written terms explicitly permit this clinical use, privacy and data-processing review is complete, the clinician has a clear disclosure and control, and the feature has been independently validated. Do not claim clinical compliance based on provider selection alone.

## WhatsApp through Twilio

The existing Express service sends and receives WhatsApp messages through Twilio. The server verifies signed inbound callbacks, keeps a per-clinic phone-number mapping, checks patient consent and conversation eligibility, queues delivery and records delivery status. Twilio and Meta require explicit opt-in; business-initiated notifications outside a 24-hour customer-service window require an approved template. See [Twilio WhatsApp overview](https://www.twilio.com/docs/whatsapp/api) and [WhatsApp key concepts](https://www.twilio.com/docs/whatsapp/key-concepts).

To enable it, the operator must have an approved WhatsApp sender and approved Content Template SID. Configure these server-only variables in Render:

```text
TWILIO_ENABLED=true
TWILIO_ACCOUNT_SID=AC…
TWILIO_AUTH_TOKEN=…
TWILIO_CHANNELS={"<clinic-uuid>":{"number":"+<international-number>","template":"HX<approved-content-sid>"}}
API_PUBLIC_URL=https://<service-domain>
```

Use the clinic's real UUID, E.164 sender number, and approved Content SID. Do not paste credentials into chat, source control, Vite variables, or the database. Configure the sender's inbound webhook as `POST https://<service-domain>/api/whatsapp/incoming`. Status callback URLs are generated per outbound submission. The signature check requires the exact public origin and path. Read [Messages](MESSAGES.md) before enabling delivery. Twilio and Meta charges may apply; confirm current rates and message categories with both providers.

The app's WhatsApp status in Settings is sourced from the server's active practice mapping. `connected` means the server has a configured sender; `automated` means the approved reminder template is present. It cannot prove that a provider account is in good standing or that a specific message reached the patient's device. Review delivery states in the inbox.

## Google Calendar

Calendar OAuth credentials and refresh-token encryption stay server-side. Configure the client ID, secret, callback URL, and application encryption key only in Render. Follow [Calendar setup](CALENDAR.md) and validate with a dedicated Google test account. Google OAuth publishing status and production verification are controlled in the Google Cloud project.

## Staff invitations

Clinic admins create a seven-day invitation by email and role. They share the sign-in address and exact invited email with the colleague. The colleague creates and owns their password, signs in, and accepts the invitation. Kinefold does not create a temporary password or send an invitation email. Withdraw expired or incorrect invitations from Team. Email confirmation, if enabled in Supabase, must be completed before acceptance.

This keeps the current demo flow simple and avoids administrator access to staff passwords. Before clinic-wide rollout, configure reliable SMTP, test onboarding and recovery, and decide whether invitation email delivery is worth adding.

## Platform administration

There is no cross-clinic super-admin screen. For the current physician review and demo, do not add one. Exercise content is versioned with the application and reviewed through code changes. A future content-review workflow can be considered when multiple clinic customers need it. If platform support is later required, separate it from clinic roles, restrict it to operational metadata, keep clinical records inaccessible by default, and audit every privileged access.
