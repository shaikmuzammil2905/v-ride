import React, { useState } from 'react';
import {
  ArrowLeft, Bell, CheckCheck, ChevronRight, Copy, Check, Tag, Ticket, UtensilsCrossed, Settings
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiRequest } from '../../services/api';
import NotificationTicketDetails, { NotificationMetaSummary } from '../common/NotificationTicketDetails';
import NotificationPreferencesPanel from '../common/NotificationPreferencesPanel';

const extractPromoCode = (notif) => {
  if (!notif) return null;
  if (notif.code) return String(notif.code).trim().toUpperCase();
  const text = `${notif.title || ''} ${notif.desc || ''} ${notif.message || ''}`;
  const match = text.match(/(?:use\s+code|promo\s+code|coupon\s+code|code)\s*[:\-]\s*([A-Z0-9_-]{3,24})/i);
  return match ? match[1].toUpperCase() : null;
};

export const NotificationsScreen = ({ onBack, onNavigate }) => {
  const { notifications, setNotifications, user, t } = useApp();
  const [selectedNotif, setSelectedNotif] = useState(null);
  const [showPrefs, setShowPrefs] = useState(false);
  const [copiedCode, setCopiedCode] = useState('');
  const [filterTab, setFilterTab] = useState('all'); // 'all' | 'unread' | 'read'

  const allNotifications = notifications || [];
  const unreadCount = allNotifications.filter((n) => !n.read).length;
  const readCount = allNotifications.length - unreadCount;
  const filteredNotifications = allNotifications.filter((n) => {
    if (filterTab === 'unread') return !n.read;
    if (filterTab === 'read') return Boolean(n.read);
    return true;
  });

  const handleOpenDetail = (notif) => {
    setSelectedNotif(notif);
    setCopiedCode('');
    setNotifications((prev) =>
      prev.map((n) => (n.id === notif.id ? { ...n, read: true } : n))
    );
    if (notif?.id) {
      apiRequest(`/notifications/${notif.id}/read`, { method: 'PUT' });
    }
  };

  const handleMarkAllRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    apiRequest('/notifications/mark-all-read', { method: 'PUT' });
  };

  const handleCopyCode = async (code) => {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = code;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(''), 2500);
  };

  const activeCode = selectedNotif ? extractPromoCode(selectedNotif) : null;
  const isPromo = selectedNotif
    ? Boolean(activeCode) || /offer|coupon|discount|% off|flat ₹/i.test(`${selectedNotif.title || ''} ${selectedNotif.desc || ''}`)
    : false;

  return (
    <div className="min-h-screen bg-[#F5F6F8] flex flex-col pb-24">
      {/* Top Bar */}
      <header className="bg-[#10151F] text-white px-4 py-3.5 flex items-center justify-between sticky top-0 z-30 shadow-md">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => {
              if (showPrefs) {
                setShowPrefs(false);
              } else if (selectedNotif) {
                setSelectedNotif(null);
              } else {
                onBack();
              }
            }}
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 flex items-center justify-center active:scale-95 transition cursor-pointer shrink-0"
            aria-label="Back"
          >
            <ArrowLeft className="w-4 h-4 text-white" />
          </button>
          <div className="min-w-0">
            <h1 className="font-black text-sm tracking-wide text-white truncate">
              {showPrefs ? 'Notification Preferences' : selectedNotif ? t('notification_details', 'Notification Details') : t('notifications', 'Notifications')}
            </h1>
            <p className="text-[11px] text-gray-400 font-medium">
              {showPrefs
                ? 'Push, WhatsApp, SMS & Email settings'
                : selectedNotif
                  ? selectedNotif.time || 'Recent'
                  : `${notifications?.length || 0} total · ${unreadCount} unread`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!selectedNotif && !showPrefs && unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#FFD000]/15 border border-[#FFD000]/30 text-[#FFD000] text-[11px] font-black active:scale-95 transition cursor-pointer shrink-0"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>{t('mark_all_read', 'Mark all read')}</span>
            </button>
          )}
          {!selectedNotif && (
            <button
              type="button"
              onClick={() => setShowPrefs((p) => !p)}
              className={`w-9 h-9 rounded-xl border flex items-center justify-center active:scale-95 transition cursor-pointer shrink-0 ${
                showPrefs ? 'bg-[#FFD000] border-[#FFD000] text-[#10151F]' : 'bg-white/10 hover:bg-white/15 border-white/10 text-white'
              }`}
              title="Notification Preferences"
            >
              <Settings className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {/* Content */}
      <div className="flex-1 p-4 space-y-3">
        {showPrefs ? (
          <NotificationPreferencesPanel userId={user?.id} />
        ) : selectedNotif ? (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3.5 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${
                    isPromo
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-blue-50 text-blue-700'
                  }`}
                >
                  {isPromo ? <Tag className="w-3 h-3" /> : <Bell className="w-3 h-3" />}
                  <span>{activeCode ? 'Coupon Code' : isPromo ? 'Special Offer' : 'Update'}</span>
                </span>
                <span className="text-[11px] font-bold text-gray-400">
                  {selectedNotif.time || 'Recent'}
                </span>
              </div>

              <div>
                <h2 className="font-black text-base text-gray-900 leading-snug">
                  {selectedNotif.title}
                </h2>
                <p className="text-xs text-gray-600 mt-2 leading-relaxed whitespace-pre-line">
                  {selectedNotif.desc || selectedNotif.message || 'No additional details provided.'}
                </p>
              </div>

              {activeCode && (
                <div className="rounded-2xl bg-amber-50/90 border-2 border-dashed border-amber-400 p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-wider text-amber-800 flex items-center gap-1">
                      <Ticket className="w-3.5 h-3.5" />
                      Promo Code (Tap to Copy)
                    </span>
                    <span className="text-[10px] font-bold text-amber-700">Apply at Checkout</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 bg-white rounded-xl border border-amber-200 px-3.5 py-2.5">
                    <span className="font-black text-base tracking-widest text-gray-900 select-all">
                      {activeCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyCode(activeCode)}
                      className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black transition active:scale-95 cursor-pointer ${
                        copiedCode === activeCode
                          ? 'bg-emerald-500 text-white'
                          : 'bg-[#10151F] text-[#FFD000] hover:bg-black'
                      }`}
                    >
                      {copiedCode === activeCode ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>{t('copied', 'Copied!')}</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>{t('copy_code', 'Copy Code')}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {isPromo && onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('food')}
                  className="w-full py-3 rounded-xl bg-[#FFD000] hover:bg-amber-400 text-[#10151F] font-black text-xs flex items-center justify-center gap-2 shadow-xs active:scale-95 transition cursor-pointer"
                >
                  <UtensilsCrossed className="w-4 h-4" />
                  <span>{t('browse_food_offer', 'Browse Food & Apply Offer')}</span>
                </button>
              )}

              <NotificationMetaSummary notif={selectedNotif} hideCodeBox={Boolean(activeCode)} />
              <NotificationTicketDetails notif={selectedNotif} />
            </div>
          </div>
        ) : (
          <>
            {/* All / Unread / Read Filter Tabs */}
            <div className="grid grid-cols-3 gap-1.5 bg-white p-1.5 rounded-2xl border border-gray-200 shadow-xs">
              {[
                { id: 'all', label: 'All', count: allNotifications.length },
                { id: 'unread', label: 'Unread', count: unreadCount },
                { id: 'read', label: 'Read', count: readCount }
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setFilterTab(t.id)}
                  className={`py-2 rounded-xl text-xs font-black transition flex items-center justify-center gap-1.5 cursor-pointer ${
                    filterTab === t.id
                      ? 'bg-[#10151F] text-[#FFD000] shadow-xs'
                      : 'text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  <span>{t.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                      filterTab === t.id
                        ? 'bg-[#FFD000]/20 text-[#FFD000]'
                        : 'bg-gray-100 text-gray-500'
                    }`}
                  >
                    {t.count}
                  </span>
                </button>
              ))}
            </div>

            {filteredNotifications.length === 0 ? (
              <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center space-y-2 mt-2">
                <Bell className="w-8 h-8 text-gray-300 mx-auto" />
                <p className="text-sm font-black text-gray-700">
                  {filterTab === 'unread'
                    ? 'All caught up!'
                    : filterTab === 'read'
                      ? 'No read notifications yet'
                      : 'No notifications yet'}
                </p>
                <p className="text-xs text-gray-400">
                  {filterTab === 'unread'
                    ? 'You have read all your notifications.'
                    : 'New offers, coupons, and order updates will appear here.'}
                </p>
              </div>
            ) : (
              filteredNotifications.map((n) => {
                const code = extractPromoCode(n);
                const isUnread = !n.read;
                return (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => handleOpenDetail(n)}
                    className={`w-full text-left p-3.5 rounded-2xl border transition active:scale-[0.99] cursor-pointer flex items-center justify-between gap-3 ${
                      isUnread
                        ? 'bg-[#FFF8DB] border-[#FFD000] border-l-4 border-l-[#F59E0B] shadow-xs'
                        : 'bg-white border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2 min-w-0">
                        {isUnread && (
                          <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                        )}
                        <h3
                          className={`text-xs sm:text-sm truncate ${
                            isUnread ? 'font-black text-gray-900' : 'font-semibold text-gray-800'
                          }`}
                        >
                          {n.title}
                        </h3>
                      </div>
                      <p className="text-xs text-gray-600 line-clamp-2 leading-snug">
                        {n.desc || n.message}
                      </p>
                      <div className="flex items-center gap-2 pt-0.5 flex-wrap">
                        <span className="text-[10px] font-bold text-gray-400">{n.time || 'Recent'}</span>
                        {code && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-100 border border-dashed border-amber-400 text-amber-900 text-[10px] font-black tracking-wider">
                            CODE: {code}
                          </span>
                        )}
                        <span className="text-[10px] font-bold text-blue-600">Tap for details →</span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-400 shrink-0" />
                  </button>
                );
              })
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default NotificationsScreen;
