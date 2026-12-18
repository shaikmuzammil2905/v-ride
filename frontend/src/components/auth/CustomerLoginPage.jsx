import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Mail, Lock, Smartphone, UserPlus, Eye, EyeOff, ArrowRight, ArrowLeft, ShieldCheck, User
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { authApiRequest } from '../../services/api';
import { ForgotPasswordModal, GoogleSignInButton, getDashboardPathForRole } from './AuthShared';
import { OnboardingWelcome } from './OnboardingWelcome';

export const CustomerLoginPage = () => {
  const navigate = useNavigate();
  const { loginWithSession } = useApp();

  const [showOnboarding, setShowOnboarding] = useState(() => !localStorage.getItem('vridee_customer_registered'));
  const [mode, setMode] = useState('password'); // 'password' | 'mobile_otp' | 'email_otp' | 'register'

  // Password login state
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);

  // Mobile / Email OTP state
  const [phone, setPhone] = useState('');
  const [otpEmail, setOtpEmail] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState('');
  const [devOtpHint, setDevOtpHint] = useState('');

  // Register state
  const [regName, setRegName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [showRegPass, setShowRegPass] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [showForgot, setShowForgot] = useState(false);

  const completeOnboarding = () => {
    setShowOnboarding(false);
  };

  const markCustomerRegistered = () => {
    localStorage.setItem('vridee_customer_registered', '1');
  };

  if (showOnboarding) {
    return <OnboardingWelcome onComplete={completeOnboarding} />;
  }

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError('');
    setSuccessMsg('');
    setOtpSent(false);
    setOtp('');
    setDevOtpHint('');
  };

  const handlePasswordLogin = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setLoading(true);
    const res = await authApiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password, loginPortal: 'customer' })
    });
    setLoading(false);

    if (!res?.success || !res.token || !res.user) {
      setError(res?.message || 'Invalid customer credentials.');
      return;
    }

    markCustomerRegistered();
    loginWithSession(res.token, res.user);
    navigate(getDashboardPathForRole(res.user.role), { replace: true });
  };

  const handleSendOtp = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setLoading(true);
    const payload = mode === 'email_otp'
      ? { email: otpEmail, loginPortal: 'customer' }
      : { phone, loginPortal: 'customer' };

    const res = await authApiRequest('/auth/send-otp', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    setLoading(false);

    if (!res?.success) {
      setError(res?.message || 'Failed to send OTP.');
      return;
    }
    setOtpSent(true);
    setSuccessMsg(res.message || 'OTP sent!');
    if (res.devOtp) setDevOtpHint(res.devOtp);
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    const payload = mode === 'email_otp'
      ? { email: otpEmail, otp, loginPortal: 'customer' }
      : { phone, otp, loginPortal: 'customer' };

    const res = await authApiRequest('/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    setLoading(false);

    if (!res?.success || !res.token || !res.user) {
      setError(res?.message || 'Invalid OTP.');
      return;
    }

    markCustomerRegistered();
    loginWithSession(res.token, res.user);
    navigate(getDashboardPathForRole(res.user.role), { replace: true });
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    const res = await authApiRequest('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: regName,
        phone: regPhone,
        email: regEmail,
        password: regPassword
      })
    });
    setLoading(false);

    if (!res?.success || !res.user) {
      setError(res?.message || 'Registration failed.');
      return;
    }

    markCustomerRegistered();
    setIdentifier(regEmail || regPhone);
    setPassword('');
    setRegName('');
    setRegPhone('');
    setRegEmail('');
    setRegPassword('');
    setError('');
    setMode('password');
    setSuccessMsg('Account created successfully! Please login to continue.');
  };

  return (
    <div className="min-h-screen bg-white sm:bg-slate-100 flex items-center justify-center sm:p-4 overflow-x-hidden">
      <div className="w-full sm:max-w-[400px] min-h-screen sm:min-h-0 bg-white sm:rounded-[32px] sm:shadow-2xl overflow-hidden flex flex-col justify-between">
        {/* Exact Reference Customer Login Header (shifted down with top navy breathing room) */}
        <div className="relative bg-[#012545] pt-9 overflow-hidden">
          <img
            src="/images/customer-login-header.jpg"
            alt="VRidee - Rides, Food Ordering, Express Parcels"
            className="w-full h-auto block select-none scale-[1.02]"
          />
          <div className="h-2 -mt-1 bg-white" />
        </div>

        {/* Main Form Body */}
        <div className="flex-1 px-6 pt-1 pb-3 flex flex-col bg-white -mt-2 relative z-20">
          <div className="space-y-4">
            {/* Heading */}
            <div className="text-center">
              <h1 className="text-2xl font-black text-[#041E3E] tracking-tight">
                {mode === 'register'
                  ? 'Create Account'
                  : mode === 'email_otp'
                    ? 'Email OTP Login'
                    : mode === 'mobile_otp'
                      ? 'Mobile OTP Login'
                      : 'Customer Login'}
              </h1>
              <p className="text-xs font-medium text-gray-500 mt-0.5">
                Access Rides, Food &amp; Parcel Services
              </p>
            </div>

            {/* PASSWORD LOGIN (Primary Reference Screen) */}
            {mode === 'password' && (
              <form onSubmit={handlePasswordLogin} className="space-y-3">
                <div>
                  <label className="text-xs font-bold text-[#041E3E] block mb-1.5">
                    Email or Mobile Number
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-gray-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="Enter your email or mobile number"
                      required
                      className="w-full pl-10 pr-4 py-2.5 rounded-full border-[1.5px] border-gray-300 text-xs font-semibold text-gray-900 placeholder:text-gray-500 shadow-xs focus:outline-none focus:ring-2 focus:ring-[#FFD000] focus:border-[#FFD000]"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-bold text-[#041E3E]">Password</label>
                    <button
                      type="button"
                      onClick={() => setShowForgot(true)}
                      className="text-xs font-bold text-[#B45309] hover:underline cursor-pointer"
                    >
                      Forgot Password?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-gray-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showPass ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      required
                      className="w-full pl-10 pr-10 py-2.5 rounded-full border-[1.5px] border-gray-300 text-xs font-semibold text-gray-900 placeholder:text-gray-500 shadow-xs focus:outline-none focus:ring-2 focus:ring-[#FFD000] focus:border-[#FFD000]"
                    />
                    <button
                      type="button"
                      aria-label={showPass ? 'Hide password' : 'Show password'}
                      onClick={() => setShowPass((p) => !p)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-800 cursor-pointer"
                    >
                      {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {successMsg && (
                  <div className="p-2.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-700 font-bold text-center">
                    {successMsg}
                  </div>
                )}
                {error && (
                  <div className="p-2.5 rounded-2xl bg-red-50 border border-red-200 text-[11px] text-red-700 font-bold text-center">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 rounded-full bg-[#FFD000] hover:bg-[#f5c700] active:scale-[0.99] text-[#041E3E] font-black text-sm flex items-center justify-center gap-2 shadow-[0_6px_16px_rgba(255,208,0,0.35)] transition cursor-pointer"
                >
                  <Lock className="w-4 h-4" />
                  <span>{loading ? 'Logging in...' : 'Login'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                {/* OR Divider */}
                <div className="flex items-center gap-3 py-0.5">
                  <div className="flex-1 h-px bg-gray-200" />
                  <span className="text-[11px] font-black text-[#041E3E]">OR</span>
                  <div className="flex-1 h-px bg-gray-200" />
                </div>

                {/* OTP Options */}
                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() => switchMode('email_otp')}
                    className="w-full py-2.5 rounded-full border-[1.5px] border-gray-300 bg-white hover:bg-gray-50 hover:border-[#012545] text-[#041E3E] font-bold text-xs flex items-center justify-center gap-2.5 shadow-sm transition cursor-pointer"
                  >
                    <Mail className="w-4 h-4 text-[#041E3E]" />
                    <span>Login with Email OTP</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode('mobile_otp')}
                    className="w-full py-2.5 rounded-full border-[1.5px] border-gray-300 bg-white hover:bg-gray-50 hover:border-[#012545] text-[#041E3E] font-bold text-xs flex items-center justify-center gap-2.5 shadow-sm transition cursor-pointer"
                  >
                    <Smartphone className="w-4 h-4 text-[#041E3E]" />
                    <span>Login with Mobile OTP</span>
                  </button>
                </div>

                {/* OR Divider */}
                <div className="flex items-center gap-3 py-0.5">
                  <div className="flex-1 h-px bg-gray-300" />
                  <span className="text-[11px] font-black text-[#041E3E]">OR</span>
                  <div className="flex-1 h-px bg-gray-300" />
                </div>

                {/* Google Sign In */}
                <GoogleSignInButton
                  loginPortal="customer"
                  label="Continue with Google"
                  showDivider={false}
                  buttonClassName="w-full py-2.5 px-4 rounded-full border-[1.5px] border-gray-300 bg-white hover:bg-gray-50 hover:border-[#012545] text-[#012545] font-bold text-xs flex items-center justify-center gap-2.5 shadow-sm transition cursor-pointer disabled:opacity-60"
                  onError={setError}
                  onAuthSuccess={(res) => {
                    markCustomerRegistered();
                    loginWithSession(res.token, res.user);
                    navigate(getDashboardPathForRole(res.user.role), { replace: true });
                  }}
                />

                {/* Create Account Link */}
                <p className="text-center text-xs text-gray-600 pt-1">
                  Don&apos;t have an account?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('register')}
                    className="font-black text-[#1D4ED8] underline underline-offset-2 hover:text-[#041E3E] cursor-pointer"
                  >
                    Create Account
                  </button>
                </p>
              </form>
            )}

            {/* EMAIL OTP OR MOBILE OTP VIEW */}
            {(mode === 'email_otp' || mode === 'mobile_otp') && (
              <form onSubmit={otpSent ? handleVerifyOtp : handleSendOtp} className="space-y-3.5 pt-1">
                <button
                  type="button"
                  onClick={() => switchMode('password')}
                  className="inline-flex items-center gap-1 text-xs font-bold text-gray-500 hover:text-[#041E3E] cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Password Login</span>
                </button>

                {mode === 'email_otp' ? (
                  <div>
                    <label className="text-xs font-bold text-[#041E3E] block mb-1.5">Email Address</label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="email"
                        value={otpEmail}
                        onChange={(e) => setOtpEmail(e.target.value)}
                        placeholder="Enter your email address"
                        required
                        disabled={otpSent}
                        className="w-full pl-10 pr-4 py-2.5 rounded-full border border-gray-200 text-xs font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#FFD000] disabled:bg-gray-50"
                      />
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="text-xs font-bold text-[#041E3E] block mb-1.5">Mobile Number</label>
                    <div className="relative">
                      <Smartphone className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+91 98765 43210"
                        required
                        disabled={otpSent}
                        className="w-full pl-10 pr-4 py-2.5 rounded-full border border-gray-200 text-xs font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#FFD000] disabled:bg-gray-50"
                      />
                    </div>
                  </div>
                )}

                {otpSent && (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-bold text-[#041E3E]">Enter 4-Digit OTP</label>
                      <button
                        type="button"
                        onClick={() => { setOtpSent(false); setOtp(''); setDevOtpHint(''); setSuccessMsg(''); }}
                        className="text-xs font-bold text-[#B45309] hover:underline cursor-pointer"
                      >
                        Change {mode === 'email_otp' ? 'Email' : 'Number'}
                      </button>
                    </div>
                    <input
                      type="text"
                      value={otp}
                      onChange={(e) => setOtp(e.target.value)}
                      placeholder="1234"
                      maxLength={6}
                      required
                      className="w-full px-4 py-2.5 rounded-full border border-gray-200 text-xs font-bold text-gray-900 tracking-widest text-center focus:outline-none focus:ring-2 focus:ring-[#FFD000]"
                    />
                    {devOtpHint && (
                      <p className="text-[11px] text-emerald-700 font-bold mt-1.5 text-center">
                        Demo OTP: {devOtpHint}
                      </p>
                    )}
                  </div>
                )}

                {successMsg && (
                  <div className="p-2.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-700 font-bold text-center">
                    {successMsg}
                  </div>
                )}
                {error && (
                  <div className="p-2.5 rounded-2xl bg-red-50 border border-red-200 text-[11px] text-red-700 font-bold text-center">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 rounded-full bg-[#FFD000] hover:bg-[#f5c700] text-[#041E3E] font-black text-sm flex items-center justify-center gap-2 shadow-[0_6px_16px_rgba(255,208,0,0.35)] transition cursor-pointer"
                >
                  {mode === 'email_otp' ? <Mail className="w-4 h-4" /> : <Smartphone className="w-4 h-4" />}
                  <span>{loading ? 'Please wait...' : otpSent ? 'Verify OTP & Login' : 'Send OTP'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            )}

            {/* CREATE ACCOUNT VIEW */}
            {mode === 'register' && (
              <form onSubmit={handleRegister} className="space-y-3 pt-1">
                <button
                  type="button"
                  onClick={() => switchMode('password')}
                  className="inline-flex items-center gap-1 text-xs font-bold text-gray-500 hover:text-[#041E3E] cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Login</span>
                </button>

                <div>
                  <label className="text-xs font-bold text-[#041E3E] block mb-1">Full Name</label>
                  <div className="relative">
                    <User className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder="Your full name"
                      required
                      className="w-full pl-10 pr-4 py-2.5 rounded-full border border-gray-200 text-xs font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#FFD000]"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-[#041E3E] block mb-1">Mobile Number</label>
                  <div className="relative">
                    <Smartphone className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="tel"
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                      placeholder="+91 98765 00000"
                      required
                      className="w-full pl-10 pr-4 py-2.5 rounded-full border border-gray-200 text-xs font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#FFD000]"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-[#041E3E] block mb-1">Email (Optional)</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full pl-10 pr-4 py-2.5 rounded-full border border-gray-200 text-xs font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#FFD000]"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-[#041E3E] block mb-1">Password</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showRegPass ? 'text' : 'password'}
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      required
                      className="w-full pl-10 pr-10 py-2.5 rounded-full border border-gray-200 text-xs font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#FFD000]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegPass((p) => !p)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 cursor-pointer"
                    >
                      {showRegPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {error && (
                  <div className="p-2.5 rounded-2xl bg-red-50 border border-red-200 text-[11px] text-red-700 font-bold text-center">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 rounded-full bg-[#FFD000] hover:bg-[#f5c700] text-[#041E3E] font-black text-sm flex items-center justify-center gap-2 shadow-[0_6px_16px_rgba(255,208,0,0.35)] transition cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{loading ? 'Creating Account...' : 'Create Customer Account'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <p className="text-center text-xs text-gray-600">
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('password')}
                    className="font-black text-[#1D4ED8] underline underline-offset-2 cursor-pointer"
                  >
                    Login
                  </button>
                </p>
              </form>
            )}
          </div>

          {/* Footer Security Badge */}
          <div className="pt-5 pb-2 flex items-center justify-center gap-1.5 text-xs font-semibold text-gray-600">
            <ShieldCheck className="w-4 h-4 text-[#F5B800]" />
            <span>VRidee Secure &amp; Safe Login</span>
          </div>
        </div>

        {/* Bottom Curved Yellow & Navy Wave (taller + solid navy base so zero white line appears) */}
        <div className="bg-[#012545] overflow-hidden">
          <svg viewBox="0 0 430 56" preserveAspectRatio="none" className="block w-full h-14 bg-white">
            <path d="M0,4 C135,48 295,48 430,4 L430,58 L0,58 Z" fill="#FFD000" />
            <path d="M0,20 C135,52 295,52 430,20 L430,58 L0,58 Z" fill="#012545" />
          </svg>
          <div className="h-2 -mt-1 bg-[#012545]" />
        </div>
      </div>

      <ForgotPasswordModal
        isOpen={showForgot}
        onClose={() => setShowForgot(false)}
        defaultIdentifier={identifier}
      />
    </div>
  );
};

export default CustomerLoginPage;
