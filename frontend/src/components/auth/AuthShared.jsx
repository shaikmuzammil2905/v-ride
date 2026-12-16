import React, { useState, useEffect } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, KeyRound, CheckCircle2, X, ShieldCheck } from 'lucide-react';
import { authApiRequest } from '../../services/api';

export const getDashboardPathForRole = (role) => {
  switch (role) {
    case 'customer':
      return '/';
    case 'admin':
    case 'super_admin':
      return '/admin';
    case 'rider':
      return '/rider';
    case 'vendor':
      return '/vendor';
    default:
      return '/';
  }
};

export const AuthLayoutShell = ({
  title,
  subtitle,
  badge,
  showBack = true,
  backTo = '/portals',
  backLabel = 'Switch Portal',
  children
}) => (
  <div className="min-h-screen bg-[#10151F] flex flex-col items-center justify-center p-4 select-none">
    <div className="w-full max-w-md">
      {showBack && (
        <Link
          to={backTo}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#FFD000] hover:underline mb-3"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{backLabel}</span>
        </Link>
      )}

      <div className="bg-white rounded-3xl overflow-hidden shadow-2xl border border-white/10">
        <div className="bg-[#151A23] text-white p-6 pb-5 border-b-4 border-[#FFD000]">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#FFD000] text-[#10151F] flex items-center justify-center font-black text-xl shadow-md shrink-0">
                V
              </div>
              <div>
                <h1 className="font-black text-base sm:text-lg tracking-wider text-white leading-tight">
                  {title}
                </h1>
                <p className="text-xs text-gray-300 mt-0.5">{subtitle}</p>
              </div>
            </div>
            {badge && (
              <span className="px-2.5 py-1 rounded-full bg-[#FFD000]/15 border border-[#FFD000]/40 text-[#FFD000] text-[10px] font-black uppercase tracking-wide shrink-0">
                {badge}
              </span>
            )}
          </div>
        </div>

        <div className="p-6">{children}</div>
      </div>

      <div className="mt-4 flex flex-col items-center gap-2">
        <div className="flex items-center justify-center gap-3 text-[11px] font-bold text-gray-400">
          <Link to="/login/customer" className="hover:text-[#FFD000] transition">Customer Login</Link>
          <span>·</span>
          <Link to="/partner" className="hover:text-[#FFD000] transition">Partner Portal</Link>
          <span>·</span>
          <Link to="/login/admin" className="hover:text-[#FFD000] transition">Admin Login</Link>
        </div>
        <div className="flex items-center justify-center gap-1.5 text-[11px] text-gray-400 font-semibold">
          <ShieldCheck className="w-3.5 h-3.5 text-[#FFD000]" />
          <span>V RIDE Secure Role-Based Authentication</span>
        </div>
      </div>
    </div>
  </div>
);

