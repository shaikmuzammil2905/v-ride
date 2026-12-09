import { v4 as uuidv4 } from 'uuid';
import { query, withTransaction } from '../config/db.js';
import { emitSocketEvent } from '../config/socket.js';
import {
  BOUNDARY_MODES,
  INDIA_GEO_CATALOG,
  getActiveBoundary,
  normalizeBoundaryRow,
  validateRouteAgainstBoundary
} from '../services/boundaryService.js';

const sanitizeCities = (cities = []) => {
  if (!Array.isArray(cities)) return [];
  return cities
    .map((item) => {
      if (typeof item === 'string') {
        const clean = item.trim();
        if (!clean) return null;
        for (const st of INDIA_GEO_CATALOG) {
          const found = st.cities.find((c) => c.city.toLowerCase() === clean.toLowerCase());
          if (found) return { state: st.state, city: found.city, lat: found.lat, lng: found.lng, radiusKm: found.radiusKm };
        }
        return { state: '', city: clean };
      }
      if (item && item.city) {
        const cleanCity = String(item.city).trim();
        const cleanState = String(item.state || '').trim();
        for (const st of INDIA_GEO_CATALOG) {
          if (cleanState && st.state.toLowerCase() !== cleanState.toLowerCase()) continue;
          const found = st.cities.find((c) => c.city.toLowerCase() === cleanCity.toLowerCase());
          if (found) return { state: st.state, city: found.city, lat: found.lat, lng: found.lng, radiusKm: found.radiusKm };
        }
        return { state: cleanState, city: cleanCity };
      }
      return null;
    })
    .filter(Boolean);
};

const validateBoundaryPayload = ({ mode, states, cities }) => {
  if (!BOUNDARY_MODES.includes(mode)) {
    return 'Invalid boundary mode selected.';
  }
  if (mode === 'single_city' && (!Array.isArray(cities) || cities.length !== 1)) {
    return 'Please select exactly one city for Single City mode.';
  }
  if (mode === 'multiple_cities' && (!Array.isArray(cities) || cities.length === 0)) {
    return 'Please select at least one city for Multiple Cities mode.';
  }
  if (mode === 'entire_state' && (!Array.isArray(states) || states.length !== 1)) {
    return 'Please select exactly one state for Entire State mode.';
  }
  if (mode === 'multiple_states' && (!Array.isArray(states) || states.length === 0)) {
    return 'Please select at least one state for Multiple States mode.';
  }
  return null;
};

