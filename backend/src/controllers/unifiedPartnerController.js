import { v4 as uuidv4 } from 'uuid';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { query, withTransaction } from '../config/db.js';
import { emitSocketEvent } from '../config/socket.js';
import { getAutoSurgeSnapshot } from '../services/autoSurgeService.js';
import {
  getActiveBoundary,
  validateRouteAgainstBoundary,
  resolveStateForLocation,
  doesRideMatchRiderZone,
  doesVehicleTypeMatch
} from '../services/boundaryService.js';
import { getJwtSecret } from './authSystemController.js';

const logAudit = async (adminName, action, moduleName, relatedRecord) => {
  await query(
    `INSERT INTO audit_logs (id, admin_name, action, module, related_record)
     VALUES ($1,$2,$3,$4,$5)`,
    ['aud_' + uuidv4().slice(0, 8), adminName || 'Super Admin', action, moduleName, relatedRecord]
  );
};

// =====================================================================
// 1. UNIFIED PARTNER / ADMIN / SUPPORT AUTHENTICATION
// =====================================================================
export const unifiedAuthController = {
  portalLogin: async (req, res) => {
    try {
      const { identifier, password } = req.body;
      const idClean = (identifier || '').trim().toLowerCase();
      const phoneDigits = String(identifier || '').replace(/\D/g, '').slice(-10);

      const { rows } = await query(
        `SELECT * FROM auth_accounts
         WHERE LOWER(email) = $1
            OR LOWER(username) = $1
            OR EXISTS (SELECT 1 FROM jsonb_array_elements_text(alt_emails) e WHERE LOWER(e) = $1)
            OR (LENGTH($2) = 10 AND (
              RIGHT(REGEXP_REPLACE(COALESCE(phone,''), '\D', '', 'g'), 10) = $2
              OR EXISTS (SELECT 1 FROM jsonb_array_elements_text(alt_phones) p WHERE RIGHT(REGEXP_REPLACE(p, '\D', '', 'g'), 10) = $2)
            ))
         LIMIT 1`,
        [idClean, phoneDigits]
      );
      const account = rows[0];

      if (!account || !bcrypt.compareSync(String(password || ''), account.password_hash || '')) {
        return res.status(401).json({ success: false, message: 'Invalid credentials' });
      }
      if (account.active === false || (account.status && account.status !== 'approved')) {
        return res.status(403).json({
          success: false,
          code: 'ACCOUNT_NOT_APPROVED',
          status: account.status || 'pending',
          message: `Account status is "${account.status || 'pending'}". Access requires approval.`
        });
      }

      const token = jwt.sign(
        { accountId: account.id, profileId: account.profile_id, restaurantId: account.restaurant_id || account.profile_id || null, role: account.role },
        getJwtSecret(),
        { expiresIn: '7d' }
      );
      return res.json({
        success: true,
        token,
        user: {
          id: account.profile_id || account.id,
          accountId: account.id,
          restaurantId: account.restaurant_id,
          name: account.name,
          email: account.email,
          phone: account.phone,
          role: account.role,
          vehicleType: account.vehicle_type
        }
      });
    } catch (err) {
      console.error('Portal login error:', err);
      return res.status(500).json({ success: false, message: 'Authentication error' });
    }
  }
};

