const fs = require('node:fs');
const assert = require('node:assert/strict');
const customer = fs.readFileSync('public/auth.js', 'utf8');
const driver = fs.readFileSync('apps/driver/public/auth.js', 'utf8');
const edge = fs.readFileSync('supabase/functions/account-pin/index.ts', 'utf8');
const migration = fs.readFileSync('supabase/migrations/20261111091349_add_customer_driver_login_pins.sql', 'utf8');
const hardening = fs.readFileSync('supabase/migrations/20261111092135_harden_account_login_pin_search_path.sql', 'utf8');

for (const [name, source, app] of [['Customer', customer, 'customer'], ['Driver', driver, 'driver']]) {
  assert.match(source, /Use 6-digit PIN/, name + ' login must expose PIN mode');
  assert.match(source, /remembered(?:CustomerEmail|PinAccount)\(\)/, name + ' must remember the verified email on this device');
  assert.match(source, new RegExp("action: 'login', app_type: '" + app + "'"), name + ' PIN login must call the matching app scope');
  assert.match(source, new RegExp("action: 'status', app_type: '" + app + "'"), name + ' account settings must load PIN status');
  assert.match(source, new RegExp("action: 'set', app_type: '" + app + "'"), name + ' account settings must set/change PIN');
  assert.match(source, /Confirm account password/, name + ' PIN changes must require password confirmation');
  assert.match(source, /refreshPinPanel\(session\)/, name + ' must mount the PIN controls after account validation');
}
assert.match(edge, /verify_account_login_pin/);
assert.match(edge, /set_account_login_pin/);
assert.match(edge, /auth\.admin\.generateLink/);
assert.match(edge, /auth\.verifyOtp/);
assert.match(edge, /reauthData\.user\?\.id !== authData\.user\.id/);
assert.match(migration, /private\.account_login_pins/);
assert.match(migration, /extensions\.crypt\(p_pin/);
assert.match(migration, /v_attempts\s*>=\s*5/);
assert.match(migration, /interval '15 minutes'/);
assert.match(hardening, /set search_path = pg_catalog/);
process.stdout.write('Customer and Driver web PIN controls static checks passed.\\n');
