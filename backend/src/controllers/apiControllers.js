import { v4 as uuidv4 } from 'uuid';
import { query, withTransaction } from '../config/db.js';
import { emitSocketEvent } from '../config/socket.js';
import { getActiveBoundary, validateRouteAgainstBoundary, doesRideMatchRiderZone, doesVehicleTypeMatch } from '../services/boundaryService.js';
import { disburseBankPayout, isRazorpayXConfigured } from '../services/payoutGateway.js';
import { getEffectiveSurge } from '../services/autoSurgeService.js';
import { ensurePromoSchema } from './unifiedPartnerController.js';
import { dispatchNotification, ensureNotificationSchema } from '../services/notificationService.js';

const computePromoDiscount = (promo, items, subtotal, todayIso) => {
  if (!promo) return 0;
  if (promo.approval_status && promo.approval_status !== 'approved') return 0;
  if (promo.start_date && promo.start_date > todayIso) return 0;
  if (promo.valid_until && promo.valid_until < todayIso) return 0;
  if (Number(promo.usage_limit || 0) > 0 && Number(promo.used_count || 0) >= Number(promo.usage_limit)) return 0;
  if (subtotal < Number(promo.min_order || 0)) return 0;

  let eligibleSubtotal = subtotal;
  if (promo.scope === 'product') {
    eligibleSubtotal = items.reduce((sum, it) => {
      const matchId = promo.target_id && String(it.id || '') === String(promo.target_id);
      const matchName = promo.target_name && String(it.name || '').trim().toLowerCase() === String(promo.target_name).trim().toLowerCase();
      return (matchId || matchName) ? sum + Number(it.price || 0) * Number(it.quantity || 1) : sum;
    }, 0);
  } else if (promo.scope === 'category') {
    const targetCat = String(promo.target_name || promo.target_id || '').trim().toLowerCase();
    eligibleSubtotal = items.reduce((sum, it) => {
      const itemCat = String(it.category || '').trim().toLowerCase();
      return targetCat && itemCat === targetCat ? sum + Number(it.price || 0) * Number(it.quantity || 1) : sum;
    }, 0);
  }
  if (eligibleSubtotal <= 0) return 0;

  const dType = promo.discount_type || 'percent';
  const dVal = Number(promo.discount_value ?? promo.discount_percent ?? 0);
  if (dVal <= 0) return 0;
  if (dType === 'flat') return Math.min(eligibleSubtotal, dVal);
  const rawDisc = Math.round(eligibleSubtotal * (dVal / 100));
  const capped = Number(promo.max_discount || 0) > 0 ? Math.min(Number(promo.max_discount), rawDisc) : rawDisc;
  return Math.min(eligibleSubtotal, capped);
};

