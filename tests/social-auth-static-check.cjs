const fs = require('node:fs');
const assert = require('node:assert/strict');
const read = path => fs.readFileSync(path, 'utf8');

const customer = read('public/auth.js');
const driver = read('apps/driver/public/auth.js');
const company = read('apps/company/public/auth.js');
const customerHtml = read('public/customer.html');
const driverHtml = read('apps/driver/public/index.html');
const companyHtml = read('apps/company/public/index.html');

for (const [name, source] of [['Customer', customer], ['Driver', driver]]) {
  assert.match(source, /@supabase\/supabase-js@2\.105\.0/, name + ' must use the Supabase SDK version that supports passkeys');
  assert.match(source, /experimental:\s*\{\s*passkey:\s*true\s*\}/, name + ' must explicitly enable experimental passkey support');
  assert.match(source, /signInWithOAuth\(\{\s*provider:\s*'google'/, name + ' must provide Google account sign-in');
  assert.match(source, /signInWithPasskey\(/, name + ' must provide passkey sign-in');
  assert.match(source, /registerPasskey\(/, name + ' must allow an authenticated user to register a device passkey');
}
assert.match(driver, /driver-signup-intent/, 'Driver-first signup must create a server-issued signup intent');
assert.match(driver, /driver-signup-claim/, 'Driver-first signup must claim its role through the protected server endpoint');
assert.match(driver, /driver_signup_intent/, 'The Driver OAuth callback must retain the one-time signup intent');
assert.match(driver, /user\.role !== 'driver'/, 'Driver access must validate the server-assigned Driver role');
assert.match(driver, /!user\.driverProfile/, 'New Drivers without an application profile must be routed to Account onboarding');
assert.match(read('supabase/functions/driver-signup-claim/index.ts'), /email_confirmation_required/, 'Driver role claim must require a confirmed identity');
assert.match(read('supabase/functions/driver-signup-claim/index.ts'), /claim_driver_signup_intent/, 'Driver role claim must use the one-time database intent');
assert.match(read('supabase/migrations/20261205000300_secure_driver_oauth_signup.sql'), /consumed_at is null[\s\S]*expires_at>now\(\)/, 'Driver signup intent must be single-use and time-limited');
assert.match(read('apps/driver/public/driver-application.js'), /license_number/, 'Driver onboarding must collect the required licence number');
assert.match(read('supabase/functions/driver-onboarding/index.ts'), /driver_profiles"\)\.upsert\(/, 'Driver profile must be created only after validated application submission');

assert.doesNotMatch(company, /signInWithOAuth\(|signInWithPasskey\(|registerPasskey\(/, 'Company Admin must keep its existing stronger email/password authentication');
assert.doesNotMatch(companyHtml, /Continue with Google|fingerprint|passkey|data-social-provider/, 'Company Admin sign-in page must not expose Customer/Driver social or passkey controls');
assert.doesNotMatch(customerHtml, /data-social-provider="apple"/, 'Customer app must not show an unrequested Apple sign-in option');
assert.doesNotMatch(driverHtml, /data-social-provider="apple"/, 'Driver app must not show an unrequested Apple sign-in option');
assert.match(company, /\['admin','dispatcher'\]/, 'Company Admin must retain its existing role gate');
assert.doesNotMatch(customer + driver + company, /SUPABASE_SERVICE_ROLE_KEY/, 'Client authentication code must not expose service-role credentials');

process.stdout.write('Customer/Driver Google and passkey auth, secure Driver-first onboarding, and Company Admin isolation checks passed.\\n');
