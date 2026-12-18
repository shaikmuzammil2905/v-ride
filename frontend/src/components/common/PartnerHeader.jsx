import React, { useState } from 'react';
import { Bell, Menu, LogOut, CheckCheck, X } from 'lucide-react';

/**
 * Unified V RIDE Partner Header shared across Rider, Vendor, and Admin panels.
 */
export const PartnerHeader = ({
  roleLabel = 'RIDER PARTNER',
  userName = 'Raju Kumar',
  rightSlot = null,
  notifications = [],
  onMarkAllRead,
  onToggleMenu,
  onLogout
}) => {
  const [showNotif, setShowNotif] = useState(false);
  const [selectedNotif, setSelectedNotif] = useState(null);
  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <>
      <header className="bg-[#10151F] text-white px-4 py-2.5 border-b border-white/10 flex items-center justify-between sticky top-0 z-30 h-14">
        <div className="flex items-center gap-2.5 min-w-0">
          {onToggleMenu && (
            <button
              type="button"
              onClick={onToggleMenu}
              className="p-1.5 rounded-xl hover:bg-white/10 text-white active:scale-95 transition"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
          )}
          <div className="w-8 h-8 rounded-lg bg-[#FFD000] text-[#10151F] flex items-center justify-center font-black text-base shrink-0 shadow-xs">
            V
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1 min-w-0">
              <span className="font-black text-xs sm:text-sm tracking-wide text-white leading-none whitespace-nowrap">V RIDE</span>
              <span className="text-[8px] font-black uppercase bg-[#FFD000]/20 text-[#FFD000] px-1.5 py-0.5 rounded whitespace-nowrap truncate max-w-[115px] sm:max-w-none">
                {roleLabel}
              </span>
            </div>
            <span className="text-[10px] text-gray-400 font-semibold truncate block mt-0.5">
              {userName}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {rightSlot}

          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowNotif(!showNotif);
                setSelectedNotif(null);
              }}
              className="relative p-2 rounded-xl bg-white/10 hover:bg-white/15 text-white transition active:scale-95"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#FFD000] text-[#10151F] text-[9px] font-black flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>

            {showNotif && (
              <div className="fixed sm:absolute right-3 left-3 sm:left-auto sm:w-80 top-14 sm:top-11 bg-white text-gray-900 rounded-2xl shadow-2xl border border-gray-200 z-50 overflow-hidden">
                <div className="px-4 py-3 bg-[#10151F] text-white flex items-center justify-between">
                  <span className="text-xs font-black">Notifications ({unreadCount} unread)</span>
                  <div className="flex items-center gap-2">
                    {onMarkAllRead && (
                      <button
                        type="button"
                        onClick={onMarkAllRead}
                        className="text-[10px] font-bold text-[#FFD000] flex items-center gap-1 hover:underline"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        <span>Mark all read</span>
                      </button>
                    )}
                    <button type="button" onClick={() => setShowNotif(false)} className="text-gray-400 hover:text-white">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div className="max-h-80 overflow-y-auto divide-y divide-gray-100">
                  {selectedNotif ? (
                    <div className="p-4 space-y-2.5 bg-white">
                      <button
                        type="button"
                        onClick={() => setSelectedNotif(null)}
                        className="text-[11px] font-black text-gray-500 hover:text-gray-900 flex items-center gap-1 cursor-pointer"
                      >
                        ← Back to all notifications
                      </button>
                      <div className="p-3 rounded-xl bg-gray-50 border border-gray-200 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="font-black text-xs text-gray-900">{selectedNotif.title}</h4>
                          <span className="text-[10px] font-semibold text-gray-400 shrink-0">{selectedNotif.time}</span>
                        </div>
                        <p className="text-xs text-gray-700 leading-relaxed whitespace-pre-line">
                          {selectedNotif.desc || selectedNotif.message || 'No additional details.'}
                        </p>
                      </div>
                    </div>
                  ) : notifications.length === 0 ? (
                    <p className="p-4 text-xs text-gray-500 text-center">No notifications yet</p>
                  ) : (
                    notifications.map((n) => {
                      const body = n.desc || n.message || '';
                      return (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => setSelectedNotif(n)}
                          className={`w-full text-left p-3 text-xs transition hover:bg-gray-50 cursor-pointer ${n.read ? 'bg-white' : 'bg-yellow-50/70'}`}
                        >
                          <div className="flex justify-between items-center gap-2">
                            <span className="font-bold text-gray-900 truncate">{n.title}</span>
                            <span className="text-[10px] text-gray-400 shrink-0">{n.time}</span>
                          </div>
                          {body && (
                            <p className="text-[11px] text-gray-600 mt-0.5 line-clamp-2">{body}</p>
                          )}
                          <span className="text-[10px] font-bold text-amber-700 mt-1 inline-block">
                            Tap for details →
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              className="p-2 rounded-xl bg-white/10 hover:bg-red-500/20 text-gray-200 hover:text-red-300 transition active:scale-95"
              title="Logout"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>
    </>
  );
};

export default PartnerHeader;