const haversineKm = (lat1, lon1, lat2, lon2) => {
  const toRad = (v) => (v * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const resolveServerDistanceKm = (pickupCoords, dropCoords, fallbackKm = 5.4) => {
  if (
    Array.isArray(pickupCoords) &&
    Array.isArray(dropCoords) &&
    pickupCoords.length === 2 &&
    dropCoords.length === 2 &&
    Number.isFinite(Number(pickupCoords[0])) &&
    Number.isFinite(Number(pickupCoords[1])) &&
    Number.isFinite(Number(dropCoords[0])) &&
    Number.isFinite(Number(dropCoords[1]))
  ) {
    const straight = haversineKm(Number(pickupCoords[0]), Number(pickupCoords[1]), Number(dropCoords[0]), Number(dropCoords[1]));
    if (straight > 0.1) {
      return Number(Math.max(1, Math.min(500, straight * 1.25)).toFixed(2));
    }
  }
  const n = Number(fallbackKm);
  return Number.isFinite(n) ? Number(Math.max(1, Math.min(500, n)).toFixed(2)) : 5.4;
};

// --- AUTH CONTROLLERS ---
export const authController = {
  sendOtp: (req, res) => {
    const { phone } = req.body;
    if (!phone) return res.status(400).json({ success: false, message: 'Phone number is required' });
    const otp = '1234';
    res.json({ success: true, message: `OTP sent successfully to ${phone}`, devOtp: otp });
  },

  verifyOtp: async (req, res) => {
    try {
      const { phone, role = 'customer' } = req.body;
      if (!phone) return res.status(400).json({ success: false, message: 'Phone is required' });
      const phone10 = String(phone).replace(/\D/g, '').slice(-10);

      if (role === 'partner') {
        const { rows } = await query(
          "SELECT * FROM partners WHERE phone = $1 OR RIGHT(REGEXP_REPLACE(COALESCE(phone,''), '\\D', '', 'g'), 10) = $2 LIMIT 1",
          [phone, phone10]
        );
        let partner = rows[0];
        if (!partner) {
          const { rows: inserted } = await query(
            `INSERT INTO partners (id, name, phone, email, avatar, vehicle_type, vehicle_model, vehicle_number, is_online, status, location, documents)
             VALUES ($1,'New Partner',$2,'',$3,'bike','Motorcycle','Pending',FALSE,'pending',$4::jsonb,$5::jsonb)
             RETURNING *`,
            [
              `ptn_${Date.now()}`,
              phone,
              'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150',
              JSON.stringify({ lat: 17.4920, lng: 78.3610, address: 'Hyderabad' }),
              JSON.stringify({ idProof: 'Pending', drivingLicense: 'Pending' })
            ]
          );
          partner = inserted[0];
        }
        return res.json({ success: true, message: 'Partner verified successfully', token: `jwt_partner_${partner.id}`, partner });
      }

      const { rows } = await query(
        "SELECT * FROM users WHERE phone = $1 OR RIGHT(REGEXP_REPLACE(COALESCE(phone,''), '\\D', '', 'g'), 10) = $2 LIMIT 1",
        [phone, phone10]
      );
      let user = rows[0];
      if (!user) {
        const { rows: inserted } = await query(
          `INSERT INTO users (id, name, phone, email, avatar, role, wallet_balance, saved_addresses)
           VALUES ($1,'V RIDE User',$2,'',$3,'customer',0,'[]'::jsonb)
           RETURNING *`,
          [
            `usr_${Date.now()}`,
            phone,
            'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150'
          ]
        );
        user = inserted[0];
      }

      return res.json({ success: true, message: 'Login successful', token: `jwt_user_${user.id}`, user });
    } catch (err) {
      return res.status(500).json({ success: false, message: 'OTP verification error' });
    }
  },

  getCurrentUser: async (req, res) => {
    const { rows } = await query("SELECT * FROM users WHERE id = 'usr_srilatha' LIMIT 1");
    const fallback = rows[0] || (await query('SELECT * FROM users LIMIT 1')).rows[0];
    return res.json({ success: true, user: fallback });
  },

  updateProfile: async (req, res) => {
    const isAdmin = ['admin', 'super_admin'].includes(req.authUser?.role);
    const targetId = isAdmin && req.body.id ? req.body.id : req.authUser?.id;
    if (!targetId) return res.status(401).json({ success: false, message: 'Authentication required' });
    const { name, email, avatar, savedAddresses } = req.body;
    const { rows } = await query(
      `UPDATE users
       SET name = COALESCE($1, name),
           email = COALESCE($2, email),
           avatar = COALESCE($3, avatar),
           saved_addresses = COALESCE($4::jsonb, saved_addresses),
           updated_at = NOW()
       WHERE id = $5
       RETURNING *`,
      [name || null, email || null, avatar || null, savedAddresses ? JSON.stringify(savedAddresses) : null, targetId]
    );
    return res.json({ success: true, user: rows[0] });
  }
};

const computeRidePricing = async (vehicleType = 'bike', pickupCoords = null, dropCoords = null, fallbackKm = 5.4) => {
  const serverDistanceKm = resolveServerDistanceKm(pickupCoords, dropCoords, fallbackKm);
  const pricingService =
    vehicleType === 'shared_auto'
      ? 'auto'
      : vehicleType === 'cab_economy' || vehicleType === 'cab_premium'
        ? 'car'
        : vehicleType;
  const { rows: pRules } = await query('SELECT * FROM pricing_rules WHERE service = $1 LIMIT 1', [pricingService]);
  const pricing = pRules[0] || { base_fare: 25, per_km_rate: 8, min_fare: 30, surge_multiplier: 1.0 };
  const surgeInfo = await getEffectiveSurge({ manualSurge: Number(pricing.surge_multiplier || 1), pickupCoords });
  const multiplier = vehicleType === 'shared_auto' ? 0.5 : vehicleType === 'cab_premium' ? 1.45 : 1.0;
  const fare = Math.max(
    Number(pricing.min_fare || 30),
    Math.round((Number(pricing.base_fare) + serverDistanceKm * Number(pricing.per_km_rate) * surgeInfo.effectiveSurge) * multiplier)
  );
  return { serverDistanceKm, fare, pricing: { ...pricing, surge_multiplier: surgeInfo.effectiveSurge, surgeReasons: surgeInfo.reasons }, durationMins: Math.max(3, Math.round(serverDistanceKm * 3.5)) };
};

// --- RIDE CONTROLLERS ---
export const rideController = {
  estimateFare: async (req, res) => {
    const { vehicleType = 'bike', distanceKm = 5.4, pickupCoords = null, dropCoords = null } = req.body;
    const { serverDistanceKm, fare, pricing, durationMins } = await computeRidePricing(
      vehicleType,
      pickupCoords,
      dropCoords,
      distanceKm
    );
    const minFare = Math.max(Number(pricing.min_fare || 30), fare - 8);
    const maxFare = fare + 8;

    res.json({
      success: true,
      vehicleType,
      distanceKm: serverDistanceKm,
      fare,
      fareRange: `₹${minFare} - ₹${maxFare}`,
      durationMins,
      pricingRule: pricing
    });
  },

  bookRide: async (req, res) => {
    try {
      const {
        vehicleType = 'bike',
        pickupLocation = 'Miyapur, Hyderabad',
        dropLocation = 'Kukatpally, Hyderabad',
        pickupCoords = [17.4948, 78.3578],
        dropCoords = [17.4849, 78.4138],
        distanceKm = 5.4,
        paymentMethod = 'PENDING'
      } = req.body;
      const userId = req.authUser?.id || req.body.userId;
      const userName = req.authUser?.name || req.body.userName || 'Customer';
      const userPhone = req.authUser?.phone || req.body.userPhone || '';

      const activeBoundary = await getActiveBoundary();
      const boundaryCheck = validateRouteAgainstBoundary(
        pickupLocation,
        pickupCoords,
        dropLocation,
        dropCoords,
        activeBoundary
      );
      if (!boundaryCheck.allowed) {
        return res.status(400).json({
          success: false,
          message: boundaryCheck.message,
          activeBoundary
        });
      }

      const { serverDistanceKm, fare, durationMins } = await computeRidePricing(
        vehicleType,
        pickupCoords,
        dropCoords,
        distanceKm
      );

      const rideId = `ride_${uuidv4().slice(0, 8)}`;
      const otp = String(Math.floor(1000 + Math.random() * 9000));

      const { rows } = await query(
        `INSERT INTO rides
          (id, user_id, user_name, user_phone, vehicle_type, pickup_location, drop_location, pickup_coords, drop_coords, distance_km, duration_mins, fare, payment_method, status, otp)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,$10,$11,$12,$13,'searching',$14)
         RETURNING *`,
        [
          rideId, userId, userName, userPhone,
          vehicleType, pickupLocation, dropLocation,
          JSON.stringify(pickupCoords), JSON.stringify(dropCoords),
          serverDistanceKm, durationMins, fare, paymentMethod, otp
        ]
      );

      const ride = rows[0];
      const riderCommRate = await (async () => {
        const { rows: cfgRows } = await query("SELECT value FROM app_settings WHERE key = 'global' LIMIT 1");
        return Number(cfgRows[0]?.value?.riderCommission ?? 10) / 100;
      })();
      const jobPayload = {
        id: ride.id,
        jobType: 'ride',
        pickupTitle: ride.pickup_location,
        pickupAddress: ride.pickup_location,
        dropTitle: ride.drop_location,
        dropAddress: ride.drop_location,
        pickupCoords: ride.pickup_coords,
        dropCoords: ride.drop_coords,
        customerName: ride.user_name,
        fare: Number(ride.fare),
        platformFee: Math.round(Number(ride.fare) * riderCommRate),
        tips: 0,
        distance: `${ride.distance_km} km`,
        estTime: `${ride.duration_mins} min`,
        otp: ride.otp,
        vehicleType: ride.vehicle_type,
        raw: ride
      };

      // Find nearby online approved riders within 10km (Haversine) matching the requested vehicle_type; fallback only to zone+vehicle matched online riders
      const { rows: onlineRiders } = await query(
        "SELECT id, city, preferred_location, location, gps, is_online, vehicle_type FROM partners WHERE is_online = TRUE AND status = 'approved'"
      );
      const vehicleMatchedRiders = onlineRiders.filter((r) => doesVehicleTypeMatch(ride.vehicle_type, r.vehicle_type));
      const pLat = Array.isArray(pickupCoords) ? Number(pickupCoords[0]) : 17.4948;
      const pLng = Array.isArray(pickupCoords) ? Number(pickupCoords[1]) : 78.3578;
      const nearbyRiders = vehicleMatchedRiders.filter((r) => {
        const loc = r.location?.lat ? r.location : r.gps?.lat ? r.gps : null;
        if (!loc) return false;
        return haversineKm(pLat, pLng, Number(loc.lat), Number(loc.lng)) <= 10;
      });

      const targetRiders = nearbyRiders.length > 0
        ? nearbyRiders
        : vehicleMatchedRiders.filter((r) => doesRideMatchRiderZone(ride, r));
      targetRiders.forEach((r) => emitSocketEvent('job:new', jobPayload, `rider:${r.id}`));

      if (userId) {
        await dispatchNotification({
          title: `Ride Booked — ${ride.vehicle_type}`,
          message: `Booking #${ride.id} from ${ride.pickup_location} to ${ride.drop_location} · Est. Fare ₹${Number(ride.fare || 0)} · OTP: ${ride.otp}`,
          targetRole: userId,
          userId,
          socketRoom: `customer:${userId}`,
          category: 'booking',
          channels: ['in_app', 'push', 'whatsapp', 'sms'],
          meta: { bookingId: ride.id, type: 'ride', fare: Number(ride.fare || 0), otp: ride.otp }
        });
      }

      res.json({ success: true, message: 'Ride booked successfully', ride });
    } catch (err) {
      res.status(500).json({ success: false, message: 'Failed to book ride' });
    }
  },

  getRides: async (req, res) => {
    const role = req.authUser?.role;
    const uid = req.authUser?.id;
    let rows;
    if (role === 'admin' || role === 'super_admin') {
      const { userId } = req.query;
      rows = (userId
        ? await query('SELECT * FROM rides WHERE user_id = $1 ORDER BY created_at DESC', [userId])
        : await query('SELECT * FROM rides ORDER BY created_at DESC LIMIT 100')).rows;
    } else if (role === 'rider') {
      rows = (await query(
        "SELECT * FROM rides WHERE partner_id = $1 OR assigned_rider_id = $1 OR status IN ('searching', 'pending') ORDER BY created_at DESC LIMIT 100",
        [uid]
      )).rows;
    } else {
      rows = (await query('SELECT * FROM rides WHERE user_id = $1 ORDER BY created_at DESC', [uid])).rows;
    }
    res.json({ success: true, rides: rows });
  },

  getRideById: async (req, res) => {
    const { rows } = await query('SELECT * FROM rides WHERE id = $1 LIMIT 1', [req.params.id]);
    const ride = rows[0];
    if (!ride) return res.status(404).json({ success: false, message: 'Ride not found' });
    const role = req.authUser?.role;
    const uid = req.authUser?.id;
    const isAdmin = role === 'admin' || role === 'super_admin';
    const isRider = role === 'rider' && (ride.partner_id === uid || ride.assigned_rider_id === uid || ['searching', 'pending'].includes(ride.status));
    if (!isAdmin && ride.user_id !== uid && !isRider) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
    let partnerLocation = null;
    const assignedId = ride.partner_id || ride.assigned_rider_id;
    if (assignedId) {
      const { rows: pRows } = await query('SELECT location, gps FROM partners WHERE id = $1 LIMIT 1', [assignedId]);
      partnerLocation = pRows[0]?.location || pRows[0]?.gps || null;
    }
    res.json({ success: true, ride: { ...ride, partner_location: partnerLocation } });
  },

  updateRideStatus: async (req, res) => {
    try {
      const { id } = req.params;
      const { status } = req.body;
      const { rows: existing } = await query('SELECT * FROM rides WHERE id = $1 LIMIT 1', [id]);
      const ride = existing[0];
      if (!ride) return res.status(404).json({ success: false, message: 'Ride not found' });
      const role = req.authUser?.role;
      const uid = req.authUser?.id;
      const isAdmin = role === 'admin' || role === 'super_admin';
      const isAssignedRider = role === 'rider' && (ride.partner_id === uid || ride.assigned_rider_id === uid);
      if (!isAdmin && ride.user_id !== uid && !isAssignedRider) {
        return res.status(403).json({ success: false, message: 'Access denied' });
      }

      const updated = await withTransaction(async (client) => {
        if (status === 'completed' && ride.status !== 'completed') {
          if (String(ride.payment_method || '').toUpperCase() === 'WALLET' && ride.user_id) {
            const { rows: existingDebit } = await client.query(
              "SELECT id FROM transactions WHERE job_id = $1 AND user_id = $2 AND type = 'debit' LIMIT 1",
              [ride.id, ride.user_id]
            );
            if (!existingDebit[0]) {
              await client.query('UPDATE users SET wallet_balance = GREATEST(0, wallet_balance - $1), updated_at = NOW() WHERE id = $2', [ride.fare, ride.user_id]);
              await client.query(
                `INSERT INTO transactions (id, job_id, user_id, type, title, amount, status, date)
                 VALUES ($1,$2,$3,'debit',$4,$5,'paid',$6)`,
                ['tx_' + uuidv4().slice(0, 8), ride.id, ride.user_id, `Ride to ${ride.drop_location}`, ride.fare, new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })]
              );
            }
          }
          if (ride.partner_id) {
            const { rows: existingCredit } = await client.query(
              "SELECT id FROM transactions WHERE job_id = $1 AND type = 'credit' LIMIT 1",
              [ride.id]
            );
            if (!existingCredit[0]) {
              const earnings = Math.round(Number(ride.fare) * 0.85);
              await client.query(
                'UPDATE partners SET wallet_balance = wallet_balance + $1, total_trips = total_trips + 1 WHERE id = $2',
                [earnings, ride.partner_id]
              );
              await client.query(
                `INSERT INTO transactions (id, job_id, user_id, type, category, title, amount, status, date)
                 VALUES ($1,$2,$3,'credit','Trip Earnings',$4,$5,'paid',$6)`,
                ['tx_' + uuidv4().slice(0, 8), ride.id, ride.partner_id, `Trip (${ride.pickup_location} -> ${ride.drop_location})`, earnings, new Date().toLocaleDateString('en-IN')]
              );
            }
          }
        }
        const { rows } = await client.query(
          'UPDATE rides SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING *',
          [status, id]
        );
        return rows[0];
      });

      emitSocketEvent('job:status_update', {
        jobId: updated.id,
        jobType: 'ride',
        status: updated.status,
        ride: updated
      });

      res.json({ success: true, ride: updated });
    } catch (err) {
      res.status(500).json({ success: false, message: 'Failed to update ride status' });
    }
  },

  payRide: async (req, res) => {
    try {
      const { id } = req.params;
      const { paymentMethod = 'Cash', paymentId = null } = req.body;
      const normalized = String(paymentMethod).trim().toUpperCase();
      const targetMethod = normalized === 'WALLET' ? 'WALLET' : normalized === 'UPI' || normalized === 'RAZORPAY' || normalized === 'ONLINE' ? 'UPI' : 'Cash';

      const { rows: existing } = await query('SELECT * FROM rides WHERE id = $1 LIMIT 1', [id]);
      const ride = existing[0];
      if (!ride) return res.status(404).json({ success: false, message: 'Ride not found' });

      const role = req.authUser?.role;
      const uid = req.authUser?.id;
      const isAdmin = role === 'admin' || role === 'super_admin';
      if (!isAdmin && ride.user_id !== uid) {
        return res.status(403).json({ success: false, message: 'Access denied' });
      }

      if (['cancelled', 'refunded'].includes(String(ride.status || '').toLowerCase())) {
        return res.status(400).json({ success: false, message: 'Cannot pay for a cancelled ride.' });
      }

      const result = await withTransaction(async (client) => {
        let newWalletBalance = null;
        if (targetMethod === 'WALLET') {
          const { rows: existingDebit } = await client.query(
            "SELECT id FROM transactions WHERE job_id = $1 AND user_id = $2 AND type = 'debit' LIMIT 1",
            [ride.id, ride.user_id]
          );
          if (!existingDebit[0]) {
            const { rows: uRows } = await client.query(
              'SELECT wallet_balance FROM users WHERE id = $1 FOR UPDATE',
              [ride.user_id]
            );
            const curBal = Number(uRows[0]?.wallet_balance || 0);
            const fareAmt = Number(ride.fare || 0);
            if (!uRows[0] || curBal < fareAmt) {
              return { error: `Insufficient wallet balance (₹${curBal} available, ₹${fareAmt} required).`, status: 400 };
            }
            const { rows: updatedUser } = await client.query(
              'UPDATE users SET wallet_balance = wallet_balance - $1, updated_at = NOW() WHERE id = $2 RETURNING wallet_balance',
              [fareAmt, ride.user_id]
            );
            newWalletBalance = Number(updatedUser[0]?.wallet_balance ?? curBal - fareAmt);
            const dateStr = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
            await client.query(
              `INSERT INTO transactions (id, job_id, user_id, type, category, title, amount, status, date)
               VALUES ($1,$2,$3,'debit','Ride Payment',$4,$5,'paid',$6)`,
              ['tx_' + uuidv4().slice(0, 8), ride.id, ride.user_id, `Ride #${ride.id} (${ride.drop_location || 'Trip'})`, fareAmt, dateStr]
            );
          } else {
            const { rows: uRows } = await client.query('SELECT wallet_balance FROM users WHERE id = $1 LIMIT 1', [ride.user_id]);
            newWalletBalance = uRows[0] ? Number(uRows[0].wallet_balance) : null;
          }
        } else if (targetMethod === 'UPI' && paymentId) {
          await client.query(
            'UPDATE transactions SET job_id = $1, updated_at = NOW() WHERE razorpay_payment_id = $2 AND (job_id IS NULL OR job_id = $1)',
            [ride.id, paymentId]
          );
        }

        const { rows: updatedRideRows } = await client.query(
          'UPDATE rides SET payment_method = $1, payment_mode = $1, updated_at = NOW() WHERE id = $2 RETURNING *',
          [targetMethod, ride.id]
        );
        return { ride: updatedRideRows[0], walletBalance: newWalletBalance };
      });

      if (result.error) {
        return res.status(result.status || 400).json({ success: false, message: result.error });
      }

      if (result.walletBalance !== null) {
        emitSocketEvent('wallet:updated', {
          userId: ride.user_id,
          balance: result.walletBalance
        });
      }
      emitSocketEvent('job:status_update', {
        jobId: result.ride.id,
        jobType: 'ride',
        status: result.ride.status,
        ride: result.ride
      });

      return res.json({
        success: true,
        ride: result.ride,
        walletBalance: result.walletBalance
      });
    } catch (err) {
      console.error('payRide error:', err);
      return res.status(500).json({ success: false, message: 'Failed to process ride payment' });
    }
  },

  rateRide: async (req, res) => {
    const { id } = req.params;
    const { rating, review } = req.body;
    const numRating = Number(rating);
    if (!Number.isFinite(numRating) || numRating < 1 || numRating > 5) {
      return res.status(400).json({ success: false, message: 'Rating must be between 1 and 5.' });
    }
    const { rows: existing } = await query('SELECT user_id, status, partner_id, assigned_rider_id FROM rides WHERE id = $1 LIMIT 1', [id]);
    if (!existing[0]) return res.status(404).json({ success: false, message: 'Ride not found' });
    const isAdmin = ['admin', 'super_admin'].includes(req.authUser?.role);
    if (!isAdmin && existing[0].user_id !== req.authUser?.id) {
      return res.status(403).json({ success: false, message: 'Only the passenger may rate this ride' });
    }
    if (existing[0].status !== 'completed') {
      return res.status(400).json({ success: false, message: 'Only completed rides can be rated.' });
    }
    const { rows } = await query(
      'UPDATE rides SET rating = $1, review = $2, updated_at = NOW() WHERE id = $3 RETURNING *',
      [numRating, review || '', id]
    );
    const pId = existing[0].partner_id || existing[0].assigned_rider_id;
    if (pId) {
      await query(
        `UPDATE partners
         SET rating = COALESCE((SELECT ROUND(AVG(rating)::numeric, 1) FROM rides WHERE (partner_id = $1 OR assigned_rider_id = $1) AND rating IS NOT NULL), rating)
         WHERE id = $1`,
        [pId]
      );
    }
    res.json({ success: true, ride: rows[0] });
  }
};

