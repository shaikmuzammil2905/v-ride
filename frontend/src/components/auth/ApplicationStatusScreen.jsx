import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock, CheckCircle2, XCircle, RefreshCw, LogOut, ArrowRight, ShieldAlert } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { authApiRequest } from '../../services/api';
import { AuthLayoutShell, getDashboardPathForRole } from './AuthShared';

export const ApplicationStatusScreen = () => {
  const navigate = useNavigate();
  const { authUser, loginWithSession, authToken, authLoading, logoutSession } = useApp();
  const [checking, setChecking] = useState(false);

  const refreshStatus = async (manual = false) => {
    if (!authToken) return;
    setChecking(true);
    try {
      const [res] = await Promise.all([
        authApiRequest('/auth/me', { method: 'GET' }),
        manual ? new Promise((resolve) => setTimeout(resolve, 280)) : Promise.resolve()
      ]);
      if (res?.success && res.user) {
        loginWithSession(authToken, res.user);
      }
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    refreshStatus();
    const timer = setInterval(refreshStatus, 10000);
    return () => clearInterval(timer);
  }, [authToken]);

  useEffect(() => {
    if (!authLoading && !authUser) {
      navigate('/partner', { replace: true });
    }
  }, [authLoading, authUser, navigate]);

  if (authLoading || !authUser) {
    return null;
  }

  const status = authUser.status || 'pending';
  const isApproved = status === 'approved' && authUser.active !== false;
  const isDeclined = status === 'declined' || status === 'rejected';
  const isSuspended = status === 'suspended';

  return (
    <AuthLayoutShell
      title="APPLICATION STATUS"
      subtitle={`${authUser.name} · ${authUser.role === 'vendor' ? 'Restaurant Partner' : 'Rider Partner'}`}
      badge={status.replace('_', ' ').toUpperCase()}
      showBack={false}
    >
      <div className={`space-y-4 text-xs transition-opacity duration-200 ${checking ? 'opacity-45 animate-pulse' : 'opacity-100'}`}>
        <div className="text-center space-y-2 py-2">
          {isApproved ? (
            <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
          ) : isDeclined || isSuspended ? (
            <XCircle className="w-12 h-12 text-red-600 mx-auto" />
          ) : (
            <Clock className="w-12 h-12 text-amber-500 mx-auto animate-pulse" />
          )}

          <h2 className="font-black text-base text-gray-900">
            {isApproved
              ? 'Account Approved & Active!'
              : isDeclined
                ? 'Application Declined'
                : isSuspended
                  ? 'Account Suspended'
                  : status === 'under_review'
                    ? 'Application Under Review'
                    : 'Pending Admin Verification'}
          </h2>

          <p className="text-gray-600 leading-relaxed">
            {isApproved
              ? 'Your documents have been verified by V RIDE Admin. You can now access your operational dashboard.'
              : isDeclined
                ? 'Your partner application was declined by the V RIDE Admin team. Review the reason below.'
                : isSuspended
                  ? 'Your partner account has been suspended by Admin. Operational access is disabled.'
                  : 'Your registration details and documents have been submitted to the V RIDE Admin Panel. Dashboard access will unlock automatically once approved.'}
          </p>
        </div>

        <div className="p-3.5 rounded-2xl bg-gray-50 border border-gray-200 space-y-1.5">
          {authUser.applicationId && (
            <div className="flex justify-between">
              <span className="text-gray-500 font-semibold">Application ID</span>
              <span className="font-black text-gray-900">{authUser.applicationId}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-gray-500 font-semibold">Role</span>
            <span className="font-black uppercase text-gray-900">{authUser.role}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-500 font-semibold">Status</span>
            <span
              className={`font-black uppercase ${isApproved ? 'text-emerald-700' : isDeclined || isSuspended ? 'text-red-700' : 'text-amber-700'
                }`}
            >
              {status.replace('_', ' ')}
            </span>
          </div>
        </div>

        {authUser.remarks && (
          <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 space-y-1">
            <div className="flex items-center gap-1.5 text-red-800 font-black">
              <ShieldAlert className="w-4 h-4" />
              <span>Admin Remarks / Rejection Reason</span>
            </div>
            <p className="text-red-700 font-semibold">{authUser.remarks}</p>
          </div>
        )}

        {Array.isArray(authUser.verificationHistory) && authUser.verificationHistory.length > 0 && (
          <div className="p-3.5 rounded-2xl bg-white border border-gray-200 space-y-2">
            <span className="font-black text-gray-900 block">Verification History</span>
            <div className="space-y-1.5 max-h-36 overflow-y-auto">
              {authUser.verificationHistory.map((h, idx) => (
                <div key={idx} className="text-[11px] border-l-2 border-[#FFD000] pl-2.5 py-0.5">
                  <span className="font-black text-gray-900 block">{h.action}</span>
                  <span className="text-gray-500">{h.actor || 'System'} · {new Date(h.timestamp).toLocaleString()}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-2 pt-1">
          {isApproved ? (
            <button
              type="button"
              onClick={() => navigate(getDashboardPathForRole(authUser.role), { replace: true })}
              className="w-full py-3 rounded-2xl bg-[#FFD000] hover:bg-yellow-400 text-black font-black flex items-center justify-center gap-2 shadow-sm"
            >
              <span>Open Operational Dashboard</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => refreshStatus(true)}
              disabled={checking}
              className="w-full py-3 rounded-2xl bg-[#FFD000] hover:bg-yellow-400 text-black font-black flex items-center justify-center gap-2 shadow-sm"
            >
              <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
              <span>{checking ? 'Checking Status...' : 'Refresh Approval Status'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={async () => {
              await logoutSession();
              navigate('/partner', { replace: true });
            }}
            className="w-full py-2.5 rounded-2xl bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold flex items-center justify-center gap-2"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </AuthLayoutShell>
  );
};

export default ApplicationStatusScreen;
