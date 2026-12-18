import React, { useState, useEffect } from 'react';
import { Bell, MessageCircle, Mail, Smartphone, Check } from 'lucide-react';
import { apiRequest } from '../../services/api';

const CHANNELS = [
  { key: 'push_enabled', label: 'Push Notifications', desc: 'Instant app & browser alerts', icon: Bell },
  { key: 'whatsapp_enabled', label: 'WhatsApp Alerts', desc: 'Order, booking & payout updates', icon: MessageCircle },
  { key: 'sms_enabled', label: 'SMS Alerts', desc: 'Critical OTP, payment & withdrawal SMS', icon: Smartphone },
  { key: 'email_enabled', label: 'Email Alerts', desc: 'Receipts, approvals & summaries', icon: Mail }
];

const CATEGORIES = [
  { key: 'order_alerts', label: 'New Order Alerts' },
  { key: 'booking_alerts', label: 'Booking Notifications' },
  { key: 'payment_alerts', label: 'Payment Confirmations' },
  { key: 'withdrawal_alerts', label: 'Withdrawal Updates' },
  { key: 'stock_alerts', label: 'Low-Stock Alerts' },
  { key: 'enquiry_alerts', label: 'Customer Enquiries' },
  { key: 'approval_alerts', label: 'Product & Offer Approvals' },
  { key: 'announcements', label: 'Admin Announcements' }
];

export const NotificationPreferencesPanel = ({ userId }) => {
  const [prefs, setPrefs] = useState(null);
  const [savingKey, setSavingKey] = useState(null);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      const res = await apiRequest(`/notifications/preferences${userId ? `?userId=${encodeURIComponent(userId)}` : ''}`);
      if (mounted && res?.success && res.data) {
        setPrefs(res.data);
      } else if (mounted) {
        setPrefs({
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
        });
      }
    };
    load();
    return () => { mounted = false; };
  }, [userId]);

  const toggle = async (key) => {
    if (!prefs) return;
    const nextVal = !prefs[key];
    setPrefs((p) => ({ ...p, [key]: nextVal }));
    setSavingKey(key);
    await apiRequest('/notifications/preferences', {
      method: 'PUT',
      body: JSON.stringify({ userId, [key]: nextVal })
    });
    setSavingKey(null);
  };

  if (!prefs) {
    return (
      <div className="bg-white rounded-2xl border border-gray-200 p-6 text-center text-xs font-bold text-gray-500">
        Loading notification preferences...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3 shadow-xs">
        <div>
          <h3 className="font-black text-sm text-gray-900">Delivery Channels</h3>
          <p className="text-[11px] text-gray-500 font-medium">Choose how V RIDE sends you alerts</p>
        </div>
        <div className="space-y-2">
          {CHANNELS.map((ch) => {
            const Icon = ch.icon;
            const enabled = prefs[ch.key] !== false;
            return (
              <button
                key={ch.key}
                type="button"
                onClick={() => toggle(ch.key)}
                className={`w-full flex items-center justify-between gap-3 p-3 rounded-xl border transition cursor-pointer text-left ${
                  enabled ? 'bg-amber-50/50 border-amber-200' : 'bg-gray-50 border-gray-200 opacity-75'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${enabled ? 'bg-[#FFD000] text-[#10151F]' : 'bg-gray-200 text-gray-500'}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-black text-xs text-gray-900">{ch.label}</p>
                    <p className="text-[10px] text-gray-500 font-medium">{ch.desc}</p>
                  </div>
                </div>
                <span className={`w-9 h-5 rounded-full p-0.5 flex items-center transition-colors shrink-0 ${enabled ? 'bg-emerald-500 justify-end' : 'bg-gray-300 justify-start'}`}>
                  <span className="w-4 h-4 rounded-full bg-white shadow-xs" />
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3 shadow-xs">
        <div>
          <h3 className="font-black text-sm text-gray-900">Alert Categories</h3>
          <p className="text-[11px] text-gray-500 font-medium">Enable or mute specific notification types</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {CATEGORIES.map((cat) => {
            const enabled = prefs[cat.key] !== false;
            return (
              <button
                key={cat.key}
                type="button"
                onClick={() => toggle(cat.key)}
                className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-left transition cursor-pointer ${
                  enabled ? 'bg-white border-emerald-200' : 'bg-gray-50 border-gray-200 text-gray-400'
                }`}
              >
                <span className="text-xs font-bold text-gray-800 truncate">{cat.label}</span>
                <span className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 ${enabled ? 'bg-emerald-500 text-white' : 'bg-gray-200 text-transparent'}`}>
                  <Check className="w-3 h-3" />
                </span>
              </button>
            );
          })}
        </div>
        {savingKey && <p className="text-[10px] font-bold text-emerald-600">Saved preference ✓</p>}
      </div>
    </div>
  );
};

export default NotificationPreferencesPanel;
