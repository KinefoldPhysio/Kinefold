// Supabase JS checks key prefixes with startsWith. Exclude only that exact
// comparison, so credentials and unexpected bare prefixes still fail the gate.
export function hasPrivateConfig(content) {
  const scanned = content.replace(/\.startsWith\((["'`])sb_secret_\1\)/g, '')
  return /sb_secret_|-----BEGIN (?:RSA |EC )?PRIVATE KEY-----|SUPABASE_SERVICE_ROLE_KEY|GOOGLE_CLIENT_SECRET|GOOGLE_TOKEN_ENCRYPTION_KEY|GEMINI_API_KEY|FCM_SERVICE_ACCOUNT_JSON|APNS_PRIVATE_KEY|TWILIO_AUTH_TOKEN|postgres(ql)?:\/\/|DATABASE_URL|pm-sandbox|\/api\/local\/|CLINIC_TEMPLATE_FILE/.test(
    scanned,
  )
}
