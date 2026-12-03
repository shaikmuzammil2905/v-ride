const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const frontendDir = path.join(__dirname, 'frontend');
const frontendNodeModules = path.join(frontendDir, 'node_modules');
const binName = process.platform === 'win32' ? 'vite.cmd' : 'vite';
const viteBin = path.join(frontendNodeModules, '.bin', binName);
const rootViteBin = path.join(__dirname, 'node_modules', '.bin', binName);

// Check if vite binary exists in frontend or hoisted workspace root node_modules
if (!fs.existsSync(viteBin) && !fs.existsSync(rootViteBin)) {
  console.log('Frontend dependencies not found. Installing in frontend...');
  try {
    execSync('npm install', { cwd: frontendDir, stdio: 'inherit' });
  } catch (err) {
    console.error('npm install in frontend failed:', err.message);
  }
}

console.log('Running frontend build...');
execSync('npm run build', { cwd: frontendDir, stdio: 'inherit' });
