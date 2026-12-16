import crypto from 'crypto';
import Razorpay from 'razorpay';
import { v4 as uuidv4 } from 'uuid';
import { query, withTransaction } from '../config/db.js';
import { emitSocketEvent } from '../config/socket.js';
import { doesRideMatchRiderZone } from '../services/boundaryService.js';
import { dispatchNotification } from '../services/notificationService.js';
import {
  uploadBufferToS3,
  listS3Media,
  deleteS3Object,
  createPresignedPutUrl
} from '../config/aws.js';

const getRazorpayClient = () => {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) return null;
  return new Razorpay({ key_id: keyId, key_secret: keySecret });
};

// =====================================================================
// 1. MEDIA & DOCUMENT MANAGEMENT CONTROLLER
// =====================================================================
const ALLOWED_MIME_PREFIXES = ['image/', 'application/pdf'];

export const mediaController = {
  upload: async (req, res) => {
    const errorId = 'ERR_' + uuidv4().slice(0, 8).toUpperCase();
    try {
      if (!req.file) {
        return res.status(400).json({ success: false, message: 'Please select a document or image to upload.' });
      }
      const mime = req.file.mimetype || 'application/octet-stream';
      if (!ALLOWED_MIME_PREFIXES.some((p) => mime.startsWith(p))) {
        return res.status(400).json({ success: false, message: 'Only image or PDF documents are supported.' });
      }

      const folder = req.body.folder || 'vride-media';
      const id = 'med_' + uuidv4().slice(0, 8);
      let result = null;
      let dataUrl = null;

      try {
        if (process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY) {
          result = await uploadBufferToS3({
            buffer: req.file.buffer,
            originalName: req.file.originalname,
            mimeType: mime,
            folder
          });
        }
      } catch (storageErr) {
        console.warn(`[${errorId}] Primary object upload fallback triggered:`, {
          endpoint: '/api/media/upload',
          operation: 'document_upload',
          category: 'storage_fallback',
          detail: storageErr.message
        });
      }

      if (!result) {
        const key = `${folder}/${Date.now()}-${(req.file.originalname || 'doc').replace(/[^a-zA-Z0-9._-]/g, '_')}`;
        dataUrl = `data:${mime};base64,${req.file.buffer.toString('base64')}`;
        result = {
          key,
          url: `/api/media/file/${id}`,
          mimeType: mime,
          size: req.file.size
        };
      }

      const { rows } = await query(
        `INSERT INTO media_assets (id, key, url, folder, mime_type, size, uploaded_by, data_url)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id, key, url, folder, mime_type, size, uploaded_by, created_at`,
        [id, result.key, result.url, folder, mime, req.file.size, req.body.uploadedBy || 'applicant', dataUrl]
      );

      return res.json({ success: true, data: { ...result, ...rows[0] } });
    } catch (err) {
      console.error(`[${errorId}]`, {
        endpoint: '/api/media/upload',
        operation: 'document_upload',
        category: 'upload_error',
        status: 500,
        detail: err.message
      });
      return res.status(500).json({
        success: false,
        errorId,
        message: 'Document upload was unsuccessful. Please select the document again.'
      });
    }
  },

  serveFile: async (req, res) => {
    try {
      const { rows } = await query('SELECT mime_type, data_url, url FROM media_assets WHERE id = $1 LIMIT 1', [req.params.id]);
      const asset = rows[0];
      if (!asset) return res.status(404).json({ success: false, message: 'Document not found' });
      if (asset.data_url && asset.data_url.includes(',')) {
        const base64Data = asset.data_url.split(',')[1];
        const buf = Buffer.from(base64Data, 'base64');
        res.setHeader('Content-Type', asset.mime_type || 'application/octet-stream');
        return res.send(buf);
      }
      if (asset.url && asset.url.startsWith('http')) {
        return res.redirect(asset.url);
      }
      return res.status(404).json({ success: false, message: 'Document content unavailable' });
    } catch {
      return res.status(500).json({ success: false, message: 'Unable to load document' });
    }
  },

  list: async (req, res) => {
    try {
      const prefix = req.query.prefix || '';
      const result = await listS3Media(prefix);
      return res.json({ success: true, data: result });
    } catch (err) {
      console.error('S3 list error:', err);
      return res.status(500).json({ success: false, message: err.message || 'Failed to list S3 media' });
    }
  },

  remove: async (req, res) => {
    try {
      const key = req.query.key || req.body?.key;
      if (!key) {
        return res.status(400).json({ success: false, message: 'S3 object key is required' });
      }
      await deleteS3Object(key);
      await query('DELETE FROM media_assets WHERE key = $1', [key]);
      return res.json({ success: true, message: 'Deleted from S3', key });
    } catch (err) {
      console.error('S3 delete error:', err);
      return res.status(500).json({ success: false, message: err.message || 'Failed to delete from S3' });
    }
  },

  presign: async (req, res) => {
    try {
      const { fileName, contentType, folder } = req.body;
      const safeName = (fileName || 'upload.jpg').replace(/[^a-zA-Z0-9._-]/g, '_');
      const key = `${folder || 'vride-media'}/${Date.now()}-${safeName}`;
      const result = await createPresignedPutUrl(key, contentType || 'image/jpeg');
      return res.json({ success: true, data: result });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }
};

// =====================================================================
// 2. RAZORPAY PAYMENT CONTROLLER
// =====================================================================
export const paymentController = {
  getConfig: (req, res) => {
    return res.json({
      success: true,
      keyId: process.env.RAZORPAY_KEY_ID || '',
      currency: 'INR',
      mode: (process.env.RAZORPAY_KEY_ID || '').startsWith('rzp_test_') ? 'test' : 'live'
    });
  },

  createOrder: async (req, res) => {
    try {
      const { amount, purpose = 'service_payment', meta = {} } = req.body;
      const userId = req.authUser?.id || req.body.userId;
      const numericAmount = Number(amount);
      if (!numericAmount || numericAmount <= 0) {
        return res.status(400).json({ success: false, message: 'Valid amount (> 0) is required' });
      }

      const client = getRazorpayClient();
      if (!client) {
        return res.status(500).json({ success: false, message: 'Razorpay keys not configured on server' });
      }

      const order = await client.orders.create({
        amount: Math.round(numericAmount * 100),
        currency: 'INR',
        receipt: `vride_${Date.now()}`,
        notes: { purpose, userId, ...meta }
      });

      const txId = 'tx_' + uuidv4().slice(0, 8);
      const dateStr = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
      const title = meta.title || (purpose === 'wallet_topup' ? 'Wallet Top-up via Razorpay' : 'V RIDE Order Payment');
      const { rows } = await query(
        `INSERT INTO transactions (id, user_id, type, title, amount, razorpay_order_id, status, date)
         VALUES ($1,$2,$3,$4,$5,$6,'created',$7) RETURNING *`,
        [txId, userId, purpose === 'wallet_topup' ? 'credit' : 'debit', title, numericAmount, order.id, dateStr]
      );

      return res.json({
        success: true,
        keyId: process.env.RAZORPAY_KEY_ID,
        order,
        transaction: rows[0]
      });
    } catch (err) {
      console.error('Razorpay createOrder error:', err);
      return res.status(500).json({ success: false, message: err.message || 'Razorpay order creation failed' });
    }
  },

  verifyPayment: async (req, res) => {
    try {
      const {
        razorpay_order_id,
        razorpay_payment_id,
        razorpay_signature,
        purpose = 'service_payment',
        amount = 0
      } = req.body;
      const userId = req.authUser?.id || req.body.userId;

      const secret = process.env.RAZORPAY_KEY_SECRET;
      if (!secret) {
        return res.status(500).json({ success: false, message: 'Razorpay secret not configured' });
      }

      const expectedSignature = crypto
        .createHmac('sha256', secret)
        .update(`${razorpay_order_id}|${razorpay_payment_id}`)
        .digest('hex');

      if (expectedSignature !== razorpay_signature) {
        return res.status(400).json({ success: false, message: 'Invalid Razorpay payment signature' });
      }

      const result = await withTransaction(async (client) => {
        const { rows: txRows } = await client.query(
          `UPDATE transactions SET status = 'paid', razorpay_payment_id = $1, updated_at = NOW()
           WHERE razorpay_order_id = $2 AND status <> 'paid' RETURNING *`,
          [razorpay_payment_id, razorpay_order_id]
        );
        const existingTx = txRows[0];
        if (!existingTx) {
          const { rows: prevRows } = await client.query(
            'SELECT * FROM transactions WHERE razorpay_order_id = $1 LIMIT 1',
            [razorpay_order_id]
          );
          if (!prevRows[0]) {
            return { error: 'Payment transaction record not found', status: 404 };
          }
          const { rows: uRows } = await client.query('SELECT wallet_balance FROM users WHERE id = $1 LIMIT 1', [prevRows[0].user_id || userId]);
          return {
            alreadyVerified: true,
            walletBalance: uRows[0] ? Number(uRows[0].wallet_balance) : null
          };
        }

        if (purpose === 'wallet_topup') {
          const creditAmt = Number(existingTx.amount || 0);
          const targetUserId = existingTx.user_id || userId;
          if (creditAmt > 0 && targetUserId) {
            const { rows: userRows } = await client.query(
              `UPDATE users SET wallet_balance = wallet_balance + $1, updated_at = NOW()
               WHERE id = $2 RETURNING wallet_balance`,
              [creditAmt, targetUserId]
            );
            return { alreadyVerified: false, walletBalance: userRows[0] ? Number(userRows[0].wallet_balance) : null };
          }
        }
        return { alreadyVerified: false, walletBalance: null };
      });

      if (result.error) {
        return res.status(result.status).json({ success: false, message: result.error });
      }

      return res.json({
        success: true,
        verified: true,
        alreadyVerified: result.alreadyVerified,
        paymentId: razorpay_payment_id,
        orderId: razorpay_order_id,
        walletBalance: result.walletBalance
      });
    } catch (err) {
      console.error('Razorpay verify error:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
  },

  listTransactions: async (req, res) => {
    const isAdmin = ['admin', 'super_admin'].includes(req.authUser?.role);
    const { rows } = isAdmin
      ? await query('SELECT * FROM transactions ORDER BY created_at DESC LIMIT 100')
      : await query('SELECT * FROM transactions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 100', [req.authUser?.id]);
    return res.json({ success: true, data: rows });
  }
};

// =====================================================================
// 3. POSTGRESQL CRUD MANAGEMENT CONTROLLERS (ADMIN, PARTNER, SUPPORT)
// =====================================================================
const toSnake = (key) => key.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`);

const makePgCrud = (tableName, idPrefix, columnMap) => ({
  list: async (req, res) => {
    const { rows } = await query(`SELECT * FROM ${tableName} ORDER BY created_at DESC`);
    return res.json({ success: true, data: rows });
  },
  create: async (req, res) => {
    const id = `${idPrefix}_${uuidv4().slice(0, 8)}`;
    const colValues = new Map([['id', id]]);

    for (const [key, value] of Object.entries(req.body || {})) {
      const col = columnMap[key] || toSnake(key);
      if (columnMap._allowed.includes(col)) {
        colValues.set(col, typeof value === 'object' && value !== null ? JSON.stringify(value) : value);
      }
    }

    const cols = Array.from(colValues.keys());
    const vals = Array.from(colValues.values());
    const placeholders = cols.map((_, idx) => `$${idx + 1}`);

    const { rows } = await query(
      `INSERT INTO ${tableName} (${cols.join(', ')}) VALUES (${placeholders.join(', ')}) RETURNING *`,
      vals
    );
    return res.json({ success: true, data: rows[0] });
  },
  update: async (req, res) => {
    const sets = [];
    const vals = [];
    for (const [key, value] of Object.entries(req.body || {})) {
      const col = columnMap[key] || toSnake(key);
      if (columnMap._allowed.includes(col)) {
        vals.push(typeof value === 'object' && value !== null ? JSON.stringify(value) : value);
        sets.push(`${col} = $${vals.length}`);
      }
    }
    if (sets.length === 0) {
      const { rows } = await query(`SELECT * FROM ${tableName} WHERE id = $1`, [req.params.id]);
      return res.json({ success: true, data: rows[0] });
    }
    vals.push(req.params.id);
    const { rows } = await query(
      `UPDATE ${tableName} SET ${sets.join(', ')}, updated_at = NOW() WHERE id = $${vals.length} RETURNING *`,
      vals
    );
    if (!rows[0]) return res.status(404).json({ success: false, message: `${tableName} item not found` });
    return res.json({ success: true, data: rows[0] });
  },
  remove: async (req, res) => {
    const { rows } = await query(`DELETE FROM ${tableName} WHERE id = $1 RETURNING *`, [req.params.id]);
    if (!rows[0]) return res.status(404).json({ success: false, message: `${tableName} item not found` });
    return res.json({ success: true, data: rows[0] });
  }
});

export const usersCrud = makePgCrud('users', 'usr', { _allowed: ['name', 'phone', 'email', 'avatar', 'role', 'wallet_balance', 'saved_addresses', 'status'] });
export const partnersCrud = makePgCrud('partners', 'ptn', { _allowed: ['name', 'phone', 'email', 'city', 'vehicle_type', 'vehicle_model', 'vehicle_number', 'is_online', 'status', 'wallet_balance', 'cash_collected', 'rating', 'total_trips'] });
export const restaurantsCrud = makePgCrud('restaurants', 'rest', { _allowed: ['name', 'owner', 'phone', 'email', 'address', 'area', 'city', 'cuisine', 'cuisines', 'is_open', 'is_featured', 'status', 'delivery_fee', 'min_order', 'rating'] });
const baseMenuItemsCrud = makePgCrud('menu_items', 'menu', { _allowed: ['restaurant_id', 'name', 'description', 'price', 'original_price', 'is_veg', 'category', 'image', 'prep_time', 'is_available', 'variants', 'addons'] });

export const menuItemsCrud = {
  list: async (req, res) => {
    if (req.authUser?.role === 'vendor') {
      const restId = req.authUser.restaurantId || req.authUser.id;
      const { rows } = await query('SELECT * FROM menu_items WHERE restaurant_id = $1 ORDER BY created_at DESC', [restId]);
      return res.json({ success: true, data: rows });
    }
    return baseMenuItemsCrud.list(req, res);
  },
  create: async (req, res) => {
    if (req.authUser?.role === 'vendor') {
      const restId = req.authUser.restaurantId || req.authUser.id;
      const bodyCopy = { ...(req.body || {}) };
      delete bodyCopy.restaurantId;
      req.body = { ...bodyCopy, restaurant_id: restId };
    }
    return baseMenuItemsCrud.create(req, res);
  },
  update: async (req, res) => {
    const prevRows = await query('SELECT id, name, restaurant_id, is_available FROM menu_items WHERE id = $1 LIMIT 1', [req.params.id]);
    const prevItem = prevRows.rows[0];
    if (req.authUser?.role === 'vendor') {
      const restId = req.authUser.restaurantId || req.authUser.id;
      if (!prevItem) return res.status(404).json({ success: false, message: 'menu_items item not found' });
      if (prevItem.restaurant_id !== restId) {
        return res.status(403).json({ success: false, message: 'Access denied for this menu item' });
      }
      delete req.body?.restaurant_id;
      delete req.body?.restaurantId;
    }
    if (prevItem && req.body && req.body.is_available === false && prevItem.is_available !== false) {
      await dispatchNotification({
        title: `Low-Stock / Out-of-Stock Alert — ${prevItem.name}`,
        message: `"${prevItem.name}" was marked unavailable/out of stock. Restock to resume customer orders.`,
        targetRole: prevItem.restaurant_id,
        userId: prevItem.restaurant_id,
        socketRoom: `vendor:${prevItem.restaurant_id}`,
        category: 'stock',
        channels: ['in_app', 'push', 'whatsapp'],
        meta: { itemId: prevItem.id, itemName: prevItem.name }
      });
    }
    if (prevItem && req.body?.approval_status && ['approved', 'rejected'].includes(String(req.body.approval_status).toLowerCase())) {
      const appStatus = String(req.body.approval_status).toLowerCase();
      await dispatchNotification({
        title: `Product ${appStatus === 'approved' ? 'Approved' : 'Rejected'} — ${prevItem.name}`,
        message: appStatus === 'approved'
          ? `Your menu item "${prevItem.name}" was approved by Admin and is live.`
          : `Your menu item "${prevItem.name}" was rejected by Admin.${req.body.admin_note ? ` Reason: ${req.body.admin_note}` : ''}`,
        targetRole: prevItem.restaurant_id,
        userId: prevItem.restaurant_id,
        socketRoom: `vendor:${prevItem.restaurant_id}`,
        category: 'approval',
        channels: ['in_app', 'push', 'email'],
        meta: { itemId: prevItem.id, itemName: prevItem.name, status: appStatus }
      });
    }
    return baseMenuItemsCrud.update(req, res);
  },
  remove: async (req, res) => {
    if (req.authUser?.role === 'vendor') {
      const restId = req.authUser.restaurantId || req.authUser.id;
      const { rows } = await query('SELECT restaurant_id FROM menu_items WHERE id = $1 LIMIT 1', [req.params.id]);
      if (!rows[0]) return res.status(404).json({ success: false, message: 'menu_items item not found' });
      if (rows[0].restaurant_id !== restId) {
        return res.status(403).json({ success: false, message: 'Access denied for this menu item' });
      }
    }
    return baseMenuItemsCrud.remove(req, res);
  }
};
export const bannersCrud = makePgCrud('banners', 'bnr', { _allowed: ['title', 'subtitle', 'button_text', 'code', 'service', 'image', 'active'] });
export const couponsCrud = makePgCrud('coupons', 'cpn', { _allowed: ['code', 'title', 'description', 'discount_type', 'discount_value', 'min_order', 'max_discount', 'active'] });
const basePricingCrud = makePgCrud('pricing_rules', 'prc', { _allowed: ['service', 'name', 'base_fare', 'per_km_rate', 'waiting_rate_per_min', 'min_fare', 'surge_multiplier', 'commission_percent'] });
export const pricingCrud = {
  ...basePricingCrud,
  create: async (req, res) => {
    try {
      return await basePricingCrud.create(req, res);
    } catch (err) {
      if (err?.code === '23505') {
        return res.status(400).json({ success: false, message: 'A pricing rule for this service already exists.' });
      }
      throw err;
    }
  },
  update: async (req, res) => {
    const origJson = res.json.bind(res);
    res.json = async (body) => {
      if (body?.success && body?.data?.service === 'bike' && body?.data?.base_fare !== undefined) {
        try {
          const { rows } = await query("SELECT value FROM app_settings WHERE key = 'global' LIMIT 1");
          const nextVal = { ...(rows[0]?.value || {}), baseFareBike: Number(body.data.base_fare) };
          await query(
            `INSERT INTO app_settings (key, value, updated_at) VALUES ('global', $1::jsonb, NOW())
             ON CONFLICT (key) DO UPDATE SET value = $1::jsonb, updated_at = NOW()`,
            [JSON.stringify(nextVal)]
          );
        } catch (_) { }
      }
      return origJson(body);
    };
    return await basePricingCrud.update(req, res);
  }
};
const basePayoutsCrud = makePgCrud('payouts', 'pay', { _allowed: ['partner_id', 'partner_name', 'type', 'amount', 'bank_account', 'ifsc', 'status'] });
export const payoutsCrud = {
  ...basePayoutsCrud,
  update: async (req, res) => {
    const nextStatus = String(req.body?.status || '').trim().toLowerCase();
    const isApproving = ['approved', 'paid', 'settled'].includes(nextStatus);
    if (!isApproving) {
      const { rows: rejRows } = await query(
        `UPDATE payouts SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
        [req.body.status, req.params.id]
      );
      const updatedPayout = rejRows[0];
      if (!updatedPayout) return res.status(404).json({ success: false, message: 'Payout not found' });
      const rolePrefix = updatedPayout.type === 'vendor' ? 'vendor' : 'rider';
      await dispatchNotification({
        title: `Withdrawal ${String(req.body.status || 'Updated').toUpperCase()} — ₹${Number(updatedPayout.amount || 0)}`,
        message: `Your withdrawal request #${updatedPayout.id} for ₹${Number(updatedPayout.amount || 0)} is now "${updatedPayout.status}".`,
        targetRole: updatedPayout.partner_id,
        userId: updatedPayout.partner_id,
        socketRoom: `${rolePrefix}:${updatedPayout.partner_id}`,
        category: 'withdrawal',
        channels: ['in_app', 'push', 'whatsapp', 'sms', 'email'],
        meta: { payoutId: updatedPayout.id, amount: Number(updatedPayout.amount || 0), status: updatedPayout.status }
      });
      return res.json({ success: true, data: updatedPayout });
    }
    try {
      const result = await withTransaction(async (client) => {
        const { rows: pRows } = await client.query('SELECT * FROM payouts WHERE id = $1 FOR UPDATE', [req.params.id]);
        const payout = pRows[0];
        if (!payout) return { error: 'Payout not found', status: 404 };

        let deductedCash = 0;
        let remainingCashDue = 0;
        let netAmount = Number(payout.amount || 0);

        if (payout.type === 'rider' && payout.partner_id && req.body?.deductCashDue !== false) {
          const { rows: rRows } = await client.query('SELECT cash_collected FROM partners WHERE id = $1 FOR UPDATE', [payout.partner_id]);
          const cashDue = Number(rRows[0]?.cash_collected || 0);
          if (cashDue > 0) {
            deductedCash = Math.min(netAmount, cashDue);
            netAmount = Math.max(0, netAmount - deductedCash);
            remainingCashDue = Math.max(0, cashDue - deductedCash);
            await client.query(
              'UPDATE partners SET cash_collected = $1, updated_at = NOW() WHERE id = $2',
              [remainingCashDue, payout.partner_id]
            );
            if (deductedCash > 0) {
              const txId = 'tx_' + uuidv4().slice(0, 8);
              const dateStr = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
              await client.query(
                `INSERT INTO transactions (id, user_id, type, category, title, amount, status, date)
                 VALUES ($1,$2,'debit','Platform Settlement',$3,$4,'paid',$5)`,
                [txId, payout.partner_id, `Cash Commission Auto-Deducted (Withdrawal ${payout.id})`, deductedCash, dateStr]
              );
            }
          }
        }

        const nextBank = req.body?.bank_account || payout.bank_account;
        const nextIfsc = req.body?.bankDetails?.ifscCode || req.body?.ifsc || payout.ifsc;
        const { rows: updatedRows } = await client.query(
          `UPDATE payouts
           SET status = $1, amount = $2, bank_account = $3, ifsc = $4, updated_at = NOW()
           WHERE id = $5 RETURNING *`,
          [req.body.status, netAmount, nextBank, nextIfsc, payout.id]
        );
        return { data: updatedRows[0], deductedCash, remainingCashDue };
      });

      if (result.error) {
        return res.status(result.status || 400).json({ success: false, message: result.error });
      }
      if (result.data) {
        const p = result.data;
        const rolePrefix = p.type === 'vendor' ? 'vendor' : 'rider';
        await dispatchNotification({
          title: `Withdrawal ${String(p.status || 'Approved').toUpperCase()} — ₹${Number(p.amount || 0)}`,
          message: `Payout #${p.id} of ₹${Number(p.amount || 0)} has been ${p.status} to ${p.bank_account || 'your account'}.`,
          targetRole: p.partner_id,
          userId: p.partner_id,
          socketRoom: `${rolePrefix}:${p.partner_id}`,
          category: 'withdrawal',
          channels: ['in_app', 'push', 'whatsapp', 'sms', 'email'],
          meta: { payoutId: p.id, amount: Number(p.amount || 0), status: p.status }
        });
      }
      return res.json({ success: true, ...result });
    } catch (err) {
      console.error('payoutsCrud.update error:', err);
      return res.status(500).json({ success: false, message: 'Failed to update payout' });
    }
  }
};

