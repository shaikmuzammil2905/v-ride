import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  User, Lock, Eye, EyeOff, ArrowRight, ArrowLeft, Bike, Store, UserPlus, Search
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { authApiRequest } from '../../services/api';
import { ForgotPasswordModal, GoogleSignInButton, getDashboardPathForRole } from './AuthShared';
import PartnerOnboarding from './PartnerOnboarding';

/**
 * V RIDE Partner Portal — Restaurant Owner & Rider Partner Login + Onboarding.
 */
export const PartnerLoginPage = () => {
  const navigate = useNavigate();
  const { loginWithSession } = useApp();

  const [selectedRole, setSelectedRole] = useState('vendor'); // 'vendor' | 'rider'
  const [mode, setMode] = useState('login'); // 'login' | 'register' | 'track'
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showForgot, setShowForgot] = useState(false);

  const isVendor = selectedRole === 'vendor';

  const handleSelectRole = (role) => {
    setSelectedRole(role);
    setError('');
  };

  const handlePasswordLogin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const res = await authApiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password, loginPortal: 'partner' })
    });
    setLoading(false);

    if (!res?.success || !res.token || !res.user) {
      setError(res?.message || 'Invalid partner credentials.');
      return;
    }

    if (res.user.role !== selectedRole && ['vendor', 'rider'].includes(res.user.role)) {
      const actualLabel = res.user.role === 'vendor' ? 'Restaurant Owner' : 'Rider Partner';
      setError(`This account belongs to ${actualLabel}. Please select "${actualLabel}" above to login.`);
      return;
    }

    loginWithSession(res.token, res.user);
    if (res.user.status && res.user.status !== 'approved') {
      navigate('/application-status', { replace: true });
      return;
    }
    navigate(getDashboardPathForRole(res.user.role), { replace: true });
  };

  // Register / Onboard or Track Application view
  if (mode === 'register' || mode === 'track') {
    return (
      <div className="min-h-screen bg-[#051225] sm:bg-slate-100 flex items-center justify-center sm:p-4 overflow-x-hidden">
        <div className="w-full sm:max-w-[440px] min-h-screen sm:min-h-0 bg-white sm:rounded-[32px] sm:shadow-2xl overflow-hidden flex flex-col">
          <div className="bg-[#051225] text-white px-5 py-4 flex items-center justify-between">
            <button
              type="button"
              onClick={() => { setMode('login'); setError(''); }}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#FFD000] hover:underline cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Partner Login</span>
            </button>
            <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full border border-[#FFD000]/60 text-[#FFD000]">
              {mode === 'track' ? 'Track Status' : 'Partner Onboard'}
            </span>
          </div>
          <div className="p-5 flex-1 bg-white">
            <PartnerOnboarding
              key={mode + selectedRole}
              initialType={mode === 'track' ? 'track' : (isVendor ? 'restaurant' : 'rider')}
              onBackToLogin={() => setMode('login')}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-[#051225] sm:bg-slate-100 flex items-center justify-center sm:p-4 overflow-x-hidden">
      <div className="relative w-full sm:max-w-[400px] min-h-[100dvh] sm:min-h-0 bg-[#051225] text-white sm:rounded-[32px] sm:shadow-2xl overflow-hidden flex flex-col justify-between">
        {/* Top Partner Portal Illustration Header (pt-10 clears Android status bar/notifications) */}
        <div className="relative bg-[#051225] pt-10 overflow-hidden shrink-0">
          <img
            src="/images/partner-login-header.jpg"
            alt="V RIDE Partner Portal - Rider Partners & Restaurant Owners"
            className="w-full h-auto max-h-44 sm:max-h-48 object-contain object-center block select-none"
          />
          <div className="absolute inset-x-0 bottom-0 h-5 bg-gradient-to-t from-[#051225] to-transparent pointer-events-none" />
        </div>

        {/* Main Partner Login Body */}
        <div className="relative z-10 flex-1 px-5 pt-1 pb-6 flex flex-col justify-center">
          <div className="space-y-2.5">
            {/* Title */}
            <h1 className="text-xl font-black text-center text-white tracking-tight">
              {isVendor ? 'Restaurant Owner Login' : 'Rider Partner Login'}
            </h1>

            {/* 2 Role Selection Buttons (Restaurant Owner | Rider Partner) */}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleSelectRole('vendor')}
                className={`rounded-2xl py-2.5 px-3 border-2 flex items-center justify-center gap-2.5 transition cursor-pointer ${
                  isVendor
                    ? 'border-[#FFD000] bg-[#FFD000]/15 shadow-[0_0_18px_rgba(255,208,0,0.22)]'
                    : 'border-[#FFD000]/45 bg-[#0A1B33] hover:border-[#FFD000]/80 opacity-80 hover:opacity-100'
                }`}
              >
                <Store className="w-6 h-6 text-[#FFD000] shrink-0" />
                <span className="text-xs font-extrabold text-white text-left leading-tight">
                  Restaurant<br />Owner
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectRole('rider')}
                className={`rounded-2xl py-2.5 px-3 border-2 flex items-center justify-center gap-2.5 transition cursor-pointer ${
                  !isVendor
                    ? 'border-[#FFD000] bg-[#FFD000]/15 shadow-[0_0_18px_rgba(255,208,0,0.22)]'
                    : 'border-[#FFD000]/45 bg-[#0A1B33] hover:border-[#FFD000]/80 opacity-80 hover:opacity-100'
                }`}
              >
                <Bike className="w-6 h-6 text-[#FFD000] shrink-0" />
                <span className="text-xs font-extrabold text-white text-left leading-tight">
                  Rider<br />Partner
                </span>
              </button>
            </div>

            <p className="text-xs text-center text-slate-300 font-medium">
              Access your {isVendor ? 'Restaurant Owner' : 'Rider Partner'} account
            </p>

            {/* Login Form */}
            <form onSubmit={handlePasswordLogin} className="space-y-3">
              <div className="relative">
                <User className="w-4 h-4 text-slate-300 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={isVendor ? 'vendor@vride.in or mobile number' : 'rider@vride.in or mobile number'}
                  required
                  className="w-full pl-11 pr-4 py-3 rounded-full bg-[#0B1D36] border border-white/25 text-xs font-semibold text-white placeholder:text-slate-400 focus:outline-none focus:border-[#FFD000] focus:ring-1 focus:ring-[#FFD000]"
                />
              </div>

              <div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-300 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showPass ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password"
                    required
                    className="w-full pl-11 pr-11 py-3 rounded-full bg-[#0B1D36] border border-white/25 text-xs font-semibold text-white placeholder:text-slate-400 focus:outline-none focus:border-[#FFD000] focus:ring-1 focus:ring-[#FFD000]"
                  />
                  <button
                    type="button"
                    aria-label={showPass ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPass((p) => !p)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-300 hover:text-white cursor-pointer"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <div className="flex justify-end mt-1.5 pr-1">
                  <button
                    type="button"
                    onClick={() => setShowForgot(true)}
                    className="text-xs font-bold text-[#FFD000] hover:underline cursor-pointer"
                  >
                    Forgot Password?
                  </button>
                </div>
              </div>

              {error && (
                <div className="p-2.5 rounded-2xl bg-red-500/15 border border-red-400/50 text-[11px] text-red-200 font-bold text-center">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-full bg-[#FFD000] hover:bg-[#f5c700] active:scale-[0.99] text-[#051225] font-black text-sm flex items-center justify-center gap-2 shadow-[0_6px_18px_rgba(255,208,0,0.3)] transition cursor-pointer"
              >
                <span>{loading ? 'Verifying Partner...' : 'Login'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            {/* Google Sign-In */}
            <GoogleSignInButton
              loginPortal="partner"
              label="Continue with Google"
              showDivider={false}
              buttonClassName="w-full py-2.5 px-4 rounded-full bg-white hover:bg-gray-100 text-[#051225] font-bold text-xs flex items-center justify-center gap-2.5 shadow-sm transition cursor-pointer disabled:opacity-60"
              onError={setError}
              onAuthSuccess={(res) => {
                loginWithSession(res.token, res.user);
                if (res.user.status && res.user.status !== 'approved') {
                  navigate('/application-status', { replace: true });
                  return;
                }
                navigate(getDashboardPathForRole(res.user.role), { replace: true });
              }}
            />

            {/* New to V Ride? Divider */}
            <div className="flex items-center gap-3 pt-1">
              <div className="flex-1 h-px bg-white/15" />
              <span className="text-xs font-bold text-slate-300">New to V Ride?</span>
              <div className="flex-1 h-px bg-white/15" />
            </div>

            {/* Register / Onboard Button */}
            <button
              type="button"
              onClick={() => { setMode('register'); setError(''); }}
              className="w-full py-2.5 rounded-full border-2 border-[#FFD000] bg-[#0B1D36]/80 hover:bg-[#FFD000]/15 text-white font-black text-xs flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <UserPlus className="w-4 h-4 text-[#FFD000]" />
              <span>Register / Onboard</span>
            </button>

            {/* Track Existing Application Status */}
            <div className="flex justify-center pt-0.5 pb-1">
              <button
                type="button"
                onClick={() => { setMode('track'); setError(''); }}
                className="px-4 py-2 rounded-full border border-white/20 bg-[#0B1D36]/60 hover:bg-white/10 text-slate-200 text-[11px] font-semibold inline-flex items-center gap-2 transition cursor-pointer"
              >
                <Search className="w-3.5 h-3.5 text-[#FFD000]" />
                <span>Track Existing Application Status</span>
                <span className="text-slate-400">&gt;</span>
              </button>
            </div>
          </div>
        </div>

        {/* Bottom-Right Yellow Curved Accent matching reference */}
        <svg
          viewBox="0 0 180 60"
          className="pointer-events-none absolute bottom-0 right-0 w-36 h-12"
          preserveAspectRatio="none"
        >
          <path d="M180,0 C145,28 85,48 0,60 L180,60 Z" fill="#FFD000" />
        </svg>
      </div>

      <ForgotPasswordModal
        isOpen={showForgot}
        onClose={() => setShowForgot(false)}
        defaultIdentifier={identifier}
      />
    </div>
  );
};

export default PartnerLoginPage;