// --- PARCEL & PICK-DROP CONTROLLERS ---
export const parcelController = {
  estimateFare: async (req, res) => {
    const { size = 'small', distanceKm = 6, pickupCoords = null, dropCoords = null } = req.body;
    const safeSize = ['small', 'medium', 'large'].includes(String(size)) ? String(size) : 'small';
    const serverDistanceKm = resolveServerDistanceKm(pickupCoords, dropCoords, distanceKm);
    const { rows } = await query('SELECT * FROM pricing_rules WHERE service = $1 LIMIT 1', [`parcel_${safeSize}`]);
    const rule = rows[0] || { base_fare: 40, per_km_rate: 9, min_fare: 40 };
    const fare = Math.max(Number(rule.min_fare || 40), Math.round(Number(rule.base_fare) + serverDistanceKm * Number(rule.per_km_rate)));
    res.json({ success: true, size: safeSize, distanceKm: serverDistanceKm, fare });
  },

  bookParcel: async (req, res) => {
    const {
      receiverName,
      receiverPhone,
      pickupAddress,
      dropAddress,
      pickupCoords = null,
      dropCoords = null,
      packageSize = 'small',
      packageType = 'Documents',
      weightKg = 1,
      distanceKm = 6,
      paymentMethod = 'UPI'
    } = req.body;
    const userId = req.authUser?.id || req.body.userId;
    const senderName = req.authUser?.name || req.body.senderName || 'Customer';
    const senderPhone = req.authUser?.phone || req.body.senderPhone || '';
    const activeBoundary = await getActiveBoundary();
    const parcelBoundaryCheck = validateRouteAgainstBoundary(pickupAddress, pickupCoords, dropAddress, dropCoords, activeBoundary);
    if (!parcelBoundaryCheck.allowed) {
      return res.status(400).json({ success: false, message: parcelBoundaryCheck.message });
    }
    const safeSize = ['small', 'medium', 'large'].includes(String(packageSize)) ? String(packageSize) : 'small';
    const serverDistanceKm = resolveServerDistanceKm(pickupCoords, dropCoords, distanceKm);

    const { rows: pRules } = await query('SELECT * FROM pricing_rules WHERE service = $1 LIMIT 1', [`parcel_${safeSize}`]);
    const rule = pRules[0] || { base_fare: 40, per_km_rate: 9, min_fare: 40, surge_multiplier: 1.0 };
    const surgeInfo = await getEffectiveSurge({ manualSurge: Number(rule.surge_multiplier || 1), pickupCoords });
    const fare = Math.max(Number(rule.min_fare || 40), Math.round(Number(rule.base_fare) + serverDistanceKm * Number(rule.per_km_rate) * surgeInfo.effectiveSurge));
    const parcelId = `prc_${uuidv4().slice(0, 8)}`;
    const otp = String(Math.floor(1000 + Math.random() * 9000));

    const result = await withTransaction(async (client) => {
      if (String(paymentMethod).toUpperCase() === 'WALLET' && userId) {
        const { rows: uRows } = await client.query('SELECT wallet_balance FROM users WHERE id = $1 FOR UPDATE', [userId]);
        if (!uRows[0] || Number(uRows[0].wallet_balance || 0) < fare) {
          return { error: 'Insufficient wallet balance for this parcel.', status: 400 };
        }
        await client.query('UPDATE users SET wallet_balance = wallet_balance - $1, updated_at = NOW() WHERE id = $2', [fare, userId]);
        await client.query(
          `INSERT INTO transactions (id, user_id, type, title, amount, status, date)
           VALUES ($1,$2,'debit',$3,$4,'paid',$5)`,
          ['tx_' + uuidv4().slice(0, 8), userId, `Parcel to ${dropAddress}`, fare, new Date().toLocaleDateString('en-IN')]
        );
      }
      const { rows } = await client.query(
        `INSERT INTO parcels
          (id, user_id, sender_name, sender_phone, receiver_name, receiver_phone, pickup_address, drop_address, package_size, package_type, weight_kg, distance_km, fare, payment_method, status, otp)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'searching',$15)
         RETURNING *`,
        [
          parcelId, userId, senderName, senderPhone, receiverName, receiverPhone,
          pickupAddress, dropAddress, safeSize, packageType, weightKg, serverDistanceKm,
          fare, paymentMethod, otp
        ]
      );
      return { parcel: rows[0] };
    });

    if (result.error) {
      return res.status(result.status).json({ success: false, message: result.error });
    }
    const parcel = result.parcel;
    const { rows: parcelCfgRows } = await query("SELECT value FROM app_settings WHERE key = 'global' LIMIT 1");
    const parcelCommRate = Number(parcelCfgRows[0]?.value?.riderCommission ?? 10) / 100;
    emitSocketEvent('job:new', {
      id: parcel.id,
      jobType: 'parcel',
      pickupTitle: parcel.pickup_address,
      pickupAddress: parcel.pickup_address,
      pickupCoords,
      dropTitle: parcel.drop_address,
      dropAddress: parcel.drop_address,
      dropCoords,
      customerName: parcel.sender_name,
      fare: Number(parcel.fare),
      platformFee: Math.round(Number(parcel.fare) * parcelCommRate),
      tips: 0,
      distance: `${parcel.distance_km} km`,
      estTime: '20 min',
      otp: parcel.otp,
      packageSize: parcel.package_size,
      packageType: parcel.package_type,
      raw: parcel
    }, 'riders');
    if (userId) {
      await dispatchNotification({
        title: `Parcel Booked — #${parcel.id}`,
        message: `Pickup: ${parcel.pickup_address} → Drop: ${parcel.drop_address} · Fare ₹${Number(parcel.fare || 0)} · OTP: ${parcel.otp}`,
        targetRole: userId,
        userId,
        socketRoom: `customer:${userId}`,
        category: 'booking',
        channels: ['in_app', 'push', 'whatsapp', 'sms'],
        meta: { bookingId: parcel.id, type: 'parcel', fare: Number(parcel.fare || 0), otp: parcel.otp }
      });
    }
    res.json({ success: true, parcel });
  },

  getParcels: async (req, res) => {
    const isAdmin = ['admin', 'super_admin'].includes(req.authUser?.role);
    const uid = req.authUser?.id;
    let rows;
    if (isAdmin) {
      const { userId } = req.query;
      rows = (userId
        ? await query('SELECT * FROM parcels WHERE user_id = $1 ORDER BY created_at DESC', [userId])
        : await query('SELECT * FROM parcels ORDER BY created_at DESC LIMIT 100')).rows;
    } else if (req.authUser?.role === 'rider') {
      rows = (await query(
        "SELECT * FROM parcels WHERE partner_id = $1 OR status IN ('searching', 'pending') ORDER BY created_at DESC LIMIT 100",
        [uid]
      )).rows;
    } else {
      rows = (await query('SELECT * FROM parcels WHERE user_id = $1 ORDER BY created_at DESC', [uid])).rows;
    }
    res.json({ success: true, parcels: rows });
  },

  updateParcelStatus: async (req, res) => {
    const { id } = req.params;
    const { status } = req.body || {};
    const { rows: existing } = await query('SELECT user_id, partner_id FROM parcels WHERE id = $1 LIMIT 1', [id]);
    if (!existing[0]) return res.status(404).json({ success: false, message: 'Parcel not found' });
    const role = req.authUser?.role;
    const uid = req.authUser?.id;
    const isAdmin = role === 'admin' || role === 'super_admin';
    const isRider = role === 'rider' && existing[0].partner_id === uid;
    if (!isAdmin && existing[0].user_id !== uid && !isRider) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
    const { rows } = await query(
      'UPDATE parcels SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING *',
      [status || 'cancelled', id]
    );
    emitSocketEvent('job:status_update', { jobId: id, jobType: 'parcel', status: rows[0].status });
    res.json({ success: true, parcel: rows[0] });
  },

  bookPickDrop: async (req, res) => {
    const { pickupAddress, dropAddress, itemDescription, instructions, distanceKm = 4, paymentMethod = 'UPI' } = req.body;
    const userId = req.authUser?.id || req.body.userId;
    const userName = req.authUser?.name || req.body.userName || 'Customer';
    const safeDist = Math.max(1, Math.min(200, Number(distanceKm) || 4));
    const { rows: pdRules } = await query("SELECT * FROM pricing_rules WHERE service = 'pickdrop' LIMIT 1");
    const rule = pdRules[0] || { base_fare: 45, per_km_rate: 10, min_fare: 55 };
    const fare = Math.max(Number(rule.min_fare || 55), Math.round(Number(rule.base_fare) + safeDist * Number(rule.per_km_rate)));
    const partner = (await query("SELECT * FROM partners WHERE is_online = TRUE LIMIT 1")).rows[0];
    const pdId = `pd_${uuidv4().slice(0, 8)}`;
    const otp = String(Math.floor(1000 + Math.random() * 9000));

    const result = await withTransaction(async (client) => {
      if (String(paymentMethod).toUpperCase() === 'WALLET' && userId) {
        const { rows: uRows } = await client.query('SELECT wallet_balance FROM users WHERE id = $1 FOR UPDATE', [userId]);
        if (!uRows[0] || Number(uRows[0].wallet_balance || 0) < fare) {
          return { error: 'Insufficient wallet balance for Pick & Drop.', status: 400 };
        }
        await client.query('UPDATE users SET wallet_balance = wallet_balance - $1, updated_at = NOW() WHERE id = $2', [fare, userId]);
        await client.query(
          `INSERT INTO transactions (id, user_id, type, title, amount, status, date)
           VALUES ($1,$2,'debit',$3,$4,'paid',$5)`,
          ['tx_' + uuidv4().slice(0, 8), userId, `Pick & Drop to ${dropAddress}`, fare, new Date().toLocaleDateString('en-IN')]
        );
      }
      const { rows } = await client.query(
        `INSERT INTO pickdrops
          (id, user_id, user_name, pickup_address, drop_address, item_description, instructions, fare, payment_method, partner_id, partner_name, status, otp)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'searching',$12)
         RETURNING *`,
        [pdId, userId, userName, pickupAddress, dropAddress, itemDescription, instructions || '', fare, paymentMethod, partner?.id || null, partner?.name || 'Ramesh K', otp]
      );
      return { pickdrop: rows[0] };
    });
    if (result.error) {
      return res.status(result.status).json({ success: false, message: result.error });
    }
    res.json({ success: true, pickdrop: result.pickdrop });
  },

  getPickDrops: async (req, res) => {
    const isAdmin = ['admin', 'super_admin'].includes(req.authUser?.role);
    const { userId } = req.query;
    const rows = isAdmin
      ? (userId
        ? await query('SELECT * FROM pickdrops WHERE user_id = $1 ORDER BY created_at DESC', [userId])
        : await query('SELECT * FROM pickdrops ORDER BY created_at DESC LIMIT 100')).rows
      : (await query('SELECT * FROM pickdrops WHERE user_id = $1 ORDER BY created_at DESC', [req.authUser?.id])).rows;
    res.json({ success: true, pickdrops: rows });
  }
};

