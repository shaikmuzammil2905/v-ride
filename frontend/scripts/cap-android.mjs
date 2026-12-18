import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const target = process.argv[2];
const buildOnly = process.argv.includes('--build-only');

if (!['customer', 'partner'].includes(target)) {
  console.error('Usage: node scripts/cap-android.mjs <customer|partner> [--build-only]');
  process.exit(1);
}

const sourceConfig = path.join(rootDir, `capacitor.${target}.config.json`);
const activeConfig = path.join(rootDir, 'capacitor.config.json');
const androidDir = path.join(rootDir, `android-${target}`);

fs.copyFileSync(sourceConfig, activeConfig);
console.log(`[cap-android] Activated ${path.basename(sourceConfig)}`);

const apiUrl = process.env.VITE_API_URL || 'https://vridee.com/api';
console.log(`[cap-android] Building Vite bundle with VITE_APP_MODE=${target} and VITE_API_URL=${apiUrl}...`);
execSync('npx vite build', {
  cwd: rootDir,
  stdio: 'inherit',
  env: {
    ...process.env,
    VITE_APP_MODE: target,
    VITE_API_URL: apiUrl
  }
});

if (buildOnly) {
  console.log(`[cap-android] Build-only complete for ${target}.`);
  process.exit(0);
}

if (!fs.existsSync(androidDir)) {
  console.log(`[cap-android] Creating Android project at android-${target}...`);
  execSync('npx cap add android', { cwd: rootDir, stdio: 'inherit' });
} else {
  console.log(`[cap-android] Syncing Android project at android-${target}...`);
  execSync('npx cap sync android', { cwd: rootDir, stdio: 'inherit' });
}

// Ensure required AndroidManifest.xml permissions are present
const manifestPath = path.join(androidDir, 'app', 'src', 'main', 'AndroidManifest.xml');
if (fs.existsSync(manifestPath)) {
  let manifest = fs.readFileSync(manifestPath, 'utf8');
  const commonPerms = [
    'android.permission.ACCESS_FINE_LOCATION',
    'android.permission.ACCESS_COARSE_LOCATION',
    'android.permission.CAMERA',
    'android.permission.POST_NOTIFICATIONS'
  ];
  const partnerPerms = [
    'android.permission.ACCESS_BACKGROUND_LOCATION',
    'android.permission.FOREGROUND_SERVICE',
    'android.permission.FOREGROUND_SERVICE_LOCATION'
  ];
  const requiredPerms = target === 'partner' ? [...commonPerms, ...partnerPerms] : commonPerms;

  const missingTags = requiredPerms
    .filter((perm) => !manifest.includes(perm))
    .map((perm) => `    <uses-permission android:name="${perm}" />`);

  if (missingTags.length > 0) {
    manifest = manifest.replace(
      '<application',
      `${missingTags.join('\n')}\n\n    <application`
    );
    console.log(`[cap-android] Added ${missingTags.length} permissions to ${path.relative(rootDir, manifestPath)}`);
  }

  // Ensure Android 11+ <queries> for UPI apps (GPay/PhonePe/Paytm), Google Maps, and Dialer
  if (!manifest.includes('<queries>')) {
    const queriesBlock = `    <queries>
        <intent>
            <action android:name="android.intent.action.VIEW" />
            <data android:scheme="upi" />
        </intent>
        <intent>
            <action android:name="android.intent.action.VIEW" />
            <data android:scheme="tez" />
        </intent>
        <intent>
            <action android:name="android.intent.action.VIEW" />
            <data android:scheme="phonepe" />
        </intent>
        <intent>
            <action android:name="android.intent.action.VIEW" />
            <data android:scheme="paytmmp" />
        </intent>
        <intent>
            <action android:name="android.intent.action.VIEW" />
            <data android:scheme="geo" />
        </intent>
        <intent>
            <action android:name="android.intent.action.DIAL" />
            <data android:scheme="tel" />
        </intent>
    </queries>\n\n    <application`;
    manifest = manifest.replace('<application', queriesBlock);
    console.log(`[cap-android] Added UPI/Maps/Dialer <queries> to ${path.relative(rootDir, manifestPath)}`);
  }

  fs.writeFileSync(manifestPath, manifest, 'utf8');
}

console.log(`[cap-android] Done! Open android-${target} in Android Studio to build APK/AAB.`);
