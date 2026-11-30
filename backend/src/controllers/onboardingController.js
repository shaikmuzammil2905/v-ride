import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { query, withTransaction } from '../config/db.js';

export const onboardingController = {
  // POST /api/onboarding/restaurant
  submitRestaurant: async (req, res) => {
    try {
      const body = req.body || {};
      if (!body.ownerName || !body.mobile || !body.email || !body.restaurantName || !body.address) {
        return res.status(400).json({
          success: false,
          message: 'Owner name, mobile, email, restaurant name, and address are required.'
        });
      }
      if (!body.termsAccepted) {
        return res.status(400).json({
          success: false,
          message: 'Please accept the Terms & Conditions and commission agreement.'
        });
      }

      const restId = 'RST_' + uuidv4().slice(0, 6).toUpperCase();
      const appId = 'APP_RST_' + uuidv4().slice(0, 6).toUpperCase();
      const cleanEmail = String(body.email).trim().toLowerCase();
      const cuisinesArr = Array.isArray(body.cuisines)
        ? body.cuisines
        : String(body.cuisines || 'Multi Cuisine').split(',').map((s) => s.trim()).filter(Boolean);
      const cuisineStr = cuisinesArr.join(', ');
      const area = body.area || body.address.split(',')[0] || 'Hyderabad';
      const operatingHours = `${body.openTime || '10:00 AM'} - ${body.closeTime || '11:00 PM'}`;
      const prepTime = `${body.prepTime || '20'} Minutes`;
      const documents = {
        fssai: body.fssaiNumber || 'Pending',
        pan: body.panNumber || 'Pending',
        gst: body.gstNumber || 'N/A',
        ownerIdProof: body.ownerIdProof || 'Submitted',
        bankProof: body.bankProofName || 'Cancelled Cheque Uploaded'
      };
      const docs = [
        `FSSAI: ${body.fssaiNumber || 'Submitted'}`,
        `PAN: ${body.panNumber || 'Submitted'}`,
        body.gstNumber ? `GST: ${body.gstNumber}` : 'GST: N/A',
        `Bank: ${body.bankName || 'Submitted'} (${body.ifscCode || ''})`
      ];
      const bankDetails = {
        accountHolder: body.accountHolder || body.ownerName,
        bankName: body.bankName || '',
        accountNumberMasked: body.accountNumber ? '••••' + String(body.accountNumber).slice(-4) : '',
        ifscCode: body.ifscCode || ''
      };
      const appliedOn = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
      const gps = body.gps || { lat: 17.4948, lng: 78.3578 };

      const restaurantRecord = await withTransaction(async (client) => {
        const { rows } = await client.query(
          `INSERT INTO restaurants
            (id, application_id, name, owner, phone, email, restaurant_type, cuisine, cuisines, address, area, city, gps, operating_hours, prep_time, documents, docs, bank_details, is_open, rating, applied_on, status)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11,$12,$13::jsonb,$14,$15,$16::jsonb,$17::jsonb,$18::jsonb,FALSE,4.5,$19,'pending')
           RETURNING *`,
          [
            restId, appId, body.restaurantName, body.ownerName, body.mobile, cleanEmail,
            body.restaurantType || 'Both', cuisineStr, JSON.stringify(cuisinesArr),
            body.address, area, body.city || 'Hyderabad', JSON.stringify(gps),
            operatingHours, prepTime, JSON.stringify(documents), JSON.stringify(docs),
            JSON.stringify(bankDetails), appliedOn
          ]
        );

        await client.query(
          `INSERT INTO onboarding_applications (id, target_id, type, name, owner, phone, email, status, payload)
           VALUES ($1,$2,'restaurant',$3,$4,$5,$6,'pending',$7::jsonb)`,
          [appId, restId, body.restaurantName, body.ownerName, body.mobile, cleanEmail, JSON.stringify({ ...rows[0], docs, bankDetails, appliedOn })]
        );

        const { rows: existingAuth } = await client.query(
          'SELECT id FROM auth_accounts WHERE LOWER(email) = $1 LIMIT 1',
          [cleanEmail]
        );
        if (existingAuth.length === 0) {
          await client.query(
            `INSERT INTO auth_accounts (id, profile_id, restaurant_id, name, username, email, phone, role, password_hash, active, status)
             VALUES ($1,$2,$3,$4,$5,$6,$7,'vendor',$8,FALSE,'pending')`,
            [
              'auth_' + uuidv4().slice(0, 8), restId, restId, body.restaurantName,
              cleanEmail.split('@')[0], cleanEmail, body.mobile,
              bcrypt.hashSync(String(body.password || 'Vendor@2026'), 10)
            ]
          );
        }

        return rows[0];
      });

      return res.status(201).json({
        success: true,
        message: 'Restaurant onboarding application submitted for Admin approval.',
        applicationId: appId,
        data: { ...restaurantRecord, docs, bankDetails, appliedOn }
      });
    } catch (err) {
      console.error('Submit restaurant onboarding error:', err);
      return res.status(500).json({ success: false, message: 'Failed to submit restaurant application.' });
    }
  },

  // POST /api/onboarding/rider
  submitRider: async (req, res) => {
    try {
      const body = req.body || {};
      if (!body.fullName || !body.mobile || !body.email || !body.vehicleNumber) {
        return res.status(400).json({
          success: false,
          message: 'Full name, mobile, email, and vehicle registration number are required.'
        });
      }
      if (!body.termsAccepted) {
        return res.status(400).json({
          success: false,
          message: 'Please accept the Terms & Conditions to submit your rider application.'
        });
      }

      const riderId = 'RDR_' + uuidv4().slice(0, 6).toUpperCase();
      const appId = 'APP_RDR_' + uuidv4().slice(0, 6).toUpperCase();
      const cleanEmail = String(body.email).trim().toLowerCase();
      const services = Array.isArray(body.services) && body.services.length > 0
        ? body.services
        : ['Food Delivery', 'Parcel Delivery', 'Customer Pick & Drop'];
      const documents = {
        idProof: body.idProofNumber || 'Submitted',
        pan: body.panNumber || 'Submitted',
        drivingLicense: body.drivingLicenseNumber || 'Submitted',
        vehicleRC: body.rcNumber || body.vehicleNumber,
        insurance: body.insuranceNumber || 'Submitted',
        bankProof: body.bankProofName || 'Uploaded'
      };
      const bankDetails = {
        accountHolder: body.accountHolder || body.fullName,
        bankName: body.bankName || '',
        accountNumberMasked: body.accountNumber ? '••••' + String(body.accountNumber).slice(-4) : '',
        ifscCode: body.ifscCode || ''
      };
      const gps = body.gps || { lat: 17.4948, lng: 78.3578 };
      const vehicleTypeLower = String(body.vehicleType || 'bike').toLowerCase();
      const appliedOn = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

      const riderRecord = await withTransaction(async (client) => {
        const { rows } = await client.query(
          `INSERT INTO partners
            (id, application_id, name, phone, email, dob, address, emergency_contact, city, vehicle_type, vehicle_model, vehicle_number, services, preferred_location, availability, gps, documents, bank_details, is_online, status)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14,$15,$16::jsonb,$17::jsonb,$18::jsonb,FALSE,'pending')
           RETURNING *`,
          [
            riderId, appId, body.fullName, body.mobile, cleanEmail,
            body.dob || '', body.address || '', body.emergencyContact || '',
            body.city || 'Hyderabad', vehicleTypeLower, body.vehicleModel || '',
            body.vehicleNumber, JSON.stringify(services),
            body.preferredLocation || 'Miyapur, Hyderabad', body.availability || 'Full-time',
            JSON.stringify(gps), JSON.stringify(documents), JSON.stringify(bankDetails)
          ]
        );

        await client.query(
          `INSERT INTO onboarding_applications (id, target_id, type, name, phone, email, status, payload)
           VALUES ($1,$2,'rider',$3,$4,$5,'pending',$6::jsonb)`,
          [appId, riderId, body.fullName, body.mobile, cleanEmail, JSON.stringify({ ...rows[0], vehicle: body.vehicleType || 'Bike', vehicleNo: body.vehicleNumber, services, appliedOn })]
        );

        const { rows: existingAuth } = await client.query(
          'SELECT id FROM auth_accounts WHERE LOWER(email) = $1 LIMIT 1',
          [cleanEmail]
        );
        if (existingAuth.length === 0) {
          await client.query(
            `INSERT INTO auth_accounts (id, profile_id, name, username, email, phone, role, vehicle_type, password_hash, active, status)
             VALUES ($1,$2,$3,$4,$5,$6,'rider',$7,$8,FALSE,'pending')`,
            [
              'auth_' + uuidv4().slice(0, 8), riderId, body.fullName,
              cleanEmail.split('@')[0], cleanEmail, body.mobile, vehicleTypeLower,
              bcrypt.hashSync(String(body.password || 'Partner@2026'), 10)
            ]
          );
        }

        return rows[0];
      });

      return res.status(201).json({
        success: true,
        message: 'Rider onboarding application submitted for Admin verification.',
        applicationId: appId,
        data: { ...riderRecord, vehicle: body.vehicleType || 'Bike', vehicleNo: body.vehicleNumber, services, appliedOn }
      });
    } catch (err) {
      console.error('Submit rider onboarding error:', err);
      return res.status(500).json({ success: false, message: 'Failed to submit rider application.' });
    }
  },

  // GET /api/onboarding/status?identifier=...
  trackStatus: async (req, res) => {
    try {
      const q = String(req.query.identifier || '').trim().toLowerCase();
      if (!q) return res.status(400).json({ success: false, message: 'Application ID, email, or mobile is required.' });

      const digits = q.replace(/\D/g, '');
      const { rows } = await query(
        `SELECT * FROM onboarding_applications
         WHERE LOWER(id) = $1
            OR LOWER(target_id) = $1
            OR LOWER(email) = $1
            OR ($2 <> '' AND RIGHT(REGEXP_REPLACE(COALESCE(phone,''), '\D', '', 'g'), 10) = RIGHT($2, 10))
         ORDER BY created_at DESC LIMIT 1`,
        [q, digits]
      );

      if (!rows[0]) {
        return res.status(404).json({ success: false, message: 'No onboarding application found.' });
      }
      return res.json({ success: true, data: { ...rows[0].payload, ...rows[0], applicationId: rows[0].id } });
    } catch (err) {
      console.error('Track onboarding status error:', err);
      return res.status(500).json({ success: false, message: 'Failed to fetch application status.' });
    }
  },

  // GET /api/admin/onboarding
  listAllForAdmin: async (req, res) => {
    try {
      const { rows } = await query('SELECT * FROM onboarding_applications ORDER BY created_at DESC');
      const normalize = (r) => ({ ...(r.payload || {}), id: r.target_id, applicationId: r.id, status: r.status, remarks: r.remarks });
      return res.json({
        success: true,
        data: {
          restaurants: rows.filter((a) => a.type === 'restaurant').map(normalize),
          riders: rows.filter((a) => a.type === 'rider').map(normalize)
        }
      });
    } catch (err) {
      console.error('Admin onboarding list error:', err);
      return res.status(500).json({ success: false, message: 'Failed to load onboarding applications.' });
    }
  },

  // PUT /api/admin/onboarding/:type/:id/decision
  decideApplication: async (req, res) => {
    try {
      const { type, id } = req.params;
      const { decision, remarks = '' } = req.body;
      if (!['approved', 'rejected'].includes(decision)) {
        return res.status(400).json({ success: false, message: 'Invalid decision' });
      }

      const table = type === 'restaurant' ? 'restaurants' : 'partners';
      await withTransaction(async (client) => {
        await client.query(`UPDATE ${table} SET status = $1, remarks = $2, updated_at = NOW() WHERE id = $3`, [decision, remarks, id]);
        await client.query(
          'UPDATE onboarding_applications SET status = $1, remarks = $2, updated_at = NOW() WHERE target_id = $3 OR id = $3',
          [decision, remarks, id]
        );
        await client.query(
          'UPDATE auth_accounts SET active = $1, status = $2, updated_at = NOW() WHERE profile_id = $3',
          [decision === 'approved', decision, id]
        );
        await client.query(
          `INSERT INTO audit_logs (id, admin_name, action, module, related_record)
           VALUES ($1,$2,$3,$4,$5)`,
          [
            'aud_' + uuidv4().slice(0, 8),
            req.authUser?.name || 'Admin',
            `${decision === 'approved' ? 'Approved' : 'Rejected'} ${type} onboarding`,
            type === 'restaurant' ? 'Restaurants' : 'Riders',
            id
          ]
        );
      });

      return res.json({ success: true, id, status: decision, remarks });
    } catch (err) {
      console.error('Onboarding decision error:', err);
      return res.status(500).json({ success: false, message: 'Failed to update application decision.' });
    }
  }
};