// --- FOOD ORDERING CONTROLLERS ---
export const foodController = {
  getRestaurants: async (req, res) => {
    const { search, cuisine, city } = req.query;
    let sql = "SELECT * FROM restaurants WHERE status = 'approved'";
    const params = [];
    if (search) {
      params.push(`%${search.toLowerCase()}%`);
      sql += ` AND (LOWER(name) LIKE $${params.length} OR LOWER(COALESCE(cuisine,'')) LIKE $${params.length})`;
    }
    if (cuisine && cuisine !== 'All') {
      params.push(`%${cuisine.toLowerCase()}%`);
      sql += ` AND LOWER(cuisines::text) LIKE $${params.length}`;
    }
    if (city && city !== 'All Cities') {
      params.push(`%${city.toLowerCase()}%`);
      sql += ` AND LOWER(COALESCE(city, area, '')) LIKE $${params.length}`;
    }
    const { rows } = await query(sql, params);
    res.json({ success: true, restaurants: rows });
  },

  getRestaurantById: async (req, res) => {
    const { id } = req.params;
    if (id === 'rest_99') {
      return res.json({
        success: true,
        restaurant: {
          id: 'rest_99',
          name: 'V RIDE 99 Store',
          cuisines: ['Meals', 'Tiffins', 'Snacks'],
          area: 'All Serviceable Areas',
          city: 'Hyderabad',
          delivery_fee: 0,
          min_order: 0,
          delivery_time: '20-25 min',
          rating: 4.6
        },
        menu: [
          { id: '99_1', restaurant_id: 'rest_99', name: 'Chicken Dum Biryani Mini', price: 35, is_veg: false, category: '99 Store', description: 'Quick single-serve biryani box' },
          { id: '99_2', restaurant_id: 'rest_99', name: 'Paneer Butter Masala Bowl', price: 39, is_veg: true, category: '99 Store', description: 'Rich paneer curry with jeera rice' },
          { id: '99_3', restaurant_id: 'rest_99', name: 'Masala Dosa + Sambar', price: 29, is_veg: true, category: '99 Store', description: 'Crispy tiffin dosa with chutney' },
          { id: '99_4', restaurant_id: 'rest_99', name: 'Veg Fried Rice Mini', price: 29, is_veg: true, category: '99 Store', description: 'Wok-tossed veg fried rice' }
        ]
      });
    }
    const { rows: restRows } = await query('SELECT * FROM restaurants WHERE id = $1 LIMIT 1', [id]);
    if (!restRows[0]) return res.status(404).json({ success: false, message: 'Restaurant not found' });
    const [menuRes, offersRes] = await Promise.all([
      query('SELECT * FROM menu_items WHERE restaurant_id = $1', [id]),
      query("SELECT * FROM vendor_offers WHERE restaurant_id = $1 AND active = TRUE AND (valid_until IS NULL OR valid_until = '' OR valid_until >= $2)", [id, new Date().toISOString().slice(0, 10)])
    ]);
    res.json({ success: true, restaurant: restRows[0], menu: menuRes.rows, offers: offersRes.rows });
  },

  createFoodOrder: async (req, res) => {
    const {
      restaurantId = 'rest_paradise',
      restaurantName = 'Paradise Biryani',
      items = [],
      couponCode = '',
      deliveryAddress = 'Flat 402, Lotus Residency, Miyapur, Hyderabad',
      paymentMethod = 'UPI'
    } = req.body;
    const userId = req.authUser?.id || req.body.userId;
    const userName = req.authUser?.name || req.body.userName || 'Customer';

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: 'Order must include at least one item.' });
    }

    const { rows: restRows } = await query('SELECT * FROM restaurants WHERE id = $1 LIMIT 1', [restaurantId]);
    const rest = restRows[0];
    const deliveryFee = rest ? Number(rest.delivery_fee ?? 40) : 40;

    const itemIds = items.map((i) => i.id).filter(Boolean);
    const { rows: dbMenuRows } = itemIds.length
      ? await query('SELECT id, price, name, category FROM menu_items WHERE id = ANY($1::text[])', [itemIds])
      : { rows: [] };
    const menuMap = new Map(dbMenuRows.map((m) => [m.id, m]));

    let serverSubtotal = 0;
    const sanitizedItems = [];
    for (const it of items) {
      const qty = Math.max(1, Math.min(50, Math.floor(Number(it.quantity ?? it.qty ?? 1) || 1)));
      const dbMenu = it.id ? menuMap.get(it.id) : null;
      let unitPrice;
      if (dbMenu) {
        unitPrice = Number(dbMenu.price);
      } else if (restaurantId === 'rest_99') {
        const store99Prices = { '99_1': 35, '99_2': 39, '99_3': 29, '99_4': 29 };
        unitPrice = store99Prices[it.id] || Number(it.price || 39);
      } else {
        return res.status(400).json({ success: false, message: `Unknown menu item: ${it.name || it.id}` });
      }
      serverSubtotal += unitPrice * qty;
      sanitizedItems.push({ ...it, name: dbMenu?.name || it.name, category: dbMenu?.category || it.category || '', price: unitPrice, quantity: qty });
    }

    await ensurePromoSchema();
    const todayIso = new Date().toISOString().slice(0, 10);
    const serverTax = Math.round(serverSubtotal * 0.05);
    let serverDiscount = 0;
    let appliedCouponId = null;
    let appliedOfferId = null;
    const cleanCode = String(couponCode || '').trim().toUpperCase();
    if (cleanCode) {
      const { rows: cpnRows } = await query(
        `SELECT * FROM coupons
         WHERE UPPER(code) = $1
           AND active = TRUE
           AND (approval_status IS NULL OR approval_status = 'approved')
           AND (restaurant_id IS NULL OR restaurant_id = '' OR restaurant_id = $2)
         LIMIT 1`,
        [cleanCode, restaurantId]
      );
      const cpn = cpnRows[0];
      const disc = computePromoDiscount(cpn, sanitizedItems, serverSubtotal, todayIso);
      if (disc > 0) {
        serverDiscount = disc;
        appliedCouponId = cpn.id;
      }
    }
    if (serverDiscount === 0) {
      const { rows: offerRows } = await query(
        `SELECT * FROM vendor_offers
         WHERE restaurant_id = $1
           AND active = TRUE
           AND (approval_status IS NULL OR approval_status = 'approved')`,
        [restaurantId]
      );
      let bestDisc = 0;
      let bestOffer = null;
      for (const off of offerRows) {
        const disc = computePromoDiscount(off, sanitizedItems, serverSubtotal, todayIso);
        if (disc > bestDisc) {
          bestDisc = disc;
          bestOffer = off;
        }
      }
      if (bestDisc > 0 && bestOffer) {
        serverDiscount = bestDisc;
        appliedOfferId = bestOffer.id;
      }
    }
    const serverTotal = Math.max(0, serverSubtotal + deliveryFee + serverTax - serverDiscount);

    const orderId = `ord_${uuidv4().slice(0, 8)}`;
    const otp = String(Math.floor(1000 + Math.random() * 9000));

    const result = await withTransaction(async (client) => {
      if (String(paymentMethod).toUpperCase() === 'WALLET' && userId) {
        const { rows: uRows } = await client.query('SELECT wallet_balance FROM users WHERE id = $1 FOR UPDATE', [userId]);
        if (!uRows[0] || Number(uRows[0].wallet_balance || 0) < serverTotal) {
          return { error: 'Insufficient wallet balance for this food order.', status: 400 };
        }
        await client.query('UPDATE users SET wallet_balance = wallet_balance - $1, updated_at = NOW() WHERE id = $2', [serverTotal, userId]);
        await client.query(
          `INSERT INTO transactions (id, user_id, type, title, amount, status, date)
           VALUES ($1,$2,'debit',$3,$4,'paid',$5)`,
          ['tx_' + uuidv4().slice(0, 8), userId, `Food order from ${rest?.name || restaurantName}`, serverTotal, new Date().toLocaleDateString('en-IN')]
        );
      }

      const { rows } = await client.query(
        `INSERT INTO food_orders
          (id, user_id, user_name, restaurant_id, restaurant_name, items, subtotal, delivery_fee, tax, discount, total, delivery_address, payment_method, partner_id, partner_name, partner_phone, status, otp)
         VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9,$10,$11,$12,$13,NULL,NULL,NULL,'placed',$14)
         RETURNING *`,
        [
          orderId, userId, userName, restaurantId, rest?.name || restaurantName, JSON.stringify(sanitizedItems),
          serverSubtotal, deliveryFee, serverTax, serverDiscount, serverTotal, deliveryAddress, paymentMethod, otp
        ]
      );
      if (appliedCouponId) {
        await client.query(
          `UPDATE coupons
           SET used_count = COALESCE(used_count, 0) + 1,
               total_discount_given = COALESCE(total_discount_given, 0) + $1,
               revenue_generated = COALESCE(revenue_generated, 0) + $2,
               updated_at = NOW()
           WHERE id = $3`,
          [serverDiscount, serverTotal, appliedCouponId]
        );
      }
      if (appliedOfferId) {
        await client.query(
          `UPDATE vendor_offers
           SET used_count = COALESCE(used_count, 0) + 1,
               total_discount_given = COALESCE(total_discount_given, 0) + $1,
               revenue_generated = COALESCE(revenue_generated, 0) + $2,
               updated_at = NOW()
           WHERE id = $3`,
          [serverDiscount, serverTotal, appliedOfferId]
        );
      }
      return { order: rows[0] };
    });

    if (result.error) {
      return res.status(result.status).json({ success: false, message: result.error });
    }
    const order = result.order;
    emitSocketEvent('order:new', order, 'vendors');
    await dispatchNotification({
      title: `New Order #${order.id} — ₹${Number(order.total || 0)}`,
      message: `${userName || 'Customer'} ordered ${sanitizedItems.length} item(s) · ${String(paymentMethod || 'COD').toUpperCase()}`,
      targetRole: restaurantId,
      userId: restaurantId,
      socketRoom: `vendor:${restaurantId}`,
      category: 'order',
      channels: ['in_app', 'push', 'whatsapp', 'sms'],
      meta: { orderId: order.id, total: Number(order.total || 0), itemCount: sanitizedItems.length }
    });
    if (userId) {
      await dispatchNotification({
        title: `Order & Payment Confirmed — #${order.id}`,
        message: `₹${Number(order.total || 0)} (${String(paymentMethod || 'COD').toUpperCase()}) for ${rest?.name || restaurantName || 'your order'} · OTP: ${order.otp}`,
        targetRole: userId,
        userId,
        socketRoom: `customer:${userId}`,
        category: 'payment',
        channels: ['in_app', 'push', 'email'],
        meta: { orderId: order.id, amount: Number(order.total || 0), paymentMethod }
      });
    }
    res.json({ success: true, order });
  },

  getOrders: async (req, res) => {
    const role = req.authUser?.role;
    const uid = req.authUser?.id;
    let rows;
    if (role === 'admin' || role === 'super_admin') {
      const { userId } = req.query;
      rows = (userId
        ? await query('SELECT * FROM food_orders WHERE user_id = $1 ORDER BY created_at DESC', [userId])
        : await query('SELECT * FROM food_orders ORDER BY created_at DESC LIMIT 100')).rows;
    } else if (role === 'vendor') {
      const restId = req.authUser?.restaurantId || uid;
      rows = (await query('SELECT * FROM food_orders WHERE restaurant_id = $1 ORDER BY created_at DESC LIMIT 100', [restId])).rows;
    } else if (role === 'rider') {
      rows = (await query(
        "SELECT * FROM food_orders WHERE assigned_rider_id = $1 OR partner_id = $1 OR status IN ('ready_for_pickup', 'ready', 'placed') ORDER BY created_at DESC LIMIT 100",
        [uid]
      )).rows;
    } else {
      rows = (await query('SELECT * FROM food_orders WHERE user_id = $1 ORDER BY created_at DESC', [uid])).rows;
    }
    res.json({ success: true, orders: rows });
  },

  getOrderById: async (req, res) => {
    const { rows } = await query('SELECT * FROM food_orders WHERE id = $1 LIMIT 1', [req.params.id]);
    const ord = rows[0];
    if (!ord) return res.status(404).json({ success: false, message: 'Order not found' });
    const role = req.authUser?.role;
    const uid = req.authUser?.id;
    const isAdmin = role === 'admin' || role === 'super_admin';
    const isVendor = role === 'vendor' && ord.restaurant_id === (req.authUser?.restaurantId || uid);
    const isRider = role === 'rider' && (ord.assigned_rider_id === uid || ord.partner_id === uid);
    if (!isAdmin && ord.user_id !== uid && !isVendor && !isRider) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
    res.json({ success: true, order: ord });
  },

  updateOrderStatus: async (req, res) => {
    const { rows: existingRows } = await query('SELECT * FROM food_orders WHERE id = $1 LIMIT 1', [req.params.id]);
    const ord = existingRows[0];
    if (!ord) return res.status(404).json({ success: false, message: 'Order not found' });
    const role = req.authUser?.role;
    const uid = req.authUser?.id;
    const isAdmin = role === 'admin' || role === 'super_admin';
    const isVendor = role === 'vendor' && ord.restaurant_id === (req.authUser?.restaurantId || uid);
    const isRider = role === 'rider' && (ord.assigned_rider_id === uid || ord.partner_id === uid);
    if (!isAdmin && ord.user_id !== uid && !isVendor && !isRider) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
    const { rows } = await query(
      'UPDATE food_orders SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING *',
      [req.body.status, req.params.id]
    );
    emitSocketEvent('order:status_update', {
      orderId: rows[0].id,
      status: rows[0].status,
      order: rows[0]
    });
    res.json({ success: true, order: rows[0] });
  }
};

