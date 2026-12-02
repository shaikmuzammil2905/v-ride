import { v4 as uuidv4 } from 'uuid';
import { query, withTransaction } from '../config/db.js';
import { emitSocketEvent } from '../config/socket.js';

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
           VALUES ($1,'Guest User',$2,'',$3,'customer',250,$4::jsonb)
           RETURNING *`,
          [
            `usr_${Date.now()}`,
            phone,
            'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150',
            JSON.stringify([{ id: 'addr_default', type: 'Home', address: 'Miyapur, Hyderabad', coords: [17.4948, 78.3578] }])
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
    const { id, name, email, avatar, savedAddresses } = req.body;
    const { rows } = await query(
      `UPDATE users
       SET name = COALESCE($1, name),
           email = COALESCE($2, email),
           avatar = COALESCE($3, avatar),
           saved_addresses = COALESCE($4::jsonb, saved_addresses),
           updated_at = NOW()
       WHERE id = $5
       RETURNING *`,
      [name || null, email || null, avatar || null, savedAddresses ? JSON.stringify(savedAddresses) : null, id || 'usr_srilatha']
    );
    return res.json({ success: true, user: rows[0] });
  }
};

// --- RIDE CONTROLLERS ---
export const rideController = {
  estimateFare: async (req, res) => {
    const { vehicleType = 'bike', distanceKm = 5.4 } = req.body;
    const { rows } = await query('SELECT * FROM pricing_rules WHERE service = $1 LIMIT 1', [vehicleType]);
    const pricing = rows[0] || { base_fare: 25, per_km_rate: 8, surge_multiplier: 1.0 };
    const calculatedFare = Math.round(
      Number(pricing.base_fare) + Number(distanceKm) * Number(pricing.per_km_rate) * Number(pricing.surge_multiplier || 1)
    );
    const minFare = Math.max(30, calculatedFare - 8);
    const maxFare = calculatedFare + 8;

    res.json({
      success: true,
      vehicleType,
      distanceKm,
      fare: calculatedFare,
      fareRange: `₹${minFare} - ₹${maxFare}`,
      durationMins: Math.round(distanceKm * 3.5),
      pricingRule: pricing
    });
  },

  bookRide: async (req, res) => {
    try {
      const {
        userId = 'usr_srilatha',
        userName = 'Sri Latha',
        userPhone = '+91 98765 43210',
        vehicleType = 'bike',
        pickupLocation = 'Miyapur, Hyderabad',
        dropLocation = 'Kukatpally, Hyderabad',
        pickupCoords = [17.4948, 78.3578],
        dropCoords = [17.4849, 78.4138],
        distanceKm = 5.4,
        paymentMethod = 'UPI'
      } = req.body;

      const { rows: pRules } = await query('SELECT * FROM pricing_rules WHERE service = $1 LIMIT 1', [vehicleType]);
      const pricing = pRules[0] || { base_fare: 25, per_km_rate: 8, surge_multiplier: 1.0 };
      const fare = Math.round(Number(pricing.base_fare) + Number(distanceKm) * Number(pricing.per_km_rate) * Number(pricing.surge_multiplier || 1));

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
          distanceKm, Math.round(distanceKm * 3.5), fare, paymentMethod, otp
        ]
      );

      const ride = rows[0];
      const jobPayload = {
        id: ride.id,
        jobType: 'ride',
        pickupTitle: ride.pickup_location,
        pickupAddress: ride.pickup_location,
        dropTitle: ride.drop_location,
        dropAddress: ride.drop_location,
        customerName: ride.user_name,
        fare: Number(ride.fare),
        platformFee: Math.round(Number(ride.fare) * 0.1),
        tips: 0,
        distance: `${ride.distance_km} km`,
        estTime: `${ride.duration_mins} min`,
        otp: ride.otp,
        vehicleType: ride.vehicle_type,
        raw: ride
      };

      // Find nearby online approved riders within 10km (Haversine); fallback to all online riders if none have GPS
      const { rows: onlineRiders } = await query(
        "SELECT id, location, gps, vehicle_type FROM partners WHERE is_online = TRUE AND status = 'approved'"
      );
      const pLat = Array.isArray(pickupCoords) ? Number(pickupCoords[0]) : 17.4948;
      const pLng = Array.isArray(pickupCoords) ? Number(pickupCoords[1]) : 78.3578;
      const haversineKm = (lat1, lon1, lat2, lon2) => {
        const toRad = (v) => (v * Math.PI) / 180;
        const R = 6371;
        const dLat = toRad(lat2 - lat1);
        const dLon = toRad(lon2 - lon1);
        const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
        return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      };
      const nearbyRiders = onlineRiders.filter((r) => {
        const loc = r.location?.lat ? r.location : r.gps?.lat ? r.gps : null;
        if (!loc) return false;
        return haversineKm(pLat, pLng, Number(loc.lat), Number(loc.lng)) <= 10;
      });

      if (nearbyRiders.length > 0) {
        nearbyRiders.forEach((r) => emitSocketEvent('job:new', jobPayload, `rider:${r.id}`));
      } else {
        emitSocketEvent('job:new', jobPayload, 'riders');
      }

      res.json({ success: true, message: 'Ride booked successfully', ride });
    } catch (err) {
      res.status(500).json({ success: false, message: 'Failed to book ride' });
    }
  },

  getRides: async (req, res) => {
    const { userId } = req.query;
    const { rows } = userId
      ? await query('SELECT * FROM rides WHERE user_id = $1 ORDER BY created_at DESC', [userId])
      : await query('SELECT * FROM rides ORDER BY created_at DESC LIMIT 100');
    res.json({ success: true, rides: rows });
  },

  getRideById: async (req, res) => {
    const { rows } = await query('SELECT * FROM rides WHERE id = $1 LIMIT 1', [req.params.id]);
    if (!rows[0]) return res.status(404).json({ success: false, message: 'Ride not found' });
    res.json({ success: true, ride: rows[0] });
  },

  updateRideStatus: async (req, res) => {
    try {
      const { id } = req.params;
      const { status } = req.body;
      const { rows: existing } = await query('SELECT * FROM rides WHERE id = $1 LIMIT 1', [id]);
      const ride = existing[0];
      if (!ride) return res.status(404).json({ success: false, message: 'Ride not found' });

      const updated = await withTransaction(async (client) => {
        if (status === 'completed' && ride.status !== 'completed') {
          if (ride.payment_method === 'Wallet' && ride.user_id) {
            await client.query('UPDATE users SET wallet_balance = GREATEST(0, wallet_balance - $1) WHERE id = $2', [ride.fare, ride.user_id]);
          }
          await client.query(
            `INSERT INTO transactions (id, user_id, type, title, amount, status, date)
             VALUES ($1,$2,'debit',$3,$4,'paid',$5)`,
            ['tx_' + uuidv4().slice(0, 8), ride.user_id, `Ride to ${ride.drop_location}`, ride.fare, new Date().toLocaleDateString('en-IN')]
          );
          if (ride.partner_id) {
            const earnings = Math.round(Number(ride.fare) * 0.85);
            await client.query(
              'UPDATE partners SET wallet_balance = wallet_balance + $1, total_trips = total_trips + 1 WHERE id = $2',
              [earnings, ride.partner_id]
            );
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

  rateRide: async (req, res) => {
    const { id } = req.params;
    const { rating, review } = req.body;
    const { rows } = await query(
      'UPDATE rides SET rating = $1, review = $2, updated_at = NOW() WHERE id = $3 RETURNING *',
      [rating, review || '', id]
    );
    res.json({ success: true, ride: rows[0] });
  }
};

// --- PARCEL & PICK-DROP CONTROLLERS ---
export const parcelController = {
  estimateFare: async (req, res) => {
    const { size = 'small', distanceKm = 6 } = req.body;
    const { rows } = await query('SELECT * FROM pricing_rules WHERE service = $1 LIMIT 1', [`parcel_${size}`]);
    const rule = rows[0] || { base_fare: 40, per_km_rate: 9 };
    const fare = Math.round(Number(rule.base_fare) + Number(distanceKm) * Number(rule.per_km_rate));
    res.json({ success: true, size, distanceKm, fare });
  },

  bookParcel: async (req, res) => {
    const {
      userId = 'usr_srilatha',
      senderName = 'Sri Latha',
      senderPhone = '+91 98765 43210',
      receiverName,
      receiverPhone,
      pickupAddress,
      dropAddress,
      packageSize = 'small',
      packageType = 'Documents',
      weightKg = 1,
      distanceKm = 6,
      paymentMethod = 'UPI'
    } = req.body;

    const { rows: pRules } = await query('SELECT * FROM pricing_rules WHERE service = $1 LIMIT 1', [`parcel_${packageSize}`]);
    const rule = pRules[0] || { base_fare: 40, per_km_rate: 9 };
    const fare = Math.round(Number(rule.base_fare) + Number(distanceKm) * Number(rule.per_km_rate));
    const parcelId = `prc_${uuidv4().slice(0, 8)}`;
    const otp = String(Math.floor(1000 + Math.random() * 9000));

    const { rows } = await query(
      `INSERT INTO parcels
        (id, user_id, sender_name, sender_phone, receiver_name, receiver_phone, pickup_address, drop_address, package_size, package_type, weight_kg, distance_km, fare, payment_method, status, otp)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'searching',$15)
       RETURNING *`,
      [
        parcelId, userId, senderName, senderPhone, receiverName, receiverPhone,
        pickupAddress, dropAddress, packageSize, packageType, weightKg, distanceKm,
        fare, paymentMethod, otp
      ]
    );
    const parcel = rows[0];
    emitSocketEvent('job:new', {
      id: parcel.id,
      jobType: 'parcel',
      pickupTitle: parcel.pickup_address,
      pickupAddress: parcel.pickup_address,
      dropTitle: parcel.drop_address,
      dropAddress: parcel.drop_address,
      customerName: parcel.sender_name,
      fare: Number(parcel.fare),
      platformFee: Math.round(Number(parcel.fare) * 0.1),
      tips: 0,
      distance: `${parcel.distance_km} km`,
      estTime: '20 min',
      otp: parcel.otp,
      packageSize: parcel.package_size,
      packageType: parcel.package_type,
      raw: parcel
    }, 'riders');
    res.json({ success: true, parcel });
  },

  getParcels: async (req, res) => {
    const { userId } = req.query;
    const { rows } = userId
      ? await query('SELECT * FROM parcels WHERE user_id = $1 ORDER BY created_at DESC', [userId])
      : await query('SELECT * FROM parcels ORDER BY created_at DESC LIMIT 100');
    res.json({ success: true, parcels: rows });
  },

  bookPickDrop: async (req, res) => {
    const { userId = 'usr_srilatha', userName = 'Sri Latha', pickupAddress, dropAddress, itemDescription, instructions, paymentMethod = 'UPI' } = req.body;
    const fare = 85;
    const partner = (await query("SELECT * FROM partners WHERE is_online = TRUE LIMIT 1")).rows[0];
    const pdId = `pd_${uuidv4().slice(0, 8)}`;
    const otp = String(Math.floor(1000 + Math.random() * 9000));

    const { rows } = await query(
      `INSERT INTO pickdrops
        (id, user_id, user_name, pickup_address, drop_address, item_description, instructions, fare, payment_method, partner_id, partner_name, status, otp)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'searching',$12)
       RETURNING *`,
      [pdId, userId, userName, pickupAddress, dropAddress, itemDescription, instructions || '', fare, paymentMethod, partner?.id || null, partner?.name || 'Ramesh K', otp]
    );
    res.json({ success: true, pickdrop: rows[0] });
  },

  getPickDrops: async (req, res) => {
    const { userId } = req.query;
    const { rows } = userId
      ? await query('SELECT * FROM pickdrops WHERE user_id = $1 ORDER BY created_at DESC', [userId])
      : await query('SELECT * FROM pickdrops ORDER BY created_at DESC LIMIT 100');
    res.json({ success: true, pickdrops: rows });
  }
};

// --- FOOD ORDERING CONTROLLERS ---
export const foodController = {
  getRestaurants: async (req, res) => {
    const { search, cuisine } = req.query;
    let sql = 'SELECT * FROM restaurants';
    const params = [];
    const clauses = [];
    if (search) {
      params.push(`%${search.toLowerCase()}%`);
      clauses.push(`(LOWER(name) LIKE $${params.length} OR LOWER(COALESCE(cuisine,'')) LIKE $${params.length})`);
    }
    if (cuisine && cuisine !== 'All') {
      params.push(`%${cuisine.toLowerCase()}%`);
      clauses.push(`LOWER(cuisines::text) LIKE $${params.length}`);
    }
    if (clauses.length) sql += ' WHERE ' + clauses.join(' AND ');
    const { rows } = await query(sql, params);
    res.json({ success: true, restaurants: rows });
  },

  getRestaurantById: async (req, res) => {
    const { id } = req.params;
    const { rows: restRows } = await query('SELECT * FROM restaurants WHERE id = $1 LIMIT 1', [id]);
    if (!restRows[0]) return res.status(404).json({ success: false, message: 'Restaurant not found' });
    const { rows: menu } = await query('SELECT * FROM menu_items WHERE restaurant_id = $1', [id]);
    res.json({ success: true, restaurant: restRows[0], menu });
  },

  createFoodOrder: async (req, res) => {
    const {
      userId = 'usr_srilatha',
      userName = 'Sri Latha',
      restaurantId = 'rest_paradise',
      restaurantName = 'Paradise Biryani',
      items = [],
      subtotal = 0,
      deliveryFee = 40,
      tax = 30,
      discount = 0,
      total = 0,
      deliveryAddress = 'Flat 402, Lotus Residency, Miyapur, Hyderabad',
      paymentMethod = 'UPI'
    } = req.body;

    const partner = (await query("SELECT * FROM partners WHERE is_online = TRUE LIMIT 1")).rows[0];
    const orderId = `ord_${uuidv4().slice(0, 8)}`;
    const otp = String(Math.floor(1000 + Math.random() * 9000));

    const { rows } = await query(
      `INSERT INTO food_orders
        (id, user_id, user_name, restaurant_id, restaurant_name, items, subtotal, delivery_fee, tax, discount, total, delivery_address, payment_method, partner_id, partner_name, partner_phone, status, otp)
       VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,'placed',$17)
       RETURNING *`,
      [
        orderId, userId, userName, restaurantId, restaurantName, JSON.stringify(items),
        subtotal, deliveryFee, tax, discount, total, deliveryAddress, paymentMethod,
        partner?.id || null, partner?.name || 'Ramesh K', partner?.phone || '+91 98480 12345', otp
      ]
    );
    const order = rows[0];
    emitSocketEvent('order:new', order, 'vendors');
    emitSocketEvent('job:new', {
      id: order.id,
      jobType: 'food',
      orderCode: order.id.toUpperCase(),
      pickupTitle: order.restaurant_name,
      pickupAddress: 'Hyderabad',
      dropTitle: order.user_name,
      dropAddress: order.delivery_address,
      customerName: order.user_name,
      fare: Number(order.delivery_fee || 40),
      platformFee: 0,
      tips: 0,
      distance: '4.0 km',
      estTime: '20 min',
      otp: order.otp,
      items: order.items,
      raw: order
    }, 'riders');
    res.json({ success: true, order });
  },

  getOrders: async (req, res) => {
    const { userId } = req.query;
    const { rows } = userId
      ? await query('SELECT * FROM food_orders WHERE user_id = $1 ORDER BY created_at DESC', [userId])
      : await query('SELECT * FROM food_orders ORDER BY created_at DESC LIMIT 100');
    res.json({ success: true, orders: rows });
  },

  getOrderById: async (req, res) => {
    const { rows } = await query('SELECT * FROM food_orders WHERE id = $1 LIMIT 1', [req.params.id]);
    if (!rows[0]) return res.status(404).json({ success: false, message: 'Order not found' });
    res.json({ success: true, order: rows[0] });
  },

  updateOrderStatus: async (req, res) => {
    const { rows } = await query(
      'UPDATE food_orders SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING *',
      [req.body.status, req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ success: false, message: 'Order not found' });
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
    const { partnerId = 'ptn_ramesh', amount = 500, bank = 'HDFC Bank' } = req.body;
    const { rows } = await query(
      `INSERT INTO payouts (id, partner_id, partner_name, type, amount, bank_account, status)
       VALUES ($1,$2,'Ramesh K','rider',$3,$4,'pending') RETURNING *`,
      [`pay_${uuidv4().slice(0, 8)}`, partnerId, amount, bank]
    );
    res.json({ success: true, payout: rows[0], message: 'Withdrawal request submitted' });
  }
};

// --- ADMIN CONTROLLERS ---
export const adminController = {
  getDashboardStats: async (req, res) => {
    const [usersRes, partnersRes, ridesRes, parcelsRes, foodRes, restRes, ticketsRes] = await Promise.all([
      query('SELECT COUNT(*)::int AS c FROM users'),
      query("SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE is_online = TRUE)::int AS online FROM partners"),
      query('SELECT COUNT(*)::int AS c, COALESCE(SUM(fare),0)::numeric AS rev FROM rides'),
      query('SELECT COUNT(*)::int AS c, COALESCE(SUM(fare),0)::numeric AS rev FROM parcels'),
      query('SELECT COUNT(*)::int AS c, COALESCE(SUM(total),0)::numeric AS rev FROM food_orders'),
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
    const { status } = req.body;
    const { rows } = await query('UPDATE partners SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING *', [status, id]);
    if (!rows[0]) return res.status(404).json({ success: false, message: 'Partner not found' });
    res.json({ success: true, partner: rows[0] });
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
    const { rows } = await query(
      'UPDATE payouts SET status = $1, processed_at = NOW(), updated_at = NOW() WHERE id = $2 RETURNING *',
      [req.body.status, req.params.id]
    );
    res.json({ success: true, payout: rows[0] });
  },

  broadcastNotification: async (req, res) => {
    const { title, message, targetRole = 'all' } = req.body;
    const { rows } = await query(
      `INSERT INTO notifications (id, title, message, target_role)
       VALUES ($1,$2,$3,$4) RETURNING *`,
      [`ntf_${uuidv4().slice(0, 8)}`, title, message, targetRole]
    );
    res.json({ success: true, notification: rows[0] });
  }
};

// --- WALLET CONTROLLERS ---
export const walletController = {
  getBalance: async (req, res) => {
    const userId = req.query.userId || 'usr_srilatha';
    const [userRes, txRes] = await Promise.all([
      query('SELECT wallet_balance FROM users WHERE id = $1 LIMIT 1', [userId]),
      query('SELECT * FROM transactions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50', [userId])
    ]);
    res.json({
      success: true,
      balance: userRes.rows[0] ? Number(userRes.rows[0].wallet_balance) : 850,
      transactions: txRes.rows
    });
  },

  addMoney: async (req, res) => {
    const { userId = 'usr_srilatha', amount = 500 } = req.body;
    const amt = Number(amount);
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
    const { rows } = await query('SELECT * FROM coupons WHERE active = TRUE');
    res.json({ success: true, coupons: rows });
  },

  submitTicket: async (req, res) => {
    const { userId = 'usr_srilatha', userName = 'Sri Latha', category = 'General', subject, message, orderId } = req.body;
    const { rows } = await query(
      `INSERT INTO support_tickets (id, user_id, user_name, category, order_id, subject, message, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'open') RETURNING *`,
      [`tkt_${uuidv4().slice(0, 8)}`, userId, userName, category, orderId || null, subject, message]
    );
    res.json({ success: true, ticket: rows[0] });
  }
};
