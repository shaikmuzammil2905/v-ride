import { query } from '../config/db.js';

export const BOUNDARY_MODES = [
  'single_city',
  'multiple_cities',
  'entire_state',
  'multiple_states',
  'across_india'
];

export const INDIA_GEO_CATALOG = [
  {
    state: 'Telangana',
    bounds: { minLat: 15.8, maxLat: 19.95, minLng: 77.2, maxLng: 81.35 },
    cities: [
      { city: 'Hyderabad', lat: 17.385, lng: 78.4867, radiusKm: 40, aliases: ['secunderabad', 'miyapur', 'kukatpally', 'hitech city', 'hitec city', 'madhapur', 'gachibowli', 'jubilee hills', 'banjara hills', 'ameerpet', 'lb nagar', 'uppal', 'shamshabad', 'kondapur', 'manikonda'] },
      { city: 'Warangal', lat: 17.9689, lng: 79.5941, radiusKm: 28, aliases: ['hanamkonda', 'kazipet'] },
      { city: 'Karimnagar', lat: 18.4386, lng: 79.1288, radiusKm: 24, aliases: [] },
      { city: 'Nizamabad', lat: 18.6725, lng: 78.0941, radiusKm: 22, aliases: [] },
      { city: 'Khammam', lat: 17.2473, lng: 80.1514, radiusKm: 22, aliases: [] },
      { city: 'Mahbubnagar', lat: 16.7488, lng: 78.0035, radiusKm: 20, aliases: ['mahabubnagar'] },
      { city: 'Nagarkurnool', lat: 16.4833, lng: 78.3167, radiusKm: 20, aliases: [] },
      { city: 'Nalgonda', lat: 17.0575, lng: 79.2684, radiusKm: 20, aliases: [] }
    ]
  },
  {
    state: 'Andhra Pradesh',
    bounds: { minLat: 13.45, maxLat: 19.15, minLng: 76.75, maxLng: 84.85 },
    cities: [
      { city: 'Vijayawada', lat: 16.5062, lng: 80.648, radiusKm: 30, aliases: ['benz circle', 'patamata', 'kanuru'] },
      { city: 'Guntur', lat: 16.3067, lng: 80.4365, radiusKm: 25, aliases: ['mangalagiri', 'tenali'] },
      { city: 'Visakhapatnam', lat: 17.6868, lng: 83.2185, radiusKm: 35, aliases: ['vishakhapatnam', 'vizag', 'gajuwaka', 'madhurawada'] },
      { city: 'Tirupati', lat: 13.6288, lng: 79.4192, radiusKm: 25, aliases: ['tirumala', 'renigunta'] },
      { city: 'Nellore', lat: 14.4426, lng: 79.9865, radiusKm: 25, aliases: ['spsr nellore'] },
      { city: 'Gudur', lat: 14.1486, lng: 79.8504, radiusKm: 20, aliases: ['guduru'] },
      { city: 'Rajahmundry', lat: 17.0005, lng: 81.804, radiusKm: 25, aliases: ['rajamahendravaram'] },
      { city: 'Kakinada', lat: 16.9891, lng: 82.2475, radiusKm: 24, aliases: [] },
      { city: 'Kurnool', lat: 15.8281, lng: 78.0373, radiusKm: 24, aliases: [] },
      { city: 'Kadapa', lat: 14.4673, lng: 78.8242, radiusKm: 22, aliases: ['ysr kadapa'] }
    ]
  },
  {
    state: 'Tamil Nadu',
    bounds: { minLat: 8.05, maxLat: 13.55, minLng: 76.2, maxLng: 80.35 },
    cities: [
      { city: 'Chennai', lat: 13.0827, lng: 80.2707, radiusKm: 40, aliases: ['adyar', 't nagar', 'velachery', 'anna nagar', 'tambaram', 'guindy'] },
      { city: 'Coimbatore', lat: 11.0168, lng: 76.9558, radiusKm: 28, aliases: [] },
      { city: 'Madurai', lat: 9.9252, lng: 78.1198, radiusKm: 25, aliases: [] },
      { city: 'Tiruchirappalli', lat: 10.7905, lng: 78.7047, radiusKm: 24, aliases: ['trichy'] }
    ]
  },
  {
    state: 'Karnataka',
    bounds: { minLat: 11.55, maxLat: 18.45, minLng: 74.05, maxLng: 78.6 },
    cities: [
      { city: 'Bengaluru', lat: 12.9716, lng: 77.5946, radiusKm: 42, aliases: ['bangalore', 'whitefield', 'koramangala', 'indiranagar', 'electronic city'] },
      { city: 'Mysuru', lat: 12.2958, lng: 76.6394, radiusKm: 25, aliases: ['mysore'] },
      { city: 'Mangaluru', lat: 12.9141, lng: 74.856, radiusKm: 24, aliases: ['mangalore'] },
      { city: 'Hubballi', lat: 15.3647, lng: 75.124, radiusKm: 24, aliases: ['hubli', 'dharwad'] }
    ]
  },
  {
    state: 'Maharashtra',
    bounds: { minLat: 15.6, maxLat: 22.05, minLng: 72.6, maxLng: 80.9 },
    cities: [
      { city: 'Mumbai', lat: 19.076, lng: 72.8777, radiusKm: 42, aliases: ['andheri', 'bandra', 'dadar', 'thane', 'navi mumbai'] },
      { city: 'Pune', lat: 18.5204, lng: 73.8567, radiusKm: 32, aliases: ['hinjewadi', 'kothrud', 'pimpri'] },
      { city: 'Nagpur', lat: 21.1458, lng: 79.0882, radiusKm: 28, aliases: [] },
      { city: 'Nashik', lat: 19.9975, lng: 73.7898, radiusKm: 24, aliases: [] }
    ]
  },
  {
    state: 'Delhi',
    bounds: { minLat: 28.4, maxLat: 28.9, minLng: 76.8, maxLng: 77.35 },
    cities: [
      { city: 'New Delhi', lat: 28.6139, lng: 77.209, radiusKm: 38, aliases: ['delhi', 'connaught place', 'dwarka', 'rohini', 'saket'] }
    ]
  },
  {
    state: 'Kerala',
    bounds: { minLat: 8.15, maxLat: 12.8, minLng: 74.85, maxLng: 77.45 },
    cities: [
      { city: 'Kochi', lat: 9.9312, lng: 76.2673, radiusKm: 28, aliases: ['ernakulam'] },
      { city: 'Thiruvananthapuram', lat: 8.5241, lng: 76.9366, radiusKm: 26, aliases: ['trivandrum'] },
      { city: 'Kozhikode', lat: 11.2588, lng: 75.7804, radiusKm: 24, aliases: ['calicut'] }
    ]
  },
  {
    state: 'Gujarat',
    bounds: { minLat: 20.1, maxLat: 24.7, minLng: 68.1, maxLng: 74.5 },
    cities: [
      { city: 'Ahmedabad', lat: 23.0225, lng: 72.5714, radiusKm: 34, aliases: [] },
      { city: 'Surat', lat: 21.1702, lng: 72.8311, radiusKm: 28, aliases: [] },
      { city: 'Vadodara', lat: 22.3072, lng: 73.1812, radiusKm: 24, aliases: [] }
    ]
  },
  {
    state: 'West Bengal',
    bounds: { minLat: 21.5, maxLat: 27.25, minLng: 85.8, maxLng: 89.9 },
    cities: [
      { city: 'Kolkata', lat: 22.5726, lng: 88.3639, radiusKm: 36, aliases: ['salt lake', 'howrah'] },
      { city: 'Siliguri', lat: 26.7271, lng: 88.3953, radiusKm: 22, aliases: [] }
    ]
  },
  {
    state: 'Rajasthan',
    bounds: { minLat: 23.0, maxLat: 30.2, minLng: 69.5, maxLng: 78.3 },
    cities: [
      { city: 'Jaipur', lat: 26.9124, lng: 75.7873, radiusKm: 32, aliases: [] },
      { city: 'Udaipur', lat: 24.5854, lng: 73.7125, radiusKm: 24, aliases: [] }
    ]
  },
  {
    state: 'Odisha',
    bounds: { minLat: 17.78, maxLat: 22.57, minLng: 81.37, maxLng: 87.49 },
    cities: [
      { city: 'Bhubaneswar', lat: 20.2961, lng: 85.8245, radiusKm: 28, aliases: ['cuttack'] }
    ]
  },
  {
    state: 'Uttar Pradesh',
    bounds: { minLat: 23.85, maxLat: 30.4, minLng: 77.05, maxLng: 84.65 },
    cities: [
      { city: 'Lucknow', lat: 26.8467, lng: 80.9462, radiusKm: 32, aliases: [] },
      { city: 'Noida', lat: 28.5355, lng: 77.391, radiusKm: 26, aliases: [] }
    ]
  }
];

