import React, { useState } from 'react';
import { Bell, Menu, LogOut, CheckCheck, X, ArrowLeft, ChevronRight, Settings, Volume2, VolumeX } from 'lucide-react';
import { apiRequest } from '../../services/api';
import { isSoundEnabled, setSoundEnabled, playNotificationChime } from '../../utils/soundAlerts';
import NotificationTicketDetails, { NotificationMetaSummary } from './NotificationTicketDetails';
import NotificationPreferencesPanel from './NotificationPreferencesPanel';

/**
 * Unified V RIDE Partner Header shared across Rider, Vendor, and Admin panels.
 */
export const PartnerHeader = ({
  roleLabel = 'RIDER',
  userName = '',
  statusDot = null,
  rightSlot = null,
  notifications = [],
  onMarkAllRead,
  onToggleMenu,
  onLogout
}) => {
  const [showNotif, setShowNotif] = useState(false);
  const [selectedNotif, setSelectedNotif] = useState(null);
  const [showPrefs, setShowPrefs] = useState(false);
  const [soundOn, setSoundOn] = useState(() => isSoundEnabled());
  const [filterTab, setFilterTab] = useState('all'); // 'all' | 'unread' | 'read'
  const [localReadIds, setLocalReadIds] = useState(() => new Set());
  const isNotifRead = (n) => Boolean(n.read || n.is_read || localReadIds.has(n.id));
  const unreadCount = notifications.filter((n) => !isNotifRead(n)).length;
  const readCount = notifications.length - unreadCount;
  const filteredNotifications = notifications.filter((n) => {
    if (filterTab === 'unread') return !isNotifRead(n);
    if (filterTab === 'read') return isNotifRead(n);
    return true;
  });

  return (
    <>
      <header className="bg-[#10151F] text-white px-3.5 sm:px-5 pt-[calc(0.625rem+env(safe-area-inset-top,0px))] pb-2.5 border-b border-white/10 flex items-center justify-between gap-3 sticky top-0 z-30 min-h-[60px] shadow-md">
        <div className="flex items-center gap-2.5 min-w-0 flex-1 overflow-hidden">
          {onToggleMenu && (
            <button
              type="button"
              onClick={onToggleMenu}
              className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-white flex items-center justify-center active:scale-95 transition shrink-0 cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
          )}
          <div className="relative w-9 h-9 rounded-xl bg-[#FFD000] text-[#10151F] flex items-center justify-center font-black text-base shrink-0 shadow-sm">
            V
            {statusDot && (
              <span
                className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[#10151F] ${statusDot === 'online' ? 'bg-emerald-400' : 'bg-gray-400'}`}
                title={statusDot === 'online' ? 'On Duty' : 'Off Duty'}
              />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-black text-base tracking-wide text-white leading-none whitespace-nowrap">V RIDE</span>
              <span className="text-[10px] font-black uppercase tracking-wider bg-gradient-to-r from-[#FFD000] to-amber-300 text-[#10151F] px-2.5 py-0.5 rounded-full truncate shadow-xs">
                {roleLabel}
              </span>
            </div>
            {userName && (
              <span className="text-[11px] text-gray-300 font-semibold truncate block mt-0.5 leading-tight">
                {userName}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {rightSlot}

          <button
            type="button"
            onClick={() => {
              const next = !soundOn;
              setSoundOn(next);
              setSoundEnabled(next);
              if (next) playNotificationChime('customer_update');
            }}
            className={`w-9 h-9 rounded-xl border flex items-center justify-center transition active:scale-95 cursor-pointer ${
              soundOn
                ? 'bg-white/10 hover:bg-white/15 border-white/10 text-[#FFD000]'
                : 'bg-white/5 hover:bg-white/10 border-white/10 text-gray-400'
            }`}
            title={soundOn ? 'Notification Sound: ON' : 'Notification Sound: MUTED'}
            aria-label={soundOn ? 'Mute notification sounds' : 'Enable notification sounds'}
          >
            {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowNotif(!showNotif);
                setSelectedNotif(null);
              }}
              className="relative w-9 h-9 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-white flex items-center justify-center transition active:scale-95 cursor-pointer"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#FFD000] text-[#10151F] text-[9px] font-black flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>
          </div>

          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              className="w-9 h-9 rounded-xl bg-white/10 hover:bg-red-500/20 border border-white/10 text-gray-200 hover:text-red-300 flex items-center justify-center transition active:scale-95 cursor-pointer"
              title="Logout"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {showNotif && (
        <div className="fixed inset-0 z-50 bg-[#F5F6F8] text-gray-900 flex flex-col">
          <div className="bg-[#10151F] text-white px-4 py-3.5 flex items-center justify-between gap-3 shrink-0 shadow-md">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => {
                  if (showPrefs) {
                    setShowPrefs(false);
                  } else if (selectedNotif) {
                    setSelectedNotif(null);
                  } else {
                    setShowNotif(false);
                  }
                }}
                className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 flex items-center justify-center active:scale-95 transition cursor-pointer shrink-0"
                aria-label="Back"
              >
                <ArrowLeft className="w-4 h-4 text-white" />
              </button>
              <div className="min-w-0">
                <h2 className="font-black text-sm tracking-wide text-white truncate">
                  {showPrefs ? 'Notification Preferences' : selectedNotif ? 'Notification Details' : 'Notifications'}
                </h2>
                <p className="text-[11px] text-gray-400 font-medium">
                  {showPrefs
                    ? 'Manage Push, WhatsApp, SMS & Email'
                    : selectedNotif
                      ? selectedNotif.time || 'Recent'
                      : `${notifications.length} total · ${unreadCount} unread`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {!selectedNotif && !showPrefs && unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setLocalReadIds(new Set(notifications.map((n) => n.id)));
                    apiRequest('/notifications/mark-all-read', { method: 'PUT' });
                    if (onMarkAllRead) onMarkAllRead();
                  }}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#FFD000]/15 border border-[#FFD000]/30 text-[#FFD000] text-[11px] font-black active:scale-95 transition cursor-pointer shrink-0"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Mark all read</span>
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
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3 max-w-2xl w-full mx-auto">
            {showPrefs ? (
              <NotificationPreferencesPanel />
            ) : selectedNotif ? (
              <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-100 text-amber-800">
                    <Bell className="w-3 h-3" />
                    <span>{/offer|coupon/i.test(selectedNotif.title || '') ? 'Offer & Promo' : /ticket|support/i.test(selectedNotif.title || '') ? 'Support' : 'Notification'}</span>
                  </span>
                  <span className="text-[11px] font-bold text-gray-400 shrink-0">{selectedNotif.time || 'Recent'}</span>
                </div>
                <h3 className="font-black text-base text-gray-900 leading-snug">{selectedNotif.title}</h3>
                <p className="text-xs text-gray-700 leading-relaxed whitespace-pre-line">
                  {selectedNotif.desc || selectedNotif.message || 'No additional details.'}
                </p>
                <NotificationMetaSummary notif={selectedNotif} />
                <NotificationTicketDetails notif={selectedNotif} />
              </div>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-1.5 bg-white p-1.5 rounded-2xl border border-gray-200 shadow-xs">
                  {[
                    { id: 'all', label: 'All', count: notifications.length },
                    { id: 'unread', label: 'Unread', count: unreadCount },
                    { id: 'read', label: 'Read', count: readCount }
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFilterTab(tab.id)}
                      className={`py-2 rounded-xl text-xs font-black transition flex items-center justify-center gap-1.5 cursor-pointer ${
                        filterTab === tab.id ? 'bg-[#10151F] text-[#FFD000]' : 'text-gray-600 hover:bg-gray-50'
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${filterTab === tab.id ? 'bg-[#FFD000]/20 text-[#FFD000]' : 'bg-gray-100 text-gray-600'}`}>
                        {tab.count}
                      </span>
                    </button>
                  ))}
                </div>
                {filteredNotifications.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center space-y-2">
                    <Bell className="w-8 h-8 text-gray-300 mx-auto" />
                    <p className="text-sm font-black text-gray-700">No {filterTab === 'all' ? '' : filterTab} notifications</p>
                  </div>
                ) : (
                  filteredNotifications.map((n) => {
                    const body = n.desc || n.message || '';
                    const isUnread = !isNotifRead(n);
                    return (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          setLocalReadIds((prev) => new Set([...prev, n.id]));
                          setSelectedNotif(n);
                          if (n.id) apiRequest(`/notifications/${n.id}/read`, { method: 'PUT' });
                        }}
                        className={`w-full text-left p-3.5 rounded-2xl border transition active:scale-[0.99] cursor-pointer flex items-center justify-between gap-3 ${
                          isUnread
                            ? 'bg-[#FFF8DB] border-[#FFD000] border-l-4 border-l-[#F59E0B] shadow-xs'
                            : 'bg-white border-gray-200 hover:border-gray-300'
                        }`}
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-2 min-w-0">
                            {isUnread && <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />}
                            <span className={`text-xs sm:text-sm truncate ${isUnread ? 'font-black text-gray-900' : 'font-semibold text-gray-800'}`}>
                              {n.title}
                            </span>
                          </div>
                          {body && <p className="text-xs text-gray-600 line-clamp-2 leading-snug">{body}</p>}
                          <div className="flex items-center gap-2 pt-0.5">
                            <span className="text-[10px] font-bold text-gray-400">{n.time}</span>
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
      )}
    </>
  );
};

export default PartnerHeader;
