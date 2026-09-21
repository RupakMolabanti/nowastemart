/**
 * Copy dist/ into apps/www/app for Azure Static Web Apps hosting at /app/.
 */
const fs = require('fs');
const path = require('path');

const dist = path.join(__dirname, '..', 'dist');
const target = path.join(__dirname, '..', '..', 'www', 'app');

if (!fs.existsSync(dist)) {
  console.error('dist/ not found. Run npm run build:pwa first.');
  process.exit(1);
}

fs.rmSync(target, { recursive: true, force: true });
fs.mkdirSync(target, { recursive: true });

function copyRecursive(src, dest) {
  const st = fs.statSync(src);
  if (st.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const name of fs.readdirSync(src)) {
      copyRecursive(path.join(src, name), path.join(dest, name));
    }
  } else {
    fs.copyFileSync(src, dest);
  }
}

copyRecursive(dist, target);
console.log('Published PWA to', target);