const baseTicketsCrud = makePgCrud('support_tickets', 'tkt', { _allowed: ['user_id', 'user_name', 'role', 'category', 'order_id', 'subject', 'message', 'priority', 'status', 'admin_reply'] });
export const ticketsCrud = {
  list: async (req, res) => {
    const isAdmin = ['admin', 'super_admin'].includes(req.authUser?.role);
    if (isAdmin) return baseTicketsCrud.list(req, res);
    const { rows } = await query('SELECT * FROM support_tickets WHERE user_id = $1 ORDER BY created_at DESC', [req.authUser?.id]);
    return res.json({ success: true, data: rows });
  },
  create: baseTicketsCrud.create,
  update: async (req, res) => {
    try {
      const { id } = req.params;
      const { status, admin_reply, adminReply, priority } = req.body || {};
      const replyText = admin_reply ?? adminReply ?? null;
      const { rows } = await query(
        `UPDATE support_tickets
         SET status = COALESCE($1, status),
             admin_reply = COALESCE($2, admin_reply),
             priority = COALESCE($3, priority),
             updated_at = NOW()
         WHERE id = $4
         RETURNING *`,
        [status ?? null, replyText, priority ?? null, id]
      );
      const updated = rows[0];
      if (!updated) return res.status(404).json({ success: false, message: 'Support ticket not found' });

      // Broadcast live ticket update so Customer / Vendor / Rider UI updates immediately
      emitSocketEvent(null, 'ticket:updated', updated);

      // Save & push notification to the ticket owner when Admin replies or resolves
      if (replyText || String(updated.status || '').toLowerCase() === 'resolved') {
        const notifId = 'ntf_' + uuidv4().slice(0, 8);
        const notifTitle =
          String(updated.status || '').toLowerCase() === 'resolved'
            ? `Support Ticket Resolved — ${updated.subject}`
            : `Support Reply — ${updated.subject}`;
        const notifMsg = replyText
          ? `Ticket #${updated.id} (${updated.status || 'updated'}) · Support Team: ${replyText}`
          : `Ticket #${updated.id} has been marked as ${updated.status}.`;
        const targetUid = updated.user_id || updated.role || 'all';
        await query(
          `INSERT INTO notifications (id, title, message, target_role) VALUES ($1, $2, $3, $4)`,
          [notifId, notifTitle, notifMsg, targetUid]
        );
        const notifPayload = {
          id: notifId,
          title: notifTitle,
          message: notifMsg,
          desc: notifMsg,
          targetRole: targetUid,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          createdAt: new Date().toISOString(),
          read: false
        };
        const rolePrefix = updated.role === 'rider' ? 'rider' : updated.role === 'vendor' ? 'vendor' : 'customer';
        if (updated.user_id) {
          emitSocketEvent(`${rolePrefix}:${updated.user_id}`, 'notification:new', notifPayload);
          try {
            const { rows: accRows } = await query(
              'SELECT profile_id, restaurant_id FROM auth_accounts WHERE id = $1 LIMIT 1',
              [updated.user_id]
            );
            const linkedId = accRows[0]?.restaurant_id || accRows[0]?.profile_id;
            if (linkedId && linkedId !== updated.user_id) {
              emitSocketEvent(`${rolePrefix}:${linkedId}`, 'notification:new', notifPayload);
            }
          } catch { }
        } else {
          emitSocketEvent(null, 'notification:new', notifPayload);
        }
      }

      return res.json({ success: true, data: updated });
    } catch (err) {
      return res.status(500).json({ success: false, message: err.message || 'Unable to update ticket' });
    }
  },
  remove: async (req, res) => {
    const isAdmin = ['admin', 'super_admin'].includes(req.authUser?.role);
    if (!isAdmin) {
      const { rows } = await query('SELECT user_id FROM support_tickets WHERE id = $1 LIMIT 1', [req.params.id]);
      if (!rows[0]) return res.status(404).json({ success: false, message: 'support_tickets item not found' });
      if (rows[0].user_id !== req.authUser?.id) {
        return res.status(403).json({ success: false, message: 'Access denied' });
      }
    }
    return baseTicketsCrud.remove(req, res);
  }
};

