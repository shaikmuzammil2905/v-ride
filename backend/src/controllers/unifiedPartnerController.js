import { v4 as uuidv4 } from 'uuid';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { query, withTransaction } from '../config/db.js';
import { emitSocketEvent } from '../config/socket.js';

const JWT_SECRET = process.env.JWT_SECRET || 'vride_jwt_secure_key_2026_hyderabad';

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

      const token = jwt.sign(
        { accountId: account.id, profileId: account.profile_id, role: account.role },
        JWT_SECRET,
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
            vehicleType: p.vehicle_type,
            vehicleModel: p.vehicle_model,
            vehicleNumber: p.vehicle_number,
            status: p.status,
            isOnline: p.is_online,
            walletBalance: Number(p.wallet_balance || 0),
            cashCollected: Number(p.cash_collected || 0),
            rating: Number(p.rating || 4.8),
            totalTrips: Number(p.total_trips || 0)
          }
        : {
            id: riderId,
            name: 'Raju Kumar',
            phone: '+91 97034 56789',
            vehicleType: 'bike',
            vehicleModel: 'Honda Activa 6G',
            vehicleNumber: 'TS 09 AB 4321',
            status: 'approved',
            isOnline: true,
            walletBalance: 3820,
            rating: 4.8,
            totalTrips: 1246
          };

      const { rows: rideJobs } = await query(
        "SELECT *, 'ride' AS job_type FROM rides WHERE status IN ('searching', 'pending') ORDER BY created_at DESC LIMIT 20"
      );
      const { rows: foodJobs } = await query(
        "SELECT *, 'food' AS job_type FROM food_orders WHERE status IN ('ready_for_pickup', 'ready', 'placed') ORDER BY created_at DESC LIMIT 20"
      );
      const { rows: transactions } = await query(
        'SELECT * FROM transactions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50',
        [riderId]
      );
      const { rows: payouts } = await query(
        'SELECT * FROM payouts WHERE partner_id = $1 OR partner_name = $2 ORDER BY created_at DESC LIMIT 20',
        [riderId, rider.name]
      );
      const { rows: supportTickets } = await query(
        "SELECT * FROM support_tickets WHERE user_id = $1 OR role = 'rider' ORDER BY created_at DESC LIMIT 20",
        [riderId]
      );

      return res.json({
        success: true,
        data: {
          rider,
          todayEarnings: 1248,
          yesterdayCompare: '+12%',
          completedTripsToday: 16,
          onlineTime: '6h 20m',
          incentive: { current: 400, target: 600, percent: 67 },
          highDemandAreas: [
            { name: 'Miyapur', demand: 'High' },
            { name: 'Kukatpally', demand: 'High' },
            { name: 'Hitech City', demand: 'Medium' }
          ],
          availableJobs: [
            ...rideJobs.map((r) => ({ ...r, jobType: 'ride' })),
            ...foodJobs.map((f) => ({ ...f, jobType: 'food' }))
          ],
          transactions,
          payouts,
          supportTickets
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
      if (lat === undefined || lng === undefined) {
        return res.status(400).json({ success: false, message: 'lat and lng are required' });
      }
      const locObj = {
        lat: Number(lat),
        lng: Number(lng),
        address: address || `GPS (${Number(lat).toFixed(4)}, ${Number(lng).toFixed(4)})`,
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
      const { name, phone, email, vehicleModel, vehicleNumber } = req.body;
      const { rows } = await query(
        `UPDATE partners
         SET name = COALESCE($1, name),
             phone = COALESCE($2, phone),
             email = COALESCE($3, email),
             vehicle_model = COALESCE($4, vehicle_model),
             vehicle_number = COALESCE($5, vehicle_number),
             updated_at = NOW()
         WHERE id = $6
         RETURNING *`,
        [name || null, phone || null, email || null, vehicleModel || null, vehicleNumber || null, riderId]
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
      const destination = req.body.destination || 'SBI ···· 4821';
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
          `INSERT INTO payouts (id, partner_id, partner_name, type, amount, bank_account, status)
           VALUES ($1,$2,$3,'rider',$4,$5,'pending') RETURNING *`,
          [payoutId, riderId, rider?.name || 'Raju Kumar', amount, destination]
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
      const riderId = req.params.id || 'ptn_ramesh';
      const amount = Number(req.body.amount || 0);
      const { rows } = await query('SELECT cash_collected FROM partners WHERE id = $1 LIMIT 1', [riderId]);
      const currentCash = rows[0] ? Number(rows[0].cash_collected || 0) : 450;
      const remaining = Math.max(0, currentCash - amount);
      await query('UPDATE partners SET cash_collected = $1, updated_at = NOW() WHERE id = $2', [remaining, riderId]);
      return res.json({ success: true, cashCollected: remaining });
    } catch (err) {
      return res.status(500).json({ success: false, message: 'Failed to settle cash' });
    }
  },

  rejectJob: async (req, res) => {
    try {
      const { jobId } = req.params;
      const { jobType = 'ride', riderId = 'ptn_ramesh', reason = 'Not available', customReason = '' } = req.body;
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
      const table = jobType === 'food' ? 'food_orders' : jobType === 'parcel' ? 'parcels' : 'rides';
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
      const { jobType = 'ride', riderId = 'ptn_ramesh' } = req.body;
      const table = jobType === 'food' ? 'food_orders' : jobType === 'parcel' ? 'parcels' : 'rides';
      const { rows } = await query(`SELECT * FROM ${table} WHERE id = $1 LIMIT 1`, [jobId]).catch(() => ({ rows: [] }));
      const existing = rows[0];

      if (existing && existing.assigned_rider_id && existing.assigned_rider_id !== riderId) {
        return res.status(409).json({ success: false, message: 'Job already accepted by another rider' });
      }

      const { rows: pRows } = await query('SELECT id, name, phone, vehicle_model, vehicle_number, rating FROM partners WHERE id = $1 LIMIT 1', [riderId]);
      const p = pRows[0] || { id: riderId, name: 'V RIDE Partner', phone: '', vehicle_model: 'Bike', vehicle_number: '', rating: 4.8 };
      const vehicleDisplay = p.vehicle_number ? `${p.vehicle_model || 'Bike'} (${p.vehicle_number})` : (p.vehicle_model || 'Bike');

      if (existing) {
        const nextStatus = jobType === 'food' ? 'accepted_by_rider' : 'accepted';
        if (jobType === 'parcel') {
          await query(
            `UPDATE parcels SET partner_id = $1, partner_name = $2, partner_phone = $3, status = $4, updated_at = NOW() WHERE id = $5`,
            [riderId, p.name, p.phone || '', nextStatus, jobId]
          );
        } else if (jobType === 'food') {
          await query(
            `UPDATE food_orders SET assigned_rider_id = $1, partner_id = $1, partner_name = $2, partner_phone = $3, status = $4, updated_at = NOW() WHERE id = $5`,
            [riderId, p.name, p.phone || '', nextStatus, jobId]
          );
        } else {
          await query(
            `UPDATE rides SET assigned_rider_id = $1, partner_id = $1, partner_name = $2, partner_phone = $3, partner_vehicle = $4, partner_rating = $5, status = $6, updated_at = NOW() WHERE id = $7`,
            [riderId, p.name, p.phone || '', vehicleDisplay, Number(p.rating || 4.8), nextStatus, jobId]
          );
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

  verifyJobOtp: (req, res) => {
    const { jobId } = req.params;
    const { otp, expectedOtp = '7492' } = req.body;
    if (!otp || String(otp).trim() !== String(expectedOtp).trim()) {
      return res.status(400).json({ success: false, message: 'Invalid OTP. Please ask customer for the 4-digit OTP.' });
    }
    return res.json({ success: true, verified: true, jobId });
  },

  completeJob: async (req, res) => {
    try {
      const { jobId } = req.params;
      const {
        jobType = 'ride',
        riderId = 'ptn_ramesh',
        fare = 156,
        platformFee = 15,
        tips = 0,
        paymentMode = 'UPI',
        pickup = 'Miyapur Metro Station',
        drop = 'Kukatpally Bus Stop'
      } = req.body;

      const { rows: existingTxRows } = await query(
        "SELECT * FROM transactions WHERE job_id = $1 AND type = 'credit' LIMIT 1",
        [jobId]
      );
      if (existingTxRows[0]) {
        return res.json({ success: true, duplicate: true, transaction: existingTxRows[0] });
      }

      const netEarnings = Number(fare) - Number(platformFee) + Number(tips);

      const result = await withTransaction(async (client) => {
        const { rows: pRows } = await client.query('SELECT * FROM partners WHERE id = $1 FOR UPDATE', [riderId]);
        const rider = pRows[0];
        const newBalance = (rider ? Number(rider.wallet_balance || 3820) : 3820) + netEarnings;
        if (rider) {
          await client.query(
            'UPDATE partners SET wallet_balance = $1, total_trips = total_trips + 1, updated_at = NOW() WHERE id = $2',
            [newBalance, riderId]
          );
        }

        if (jobType === 'food') {
          const { rowCount } = await client.query("UPDATE food_orders SET status = 'completed', updated_at = NOW() WHERE id = $1", [jobId]);
          if (rowCount === 0) {
            await client.query(
              `INSERT INTO food_orders (id, delivery_address, total, status) VALUES ($1,$2,$3,'completed')`,
              [jobId, drop, Number(fare)]
            );
          }
        } else if (jobType === 'parcel') {
          const { rowCount } = await client.query("UPDATE parcels SET status = 'delivered', updated_at = NOW() WHERE id = $1", [jobId]);
          if (rowCount === 0) {
            await client.query(
              `INSERT INTO parcels (id, pickup_address, drop_address, fare, status) VALUES ($1,$2,$3,$4,'delivered')`,
              [jobId, pickup, drop, Number(fare)]
            );
          }
        } else {
          const { rowCount } = await client.query("UPDATE rides SET status = 'completed', updated_at = NOW() WHERE id = $1", [jobId]);
          if (rowCount === 0) {
            await client.query(
              `INSERT INTO rides (id, pickup_location, drop_location, fare, earnings, payment_mode, status)
               VALUES ($1,$2,$3,$4,$5,$6,'completed')`,
              [jobId, pickup, drop, Number(fare), netEarnings, paymentMode]
            );
          }
        }

        const txId = 'tx_' + uuidv4().slice(0, 8);
        const dateStr = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
        const { rows: txRows } = await client.query(
          `INSERT INTO transactions (id, job_id, user_id, type, category, title, amount, status, date)
           VALUES ($1,$2,$3,'credit',$4,$5,$6,'paid',$7) RETURNING *`,
          [
            txId,
            jobId,
            riderId,
            jobType === 'food' ? 'Food Delivery Earnings' : 'Trip Earnings',
            `${jobType === 'food' ? 'Food Delivery' : 'Trip'} (${pickup} -> ${drop})`,
            netEarnings,
            dateStr
          ]
        );

        return { netEarnings, walletBalance: newBalance, transaction: txRows[0] };
      });

      return res.json({ success: true, ...result });
    } catch (err) {
      console.error('Complete job error:', err);
      return res.status(500).json({ success: false, message: 'Failed to complete job' });
    }
  },

  recordSos: async (req, res) => {
    try {
      const { riderId = 'ptn_ramesh', lat = 17.4948, lng = 78.3578, note = 'Emergency SOS triggered' } = req.body;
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
            rating: Number(r.rating || 4.6),
            isOpen: r.is_open,
            pauseOrders: r.pause_orders,
            prepTime: r.prep_time || '20 Minutes',
            operatingHours: r.operating_hours || '10:00 AM - 11:00 PM',
            walletBalance: Number(r.wallet_balance ?? 12480)
          }
        : {
            id: restId,
            name: 'Paradise Biryani',
            address: 'Miyapur, Hyderabad',
            rating: 4.6,
            isOpen: true,
            pauseOrders: false,
            prepTime: '20 Minutes',
            operatingHours: '10:00 AM - 11:00 PM',
            walletBalance: 12480
          };

      const { rows: menuItems } = await query('SELECT * FROM menu_items WHERE restaurant_id = $1 ORDER BY created_at DESC', [restId]);
      const { rows: orders } = await query('SELECT * FROM food_orders ORDER BY created_at DESC LIMIT 50');
      const { rows: categories } = await query('SELECT * FROM vendor_categories WHERE restaurant_id = $1 ORDER BY sort_order ASC', [restId]);
      const { rows: offers } = await query('SELECT * FROM vendor_offers WHERE restaurant_id = $1 ORDER BY created_at DESC', [restId]);
      const { rows: reviews } = await query('SELECT * FROM vendor_reviews WHERE restaurant_id = $1 ORDER BY created_at DESC', [restId]);
      const { rows: payouts } = await query("SELECT * FROM payouts WHERE type = 'vendor' OR partner_name = $1 ORDER BY created_at DESC LIMIT 20", [restaurant.name]);
      const { rows: staff } = await query('SELECT * FROM vendor_staff ORDER BY created_at DESC');

      return res.json({
        success: true,
        data: {
          restaurant,
          stats: {
            todayOrders: 56,
            todayRevenue: 18760,
            rating: restaurant.rating || 4.6,
            walletBalance: restaurant.walletBalance || 12480,
            totalProducts: menuItems.length || 12
          },
          orders,
          menuItems,
          categories,
          offers,
          reviews,
          payouts,
          staff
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
      const { isOpen, pauseOrders, operatingHours, prepTime } = req.body;
      const { rows } = await query(
        `UPDATE restaurants
         SET is_open = COALESCE($1, is_open),
             pause_orders = COALESCE($2, pause_orders),
             operating_hours = COALESCE($3, operating_hours),
             prep_time = COALESCE($4, prep_time),
             updated_at = NOW()
         WHERE id = $5
         RETURNING *`,
        [isOpen ?? null, pauseOrders ?? null, operatingHours || null, prepTime || null, restId]
      );
      return res.json({ success: true, data: rows[0] || { id: restId, ...req.body } });
    } catch (err) {
      return res.status(500).json({ success: false, message: 'Failed to update settings' });
    }
  },

  updateProfile: async (req, res) => {
    try {
      const restId = req.params.id || 'rest_paradise';
      const { name, address, phone, email } = req.body;
      const { rows } = await query(
        `UPDATE restaurants
         SET name = COALESCE($1, name),
             address = COALESCE($2, address),
             phone = COALESCE($3, phone),
             email = COALESCE($4, email),
             updated_at = NOW()
         WHERE id = $5
         RETURNING *`,
        [name || null, address || null, phone || null, email || null, restId]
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
        `UPDATE vendor_categories SET name = COALESCE($1, name), active = COALESCE($2, active), updated_at = NOW() WHERE id = $3 RETURNING *`,
        [req.body.name || null, req.body.active ?? null, req.params.catId]
      );
      return res.json({ success: true, data: rows[0] });
    },
    remove: async (req, res) => {
      const { rows } = await query('DELETE FROM vendor_categories WHERE id = $1 RETURNING *', [req.params.catId]);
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
         VALUES ($1,$2,$3,$4,$5,$6,$7,'pending_approval',FALSE) RETURNING *`,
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
        `UPDATE vendor_offers SET title = COALESCE($1, title), active = COALESCE($2, active), status = COALESCE($3, status), updated_at = NOW() WHERE id = $4 RETURNING *`,
        [req.body.title || null, req.body.active ?? null, req.body.status || null, req.params.offerId]
      );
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
        `UPDATE vendor_reviews SET reply = $1, replied_at = NOW(), updated_at = NOW() WHERE id = $2 RETURNING *`,
        [req.body.reply, req.params.reviewId]
      );
      return res.json({ success: true, data: rows[0] || { id: req.params.reviewId, reply: req.body.reply } });
    },
    report: async (req, res) => {
      const { rows } = await query(
        `UPDATE vendor_reviews SET reported = TRUE, report_reason = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
        [req.body.reason || 'Inappropriate content', req.params.reviewId]
      );
      return res.json({ success: true, data: rows[0] || { id: req.params.reviewId, reported: true } });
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
      const { rows } = await query(
        `UPDATE food_orders SET status = $1, rejection_reason = COALESCE($2, rejection_reason), updated_at = NOW() WHERE id = $3 RETURNING *`,
        [status, reason || null, orderId]
      );
      emitSocketEvent('order:status_update', {
        orderId,
        status,
        order: rows[0] || { id: orderId, status }
      });
      return res.json({ success: true, data: rows[0] || { id: orderId, status } });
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
        const currentBal = rest ? Number(rest.wallet_balance ?? 12480) : 12480;
        if (amount > currentBal) {
          return { error: 'Insufficient vendor wallet balance', status: 400 };
        }
        const newBal = currentBal - amount;
        if (rest) {
          await client.query('UPDATE restaurants SET wallet_balance = $1, updated_at = NOW() WHERE id = $2', [newBal, restId]);
        }
        const { rows: payoutRows } = await client.query(
          `INSERT INTO payouts (id, partner_id, partner_name, type, amount, bank_account, status)
           VALUES ($1,$2,$3,'vendor',$4,$5,'pending') RETURNING *`,
          ['pay_' + uuidv4().slice(0, 8), restId, rest?.name || 'Paradise Biryani', amount, req.body.method || 'HDFC Bank / UPI']
        );
        return { walletBalance: newBal, payout: payoutRows[0] };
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
      const { rows } = await query('SELECT * FROM vendor_staff ORDER BY created_at DESC');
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
        `UPDATE vendor_staff SET name = COALESCE($1, name), role = COALESCE($2, role), active = COALESCE($3, active), updated_at = NOW() WHERE id = $4 RETURNING *`,
        [req.body.name || null, req.body.role || null, req.body.active ?? null, req.params.staffId]
      );
      return res.json({ success: true, data: rows[0] });
    },
    remove: async (req, res) => {
      const { rows } = await query('DELETE FROM vendor_staff WHERE id = $1 RETURNING *', [req.params.staffId]);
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
  getSettings: async (req, res) => {
    const { rows } = await query("SELECT value FROM app_settings WHERE key = 'global' LIMIT 1");
    return res.json({ success: true, data: rows[0]?.value || {} });
  },
  updateSettings: async (req, res) => {
    const { rows: curRows } = await query("SELECT value FROM app_settings WHERE key = 'global' LIMIT 1");
    const merged = { ...(curRows[0]?.value || {}), ...req.body, updatedAt: new Date().toISOString() };
    await query(
      `INSERT INTO app_settings (key, value, updated_at) VALUES ('global', $1::jsonb, NOW())
       ON CONFLICT (key) DO UPDATE SET value = $1::jsonb, updated_at = NOW()`,
      [JSON.stringify(merged)]
    );
    await logAudit('Super Admin', 'Updated Platform Settings', 'Settings', 'Global');
    return res.json({ success: true, data: merged });
  }
};