export const boundaryController = {
  getCatalog: async (_req, res) => {
    const catalog = INDIA_GEO_CATALOG.map((s) => ({
      state: s.state,
      cities: s.cities.map((c) => ({ city: c.city, lat: c.lat, lng: c.lng, radiusKm: c.radiusKm }))
    }));
    return res.json({ success: true, data: catalog });
  },

  getActive: async (_req, res) => {
    const active = await getActiveBoundary();
    return res.json({ success: true, data: active });
  },

  validateRoute: async (req, res) => {
    const { pickupLocation = '', pickupCoords = null, dropLocation = '', dropCoords = null } = req.body || {};
    const active = await getActiveBoundary();
    const result = validateRouteAgainstBoundary(pickupLocation, pickupCoords, dropLocation, dropCoords, active);
    return res.json({ success: true, ...result, activeBoundary: active });
  },

  listAdmin: async (_req, res) => {
    await getActiveBoundary(); // ensure default exists
    const { rows } = await query('SELECT * FROM ride_boundaries ORDER BY is_active DESC, updated_at DESC');
    return res.json({
      success: true,
      data: rows.map(normalizeBoundaryRow)
    });
  },

  createAdmin: async (req, res) => {
    try {
      const {
        name = '',
        mode = 'single_city',
        states = [],
        cities = [],
        onboardingSameAsService = true,
        onboardingZones = [],
        enabled = true,
        activate = true
      } = req.body || {};

      const cleanStates = Array.isArray(states) ? [...new Set(states.map((s) => String(s).trim()).filter(Boolean))] : [];
      const cleanCities = sanitizeCities(cities);
      const cleanOnboardingZones = Array.isArray(onboardingZones)
        ? [...new Set(onboardingZones.map((z) => String(z || '').trim()).filter(Boolean))]
        : [];
      const errMsg = validateBoundaryPayload({ mode, states: cleanStates, cities: cleanCities });
      if (errMsg) return res.status(400).json({ success: false, message: errMsg });

      const id = `bnd_${uuidv4().slice(0, 8)}`;
      const adminName = req.authUser?.name || req.authUser?.email || 'Admin';
      const labelName = String(name || '').trim() || (
        mode === 'across_india'
          ? 'Across India'
          : mode === 'single_city'
            ? `${cleanCities[0]?.city} Only`
            : mode === 'entire_state'
              ? `${cleanStates[0]} State`
              : mode === 'multiple_cities'
                ? `${cleanCities.length} Cities`
                : `${cleanStates.length} States`
      );

      const saved = await withTransaction(async (client) => {
        if (activate) {
          await client.query('UPDATE ride_boundaries SET is_active = FALSE');
        }
        const { rows } = await client.query(
          `INSERT INTO ride_boundaries (id, name, mode, states, cities, onboarding_same_as_service, onboarding_zones, enabled, is_active, updated_by)
           VALUES ($1,$2,$3,$4::jsonb,$5::jsonb,$6,$7::jsonb,$8,$9,$10)
           RETURNING *`,
          [
            id,
            labelName,
            mode,
            JSON.stringify(cleanStates),
            JSON.stringify(cleanCities),
            Boolean(onboardingSameAsService),
            JSON.stringify(cleanOnboardingZones),
            Boolean(enabled),
            Boolean(activate),
            adminName
          ]
        );
        return normalizeBoundaryRow(rows[0]);
      });

      const active = await getActiveBoundary();
      emitSocketEvent('boundary:updated', active);
      return res.status(201).json({ success: true, data: saved, activeBoundary: active });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message || 'Failed to save boundary settings' });
    }
  },

  updateAdmin: async (req, res) => {
    try {
      const { id } = req.params;
      const { rows: existingRows } = await query('SELECT * FROM ride_boundaries WHERE id = $1 LIMIT 1', [id]);
      if (!existingRows[0]) return res.status(404).json({ success: false, message: 'Boundary configuration not found' });

      const prev = normalizeBoundaryRow(existingRows[0]);
      const mode = req.body.mode || prev.mode;
      const cleanStates = req.body.states !== undefined
        ? [...new Set((Array.isArray(req.body.states) ? req.body.states : []).map((s) => String(s).trim()).filter(Boolean))]
        : prev.states;
      const cleanCities = req.body.cities !== undefined ? sanitizeCities(req.body.cities) : prev.cities;
      const onboardingSameAsService = req.body.onboardingSameAsService !== undefined
        ? Boolean(req.body.onboardingSameAsService)
        : prev.onboardingSameAsService;
      const cleanOnboardingZones = req.body.onboardingZones !== undefined
        ? [...new Set((Array.isArray(req.body.onboardingZones) ? req.body.onboardingZones : []).map((z) => String(z || '').trim()).filter(Boolean))]
        : prev.onboardingZones;
      const enabled = req.body.enabled !== undefined ? Boolean(req.body.enabled) : prev.enabled;
      const activate = req.body.isActive !== undefined ? Boolean(req.body.isActive) : true;
      const name = String(req.body.name || prev.name || 'Service Boundary').trim();

      const errMsg = validateBoundaryPayload({ mode, states: cleanStates, cities: cleanCities });
      if (errMsg) return res.status(400).json({ success: false, message: errMsg });

      const updated = await withTransaction(async (client) => {
        if (activate) {
          await client.query('UPDATE ride_boundaries SET is_active = FALSE WHERE id <> $1', [id]);
        }
        const { rows } = await client.query(
          `UPDATE ride_boundaries
           SET name = $1, mode = $2, states = $3::jsonb, cities = $4::jsonb, onboarding_same_as_service = $5, onboarding_zones = $6::jsonb, enabled = $7, is_active = $8, updated_by = $9, updated_at = NOW()
           WHERE id = $10
           RETURNING *`,
          [name, mode, JSON.stringify(cleanStates), JSON.stringify(cleanCities), onboardingSameAsService, JSON.stringify(cleanOnboardingZones), enabled, activate, req.authUser?.name || 'Admin', id]
        );
        return normalizeBoundaryRow(rows[0]);
      });

      const active = await getActiveBoundary();
      emitSocketEvent('boundary:updated', active);
      return res.json({ success: true, data: updated, activeBoundary: active });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message || 'Failed to update boundary configuration' });
    }
  },

  toggleAdmin: async (req, res) => {
    try {
      const { id } = req.params;
      const { enabled, isActive } = req.body || {};
      const { rows: existingRows } = await query('SELECT * FROM ride_boundaries WHERE id = $1 LIMIT 1', [id]);
      if (!existingRows[0]) return res.status(404).json({ success: false, message: 'Boundary configuration not found' });

      const updated = await withTransaction(async (client) => {
        if (isActive === true) {
          await client.query('UPDATE ride_boundaries SET is_active = FALSE WHERE id <> $1', [id]);
        }
        const { rows } = await client.query(
          `UPDATE ride_boundaries
           SET enabled = COALESCE($1, enabled),
               is_active = COALESCE($2, is_active),
               updated_by = $3,
               updated_at = NOW()
           WHERE id = $4
           RETURNING *`,
          [
            enabled === undefined ? null : Boolean(enabled),
            isActive === undefined ? null : Boolean(isActive),
            req.authUser?.name || 'Admin',
            id
          ]
        );
        return normalizeBoundaryRow(rows[0]);
      });

      const active = await getActiveBoundary();
      emitSocketEvent('boundary:updated', active);
      return res.json({ success: true, data: updated, activeBoundary: active });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message || 'Failed to toggle boundary' });
    }
  },

  deleteAdmin: async (req, res) => {
    try {
      const { id } = req.params;
      const { rows } = await query('SELECT is_active FROM ride_boundaries WHERE id = $1 LIMIT 1', [id]);
      if (!rows[0]) return res.status(404).json({ success: false, message: 'Boundary configuration not found' });
      if (rows[0].is_active) {
        return res.status(400).json({ success: false, message: 'Cannot delete the currently active boundary. Activate another configuration first.' });
      }
      await query('DELETE FROM ride_boundaries WHERE id = $1', [id]);
      return res.json({ success: true, deletedId: id });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message || 'Failed to delete boundary' });
    }
  }
};