// --- DELIVERY PARTNER CONTROLLERS ---
export const partnerController = {
  getProfile: async (req, res) => {
    const { rows } = await query('SELECT * FROM partners WHERE id = $1 LIMIT 1', [req.params.id || 'ptn_ramesh']);
    const partner = rows[0] || (await query('SELECT * FROM partners LIMIT 1')).rows[0];
    res.json({ success: true, partner });
  },

  toggleOnline: async (req, res) => {
    const { id } = req.params;
    const { rows } = await query('SELECT is_online FROM partners WHERE id = $1 LIMIT 1', [id]);
    if (!rows[0]) return res.status(404).json({ success: false, message: 'Partner not found' });
    const next = !rows[0].is_online;
    const { rows: updated } = await query('UPDATE partners SET is_online = $1, updated_at = NOW() WHERE id = $2 RETURNING *', [next, id]);
    res.json({ success: true, partner: updated[0] });
  },

  getJobs: async (req, res) => {
    const [ridesRes, parcelsRes, foodRes] = await Promise.all([
      query("SELECT * FROM rides WHERE status IN ('searching','accepted') ORDER BY created_at DESC LIMIT 20"),
      query("SELECT * FROM parcels WHERE status IN ('searching','accepted') ORDER BY created_at DESC LIMIT 20"),
      query("SELECT * FROM food_orders WHERE status IN ('placed','preparing','ready') ORDER BY created_at DESC LIMIT 20")
    ]);
    res.json({
      success: true,
      jobs: { rides: ridesRes.rows, parcels: parcelsRes.rows, foodOrders: foodRes.rows }
    });
  },

  requestWithdrawal: async (req, res) => {
    const partnerId = req.authUser?.id;
    const amount = Number(req.body.amount || 0);
    const bank = req.body.bank || 'HDFC Bank';
    if (!partnerId) return res.status(401).json({ success: false, message: 'Authentication required' });
    if (!Number.isFinite(amount) || amount < 100) {
      return res.status(400).json({ success: false, message: 'Minimum withdrawal amount is ₹100' });
    }
    const result = await withTransaction(async (client) => {
      const { rows: partnerRows } = await client.query('SELECT name, wallet_balance FROM partners WHERE id = $1 FOR UPDATE', [partnerId]);
      if (!partnerRows[0]) return { error: 'Partner not found', status: 404 };
      const curBal = Number(partnerRows[0].wallet_balance || 0);
      if (curBal < amount) {
        return { error: 'Insufficient wallet balance', status: 400 };
      }
      const newBal = curBal - amount;
      await client.query('UPDATE partners SET wallet_balance = $1, updated_at = NOW() WHERE id = $2', [newBal, partnerId]);
      const { rows } = await client.query(
        `INSERT INTO payouts (id, partner_id, partner_name, type, amount, bank_account, status)
         VALUES ($1,$2,$3,'rider',$4,$5,'pending') RETURNING *`,
        [`pay_${uuidv4().slice(0, 8)}`, partnerId, partnerRows[0].name || 'Rider', amount, bank]
      );
      return { payout: rows[0], walletBalance: newBal };
    });
    if (result.error) {
      return res.status(result.status).json({ success: false, message: result.error });
    }
    res.json({ success: true, payout: result.payout, walletBalance: result.walletBalance, message: 'Withdrawal request submitted' });
  }
};