// =====================================================================
// 2. RIDER PANEL CONTROLLER
// =====================================================================
export const riderPanelController = {
  getDashboard: async (req, res) => {
    try {
      const riderId = req.params.id || 'ptn_ramesh';
      let { rows: partnerRows } = await query('SELECT * FROM partners WHERE id = $1 LIMIT 1', [riderId]);
      if (!partnerRows[0]) {
        ({ rows: partnerRows } = await query('SELECT * FROM partners LIMIT 1'));
      }
      const p = partnerRows[0];
      const rider = p
        ? {
          id: p.id,
          name: p.name,
          phone: p.phone,
          city: p.city || 'Hyderabad',
          state: resolveStateForLocation(p.city, p.lat && p.lng ? [p.lat, p.lng] : null) || 'Telangana',
          vehicleType: p.vehicle_type,
          vehicleModel: p.vehicle_model,
          vehicleNumber: p.vehicle_number,
          status: p.status,
          isOnline: p.is_online,
          walletBalance: Number(p.wallet_balance || 0),
          cashCollected: Number(p.cash_collected || 0),
          bankDetails: p.bank_details || null,
          documents: p.documents || null,
          rating: Number(p.rating || 4.8),
          totalTrips: Number(p.total_trips || 0)
        }
        : {
          id: riderId,
          name: 'Raju Kumar',
          phone: '+91 97034 56789',
          city: 'Hyderabad',
          state: 'Telangana',
          vehicleType: 'bike',
          vehicleModel: 'Honda Activa 6G',
          vehicleNumber: 'TS 09 AB 4321',
          status: 'approved',
          isOnline: true,
          walletBalance: 3820,
          rating: 4.8,
          totalTrips: 1246
        };

      const [activeBoundary, rideJobsRes, parcelJobsRes, foodJobsRes, assignedRideRes, assignedParcelRes, assignedFoodRes, txRes, payoutRes, ticketRes, todayStatsRes, cfgRes, notifRes] = await Promise.all([
        getActiveBoundary(),
        query("SELECT *, 'ride' AS job_type FROM rides WHERE status IN ('searching', 'pending') ORDER BY created_at DESC LIMIT 20"),
        query("SELECT *, 'parcel' AS job_type FROM parcels WHERE status IN ('searching', 'pending') ORDER BY created_at DESC LIMIT 20"),
        query("SELECT *, 'food' AS job_type FROM food_orders WHERE status IN ('ready_for_pickup', 'ready') AND partner_id IS NULL ORDER BY created_at DESC LIMIT 20"),
        query("SELECT *, 'ride' AS job_type FROM rides WHERE (partner_id = $1 OR assigned_rider_id = $1) AND status IN ('accepted', 'arrived_at_pickup', 'in_progress', 'arrived_at_drop') ORDER BY updated_at DESC LIMIT 1", [riderId]),
        query("SELECT *, 'parcel' AS job_type FROM parcels WHERE partner_id = $1 AND status IN ('accepted', 'arrived_at_pickup', 'in_transit', 'in_progress', 'arrived_at_drop') ORDER BY updated_at DESC LIMIT 1", [riderId]),
        query("SELECT *, 'food' AS job_type FROM food_orders WHERE (partner_id = $1 OR assigned_rider_id = $1) AND status IN ('accepted_by_rider', 'picked_up', 'arriving') ORDER BY updated_at DESC LIMIT 1", [riderId]),
        query('SELECT * FROM transactions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50', [riderId]),
        query('SELECT * FROM payouts WHERE partner_id = $1 OR partner_name = $2 ORDER BY created_at DESC LIMIT 20', [riderId, rider.name]),
        query("SELECT * FROM support_tickets WHERE user_id = $1 OR role = 'rider' ORDER BY created_at DESC LIMIT 20", [riderId]),
        query(
          `SELECT
             (SELECT COALESCE(SUM(amount), 0) FROM transactions WHERE user_id = $1 AND type = 'credit' AND category IN ('Trip Earnings', 'Food Delivery Earnings') AND (created_at AT TIME ZONE 'Asia/Kolkata')::date = (NOW() AT TIME ZONE 'Asia/Kolkata')::date)
             +
             (SELECT COALESCE(SUM(GREATEST(0, r.fare - t.amount)), 0) FROM transactions t JOIN rides r ON r.id = t.job_id WHERE t.user_id = $1 AND t.category = 'Cash Ride Commission Due' AND (t.created_at AT TIME ZONE 'Asia/Kolkata')::date = (NOW() AT TIME ZONE 'Asia/Kolkata')::date)
             AS earnings,
             (SELECT COUNT(*)::int FROM transactions WHERE user_id = $1 AND category IN ('Trip Earnings', 'Food Delivery Earnings', 'Cash Ride Commission Due') AND (created_at AT TIME ZONE 'Asia/Kolkata')::date = (NOW() AT TIME ZONE 'Asia/Kolkata')::date)
             AS trips`,
          [riderId]
        ),
        query("SELECT value FROM app_settings WHERE key = 'global' LIMIT 1"),
        query(
          "SELECT * FROM notifications WHERE target_role IN ('all', 'rider', 'riders', $1) ORDER BY created_at DESC LIMIT 25",
          [`rider:${riderId}`]
        )
      ]);
      const riderCommissionPct = Number(cfgRes.rows[0]?.value?.riderCommission ?? 10);

      const assignedJob =
        assignedRideRes.rows[0]
          ? { ...assignedRideRes.rows[0], jobType: 'ride' }
          : assignedParcelRes.rows[0]
            ? { ...assignedParcelRes.rows[0], jobType: 'parcel' }
            : assignedFoodRes.rows[0]
              ? { ...assignedFoodRes.rows[0], jobType: 'food' }
              : null;

      const todayEarnings = Number(todayStatsRes.rows[0]?.earnings || 0);
      const completedTripsToday = Number(todayStatsRes.rows[0]?.trips || 0);
      const incentiveTarget = 600;
      const incentiveCurrent = Math.min(incentiveTarget, completedTripsToday * 50);
      const incentivePercent = Math.min(100, Math.round((incentiveCurrent / incentiveTarget) * 100));

      return res.json({
        success: true,
        data: {
          rider,
          todayEarnings,
          yesterdayCompare: '+0%',
          completedTripsToday,
          onlineTime: rider.isOnline ? 'Online' : '0h 0m',
          incentive: { current: incentiveCurrent, target: incentiveTarget, percent: incentivePercent },
          highDemandAreas: [
            { name: 'Miyapur', demand: 'High' },
            { name: 'Kukatpally', demand: 'High' },
            { name: 'Hitech City', demand: 'Medium' }
          ],
          availableJobs: [
            ...rideJobsRes.rows
              .filter((r) =>
                doesVehicleTypeMatch(r.vehicle_type, (p || rider).vehicle_type || rider.vehicleType) &&
                validateRouteAgainstBoundary(
                  r.pickup_location,
                  r.pickup_coords,
                  r.drop_location,
                  r.drop_coords,
                  activeBoundary
                ).allowed && doesRideMatchRiderZone(r, p || rider)
              )
              .map((r) => ({ ...r, jobType: 'ride' })),
            ...parcelJobsRes.rows
              .filter((pr) =>
                validateRouteAgainstBoundary(
                  pr.pickup_address,
                  null,
                  pr.drop_address,
                  null,
                  activeBoundary
                ).allowed && doesRideMatchRiderZone({ pickup_location: pr.pickup_address }, p || rider)
              )
              .map((pr) => ({ ...pr, jobType: 'parcel' })),
            ...foodJobsRes.rows.map((f) => ({ ...f, jobType: 'food' }))
          ],
          assignedJob,
          activeBoundary,
          riderCommissionPct,
          paymentQrUrl: cfgRes.rows[0]?.value?.paymentQrUrl || '',
          transactions: txRes.rows,
          payouts: payoutRes.rows,
          supportTickets: ticketRes.rows,
          notifications: notifRes.rows
        }
      });
    } catch (err) {
      console.error('Rider dashboard error:', err);
      return res.status(500).json({ success: false, message: 'Failed to load rider dashboard' });
    }
  },

  toggleDuty: async (req, res) => {
    try {
      const riderId = req.params.id || 'ptn_ramesh';
      const { rows } = await query('SELECT * FROM partners WHERE id = $1 LIMIT 1', [riderId]);
      const rider = rows[0];
      if (rider && rider.status !== 'approved') {
        return res.status(403).json({ success: false, message: 'Only approved riders can go ON DUTY' });
      }
      const isOnline = Boolean(req.body.isOnline);
      if (rider) {
        await query('UPDATE partners SET is_online = $1, updated_at = NOW() WHERE id = $2', [isOnline, riderId]);
      }
      return res.json({ success: true, isOnline });
    } catch (err) {
      return res.status(500).json({ success: false, message: 'Failed to update duty status' });
    }
  },

  updateLocation: async (req, res) => {
    try {
      const riderId = req.params.id || req.authUser?.id || 'ptn_ramesh';
      const { lat, lng, orderId = null, address = '' } = req.body;
      const latNum = Number(lat);
      const lngNum = Number(lng);
      if (lat === undefined || lng === undefined || !Number.isFinite(latNum) || !Number.isFinite(lngNum) || latNum < -90 || latNum > 90 || lngNum < -180 || lngNum > 180) {
        return res.status(400).json({ success: false, message: 'Valid numeric lat [-90..90] and lng [-180..180] are required' });
      }
      const locObj = {
        lat: latNum,
        lng: lngNum,
        address: address || `GPS (${latNum.toFixed(4)}, ${lngNum.toFixed(4)})`,
        updatedAt: new Date().toISOString()
      };
      await query(
        'UPDATE partners SET location = $1::jsonb, gps = $1::jsonb, updated_at = NOW() WHERE id = $2',
        [JSON.stringify(locObj), riderId]
      );
      await query(
        'INSERT INTO rider_tracking_history (id, rider_id, lat, lng, order_id) VALUES ($1,$2,$3,$4,$5)',
        ['trk_' + uuidv4().slice(0, 8), riderId, Number(lat), Number(lng), orderId]
      );
      emitSocketEvent('rider:location_update', { riderId, orderId, ...locObj });
      return res.json({ success: true, location: locObj });
    } catch (err) {
      console.error('Update rider location error:', err);
      return res.status(500).json({ success: false, message: 'Failed to update rider location' });
    }
  },

  getActiveTracking: async (req, res) => {
    try {
      const { rows: riders } = await query(
        `SELECT id, name, phone, vehicle_type, vehicle_number, is_online, status, location, gps, updated_at
         FROM partners
         WHERE status = 'approved'
         ORDER BY is_online DESC, updated_at DESC`
      );
      const { rows: activeRides } = await query(
        "SELECT id, user_name, pickup_location, drop_location, partner_id, assigned_rider_id, status FROM rides WHERE status IN ('accepted','arrived_at_pickup','in_progress','searching') ORDER BY created_at DESC LIMIT 30"
      );
      const { rows: activeFood } = await query(
        "SELECT id, restaurant_name, delivery_address, partner_id, assigned_rider_id, status FROM food_orders WHERE status IN ('placed','accepted','preparing','ready','accepted_by_rider','picked_up','arriving') ORDER BY created_at DESC LIMIT 30"
      );
      return res.json({
        success: true,
        data: { riders, activeRides, activeFood }
      });
    } catch (err) {
      return res.status(500).json({ success: false, message: 'Failed to load live tracking' });
    }
  },

  updateProfile: async (req, res) => {
    try {
      const riderId = req.params.id || 'ptn_ramesh';
      const { name, phone, email, vehicleModel, vehicleNumber, bankDetails } = req.body;
      const { rows } = await query(
        `UPDATE partners
         SET name = COALESCE($1, name),
             phone = COALESCE($2, phone),
             email = COALESCE($3, email),
             vehicle_model = COALESCE($4, vehicle_model),
             vehicle_number = COALESCE($5, vehicle_number),
             bank_details = COALESCE($6::jsonb, bank_details),
             updated_at = NOW()
         WHERE id = $7
         RETURNING *`,
        [name || null, phone || null, email || null, vehicleModel || null, vehicleNumber || null, bankDetails ? JSON.stringify(bankDetails) : null, riderId]
      );
      return res.json({ success: true, data: rows[0] || { id: riderId, ...req.body } });
    } catch (err) {
      return res.status(500).json({ success: false, message: 'Failed to update rider profile' });
    }
  },

  withdrawWallet: async (req, res) => {
    try {
      const riderId = req.params.id || 'ptn_ramesh';
      const amount = Number(req.body.amount || 0);
      const destination = req.body.destination || req.body.bankAccount || 'Bank Account';
      const ifsc = req.body.ifsc || '';
      if (!amount || amount < 100) {
        return res.status(400).json({ success: false, message: 'Minimum withdrawal amount is ₹100' });
      }

      const result = await withTransaction(async (client) => {
        const { rows } = await client.query('SELECT * FROM partners WHERE id = $1 FOR UPDATE', [riderId]);
        const rider = rows[0];
        const currentBal = rider ? Number(rider.wallet_balance || 0) : 3820;
        if (amount > currentBal) {
          return { error: 'Insufficient withdrawable balance', status: 400 };
        }
        const newBalance = currentBal - amount;
        if (rider) {
          await client.query('UPDATE partners SET wallet_balance = $1, updated_at = NOW() WHERE id = $2', [newBalance, riderId]);
        }

        const payoutId = 'pay_' + uuidv4().slice(0, 8);
        const { rows: payoutRows } = await client.query(
          `INSERT INTO payouts (id, partner_id, partner_name, type, amount, bank_account, ifsc, status)
           VALUES ($1,$2,$3,'rider',$4,$5,$6,'pending') RETURNING *`,
          [payoutId, riderId, rider?.name || 'Raju Kumar', amount, destination, ifsc]
        );

        const txId = 'tx_' + uuidv4().slice(0, 8);
        const dateStr = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
        const { rows: txRows } = await client.query(
          `INSERT INTO transactions (id, user_id, type, category, title, amount, status, date)
           VALUES ($1,$2,'debit','Withdrawal',$3,$4,'pending',$5) RETURNING *`,
          [txId, riderId, `Withdrawal to ${destination}`, amount, dateStr]
        );

        return { walletBalance: newBalance, payout: payoutRows[0], transaction: txRows[0] };
      });

      if (result.error) {
        return res.status(result.status).json({ success: false, message: result.error });
      }
      return res.json({ success: true, ...result });
    } catch (err) {
      console.error('Rider withdraw error:', err);
      return res.status(500).json({ success: false, message: 'Withdrawal failed' });
    }
  },

  settleCash: async (req, res) => {
    try {
      const riderId = req.params.id || req.authUser?.id || 'ptn_ramesh';
      const amount = Number(req.body.amount || 0);
      const method = String(req.body.method || 'wallet').toLowerCase();
      if (!Number.isFinite(amount) || amount <= 0) {
        return res.status(400).json({ success: false, message: 'Settlement amount must be greater than zero' });
      }

      const result = await withTransaction(async (client) => {
        const { rows } = await client.query('SELECT wallet_balance, cash_collected FROM partners WHERE id = $1 FOR UPDATE', [riderId]);
        if (!rows[0]) return { error: 'Rider account not found', status: 404 };
        const currentCash = Number(rows[0].cash_collected || 0);
        const currentWallet = Number(rows[0].wallet_balance || 0);
        if (amount > currentCash) {
          return { error: 'Settlement amount exceeds pending platform commission due', status: 400 };
        }

        let nextWallet = currentWallet;
        if (method === 'wallet') {
          if (currentWallet < amount) {
            return { error: `Insufficient wallet balance (₹${currentWallet} available, ₹${amount} due). Please settle via Razorpay.`, status: 400 };
          }
          nextWallet = Math.max(0, currentWallet - amount);
        }

        const remainingCash = Math.max(0, currentCash - amount);
        await client.query(
          'UPDATE partners SET wallet_balance = $1, cash_collected = $2, updated_at = NOW() WHERE id = $3',
          [nextWallet, remainingCash, riderId]
        );

        const txId = 'tx_' + uuidv4().slice(0, 8);
        const dateStr = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
        const { rows: txRows } = await client.query(
          `INSERT INTO transactions (id, user_id, type, category, title, amount, status, date)
           VALUES ($1,$2,'debit','Platform Settlement',$3,$4,'paid',$5) RETURNING *`,
          [txId, riderId, `Cash Commission Settled to V RIDE (${method === 'razorpay' ? 'Razorpay' : 'Wallet'})`, amount, dateStr]
        );

        return { cashCollected: remainingCash, walletBalance: nextWallet, transaction: txRows[0] };
      });

      if (result.error) {
        return res.status(result.status || 400).json({ success: false, message: result.error });
      }
      return res.json({ success: true, ...result });
    } catch (err) {
      console.error('settleCash error:', err);
      return res.status(500).json({ success: false, message: 'Failed to settle cash' });
    }
  },

  rejectJob: async (req, res) => {
    try {
      const { jobId } = req.params;
      const { jobType = 'ride', reason = 'Not available', customReason = '' } = req.body;
      const riderId = req.authUser?.id;
      const table = jobType === 'food' ? 'food_orders' : 'rides';
      const finalReason = reason === 'Other' && customReason ? customReason : reason;
      await query(
        `UPDATE ${table} SET last_rejected_by = $1, rejection_reason = $2, updated_at = NOW() WHERE id = $3`,
        [riderId, finalReason, jobId]
      );
      return res.json({ success: true, jobId, status: 'rejected', reason: finalReason });
    } catch (err) {
      return res.status(500).json({ success: false, message: 'Failed to reject job' });
    }
  },

  updateJobStage: async (req, res) => {
    try {
      const { jobId } = req.params;
      const { jobType = 'ride', stage } = req.body;
      const allowedStages = ['arrived_at_pickup', 'in_progress', 'arrived_at_drop', 'picked_up', 'arriving', 'delivered', 'completed', 'cancelled'];
      if (!allowedStages.includes(stage)) {
        return res.status(400).json({ success: false, message: 'Invalid job stage transition' });
      }
      const riderId = req.authUser?.id;
      const table = jobType === 'food' ? 'food_orders' : jobType === 'parcel' ? 'parcels' : 'rides';
      const { rows } = await query(`SELECT * FROM ${table} WHERE id = $1 LIMIT 1`, [jobId]);
      const existing = rows[0];
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Job not found' });
      }
      const assignee = jobType === 'parcel' ? existing.partner_id : (existing.assigned_rider_id || existing.partner_id);
      if (assignee && assignee !== riderId) {
        return res.status(403).json({ success: false, message: 'Access denied. Job assigned to another rider.' });
      }
      await query(`UPDATE ${table} SET status = $1, updated_at = NOW() WHERE id = $2`, [stage, jobId]);
      emitSocketEvent('job:status_update', { jobId, jobType, status: stage });
      return res.json({ success: true, jobId, stage });
    } catch (err) {
      return res.status(500).json({ success: false, message: 'Failed to update job stage' });
    }
  },

  acceptJob: async (req, res) => {
    try {
      const { jobId } = req.params;
      const { jobType = 'ride' } = req.body;
      const riderId = req.authUser?.id;
      const table = jobType === 'food' ? 'food_orders' : jobType === 'parcel' ? 'parcels' : 'rides';
      const { rows } = await query(`SELECT * FROM ${table} WHERE id = $1 LIMIT 1`, [jobId]).catch(() => ({ rows: [] }));
      const existing = rows[0];

      const existingAssignee = existing ? (existing.assigned_rider_id || existing.partner_id) : null;
      if (existing && existingAssignee && existingAssignee !== riderId) {
        return res.status(409).json({ success: false, message: 'Job already accepted by another rider' });
      }
      if (existing && !['searching', 'pending', 'placed', 'ready', 'ready_for_pickup'].includes(String(existing.status || '').toLowerCase()) && existingAssignee !== riderId) {
        return res.status(409).json({ success: false, message: 'Job is no longer available' });
      }

      const { rows: pRows } = await query('SELECT id, name, phone, city, preferred_location, location, gps, vehicle_model, vehicle_number, rating FROM partners WHERE id = $1 LIMIT 1', [riderId]);
      const p = pRows[0] || { id: riderId, name: 'V RIDE Partner', phone: '', city: 'Hyderabad', vehicle_model: 'Bike', vehicle_number: '', rating: 4.8 };
      const vehicleDisplay = p.vehicle_number ? `${p.vehicle_model || 'Bike'} (${p.vehicle_number})` : (p.vehicle_model || 'Bike');

      if (existing && jobType === 'ride') {
        const activeBoundary = await getActiveBoundary();
        const check = validateRouteAgainstBoundary(
          existing.pickup_location,
          existing.pickup_coords,
          existing.drop_location,
          existing.drop_coords,
          activeBoundary
        );
        if (!check.allowed) {
          return res.status(403).json({
            success: false,
            message: `Cannot accept ride: ${check.message}`
          });
        }
        if (!doesRideMatchRiderZone(existing, p)) {
          return res.status(403).json({
            success: false,
            message: `Cannot accept ride: Pickup is outside your registered operating zone (${p.city || 'your city'}).`
          });
        }
        if (jobType === 'ride' && !doesVehicleTypeMatch(existing.vehicle_type, p.vehicle_type)) {
          return res.status(403).json({
            success: false,
            message: `Cannot accept ride: This booking is for ${existing.vehicle_type}, not ${p.vehicle_type}.`
          });
        }
      }

      if (existing) {
        const nextStatus = jobType === 'food' ? 'accepted_by_rider' : 'accepted';
        let updatedRows = [];
        if (jobType === 'parcel') {
          ({ rows: updatedRows } = await query(
            `UPDATE parcels SET partner_id = $1, partner_name = $2, partner_phone = $3, status = $4, updated_at = NOW()
             WHERE id = $5 AND (partner_id IS NULL OR partner_id = $1) AND status IN ('searching', 'pending')
             RETURNING id`,
            [riderId, p.name, p.phone || '', nextStatus, jobId]
          ));
        } else if (jobType === 'food') {
          ({ rows: updatedRows } = await query(
            `UPDATE food_orders SET assigned_rider_id = $1, partner_id = $1, partner_name = $2, partner_phone = $3, status = $4, updated_at = NOW()
             WHERE id = $5 AND (assigned_rider_id IS NULL OR assigned_rider_id = $1) AND status IN ('ready_for_pickup', 'ready', 'placed')
             RETURNING id`,
            [riderId, p.name, p.phone || '', nextStatus, jobId]
          ));
        } else {
          ({ rows: updatedRows } = await query(
            `UPDATE rides SET assigned_rider_id = $1, partner_id = $1, partner_name = $2, partner_phone = $3, partner_vehicle = $4, partner_rating = $5, status = $6, updated_at = NOW()
             WHERE id = $7 AND (assigned_rider_id IS NULL OR assigned_rider_id = $1) AND (partner_id IS NULL OR partner_id = $1) AND status IN ('searching', 'pending')
             RETURNING id`,
            [riderId, p.name, p.phone || '', vehicleDisplay, Number(p.rating || 4.8), nextStatus, jobId]
          ));
        }
        if (updatedRows.length === 0) {
          return res.status(409).json({ success: false, message: 'Job already accepted by another rider' });
        }
      }

      const riderInfo = {
        id: p.id,
        name: p.name,
        phone: p.phone || '+91 98480 12345',
        vehicleModel: vehicleDisplay,
        vehicleNumber: p.vehicle_number || '',
        rating: Number(p.rating || 4.8)
      };

      emitSocketEvent('job:status_update', { jobId, jobType, status: 'accepted', riderId, rider: riderInfo });
      return res.json({ success: true, jobId, status: 'accepted', rider: riderInfo });
    } catch (err) {
      return res.status(500).json({ success: false, message: 'Failed to accept job' });
    }
  },

  verifyJobOtp: async (req, res) => {
    try {
      const { jobId } = req.params;
      const { otp, jobType } = req.body;
      if (!otp) {
        return res.status(400).json({ success: false, message: 'Please ask customer for the 4-digit OTP.' });
      }
      let dbOtp = null;
      const tablesToCheck =
        jobType === 'food'
          ? ['food_orders']
          : jobType === 'parcel'
            ? ['parcels']
            : jobType === 'ride'
              ? ['rides']
              : ['rides', 'food_orders', 'parcels'];

      for (const tbl of tablesToCheck) {
        const { rows } = await query(`SELECT otp FROM ${tbl} WHERE id = $1 LIMIT 1`, [jobId]);
        if (rows[0]?.otp) {
          dbOtp = String(rows[0].otp);
          break;
        }
      }
      if (!dbOtp) {
        return res.status(404).json({ success: false, message: 'Job or verification OTP not found.' });
      }
      if (String(otp).trim() !== dbOtp.trim()) {
        return res.status(400).json({ success: false, message: 'Invalid OTP. Please ask customer for the 4-digit OTP.' });
      }
      return res.json({ success: true, verified: true, jobId });
    } catch {
      return res.status(500).json({ success: false, message: 'Failed to verify OTP.' });
    }
  },

  completeJob: async (req, res) => {
    try {
      const { jobId } = req.params;
      const {
        jobType = 'ride',
        tips = 0,
        paymentMode = 'UPI',
        cashConfirmed = false,
        pickup = 'Miyapur Metro Station',
        drop = 'Kukatpally Bus Stop'
      } = req.body;
      const riderId = req.authUser?.id;
      const table = jobType === 'food' ? 'food_orders' : jobType === 'parcel' ? 'parcels' : 'rides';
      const { rows: existingJobRows } = await query(`SELECT * FROM ${table} WHERE id = $1 LIMIT 1`, [jobId]).catch(() => ({ rows: [] }));
      const existingJob = existingJobRows[0];
      if (!existingJob) {
        return res.status(404).json({ success: false, message: 'Job not found' });
      }
      const assignee = jobType === 'parcel' ? existingJob.partner_id : (existingJob.assigned_rider_id || existingJob.partner_id);
      if (assignee && assignee !== riderId) {
        return res.status(403).json({ success: false, message: 'Access denied. Job belongs to another rider.' });
      }

      const { rows: existingTxRows } = await query(
        'SELECT * FROM transactions WHERE job_id = $1 AND user_id = $2 LIMIT 1',
        [jobId, riderId]
      );
      if (existingTxRows[0]) {
        return res.json({ success: true, duplicate: true, transaction: existingTxRows[0], netEarnings: Number(existingTxRows[0].amount || 0) });
      }

      const authoritativeFare = Number(
        jobType === 'food'
          ? (existingJob.delivery_fee ?? 40)
          : (existingJob.fare ?? 0)
      );
      const { rows: cfgRows } = await query("SELECT value FROM app_settings WHERE key = 'global' LIMIT 1");
      const riderCommPct = Number(cfgRows[0]?.value?.riderCommission ?? 10);
      const authoritativeFee = jobType === 'food' ? 0 : Math.round(authoritativeFare * (riderCommPct / 100));
      const safeTips = Math.max(0, Math.min(5000, Number(tips) || 0));
      const netEarnings = Math.max(0, authoritativeFare - authoritativeFee + safeTips);

      const rawPayMethod = String(existingJob.payment_method || existingJob.payment_mode || '').trim().toUpperCase();
      if (jobType === 'ride' && (!rawPayMethod || rawPayMethod === 'PENDING') && !cashConfirmed) {
        return res.status(400).json({
          success: false,
          message: 'Customer payment is pending. Wait for Online/Wallet payment or confirm Cash collected.'
        });
      }

      const effectivePayMode = cashConfirmed
        ? 'CASH'
        : String(existingJob.payment_method || existingJob.payment_mode || paymentMode || 'UPI').toUpperCase();
      const isCashTrip = (jobType === 'ride' || jobType === 'parcel') && effectivePayMode === 'CASH';
      const isCashFood = jobType === 'food' && effectivePayMode === 'CASH';
      const cashFoodDueToRestaurant = isCashFood ? Math.max(0, Number(existingJob.total || 0) - authoritativeFare) : 0;

      const result = await withTransaction(async (client) => {
        const { rows: pRows } = await client.query('SELECT * FROM partners WHERE id = $1 FOR UPDATE', [riderId]);
        const rider = pRows[0];
        let newBalance = rider ? Number(rider.wallet_balance || 0) : 0;
        let newCashCollected = rider ? Number(rider.cash_collected || 0) : 0;
        if (rider) {
          if (isCashTrip) {
            // Driver collected full cash from customer; keeps netEarnings in hand and owes V RIDE's commission
            newCashCollected = newCashCollected + authoritativeFee;
            await client.query(
              'UPDATE partners SET cash_collected = $1, total_trips = total_trips + 1, updated_at = NOW() WHERE id = $2',
              [newCashCollected, riderId]
            );
          } else if (isCashFood) {
            // Rider collected COD food cash from customer: keeps delivery fee in hand & owes remaining food total
            newCashCollected = newCashCollected + cashFoodDueToRestaurant;
            await client.query(
              'UPDATE partners SET cash_collected = $1, total_trips = total_trips + 1, updated_at = NOW() WHERE id = $2',
              [newCashCollected, riderId]
            );
          } else {
            newBalance = newBalance + netEarnings;
            await client.query(
              'UPDATE partners SET wallet_balance = $1, total_trips = total_trips + 1, updated_at = NOW() WHERE id = $2',
              [newBalance, riderId]
            );
          }
        }

        if (jobType === 'food') {
          await client.query("UPDATE food_orders SET status = 'delivered', updated_at = NOW() WHERE id = $1", [jobId]);
          await creditVendorForDeliveredOrder(client, existingJob);
        } else if (jobType === 'parcel') {
          await client.query("UPDATE parcels SET status = 'delivered', updated_at = NOW() WHERE id = $1", [jobId]);
        } else {
          const finalPayMethod = isCashTrip ? 'CASH' : effectivePayMode;
          await client.query(
            "UPDATE rides SET status = 'completed', earnings = $1, payment_mode = $2, payment_method = $2, updated_at = NOW() WHERE id = $3",
            [netEarnings, finalPayMethod, jobId]
          );
        }

        const txId = 'tx_' + uuidv4().slice(0, 8);
        const dateStr = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
        const isDueTx = isCashTrip || isCashFood;
        const { rows: txRows } = await client.query(
          `INSERT INTO transactions (id, job_id, user_id, type, category, title, amount, status, date)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
          [
            txId,
            jobId,
            riderId,
            isDueTx ? 'debit' : 'credit',
            jobType === 'food'
              ? (isCashFood ? 'Cash Food Collected Due' : 'Food Delivery Earnings')
              : isCashTrip
                ? (jobType === 'parcel' ? 'Cash Parcel Commission Due' : 'Cash Ride Commission Due')
                : 'Trip Earnings',
            `${jobType === 'food' ? (isCashFood ? 'Cash Food Due' : 'Food Delivery') : isCashTrip ? (jobType === 'parcel' ? 'Cash Parcel Fee' : 'Cash Trip Fee') : 'Trip'} (${pickup} -> ${drop})`,
            isCashFood ? cashFoodDueToRestaurant : isCashTrip ? authoritativeFee : netEarnings,
            isDueTx ? 'due' : 'paid',
            dateStr
          ]
        );

        return {
          fare: authoritativeFare,
          platformFee: authoritativeFee,
          netEarnings,
          walletBalance: newBalance,
          cashCollected: newCashCollected,
          paymentMode: isDueTx ? 'Cash' : (existingJob.payment_method || existingJob.payment_mode || paymentMode),
          transaction: txRows[0]
        };
      });

      const finalStatus = jobType === 'ride' ? 'completed' : 'delivered';
      emitSocketEvent('job:status_update', {
        jobId,
        jobType,
        status: finalStatus,
        riderId
      });
      if (jobType === 'food') {
        emitSocketEvent('order:status_update', {
          orderId: jobId,
          status: 'delivered'
        });
      }

      return res.json({ success: true, ...result });
    } catch (err) {
      console.error('Complete job error:', err);
      return res.status(500).json({ success: false, message: 'Failed to complete job' });
    }
  },

  recordSos: async (req, res) => {
    try {
      const { lat = 17.4948, lng = 78.3578, note = 'Emergency SOS triggered' } = req.body;
      const riderId = req.authUser?.id;
      const sosId = 'sos_' + uuidv4().slice(0, 8);
      const { rows } = await query(
        `INSERT INTO sos_events (id, rider_id, lat, lng, note, status)
         VALUES ($1,$2,$3,$4,$5,'active') RETURNING *`,
        [sosId, riderId, lat, lng, note]
      );
      await query(
        `INSERT INTO support_tickets (id, user_id, user_name, role, category, subject, message, priority, status)
         VALUES ($1,$2,'Rider SOS Alert','rider','Emergency SOS',$3,$4,'High','open')`,
        ['tkt_' + uuidv4().slice(0, 8), riderId, `SOS from ${riderId} (${Number(lat).toFixed(4)}, ${Number(lng).toFixed(4)})`, note]
      );
      return res.json({ success: true, data: rows[0] });
    } catch (err) {
      return res.status(500).json({ success: false, message: 'Failed to record SOS' });
    }
  }
};

// =====================================================================
// 3. RESTAURANT VENDOR PANEL CONTROLLER
// =====================================================================
const creditVendorForDeliveredOrder = async (client, order) => {
  const restId = order?.restaurant_id;
  const orderId = order?.id;
  if (!restId || !orderId) return;
  const { rows: existingTx } = await client.query(
    "SELECT id FROM transactions WHERE job_id = $1 AND user_id = $2 AND type = 'credit' LIMIT 1",
    [orderId, restId]
  );
  if (existingTx[0]) return;
  const { rows: cfgRows } = await client.query("SELECT value FROM app_settings WHERE key = 'global' LIMIT 1");
  const commPct = Number(cfgRows[0]?.value?.restaurantCommission ?? 15);
  const totalAmt = Number(order.total || order.subtotal || 0);
  const deliveryFee = Number(order.delivery_fee ?? 40);
  const foodBase = order.total != null ? Math.max(0, totalAmt - deliveryFee) : Number(order.subtotal || 0);
  if (foodBase <= 0) return;
  const commAmt = Math.round(foodBase * (commPct / 100));
  const netCredit = Math.max(0, foodBase - commAmt);
  await client.query(
    'UPDATE restaurants SET wallet_balance = COALESCE(wallet_balance, 0) + $1, updated_at = NOW() WHERE id = $2',
    [netCredit, restId]
  );
  const dateStr = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  await client.query(
    `INSERT INTO transactions (id, job_id, user_id, type, category, title, amount, status, date)
     VALUES ($1,$2,$3,'credit','Food Order Earnings',$4,$5,'paid',$6)`,
    ['tx_' + uuidv4().slice(0, 8), orderId, restId, `Order #${orderId} (Food ₹${foodBase} - ${commPct}% Fee)`, netCredit, dateStr]
  );
};

export const vendorPanelController = {
  getDashboard: async (req, res) => {
    try {
      const restId = req.params.id || 'rest_paradise';
      const { rows: restRows } = await query('SELECT * FROM restaurants WHERE id = $1 LIMIT 1', [restId]);
      const r = restRows[0];
      const restaurant = r
        ? {
          id: r.id,
          name: r.name,
          address: r.address,
          phone: r.phone || '',
          email: r.email || '',
          rating: Number(r.rating || 4.6),
          isOpen: r.is_open,
          pauseOrders: r.pause_orders,
          prepTime: r.prep_time || '20 Minutes',
          operatingHours: r.operating_hours || '10:00 AM - 11:00 PM',
          walletBalance: Number(r.wallet_balance ?? 0),
          bankDetails: r.bank_details || {}
        }
        : {
          id: restId,
          name: 'Paradise Biryani',
          address: 'Miyapur, Hyderabad',
          phone: '',
          email: '',
          rating: 4.6,
          isOpen: true,
          pauseOrders: false,
          prepTime: '20 Minutes',
          operatingHours: '10:00 AM - 11:00 PM',
          walletBalance: 0,
          bankDetails: {}
        };

      const [cfgRes, menuRes, ordersRes, categoriesRes, offersRes, reviewsRes, payoutsRes, staffRes, txRes] = await Promise.all([
        query("SELECT value FROM app_settings WHERE key = 'global' LIMIT 1"),
        query('SELECT * FROM menu_items WHERE restaurant_id = $1 ORDER BY created_at DESC', [restId]),
        query('SELECT * FROM food_orders WHERE restaurant_id = $1 ORDER BY created_at DESC LIMIT 100', [restId]),
        query('SELECT * FROM vendor_categories WHERE restaurant_id = $1 ORDER BY sort_order ASC', [restId]),
        query('SELECT * FROM vendor_offers WHERE restaurant_id = $1 ORDER BY created_at DESC', [restId]),
        query('SELECT * FROM vendor_reviews WHERE restaurant_id = $1 ORDER BY created_at DESC', [restId]),
        query("SELECT * FROM payouts WHERE partner_id = $1 OR (type = 'vendor' AND partner_name = $2) ORDER BY created_at DESC LIMIT 30", [restId, restaurant.name]),
        query('SELECT * FROM vendor_staff WHERE restaurant_id = $1 ORDER BY created_at DESC', [restId]),
        query('SELECT * FROM transactions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50', [restId])
      ]);

      const restaurantCommPct = Number(cfgRes.rows[0]?.value?.restaurantCommission ?? 15);
      const commissionRate = restaurantCommPct / 100;
      const menuItems = menuRes.rows;
      const orders = ordersRes.rows;
      const todayKey = new Date().toISOString().slice(0, 10);
      const todayValidOrders = orders.filter(
        (o) =>
          ['delivered', 'completed'].includes(String(o.status || '').toLowerCase()) &&
          (!o.created_at || new Date(o.created_at).toISOString().slice(0, 10) === todayKey)
      );
      const todayRevenue = todayValidOrders.reduce(
        (sum, o) => sum + (o.total != null ? Math.max(0, Number(o.total) - Number(o.delivery_fee ?? 40)) : Number(o.subtotal || 0)),
        0
      );

      return res.json({
        success: true,
        data: {
          restaurant,
          commissionRate,
          stats: {
            todayOrders: todayValidOrders.length,
            todayRevenue,
            rating: restaurant.rating || 4.6,
            walletBalance: restaurant.walletBalance ?? 0,
            totalProducts: menuItems.length
          },
          orders,
          menuItems,
          categories: categoriesRes.rows,
          offers: offersRes.rows,
          reviews: reviewsRes.rows,
          payouts: payoutsRes.rows,
          staff: staffRes.rows,
          transactions: txRes.rows
        }
      });
    } catch (err) {
      console.error('Vendor dashboard error:', err);
      return res.status(500).json({ success: false, message: 'Failed to load vendor dashboard' });
    }
  },

  updateSettings: async (req, res) => {
    try {
      const restId = req.params.id || 'rest_paradise';
      const { isOpen, pauseOrders, operatingHours, prepTime, address, area, city, gps } = req.body;

      let resolvedArea = area ? String(area).trim() : null;
      let resolvedCity = city ? String(city).trim() : null;
      const cleanAddress = address !== undefined && address !== null ? String(address).trim() : null;

      if (cleanAddress && !resolvedArea && !resolvedCity) {
        const parts = cleanAddress.split(',').map((p) => p.trim()).filter(Boolean);
        if (parts.length === 1) {
          resolvedArea = parts[0];
          resolvedCity = parts[0];
        } else if (parts.length >= 2) {
          resolvedArea = parts[0];
          // Pick city (skip trailing state/pincode/country if present)
          const nonPinParts = parts.filter((p) => !/^\d{6}$/.test(p) && !/^india$/i.test(p));
          resolvedCity = nonPinParts.length >= 2 ? nonPinParts[1] : nonPinParts[0];
        }
      }

      const { rows } = await query(
        `UPDATE restaurants
         SET is_open = COALESCE($1, is_open),
             pause_orders = COALESCE($2, pause_orders),
             operating_hours = COALESCE($3, operating_hours),
             prep_time = COALESCE($4, prep_time),
             address = COALESCE($5, address),
             area = COALESCE($6, area),
             city = COALESCE($7, city),
             gps = COALESCE($8::jsonb, gps),
             updated_at = NOW()
         WHERE id = $9
         RETURNING *`,
        [
          isOpen ?? null,
          pauseOrders ?? null,
          operatingHours || null,
          prepTime || null,
          cleanAddress || null,
          resolvedArea || null,
          resolvedCity || null,
          gps && typeof gps === 'object' ? JSON.stringify(gps) : null,
          restId
        ]
      );
      return res.json({ success: true, data: rows[0] || { id: restId, ...req.body } });
    } catch (err) {
      return res.status(500).json({ success: false, message: 'Failed to update settings' });
    }
  },

  updateProfile: async (req, res) => {
    try {
      const restId = req.params.id || 'rest_paradise';
      const { name, address, phone, email, bankDetails } = req.body;
      const { rows } = await query(
        `UPDATE restaurants
         SET name = COALESCE($1, name),
             address = COALESCE($2, address),
             phone = COALESCE($3, phone),
             email = COALESCE($4, email),
             bank_details = COALESCE($5::jsonb, bank_details),
             updated_at = NOW()
         WHERE id = $6
         RETURNING *`,
        [name || null, address || null, phone || null, email || null, bankDetails ? JSON.stringify(bankDetails) : null, restId]
      );
      return res.json({ success: true, data: rows[0] || { id: restId, ...req.body } });
    } catch (err) {
      return res.status(500).json({ success: false, message: 'Failed to update profile' });
    }
  },

  categoriesCrud: {
    list: async (req, res) => {
      const { rows } = await query('SELECT * FROM vendor_categories WHERE restaurant_id = $1 ORDER BY sort_order ASC', [req.params.id || 'rest_paradise']);
      return res.json({ success: true, data: rows });
    },
    create: async (req, res) => {
      const { rows } = await query(
        `INSERT INTO vendor_categories (id, restaurant_id, name, sort_order, active)
         VALUES ($1,$2,$3,$4,$5) RETURNING *`,
        ['cat_' + uuidv4().slice(0, 8), req.params.id || 'rest_paradise', req.body.name || 'Category', req.body.sortOrder || 0, req.body.active ?? true]
      );
      return res.json({ success: true, data: rows[0] });
    },
    update: async (req, res) => {
      const { rows } = await query(
        `UPDATE vendor_categories SET name = COALESCE($1, name), active = COALESCE($2, active), updated_at = NOW() WHERE id = $3 AND restaurant_id = $4 RETURNING *`,
        [req.body.name || null, req.body.active ?? null, req.params.catId, req.params.id]
      );
      if (!rows[0]) return res.status(404).json({ success: false, message: 'Category not found for this restaurant' });
      return res.json({ success: true, data: rows[0] });
    },
    remove: async (req, res) => {
      const { rows } = await query('DELETE FROM vendor_categories WHERE id = $1 AND restaurant_id = $2 RETURNING *', [req.params.catId, req.params.id]);
      if (!rows[0]) return res.status(404).json({ success: false, message: 'Category not found for this restaurant' });
      return res.json({ success: true, data: rows[0] });
    }
  },

  offersCrud: {
    list: async (req, res) => {
      const { rows } = await query('SELECT * FROM vendor_offers WHERE restaurant_id = $1 ORDER BY created_at DESC', [req.params.id || 'rest_paradise']);
      return res.json({ success: true, data: rows });
    },
    create: async (req, res) => {
      const { rows } = await query(
        `INSERT INTO vendor_offers (id, restaurant_id, title, type, discount_percent, min_order, valid_until, status, active)
         VALUES ($1,$2,$3,$4,$5,$6,$7,'active',TRUE) RETURNING *`,
        [
          'off_' + uuidv4().slice(0, 8),
          req.params.id || 'rest_paradise',
          req.body.title,
          req.body.type || 'Restaurant Offer',
          Number(req.body.discountPercent || 0),
          Number(req.body.minOrder || 0),
          req.body.validUntil || ''
        ]
      );
      return res.json({ success: true, data: rows[0] });
    },
    update: async (req, res) => {
      const { rows } = await query(
        `UPDATE vendor_offers SET title = COALESCE($1, title), active = COALESCE($2, active), status = COALESCE($3, status), updated_at = NOW() WHERE id = $4 AND restaurant_id = $5 RETURNING *`,
        [req.body.title || null, req.body.active ?? null, req.body.status || null, req.params.offerId, req.params.id]
      );
      if (!rows[0]) return res.status(404).json({ success: false, message: 'Offer not found for this restaurant' });
      return res.json({ success: true, data: rows[0] });
    }
  },

  reviewsCrud: {
    list: async (req, res) => {
      const { rows } = await query('SELECT * FROM vendor_reviews WHERE restaurant_id = $1 ORDER BY created_at DESC', [req.params.id || 'rest_paradise']);
      return res.json({ success: true, data: rows });
    },
    reply: async (req, res) => {
      const { rows } = await query(
        `UPDATE vendor_reviews SET reply = $1, replied_at = NOW(), updated_at = NOW() WHERE id = $2 AND restaurant_id = $3 RETURNING *`,
        [req.body.reply, req.params.reviewId, req.params.id]
      );
      if (!rows[0]) return res.status(404).json({ success: false, message: 'Review not found for this restaurant' });
      return res.json({ success: true, data: rows[0] });
    },
    report: async (req, res) => {
      const { rows } = await query(
        `UPDATE vendor_reviews SET reported = TRUE, report_reason = $1, updated_at = NOW() WHERE id = $2 AND restaurant_id = $3 RETURNING *`,
        [req.body.reason || 'Inappropriate content', req.params.reviewId, req.params.id]
      );
      if (!rows[0]) return res.status(404).json({ success: false, message: 'Review not found for this restaurant' });
      return res.json({ success: true, data: rows[0] });
    }
  },

  transitionOrder: async (req, res) => {
    try {
      const { orderId } = req.params;
      const { status, reason } = req.body;
      const allowed = ['accepted', 'preparing', 'ready', 'picked_up', 'delivered', 'rejected'];
      if (!allowed.includes(status)) {
        return res.status(400).json({ success: false, message: 'Invalid order transition status' });
      }
      const { rows: existingRows } = await query('SELECT * FROM food_orders WHERE id = $1 LIMIT 1', [orderId]);
      if (!existingRows[0]) {
        return res.status(404).json({ success: false, message: 'Order not found' });
      }
      const vendorRestId = req.authUser?.restaurantId || req.authUser?.id;
      if (existingRows[0].restaurant_id && vendorRestId && existingRows[0].restaurant_id !== vendorRestId) {
        return res.status(403).json({ success: false, message: 'Access denied. Order belongs to another restaurant.' });
      }
      const currentStatus = String(existingRows[0].status || 'placed').toLowerCase();
      const validTransitions = {
        placed: ['accepted', 'preparing', 'rejected'],
        new: ['accepted', 'preparing', 'rejected'],
        accepted: ['preparing', 'rejected'],
        preparing: ['ready', 'rejected'],
        ready: ['picked_up', 'delivered'],
        accepted_by_rider: ['picked_up', 'delivered'],
        picked_up: ['delivered'],
        arriving: ['delivered']
      };
      if (validTransitions[currentStatus] && !validTransitions[currentStatus].includes(status)) {
        return res.status(400).json({ success: false, message: `Cannot transition order from "${currentStatus}" to "${status}".` });
      }
      if (['delivered', 'completed', 'rejected', 'cancelled'].includes(currentStatus)) {
        return res.status(400).json({ success: false, message: `Order is already finalized (${currentStatus}).` });
      }
      const updatedOrder = await withTransaction(async (client) => {
        const { rows } = await client.query(
          `UPDATE food_orders SET status = $1, rejection_reason = COALESCE($2, rejection_reason), updated_at = NOW() WHERE id = $3 RETURNING *`,
          [status, reason || null, orderId]
        );
        if (status === 'delivered' && rows[0]) {
          await creditVendorForDeliveredOrder(client, rows[0]);
        }
        return rows[0];
      });
      if (status === 'ready' && updatedOrder) {
        const { rows: restRows } = await query('SELECT address FROM restaurants WHERE id = $1 LIMIT 1', [updatedOrder.restaurant_id]);
        emitSocketEvent('job:new', {
          id: updatedOrder.id,
          jobType: 'food',
          restaurantName: updatedOrder.restaurant_name,
          pickupTitle: updatedOrder.restaurant_name,
          pickupAddress: restRows[0]?.address || 'Hyderabad',
          dropAddress: updatedOrder.delivery_address,
          fare: Number(updatedOrder.delivery_fee || 40),
          codAmount: String(updatedOrder.payment_method || '').toUpperCase() === 'CASH' ? Number(updatedOrder.total || 0) : 0,
          otp: updatedOrder.otp,
          raw: updatedOrder
        }, 'riders');
      }
      emitSocketEvent('order:status_update', {
        orderId,
        status,
        order: updatedOrder
      });
      return res.json({ success: true, data: updatedOrder });
    } catch (err) {
      return res.status(500).json({ success: false, message: 'Failed to transition order' });
    }
  },

  withdrawWallet: async (req, res) => {
    try {
      const restId = req.params.id || 'rest_paradise';
      const amount = Number(req.body.amount || 0);
      if (amount <= 0) return res.status(400).json({ success: false, message: 'Invalid amount' });

      const result = await withTransaction(async (client) => {
        const { rows } = await client.query('SELECT * FROM restaurants WHERE id = $1 FOR UPDATE', [restId]);
        const rest = rows[0];
        const currentBal = rest ? Number(rest.wallet_balance ?? 0) : 0;
        if (amount > currentBal) {
          return { error: 'Insufficient vendor wallet balance', status: 400 };
        }
        const savedBank = rest?.bank_details || {};
        const accNum = String(savedBank.accountNumber || '');
        const maskedAcc = accNum ? `•••• ${accNum.slice(-4)}` : '';
        const bankLabel = req.body.method || (savedBank.bankName ? `${savedBank.bankName}${maskedAcc ? ` (${maskedAcc})` : ''}` : savedBank.upiId || 'Bank Transfer');
        const newBal = currentBal - amount;
        if (rest) {
          await client.query('UPDATE restaurants SET wallet_balance = $1, updated_at = NOW() WHERE id = $2', [newBal, restId]);
        }
        const payoutId = 'pay_' + uuidv4().slice(0, 8);
        const dateStr = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
        const { rows: payoutRows } = await client.query(
          `INSERT INTO payouts (id, partner_id, partner_name, type, amount, bank_account, ifsc, status)
           VALUES ($1,$2,$3,'vendor',$4,$5,$6,'pending') RETURNING *`,
          [payoutId, restId, rest?.name || 'Restaurant Partner', amount, bankLabel, String(req.body.ifsc || savedBank.ifsc || '')]
        );
        const { rows: txRows } = await client.query(
          `INSERT INTO transactions (id, job_id, user_id, type, category, title, amount, status, date)
           VALUES ($1,$2,$3,'debit','Bank Withdrawal',$4,$5,'pending',$6) RETURNING *`,
          ['tx_' + uuidv4().slice(0, 8), payoutId, restId, `Bank Payout Requested (${bankLabel})`, amount, dateStr]
        );
        return { walletBalance: newBal, payout: payoutRows[0], transaction: txRows[0] };
      });

      if (result.error) {
        return res.status(result.status).json({ success: false, message: result.error });
      }
      return res.json({ success: true, ...result });
    } catch (err) {
      return res.status(500).json({ success: false, message: 'Vendor withdrawal failed' });
    }
  },

  staffCrud: {
    list: async (req, res) => {
      const restId = req.params.id || req.authUser?.restaurantId || 'rest_paradise';
      const { rows } = await query('SELECT * FROM vendor_staff WHERE restaurant_id = $1 ORDER BY created_at DESC', [restId]);
      return res.json({ success: true, data: rows });
    },
    create: async (req, res) => {
      const { rows } = await query(
        `INSERT INTO vendor_staff (id, restaurant_id, name, role, phone, active)
         VALUES ($1,$2,$3,$4,$5,TRUE) RETURNING *`,
        ['stf_' + uuidv4().slice(0, 8), req.params.id || 'rest_paradise', req.body.name, req.body.role || 'Kitchen Staff', req.body.phone || '']
      );
      return res.json({ success: true, data: rows[0] });
    },
    update: async (req, res) => {
      const { rows } = await query(
        `UPDATE vendor_staff SET name = COALESCE($1, name), role = COALESCE($2, role), active = COALESCE($3, active), updated_at = NOW() WHERE id = $4 AND restaurant_id = $5 RETURNING *`,
        [req.body.name || null, req.body.role || null, req.body.active ?? null, req.params.staffId, req.params.id]
      );
      if (!rows[0]) return res.status(404).json({ success: false, message: 'Staff member not found for this restaurant' });
      return res.json({ success: true, data: rows[0] });
    },
    remove: async (req, res) => {
      const { rows } = await query('DELETE FROM vendor_staff WHERE id = $1 AND restaurant_id = $2 RETURNING *', [req.params.staffId, req.params.id]);
      if (!rows[0]) return res.status(404).json({ success: false, message: 'Staff member not found for this restaurant' });
      return res.json({ success: true, data: rows[0] });
    }
  }
};

// =====================================================================
// 4. ADMIN ROLES, AUDIT LOGS & SETTINGS CONTROLLER
// =====================================================================
export const adminGovernanceController = {
  listAdmins: async (req, res) => {
    const { rows } = await query('SELECT * FROM admin_accounts ORDER BY created_at DESC');
    return res.json({ success: true, data: rows });
  },
  createAdmin: async (req, res) => {
    const { rows } = await query(
      `INSERT INTO admin_accounts (id, name, email, role, city, active)
       VALUES ($1,$2,$3,$4,$5,TRUE) RETURNING *`,
      ['adm_' + uuidv4().slice(0, 8), req.body.name, req.body.email, req.body.role || 'admin', req.body.city || 'All Cities']
    );
    await logAudit('Super Admin', `Created ${rows[0].role} account`, 'Admin & Roles', rows[0].email);
    return res.json({ success: true, data: rows[0] });
  },
  deleteAdmin: async (req, res) => {
    const { rows } = await query('DELETE FROM admin_accounts WHERE id = $1 RETURNING *', [req.params.id]);
    await logAudit('Super Admin', 'Removed admin account', 'Admin & Roles', req.params.id);
    return res.json({ success: true, data: rows[0] });
  },
  listAuditLogs: async (req, res) => {
    const { rows } = await query('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 100');
    return res.json({ success: true, data: rows });
  },
  createAuditLog: async (req, res) => {
    const { action, module: mod = 'Admin', relatedRecord = '-' } = req.body || {};
    if (!action) return res.status(400).json({ success: false, message: 'Action is required' });
    const id = 'AUD_' + uuidv4().slice(0, 8);
    const adminName = req.authUser?.name || 'Operations Lead';
    const { rows } = await query(
      'INSERT INTO audit_logs (id, admin_name, action, module, related_record) VALUES ($1,$2,$3,$4,$5) RETURNING *',
      [id, adminName, action, mod, String(relatedRecord || '-')]
    );
    return res.json({ success: true, data: rows[0] });
  },
  getSettings: async (req, res) => {
    const { rows } = await query("SELECT value FROM app_settings WHERE key = 'global' LIMIT 1");
    return res.json({ success: true, data: rows[0]?.value || {} });
  },
  getAutoSurgeStatus: async (req, res) => {
    const snap = await getAutoSurgeSnapshot();
    return res.json({ success: true, data: snap });
  },
  updateSettings: async (req, res) => {
    const { rows: curRows } = await query("SELECT value FROM app_settings WHERE key = 'global' LIMIT 1");
    const merged = { ...(curRows[0]?.value || {}), ...req.body, updatedAt: new Date().toISOString() };
    await query(
      `INSERT INTO app_settings (key, value, updated_at) VALUES ('global', $1::jsonb, NOW())
       ON CONFLICT (key) DO UPDATE SET value = $1::jsonb, updated_at = NOW()`,
      [JSON.stringify(merged)]
    );
    if (req.body.baseFareBike !== undefined && Number.isFinite(Number(req.body.baseFareBike)) && Number(req.body.baseFareBike) >= 0) {
      await query(
        "UPDATE pricing_rules SET base_fare = $1, updated_at = NOW() WHERE service = 'bike'",
        [Number(req.body.baseFareBike)]
      );
    }
    await logAudit('Super Admin', 'Updated Platform Settings', 'Settings', 'Global');
    return res.json({ success: true, data: merged });
  }
};
