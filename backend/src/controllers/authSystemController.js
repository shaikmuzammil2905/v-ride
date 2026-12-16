import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { query, withTransaction } from '../config/db.js';
import { readS3Store } from '../config/s3Store.js';
import { sendPasswordResetEmail } from '../services/emailService.js';

export const getJwtSecret = () => {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET environment variable must be configured in production.');
  }
  return 'vride_jwt_secure_key_2026_hyderabad';
};

const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';

const normalizePhone = (value) => {
  const digits = String(value || '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
};

const findAccountByIdentifier = async (identifier, dbReady = true) => {
  const raw = String(identifier || '').trim();
  const lower = raw.toLowerCase();
  const phone10 = normalizePhone(raw);

  if (!dbReady) {
    const store = await readS3Store();
    return (
      store.authAccounts.find((acc) => {
        if (acc.email && acc.email.toLowerCase() === lower) return true;
        if (acc.username && acc.username.toLowerCase() === lower) return true;
        if (Array.isArray(acc.alt_emails) && acc.alt_emails.some((e) => e.toLowerCase() === lower)) return true;
        if (phone10.length === 10) {
          if (normalizePhone(acc.phone) === phone10) return true;
          if (Array.isArray(acc.alt_phones) && acc.alt_phones.some((p) => normalizePhone(p) === phone10)) return true;
        }
        return false;
      }) || null
    );
  }

  const { rows } = await query(
    `SELECT * FROM auth_accounts
     WHERE LOWER(email) = $1
        OR LOWER(username) = $1
        OR EXISTS (SELECT 1 FROM jsonb_array_elements_text(alt_emails) e WHERE LOWER(e) = $1)
        OR ($2 <> '' AND LENGTH($2) = 10 AND (
            RIGHT(REGEXP_REPLACE(COALESCE(phone, ''), '\\D', '', 'g'), 10) = $2
            OR EXISTS (
              SELECT 1 FROM jsonb_array_elements_text(alt_phones) p
              WHERE RIGHT(REGEXP_REPLACE(p, '\\D', '', 'g'), 10) = $2
            )
        ))
     LIMIT 1`,
    [lower, phone10]
  );

  return rows[0] || null;
};

const sanitizeAccount = async (account, dbReady = true) => {
  if (!account) return null;

  const base = {
    id: account.profile_id || account.id,
    accountId: account.id,
    profileId: account.profile_id,
    restaurantId: account.restaurant_id,
    name: account.name,
    username: account.username,
    email: account.email,
    phone: account.phone,
    role: account.role,
    city: account.city,
    vehicleType: account.vehicle_type,
    active: account.active,
    status: account.status || (account.active ? 'approved' : 'pending'),
    remarks: ''
  };

  if (!dbReady) {
    if ((account.role === 'rider' || account.role === 'vendor') && account.profile_id) {
      const store = await readS3Store();
      const app = store.onboardingApplications.find((a) => a.id === account.profile_id || a.targetId === account.profile_id);
      if (app) {
        base.applicationId = app.applicationId;
        base.status = app.status || base.status;
        base.remarks = app.remarks || '';
        base.verificationHistory = app.verificationHistory || [];
      }
    }
    return base;
  }

  if ((account.role === 'rider' || account.role === 'vendor') && account.profile_id) {
    const { rows: appRows } = await query(
      'SELECT id, status, remarks, verification_history FROM onboarding_applications WHERE target_id = $1 LIMIT 1',
      [account.profile_id]
    );
    if (appRows[0]) {
      base.applicationId = appRows[0].id;
      base.status = appRows[0].status || base.status;
      base.remarks = appRows[0].remarks || '';
      base.verificationHistory = appRows[0].verification_history || [];
    }
  }

  if (account.role === 'customer' && account.profile_id) {
    const { rows } = await query('SELECT * FROM users WHERE id = $1 LIMIT 1', [account.profile_id]);
    const profile = rows[0];
    if (profile) {
      return {
        ...base,
        id: profile.id,
        name: profile.name,
        phone: profile.phone,
        email: profile.email,
        avatar: profile.avatar || '',
        walletBalance: Number(profile.wallet_balance ?? 0),
        savedAddresses: profile.saved_addresses || []
      };
    }
  }

  if (account.role === 'rider' && account.profile_id) {
    const { rows } = await query('SELECT * FROM partners WHERE id = $1 LIMIT 1', [account.profile_id]);
    const partner = rows[0];
    if (partner) {
      return {
        ...base,
        id: partner.id,
        name: partner.name,
        phone: partner.phone,
        email: partner.email,
        status: partner.status || base.status,
        remarks: partner.remarks || base.remarks,
        vehicleType: partner.vehicle_type || account.vehicle_type || 'bike',
        vehicleModel: partner.vehicle_model || 'Honda Activa 6G',
        vehicleNumber: partner.vehicle_number || 'TS 09 AB 4321',
        walletBalance: Number(partner.wallet_balance ?? 3820)
      };
    }
  }

  if (account.role === 'vendor') {
    const restId = account.restaurant_id || account.profile_id;
    const { rows } = await query('SELECT * FROM restaurants WHERE id = $1 LIMIT 1', [restId]);
    const rest = rows[0];
    if (rest) {
      return {
        ...base,
        id: rest.id,
        restaurantId: rest.id,
        name: rest.name,
        status: rest.status || base.status,
        remarks: rest.remarks || base.remarks
      };
    }
  }

  return base;
};

const issueToken = (account) =>
  jwt.sign(
    {
      accountId: account.id,
      profileId: account.profile_id,
      restaurantId: account.restaurant_id || account.profile_id || null,
      role: account.role,
      email: account.email,
      name: account.name
    },
    getJwtSecret(),
    { expiresIn: JWT_EXPIRES_IN }
  );

const isPortalAllowedForRole = (loginPortal, role) => {
  if (!loginPortal) return true;
  if (loginPortal === 'customer') return role === 'customer';
  if (loginPortal === 'admin') return role === 'admin' || role === 'super_admin';
  if (loginPortal === 'partner') return role === 'rider' || role === 'vendor';
  return false;
};

const logAuthAudit = async (user, action, details) => {
  await query(
    `INSERT INTO audit_logs (id, admin_name, action, module, related_record)
     VALUES ($1, $2, $3, 'Authentication', $4)`,
    ['aud_' + uuidv4().slice(0, 8), user?.name || 'System', action, details || user?.email || user?.phone || user?.id]
  );
};

// =====================================================================
// AUTHENTICATION MIDDLEWARE
// =====================================================================
export const requireAuth = async (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : null;
  if (!token) {
    return res.status(401).json({ success: false, message: 'Authentication required. Please sign in.' });
  }

  try {
    const decoded = jwt.verify(token, getJwtSecret());
    let account = null;
    if (req.dbReady === false) {
      const store = await readS3Store();
      account = store.authAccounts.find((a) => a.id === decoded.accountId) || null;
    } else {
      const { rows } = await query('SELECT * FROM auth_accounts WHERE id = $1 LIMIT 1', [decoded.accountId]);
      account = rows[0];
    }
    if (!account) {
      return res.status(401).json({ success: false, message: 'Session expired or account not found.' });
    }
    req.authAccount = account;
    req.authUser = await sanitizeAccount(account, req.dbReady !== false);
    return next();
  } catch {
    return res.status(401).json({ success: false, message: 'Invalid or expired authentication token.' });
  }
};

export const requireActiveAccount = (req, res, next) => {
  if (!req.authAccount || !req.authUser) {
    return res.status(401).json({ success: false, message: 'Authentication required.' });
  }
  if (req.authAccount.active === false || (req.authUser.status && req.authUser.status !== 'approved')) {
    return res.status(403).json({
      success: false,
      code: 'ACCOUNT_NOT_APPROVED',
      status: req.authUser.status || 'pending',
      remarks: req.authUser.remarks || '',
      message: `Operational access blocked. Account status is "${req.authUser.status || 'pending'}".`
    });
  }
  return next();
};

export const requireRole = (...allowedRoles) => (req, res, next) => {
  if (!req.authAccount) {
    return res.status(401).json({ success: false, message: 'Authentication required.' });
  }
  if (!allowedRoles.includes(req.authAccount.role)) {
    return res.status(403).json({
      success: false,
      message: `Access denied. Role '${req.authAccount.role}' is not authorized for this resource.`
    });
  }
  return next();
};

export const requireSelfOrAdmin = (paramName = 'id') => (req, res, next) => {
  if (!req.authUser) {
    return res.status(401).json({ success: false, message: 'Authentication required.' });
  }
  if (req.authUser.role === 'admin' || req.authUser.role === 'super_admin') {
    return next();
  }
  const targetId = req.params[paramName];
  if (targetId !== req.authUser.id && targetId !== req.authUser.profileId) {
    return res.status(403).json({
      success: false,
      message: 'Access denied. You may only access or modify your own account resource.'
    });
  }
  return next();
};

export const requireVendorAccess = (paramName = 'id') => (req, res, next) => {
  if (!req.authUser) {
    return res.status(401).json({ success: false, message: 'Authentication required.' });
  }
  if (req.authUser.role === 'admin' || req.authUser.role === 'super_admin') {
    return next();
  }
  const vendorRestId = req.authUser.restaurantId || req.authUser.profileId || req.authUser.id;
  if (req.authUser.role !== 'vendor' || req.params[paramName] !== vendorRestId) {
    return res.status(403).json({
      success: false,
      message: 'Access denied. You may only manage your own restaurant resource.'
    });
  }
  return next();
};

// =====================================================================
// AUTH SYSTEM CONTROLLER
// =====================================================================
export const authSystemController = {
  // POST /api/auth/login
  login: async (req, res) => {
    try {
      const { identifier, password, loginPortal } = req.body;

      if (!identifier || !String(identifier).trim()) {
        return res.status(400).json({ success: false, message: 'Email, username, or mobile number is required.' });
      }
      if (!password) {
        return res.status(400).json({ success: false, message: 'Password is required.' });
      }

      const account = await findAccountByIdentifier(identifier, req.dbReady !== false);
      if (!account) {
        return res.status(401).json({ success: false, message: 'No account found with this email, username, or mobile number.' });
      }

      const passwordValid = bcrypt.compareSync(String(password), account.password_hash || '');
      if (!passwordValid) {
        return res.status(401).json({ success: false, message: 'Incorrect password. Please try again or reset your password.' });
      }

      if (loginPortal && !isPortalAllowedForRole(loginPortal, account.role)) {
        const portalLabel =
          loginPortal === 'customer'
            ? 'Customer Login'
            : loginPortal === 'admin'
              ? 'Admin Login'
              : 'V RIDE Partner Login';
        return res.status(403).json({
          success: false,
          message: `This account (${account.role}) cannot sign in through ${portalLabel}. Please use the correct login portal.`
        });
      }

      if (account.status === 'suspended' && account.role !== 'rider' && account.role !== 'vendor') {
        return res.status(403).json({ success: false, message: 'Your account is suspended. Contact V RIDE support.' });
      }

      const token = issueToken(account);
      const user = await sanitizeAccount(account, req.dbReady !== false);
      if (req.dbReady !== false) {
        await logAuthAudit(user, 'User Login', `${account.role} (${user.status}) via ${loginPortal || 'direct'}`);
      }

      return res.json({ success: true, message: 'Login successful', token, user });
    } catch (err) {
      console.error('Login error:', err);
      return res.status(500).json({ success: false, message: 'Authentication server error.' });
    }
  },

  // POST /api/auth/register
  register: async (req, res) => {
    try {
      if (req.dbReady === false) {
        return res.status(503).json({ success: false, code: 'DATABASE_UNAVAILABLE', message: 'Database unavailable. Registration requires an active database connection.' });
      }
      const { name, email, phone, password } = req.body;
      if (!name || !String(name).trim()) {
        return res.status(400).json({ success: false, message: 'Full name is required.' });
      }
      if (!phone && !email) {
        return res.status(400).json({ success: false, message: 'Mobile number or email is required.' });
      }
      if (!password || String(password).length < 6) {
        return res.status(400).json({ success: false, message: 'Password must be at least 6 characters.' });
      }

      if (email && (await findAccountByIdentifier(email, req.dbReady !== false))) {
        return res.status(409).json({ success: false, message: 'An account with this email already exists.' });
      }
      if (phone && (await findAccountByIdentifier(phone, req.dbReady !== false))) {
        return res.status(409).json({ success: false, message: 'An account with this mobile number already exists.' });
      }

      const userId = `usr_${uuidv4().slice(0, 8)}`;
      const authId = `auth_${uuidv4().slice(0, 8)}`;
      const cleanName = String(name).trim();
      const cleanEmail = email ? String(email).trim().toLowerCase() : '';
      const cleanPhone = phone ? String(phone).trim() : '';
      const username = cleanEmail ? cleanEmail.split('@')[0] : normalizePhone(cleanPhone);
      const passwordHash = bcrypt.hashSync(String(password), 10);
      const savedAddresses = [];

      const createdAccount = await withTransaction(async (client) => {
        await client.query(
          `INSERT INTO users (id, name, phone, email, avatar, role, wallet_balance, saved_addresses)
           VALUES ($1,$2,$3,$4,$5,'customer',0,$6::jsonb)`,
          [userId, cleanName, cleanPhone, cleanEmail, 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150', JSON.stringify(savedAddresses)]
        );
        const { rows } = await client.query(
          `INSERT INTO auth_accounts (id, profile_id, name, username, email, phone, role, password_hash, active, status)
           VALUES ($1,$2,$3,$4,$5,$6,'customer',$7,TRUE,'approved')
           RETURNING *`,
          [authId, userId, cleanName, username, cleanEmail, cleanPhone, passwordHash]
        );
        return rows[0];
      });

      const token = issueToken(createdAccount);
      return res.status(201).json({
        success: true,
        message: 'Account created successfully',
        token,
        user: await sanitizeAccount(createdAccount)
      });
    } catch (err) {
      console.error('Register error:', err);
      return res.status(500).json({ success: false, message: 'Registration failed.' });
    }
  },

  // POST /api/auth/google
  googleLogin: async (req, res) => {
    try {
      if (req.dbReady === false) {
        return res.status(503).json({ success: false, code: 'DATABASE_UNAVAILABLE', message: 'Database unavailable.' });
      }
      const { credential, accessToken, email, name, avatar, loginPortal = 'customer' } = req.body || {};
      const configuredClientId = process.env.GOOGLE_CLIENT_ID || '';

      let verifiedEmail = '';
      let verifiedName = '';
      let verifiedAvatar = avatar || '';

      if (accessToken) {
        const infoResp = await fetch(`https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`);
        if (!infoResp.ok) {
          return res.status(401).json({ success: false, message: 'Invalid or expired Google access token.' });
        }
        const tokenInfo = await infoResp.json();
        if (configuredClientId && tokenInfo.aud && tokenInfo.aud !== configuredClientId && tokenInfo.azp !== configuredClientId) {
          return res.status(401).json({ success: false, message: 'Google client ID mismatch.' });
        }

        const profileResp = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
          headers: { Authorization: `Bearer ${accessToken}` }
        });
        if (!profileResp.ok) {
          return res.status(401).json({ success: false, message: 'Unable to fetch Google account details.' });
        }
        const profile = await profileResp.json();
        if (profile.email_verified === false || !profile.email) {
          return res.status(401).json({ success: false, message: 'Google email is not verified.' });
        }
        verifiedEmail = String(profile.email).trim().toLowerCase();
        verifiedName = String(profile.name || verifiedEmail.split('@')[0]).trim();
        verifiedAvatar = profile.picture || verifiedAvatar;
      } else if (credential) {
        const tokenResp = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
        if (!tokenResp.ok) {
          return res.status(401).json({ success: false, message: 'Invalid or expired Google token.' });
        }
        const payload = await tokenResp.json();
        if (configuredClientId && payload.aud !== configuredClientId) {
          return res.status(401).json({ success: false, message: 'Google client ID mismatch.' });
        }
        if (payload.email_verified !== 'true' || !payload.email) {
          return res.status(401).json({ success: false, message: 'Google email is not verified.' });
        }
        verifiedEmail = String(payload.email).trim().toLowerCase();
        verifiedName = String(payload.name || verifiedEmail.split('@')[0]).trim();
        verifiedAvatar = payload.picture || verifiedAvatar;
      } else {
        if (configuredClientId) {
          return res.status(401).json({ success: false, message: 'Google sign-in token is required.' });
        }
        const clean = String(email || '').trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
          return res.status(400).json({ success: false, message: 'Please enter a valid Google email address.' });
        }
        verifiedEmail = clean;
        verifiedName = String(name || clean.split('@')[0]).trim();
      }

      let account = await findAccountByIdentifier(verifiedEmail, true);
      const portal = String(loginPortal || 'customer').toLowerCase();

      if (portal === 'partner') {
        if (!account) {
          return res.status(404).json({
            success: false,
            message: 'No Partner account found for this Google email. Please register via Partner Onboarding first.'
          });
        }
        if (!['vendor', 'rider'].includes(account.role)) {
          return res.status(403).json({
            success: false,
            message: 'This email does not belong to a Partner (Restaurant or Rider) account.'
          });
        }
        if (account.active === false) {
          return res.status(403).json({ success: false, message: 'Account is disabled.' });
        }
      } else if (portal === 'admin') {
        if (!account) {
          return res.status(404).json({
            success: false,
            message: 'No Admin account found for this Google email.'
          });
        }
        if (!['admin', 'super_admin'].includes(account.role)) {
          return res.status(403).json({
            success: false,
            message: 'This email does not belong to an Admin account.'
          });
        }
        if (account.active === false) {
          return res.status(403).json({ success: false, message: 'Account is disabled.' });
        }
      } else if (account) {
        if (account.role !== 'customer') {
          return res.status(403).json({
            success: false,
            message: 'This email belongs to a Partner or Admin account. Please use that portal to sign in.'
          });
        }
        if (account.active === false) {
          return res.status(403).json({ success: false, message: 'Account is disabled.' });
        }
      } else {
        const userId = `usr_${uuidv4().slice(0, 8)}`;
        const authId = `auth_${uuidv4().slice(0, 8)}`;
        const username = verifiedEmail.split('@')[0];
        const randomHash = bcrypt.hashSync(uuidv4(), 10);
        const safeAvatar = verifiedAvatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150';

        account = await withTransaction(async (client) => {
          await client.query(
            `INSERT INTO users (id, name, phone, email, avatar, role, wallet_balance, saved_addresses)
             VALUES ($1,$2,'',$3,$4,'customer',0,'[]'::jsonb)`,
            [userId, verifiedName, verifiedEmail, safeAvatar]
          );
          const { rows } = await client.query(
            `INSERT INTO auth_accounts (id, profile_id, name, username, email, phone, role, password_hash, active, status)
             VALUES ($1,$2,$3,$4,$5,'','customer',$6,TRUE,'approved')
             RETURNING *`,
            [authId, userId, verifiedName, username, verifiedEmail, randomHash]
          );
          return rows[0];
        });
      }

      const token = issueToken(account);
      return res.json({
        success: true,
        token,
        user: await sanitizeAccount(account)
      });
    } catch (err) {
      console.error('Google login error:', err);
      return res.status(500).json({ success: false, message: 'Google sign-in failed. Please try again.' });
    }
  },

  // POST /api/auth/send-otp
  sendOtp: async (req, res) => {
    try {
      if (req.dbReady === false) {
        return res.status(503).json({ success: false, code: 'DATABASE_UNAVAILABLE', message: 'Database unavailable. OTP login requires an active database connection.' });
      }
      const { phone, email, loginPortal = 'customer' } = req.body;
      const rawTarget = String(email || phone || '').trim();
      const isEmail = rawTarget.includes('@');
      const emailLower = isEmail ? rawTarget.toLowerCase() : '';
      const phone10 = isEmail ? '' : normalizePhone(rawTarget);
      const otpKey = isEmail ? emailLower : phone10;

      if (isEmail) {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailLower)) {
          return res.status(400).json({ success: false, message: 'Please enter a valid email address.' });
        }
      } else if (phone10.length !== 10) {
        return res.status(400).json({ success: false, message: 'Please enter a valid 10-digit mobile number.' });
      }

      if (loginPortal === 'partner' || loginPortal === 'admin') {
        const account = await findAccountByIdentifier(otpKey, req.dbReady !== false);
        if (!account || !isPortalAllowedForRole(loginPortal, account.role)) {
          return res.status(404).json({
            success: false,
            message: `No registered ${loginPortal} account found for this ${isEmail ? 'email' : 'mobile number'}.`
          });
        }
      }

      const otp = String(crypto.randomInt(1000, 10000));
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

      await query('DELETE FROM otp_records WHERE phone10 = $1', [otpKey]);
      await query(
        `INSERT INTO otp_records (id, phone10, phone, otp, login_portal, expires_at)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        ['otp_' + uuidv4().slice(0, 8), otpKey, rawTarget, otp, loginPortal, expiresAt]
      );

      const response = { success: true, message: `OTP sent successfully to ${rawTarget}` };
      if (process.env.NODE_ENV !== 'production') {
        response.devOtp = otp;
      }
      return res.json(response);
    } catch (err) {
      console.error('Send OTP error:', err);
      return res.status(500).json({ success: false, message: 'Failed to send OTP.' });
    }
  },

  // POST /api/auth/verify-otp
  verifyOtp: async (req, res) => {
    try {
      if (req.dbReady === false) {
        return res.status(503).json({ success: false, code: 'DATABASE_UNAVAILABLE', message: 'Database unavailable. OTP verification requires an active database connection.' });
      }
      const { phone, email, otp, loginPortal = 'customer' } = req.body;
      const rawTarget = String(email || phone || '').trim();
      const isEmail = rawTarget.includes('@');
      const emailLower = isEmail ? rawTarget.toLowerCase() : '';
      const phone10 = isEmail ? '' : normalizePhone(rawTarget);
      const otpKey = isEmail ? emailLower : phone10;

      if (isEmail) {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailLower)) {
          return res.status(400).json({ success: false, message: 'Valid email address is required.' });
        }
      } else if (phone10.length !== 10) {
        return res.status(400).json({ success: false, message: 'Valid 10-digit mobile number is required.' });
      }
      if (!otp || String(otp).trim().length < 4) {
        return res.status(400).json({ success: false, message: 'Please enter the 4-digit OTP.' });
      }

      const { rows: otpRows } = await query('SELECT * FROM otp_records WHERE phone10 = $1 LIMIT 1', [otpKey]);
      const record = otpRows[0];
      if (!record) {
        return res.status(400).json({ success: false, message: `No OTP requested for this ${isEmail ? 'email' : 'number'}. Please request a new OTP.` });
      }
      if (new Date(record.expires_at).getTime() < Date.now()) {
        return res.status(400).json({ success: false, message: 'OTP has expired. Please request a new one.' });
      }
      if (String(record.otp) !== String(otp).trim()) {
        return res.status(401).json({ success: false, message: 'Invalid OTP. Please check and try again.' });
      }

      await query('DELETE FROM otp_records WHERE phone10 = $1', [otpKey]);

      let account = await findAccountByIdentifier(otpKey);
      if (!account) {
        if (loginPortal !== 'customer') {
          return res.status(404).json({
            success: false,
            message: `No registered partner or admin account matches this ${isEmail ? 'email' : 'mobile number'}.`
          });
        }

        const userId = `usr_${uuidv4().slice(0, 8)}`;
        const authId = `auth_${uuidv4().slice(0, 8)}`;
        const formattedPhone = isEmail ? '' : `+91 ${phone10.slice(0, 5)} ${phone10.slice(5)}`;
        const displayName = isEmail ? emailLower.split('@')[0] : 'V RIDE User';
        const usernameVal = isEmail ? `${emailLower.split('@')[0]}_${userId.slice(-4)}` : phone10;
        const savedAddresses = [];

        account = await withTransaction(async (client) => {
          await client.query(
            `INSERT INTO users (id, name, phone, email, avatar, role, wallet_balance, saved_addresses)
             VALUES ($1,$2,$3,$4,$5,'customer',0,$6::jsonb)`,
            [userId, displayName, formattedPhone, emailLower, 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150', JSON.stringify(savedAddresses)]
          );
          const { rows } = await client.query(
            `INSERT INTO auth_accounts (id, profile_id, name, username, email, phone, role, password_hash, active, status)
             VALUES ($1,$2,$3,$4,$5,$6,'customer',$7,TRUE,'approved')
             RETURNING *`,
            [authId, userId, displayName, usernameVal, emailLower, formattedPhone, bcrypt.hashSync(uuidv4(), 10)]
          );
          return rows[0];
        });
      }

      if (!isPortalAllowedForRole(loginPortal, account.role)) {
        return res.status(403).json({
          success: false,
          message: `Account role '${account.role}' is not authorized for ${loginPortal} login.`
        });
      }

      const token = issueToken(account);
      const user = await sanitizeAccount(account);
      await logAuthAudit(user, 'OTP Login', `${account.role} via ${loginPortal}`);

      return res.json({ success: true, message: 'OTP verified successfully', token, user });
    } catch (err) {
      console.error('Verify OTP error:', err);
      return res.status(500).json({ success: false, message: 'OTP verification failed.' });
    }
  },

  // POST /api/auth/forgot-password
  forgotPassword: async (req, res) => {
    try {
      if (req.dbReady === false) {
        return res.status(503).json({ success: false, code: 'DATABASE_UNAVAILABLE', message: 'Database unavailable. Password reset requires an active database connection.' });
      }
      const { identifier } = req.body;
      const cleanEmail = String(identifier || '').trim().toLowerCase();
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return res.status(400).json({
          success: false,
          message: 'Please enter your registered email address.'
        });
      }

      const { rows: emailRows } = await query(
        `SELECT * FROM auth_accounts
         WHERE LOWER(email) = $1
            OR EXISTS (SELECT 1 FROM jsonb_array_elements_text(COALESCE(alt_emails, '[]'::jsonb)) ae WHERE LOWER(ae) = $1)
         LIMIT 1`,
        [cleanEmail]
      );
      const account = emailRows[0];
      if (!account) {
        return res.status(404).json({
          success: false,
          message: 'This email address is not registered with V RIDE.'
        });
      }

      const resetCode = String(crypto.randomInt(100000, 1000000));
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

      await query('DELETE FROM password_resets WHERE account_id = $1', [account.id]);
      await query(
        `INSERT INTO password_resets (id, account_id, reset_code, expires_at) VALUES ($1,$2,$3,$4)`,
        ['rst_' + uuidv4().slice(0, 8), account.id, resetCode, expiresAt]
      );

      const frontendBase = (process.env.FRONTEND_URL || 'https://vridee.com').replace(/\/+$/, '');
      const resetLink = `${frontendBase}/reset-password?email=${encodeURIComponent(cleanEmail)}&code=${encodeURIComponent(resetCode)}`;

      const mailResult = await sendPasswordResetEmail({
        to: cleanEmail,
        name: account.name || account.username,
        resetCode,
        resetLink
      });

      const maskEmail = (e) => {
        const [u, d] = String(e || '').split('@');
        if (!d) return e;
        return `${u.slice(0, 2)}${'*'.repeat(Math.max(2, u.length - 2))}@${d}`;
      };

      const response = {
        success: true,
        message: mailResult?.sent
          ? `Password reset link sent to ${maskEmail(cleanEmail)}. Check your inbox (or spam folder) and click the link.`
          : 'Password reset code generated. Enter the 6-digit code to set a new password.'
      };
      if (process.env.NODE_ENV !== 'production') {
        response.devResetCode = resetCode;
        response.devResetLink = resetLink;
      }
      return res.json(response);
    } catch (err) {
      console.error('Forgot password error:', err);
      return res.status(500).json({ success: false, message: 'Failed to generate reset code.' });
    }
  },

  // POST /api/auth/reset-password
  resetPassword: async (req, res) => {
    try {
      if (req.dbReady === false) {
        return res.status(503).json({ success: false, code: 'DATABASE_UNAVAILABLE', message: 'Database unavailable. Password reset requires an active database connection.' });
      }
      const { identifier, resetCode, newPassword } = req.body;
      if (!identifier || !resetCode || !newPassword) {
        return res.status(400).json({ success: false, message: 'Identifier, reset code, and new password are required.' });
      }
      if (String(newPassword).length < 6) {
        return res.status(400).json({ success: false, message: 'New password must be at least 6 characters.' });
      }

      const account = await findAccountByIdentifier(identifier, req.dbReady !== false);
      if (!account) {
        return res.status(404).json({ success: false, message: 'Account not found.' });
      }

      const { rows } = await query(
        'SELECT * FROM password_resets WHERE account_id = $1 AND reset_code = $2 LIMIT 1',
        [account.id, String(resetCode).trim()]
      );
      const resetRecord = rows[0];
      if (!resetRecord) {
        return res.status(400).json({ success: false, message: 'Invalid password reset code.' });
      }
      if (new Date(resetRecord.expires_at).getTime() < Date.now()) {
        return res.status(400).json({ success: false, message: 'Password reset code has expired.' });
      }

      await query(
        'UPDATE auth_accounts SET password_hash = $1, updated_at = NOW() WHERE id = $2',
        [bcrypt.hashSync(String(newPassword), 10), account.id]
      );
      await query('DELETE FROM password_resets WHERE account_id = $1', [account.id]);
      await logAuthAudit(account, 'Password Reset', account.email || account.phone);

      return res.json({
        success: true,
        message: 'Password reset successfully. You can now sign in with your new password.'
      });
    } catch (err) {
      console.error('Reset password error:', err);
      return res.status(500).json({ success: false, message: 'Failed to reset password.' });
    }
  },

  // GET /api/auth/me
  me: (req, res) => res.json({ success: true, user: req.authUser }),

  // POST /api/auth/logout
  logout: async (req, res) => {
    let tokenUser = req.authUser || null;
    if (!tokenUser) {
      const token = req.headers.authorization?.replace(/^Bearer\s+/i, '');
      if (token) {
        try {
          const decoded = jwt.verify(token, getJwtSecret());
          tokenUser = {
            id: decoded.profileId || decoded.accountId,
            accountId: decoded.accountId,
            role: decoded.role
          };
        } catch {
          // ignore invalid token on logout
        }
      }
    }
    if (tokenUser && req.dbReady !== false) {
      try {
        if (tokenUser.role === 'rider' && tokenUser.id) {
          await query('UPDATE partners SET is_online = FALSE, updated_at = NOW() WHERE id = $1', [tokenUser.id]);
        }
        await logAuthAudit(tokenUser, 'User Logout', tokenUser.role);
      } catch {
        // Ignore audit/offline write failure on logout
      }
    }
    return res.json({ success: true, message: 'Signed out successfully.' });
  }
};