// --- ADMIN CONTROLLERS ---
export const adminController = {
  getDashboardStats: async (req, res) => {
    const [usersRes, partnersRes, ridesRes, parcelsRes, foodRes, restRes, ticketsRes] = await Promise.all([
      query('SELECT COUNT(*)::int AS c FROM users'),
      query("SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE is_online = TRUE)::int AS online FROM partners"),
      query("SELECT COUNT(*)::int AS c, COALESCE(SUM(fare) FILTER (WHERE status IN ('completed', 'delivered')),0)::numeric AS rev FROM rides"),
      query("SELECT COUNT(*)::int AS c, COALESCE(SUM(fare) FILTER (WHERE status IN ('delivered', 'completed')),0)::numeric AS rev FROM parcels"),
      query("SELECT COUNT(*)::int AS c, COALESCE(SUM(total) FILTER (WHERE status IN ('delivered', 'completed')),0)::numeric AS rev FROM food_orders"),
      query('SELECT COUNT(*)::int AS c FROM restaurants'),
      query("SELECT COUNT(*)::int AS c FROM support_tickets WHERE status = 'open'")
    ]);

    const totalRevenue = Number(ridesRes.rows[0].rev) + Number(parcelsRes.rows[0].rev) + Number(foodRes.rows[0].rev);
    res.json({
      success: true,
      stats: {
        totalUsers: usersRes.rows[0].c,
        totalPartners: partnersRes.rows[0].total,
        onlinePartners: partnersRes.rows[0].online,
        totalRides: ridesRes.rows[0].c,
        totalParcels: parcelsRes.rows[0].c,
        totalFoodOrders: foodRes.rows[0].c,
        totalRestaurants: restRes.rows[0].c,
        totalRevenue,
        pendingTickets: ticketsRes.rows[0].c
      }
    });
  },

  getAllData: async (req, res) => {
    const [users, partners, rides, parcels, foodOrders, restaurants, pricingRules, payouts, supportTickets, coupons, banners] =
      await Promise.all([
        query('SELECT * FROM users'),
        query('SELECT * FROM partners'),
        query('SELECT * FROM rides ORDER BY created_at DESC LIMIT 100'),
        query('SELECT * FROM parcels ORDER BY created_at DESC LIMIT 100'),
        query('SELECT * FROM food_orders ORDER BY created_at DESC LIMIT 100'),
        query('SELECT * FROM restaurants'),
        query('SELECT * FROM pricing_rules'),
        query('SELECT * FROM payouts ORDER BY created_at DESC'),
        query('SELECT * FROM support_tickets ORDER BY created_at DESC'),
        query('SELECT * FROM coupons'),
        query('SELECT * FROM banners')
      ]);

    res.json({
      success: true,
      data: {
        users: users.rows,
        partners: partners.rows,
        rides: rides.rows,
        parcels: parcels.rows,
        foodOrders: foodOrders.rows,
        restaurants: restaurants.rows,
        pricingRules: pricingRules.rows,
        payouts: payouts.rows,
        supportTickets: supportTickets.rows,
        coupons: coupons.rows,
        banners: banners.rows
      }
    });
  },

  verifyPartner: async (req, res) => {
    const { id } = req.params;
    const rawStatus = String(req.body.status || '').toLowerCase();
    const normStatus = rawStatus === 'rejected' ? 'declined' : rawStatus;
    if (!['pending', 'under_review', 'approved', 'declined', 'suspended'].includes(normStatus)) {
      return res.status(400).json({ success: false, message: 'Invalid verification status' });
    }
    const partner = await withTransaction(async (client) => {
      const { rows } = await client.query('UPDATE partners SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING *', [normStatus, id]);
      if (!rows[0]) return null;
      await client.query('UPDATE auth_accounts SET active = $1, status = $2, updated_at = NOW() WHERE profile_id = $3', [normStatus === 'approved', normStatus, id]);
      await client.query('UPDATE onboarding_applications SET status = $1, updated_at = NOW() WHERE target_id = $2', [normStatus, id]);
      return rows[0];
    });
    if (!partner) return res.status(404).json({ success: false, message: 'Partner not found' });
    res.json({ success: true, partner });
  },

  updatePricing: async (req, res) => {
    const { id, baseFare, perKmRate, surgeMultiplier } = req.body;
    const { rows } = await query(
      `UPDATE pricing_rules
       SET base_fare = COALESCE($1, base_fare),
           per_km_rate = COALESCE($2, per_km_rate),
           surge_multiplier = COALESCE($3, surge_multiplier),
           updated_at = NOW()
       WHERE id = $4 RETURNING *`,
      [baseFare ?? null, perKmRate ?? null, surgeMultiplier ?? null, id]
    );
    res.json({ success: true, rule: rows[0] });
  },

  updatePayout: async (req, res) => {
    const nextStatus = String(req.body.status || '').toLowerCase();
    if (!['pending', 'approved', 'rejected', 'settled', 'paid'].includes(nextStatus)) {
      return res.status(400).json({ success: false, message: 'Invalid payout status' });
    }
    try {
      const result = await withTransaction(async (client) => {
        const { rows: existingRows } = await client.query('SELECT * FROM payouts WHERE id = $1 FOR UPDATE', [req.params.id]);
        const existing = existingRows[0];
        if (!existing) return { error: 'Payout not found', status: 404 };
        const prevStatus = String(existing.status || 'pending').toLowerCase();
        if (prevStatus === 'rejected') {
          return { error: 'Rejected payout is already finalized', status: 400 };
        }
        if (prevStatus === 'pending' && nextStatus === 'rejected' && existing.partner_id) {
          const refundAmt = Number(existing.amount || 0);
          if (refundAmt > 0) {
            if (existing.type === 'vendor') {
              await client.query('UPDATE restaurants SET wallet_balance = wallet_balance + $1, updated_at = NOW() WHERE id = $2', [refundAmt, existing.partner_id]);
            } else {
              await client.query('UPDATE partners SET wallet_balance = wallet_balance + $1, updated_at = NOW() WHERE id = $2', [refundAmt, existing.partner_id]);
            }
          }
          await client.query("UPDATE transactions SET status = 'failed', updated_at = NOW() WHERE job_id = $1", [existing.id]);
        }

        let gatewayPayoutId = existing.gateway_payout_id || null;
        let utr = req.body.utr ? String(req.body.utr).trim() : (existing.utr || null);
        let transferMode = existing.transfer_mode || null;
        let gatewayStatus = existing.gateway_status || null;
        let netAmount = Number(existing.amount || 0);
        let deductedCash = 0;
        let remainingCashDue = undefined;
        let riderNotif = null;

        if (prevStatus === 'pending' && ['approved', 'settled', 'paid'].includes(nextStatus)) {
          if (existing.type !== 'vendor' && existing.partner_id && req.body.deductCashDue !== false) {
            const { rows: rRows } = await client.query(
              'SELECT cash_collected FROM partners WHERE id = $1 FOR UPDATE',
              [existing.partner_id]
            );
            const cashDue = Number(rRows[0]?.cash_collected || 0);
            if (cashDue > 0) {
              deductedCash = Math.min(netAmount, cashDue);
              netAmount = Math.max(0, netAmount - deductedCash);
              remainingCashDue = Math.max(0, cashDue - deductedCash);
              await client.query(
                'UPDATE partners SET cash_collected = $1, updated_at = NOW() WHERE id = $2',
                [remainingCashDue, existing.partner_id]
              );
              if (deductedCash > 0) {
                const dateStr = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
                await client.query(
                  `INSERT INTO transactions (id, user_id, type, category, title, amount, status, date)
                   VALUES ($1,$2,'debit','Platform Settlement',$3,$4,'paid',$5)`,
                  [`tx_${uuidv4().slice(0, 8)}`, existing.partner_id, `Cash Commission Auto-Deducted (Withdrawal ${existing.id})`, deductedCash, dateStr]
                );
              }
            }
          }

          if (netAmount === 0) {
            transferMode = 'DUE_OFFSET';
            gatewayStatus = 'settled';
          } else if (isRazorpayXConfigured()) {
            let beneficiary = { name: existing.partner_name, bankDetails: {} };
            if (existing.partner_id) {
              const table = existing.type === 'vendor' ? 'restaurants' : 'partners';
              const { rows: partnerRows } = await client.query(`SELECT name, email, phone, bank_details FROM ${table} WHERE id = $1`, [existing.partner_id]);
              if (partnerRows[0]) {
                beneficiary = {
                  name: partnerRows[0].name,
                  email: partnerRows[0].email,
                  phone: partnerRows[0].phone,
                  bankDetails: partnerRows[0].bank_details || {}
                };
              }
            }
            const transfer = await disburseBankPayout({ payout: { ...existing, amount: netAmount }, beneficiary });
            gatewayPayoutId = transfer.gatewayPayoutId;
            utr = transfer.utr;
            transferMode = transfer.transferMode;
            gatewayStatus = transfer.gatewayStatus;
          } else if (req.body.allowManualSettlement === true) {
            transferMode = 'MANUAL';
            gatewayStatus = 'manual';
          } else {
            return {
              error: 'Automatic bank transfer requires RAZORPAYX_ACCOUNT_NUMBER in backend/.env. Configure RazorpayX or confirm manual bank transfer.',
              code: 'PAYOUT_GATEWAY_NOT_CONFIGURED',
              status: 400
            };
          }
          await client.query("UPDATE transactions SET status = 'paid', updated_at = NOW() WHERE job_id = $1", [existing.id]);

          if (existing.type !== 'vendor' && existing.partner_id) {
            const notifTitle = deductedCash > 0 ? 'Payout Settled (Cash Due Adjusted)' : 'Payout Settled';
            const notifMsg = deductedCash > 0
              ? `Your ₹${Number(existing.amount || 0)} withdrawal was approved. ₹${deductedCash} pending cash due was deducted and ₹${netAmount} is settled to your bank.`
              : `Your ₹${netAmount} withdrawal has been settled to your bank.`;
            const { rows: nRows } = await client.query(
              `INSERT INTO notifications (id, title, message, target_role)
               VALUES ($1,$2,$3,$4) RETURNING *`,
              [`ntf_${uuidv4().slice(0, 8)}`, notifTitle, notifMsg, `rider:${existing.partner_id}`]
            );
            riderNotif = nRows[0] || null;
          }
        }

        const { rows } = await client.query(
          `UPDATE payouts
           SET status = $1,
               amount = $2,
               gateway_payout_id = COALESCE($3, gateway_payout_id),
               utr = COALESCE($4, utr),
               transfer_mode = COALESCE($5, transfer_mode),
               gateway_status = COALESCE($6, gateway_status),
               processed_at = NOW(),
               updated_at = NOW()
           WHERE id = $7
           RETURNING *`,
          [nextStatus, netAmount, gatewayPayoutId, utr, transferMode, gatewayStatus, req.params.id]
        );
        return { payout: rows[0], deductedCash, remainingCashDue, riderNotif };
      });
      if (result.error) {
        return res.status(result.status).json({ success: false, code: result.code, message: result.error });
      }
      if (result.riderNotif && result.payout?.partner_id) {
        emitSocketEvent(
          'rider:notification',
          {
            id: result.riderNotif.id,
            title: result.riderNotif.title,
            message: result.riderNotif.message,
            created_at: result.riderNotif.created_at,
            cashCollected: result.remainingCashDue
          },
          `rider:${result.payout.partner_id}`
        );
      }
      res.json({
        success: true,
        payout: result.payout,
        deductedCash: result.deductedCash,
        remainingCashDue: result.remainingCashDue
      });
    } catch (err) {
      return res.status(err.statusCode || 502).json({
        success: false,
        message: err.message || 'Bank payout transfer failed'
      });
    }
  },

  broadcastNotification: async (req, res) => {
    const { title, message, targetRole = 'all', targetId = null, channels } = req.body;
    const effectiveRole = targetId && targetRole === 'rider' ? `rider:${targetId}` : targetRole;
    const notif = await dispatchNotification({
      title,
      message,
      targetRole: effectiveRole,
      userId: targetId || null,
      socketRoom: targetId && targetRole === 'rider' ? `rider:${targetId}` : (['all', 'rider', 'riders'].includes(String(targetRole).toLowerCase()) ? 'riders' : null),
      category: 'announcement',
      channels: Array.isArray(channels) && channels.length ? channels : ['in_app', 'push', 'whatsapp', 'sms', 'email'],
      meta: { adminAnnouncement: true, targetRole }
    });
    if (notif && (targetId && targetRole === 'rider')) {
      emitSocketEvent('rider:notification', notif, `rider:${targetId}`);
    } else if (notif && ['all', 'rider', 'riders'].includes(String(targetRole).toLowerCase())) {
      emitSocketEvent('rider:notification', notif, 'riders');
    }
    res.json({ success: true, notification: notif });
  }
};

