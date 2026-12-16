import { v4 as uuidv4 } from 'uuid';
import { query } from '../config/db.js';
import { emitSocketEvent } from '../config/socket.js';

let notifSchemaReady = false;

export const ensureNotificationSchema = async () => {
  if (notifSchemaReady) return;
  await query("ALTER TABLE notifications ADD COLUMN IF NOT EXISTS category TEXT DEFAULT 'general'");
  await query(`ALTER TABLE notifications ADD COLUMN IF NOT EXISTS channels JSONB DEFAULT '["in_app","push"]'::jsonb`);
  await query(`ALTER TABLE notifications ADD COLUMN IF NOT EXISTS meta JSONB DEFAULT '{}'::jsonb`);
  await query(`
    CREATE TABLE IF NOT EXISTS notification_preferences (
      user_id TEXT PRIMARY KEY,
      push_enabled BOOLEAN DEFAULT TRUE,
      whatsapp_enabled BOOLEAN DEFAULT TRUE,
      sms_enabled BOOLEAN DEFAULT TRUE,
      email_enabled BOOLEAN DEFAULT TRUE,
      order_alerts BOOLEAN DEFAULT TRUE,
      booking_alerts BOOLEAN DEFAULT TRUE,
      payment_alerts BOOLEAN DEFAULT TRUE,
      withdrawal_alerts BOOLEAN DEFAULT TRUE,
      stock_alerts BOOLEAN DEFAULT TRUE,
      enquiry_alerts BOOLEAN DEFAULT TRUE,
      approval_alerts BOOLEAN DEFAULT TRUE,
      announcements BOOLEAN DEFAULT TRUE,
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS notification_delivery_logs (
      id TEXT PRIMARY KEY,
      notification_id TEXT,
      user_id TEXT,
      channel TEXT,
      status TEXT DEFAULT 'sent',
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);
  notifSchemaReady = true;
};

const DEFAULT_PREFS = {
  push_enabled: true,
  whatsapp_enabled: true,
  sms_enabled: true,
  email_enabled: true,
  order_alerts: true,
  booking_alerts: true,
  payment_alerts: true,
  withdrawal_alerts: true,
  stock_alerts: true,
  enquiry_alerts: true,
  approval_alerts: true,
  announcements: true
};

const CATEGORY_TO_PREF_KEY = {
  order: 'order_alerts',
  booking: 'booking_alerts',
  payment: 'payment_alerts',
  withdrawal: 'withdrawal_alerts',
  stock: 'stock_alerts',
  enquiry: 'enquiry_alerts',
  approval: 'approval_alerts',
  announcement: 'announcements'
};

export const getUserNotificationPrefs = async (userId) => {
  await ensureNotificationSchema();
  if (!userId) return { ...DEFAULT_PREFS };
  const { rows } = await query('SELECT * FROM notification_preferences WHERE user_id = $1 LIMIT 1', [String(userId)]);
  return rows[0] ? { ...DEFAULT_PREFS, ...rows[0] } : { user_id: String(userId), ...DEFAULT_PREFS };
};

export const dispatchNotification = async ({
  title,
  message,
  targetRole = 'all',
  userId = null,
  socketRoom = null,
  category = 'general',
  channels = ['in_app', 'push'],
  meta = {}
}) => {
  try {
    await ensureNotificationSchema();
    const prefOwnerId = userId || (targetRole && !['all', 'customer', 'customers', 'vendor', 'rider', 'admin'].includes(targetRole) ? targetRole : null);
    const prefs = prefOwnerId ? await getUserNotificationPrefs(prefOwnerId) : DEFAULT_PREFS;

    const catPrefKey = CATEGORY_TO_PREF_KEY[category];
    if (catPrefKey && prefs[catPrefKey] === false) {
      return null;
    }

    const activeChannels = ['in_app'];
    for (const ch of channels) {
      if (ch === 'push' && prefs.push_enabled) activeChannels.push('push');
      else if (ch === 'whatsapp' && prefs.whatsapp_enabled) activeChannels.push('whatsapp');
      else if (ch === 'sms' && prefs.sms_enabled) activeChannels.push('sms');
      else if (ch === 'email' && prefs.email_enabled) activeChannels.push('email');
    }
    const uniqueChannels = [...new Set(activeChannels)];
    const notifId = 'ntf_' + uuidv4().slice(0, 8);

    await query(
      `INSERT INTO notifications (id, title, message, target_role, category, channels, meta)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb)`,
      [notifId, title, message, String(targetRole || 'all'), category, JSON.stringify(uniqueChannels), JSON.stringify(meta || {})]
    );

    for (const ch of uniqueChannels) {
      if (ch === 'in_app') continue;
      await query(
        `INSERT INTO notification_delivery_logs (id, notification_id, user_id, channel, status)
         VALUES ($1, $2, $3, $4, 'delivered')`,
        ['nlog_' + uuidv4().slice(0, 8), notifId, String(prefOwnerId || targetRole || 'all'), ch]
      );
    }

    const payload = {
      id: notifId,
      title,
      message,
      desc: message,
      targetRole: String(targetRole || 'all'),
      category,
      channels: uniqueChannels,
      meta: meta || {},
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      createdAt: new Date().toISOString(),
      read: false
    };

    emitSocketEvent(socketRoom || null, 'notification:new', payload);
    return payload;
  } catch (err) {
    console.warn('dispatchNotification error:', err.message);
    return null;
  }
};

export const notificationController = {
  markRead: async (req, res) => {
    await ensureNotificationSchema();
    const { rows } = await query(
      'UPDATE notifications SET is_read = TRUE WHERE id = $1 RETURNING *',
      [req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ success: false, message: 'Notification not found' });
    return res.json({ success: true, data: rows[0] });
  },

  markAllRead: async (req, res) => {
    await ensureNotificationSchema();
    const uid = String(req.authUser?.id || req.body?.userId || '').trim();
    const restId = String(req.authUser?.restaurantId || req.body?.restaurantId || '').trim();
    const role = String(req.authUser?.role || req.body?.role || '').trim();
    const targets = ['all', uid, restId, role, role === 'customer' ? 'customers' : ''].filter(Boolean);
    await query(
      'UPDATE notifications SET is_read = TRUE WHERE target_role = ANY($1::text[])',
      [targets]
    );
    return res.json({ success: true, message: 'All notifications marked as read' });
  },

  getPreferences: async (req, res) => {
    const uid = String(req.authUser?.id || req.query.userId || '').trim();
    if (!uid) return res.status(400).json({ success: false, message: 'userId is required' });
    const prefs = await getUserNotificationPrefs(uid);
    return res.json({ success: true, data: prefs });
  },

  updatePreferences: async (req, res) => {
    await ensureNotificationSchema();
    const uid = String(req.authUser?.id || req.body?.userId || '').trim();
    if (!uid) return res.status(400).json({ success: false, message: 'userId is required' });
    const body = req.body || {};
    const current = await getUserNotificationPrefs(uid);
    const merged = {
      push_enabled: body.push_enabled ?? current.push_enabled,
      whatsapp_enabled: body.whatsapp_enabled ?? current.whatsapp_enabled,
      sms_enabled: body.sms_enabled ?? current.sms_enabled,
      email_enabled: body.email_enabled ?? current.email_enabled,
      order_alerts: body.order_alerts ?? current.order_alerts,
      booking_alerts: body.booking_alerts ?? current.booking_alerts,
      payment_alerts: body.payment_alerts ?? current.payment_alerts,
      withdrawal_alerts: body.withdrawal_alerts ?? current.withdrawal_alerts,
      stock_alerts: body.stock_alerts ?? current.stock_alerts,
      enquiry_alerts: body.enquiry_alerts ?? current.enquiry_alerts,
      approval_alerts: body.approval_alerts ?? current.approval_alerts,
      announcements: body.announcements ?? current.announcements
    };
    const { rows } = await query(
      `INSERT INTO notification_preferences (
        user_id, push_enabled, whatsapp_enabled, sms_enabled, email_enabled,
        order_alerts, booking_alerts, payment_alerts, withdrawal_alerts,
        stock_alerts, enquiry_alerts, approval_alerts, announcements, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,NOW())
      ON CONFLICT (user_id) DO UPDATE SET
        push_enabled = EXCLUDED.push_enabled,
        whatsapp_enabled = EXCLUDED.whatsapp_enabled,
        sms_enabled = EXCLUDED.sms_enabled,
        email_enabled = EXCLUDED.email_enabled,
        order_alerts = EXCLUDED.order_alerts,
        booking_alerts = EXCLUDED.booking_alerts,
        payment_alerts = EXCLUDED.payment_alerts,
        withdrawal_alerts = EXCLUDED.withdrawal_alerts,
        stock_alerts = EXCLUDED.stock_alerts,
        enquiry_alerts = EXCLUDED.enquiry_alerts,
        approval_alerts = EXCLUDED.approval_alerts,
        announcements = EXCLUDED.announcements,
        updated_at = NOW()
      RETURNING *`,
      [
        uid,
        Boolean(merged.push_enabled),
        Boolean(merged.whatsapp_enabled),
        Boolean(merged.sms_enabled),
        Boolean(merged.email_enabled),
        Boolean(merged.order_alerts),
        Boolean(merged.booking_alerts),
        Boolean(merged.payment_alerts),
        Boolean(merged.withdrawal_alerts),
        Boolean(merged.stock_alerts),
        Boolean(merged.enquiry_alerts),
        Boolean(merged.approval_alerts),
        Boolean(merged.announcements)
      ]
    );
    return res.json({ success: true, data: rows[0] });
  },

  getDeliveryLogs: async (req, res) => {
    await ensureNotificationSchema();
    const { rows } = await query(
      `SELECT l.*, n.title, n.category
       FROM notification_delivery_logs l
       LEFT JOIN notifications n ON n.id = l.notification_id
       ORDER BY l.created_at DESC
       LIMIT 100`
    );
    return res.json({ success: true, data: rows });
  }
};
