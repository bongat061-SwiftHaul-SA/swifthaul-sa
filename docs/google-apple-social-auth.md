# Customer and Driver Google sign-in and passkeys

This staging build adds Google sign-in and optional passkey authentication to the Customer and Driver apps only. Company Admin is deliberately excluded and retains its existing email/password sign-in and role checks. Driver six-digit PIN sign-in also remains available.

## Account behaviour

- **Customer:** Continue with Google signs in to an existing Customer account or creates a new Customer account. Email/password remains available.
- **Driver:** Continue with Google starts a short-lived, one-time Driver signup intent before the OAuth redirect. After Google confirms the identity, the server claims the Driver role. The new Driver enters the account page and completes the existing application and document upload workflow. No Driver profile is created until the application has passed server-side validation. The account stays offline and cannot accept deliveries until Company Admin approval.
- **Passkeys:** A signed-in, email-confirmed Customer or Driver may register a passkey. Future sign-in uses the device authenticator: fingerprint, face, device PIN/screen lock or a security key. SwiftHaul never receives or stores biometric data. Unsupported devices can continue with Google, email/password or Driver PIN.
- **Company Admin:** No Google or passkey controls are added to the Company Admin app. Its existing email/password and admin/dispatcher role validation remain unchanged.

## Staging Supabase project

All setup and testing must use the staging Supabase project:

- Project ref: `tagkbropgzthsbjlhyvz`
- Supabase URL: `https://tagkbropgzthsbjlhyvz.supabase.co`
- Google OAuth callback: `https://tagkbropgzthsbjlhyvz.supabase.co/auth/v1/callback`

Do not configure or deploy these changes to the production project `jikstpnvsdjhcibtjilp`.

## Google provider setup

1. In Google Cloud Console, create an OAuth Client ID with application type **Web application**.
2. Add the exact JavaScript origins used by the Customer and Driver staging preview pages. Do not add Company Admin as a sign-in surface.
3. Add the staging callback URI shown above as an Authorized redirect URI.
4. In the staging Supabase dashboard, open **Authentication → Providers → Google**, enable Google and enter the OAuth Client ID and Client Secret.
5. In **Authentication → URL Configuration**, add the exact Customer and Driver staging callback URLs to the redirect allow-list.
6. Keep the Google Client Secret in Supabase only. Never commit it to GitHub or paste it into chat.

When the final Namhost routes are ready, the production redirect allow-list will need the exact URLs:
- `https://swifthaul-sa.co.za/customer/`
- `https://swifthaul-sa.co.za/driver/`

Those production URLs must be configured in the production Supabase project only after the separate production release is approved.

## Passkey setup

1. In the staging Supabase dashboard, open **Authentication → Passkeys** and enable the feature.
2. Set the relying-party ID to `swifthaul-sa.co.za` only when the passkey flow is served from that final domain. For staging preview testing, use the exact registrable domain of the staging host instead.
3. Add the exact Customer and Driver origins to the passkey origin allow-list.
4. Keep Company Admin excluded.

The app uses Supabase JS 2.105.0 with the experimental passkey option enabled. The feature remains unavailable until the staging Supabase Passkeys settings are configured.

## Driver-first security

The Driver signup intent is generated server-side, expires after ten minutes and can be consumed once. The server requires a confirmed Auth identity and an eligible new Customer profile before changing its role to Driver. The browser cannot set its own role. Driver application validation remains server-side, and the profile is created offline/pending only after the required fields and documents pass validation.

## Admin signup alerts

Customer and Driver registration events are recorded once in the staging database. Push delivery is sent to active Company Admin accounts that have subscribed their device. On Android, sign in to Company Admin and choose **Enable alerts**, then allow notifications in Chrome. Web Push can arrive while the browser/app is in the background, subject to Android and browser notification settings. A device must subscribe before it can receive push alerts.

## Test checklist

1. Customer: Google sign-in creates or restores a Customer account; email/password and PIN flows still work; passkey can be registered and used on a supported device.
2. Driver: Google-first signup claims Driver role, opens Account onboarding, and stays offline until application approval; email/password and six-digit PIN remain available.
3. Company Admin: Google and passkey controls are absent; existing email/password login and role gate remain unchanged.
4. New Customer and Driver registrations create one Admin notification event and send push alerts to subscribed Company Admin devices.
5. Confirm an unapproved Driver cannot go online or accept deliveries.
6. Keep production auth configuration, database and deployment unchanged until staging tests pass and a separate production release is approved.