// --- WALLET CONTROLLERS ---
export const walletController = {
  getBalance: async (req, res) => {
    const isAdmin = ['admin', 'super_admin'].includes(req.authUser?.role);
    const userId = isAdmin && req.query.userId ? req.query.userId : req.authUser?.id;
    if (!userId) return res.status(401).json({ success: false, message: 'Authentication required' });
    const [userRes, txRes, ridesRes, parcelsRes, foodRes] = await Promise.all([
      query('SELECT wallet_balance FROM users WHERE id = $1 LIMIT 1', [userId]),
      query(
        "SELECT * FROM transactions WHERE user_id = $1 AND LOWER(COALESCE(status, '')) NOT IN ('created', 'failed') ORDER BY created_at DESC LIMIT 50",
        [userId]
      ),
      query('SELECT * FROM rides WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50', [userId]),
      query('SELECT * FROM parcels WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50', [userId]),
      query('SELECT * FROM food_orders WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50', [userId])
    ]);

    const formatRide = (r) => ({
      kind: 'ride',
      id: r.id,
      status: r.status,
      vehicleType: r.vehicle_type,
      pickup: r.pickup_location,
      drop: r.drop_location,
      distanceKm: r.distance_km,
      durationMins: r.duration_mins,
      fare: Number(r.fare || 0),
      paymentMethod: r.payment_method || r.payment_mode,
      riderName: r.partner_name,
      riderPhone: r.partner_phone,
      riderVehicle: r.partner_vehicle,
      createdAt: r.created_at
    });
    const formatParcel = (p) => ({
      kind: 'parcel',
      id: p.id,
      status: p.status,
      packageType: p.package_type,
      packageSize: p.package_size,
      weightKg: p.weight_kg,
      pickup: p.pickup_address,
      drop: p.drop_address,
      distanceKm: p.distance_km,
      fare: Number(p.fare || 0),
      paymentMethod: p.payment_method,
      senderName: p.sender_name,
      receiverName: p.receiver_name,
      riderName: p.partner_name,
      riderPhone: p.partner_phone,
      createdAt: p.created_at
    });
    const formatFood = (o) => ({
      kind: 'food',
      id: o.id,
      status: o.status,
      restaurantName: o.restaurant_name,
      deliveryAddress: o.delivery_address,
      items: o.items,
      subtotal: Number(o.subtotal || 0),
      deliveryFee: Number(o.delivery_fee || 0),
      tax: Number(o.tax || 0),
      discount: Number(o.discount || 0),
      total: Number(o.total || 0),
      paymentMethod: o.payment_method,
      riderName: o.partner_name,
      riderPhone: o.partner_phone,
      createdAt: o.created_at
    });

    const byId = new Map();
    ridesRes.rows.forEach((r) => byId.set(r.id, formatRide(r)));
    parcelsRes.rows.forEach((p) => byId.set(p.id, formatParcel(p)));
    foodRes.rows.forEach((o) => byId.set(o.id, formatFood(o)));

    const allBookings = [
      ...ridesRes.rows.map((r) => ({ ...formatRide(r), amt: Number(r.fare || 0), ts: new Date(r.created_at).getTime() })),
      ...parcelsRes.rows.map((p) => ({ ...formatParcel(p), amt: Number(p.fare || 0), ts: new Date(p.created_at).getTime() })),
      ...foodRes.rows.map((o) => ({ ...formatFood(o), amt: Number(o.total || 0), ts: new Date(o.created_at).getTime() }))
    ];

    const transactions = txRes.rows.map((tx) => {
      const titleMatch = String(tx.title || '').match(/#([A-Za-z0-9_]+)/);
      const refId = tx.job_id || (titleMatch ? titleMatch[1] : null);
      let relatedDetails = refId ? (byId.get(refId) || null) : null;

      if (!relatedDetails && tx.type === 'debit' && tx.created_at) {
        const txTs = new Date(tx.created_at).getTime();
        const txAmt = Number(tx.amount || 0);
        const titleLower = String(tx.title || '').toLowerCase();
        const preferredKind = titleLower.includes('ride') ? 'ride' : titleLower.includes('parcel') ? 'parcel' : titleLower.includes('food') ? 'food' : null;
        const candidates = allBookings
          .filter((b) => (!preferredKind || b.kind === preferredKind) && Math.abs(b.ts - txTs) <= 10 * 60 * 1000)
          .sort((a, b) => {
            const aExact = a.amt === txAmt ? 0 : 1;
            const bExact = b.amt === txAmt ? 0 : 1;
            if (aExact !== bExact) return aExact - bExact;
            return Math.abs(a.ts - txTs) - Math.abs(b.ts - txTs);
          });
        if (candidates[0]) {
          const { amt, ts, ...clean } = candidates[0];
          relatedDetails = clean;
        }
      }

      return { ...tx, relatedDetails };
    });

    res.json({
      success: true,
      balance: userRes.rows[0] ? Number(userRes.rows[0].wallet_balance) : 0,
      transactions
    });
  },

  addMoney: async (req, res) => {
    const isAdmin = ['admin', 'super_admin'].includes(req.authUser?.role);
    const userId = isAdmin && req.body.userId ? req.body.userId : req.authUser?.id;
    if (!userId) return res.status(401).json({ success: false, message: 'Authentication required' });
    const amt = Number(req.body.amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      return res.status(400).json({ success: false, message: 'Amount must be greater than zero' });
    }
    const result = await withTransaction(async (client) => {
      const { rows: uRows } = await client.query(
        'UPDATE users SET wallet_balance = wallet_balance + $1, updated_at = NOW() WHERE id = $2 RETURNING wallet_balance',
        [amt, userId]
      );
      const { rows: txRows } = await client.query(
        `INSERT INTO transactions (id, user_id, type, title, amount, status, date)
         VALUES ($1,$2,'credit','Wallet Top-up via UPI',$3,'paid',$4) RETURNING *`,
        [`tx_${uuidv4().slice(0, 8)}`, userId, amt, new Date().toLocaleDateString('en-IN')]
      );
      return {
        balance: uRows[0] ? Number(uRows[0].wallet_balance) : amt,
        transaction: txRows[0]
      };
    });
    await dispatchNotification({
      title: `Wallet Top-up Confirmed — ₹${amt}`,
      message: `₹${amt} added to your V RIDE Wallet. Updated balance: ₹${result.balance}`,
      targetRole: userId,
      userId,
      socketRoom: `customer:${userId}`,
      category: 'payment',
      channels: ['in_app', 'push', 'sms', 'email'],
      meta: { amount: amt, balance: result.balance }
    });
    res.json({ success: true, ...result });
  }
};

// --- CMS & SUPPORT CONTROLLERS ---
export const cmsController = {
  getBanners: async (req, res) => {
    const { rows } = await query('SELECT * FROM banners WHERE active = TRUE');
    res.json({ success: true, banners: rows });
  },

  getCoupons: async (req, res) => {
    await ensurePromoSchema();
    const todayIso = new Date().toISOString().slice(0, 10);
    const { rows } = await query(
      `SELECT * FROM coupons
       WHERE active = TRUE
         AND (approval_status IS NULL OR approval_status = 'approved')
         AND (start_date IS NULL OR start_date = '' OR start_date <= $1)
         AND (valid_until IS NULL OR valid_until = '' OR valid_until >= $1)
         AND (usage_limit IS NULL OR usage_limit = 0 OR COALESCE(used_count, 0) < usage_limit)
       ORDER BY created_at DESC`,
      [todayIso]
    );
    res.json({ success: true, coupons: rows });
  },

  getNotifications: async (req, res) => {
    await ensureNotificationSchema();
    const uid = String(req.authUser?.id || req.query.userId || '').trim();
    const { rows } = uid
      ? await query(
        `SELECT id, title, message, target_role, category, channels, meta, is_read, created_at
         FROM notifications
         WHERE target_role IN ('all', 'customer', 'customers', $1)
         ORDER BY created_at DESC
         LIMIT 40`,
        [uid]
      )
      : await query(
        `SELECT id, title, message, target_role, category, channels, meta, is_read, created_at
         FROM notifications
         WHERE target_role IN ('all', 'customer', 'customers')
         ORDER BY created_at DESC
         LIMIT 40`
      );
    res.json({ success: true, notifications: rows });
  },

  submitTicket: async (req, res) => {
    const { category = 'General', subject, message, orderId, attachmentUrl = null } = req.body;
    const userId = req.authUser?.id;
    const role = req.authUser?.role || 'customer';
    const userName = req.authUser?.name || req.body.userName || 'User';
    if (!userId) return res.status(401).json({ success: false, message: 'Authentication required' });
    const { rows } = await query(
      `INSERT INTO support_tickets (id, user_id, user_name, role, category, order_id, subject, message, attachment_url, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'open') RETURNING *`,
      [`tkt_${uuidv4().slice(0, 8)}`, userId, userName, role, category, orderId || null, subject, message, attachmentUrl || null]
    );
    const ticket = rows[0];
    await dispatchNotification({
      title: `New Customer Enquiry #${ticket.id}`,
      message: `${userName} (${role}) · ${category}: ${subject}`,
      targetRole: 'admin',
      socketRoom: 'admin',
      category: 'enquiry',
      channels: ['in_app', 'push', 'email'],
      meta: { ticketId: ticket.id, userId, role, category }
    });
    await dispatchNotification({
      title: `Enquiry Received — #${ticket.id}`,
      message: `We received your "${subject}" enquiry. Our support team will respond shortly.`,
      targetRole: userId,
      userId,
      socketRoom: `${role === 'vendor' ? 'vendor' : role === 'rider' ? 'rider' : 'customer'}:${userId}`,
      category: 'enquiry',
      channels: ['in_app', 'push'],
      meta: { ticketId: ticket.id }
    });
    res.json({ success: true, ticket });
  }
};