const haversineKm = (lat1, lng1, lat2, lng2) => {
  const toRad = (v) => (v * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const parseCoords = (coords) => {
  if (!Array.isArray(coords) || coords.length < 2) return null;
  const lat = Number(coords[0]);
  const lng = Number(coords[1]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return [lat, lng];
};

const isWithinIndiaCoords = ([lat, lng]) => lat >= 6.5 && lat <= 37.6 && lng >= 68.0 && lng <= 97.5;

const findCityEntry = (stateName, cityName) => {
  const sLower = String(stateName || '').trim().toLowerCase();
  const cLower = String(cityName || '').trim().toLowerCase();
  for (const st of INDIA_GEO_CATALOG) {
    if (sLower && st.state.toLowerCase() !== sLower) continue;
    const found = st.cities.find((c) => c.city.toLowerCase() === cLower);
    if (found) return { state: st.state, ...found };
  }
  return null;
};

const detectExplicitStateInText = (textLower) => {
  if (!textLower) return null;
  for (const st of INDIA_GEO_CATALOG) {
    if (textLower.includes(st.state.toLowerCase())) return st.state;
    for (const c of st.cities) {
      if (textLower.includes(c.city.toLowerCase()) || (c.aliases || []).some((a) => textLower.includes(a))) {
        return st.state;
      }
    }
  }
  return null;
};

const matchesCityEntry = (textLower, coords, entry) => {
  if (!entry) return false;
  const cityNames = [entry.city.toLowerCase(), ...(entry.aliases || [])];
  const textMatchesCity = cityNames.some((n) => textLower.includes(n));
  if (coords) {
    const dist = haversineKm(coords[0], coords[1], entry.lat, entry.lng);
    if (dist <= (entry.radiusKm || 30)) return true;
    // If GPS coords are clearly far outside the city radius (> 60 km), reject even if text contains city word
    if (dist > Math.max(60, (entry.radiusKm || 30) * 1.8)) return false;
  }
  return textMatchesCity;
};

const matchesStateEntry = (textLower, coords, stateEntry) => {
  if (!stateEntry) return false;
  const explicitState = detectExplicitStateInText(textLower);
  if (explicitState && explicitState.toLowerCase() !== stateEntry.state.toLowerCase()) {
    return false;
  }
  if (textLower.includes(stateEntry.state.toLowerCase())) return true;
  if (stateEntry.cities.some((c) => matchesCityEntry(textLower, coords, { state: stateEntry.state, ...c }))) {
    return true;
  }
  if (coords && stateEntry.bounds) {
    const [lat, lng] = coords;
    const b = stateEntry.bounds;
    if (lat >= b.minLat && lat <= b.maxLat && lng >= b.minLng && lng <= b.maxLng) return true;
  }
  return false;
};

export const formatBoundarySummary = (boundary) => {
  if (!boundary || !boundary.enabled) return 'Boundary restrictions disabled (All areas open)';
  const mode = boundary.mode;
  const states = Array.isArray(boundary.states) ? boundary.states : [];
  const cities = Array.isArray(boundary.cities) ? boundary.cities : [];
  if (mode === 'across_india') return 'Across India (No city/state restrictions)';
  if (mode === 'single_city') {
    const c = cities[0];
    return c ? `${c.city}${c.state ? `, ${c.state}` : ''}` : 'Single City (Unconfigured)';
  }
  if (mode === 'multiple_cities') {
    return cities.length ? cities.map((c) => c.city).join(', ') : 'Multiple Cities (None selected)';
  }
  if (mode === 'entire_state') {
    return states[0] ? `Entire State: ${states[0]}` : 'Entire State (None selected)';
  }
  if (mode === 'multiple_states') {
    return states.length ? states.join(', ') : 'Multiple States (None selected)';
  }
  return 'Service Area Configured';
};

export const validateLocationAgainstBoundary = (locationText = '', rawCoords = null, boundary = null) => {
  const coords = parseCoords(rawCoords);
  if (rawCoords !== null && rawCoords !== undefined && !coords) {
    return { allowed: false, message: 'Invalid GPS coordinates provided.' };
  }
  if (!boundary || !boundary.enabled) {
    return { allowed: true };
  }

  const mode = boundary.mode || 'multiple_states';
  const textLower = String(locationText || '').trim().toLowerCase();
  const summary = formatBoundarySummary(boundary);

  if (mode === 'across_india') {
    if (coords && !isWithinIndiaCoords(coords)) {
      return { allowed: false, message: 'Coordinates are outside India service area.' };
    }
    return { allowed: true };
  }

  if (mode === 'single_city' || mode === 'multiple_cities') {
    const selectedCities = Array.isArray(boundary.cities) ? boundary.cities : [];
    if (selectedCities.length === 0) {
      return { allowed: false, message: 'No active service cities configured by Admin.' };
    }
    const matched = selectedCities.some((sel) => {
      const entry = findCityEntry(sel.state, sel.city) || {
        state: sel.state || '',
        city: sel.city,
        lat: Number(sel.lat || 0),
        lng: Number(sel.lng || 0),
        radiusKm: Number(sel.radiusKm || 30),
        aliases: []
      };
      return matchesCityEntry(textLower, coords, entry);
    });
    if (!matched) {
      return {
        allowed: false,
        message: `Our service is not available for this location. Active service area: ${summary}.`
      };
    }
    return { allowed: true };
  }

  if (mode === 'entire_state' || mode === 'multiple_states') {
    const selectedStates = Array.isArray(boundary.states) ? boundary.states : [];
    if (selectedStates.length === 0) {
      return { allowed: false, message: 'No active service states configured by Admin.' };
    }
    const matched = selectedStates.some((stName) => {
      const stEntry = INDIA_GEO_CATALOG.find((s) => s.state.toLowerCase() === String(stName || '').toLowerCase());
      return stEntry ? matchesStateEntry(textLower, coords, stEntry) : textLower.includes(String(stName || '').toLowerCase());
    });
    if (!matched) {
      return {
        allowed: false,
        message: `Our service is not available for this location. Active service area: ${summary}.`
      };
    }
    return { allowed: true };
  }

  return { allowed: true };
};

export const validateRouteAgainstBoundary = (pickupLocation, pickupCoords, dropLocation, dropCoords, boundary) => {
  const pCheck = validateLocationAgainstBoundary(pickupLocation, pickupCoords, boundary);
  if (!pCheck.allowed) {
    return {
      allowed: false,
      pickupValid: false,
      dropValid: true,
      message: pCheck.message.replace('this location', 'this pickup location')
    };
  }
  const dCheck = validateLocationAgainstBoundary(dropLocation, dropCoords, boundary);
  if (!dCheck.allowed) {
    return {
      allowed: false,
      pickupValid: true,
      dropValid: false,
      message: dCheck.message.replace('this location', 'this drop location')
    };
  }
  return { allowed: true, pickupValid: true, dropValid: true };
};

export const resolveStateForLocation = (locationText = '', rawCoords = null) => {
  const textLower = String(locationText || '').trim().toLowerCase();
  const explicit = detectExplicitStateInText(textLower);
  if (explicit) return explicit;
  const coords = parseCoords(rawCoords);
  if (coords) {
    const [lat, lng] = coords;
    const matched = INDIA_GEO_CATALOG.find(
      (s) => s.bounds && lat >= s.bounds.minLat && lat <= s.bounds.maxLat && lng >= s.bounds.minLng && lng <= s.bounds.maxLng
    );
    if (matched) return matched.state;
  }
  return null;
};

const normalizeVehicleCategory = (rawType) => {
  const t = String(rawType || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (!t) return '';
  if (['bike', 'scooter', 'two_wheeler', '2w', 'motorcycle'].includes(t)) return 'bike';
  if (['auto', 'shared_auto', 'auto_rickshaw', 'rickshaw'].includes(t)) return 'auto';
  if (['car', 'cab', 'cab_economy', 'cab_premium', 'sedan', 'suv', 'hatchback'].includes(t)) return 'car';
  return t;
};

export const doesVehicleTypeMatch = (rideVehicleType, partnerVehicleType) => {
  const reqCat = normalizeVehicleCategory(rideVehicleType);
  const partnerCat = normalizeVehicleCategory(partnerVehicleType);
  if (!reqCat || !partnerCat) return true;
  return reqCat === partnerCat;
};

export const doesRideMatchRiderZone = (ride, partner) => {
  if (!ride || !partner) return true;
  const rawLat = partner.location?.lat ?? partner.gps?.lat ?? partner.lat;
  const rawLng = partner.location?.lng ?? partner.gps?.lng ?? partner.lng;
  const partnerCoords = parseCoords([rawLat, rawLng]);
  const pickupCoords = parseCoords(ride.pickup_coords);
  if (partnerCoords && pickupCoords) {
    const distKm = haversineKm(partnerCoords[0], partnerCoords[1], pickupCoords[0], pickupCoords[1]);
    if (distKm <= 65) return true;
    // If rider has an active live GPS fix that is far outside pickup range (> 65 km), do not send this ride
    if (partner.is_online || partner.location?.updatedAt) {
      return false;
    }
  }

  const rideState = resolveStateForLocation(ride.pickup_location || '', pickupCoords);
  if (partnerCoords && (partner.is_online || partner.location?.updatedAt)) {
    const partnerLiveState = resolveStateForLocation(partner.location?.address || '', partnerCoords);
    if (partnerLiveState && rideState && partnerLiveState.toLowerCase() !== rideState.toLowerCase()) {
      return false;
    }
  }
  const rideText = String(ride.pickup_location || '').toLowerCase();
  const zoneTokens = `${partner.city || ''},${partner.preferred_location || ''}`
    .split(',')
    .map((z) => z.trim())
    .filter(Boolean);

  if (zoneTokens.length === 0) return true;

  const knownStates = new Set();
  for (const token of zoneTokens) {
    const tLower = token.toLowerCase();
    if (rideText && rideText.includes(tLower)) return true;
    const tokenState = resolveStateForLocation(token, null);
    if (tokenState) knownStates.add(tokenState.toLowerCase());
  }

  if (knownStates.size > 0 && rideState) {
    return knownStates.has(rideState.toLowerCase());
  }
  return true;
};

export const validateRiderOnboardingZones = (serviceZones = [], fallbackLocation = '', gps = null, boundary = null) => {
  if (!boundary || !boundary.enabled) return { allowed: true };

  const useCustom = boundary.onboardingSameAsService === false;
  const customZones = Array.isArray(boundary.onboardingZones) ? boundary.onboardingZones : [];

  // Build effective boundary for onboarding
  let effectiveBoundary = boundary;
  if (useCustom) {
    if (customZones.length === 0) {
      return { allowed: false, message: 'Rider onboarding is currently paused by Admin.' };
    }
    const states = [];
    const cities = [];
    for (const z of customZones) {
      const clean = String(z || '').trim();
      if (!clean) continue;
      const st = INDIA_GEO_CATALOG.find((s) => s.state.toLowerCase() === clean.toLowerCase());
      if (st) {
        states.push(st.state);
      } else {
        const foundCity = findCityEntry('', clean);
        if (foundCity) cities.push({ state: foundCity.state, city: foundCity.city });
        else cities.push({ state: '', city: clean });
      }
    }
    if (states.length > 0 && cities.length === 0) {
      effectiveBoundary = { ...boundary, mode: 'multiple_states', states, cities: [], enabled: true };
    } else if (cities.length > 0 && states.length === 0) {
      effectiveBoundary = { ...boundary, mode: 'multiple_cities', states: [], cities, enabled: true };
    } else {
      // Mixed states + cities: validate each zone against either state or city
      const allowedLabel = customZones.join(', ');
      const zonesToCheck = Array.isArray(serviceZones) && serviceZones.length > 0
        ? serviceZones
        : [fallbackLocation].filter(Boolean);
      const coords = gps && gps.lat && gps.lng ? [gps.lat, gps.lng] : null;
      if (zonesToCheck.length === 0) {
        return { allowed: false, message: `Rider onboarding is currently open only in: ${allowedLabel}.` };
      }
      const allValid = zonesToCheck.every((zoneText) => {
        const stateMatch = states.length > 0 && validateLocationAgainstBoundary(zoneText, null, { ...boundary, mode: 'multiple_states', states, enabled: true }).allowed;
        const cityMatch = cities.length > 0 && validateLocationAgainstBoundary(zoneText, null, { ...boundary, mode: 'multiple_cities', cities, enabled: true }).allowed;
        return stateMatch || cityMatch;
      });
      if (!allValid) {
        return { allowed: false, message: `Rider onboarding is currently open only in: ${allowedLabel}.` };
      }
      if (coords && Array.isArray(serviceZones) && serviceZones.length === 0) {
        const stateCoord = states.length > 0 && validateLocationAgainstBoundary(fallbackLocation, coords, { ...boundary, mode: 'multiple_states', states, enabled: true }).allowed;
        const cityCoord = cities.length > 0 && validateLocationAgainstBoundary(fallbackLocation, coords, { ...boundary, mode: 'multiple_cities', cities, enabled: true }).allowed;
        if (!stateCoord && !cityCoord) {
          return { allowed: false, message: `Rider onboarding is currently open only in: ${allowedLabel}.` };
        }
      }
      return { allowed: true };
    }
  }

  const zonesToCheck = Array.isArray(serviceZones) && serviceZones.length > 0
    ? serviceZones
    : [fallbackLocation].filter(Boolean);
  const summary = formatBoundarySummary(effectiveBoundary);

  if (zonesToCheck.length === 0) {
    const coords = gps && gps.lat && gps.lng ? [gps.lat, gps.lng] : null;
    const gpsCheck = validateLocationAgainstBoundary(fallbackLocation, coords, effectiveBoundary);
    if (!gpsCheck.allowed) {
      return { allowed: false, message: `Rider onboarding is currently open only in: ${summary}.` };
    }
    return { allowed: true };
  }

  for (const zone of zonesToCheck) {
    const res = validateLocationAgainstBoundary(zone, null, effectiveBoundary);
    if (!res.allowed) {
      return {
        allowed: false,
        message: `Rider onboarding is currently open only in: ${summary}. "${zone}" is outside permitted regions.`
      };
    }
  }
  return { allowed: true };
};

export const normalizeBoundaryRow = (row) => {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    mode: row.mode,
    states: Array.isArray(row.states) ? row.states : [],
    cities: Array.isArray(row.cities) ? row.cities : [],
    onboardingSameAsService: row.onboarding_same_as_service !== false,
    onboardingZones: Array.isArray(row.onboarding_zones) ? row.onboarding_zones : [],
    enabled: Boolean(row.enabled),
    isActive: Boolean(row.is_active),
    updatedBy: row.updated_by || null,
    summary: formatBoundarySummary({
      mode: row.mode,
      states: Array.isArray(row.states) ? row.states : [],
      cities: Array.isArray(row.cities) ? row.cities : [],
      enabled: Boolean(row.enabled)
    }),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
};

export const getActiveBoundary = async () => {
  try {
    const { rows } = await query('SELECT * FROM ride_boundaries WHERE is_active = TRUE ORDER BY updated_at DESC LIMIT 1');
    if (rows[0]) return normalizeBoundaryRow(rows[0]);

    const { rows: anyRows } = await query('SELECT * FROM ride_boundaries ORDER BY created_at ASC LIMIT 1');
    if (anyRows[0]) return normalizeBoundaryRow(anyRows[0]);

    const defaultId = 'bnd_default';
    const { rows: inserted } = await query(
      `INSERT INTO ride_boundaries (id, name, mode, states, cities, enabled, is_active, updated_by)
       VALUES ($1, 'Telangana & Andhra Pradesh', 'multiple_states', '["Telangana","Andhra Pradesh"]'::jsonb, '[]'::jsonb, TRUE, TRUE, 'System')
       ON CONFLICT (id) DO UPDATE SET updated_at = NOW()
       RETURNING *`,
      [defaultId]
    );
    return normalizeBoundaryRow(inserted[0]);
  } catch {
    return {
      id: 'bnd_default',
      name: 'Telangana & Andhra Pradesh',
      mode: 'multiple_states',
      states: ['Telangana', 'Andhra Pradesh'],
      cities: [],
      enabled: true,
      isActive: true,
      summary: 'Telangana, Andhra Pradesh'
    };
  }
};
