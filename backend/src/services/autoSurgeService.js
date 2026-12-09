import { query } from '../config/db.js';

const weatherCache = new Map();
const WEATHER_TTL_MS = 10 * 60 * 1000;

const RAIN_WEATHER_CODES = new Set([
  51, 53, 55, 56, 57, // Drizzle
  61, 63, 65, 66, 67, // Rain
  80, 81, 82,         // Rain showers
  95, 96, 99          // Thunderstorm
]);

async function fetchWeatherStatus(lat = 17.385, lng = 78.4867) {
  const safeLat = Number.isFinite(Number(lat)) ? Number(lat).toFixed(2) : '17.39';
  const safeLng = Number.isFinite(Number(lng)) ? Number(lng).toFixed(2) : '78.49';
  const cacheKey = `${safeLat},${safeLng}`;
  const cached = weatherCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < WEATHER_TTL_MS) {
    return cached.data;
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${safeLat}&longitude=${safeLng}&current=temperature_2m,precipitation,rain,weather_code`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    const cur = json?.current || {};
    const rainMm = Number(cur.rain || 0);
    const precipMm = Number(cur.precipitation || 0);
    const code = Number(cur.weather_code || 0);
    const raining = rainMm > 0 || precipMm > 0.2 || RAIN_WEATHER_CODES.has(code);
    const data = {
      raining,
      rainMm,
      precipMm,
      weatherCode: code,
      tempC: cur.temperature_2m ?? null,
      source: 'open-meteo'
    };
    weatherCache.set(cacheKey, { fetchedAt: Date.now(), data });
    return data;
  } catch {
    return { raining: false, rainMm: 0, precipMm: 0, weatherCode: 0, tempC: null, source: 'fallback' };
  }
}

function isPeakHourIST() {
  const now = new Date();
  const istMinutes = ((now.getUTCHours() * 60 + now.getUTCMinutes() + 330) % 1440);
  const morningPeak = istMinutes >= 8 * 60 + 30 && istMinutes <= 10 * 60 + 30;
  const eveningPeak = istMinutes >= 17 * 60 + 30 && istMinutes <= 20 * 60 + 30;
  return morningPeak || eveningPeak;
}

export async function getAutoSurgeSnapshot({ lat = 17.385, lng = 78.4867 } = {}) {
  const [cfgRes, rideSearchRes, parcelSearchRes, onlineRidersRes, weather] = await Promise.all([
    query("SELECT value FROM app_settings WHERE key = 'global' LIMIT 1").catch(() => ({ rows: [] })),
    query("SELECT COUNT(*)::int AS cnt FROM rides WHERE status = 'searching'").catch(() => ({ rows: [{ cnt: 0 }] })),
    query("SELECT COUNT(*)::int AS cnt FROM parcels WHERE status = 'searching'").catch(() => ({ rows: [{ cnt: 0 }] })),
    query("SELECT COUNT(*)::int AS cnt FROM partners WHERE status = 'approved' AND is_online = TRUE").catch(() => ({ rows: [{ cnt: 0 }] })),
    fetchWeatherStatus(lat, lng)
  ]);

  const cfg = cfgRes.rows[0]?.value || {};
  const autoSurgeEnabled = cfg.autoSurgeEnabled !== false;
  const rainMultiplier = Number(cfg.rainSurgeMultiplier ?? 1.25);
  const demandMultiplier = Number(cfg.demandSurgeMultiplier ?? 1.3);
  const peakMultiplier = Number(cfg.peakSurgeMultiplier ?? 1.15);

  const activeSearching = Number(rideSearchRes.rows[0]?.cnt || 0) + Number(parcelSearchRes.rows[0]?.cnt || 0);
  const onlineRiders = Number(onlineRidersRes.rows[0]?.cnt || 0);
  const highDemand = activeSearching >= 3 && activeSearching > onlineRiders * 1.5;
  const peakHour = isPeakHourIST();

  let autoMultiplier = 1.0;
  const reasons = [];
  if (autoSurgeEnabled) {
    if (weather.raining) {
      autoMultiplier = Math.max(autoMultiplier, rainMultiplier);
      reasons.push(`Rain Detected (×${rainMultiplier})`);
    }
    if (highDemand) {
      autoMultiplier = Math.max(autoMultiplier, demandMultiplier);
      reasons.push(`High Demand: ${activeSearching} requests / ${onlineRiders} riders (×${demandMultiplier})`);
    }
    if (peakHour) {
      autoMultiplier = Math.max(autoMultiplier, peakMultiplier);
      reasons.push(`Peak Rush Hour (×${peakMultiplier})`);
    }
  }

  return {
    autoSurgeEnabled,
    autoMultiplier,
    reasons,
    weather,
    demand: { activeSearching, onlineRiders, highDemand },
    peakHour
  };
}

export async function getEffectiveSurge({ manualSurge = 1.0, pickupCoords = null } = {}) {
  const manual = Math.max(1.0, Number(manualSurge || 1.0));
  const lat = Array.isArray(pickupCoords) ? pickupCoords[0] : pickupCoords?.lat;
  const lng = Array.isArray(pickupCoords) ? pickupCoords[1] : pickupCoords?.lng;
  const snapshot = await getAutoSurgeSnapshot({ lat, lng });
  const effectiveSurge = Number(Math.max(manual, snapshot.autoMultiplier).toFixed(2));
  return {
    effectiveSurge,
    manualSurge: manual,
    ...snapshot
  };
}
