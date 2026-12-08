const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..', 'dist');
const errors = [];
const htmlFiles = [];

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(file);
    else if (entry.isFile() && entry.name.endsWith('.html')) htmlFiles.push(file);
  }
}
if (!fs.existsSync(root)) throw new Error('dist/ is missing; run build-pages.cjs first.');
walk(root);

for (const htmlFile of htmlFiles) {
  const html = fs.readFileSync(htmlFile, 'utf8');
  for (const match of html.matchAll(/(?:src|href)\s*=\s*["']([^"'#]+)["']/gi)) {
    const raw = match[1].trim();
    if (!raw || raw.startsWith('?') || /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(raw)) continue;
    let pathname;
    try { pathname = decodeURIComponent(raw.split(/[?#]/, 1)[0]); }
    catch { errors.push(`${path.relative(root, htmlFile)}: invalid URL encoding in ${raw}`); continue; }
    if (!pathname) continue;
    const target = raw.startsWith('/')
      ? path.resolve(root, pathname.replace(/^\/+/, ''))
      : path.resolve(path.dirname(htmlFile), pathname);
    if (target !== root && !target.startsWith(root + path.sep)) {
      errors.push(`${path.relative(root, htmlFile)}: reference escapes dist/: ${raw}`);
      continue;
    }
    if (fs.existsSync(target)) {
      if (fs.statSync(target).isDirectory() && !fs.existsSync(path.join(target, 'index.html'))) {
        errors.push(`${path.relative(root, htmlFile)}: directory has no index.html: ${raw}`);
      }
    } else {
      errors.push(`${path.relative(root, htmlFile)}: missing local asset: ${raw}`);
    }
  }
}
const sourceRoot = path.resolve(__dirname, '..');
function readSource(relative) {
  const file = path.join(sourceRoot, relative);
  if (!fs.existsSync(file)) {
    errors.push(`missing required source file: ${relative}`);
    return '';
  }
  return fs.readFileSync(file, 'utf8');
}
function requireText(source, relative, needle, label) {
  if (!source.includes(needle)) errors.push(`${relative}: missing ${label}`);
}
function forbidText(source, relative, needle, label) {
  if (source.includes(needle)) errors.push(`${relative}: unexpected ${label}`);
}

// Driver Dash must remain playable offline, persist its local best score,
// and use a fullscreen viewport on browsers that support the Fullscreen API.
const dashJs = readSource('public/driver-dash.js');
const dashCss = readSource('public/driver-dash.css');
const offlineDashJs = readSource('public/driver-dash-offline.js');
const offlinePage = readSource('public/offline.html');
const serviceWorker = readSource('public/sw.js');
requireText(serviceWorker, 'public/sw.js', 'swifthaul-shell-v6', 'offline cache version refresh');
requireText(serviceWorker, 'public/sw.js', 'driver-dash-offline.js', 'offline game asset precache');
requireText(serviceWorker, 'public/sw.js', 'offline.html', 'offline fallback page precache');
requireText(offlineDashJs, 'public/driver-dash-offline.js', 'gamePanel.requestFullscreen', 'offline game fullscreen launch');
requireText(offlinePage, 'public/offline.html', '100dvh', 'offline full-screen mobile viewport');
requireText(offlinePage, 'public/offline.html', ':fullscreen', 'offline fullscreen styling');
const androidWorkflow = readSource('.github/workflows/android-apks.yml');
requireText(androidWorkflow, '.github/workflows/android-apks.yml', 'ca-app-pub-3147406245010207~6916972457', 'Customer Android AdMob App ID');
requireText(androidWorkflow, '.github/workflows/android-apks.yml', 'com.google.android.gms.ads.APPLICATION_ID', 'native Android AdMob manifest metadata');
requireText(androidWorkflow, '.github/workflows/android-apks.yml', 'staging/driver-dash-stages-boosts', 'APK build trigger for canonical staging branch');
requireText(androidWorkflow, '.github/workflows/android-apks.yml', 'grep -Fq', 'generated manifest App ID assertion');
requireText(dashJs, 'public/driver-dash.js', 'overlay.requestFullscreen', 'Fullscreen API launch');
requireText(dashJs, 'public/driver-dash.js', 'driver-dash-immersive', 'immersive fullscreen fallback');
requireText(dashJs, 'public/driver-dash.js', 'localStorage.setItem', 'local best-score persistence');
requireText(dashJs, 'public/driver-dash.js', 'Rewards connection unavailable', 'offline fun-only fallback');
requireText(dashCss, 'public/driver-dash.css', '100dvh', 'dynamic full-height mobile layout');

// Keep only the approved rewarded-video and rewarded-interstitial placements.
// Ordinary interstitial placement 8038482432 must never return to this game.
const admobClient = readSource('public/admob-native-entry.js');
const rewardsFunction = readSource('supabase/functions/customer-dash-rewards/index.ts');
const ssvFunction = readSource('supabase/functions/admob-reward-ssv/index.ts');
const rewardsMigration = readSource('supabase/migrations/20261207000432_allow_rewarded_interstitial_ad_units.sql');
for (const unit of ['ca-app-pub-3147406245010207/3903796306', 'ca-app-pub-3147406245010207/6387479095']) {
  requireText(admobClient, 'public/admob-native-entry.js', unit, 'approved rewarded ad unit');
  requireText(rewardsFunction, 'supabase/functions/customer-dash-rewards/index.ts', unit, 'server-approved rewarded ad unit');
  requireText(ssvFunction, 'supabase/functions/admob-reward-ssv/index.ts', unit, 'SSV-approved rewarded ad unit');
}
requireText(admobClient, 'public/admob-native-entry.js', 'verifyReward(sessionId', 'server-verified reward credit');
requireText(admobClient, 'public/admob-native-entry.js', 'Game Boost Points', 'separate non-cash AdMob reward wording');
requireText(rewardsFunction, 'supabase/functions/customer-dash-rewards/index.ts', 'game_boost_points', 'Game Boost balance in customer reward summary');
requireText(dashJs, 'public/driver-dash.js', 'data-game-boost-balance', 'visible Game Boost balance');
requireText(dashJs, 'public/driver-dash.js', 'data-game-boost-locked', 'locked Game Boost shop before first verified ad');
requireText(dashJs, 'public/driver-dash.js', 'gameBoostShop.hidden=boostPoints<=0', 'shop only visible with earned Game Boost balance');
requireText(dashJs, 'public/driver-dash.js', 'Extra retry or life', 'non-cash retry benefit');
requireText(dashJs, 'public/driver-dash.js', 'Skip a difficult practice stage', 'non-cash practice-stage benefit');
requireText(rewardsMigration, 'supabase/migrations/20261207000432_allow_rewarded_interstitial_ad_units.sql', 'game_boost_points = game_boost_points + 300', 'separate Game Boost Points credit');
forbidText(rewardsMigration, 'supabase/migrations/20261207000432_allow_rewarded_interstitial_ad_units.sql', 'available_points = available_points + 300', 'AdMob points added to cashable Dash Rewards');
forbidText(rewardsMigration, 'supabase/migrations/20261207000432_allow_rewarded_interstitial_ad_units.sql', 'lifetime_points = lifetime_points + 300', 'AdMob points added to lifetime Dash Rewards');
requireText(admobClient, 'public/admob-native-entry.js', 'rewarded-interstitial', 'rewarded-interstitial placement');
requireText(rewardsFunction, 'supabase/functions/customer-dash-rewards/index.ts', 'p_ad_unit_id:adUnitId', 'per-placement server-side session binding');
requireText(rewardsMigration, 'supabase/migrations/20261207000432_allow_rewarded_interstitial_ad_units.sql', 'p_ad_unit_id not in', 'database allow-list for rewarded ad units');
requireText(rewardsMigration, 'supabase/migrations/20261207000432_allow_rewarded_interstitial_ad_units.sql', 'p_reward_amount is distinct from 300', 'strict verified reward amount');
forbidText(rewardsMigration, 'supabase/migrations/20261207000432_allow_rewarded_interstitial_ad_units.sql', '8038482432', 'ordinary interstitial in database reward allow-list');
requireText(ssvFunction, 'supabase/functions/admob-reward-ssv/index.ts', 'params.get("ad_unit")==="1234567890"', 'synthetic dashboard verification ad unit');
requireText(ssvFunction, 'supabase/functions/admob-reward-ssv/index.ts', '["Reward","Dash points"]', 'generic and configured dashboard reward labels');
requireText(ssvFunction, 'supabase/functions/admob-reward-ssv/index.ts', 'verification_test:true,credited:0', 'non-crediting dashboard probe response');
requireText(ssvFunction, 'supabase/functions/admob-reward-ssv/index.ts', 'Number.isInteger(keyId)', 'numeric AdMob key ID validation');
requireText(ssvFunction, 'supabase/functions/admob-reward-ssv/index.ts', 'Number.isFinite(timestampValue)', 'numeric callback timestamp validation');
const probePosition = ssvFunction.indexOf('params.get("ad_unit")==="1234567890"');
const signedCallbackPosition = ssvFunction.indexOf('await verifyCallback(req)');
if (probePosition < 0 || signedCallbackPosition < 0 || signedCallbackPosition > probePosition) {
  errors.push('AdMob SSV: dashboard probe must be acknowledged only after signature verification');
}
forbidText(admobClient, 'public/admob-native-entry.js', 'ca-app-pub-3147406245010207/8038482432', 'ordinary interstitial ad unit');
forbidText(admobClient, 'public/admob-native-entry.js', 'AdMob.prepareInterstitial', 'ordinary interstitial placement');

if (errors.length) {
  console.error('SwiftHaul asset and feature verification failed:');
  for (const error of errors) console.error(' - ' + error);
  process.exit(1);
}
console.log(`Verified local assets in ${htmlFiles.length} HTML files plus Driver Dash offline/fullscreen and AdMob reward safeguards.`);
