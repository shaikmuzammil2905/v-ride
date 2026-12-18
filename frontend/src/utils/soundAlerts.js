// Web Audio API notification & order/ride ringtone utility (works in Web + Capacitor Android WebView)

const SOUND_PREF_KEY = 'vride_sound_enabled';
let sharedAudioCtx = null;
let unlockBound = false;

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function isSoundEnabled() {
  try {
    return localStorage.getItem(SOUND_PREF_KEY) !== '0';
  } catch {
    return true;
  }
}

export function setSoundEnabled(enabled) {
  try {
    localStorage.setItem(SOUND_PREF_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage error
  }
  if (enabled) {
    getAudioContext();
  }
}

/**
 * Unlock browser/WebView AudioContext on the user's first tap or click.
 */
export function initSoundUnlock() {
  if (typeof window === 'undefined' || unlockBound) return;
  unlockBound = true;
  const unlock = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
}

function playToneSequence(notes = []) {
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  let offset = ctx.currentTime + 0.02;
  notes.forEach(({ freq, duration = 0.14, gap = 0.04, gain = 0.18, type = 'sine' }) => {
    try {
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, offset);

      amp.gain.setValueAtTime(0.001, offset);
      amp.gain.exponentialRampToValueAtTime(gain, offset + 0.015);
      amp.gain.exponentialRampToValueAtTime(0.001, offset + duration);

      osc.connect(amp);
      amp.connect(ctx.destination);
      osc.start(offset);
      osc.stop(offset + duration + 0.01);
    } catch {
      // ignore audio scheduling errors
    }
    offset += duration + gap;
  });
}

/**
 * Play a distinct chime for Rider requests, Vendor orders, or Customer updates.
 */
export function playNotificationChime(kind = 'customer_update') {
  if (!isSoundEnabled()) return;
  if (kind === 'rider_request') {
    // Energetic 3-note Rapido-style alert
    playToneSequence([
      { freq: 880, duration: 0.13, gap: 0.04, gain: 0.22, type: 'triangle' },
      { freq: 1174.66, duration: 0.13, gap: 0.04, gain: 0.24, type: 'triangle' },
      { freq: 1318.51, duration: 0.22, gap: 0.06, gain: 0.24, type: 'triangle' }
    ]);
    return;
  }
  if (kind === 'vendor_order') {
    // Crisp 2-tone kitchen bell chime
    playToneSequence([
      { freq: 784, duration: 0.16, gap: 0.05, gain: 0.22, type: 'sine' },
      { freq: 1046.5, duration: 0.24, gap: 0.05, gain: 0.24, type: 'sine' }
    ]);
    return;
  }
  // Soft 2-note customer notification ding
  playToneSequence([
    { freq: 659.25, duration: 0.11, gap: 0.03, gain: 0.15, type: 'sine' },
    { freq: 880, duration: 0.16, gap: 0.03, gain: 0.16, type: 'sine' }
  ]);
}