export const ordersManagementController = {
  listAll: async (req, res) => {
    const [ridesRes, foodRes, parcelsRes] = await Promise.all([
      query('SELECT * FROM rides ORDER BY created_at DESC LIMIT 100'),
      query('SELECT * FROM food_orders ORDER BY created_at DESC LIMIT 100'),
      query('SELECT * FROM parcels ORDER BY created_at DESC LIMIT 100')
    ]);
    return res.json({
      success: true,
      data: {
        rides: ridesRes.rows,
        foodOrders: foodRes.rows,
        parcels: parcelsRes.rows
      }
    });
  },
  updateOrder: async (req, res) => {
    const { type, id } = req.params;
    const tableMap = { ride: 'rides', food: 'food_orders', parcel: 'parcels' };
    const table = tableMap[type];
    if (!table) return res.status(400).json({ success: false, message: 'Invalid order type' });
    const { status } = req.body || {};
    const partnerId = req.body?.partnerId || req.body?.partner_id || req.body?.assigned_rider_id || null;
    let partnerName = req.body?.partnerName || req.body?.partner_name || null;
    let partnerPhone = req.body?.partnerPhone || req.body?.partner_phone || null;

    if (partnerId) {
      const { rows: pRows } = await query('SELECT * FROM partners WHERE id = $1 LIMIT 1', [partnerId]);
      if (pRows[0]) {
        partnerName = partnerName || pRows[0].name;
        partnerPhone = partnerPhone || pRows[0].phone;
        if (type === 'ride') {
          const { rows: rRows } = await query('SELECT * FROM rides WHERE id = $1 LIMIT 1', [id]);
          if (rRows[0] && !doesRideMatchRiderZone(rRows[0], pRows[0])) {
            return res.status(400).json({
              success: false,
              message: `${pRows[0].name || partnerId} is outside this ride's pickup area (${rRows[0].pickup_location || 'pickup zone'}).`
            });
          }
        } else if (type === 'parcel') {
          const { rows: prRows } = await query('SELECT * FROM parcels WHERE id = $1 LIMIT 1', [id]);
          if (prRows[0] && !doesRideMatchRiderZone({ pickup_location: prRows[0].pickup_address }, pRows[0])) {
            return res.status(400).json({
              success: false,
              message: `${pRows[0].name || partnerId} is outside this parcel's pickup area (${prRows[0].pickup_address || 'pickup zone'}).`
            });
          }
        }
      }
    }

    const { rows: existingRows } = await query(`SELECT * FROM ${table} WHERE id = $1 LIMIT 1`, [id]);
    const existingOrder = existingRows[0];
    if (!existingOrder) return res.status(404).json({ success: false, message: 'Order not found' });

    const hasAssignedCol = type === 'ride' || type === 'food';
    const querySql = hasAssignedCol
      ? `UPDATE ${table}
         SET status = COALESCE($1, status),
             partner_id = COALESCE($2, partner_id),
             assigned_rider_id = COALESCE($2, assigned_rider_id),
             partner_name = COALESCE($3, partner_name),
             partner_phone = COALESCE($4, partner_phone),
             updated_at = NOW()
         WHERE id = $5 RETURNING *`
      : `UPDATE ${table}
         SET status = COALESCE($1, status),
             partner_id = COALESCE($2, partner_id),
             partner_name = COALESCE($3, partner_name),
             partner_phone = COALESCE($4, partner_phone),
             updated_at = NOW()
         WHERE id = $5 RETURNING *`;
    const { rows } = await query(querySql, [status || null, partnerId, partnerName, partnerPhone, id]);
    if (!rows[0]) return res.status(404).json({ success: false, message: 'Order not found' });

    const updated = rows[0];
    let walletCredited = 0;
    let newWalletBalance = null;
    if (String(status || '').toLowerCase() === 'refunded' && String(existingOrder.status || '').toLowerCase() !== 'refunded') {
      const refundAmt = Number(
        req.body?.refundAmount ?? existingOrder.fare ?? existingOrder.total ?? existingOrder.amount ?? existingOrder.delivery_fee ?? 0
      );
      const targetUserId = existingOrder.user_id || req.body?.userId || null;
      if (refundAmt > 0 && targetUserId) {
        const { rows: uRows } = await query(
          `UPDATE users SET wallet_balance = COALESCE(wallet_balance, 0) + $1 WHERE id = $2 RETURNING id, wallet_balance`,
          [refundAmt, targetUserId]
        );
        if (uRows[0]) {
          walletCredited = refundAmt;
          newWalletBalance = Number(uRows[0].wallet_balance || 0);
          await query(
            `INSERT INTO transactions (id, user_id, type, title, amount, status, date)
             VALUES ($1,$2,'credit',$3,$4,'refunded',$5)`,
            [`tx_${uuidv4().slice(0, 8)}`, targetUserId, `Refund for ${type.toUpperCase()} #${id}`, refundAmt, new Date().toLocaleDateString('en-IN')]
          );
          emitSocketEvent('wallet:updated', {
            userId: targetUserId,
            balance: newWalletBalance,
            refundOrderId: id,
            amount: refundAmt
          });
        }
      }
    }
    if (partnerId) {
      const jobPayload = {
        ...updated,
        jobType: type,
        pickupTitle: updated.pickup_location || updated.pickup_address || updated.restaurant_name || 'Pickup Point',
        pickupAddress: updated.pickup_location || updated.pickup_address || updated.restaurant_name || '',
        dropTitle: updated.drop_location || updated.drop_address || updated.user_name || 'Drop Point',
        dropAddress: updated.drop_location || updated.drop_address || updated.delivery_address || '',
        customerName: updated.user_name || updated.sender_name || 'Customer',
        customerPhone: updated.user_phone || updated.sender_phone || '',
        fare: Number(updated.fare || updated.delivery_fee || updated.total || 0),
        otp: updated.otp || ''
      };
      emitSocketEvent('job:assigned', {
        riderId: partnerId,
        jobType: type,
        jobId: id,
        status: updated.status,
        job: jobPayload
      }, 'riders');
      emitSocketEvent('job:status_update', {
        jobId: id,
        jobType: type,
        status: updated.status || 'accepted',
        riderId: partnerId,
        rider: {
          id: partnerId,
          name: partnerName || 'V RIDE Partner',
          phone: partnerPhone || ''
        }
      });
    }

    return res.json({ success: true, data: updated, walletCredited, newWalletBalance });
  },
  deleteOrder: async (req, res) => {
    const { type, id } = req.params;
    const tableMap = { ride: 'rides', food: 'food_orders', parcel: 'parcels' };
    const table = tableMap[type];
    if (!table) return res.status(400).json({ success: false, message: 'Invalid order type' });
    const { rows } = await query(`DELETE FROM ${table} WHERE id = $1 RETURNING *`, [id]);
    if (!rows[0]) return res.status(404).json({ success: false, message: 'Order not found' });
    return res.json({ success: true, data: rows[0] });
  }
};
