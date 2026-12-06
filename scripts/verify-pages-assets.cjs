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
      ? path.resolve(root, pathname.replace(/^\\/+/, ''))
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
if (errors.length) {
  console.error('Local HTML asset verification failed:');
  for (const error of errors) console.error(' - ' + error);
  process.exit(1);
}
console.log(`Verified local src/href references in ${htmlFiles.length} HTML files.`);
