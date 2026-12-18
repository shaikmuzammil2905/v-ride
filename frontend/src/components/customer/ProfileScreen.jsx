import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  User, Star, ChevronRight, HelpCircle, Package,
  CreditCard, Clock, Shield, Gift, Award, Ticket,
  LogOut, Phone, MapPin, CheckCircle2, ChevronLeft,
  Settings, ShoppingBag, Bike, X, Camera, Mail, ArrowLeft
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiRequest, uploadMediaToS3 } from '../../services/api';
import CustomSelect from '../common/CustomSelect';

export const ProfileScreen = ({ onNavigate }) => {
  const navigate = useNavigate();
  const { currentUser, setCurrentUser, logoutSession, appLanguage, setAppLanguage, t } = useApp();
  const userName = currentUser?.name || 'Sri Latha';
  const userPhone = currentUser?.phone || '+91 98765 43210';
  const referralCode = `VRIDE-${(userName || 'USER').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6) || 'USER'}99`;
  const [rideCount, setRideCount] = useState(0);
  const [foodCount, setFoodCount] = useState(0);
  const [passActive, setPassActive] = useState(() => localStorage.getItem('vride_power_pass') === '1');
  const [copiedRef, setCopiedRef] = useState(false);
  const [showReferModal, setShowReferModal] = useState(false);
  const [showPassModal, setShowPassModal] = useState(false);
  const [activeInfoModal, setActiveInfoModal] = useState(null); // 'safety' | 'rewards' | 'settings'
  const [notifEnabled, setNotifEnabled] = useState(() => localStorage.getItem('vride_pref_notif') !== '0');
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [showVerifiedInfo, setShowVerifiedInfo] = useState(false);
  const [showEditProfile, setShowEditProfile] = useState(false);
  const [editName, setEditName] = useState(userName);
  const [editEmail, setEditEmail] = useState(currentUser?.email || '');
  const [editAvatar, setEditAvatar] = useState(currentUser?.avatar || '');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [editError, setEditError] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [language, setLanguage] = useState(() => localStorage.getItem('vride_pref_lang') || 'English');
  const [liveCoupons, setLiveCoupons] = useState([]);

  useEffect(() => {
    apiRequest('/cms/coupons').then((res) => {
      if (res?.success && Array.isArray(res.coupons)) {
        setLiveCoupons(res.coupons.filter((c) => c.active !== false));
      }
    }).catch(() => {});
  }, []);

  useEffect(() => {
    const uid = currentUser?.id || 'usr_srilatha';
    Promise.all([
      apiRequest(`/rides?userId=${encodeURIComponent(uid)}`),
      apiRequest(`/food/orders?userId=${encodeURIComponent(uid)}`)
    ]).then(([rRes, fRes]) => {
      if (rRes?.success && Array.isArray(rRes.rides)) setRideCount(rRes.rides.length);
      if (fRes?.success && Array.isArray(fRes.orders)) setFoodCount(fRes.orders.length);
    });
  }, [currentUser?.id]);

  // V RIDE Profile Menu Items matching image copy 31.png
  const profileMenuItems = [
    {
      id: 'help',
      title: t('help_support', 'Help & Support'),
      icon: HelpCircle,
      action: () => onNavigate && onNavigate('support')
    },
    {
      id: 'payment',
      title: t('payments_upi', 'Payments & UPI'),
      icon: CreditCard,
      action: () => onNavigate && onNavigate('wallet')
    },
    {
      id: 'orders',
      title: t('order_history', 'Orders & Rides History'),
      icon: Clock,
      action: () => onNavigate && onNavigate('orders')
    },
    {
      id: 'safety',
      title: t('safety_sos', 'Safety & Emergency SOS'),
      icon: Shield,
      action: () => setActiveInfoModal('safety')
    },
    {
      id: 'refer',
      title: t('refer_earn', 'Refer and Earn'),
      badge: t('get_50', 'Get ₹50'),
      icon: Gift,
      action: () => setShowReferModal(true)
    },
    {
      id: 'rewards',
      title: t('my_rewards', 'My Rewards'),
      icon: Award,
      action: () => setActiveInfoModal('rewards')
    },
    {
      id: 'pass',
      title: t('power_pass', 'Power Pass'),
      icon: Ticket,
      action: () => setShowPassModal(true)
    },
    {
      id: 'settings',
      title: t('settings', 'Settings'),
      icon: Settings,
      action: () => setActiveInfoModal('settings')
    }
  ];

  return (
    <div className="flex flex-col bg-[#f8f9fa] pb-2 select-none">
      {/* ============================================================ */}
      {/* 1. DARK HEADER WITH YELLOW WAVE                             */}
      {/* EXACT MATCH TO image copy 31.png                             */}
      {/* ============================================================ */}
      <div className="relative bg-[#0b0e14] text-white pt-4 pb-6 px-4 overflow-hidden">
        {/* Glow */}
        <div className="absolute -top-12 -right-12 w-44 h-44 bg-[#FFD600]/15 rounded-full blur-3xl pointer-events-none"></div>

        <div className="flex items-center justify-between relative z-10">
          <div className="flex items-center gap-3">
            <button
              onClick={() => onNavigate && onNavigate('home')}
              className="p-1.5 rounded-full glass-btn-dark hover:bg-white/10 text-white transition active:scale-95"
              aria-label="Go back"
            >
              <ChevronLeft className="w-5 h-5 stroke-[2.2]" />
            </button>
            <h1 className="text-lg font-black text-white">{t('nav_profile', 'Profile')}</h1>
          </div>

          <span className="glass-btn-yellow px-2.5 py-0.5 rounded-full text-black font-black text-[10px] uppercase">
            {t('vride_verified', 'V RIDE Verified')}
          </span>
        </div>

        {/* Bottom Yellow Accent Wave */}
        <div className="absolute bottom-0 left-0 right-0 h-1.5 bg-[#FFD600]"></div>
      </div>

      <div className="p-3.5 space-y-3">
        {/* ============================================================ */}
        {/* 2. USER PROFILE HERO CARD                                    */}
        {/* ============================================================ */}
        <div className="p-4 rounded-3xl bg-white border border-gray-100 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3.5">
              <div className="w-14 h-14 rounded-full overflow-hidden ring-3 ring-[#FFD600] shadow-sm">
                <img
                  src={currentUser?.avatar || 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80'}
                  alt={userName}
                  className="w-full h-full object-cover"
                />
              </div>
              <div>
                <h2 className="font-black text-base text-gray-900">{userName}</h2>
                <p className="text-xs text-gray-500 font-semibold">{userPhone}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setEditName(userName);
                setEditEmail(currentUser?.email || '');
                setEditAvatar(currentUser?.avatar || '');
                setEditError('');
                setShowEditProfile(true);
              }}
              className="glass-btn-yellow px-3 py-1.5 rounded-full text-black font-black text-[10px] flex items-center gap-1 active:scale-95"
            >
              <span>{t('edit_profile', 'Edit Profile')}</span>
              <ChevronRight className="w-3 h-3 stroke-[3]" />
            </button>
          </div>

          {showVerifiedInfo && (
            <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-800 flex items-center justify-between">
              <span>Account verified via phone OTP.</span>
              <button type="button" onClick={() => setShowVerifiedInfo(false)} className="text-emerald-700 font-black">✕</button>
            </div>
          )}

          {/* Stats Row */}
          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-gray-100 text-center">
            <div
              onClick={() => setShowVerifiedInfo(true)}
              className="p-2 rounded-2xl bg-[#FFFBE6] border border-yellow-200 cursor-pointer"
            >
              <span className="text-xs font-black text-black block">{t('active_status', '✔ Active')}</span>
              <span className="text-[9px] text-gray-600 font-bold block">{t('account_status', 'Account Status')}</span>
            </div>
            <div className="p-2 rounded-2xl bg-[#FFFBE6] border border-yellow-200">
              <span className="text-xs font-black text-black block">🛵 {rideCount}</span>
              <span className="text-[9px] text-gray-600 font-bold block">{t('total_rides', 'Total Rides')}</span>
            </div>
            <div className="p-2 rounded-2xl bg-[#FFFBE6] border border-yellow-200">
              <span className="text-xs font-black text-black block">🍲 {foodCount}</span>
              <span className="text-[9px] text-gray-600 font-bold block">{t('food_orders', 'Food Orders')}</span>
            </div>
          </div>
        </div>

        {/* ============================================================ */}
        {/* 3. MENU LIST WITH YELLOW CIRCULAR ICONS                      */}
        {/* ============================================================ */}
        <div className="bg-white rounded-3xl border border-gray-100 shadow-sm divide-y divide-gray-100 overflow-hidden">
          {profileMenuItems.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.id}
                onClick={item.action}
                className="flex items-center justify-between p-3.5 hover:bg-yellow-50/50 cursor-pointer transition active:scale-99"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-[#FFFBE6] text-black border border-yellow-300 flex items-center justify-center shadow-2xs">
                    <Icon className="w-4 h-4 stroke-[2.2]" />
                  </div>
                  <span className="font-extrabold text-xs text-gray-900">{item.title}</span>
                </div>

                <div className="flex items-center gap-2">
                  {item.badge && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">
                      {item.badge}
                    </span>
                  )}
                  <ChevronRight className="w-4 h-4 text-gray-400" />
                </div>
              </div>
            );
          })}
        </div>

        {/* LOGOUT BUTTON */}
        <div className="pt-2">
          <button
            type="button"
            onClick={() => setShowLogoutConfirm(true)}
            className="glass-btn-dark w-full py-3.5 rounded-2xl text-white font-black text-xs flex items-center justify-center gap-2 active:scale-95"
          >
            <LogOut className="w-4 h-4" />
            <span>{t('sign_out', 'Sign Out of V RIDE')}</span>
          </button>
        </div>
      </div>

      {showLogoutConfirm && (
        <div className="fixed inset-0 z-[1100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xs w-full p-5 space-y-3 text-center">
            <h3 className="font-black text-sm text-gray-900">Sign Out of V RIDE?</h3>
            <p className="text-xs text-gray-500">You will need to sign in again to book rides or order food.</p>
            <div className="flex gap-2 pt-1">
              <button type="button" onClick={() => setShowLogoutConfirm(false)} className="flex-1 py-2.5 rounded-xl bg-gray-100 text-xs font-bold text-gray-700">Cancel</button>
              <button
                type="button"
                onClick={async () => {
                  setShowLogoutConfirm(false);
                  await logoutSession();
                  navigate('/login/customer', { replace: true });
                }}
                className="flex-1 py-2.5 rounded-xl bg-red-600 text-xs font-black text-white"
              >
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {showEditProfile && (
        <div className="fixed inset-0 z-[1100] bg-[#F5F6F8] flex flex-col">
          <header className="relative bg-[#0b0e14] text-white px-4 py-3.5 flex items-center justify-between shrink-0 shadow-md">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setShowEditProfile(false)}
                className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 flex items-center justify-center active:scale-95 transition cursor-pointer"
                aria-label="Back"
              >
                <ArrowLeft className="w-4 h-4 text-white" />
              </button>
              <div>
                <h2 className="font-black text-sm text-white">{t('edit_profile', 'Edit Profile')}</h2>
                <p className="text-[10px] text-gray-400">Update your photo, name &amp; email</p>
              </div>
            </div>
            <div className="absolute bottom-0 left-0 right-0 h-1 bg-[#FFD600]" />
          </header>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setEditError('');
              if (!editName.trim()) {
                setEditError('Full name is required.');
                return;
              }
              setSavingProfile(true);
              const payload = {
                name: editName.trim(),
                email: editEmail.trim(),
                ...(editAvatar ? { avatar: editAvatar } : {})
              };
              const res = await apiRequest('/auth/profile', {
                method: 'PUT',
                body: JSON.stringify(payload)
              });
              setSavingProfile(false);
              if (res?.success) {
                const updated = res.user || {};
                setCurrentUser?.((prev) => ({
                  ...prev,
                  name: updated.name || payload.name,
                  email: updated.email ?? payload.email,
                  avatar: updated.avatar || payload.avatar || prev?.avatar
                }));
                setShowEditProfile(false);
              } else {
                setEditError(res?.message || 'Unable to save profile right now.');
              }
            }}
            className="flex-1 overflow-y-auto p-4 space-y-4 max-w-md w-full mx-auto"
          >
            {/* Avatar Card */}
            <div className="bg-white rounded-3xl border border-gray-200 p-5 flex flex-col items-center gap-3 shadow-xs">
              <div className="relative">
                <img
                  src={editAvatar || currentUser?.avatar || 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80'}
                  alt={editName || userName}
                  className="w-24 h-24 rounded-full object-cover ring-4 ring-[#FFD600] shadow-md bg-gray-100"
                />
                <label className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-[#10151F] text-[#FFD000] border-2 border-white flex items-center justify-center shadow-md cursor-pointer hover:scale-105 transition">
                  <Camera className="w-4 h-4" />
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={uploadingAvatar}
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      setUploadingAvatar(true);
                      try {
                        const up = await uploadMediaToS3(f, 'customer-avatars');
                        const url = up?.url || up?.data?.url || up?.fileUrl || '';
                        if (url && /^(https?:\/\/|data:|\/)/i.test(url)) {
                          setEditAvatar(url);
                        } else {
                          const reader = new FileReader();
                          reader.onload = () => setEditAvatar(String(reader.result || ''));
                          reader.readAsDataURL(f);
                        }
                      } finally {
                        setUploadingAvatar(false);
                        e.target.value = '';
                      }
                    }}
                  />
                </label>
              </div>
              <p className="text-[11px] font-bold text-gray-500">
                {uploadingAvatar ? 'Uploading photo...' : 'Tap camera icon to change photo'}
              </p>
            </div>

            {/* Personal Details Card */}
            <div className="bg-white rounded-3xl border border-gray-200 p-4 space-y-3.5 shadow-xs">
              <div>
                <label className="text-[10px] font-black uppercase text-gray-500 block mb-1">Full Name *</label>
                <div className="relative">
                  <User className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder="Enter your full name"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-gray-200 text-xs font-bold text-gray-900 focus:outline-none focus:border-[#FFD000]"
                  />
                </div>
              </div>

              <div>
                <label className="text-[10px] font-black uppercase text-gray-500 block mb-1">Email Address</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    placeholder="Enter your email"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-gray-200 text-xs font-bold text-gray-900 focus:outline-none focus:border-[#FFD000]"
                  />
                </div>
              </div>

              <div>
                <label className="text-[10px] font-black uppercase text-gray-500 block mb-1">Mobile Number</label>
                <div className="flex items-center justify-between px-3 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-xs font-bold text-gray-700">
                  <span className="flex items-center gap-2">
                    <Phone className="w-3.5 h-3.5 text-gray-400" />
                    {userPhone}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-black inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" /> Verified
                  </span>
                </div>
              </div>

              {editError && (
                <p className="text-[11px] font-bold text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                  {editError}
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setShowEditProfile(false)}
                className="py-3 rounded-2xl bg-white border border-gray-200 text-gray-700 font-black text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingProfile || uploadingAvatar}
                className="py-3 rounded-2xl bg-[#FFD000] hover:bg-amber-400 text-[#10151F] font-black text-xs shadow-sm cursor-pointer disabled:opacity-60"
              >
                {savingProfile ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* REFER MODAL */}
      {showReferModal && (
        <div
          onClick={(e) => { if (e.target === e.currentTarget) setShowReferModal(false); }}
          className="fixed inset-0 z-[1100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="relative bg-white rounded-3xl max-w-sm w-full p-5 space-y-3 text-center">
            <button
              type="button"
              onClick={() => setShowReferModal(false)}
              aria-label="Close referral modal"
              className="absolute top-3.5 right-3.5 p-1.5 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="w-14 h-14 rounded-full bg-yellow-100 text-3xl mx-auto flex items-center justify-center">
              🎁
            </div>
            <h3 className="font-black text-base text-gray-900">Refer Friends, Earn ₹50</h3>
            <p className="text-xs text-gray-500">
              Share your referral code with friends and family. When they take their first ride or order food, you both get ₹50 cash in your V RIDE Wallet!
            </p>
            <div className="p-3 bg-gray-100 rounded-2xl font-mono font-black text-sm text-black">
              {referralCode}
            </div>
            <button
              onClick={() => {
                navigator.clipboard?.writeText(referralCode);
                setCopiedRef(true);
                setTimeout(() => { setCopiedRef(false); setShowReferModal(false); }, 1200);
              }}
              className="glass-btn-yellow w-full py-3 rounded-2xl text-black font-black text-xs"
            >
              {copiedRef ? 'Copied!' : 'Copy Referral Code'}
            </button>
          </div>
        </div>
      )}

      {/* PASS MODAL */}
      {showPassModal && (
        <div className="fixed inset-0 z-[1100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-5 space-y-3 text-center">
            <div className="w-14 h-14 rounded-full bg-yellow-100 text-3xl mx-auto flex items-center justify-center">
              ⚡
            </div>
            <h3 className="font-black text-base text-gray-900">V RIDE Power Pass</h3>
            <p className="text-xs text-gray-500">
              Save up to ₹400 every month on Hyderabad rides and free food deliveries with Power Pass!
            </p>
            <div className="p-3 bg-yellow-50 border border-yellow-300 rounded-2xl text-xs font-bold text-gray-800">
              ₹99 / month · 10 Discount Coupons · Zero Surge Fare
            </div>
            {passActive && (
              <p className="text-xs font-black text-emerald-700">✓ V RIDE Power Pass is Active on your account</p>
            )}
            <div className="flex gap-2">
              <button
                onClick={() => setShowPassModal(false)}
                className="flex-1 py-3 rounded-2xl bg-gray-100 text-gray-800 font-bold text-xs"
              >
                Close
              </button>
              <button
                onClick={() => {
                  const next = !passActive;
                  setPassActive(next);
                  localStorage.setItem('vride_power_pass', next ? '1' : '0');
                }}
                className="glass-btn-yellow flex-1 py-3 rounded-2xl text-black font-black text-xs"
              >
                {passActive ? 'Deactivate Pass' : 'Activate Pass'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* IN-APP SAFETY / REWARDS / SETTINGS MODALS (REPLACES BROWSER ALERTS) */}
      {activeInfoModal && (
        <div className="fixed inset-0 z-[1100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-5 space-y-3.5">
            <div className="flex items-center justify-between pb-2 border-b border-gray-100">
              <h3 className="font-black text-sm text-gray-900 uppercase">
                {activeInfoModal === 'safety'
                  ? 'Safety & Emergency SOS'
                  : activeInfoModal === 'rewards'
                    ? 'My Rewards & Coupons'
                    : t('app_settings', 'App Settings')}
              </h3>
              <button
                onClick={() => setActiveInfoModal(null)}
                className="w-7 h-7 rounded-full bg-gray-100 flex items-center justify-center text-xs font-bold"
              >
                ✕
              </button>
            </div>

            {activeInfoModal === 'safety' && (
              <div className="space-y-2.5 text-xs">
                <div className="p-3 rounded-2xl bg-red-50 border border-red-200 text-red-900 font-bold">
                  🚨 24/7 Police Emergency SOS: Call 112
                </div>
                <p className="text-gray-600">
                  All V RIDE partners are police-verified with live GPS route sharing and OTP-protected trip starts.
                </p>
                <a
                  href="tel:112"
                  className="block w-full text-center py-3 rounded-2xl bg-red-600 text-white font-black"
                >
                  Call Emergency 112
                </a>
              </div>
            )}

            {activeInfoModal === 'rewards' && (
              <div className="space-y-2.5 text-xs">
                <div className="p-3 rounded-2xl bg-yellow-50 border border-yellow-300 flex justify-between items-center">
                  <span className="font-black">V RIDE Coins</span>
                  <span className="text-base font-black text-black">250 Coins</span>
                </div>
                {liveCoupons.length === 0 ? (
                  <div className="p-4 rounded-2xl bg-gray-50 border border-dashed border-gray-200 text-center text-gray-500 font-semibold">
                    No active promo coupons right now.
                  </div>
                ) : (
                  liveCoupons.map((c) => (
                    <div key={c.id || c.code} className="p-3 rounded-2xl bg-gray-50 border border-gray-200 flex items-center justify-between gap-2">
                      <div>
                        <span className="font-black block">{c.code}</span>
                        <span className="text-[11px] text-gray-500">
                          {c.title || (c.discount_type === 'flat' ? `Flat ₹${c.discount_value} OFF` : `${c.discount_value}% OFF`)}
                          {Number(c.min_order) > 0 ? ` · Min ₹${c.min_order}` : ''}
                        </span>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-black shrink-0">
                        Active
                      </span>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeInfoModal === 'settings' && (
              <div className="space-y-3 text-xs">
                <div>
                  <label className="font-bold text-gray-500 block mb-1">{t('app_language', 'App Language')}</label>
                  <CustomSelect
                    value={appLanguage}
                    onChange={(val) => setAppLanguage(val)}
                    options={[
                      { value: 'English', label: 'English' },
                      { value: 'Telugu (తెలుగు)', label: 'Telugu (తెలుగు)' },
                      { value: 'Hindi (हिन्दी)', label: 'Hindi (हिन्दी)' }
                    ]}
                  />
                </div>
                <label className="flex items-center justify-between p-3 rounded-xl bg-gray-50 border border-gray-200 font-bold">
                  <span>{t('push_notifications', 'Push Notifications')}</span>
                  <input
                    type="checkbox"
                    checked={notifEnabled}
                    onChange={(e) => {
                      setNotifEnabled(e.target.checked);
                      localStorage.setItem('vride_pref_notif', e.target.checked ? '1' : '0');
                    }}
                    className="w-4 h-4 accent-black"
                  />
                </label>
              </div>
            )}

            <button
              onClick={() => setActiveInfoModal(null)}
              className="glass-btn-yellow w-full py-2.5 rounded-2xl text-black font-black text-xs"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProfileScreen;
