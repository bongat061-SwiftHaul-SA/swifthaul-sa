const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'dist');
fs.rmSync(output, { recursive: true, force: true });

// Materialise shared assets into each app before creating its independent web bundle.
execFileSync(process.execPath, [path.join(__dirname, 'prepare-sites.cjs')], { cwd: root, stdio: 'inherit' });
fs.mkdirSync(output, { recursive: true });
for (const app of ['customer', 'driver', 'company']) {
  const source = app === 'customer'
    ? path.join(root, 'public')
    : path.join(root, 'apps', app, 'public');
  const target = path.join(output, app);
  fs.cpSync(source, target, { recursive: true });
  // Driver and Company were originally hosted three directory levels below
  // the site root. In the GitHub Pages preview they live one level below it,
  // so normalize their root-shared asset and landing-page links in the output.
  if (app !== 'customer') {
    const rewriteNestedPaths = (directory) => {
      for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
        const file = path.join(directory, entry.name);
        if (entry.isDirectory()) rewriteNestedPaths(file);
        else if (entry.isFile() && entry.name.endsWith('.html')) {
          const html = fs.readFileSync(file, 'utf8');
          fs.writeFileSync(file, html.replaceAll('../../../', '../'));
        }
      }
    };
    rewriteNestedPaths(target);
  }
  // The Customer app has a dedicated customer.html entry point. Keep the
  // directory default (index.html) identical so browser visitors cannot land
  // on an older booking form when they open /customer/ instead.
  if (app === 'customer') {
    fs.copyFileSync(path.join(source, 'customer.html'), path.join(target, 'index.html'));
    // The root 404 page links into the Customer bundle; inside /customer/ use local paths.
    const customer404 = path.join(target, '404.html');
    if (fs.existsSync(customer404)) {
      const page = fs.readFileSync(customer404, 'utf8')
        .replaceAll('customer/customer.html', 'customer.html')
        .replaceAll('customer/track.html', 'track.html');
      fs.writeFileSync(customer404, page);
    }
  }
}
 
// Driver and Company retain root-relative shared map modules in their HTML entry points.
fs.cpSync(path.join(root, 'public'), path.join(output, 'public'), { recursive: true });
const sharedLiveLocation = path.join(root, 'public', 'live-location-view.js');
if (fs.existsSync(sharedLiveLocation)) fs.copyFileSync(sharedLiveLocation, path.join(output, 'live-location-view.js'));
const sharedMapContext = path.join(root, 'public', 'map-context.js');
if (fs.existsSync(sharedMapContext)) fs.copyFileSync(sharedMapContext, path.join(output, 'map-context.js'));
// Publish the public marketing landing page at the site root while keeping the
// three app bundles in their existing /customer, /driver and /company paths.
// Publish the POPIA Privacy Policy at /privacy/ for all three platform footers.\nfs.cpSync(path.join(root, 'privacy'), path.join(output, 'privacy'), { recursive: true });\n\nconst landingSource = path.join(root, 'website');
const landingTarget = path.join(output, 'landing');
fs.cpSync(landingSource, landingTarget, { recursive: true });
fs.copyFileSync(path.join(landingSource, 'index.html'), path.join(output, 'index.html'));

fs.copyFileSync(path.join(root, 'public', '404.html'), path.join(output, '404.html'));
fs.rmSync(path.join(output, 'public', '404.html'), { force: true });

// Give every published build a unique asset URL so mobile browsers and installed
// PWAs cannot keep rendering stale CSS or JavaScript after a successful deploy.
const buildId = execFileSync('git', ['rev-parse', '--short=12', 'HEAD'], {
  cwd: root,
  encoding: 'utf8'
}).trim();

function refreshAssetCacheKeys(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      refreshAssetCacheKeys(file);
      continue;
    }
    if (entry.isFile() && entry.name.endsWith('.html')) {
      const html = fs.readFileSync(file, 'utf8');
      const refreshed = html.replace(
        /(\b(?:src|href)\s*=\s*)(["'])(?!https?:|\/\/|data:|#)([^"']+?\.(?:js|css))(?:\?([^"'#]*))?(#[^"']*)?\2/gi,
        (_match, attribute, quote, assetPath, query = '', hash = '') => {
          const params = new URLSearchParams(query);
          params.set('build', buildId);
          return attribute + quote + assetPath + '?' + params.toString() + hash + quote;
        }
      );
      if (refreshed !== html) fs.writeFileSync(file, refreshed);
    } else if (entry.isFile() && entry.name === 'sw.js') {
      const worker = fs.readFileSync(file, 'utf8').replace(
        /const CACHE = ['"]swifthaul-shell-[^'"]+['"]/,
        `const CACHE = 'swifthaul-shell-${buildId}'`
      );
      fs.writeFileSync(file, worker);
    }
  }
}

refreshAssetCacheKeys(output);
fs.writeFileSync(path.join(output, '.nojekyll'), '');
console.log(`Three independent SwiftHaul web bundles assembled in dist/customer, dist/driver and dist/company (asset build ${buildId}).`);