export const ForgotPasswordModal = ({ isOpen, onClose, defaultIdentifier = '' }) => {
  const [step, setStep] = useState('request'); // 'request' | 'reset' | 'done'
  const [identifier, setIdentifier] = useState(defaultIdentifier);
  const [resetCode, setResetCode] = useState('');
  const [devCodeHint, setDevCodeHint] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (isOpen) {
      const val = String(defaultIdentifier || '').trim();
      setIdentifier(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val) ? val : '');
    }
  }, [isOpen, defaultIdentifier]);

  if (!isOpen) return null;

  const handleRequestCode = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    const cleanEmail = String(identifier || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter your registered email address.');
      return;
    }
    setLoading(true);
    const res = await authApiRequest('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ identifier: cleanEmail })
    });
    setLoading(false);

    if (!res?.success) {
      setError(res?.message || 'Unable to generate password reset code.');
      return;
    }

    setMessage(res.message);
    if (res.devResetCode) setDevCodeHint(res.devResetCode);
    setStep('reset');
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setError('');
    if (newPassword.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    const res = await authApiRequest('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ identifier, resetCode, newPassword })
    });
    setLoading(false);

    if (!res?.success) {
      setError(res?.message || 'Failed to reset password.');
      return;
    }

    setStep('done');
  };

  const resetAndClose = () => {
    setStep('request');
    setResetCode('');
    setDevCodeHint('');
    setNewPassword('');
    setConfirmPassword('');
    setError('');
    setMessage('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[1200] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-white rounded-3xl p-5 shadow-2xl space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-gray-100">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-[#FFD000] text-black flex items-center justify-center">
              <KeyRound className="w-4 h-4" />
            </div>
            <h3 className="font-black text-sm text-gray-900">
              {step === 'done' ? 'Password Updated' : 'Reset Password'}
            </h3>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            className="w-7 h-7 rounded-full bg-gray-100 flex items-center justify-center text-gray-600 hover:bg-gray-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {step === 'request' && (
          <form onSubmit={handleRequestCode} className="space-y-3">
            <p className="text-xs text-gray-600">
              Enter your <strong>registered email address</strong> to receive a password reset link and 6-digit code.
            </p>
            <input
              type="email"
              name="vride_reset_email"
              autoComplete="email"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="Registered email (e.g. you@gmail.com)"
              required
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#FFD000]"
            />
            {error && (
              <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-[11px] text-red-700 font-bold">
                {error}
              </div>
            )}
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-xl bg-[#FFD000] hover:bg-yellow-400 text-black font-black text-xs transition"
            >
              {loading ? 'Sending Reset Link...' : 'Send Reset Link'}
            </button>
          </form>
        )}

        {step === 'reset' && (
          <form onSubmit={handleResetPassword} className="space-y-3">
            {message && (
              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-800 font-semibold">
                {message}
                {devCodeHint && (
                  <span className="block mt-1 font-black">Dev Reset Code: {devCodeHint}</span>
                )}
              </div>
            )}
            <div>
              <label className="text-[10px] font-bold uppercase text-gray-500 block mb-1">
                6-Digit Reset Code
              </label>
              <input
                type="text"
                name="vride_reset_otp"
                autoComplete="one-time-code"
                inputMode="numeric"
                maxLength={6}
                value={resetCode}
                onChange={(e) => setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Enter 6-digit code"
                required
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#FFD000]"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase text-gray-500 block mb-1">
                New Password
              </label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                required
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#FFD000]"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase text-gray-500 block mb-1">
                Confirm New Password
              </label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                required
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#FFD000]"
              />
            </div>
            {error && (
              <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-[11px] text-red-700 font-bold">
                {error}
              </div>
            )}
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-xl bg-[#FFD000] hover:bg-yellow-400 text-black font-black text-xs transition"
            >
              {loading ? 'Updating Password...' : 'Reset Password'}
            </button>
          </form>
        )}

        {step === 'done' && (
          <div className="text-center space-y-3 py-2">
            <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
            <p className="text-xs font-bold text-gray-800">
              Your password has been updated. Please sign in with your new password.
            </p>
            <button
              type="button"
              onClick={resetAndClose}
              className="w-full py-2.5 rounded-xl bg-[#FFD000] text-black font-black text-xs"
            >
              Back to Sign In
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

const GOOGLE_ACCOUNTS_STORAGE_KEY = 'vride_google_accounts';

const readSavedGoogleAccounts = () => {
  try {
    const raw = JSON.parse(localStorage.getItem(GOOGLE_ACCOUNTS_STORAGE_KEY) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
};

const saveGoogleAccountToList = (acc) => {
  if (!acc?.email) return;
  try {
    const current = readSavedGoogleAccounts().filter((x) => x.email !== acc.email);
    localStorage.setItem(
      GOOGLE_ACCOUNTS_STORAGE_KEY,
      JSON.stringify([{ email: acc.email, name: acc.name || acc.email.split('@')[0] }, ...current].slice(0, 5))
    );
  } catch {
    // ignore storage errors
  }
};

const decodeJwtPayload = (token) => {
  try {
    const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(base64));
  } catch {
    return null;
  }
};

export const ResetPasswordPage = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const emailParam = (searchParams.get('email') || '').trim();
  const codeParam = (searchParams.get('code') || '').trim();

  const [email, setEmail] = useState(emailParam);
  const [resetCode, setResetCode] = useState(codeParam);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('Invalid or missing registered email.');
      return;
    }
    if (!resetCode || resetCode.length !== 6) {
      setError('Invalid or missing 6-digit reset code.');
      return;
    }
    if (newPassword.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    const res = await authApiRequest('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({
        identifier: email.trim().toLowerCase(),
        resetCode: resetCode.trim(),
        newPassword
      })
    });
    setLoading(false);

    if (!res?.success) {
      setError(res?.message || 'Reset link is invalid or expired.');
      return;
    }
    setDone(true);
  };

  return (
    <AuthLayoutShell
      title="RESET PASSWORD"
      subtitle="Set a new password for your V RIDE account"
      badge="Security"
      showBack={false}
    >
      {done ? (
        <div className="text-center space-y-4 py-2">
          <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h2 className="font-black text-base text-gray-900">Password Updated!</h2>
            <p className="text-xs text-gray-600">
              Your password has been reset. You can now sign in with your new password.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/login/customer', { replace: true })}
            className="w-full py-3 rounded-2xl bg-[#FFD000] hover:bg-yellow-400 text-black font-black text-xs shadow-sm transition cursor-pointer"
          >
            Go to Login →
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="text-[10px] font-bold uppercase text-gray-500 block mb-1">
              Registered Email
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              readOnly={Boolean(emailParam)}
              required
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs font-semibold text-gray-900 bg-gray-50 focus:outline-none focus:ring-2 focus:ring-[#FFD000]"
            />
          </div>
          {!codeParam && (
            <div>
              <label className="text-[10px] font-bold uppercase text-gray-500 block mb-1">
                6-Digit Reset Code
              </label>
              <input
                type="text"
                autoComplete="one-time-code"
                inputMode="numeric"
                maxLength={6}
                value={resetCode}
                onChange={(e) => setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Enter 6-digit code"
                required
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#FFD000]"
              />
            </div>
          )}
          <div>
            <label className="text-[10px] font-bold uppercase text-gray-500 block mb-1">
              New Password
            </label>
            <input
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              required
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#FFD000]"
            />
          </div>
          <div>
            <label className="text-[10px] font-bold uppercase text-gray-500 block mb-1">
              Confirm New Password
            </label>
            <input
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new password"
              required
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#FFD000]"
            />
          </div>
          {error && (
            <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-[11px] text-red-700 font-bold">
              {error}
            </div>
          )}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-2xl bg-[#FFD000] hover:bg-yellow-400 text-black font-black text-xs shadow-md transition cursor-pointer"
          >
            {loading ? 'Updating Password...' : 'Reset Password'}
          </button>
        </form>
      )}
    </AuthLayoutShell>
  );
};

export const GoogleSignInButton = ({
  loginPortal = 'customer',
  label = 'Continue with Google',
  showDivider = true,
  buttonClassName = '',
  onAuthSuccess,
  onSelectAccount,
  onError
}) => {
  const [loading, setLoading] = useState(false);
  const [modalError, setModalError] = useState('');
  const [showGoogleModal, setShowGoogleModal] = useState(false);
  const [savedGoogleAccounts, setSavedGoogleAccounts] = useState(readSavedGoogleAccounts);
  const [addingGoogleAccount, setAddingGoogleAccount] = useState(false);
  const [googleEmail, setGoogleEmail] = useState('');
  const [googleName, setGoogleName] = useState('');

  const completeGoogleSelection = async ({ credential, accessToken, email, name, avatar }) => {
    setModalError('');
    if (onError) onError('');
    setLoading(true);
    try {
      if (onSelectAccount) {
        let resolvedEmail = email || '';
        let resolvedName = name || '';
        let resolvedAvatar = avatar || '';

        if (accessToken) {
          const userInfoResp = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
            headers: { Authorization: `Bearer ${accessToken}` }
          });
          if (!userInfoResp.ok) {
            throw new Error('Could not fetch Google profile details.');
          }
          const profile = await userInfoResp.json();
          resolvedEmail = profile.email || '';
          resolvedName = profile.name || '';
          resolvedAvatar = profile.picture || '';
        } else if (credential) {
          const claims = decodeJwtPayload(credential);
          resolvedEmail = claims?.email || '';
          resolvedName = claims?.name || '';
          resolvedAvatar = claims?.picture || '';
        }

        resolvedEmail = String(resolvedEmail).trim().toLowerCase();
        resolvedName = String(resolvedName || resolvedEmail.split('@')[0] || '').trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(resolvedEmail)) {
          throw new Error('Please enter a valid Google email address.');
        }
        saveGoogleAccountToList({ email: resolvedEmail, name: resolvedName });
        setSavedGoogleAccounts(readSavedGoogleAccounts());
        setShowGoogleModal(false);
        onSelectAccount({
          credential,
          accessToken,
          email: resolvedEmail,
          name: resolvedName,
          avatar: resolvedAvatar
        });
        return;
      }

      const res = await authApiRequest('/auth/google', {
        method: 'POST',
        body: JSON.stringify({ credential, accessToken, email, name, avatar, loginPortal })
      });
      if (!res?.success || !res.token || !res.user) {
        throw new Error(res?.message || 'Google sign-in failed.');
      }
      if (!credential && !accessToken && email) {
        saveGoogleAccountToList({ email: res.user?.email || email, name: res.user?.name || name });
        setSavedGoogleAccounts(readSavedGoogleAccounts());
      }
      setShowGoogleModal(false);
      if (onAuthSuccess) onAuthSuccess(res);
    } catch (err) {
      const msg = err.message || 'Google sign-in failed.';
      setModalError(msg);
      if (onError) onError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleContinueWithGoogle = async () => {
    setModalError('');
    if (onError) onError('');
    const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    if (googleClientId) {
      setLoading(true);
      try {
        await new Promise((resolve, reject) => {
          if (window.google?.accounts?.oauth2) return resolve();
          const existing = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
          if (existing) {
            existing.addEventListener('load', () => resolve(), { once: true });
            existing.addEventListener('error', () => reject(new Error('Could not load Google Sign-In.')), { once: true });
            return;
          }
          const script = document.createElement('script');
          script.src = 'https://accounts.google.com/gsi/client';
          script.async = true;
          script.defer = true;
          script.onload = () => resolve();
          script.onerror = () => reject(new Error('Could not load Google Sign-In.'));
          document.head.appendChild(script);
        });

        const tokenClient = window.google.accounts.oauth2.initTokenClient({
          client_id: googleClientId,
          scope: 'openid email profile',
          callback: (resp) => {
            if (resp?.access_token) {
              completeGoogleSelection({ accessToken: resp.access_token });
            } else {
              setLoading(false);
              if (resp?.error && resp.error !== 'popup_closed_by_user' && resp.error !== 'access_denied') {
                const msg = resp.error_description || 'Google sign-in was cancelled or failed.';
                setModalError(msg);
                if (onError) onError(msg);
              }
            }
          },
          error_callback: () => {
            setLoading(false);
          }
        });
        tokenClient.requestAccessToken({ prompt: 'select_account' });
        return;
      } catch (err) {
        setLoading(false);
        const msg = err.message || 'Google Sign-In unavailable.';
        setModalError(msg);
        if (onError) onError(msg);
        return;
      }
    }
    setAddingGoogleAccount(savedGoogleAccounts.length === 0);
    setShowGoogleModal(true);
  };

  return (
    <>
      <div className="space-y-3">
        {showDivider && (
          <div className="relative flex items-center justify-center">
            <div className="border-t border-gray-200 w-full" />
            <span className="bg-white px-2.5 text-[10px] font-bold uppercase text-gray-400">or</span>
            <div className="border-t border-gray-200 w-full" />
          </div>
        )}
        <button
          type="button"
          disabled={loading}
          onClick={handleContinueWithGoogle}
          className={buttonClassName || 'w-full py-2.5 px-4 rounded-2xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-800 font-bold text-xs flex items-center justify-center gap-2.5 shadow-xs transition cursor-pointer disabled:opacity-60'}
        >
          <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
            <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
            <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
            <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
          </svg>
          <span>{label}</span>
        </button>
      </div>

      {showGoogleModal && (
        <div
          className="fixed inset-0 z-[1100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowGoogleModal(false)}
        >
          <div
            className="bg-white rounded-3xl max-w-xs w-full p-5 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                  <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
                  <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
                  <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
                </svg>
                <div>
                  <h3 className="font-black text-sm text-gray-900">
                    {addingGoogleAccount ? 'Sign in with Google' : 'Choose an account'}
                  </h3>
                  <p className="text-[10px] text-gray-500">to continue to V RIDE</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGoogleModal(false)}
                className="w-7 h-7 rounded-full bg-gray-100 text-gray-600 font-bold text-xs cursor-pointer"
              >
                ✕
              </button>
            </div>

            {!addingGoogleAccount && savedGoogleAccounts.length > 0 ? (
              <div className="divide-y divide-gray-100 border border-gray-200 rounded-2xl overflow-hidden">
                {savedGoogleAccounts.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    disabled={loading}
                    onClick={() => completeGoogleSelection({ email: acc.email, name: acc.name })}
                    className="w-full px-3.5 py-2.5 flex items-center gap-3 text-left hover:bg-gray-50 transition cursor-pointer disabled:opacity-60"
                  >
                    <div className="w-8 h-8 rounded-full bg-blue-600 text-white font-black text-xs flex items-center justify-center shrink-0">
                      {(acc.name || acc.email || 'G')[0].toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-gray-900 truncate">{acc.name}</p>
                      <p className="text-[11px] text-gray-500 truncate">{acc.email}</p>
                    </div>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setGoogleEmail('');
                    setGoogleName('');
                    setModalError('');
                    setAddingGoogleAccount(true);
                  }}
                  className="w-full px-3.5 py-2.5 flex items-center gap-3 text-left hover:bg-gray-50 transition cursor-pointer"
                >
                  <div className="w-8 h-8 rounded-full bg-gray-100 text-gray-600 font-black text-sm flex items-center justify-center shrink-0">
                    +
                  </div>
                  <span className="text-xs font-bold text-gray-700">Use another account</span>
                </button>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  completeGoogleSelection({ email: googleEmail, name: googleName });
                }}
                className="space-y-2.5"
              >
                <input
                  type="email"
                  required
                  value={googleEmail}
                  onChange={(e) => setGoogleEmail(e.target.value)}
                  placeholder="yourname@gmail.com"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#FFD000]"
                />
                <input
                  type="text"
                  value={googleName}
                  onChange={(e) => setGoogleName(e.target.value)}
                  placeholder="Full Name"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#FFD000]"
                />
                {modalError && (
                  <div className="p-2 rounded-xl bg-red-50 border border-red-200 text-[11px] text-red-700 font-bold">
                    {modalError}
                  </div>
                )}
                <div className="flex gap-2">
                  {savedGoogleAccounts.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setAddingGoogleAccount(false)}
                      className="px-3 py-2.5 rounded-xl bg-gray-100 text-gray-700 font-bold text-xs cursor-pointer"
                    >
                      Back
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex-1 py-2.5 rounded-xl bg-[#FFD000] hover:bg-yellow-400 text-black font-black text-xs cursor-pointer disabled:opacity-60"
                  >
                    {loading ? 'Signing in...' : 'Continue'}
                  </button>
                </div>
              </form>
            )}
            {!addingGoogleAccount && modalError && (
              <div className="p-2 rounded-xl bg-red-50 border border-red-200 text-[11px] text-red-700 font-bold">
                {modalError}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
