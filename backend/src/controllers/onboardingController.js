import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { query, withTransaction } from '../config/db.js';
import { readS3Store, writeS3Store } from '../config/s3Store.js';
import { getActiveBoundary, validateRiderOnboardingZones } from '../services/boundaryService.js';

const normalizePhone10 = (v) => String(v || '').replace(/\D/g, '').slice(-10);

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
      if (!body.password || String(body.password).length < 6) {
        return res.status(400).json({
          success: false,
          message: 'Password must be at least 6 characters.'
        });
      }
      if (!body.termsAccepted) {
        return res.status(400).json({
          success: false,
          message: 'Please accept the Terms & Conditions and commission agreement.'
        });
      }

      const cleanEmail = String(body.email).trim().toLowerCase();
      const phone10 = normalizePhone10(body.mobile);
      if (phone10.length !== 10) {
        return res.status(400).json({ success: false, message: 'Please enter a valid 10-digit mobile number.' });
      }

      const restId = 'RST_' + uuidv4().slice(0, 6).toUpperCase();
      const appId = body.draftApplicationId && String(body.draftApplicationId).startsWith('APP_RST_')
        ? String(body.draftApplicationId)
        : 'APP_RST_' + uuidv4().slice(0, 6).toUpperCase();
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
        uploadedDocuments: body.uploadedDocuments || {}
      };
      const docs = [
        `FSSAI: ${body.fssaiNumber || 'Submitted'}`,
        `PAN: ${body.panNumber || 'Submitted'}`,
        body.gstNumber ? `GST: ${body.gstNumber}` : 'GST: N/A',
        `Owner ID: ${body.ownerIdProof || 'Submitted'}`,
        `Bank: ${body.bankName || 'Submitted'} (${body.ifscCode || ''})`
      ];
      const bankDetails = {
        accountHolder: body.accountHolder || body.ownerName,
        bankName: body.bankName || '',
        accountNumber: body.accountNumber ? String(body.accountNumber).trim() : '',
        accountNumberMasked: body.accountNumber ? '••••' + String(body.accountNumber).slice(-4) : '',
        ifscCode: body.ifscCode || ''
      };
      const appliedOn = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
      const gps = body.gps || { lat: 17.4948, lng: 78.3578 };
      const initialHistory = [
        {
          status: 'pending',
          action: 'Application Submitted',
          actor: body.ownerName,
          remarks: 'Submitted via V RIDE Partner Onboarding',
          timestamp: new Date().toISOString()
        }
      ];
      const passwordHash = bcrypt.hashSync(String(body.password), 10);

      if (req.dbReady) {
        const { rows: dupAuth } = await query(
          `SELECT id FROM auth_accounts
           WHERE LOWER(email) = $1
              OR RIGHT(REGEXP_REPLACE(COALESCE(phone,''), '\\D', '', 'g'), 10) = $2
           LIMIT 1`,
          [cleanEmail, phone10]
        );
        if (dupAuth.length > 0) {
          return res.status(409).json({
            success: false,
            message: 'An account with this email or mobile number is already registered.'
          });
        }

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

          const payloadObj = {
            ...rows[0],
            type: 'restaurant',
            restaurantType: body.restaurantType || 'Both',
            operatingHours,
            prepTime,
            documents,
            docs,
            bankDetails,
            appliedOn,
            gps
          };

          await client.query(
            `INSERT INTO onboarding_applications (id, target_id, type, name, owner, phone, email, status, verification_history, payload)
             VALUES ($1,$2,'restaurant',$3,$4,$5,$6,'pending',$7::jsonb,$8::jsonb)`,
            [appId, restId, body.restaurantName, body.ownerName, body.mobile, cleanEmail, JSON.stringify(initialHistory), JSON.stringify(payloadObj)]
          );

          await client.query(
            `INSERT INTO auth_accounts (id, profile_id, restaurant_id, name, username, email, phone, role, password_hash, active, status)
             VALUES ($1,$2,$3,$4,$5,$6,$7,'vendor',$8,FALSE,'pending')`,
            [
              'auth_' + uuidv4().slice(0, 8), restId, restId, body.restaurantName,
              cleanEmail.split('@')[0], cleanEmail, body.mobile, passwordHash
            ]
          );

          await client.query(
            `INSERT INTO notifications (id, title, message, target_role)
             VALUES ($1, $2, $3, 'admin')`,
            [
              'ntf_' + uuidv4().slice(0, 8),
              'New Restaurant Application',
              `${body.restaurantName} (${appId}) submitted by ${body.ownerName} for verification.`
            ]
          );

          return payloadObj;
        });

        return res.status(201).json({
          success: true,
          message: 'Your restaurant registration has been submitted successfully. Your application is awaiting admin approval.',
          applicationId: appId,
          data: restaurantRecord
        });
      }

      // Cloud S3 Store fallback when PostgreSQL RDS is not connected
      const store = await readS3Store();
      const dup = store.authAccounts.find(
        (a) => a.email?.toLowerCase() === cleanEmail || normalizePhone10(a.phone) === phone10
      );
      if (dup) {
        return res.status(409).json({
          success: false,
          message: 'An account with this email or mobile number is already registered.'
        });
      }

      const appRecord = {
        id: restId,
        targetId: restId,
        applicationId: appId,
        type: 'restaurant',
        name: body.restaurantName,
        owner: body.ownerName,
        phone: body.mobile,
        email: cleanEmail,
        restaurantType: body.restaurantType || 'Both',
        cuisine: cuisineStr,
        cuisines: cuisinesArr,
        address: body.address,
        area,
        city: body.city || 'Hyderabad',
        gps,
        operatingHours,
        prepTime,
        documents,
        docs,
        bankDetails,
        appliedOn,
        status: 'pending',
        remarks: '',
        verificationHistory: initialHistory,
        createdAt: new Date().toISOString()
      };

      store.onboardingApplications.unshift(appRecord);
      store.authAccounts.unshift({
        id: 'auth_' + uuidv4().slice(0, 8),
        profile_id: restId,
        restaurant_id: restId,
        name: body.restaurantName,
        username: cleanEmail.split('@')[0],
        email: cleanEmail,
        alt_emails: [],
        phone: body.mobile,
        alt_phones: [],
        role: 'vendor',
        city: body.city || 'Hyderabad',
        password_hash: passwordHash,
        active: false,
        status: 'pending'
      });
      store.notifications.unshift({
        id: 'ntf_' + uuidv4().slice(0, 8),
        title: 'New Restaurant Application',
        message: `${body.restaurantName} (${appId}) submitted by ${body.ownerName} for verification.`,
        target_role: 'admin',
        createdAt: new Date().toISOString()
      });
      await writeS3Store(store);

      return res.status(201).json({
        success: true,
        message: 'Your restaurant registration has been submitted successfully. Your application is awaiting admin approval.',
        applicationId: appId,
        data: appRecord
      });
    } catch (err) {
      const errorId = 'ERR_' + uuidv4().slice(0, 8).toUpperCase();
      console.error(`[${errorId}]`, {
        endpoint: '/api/onboarding/restaurant',
        operation: 'submit_restaurant_onboarding',
        category: 'database_insert',
        status: 500,
        detail: err.message
      });
      return res.status(500).json({
        success: false,
        errorId,
        message: 'Unable to submit your application right now. Please try again.'
      });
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
      if (!body.password || String(body.password).length < 6) {
        return res.status(400).json({
          success: false,
          message: 'Password must be at least 6 characters.'
        });
      }
      if (!body.termsAccepted) {
        return res.status(400).json({
          success: false,
          message: 'Please accept the Terms & Conditions to submit your rider application.'
        });
      }

      const cleanEmail = String(body.email).trim().toLowerCase();
      const phone10 = normalizePhone10(body.mobile);
      if (phone10.length !== 10) {
        return res.status(400).json({ success: false, message: 'Please enter a valid 10-digit mobile number.' });
      }

      const riderId = 'RDR_' + uuidv4().slice(0, 6).toUpperCase();
      const appId = body.draftApplicationId && String(body.draftApplicationId).startsWith('APP_RDR_')
        ? String(body.draftApplicationId)
        : 'APP_RDR_' + uuidv4().slice(0, 6).toUpperCase();
      const services = Array.isArray(body.services) && body.services.length > 0
        ? body.services
        : ['Food Delivery', 'Parcel Delivery', 'Customer Pick & Drop'];
      const documents = {
        idProof: body.idProofNumber || 'Submitted',
        pan: body.panNumber || 'Submitted',
        drivingLicense: body.drivingLicenseNumber || 'Submitted',
        vehicleRC: body.rcNumber || body.vehicleNumber,
        insurance: body.insuranceNumber || 'Submitted',
        uploadedDocuments: body.uploadedDocuments || {}
      };
      const docs = [
        `Driving Licence: ${body.drivingLicenseNumber || 'Submitted'}`,
        `Vehicle RC: ${body.rcNumber || body.vehicleNumber}`,
        `Insurance: ${body.insuranceNumber || 'Submitted'}`,
        `ID Proof: ${body.idProofNumber || 'Submitted'}`,
        `PAN: ${body.panNumber || 'Submitted'}`
      ];
      const bankDetails = {
        accountHolder: body.accountHolder || body.fullName,
        bankName: body.bankName || '',
        accountNumber: body.accountNumber ? String(body.accountNumber).trim() : '',
        accountNumberMasked: body.accountNumber ? '••••' + String(body.accountNumber).slice(-4) : '',
        ifscCode: body.ifscCode || ''
      };
      const gps = body.gps || { lat: 17.4948, lng: 78.3578 };
      const vehicleTypeLower = String(body.vehicleType || 'bike').toLowerCase();
      const appliedOn = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
      const initialHistory = [
        {
          status: 'pending',
          action: 'Application Submitted',
          actor: body.fullName,
          remarks: 'Submitted via V RIDE Rider Onboarding',
          timestamp: new Date().toISOString()
        }
      ];
      const passwordHash = bcrypt.hashSync(String(body.password), 10);

      if (req.dbReady) {
        const { rows: dupAuth } = await query(
          `SELECT id FROM auth_accounts
           WHERE LOWER(email) = $1
              OR RIGHT(REGEXP_REPLACE(COALESCE(phone,''), '\\D', '', 'g'), 10) = $2
           LIMIT 1`,
          [cleanEmail, phone10]
        );
        if (dupAuth.length > 0) {
          return res.status(409).json({
            success: false,
            message: 'An account with this email or mobile number is already registered.'
          });
        }

        const cleanZones = Array.isArray(body.serviceZones)
          ? [...new Set(body.serviceZones.map((z) => String(z || '').trim()).filter(Boolean))]
          : [];
        const resolvedPreferred = cleanZones.length > 0
          ? cleanZones.join(', ')
          : (body.preferredLocation || 'Miyapur, Hyderabad');
        const resolvedCity = cleanZones[0] || body.city || 'Hyderabad';

        const activeBoundary = await getActiveBoundary();
        const onboardingCheck = validateRiderOnboardingZones(cleanZones, resolvedPreferred, gps, activeBoundary);
        if (!onboardingCheck.allowed) {
          return res.status(400).json({
            success: false,
            message: onboardingCheck.message
          });
        }

        const riderRecord = await withTransaction(async (client) => {
          const { rows } = await client.query(
            `INSERT INTO partners
              (id, application_id, name, phone, email, dob, address, emergency_contact, city, vehicle_type, vehicle_model, vehicle_number, services, preferred_location, availability, gps, documents, bank_details, is_online, status)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14,$15,$16::jsonb,$17::jsonb,$18::jsonb,FALSE,'pending')
             RETURNING *`,
            [
              riderId, appId, body.fullName, body.mobile, cleanEmail,
              body.dob || '', body.address || '', body.emergencyContact || '',
              resolvedCity, vehicleTypeLower, body.vehicleModel || '',
              body.vehicleNumber, JSON.stringify(services),
              resolvedPreferred, body.availability || 'Full-time',
              JSON.stringify(gps), JSON.stringify(documents), JSON.stringify(bankDetails)
            ]
          );

          const payloadObj = {
            ...rows[0],
            type: 'rider',
            vehicle: body.vehicleType || 'Bike',
            vehicleNo: body.vehicleNumber,
            vehicleModel: body.vehicleModel || '',
            services,
            docs,
            documents,
            bankDetails,
            appliedOn,
            gps
          };

          await client.query(
            `INSERT INTO onboarding_applications (id, target_id, type, name, phone, email, status, verification_history, payload)
             VALUES ($1,$2,'rider',$3,$4,$5,'pending',$6::jsonb,$7::jsonb)`,
            [appId, riderId, body.fullName, body.mobile, cleanEmail, JSON.stringify(initialHistory), JSON.stringify(payloadObj)]
          );

          await client.query(
            `INSERT INTO auth_accounts (id, profile_id, name, username, email, phone, role, vehicle_type, password_hash, active, status)
             VALUES ($1,$2,$3,$4,$5,$6,'rider',$7,$8,FALSE,'pending')`,
            [
              'auth_' + uuidv4().slice(0, 8), riderId, body.fullName,
              cleanEmail.split('@')[0], cleanEmail, body.mobile, vehicleTypeLower, passwordHash
            ]
          );

          await client.query(
            `INSERT INTO notifications (id, title, message, target_role)
             VALUES ($1, $2, $3, 'admin')`,
            [
              'ntf_' + uuidv4().slice(0, 8),
              'New Rider Application',
              `${body.fullName} (${appId} · ${body.vehicleType || 'Bike'}) submitted for verification.`
            ]
          );

          return payloadObj;
        });

        return res.status(201).json({
          success: true,
          message: 'Your rider registration has been submitted successfully. Your application is awaiting admin verification.',
          applicationId: appId,
          data: riderRecord
        });
      }

      // Cloud S3 Store fallback when PostgreSQL RDS is not connected
      const store = await readS3Store();
      const dup = store.authAccounts.find(
        (a) => a.email?.toLowerCase() === cleanEmail || normalizePhone10(a.phone) === phone10
      );
      if (dup) {
        return res.status(409).json({
          success: false,
          message: 'An account with this email or mobile number is already registered.'
        });
      }

      const appRecord = {
        id: riderId,
        targetId: riderId,
        applicationId: appId,
        type: 'rider',
        name: body.fullName,
        phone: body.mobile,
        email: cleanEmail,
        dob: body.dob || '',
        address: body.address || '',
        emergencyContact: body.emergencyContact || '',
        city: body.city || 'Hyderabad',
        vehicle: body.vehicleType || 'Bike',
        vehicleType: vehicleTypeLower,
        vehicleNo: body.vehicleNumber,
        vehicleModel: body.vehicleModel || '',
        services,
        preferredLocation: body.preferredLocation || 'Miyapur, Hyderabad',
        availability: body.availability || 'Full-time',
        gps,
        documents,
        docs,
        bankDetails,
        appliedOn,
        status: 'pending',
        remarks: '',
        verificationHistory: initialHistory,
        createdAt: new Date().toISOString()
      };

      store.onboardingApplications.unshift(appRecord);
      store.authAccounts.unshift({
        id: 'auth_' + uuidv4().slice(0, 8),
        profile_id: riderId,
        name: body.fullName,
        username: cleanEmail.split('@')[0],
        email: cleanEmail,
        alt_emails: [],
        phone: body.mobile,
        alt_phones: [],
        role: 'rider',
        city: body.city || 'Hyderabad',
        vehicle_type: vehicleTypeLower,
        password_hash: passwordHash,
        active: false,
        status: 'pending'
      });
      store.notifications.unshift({
        id: 'ntf_' + uuidv4().slice(0, 8),
        title: 'New Rider Application',
        message: `${body.fullName} (${appId} · ${body.vehicleType || 'Bike'}) submitted for verification.`,
        target_role: 'admin',
        createdAt: new Date().toISOString()
      });
      await writeS3Store(store);

      return res.status(201).json({
        success: true,
        message: 'Your rider registration has been submitted successfully. Your application is awaiting admin verification.',
        applicationId: appId,
        data: appRecord
      });
    } catch (err) {
      const errorId = 'ERR_' + uuidv4().slice(0, 8).toUpperCase();
      console.error(`[${errorId}]`, {
        endpoint: '/api/onboarding/rider',
        operation: 'submit_rider_onboarding',
        category: 'database_insert',
        status: 500,
        detail: err.message
      });
      return res.status(500).json({
        success: false,
        errorId,
        message: 'Unable to submit your application right now. Please try again.'
      });
    }
  },

  // GET /api/onboarding/status?identifier=...
  trackStatus: async (req, res) => {
    try {
      const q = String(req.query.identifier || '').trim().toLowerCase();
      if (!q) return res.status(400).json({ success: false, message: 'Application ID, email, or mobile is required.' });
      const digits = q.replace(/\D/g, '');

      if (req.dbReady) {
        const { rows } = await query(
          `SELECT * FROM onboarding_applications
           WHERE LOWER(id) = $1
              OR LOWER(target_id) = $1
              OR LOWER(email) = $1
              OR ($2 <> '' AND RIGHT(REGEXP_REPLACE(COALESCE(phone,''), '\\D', '', 'g'), 10) = RIGHT($2, 10))
           ORDER BY created_at DESC LIMIT 1`,
          [q, digits]
        );
        if (!rows[0]) {
          return res.status(404).json({ success: false, message: 'No onboarding application found.' });
        }
        const r = rows[0];
        const safeHistory = (Array.isArray(r.verification_history) ? r.verification_history : []).map((h) => ({
          status: h.status,
          action: h.action,
          remarks: h.remarks || '',
          timestamp: h.timestamp
        }));
        return res.json({
          success: true,
          data: {
            id: r.target_id,
            applicationId: r.id,
            type: r.type,
            name: r.name,
            appliedOn: r.payload?.appliedOn || (r.created_at ? new Date(r.created_at).toLocaleDateString('en-IN') : ''),
            status: r.status,
            remarks: r.remarks || '',
            verificationHistory: safeHistory,
            createdAt: r.created_at,
            updatedAt: r.updated_at
          }
        });
      }

      const store = await readS3Store();
      const match = store.onboardingApplications.find(
        (a) =>
          a.applicationId?.toLowerCase() === q ||
          a.id?.toLowerCase() === q ||
          a.email?.toLowerCase() === q ||
          (digits && normalizePhone10(a.phone) === digits.slice(-10))
      );
      if (!match) {
        return res.status(404).json({ success: false, message: 'No onboarding application found.' });
      }
      const safeHistory = (Array.isArray(match.verificationHistory) ? match.verificationHistory : []).map((h) => ({
        status: h.status,
        action: h.action,
        remarks: h.remarks || '',
        timestamp: h.timestamp
      }));
      return res.json({
        success: true,
        data: {
          id: match.id,
          applicationId: match.applicationId,
          type: match.type,
          name: match.name,
          appliedOn: match.appliedOn || '',
          status: match.status,
          remarks: match.remarks || '',
          verificationHistory: safeHistory,
          createdAt: match.createdAt,
          updatedAt: match.updatedAt
        }
      });
    } catch (err) {
      console.error('Track onboarding status error:', err);
      return res.status(500).json({ success: false, message: 'Failed to fetch application status.' });
    }
  },

  // GET /api/admin/onboarding
  listAllForAdmin: async (req, res) => {
    try {
      if (req.dbReady) {
        const { rows } = await query('SELECT * FROM onboarding_applications ORDER BY created_at DESC');
        const normalize = (r) => ({
          ...(r.payload || {}),
          id: r.target_id,
          applicationId: r.id,
          type: r.type,
          name: r.name,
          owner: r.owner,
          phone: r.phone,
          email: r.email,
          status: r.status,
          remarks: r.remarks || '',
          adminId: r.admin_id || '',
          verificationHistory: r.verification_history || [],
          createdAt: r.created_at,
          updatedAt: r.updated_at
        });
        const all = rows.map(normalize);
        return res.json({
          success: true,
          data: {
            all,
            restaurants: all.filter((a) => a.type === 'restaurant'),
            riders: all.filter((a) => a.type === 'rider')
          }
        });
      }

      const store = await readS3Store();
      const all = store.onboardingApplications || [];
      return res.json({
        success: true,
        data: {
          all,
          restaurants: all.filter((a) => a.type === 'restaurant'),
          riders: all.filter((a) => a.type === 'rider')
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
      const normalizedDecision = decision === 'rejected' ? 'declined' : decision;

      if (!['pending', 'under_review', 'approved', 'declined'].includes(normalizedDecision)) {
        return res.status(400).json({ success: false, message: 'Invalid decision. Must be pending, under_review, approved, or declined.' });
      }
      if (normalizedDecision === 'declined' && !String(remarks).trim()) {
        return res.status(400).json({ success: false, message: 'A rejection reason is mandatory when declining an application.' });
      }

      const table = type === 'restaurant' ? 'restaurants' : 'partners';
      const adminId = req.authUser?.id || 'adm_super';
      const adminName = req.authUser?.name || 'Admin';

      if (req.dbReady) {
        const updatedHistory = await withTransaction(async (client) => {
          const { rows: appRows } = await client.query(
            'SELECT * FROM onboarding_applications WHERE target_id = $1 OR id = $1 LIMIT 1',
            [id]
          );
          const app = appRows[0];
          const prevHistory = Array.isArray(app?.verification_history) ? app.verification_history : [];
          const nextHistory = [
            {
              status: normalizedDecision,
              action:
                normalizedDecision === 'approved'
                  ? 'Verification Completed & Approved'
                  : normalizedDecision === 'declined'
                    ? 'Application Declined'
                    : normalizedDecision === 'pending'
                      ? 'Marked as Pending Verification'
                      : 'Verification In Progress (Under Review)',
              adminId,
              actor: adminName,
              remarks: String(remarks).trim(),
              timestamp: new Date().toISOString()
            },
            ...prevHistory
          ];

          await client.query(
            `UPDATE ${table} SET status = $1, remarks = $2, updated_at = NOW() WHERE id = $3`,
            [normalizedDecision, String(remarks).trim(), id]
          );
          await client.query(
            `UPDATE onboarding_applications
             SET status = $1, remarks = $2, admin_id = $3, verification_history = $4::jsonb, updated_at = NOW()
             WHERE target_id = $5 OR id = $5`,
            [normalizedDecision, String(remarks).trim(), adminId, JSON.stringify(nextHistory), id]
          );
          await client.query(
            `UPDATE auth_accounts SET active = $1, status = $2, updated_at = NOW() WHERE profile_id = $3`,
            [normalizedDecision === 'approved', normalizedDecision, id]
          );
          if (normalizedDecision === 'approved') {
            await client.query(
              `UPDATE uploaded_documents
               SET verification_status = 'verified',
                   admin_remarks = COALESCE(NULLIF(admin_remarks, ''), 'Verified by Admin'),
                   verified_at = NOW()
               WHERE (owner_id = $1 OR application_id IN (SELECT id FROM onboarding_applications WHERE target_id = $1 OR id = $1))
                 AND verification_status = 'pending'`,
              [id]
            );
          }
          await client.query(
            `INSERT INTO audit_logs (id, admin_name, action, module, related_record)
             VALUES ($1,$2,$3,$4,$5)`,
            [
              'aud_' + uuidv4().slice(0, 8),
              adminName,
              `${normalizedDecision.toUpperCase()} ${type} onboarding${remarks ? ` (${remarks})` : ''}`,
              type === 'restaurant' ? 'Restaurants' : 'Riders',
              id
            ]
          );
          await client.query(
            `INSERT INTO notifications (id, title, message, target_role)
             VALUES ($1,$2,$3,$4)`,
            [
              'ntf_' + uuidv4().slice(0, 8),
              `Application ${normalizedDecision.replace('_', ' ').toUpperCase()}`,
              normalizedDecision === 'approved'
                ? `Congratulations! Your ${type} application (${id}) has been approved.`
                : `Your ${type} application (${id}) status is now ${normalizedDecision}. ${remarks ? 'Reason: ' + remarks : ''}`,
              type === 'restaurant' ? 'vendor' : 'rider'
            ]
          );

          return nextHistory;
        });

        return res.json({
          success: true,
          id,
          status: normalizedDecision,
          remarks: String(remarks).trim(),
          adminId,
          verificationHistory: updatedHistory
        });
      }

      // Cloud S3 Store fallback
      const store = await readS3Store();
      const idx = store.onboardingApplications.findIndex((a) => a.id === id || a.targetId === id || a.applicationId === id);
      if (idx === -1) {
        return res.status(404).json({ success: false, message: 'Application not found.' });
      }
      const prevHist = Array.isArray(store.onboardingApplications[idx].verificationHistory)
        ? store.onboardingApplications[idx].verificationHistory
        : [];
      const nextHist = [
        {
          status: normalizedDecision,
          action:
            normalizedDecision === 'approved'
              ? 'Verification Completed & Approved'
              : normalizedDecision === 'declined'
                ? 'Application Declined'
                : normalizedDecision === 'pending'
                  ? 'Marked as Pending Verification'
                  : 'Verification In Progress (Under Review)',
          adminId,
          actor: adminName,
          remarks: String(remarks).trim(),
          timestamp: new Date().toISOString()
        },
        ...prevHist
      ];
      store.onboardingApplications[idx] = {
        ...store.onboardingApplications[idx],
        status: normalizedDecision,
        remarks: String(remarks).trim(),
        adminId,
        verificationHistory: nextHist,
        updatedAt: new Date().toISOString()
      };

      const targetId = store.onboardingApplications[idx].id;
      store.authAccounts = store.authAccounts.map((acc) =>
        acc.profile_id === targetId || acc.profile_id === id
          ? { ...acc, active: normalizedDecision === 'approved', status: normalizedDecision }
          : acc
      );
      store.auditLogs.unshift({
        id: 'aud_' + uuidv4().slice(0, 8),
        adminName,
        action: `${normalizedDecision.toUpperCase()} ${type} onboarding`,
        module: type === 'restaurant' ? 'Restaurants' : 'Riders',
        relatedRecord: id,
        createdAt: new Date().toISOString()
      });
      await writeS3Store(store);

      return res.json({
        success: true,
        id,
        status: normalizedDecision,
        remarks: String(remarks).trim(),
        adminId,
        verificationHistory: nextHist
      });
    } catch (err) {
      console.error('Onboarding decision error:', err);
      return res.status(500).json({ success: false, message: 'Failed to update application decision.' });
    }
  }
};
