import React, { useState, useEffect } from 'react';
import {
  MapPin, Phone, MessageSquare, CheckCircle2, X, Check,
  ChevronRight, Package, Bike, AlertCircle, Navigation,
  QrCode, Banknote, Clock
} from 'lucide-react';
import MapComponent from '../common/MapComponent';
import { apiRequest } from '../../services/api';

/**
 * 4 Rider Workflow Screens matching image copy 34.png:
 * 1. Incoming Ride Request (with countdown timer)
 * 2. Ride in Progress (Mapbox + OTP verification)
 * 3. Food Delivery (Order #FD28491 4-step timeline)
 * 4. Trip Completed (Fare Summary + Done)
 */
export const IncomingRequestScreen = ({ job, onAccept, onReject }) => {
  const [secondsLeft, setSecondsLeft] = useState(28);

  useEffect(() => {
    setSecondsLeft(28);
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          onReject('timeout');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [job?.id]);

  return (
    <div className="bg-white rounded-3xl border border-gray-200 shadow-lg overflow-hidden max-w-md mx-auto">
      <div className="bg-[#10151F] text-white p-4 text-center space-y-1">
        <span className="text-[#FFD000] text-xs font-black tracking-widest uppercase block">((•)) Live Alert</span>
        <h2 className="text-lg font-black">
          {job.jobType === 'food'
            ? 'Incoming Food Order'
            : job.jobType === 'parcel'
              ? 'Incoming Parcel Delivery'
              : 'Incoming Ride Request'}
        </h2>
      </div>

      <div className="p-5 space-y-4">
        {/* Pickup & Drop */}
        <div className="bg-gray-50 rounded-2xl p-3.5 border border-gray-200 space-y-3">
          <div className="flex items-start gap-2.5">
            <span className="w-3 h-3 rounded-full bg-emerald-500 ring-2 ring-emerald-200 mt-1 shrink-0"></span>
            <div>
              <span className="text-[10px] font-bold uppercase text-gray-400 block">Pickup</span>
              <p className="text-xs font-black text-gray-900">{job.pickupTitle}</p>
              <p className="text-[11px] text-gray-500">{job.pickupAddress}</p>
            </div>
          </div>

          <div className="flex items-start gap-2.5 pt-2 border-t border-gray-200">
            <span className="w-3 h-3 rounded-full bg-red-500 ring-2 ring-red-200 mt-1 shrink-0"></span>
            <div>
              <span className="text-[10px] font-bold uppercase text-gray-400 block">Drop</span>
              <p className="text-xs font-black text-gray-900">{job.dropTitle}</p>
              <p className="text-[11px] text-gray-500">{job.dropAddress}</p>
            </div>
          </div>
        </div>

        {/* Fare / Distance / Time */}
        <div className="grid grid-cols-3 gap-2 text-center bg-gray-50 p-3 rounded-2xl border border-gray-100">
          <div>
            <span className="text-[10px] text-gray-500 font-bold block">Estimated Fare</span>
            <span className="text-lg font-black text-gray-900">₹{job.fare}</span>
          </div>
          <div>
            <span className="text-[10px] text-gray-500 font-bold block">Distance</span>
            <span className="text-sm font-black text-gray-900">{job.distance}</span>
          </div>
          <div>
            <span className="text-[10px] text-gray-500 font-bold block">Est. Time</span>
            <span className="text-sm font-black text-gray-900">{job.estTime}</span>
          </div>
        </div>

        {/* Countdown Ring */}
        <div className="flex flex-col items-center py-2">
          <div className="w-16 h-16 rounded-full border-4 border-[#FFD000] flex items-center justify-center shadow-sm">
            <span className="text-base font-black text-gray-900">{secondsLeft} s</span>
          </div>
          <span className="text-xs font-bold text-gray-600 mt-2">
            Accept this {job.jobType === 'food' || job.jobType === 'parcel' ? 'delivery' : 'ride'}?
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onReject('rejected')}
            className="py-3 rounded-2xl bg-red-50 border border-red-200 text-red-700 font-black text-xs flex items-center justify-center gap-1.5 hover:bg-red-100 active:scale-95 transition"
          >
            <X className="w-4 h-4" />
            <span>Reject</span>
          </button>
          <button
            type="button"
            onClick={onAccept}
            className="py-3 rounded-2xl bg-[#FFD000] text-black font-black text-xs flex items-center justify-center gap-1.5 shadow-md hover:bg-yellow-400 active:scale-95 transition"
          >
            <Check className="w-4 h-4 stroke-[3]" />
            <span>Accept</span>
          </button>
        </div>
      </div>
    </div>
  );
};

const resolveStageFromStatus = (status) => {
  const s = String(status || '').toLowerCase();
  if (['arrived_at_drop', 'at_drop', 'payment_pending'].includes(s)) return 'at_drop';
  if (['in_progress', 'on_trip', 'started', 'in_transit'].includes(s)) return 'on_trip';
  if (['arrived_at_pickup', 'arrived', 'at_pickup'].includes(s)) return 'at_pickup';
  return 'to_pickup';
};

const SwipeActionSlider = ({ label = 'Swipe to Start Ride', disabled = false, loading = false, onConfirm }) => {
  const trackRef = React.useRef(null);
  const [dragPct, setDragPct] = useState(0);
  const draggingRef = React.useRef(false);

  const updateFromClientX = (clientX) => {
    const track = trackRef.current;
    if (!track) return 0;
    const rect = track.getBoundingClientRect();
    const maxW = Math.max(1, rect.width - 52);
    const offset = Math.min(maxW, Math.max(0, clientX - rect.left - 26));
    const pct = Math.round((offset / maxW) * 100);
    setDragPct(pct);
    return pct;
  };

  const finishDrag = (clientX) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    const pct = clientX !== undefined ? updateFromClientX(clientX) : dragPct;
    if (pct >= 75 && !disabled && !loading) {
      setDragPct(100);
      onConfirm?.();
      setTimeout(() => setDragPct(0), 500);
    } else {
      setDragPct(0);
    }
  };

  return (
    <div
      ref={trackRef}
      onMouseMove={(e) => { if (draggingRef.current) updateFromClientX(e.clientX); }}
      onMouseUp={(e) => finishDrag(e.clientX)}
      onMouseLeave={() => finishDrag()}
      onTouchMove={(e) => { if (draggingRef.current && e.touches[0]) updateFromClientX(e.touches[0].clientX); }}
      onTouchEnd={(e) => finishDrag(e.changedTouches?.[0]?.clientX)}
      className={`relative h-14 rounded-2xl bg-[#10151F] border-2 border-[#FFD000] overflow-hidden select-none flex items-center justify-center ${
        disabled || loading ? 'opacity-60 cursor-not-allowed' : 'cursor-grab active:cursor-grabbing'
      }`}
    >
      <div
        className="absolute inset-y-0 left-0 bg-[#FFD000]/25 transition-all duration-75"
        style={{ width: `${dragPct}%` }}
      />
      <span className="text-xs font-black text-[#FFD000] tracking-wide pointer-events-none z-10">
        {loading ? 'Verifying OTP & Starting...' : `${label} →`}
      </span>
      <div
        onMouseDown={(e) => {
          if (disabled || loading) return;
          draggingRef.current = true;
          updateFromClientX(e.clientX);
        }}
        onTouchStart={(e) => {
          if (disabled || loading) return;
          draggingRef.current = true;
          if (e.touches[0]) updateFromClientX(e.touches[0].clientX);
        }}
        style={{ left: `calc(${dragPct * 0.78}% + 4px)` }}
        className="absolute top-1 bottom-1 w-12 rounded-xl bg-[#FFD000] text-black flex items-center justify-center shadow-md z-20 transition-all duration-75"
      >
        <ChevronRight className="w-5 h-5 font-black" />
      </div>
    </div>
  );
};

export const RideInProgressScreen = ({
  job,
  riderCoords = null,
  paymentQrUrl = '',
  onMinimize,
  onComplete,
  onCancel,
  chatMessages = [],
  unreadChatCount = 0,
  incomingCallAlert = null,
  onSendChat,
  onClearUnread,
  onDismissCallAlert,
  onSendCallAlert
}) => {
  const [stage, setStage] = useState(() => resolveStageFromStatus(job?.status)); // 'to_pickup' | 'at_pickup' | 'on_trip' | 'at_drop'
  const [otpDigits, setOtpDigits] = useState(['', '', '', '']);
  const [otpError, setOtpError] = useState('');
  const [updatingStage, setUpdatingStage] = useState(false);
  const [showChatModal, setShowChatModal] = useState(false);
  const [showCallModal, setShowCallModal] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelReason, setCancelReason] = useState('Customer not reachable');
  const [showUpiQr, setShowUpiQr] = useState(false);

  useEffect(() => {
    setStage(resolveStageFromStatus(job?.status));
    setOtpDigits(['', '', '', '']);
    setOtpError('');
    setShowChatModal(false);
    setChatInput('');
    setShowCancelModal(false);
    setShowUpiQr(false);
  }, [job?.id]);

  useEffect(() => {
    const dbStage = resolveStageFromStatus(job?.status);
    setStage((prev) => {
      if (dbStage === 'at_drop') return 'at_drop';
      if (dbStage === 'on_trip' && prev !== 'at_drop') return 'on_trip';
      if (dbStage === 'at_pickup' && prev === 'to_pickup') return 'at_pickup';
      return prev;
    });
  }, [job?.status]);

  const handleDigitChange = (idx, val) => {
    const clean = val.replace(/[^0-9]/g, '').slice(-1);
    const next = [...otpDigits];
    next[idx] = clean;
    setOtpDigits(next);
    setOtpError('');
    if (clean && idx < 3) {
      const nextEl = document.getElementById(`ride-otp-${idx + 1}`);
      if (nextEl) nextEl.focus();
    }
  };

  const handleDigitKeyDown = (idx, e) => {
    if (e.key === 'Backspace') {
      if (!otpDigits[idx] && idx > 0) {
        e.preventDefault();
        const next = [...otpDigits];
        next[idx - 1] = '';
        setOtpDigits(next);
        setOtpError('');
        document.getElementById(`ride-otp-${idx - 1}`)?.focus();
      }
    } else if (e.key === 'ArrowLeft' && idx > 0) {
      e.preventDefault();
      document.getElementById(`ride-otp-${idx - 1}`)?.focus();
    } else if (e.key === 'ArrowRight' && idx < 3) {
      e.preventDefault();
      document.getElementById(`ride-otp-${idx + 1}`)?.focus();
    }
  };

  const handleReachedPickup = async () => {
    setUpdatingStage(true);
    const res = await apiRequest(`/rider/jobs/${job.id}/stage`, {
      method: 'PUT',
      body: JSON.stringify({ jobType: job.jobType || 'ride', stage: 'arrived_at_pickup' })
    });
    setUpdatingStage(false);
    if (res && !res.success) {
      setOtpError(res.message || 'Failed to update stage');
      return;
    }
    setStage('at_pickup');
  };

  const handleVerifyAndStart = async () => {
    const entered = otpDigits.join('');
    if (entered.length < 4) {
      setOtpError('Please enter all 4 OTP digits provided by the customer.');
      return;
    }
    setUpdatingStage(true);
    const expected = String(job?.otp || '7492');
    const res = await apiRequest(`/rider/jobs/${job.id}/verify-otp`, {
      method: 'POST',
      body: JSON.stringify({ otp: entered, expectedOtp: expected })
    });
    if (res && !res.success) {
      setUpdatingStage(false);
      setOtpError(res.message || 'Invalid OTP');
      return;
    }
    if (!res && entered !== expected) {
      setUpdatingStage(false);
      setOtpError('Invalid OTP! Please ask customer for correct 4-digit OTP.');
      return;
    }
    await apiRequest(`/rider/jobs/${job.id}/stage`, {
      method: 'PUT',
      body: JSON.stringify({ jobType: job.jobType || 'ride', stage: 'in_progress' })
    });
    setUpdatingStage(false);
    setOtpDigits(['', '', '', '']);
    setOtpError('');
    setStage('on_trip');
  };

  const handleVerifyDropAndComplete = async () => {
    const entered = otpDigits.join('');
    if (entered.length < 4) {
      setOtpError('Please enter the 4-digit Delivery OTP from the receiver.');
      return;
    }
    setUpdatingStage(true);
    const expected = String(job?.otp || '6192');
    const res = await apiRequest(`/rider/jobs/${job.id}/verify-otp`, {
      method: 'POST',
      body: JSON.stringify({ otp: entered, expectedOtp: expected })
    });
    setUpdatingStage(false);
    if (res && !res.success) {
      setOtpError(res.message || 'Invalid Delivery OTP');
      return;
    }
    if (!res && entered !== expected) {
      setOtpError('Invalid Delivery OTP! Please ask receiver for the 4-digit Delivery OTP.');
      return;
    }
    onComplete();
  };

  const handleReachedDrop = async () => {
    setUpdatingStage(true);
    await apiRequest(`/rider/jobs/${job.id}/stage`, {
      method: 'PUT',
      body: JSON.stringify({ jobType: job.jobType || 'ride', stage: 'arrived_at_drop' })
    });
    setUpdatingStage(false);
    setStage('at_drop');
  };

  return (
    <div className="bg-white rounded-3xl border border-gray-200 shadow-lg overflow-hidden max-w-md mx-auto">
      <div className="bg-[#10151F] text-white px-4 py-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {onMinimize && (
              <button
                type="button"
                onClick={onMinimize}
                className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-black text-gray-200 shrink-0 cursor-pointer"
                title="Minimize to Home"
              >
                ← Home
              </button>
            )}
            <h2 className="text-sm font-black truncate">{job.jobType === 'parcel' ? 'Parcel Delivery' : 'Active Ride'} · ₹{job.fare || 0}</h2>
          </div>
          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black shrink-0 ${stage === 'at_drop'
            ? 'bg-amber-300 text-black'
            : stage === 'on_trip'
              ? 'bg-emerald-400 text-black'
              : stage === 'at_pickup'
                ? 'bg-[#FFD000] text-black'
                : 'bg-blue-400 text-black'
            }`}>
            {stage === 'at_drop'
              ? 'At Drop · Collect Pay'
              : stage === 'on_trip'
                ? (job.jobType === 'parcel' ? 'Out for Delivery' : '● On Trip')
                : stage === 'at_pickup'
                  ? 'At Pickup · Enter OTP'
                  : 'Heading to Pickup'}
          </span>
        </div>
        <div className="grid grid-cols-4 gap-1 text-[9px] font-bold">
          <div className={`py-1 px-1 rounded-lg text-center ${stage === 'to_pickup' ? 'bg-[#FFD000] text-black' : 'bg-emerald-500/20 text-emerald-300'}`}>
            1. Pickup
          </div>
          <div className={`py-1 px-1 rounded-lg text-center ${stage === 'at_pickup' ? 'bg-[#FFD000] text-black' : ['on_trip', 'at_drop'].includes(stage) ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-gray-400'}`}>
            2. Start OTP
          </div>
          <div className={`py-1 px-1 rounded-lg text-center ${stage === 'on_trip' ? 'bg-[#FFD000] text-black' : stage === 'at_drop' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-gray-400'}`}>
            3. On Trip
          </div>
          <div className={`py-1 px-1 rounded-lg text-center ${stage === 'at_drop' ? 'bg-[#FFD000] text-black' : 'bg-white/10 text-gray-400'}`}>
            4. Pay &amp; End
          </div>
        </div>
      </div>

      <div className="p-4 space-y-4">
        <MapComponent
          pickupCoords={riderCoords || job.pickupCoords || undefined}
          dropCoords={['on_trip', 'at_drop'].includes(stage) ? (job.dropCoords || undefined) : (job.pickupCoords || undefined)}
          pickupName="Your Live Location"
          dropName={['on_trip', 'at_drop'].includes(stage) ? job.dropTitle : job.pickupTitle}
          vehicleType="bike"
          riderCoords={riderCoords}
          routeLabel={['on_trip', 'at_drop'].includes(stage) ? 'To Drop' : 'To Customer'}
          startPinLabel="You"
          endPinLabel={['on_trip', 'at_drop'].includes(stage) ? 'Drop' : 'Customer'}
          showStartNavigation={true}
          animated={!riderCoords}
          height="220px"
        />

        {/* Rapido-style Active Target Route + 1-Tap Google Maps Navigation */}
        {(() => {
          const isToDrop = stage === 'on_trip' || stage === 'at_drop';
          const targetTitle = isToDrop ? (job.dropTitle || 'Drop Location') : (job.pickupTitle || 'Pickup Location');
          const targetAddr = isToDrop ? (job.dropAddress || job.dropTitle) : (job.pickupAddress || job.pickupTitle);
          const targetCoords = isToDrop ? job.dropCoords : job.pickupCoords;
          const navHref = Array.isArray(targetCoords) && targetCoords.length >= 2
            ? `https://www.google.com/maps/dir/?api=1&destination=${targetCoords[0]},${targetCoords[1]}`
            : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(targetAddr || '')}`;
          return (
            <div className="p-3 rounded-2xl bg-[#10151F] text-white flex items-center justify-between gap-3 shadow-sm">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className={`w-2 h-2 rounded-full shrink-0 ${isToDrop ? 'bg-red-400' : 'bg-emerald-400'}`} />
                  <span className="text-[10px] font-black uppercase tracking-wider text-[#FFD000]">
                    {isToDrop ? 'Drop Destination' : stage === 'at_pickup' ? 'At Pickup Point' : 'Head to Pickup'}
                  </span>
                </div>
                <p className="font-black text-xs text-white truncate mt-0.5">{targetTitle}</p>
                {targetAddr && targetAddr !== targetTitle && (
                  <p className="text-[11px] text-gray-300 truncate">{targetAddr}</p>
                )}
              </div>
              <a
                href={navHref}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-2 rounded-xl bg-[#FFD000] hover:bg-yellow-400 text-black font-black text-[11px] flex items-center gap-1 shrink-0 shadow-xs"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>Navigate</span>
              </a>
            </div>
          );
        })()}

        {(stage === 'at_pickup' || (stage === 'on_trip' && job.jobType === 'parcel')) && (
          <div className="bg-amber-50/70 p-4 rounded-2xl border-2 border-[#FFD000] space-y-2.5 text-center shadow-xs">
            <span className="text-xs font-black text-gray-900 block">
              {stage === 'on_trip'
                ? 'Enter 4-Digit Delivery OTP (from receiver)'
                : job.jobType === 'parcel'
                  ? 'Enter 4-Digit Pickup OTP'
                  : 'Ask Customer for 4-Digit Ride Start OTP'}
            </span>
            <div className="flex justify-center gap-3">
              {otpDigits.map((d, i) => (
                <input
                  key={i}
                  id={`ride-otp-${i}`}
                  type="text"
                  inputMode="numeric"
                  maxLength={1}
                  value={d}
                  onChange={(e) => handleDigitChange(i, e.target.value)}
                  onKeyDown={(e) => handleDigitKeyDown(i, e)}
                  className="w-12 h-12 text-center text-xl font-black bg-white border-2 border-gray-300 rounded-xl focus:border-black focus:outline-none shadow-xs"
                />
              ))}
            </div>
            {otpError && <p className="text-[11px] text-red-600 font-bold">{otpError}</p>}
          </div>
        )}

        {/* Incoming Call Alert from Customer */}
        {incomingCallAlert && (
          <div className="p-3 rounded-2xl bg-emerald-600 text-white flex items-center justify-between gap-2 shadow-md animate-pulse">
            <div className="flex items-center gap-2 text-xs font-black">
              <Phone className="w-4 h-4 shrink-0" />
              <span>{incomingCallAlert.callerName || 'Customer'} is calling you!</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <a
                href={`tel:${String(incomingCallAlert.callerPhone || job.customerPhone || '+919876543210').replace(/\s+/g, '')}`}
                onClick={() => onSendCallAlert?.()}
                className="px-2.5 py-1 rounded-lg bg-white text-emerald-800 font-black text-[11px] cursor-pointer"
              >
                Call Back
              </a>
              <button
                type="button"
                onClick={onDismissCallAlert}
                className="px-2 py-1 rounded-lg bg-emerald-700 text-white text-[11px] font-bold"
              >
                ✕
              </button>
            </div>
          </div>
        )}

        {/* Customer Info */}
        <div className="p-3 rounded-2xl bg-gray-50 border border-gray-200 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-full bg-[#FFD000] text-black flex items-center justify-center font-black text-xs shrink-0">
                {(job.customerName || 'C').split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <h4 className="font-black text-xs text-gray-900">{job.customerName || 'Customer'}</h4>
                <p className="text-[11px] text-gray-500 font-semibold truncate">{job.pickupTitle} → {job.dropTitle}</p>
              </div>
            </div>
            <div className="flex gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  onSendCallAlert?.();
                  setShowCallModal(true);
                }}
                className="w-9 h-9 rounded-full bg-white border border-gray-200 flex items-center justify-center text-gray-800 hover:border-[#FFD000] cursor-pointer"
                title={`Call ${job.customerPhone || 'Customer'}`}
              >
                <Phone className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowChatModal(true);
                  onClearUnread?.();
                }}
                className="w-9 h-9 rounded-full bg-white border border-gray-200 flex items-center justify-center text-gray-800 hover:border-[#FFD000] relative cursor-pointer"
              >
                <MessageSquare className="w-4 h-4" />
                {unreadChatCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-red-600 text-white text-[9px] font-black flex items-center justify-center">
                    {unreadChatCount}
                  </span>
                )}
              </button>
            </div>
          </div>
          {chatMessages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setShowChatModal(true);
                onClearUnread?.();
              }}
              className="w-full text-left px-2.5 py-1.5 rounded-xl bg-white border border-gray-200 text-[11px] text-gray-700 font-semibold truncate cursor-pointer"
            >
              💬 Latest: {chatMessages[chatMessages.length - 1].text}
            </button>
          )}
        </div>

        {/* Live Customer Call Modal */}
        {showCallModal && (() => {
          const rawPhone = String(job.customerPhone || '+919876543210').trim();
          const telHref = `tel:${rawPhone.replace(/\s+/g, '')}`;
          return (
            <div className="fixed inset-0 z-[1100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setShowCallModal(false)}>
              <div className="bg-white w-full max-w-xs rounded-3xl p-5 space-y-4 shadow-2xl text-center" onClick={(e) => e.stopPropagation()}>
                <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 mx-auto flex items-center justify-center">
                  <Phone className="w-7 h-7" />
                </div>
                <div>
                  <h3 className="font-black text-base text-gray-900">{job.customerName || 'Customer'}</h3>
                  <p className="text-sm font-black text-emerald-700 mt-1">{rawPhone}</p>
                  <p className="text-[11px] text-gray-500 mt-1">In-app call alert sent to customer</p>
                </div>
                <div className="space-y-2">
                  <a
                    href={telHref}
                    className="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs flex items-center justify-center gap-2"
                  >
                    <Phone className="w-4 h-4" />
                    <span>Dial {rawPhone} on Phone</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setShowCallModal(false)}
                    className="w-full py-2.5 rounded-2xl bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold text-xs cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

        {/* Live Customer Chat Modal */}
        {showChatModal && (
          <div className="fixed inset-0 z-[1100] bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={() => setShowChatModal(false)}>
            <div className="bg-white w-full max-w-sm rounded-t-3xl sm:rounded-3xl p-4 space-y-3 shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                <div>
                  <h3 className="font-black text-sm text-gray-900">Chat with {job.customerName || 'Customer'}</h3>
                  <p className="text-[10px] text-gray-500">Ride #{job.id}</p>
                </div>
                <button type="button" onClick={() => setShowChatModal(false)} className="w-7 h-7 rounded-full bg-gray-100 flex items-center justify-center text-xs font-black">
                  ✕
                </button>
              </div>
              <div className="h-44 overflow-y-auto space-y-2 p-2 bg-gray-50 rounded-2xl">
                {chatMessages.length === 0 ? (
                  <p className="text-xs text-gray-400 text-center py-12">No messages yet.</p>
                ) : (
                  chatMessages.map((m) => (
                    <div key={m.id} className={`flex ${m.senderRole === 'rider' ? 'justify-end' : 'justify-start'}`}>
                      <div className={`max-w-[80%] px-3 py-2 rounded-2xl text-xs ${m.senderRole === 'rider' ? 'bg-[#10151F] text-white' : 'bg-white border border-gray-200 text-gray-900'}`}>
                        <p className="font-semibold">{m.text}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {['On my way!', 'Reached pickup point', 'Stuck in traffic, 2 mins'].map((quick) => (
                  <button
                    key={quick}
                    type="button"
                    onClick={() => onSendChat?.(quick)}
                    className="px-2.5 py-1 rounded-full bg-yellow-50 border border-yellow-200 text-[10px] font-bold text-gray-800 hover:bg-yellow-100 cursor-pointer"
                  >
                    {quick}
                  </button>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!chatInput.trim()) return;
                  onSendChat?.(chatInput);
                  setChatInput('');
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Type message to customer..."
                  className="flex-1 px-3 py-2 rounded-xl border border-gray-200 text-xs font-semibold focus:outline-none focus:border-black"
                />
                <button type="submit" className="px-4 py-2 rounded-xl bg-[#FFD000] text-black font-black text-xs cursor-pointer">
                  Send
                </button>
              </form>
            </div>
          </div>
        )}

        {/* Action Button */}
        {stage === 'to_pickup' && (
          <button
            type="button"
            disabled={updatingStage}
            onClick={handleReachedPickup}
            className="w-full py-3.5 rounded-2xl bg-[#FFD000] text-black font-black text-xs shadow-md disabled:opacity-60"
          >
            {updatingStage ? 'Updating...' : 'Reached Pickup Location →'}
          </button>
        )}

        {stage === 'at_pickup' && (
          <SwipeActionSlider
            label="Swipe to Start Ride"
            loading={updatingStage}
            onConfirm={handleVerifyAndStart}
          />
        )}

        {stage === 'on_trip' && (
          job.jobType === 'parcel' ? (
            <button
              type="button"
              disabled={updatingStage}
              onClick={handleVerifyDropAndComplete}
              className="w-full py-3.5 rounded-2xl bg-emerald-600 text-white font-black text-xs shadow-md disabled:opacity-60 cursor-pointer"
            >
              {updatingStage ? 'Verifying Drop OTP...' : 'Verify Drop OTP & Complete Delivery ✓'}
            </button>
          ) : (
            <button
              type="button"
              disabled={updatingStage}
              onClick={handleReachedDrop}
              className="w-full py-3.5 rounded-2xl bg-[#FFD000] hover:bg-yellow-400 text-black font-black text-xs shadow-md disabled:opacity-60 cursor-pointer"
            >
              {updatingStage ? 'Updating...' : 'Reached Drop Location →'}
            </button>
          )
        )}

        {stage === 'at_drop' && (() => {
          const payMethod = String(job.paymentMethod || 'PENDING').toUpperCase();
          const isOnlineOrWalletPaid = ['UPI', 'WALLET', 'RAZORPAY', 'ONLINE'].includes(payMethod);
          const isCashSelected = payMethod === 'CASH';
          const cleanQrUrl = String(paymentQrUrl || '').trim();

          return (
            <div className="space-y-3">
              {/* Rapido-style Fare & Payment Header Card */}
              <div className={`p-3.5 rounded-2xl border ${isOnlineOrWalletPaid
                ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                : 'bg-[#FFFDF2] border-[#FFD000]/70 text-gray-900'
                }`}>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-wider text-gray-500 block">
                      {isOnlineOrWalletPaid ? 'Fare Settled' : 'Collect Fare at Drop'}
                    </span>
                    <span className="text-2xl font-black text-gray-900 leading-tight">
                      ₹{job.fare}
                    </span>
                  </div>
                  <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase flex items-center gap-1 ${isOnlineOrWalletPaid
                    ? 'bg-emerald-600 text-white'
                    : isCashSelected
                      ? 'bg-amber-100 text-amber-900 border border-amber-300'
                      : 'bg-gray-900 text-[#FFD000]'
                    }`}>
                    {isOnlineOrWalletPaid ? (
                      <>
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Paid ({payMethod})</span>
                      </>
                    ) : isCashSelected ? (
                      <>
                        <Banknote className="w-3 h-3" />
                        <span>Cash Mode</span>
                      </>
                    ) : (
                      <>
                        <Clock className="w-3 h-3" />
                        <span>Awaiting Payment</span>
                      </>
                    )}
                  </span>
                </div>
                <p className="text-[11px] text-gray-600 mt-1.5 font-medium">
                  {isOnlineOrWalletPaid
                    ? 'Payment received by V RIDE. Tap below to finish the trip.'
                    : 'Customer can pay via their app, scan Admin UPI QR, or pay Cash.'}
                </p>
              </div>

              {isOnlineOrWalletPaid ? (
                <button
                  type="button"
                  disabled={updatingStage}
                  onClick={() => onComplete(false)}
                  className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs shadow-md disabled:opacity-60 cursor-pointer"
                >
                  Complete Ride &amp; Credit Earnings ✓
                </button>
              ) : (
                <div className="space-y-2.5">
                  {/* Show / Hide Admin-Uploaded UPI QR Code Toggle */}
                  <button
                    type="button"
                    onClick={() => setShowUpiQr((v) => !v)}
                    className={`w-full py-3 rounded-2xl border font-black text-xs flex items-center justify-center gap-2 transition cursor-pointer ${showUpiQr
                      ? 'bg-gray-900 text-[#FFD000] border-gray-900'
                      : 'bg-white text-gray-900 border-gray-300 hover:bg-gray-50'
                      }`}
                  >
                    <QrCode className="w-4 h-4" />
                    <span>{showUpiQr ? 'Hide UPI QR Code' : `Show UPI QR Code (₹${job.fare})`}</span>
                  </button>

                  {showUpiQr && (
                    <div className="p-4 rounded-2xl bg-white border-2 border-[#FFD000] shadow-sm text-center space-y-2.5">
                      {cleanQrUrl ? (
                        <>
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-gray-100 text-[10px] font-black text-gray-700 uppercase">
                            <QrCode className="w-3 h-3 text-black" />
                            <span>Scan with GPay · PhonePe · Paytm</span>
                          </div>
                          <div className="mx-auto w-48 h-48 bg-white p-2 rounded-2xl border border-gray-200 flex items-center justify-center">
                            <img
                              src={cleanQrUrl}
                              alt="V RIDE Company Payment QR"
                              className="w-full h-full object-contain rounded-lg"
                            />
                          </div>
                          <p className="font-black text-sm text-gray-900">Pay ₹{job.fare} to V RIDE</p>
                          <button
                            type="button"
                            disabled={updatingStage}
                            onClick={() => onComplete(false)}
                            className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs shadow-sm disabled:opacity-60 cursor-pointer"
                          >
                            Customer Paid via UPI QR ✓ Complete Ride
                          </button>
                        </>
                      ) : (
                        <div className="py-6 space-y-1.5">
                          <div className="w-12 h-12 rounded-2xl bg-gray-100 text-gray-400 mx-auto flex items-center justify-center">
                            <QrCode className="w-6 h-6" />
                          </div>
                          <p className="text-xs font-black text-gray-700">No Payment QR Uploaded</p>
                          <p className="text-[11px] text-gray-500">
                            Admin has not uploaded a UPI QR code yet. Please collect ₹{job.fare} Cash or ask customer to pay in-app.
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Cash Collection CTA */}
                  <button
                    type="button"
                    disabled={updatingStage}
                    onClick={() => onComplete(true)}
                    className="w-full py-3.5 rounded-2xl bg-[#FFD000] hover:bg-yellow-400 text-black font-black text-xs flex items-center justify-center gap-2 shadow-md disabled:opacity-60 cursor-pointer"
                  >
                    <Banknote className="w-4 h-4" />
                    <span>Collect ₹{job.fare} Cash &amp; Complete Ride</span>
                  </button>
                </div>
              )}
            </div>
          );
        })()}

        <button
          type="button"
          onClick={() => setShowCancelModal(true)}
          className="w-full py-2 text-[11px] font-bold text-red-600 hover:underline"
        >
          Cancel Trip (With Reason)
        </button>

        {showCancelModal && (
          <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 space-y-2.5 text-xs">
            <span className="font-black text-red-900 block">Select cancellation reason:</span>
            <select
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              className="w-full p-2 rounded-xl border border-red-200 bg-white font-bold text-xs"
            >
              <option value="Customer not reachable">Customer not reachable</option>
              <option value="Customer asked to cancel">Customer asked to cancel</option>
              <option value="Vehicle breakdown">Vehicle breakdown</option>
              <option value="Wrong pickup address">Wrong pickup address</option>
            </select>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setShowCancelModal(false)}
                className="py-2 rounded-xl bg-white border border-gray-200 font-bold text-gray-700"
              >
                Keep Trip
              </button>
              <button
                type="button"
                onClick={() => onCancel(cancelReason)}
                className="py-2 rounded-xl bg-red-600 text-white font-black"
              >
                Confirm Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const FoodDeliveryScreen = ({
  job,
  onComplete,
  chatMessages = [],
  unreadChatCount = 0,
  incomingCallAlert = null,
  onClearUnread,
  onDismissCallAlert,
  onSendChat,
  onSendCallAlert
}) => {
  const steps = ['Accepted', 'Pickup', 'On the Way', 'Delivered'];
  const [stepIdx, setStepIdx] = useState(1); // 1 = Pickup
  const [codCollected, setCodCollected] = useState(false);
  const [otpDigits, setOtpDigits] = useState(['', '', '', '']);
  const [stageError, setStageError] = useState('');
  const [updatingStage, setUpdatingStage] = useState(false);
  const [showChatModal, setShowChatModal] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [callTarget, setCallTarget] = useState(null); // { name, phone, roleLabel }

  useEffect(() => {
    setStepIdx(1);
    setCodCollected(false);
    setOtpDigits(['', '', '', '']);
    setStageError('');
  }, [job?.id]);

  const handleFoodOtpChange = (idx, val) => {
    const clean = val.replace(/[^0-9]/g, '').slice(-1);
    const next = [...otpDigits];
    next[idx] = clean;
    setOtpDigits(next);
    setStageError('');
    if (clean && idx < 3) {
      const nextEl = document.getElementById(`food-otp-${idx + 1}`);
      if (nextEl) nextEl.focus();
    }
  };

  const handleFoodOtpKeyDown = (idx, e) => {
    if (e.key === 'Backspace') {
      if (!otpDigits[idx] && idx > 0) {
        e.preventDefault();
        const next = [...otpDigits];
        next[idx - 1] = '';
        setOtpDigits(next);
        setStageError('');
        document.getElementById(`food-otp-${idx - 1}`)?.focus();
      }
    } else if (e.key === 'ArrowLeft' && idx > 0) {
      e.preventDefault();
      document.getElementById(`food-otp-${idx - 1}`)?.focus();
    } else if (e.key === 'ArrowRight' && idx < 3) {
      e.preventDefault();
      document.getElementById(`food-otp-${idx + 1}`)?.focus();
    }
  };

  const handleMarkPicked = async () => {
    setUpdatingStage(true);
    setStageError('');
    const res = await apiRequest(`/rider/jobs/${job.id}/stage`, {
      method: 'PUT',
      body: JSON.stringify({ jobType: job.jobType || 'food', stage: 'picked_up' })
    });
    setUpdatingStage(false);
    if (res && !res.success) {
      setStageError(res.message || 'Failed to update pickup status');
      return;
    }
    setStepIdx(2);
  };

  const handleArriving = async () => {
    setUpdatingStage(true);
    setStageError('');
    const res = await apiRequest(`/rider/jobs/${job.id}/stage`, {
      method: 'PUT',
      body: JSON.stringify({ jobType: job.jobType || 'food', stage: 'arriving' })
    });
    setUpdatingStage(false);
    if (res && !res.success) {
      setStageError(res.message || 'Failed to update delivery status');
      return;
    }
    setStepIdx(3);
  };

  const handleConfirmDelivered = async () => {
    if (job.codAmount > 0 && !codCollected) {
      setStageError(`Please collect COD cash (₹${job.codAmount}) before completing delivery.`);
      return;
    }
    const entered = otpDigits.join('');
    if (entered.length < 4) {
      setStageError('Please enter the 4-digit delivery OTP from the customer.');
      return;
    }
    setUpdatingStage(true);
    setStageError('');
    const expected = String(job?.otp || '8375');
    const res = await apiRequest(`/rider/jobs/${job.id}/verify-otp`, {
      method: 'POST',
      body: JSON.stringify({ otp: entered, expectedOtp: expected })
    });
    if (res && !res.success) {
      setUpdatingStage(false);
      setStageError(res.message || 'Invalid Delivery OTP');
      return;
    }
    if (!res && entered !== expected) {
      setUpdatingStage(false);
      setStageError('Invalid Delivery OTP! Please ask customer for correct 4-digit code.');
      return;
    }
    setUpdatingStage(false);
    onComplete();
  };

  return (
    <div className="bg-white rounded-3xl border border-gray-200 shadow-lg overflow-hidden max-w-md mx-auto">
      <div className="bg-[#10151F] text-white px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="w-6 h-6 rounded-full bg-[#FFD000] text-black flex items-center justify-center text-xs font-black">🍴</span>
          <span className="text-sm font-black">Food Delivery</span>
        </div>
        <span className="text-[11px] font-bold text-gray-300 bg-white/10 px-2.5 py-0.5 rounded-full">
          Order #{job.orderCode || 'FD28491'}
        </span>
      </div>

      <div className="p-4 space-y-4">
        {/* 4-Step Timeline */}
        <div className="grid grid-cols-4 gap-1 text-center pt-1">
          {steps.map((s, idx) => {
            const done = idx < stepIdx;
            const current = idx === stepIdx;
            return (
              <div key={s} className="flex flex-col items-center">
                <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-black ${done ? 'bg-emerald-500 text-white' : current ? 'bg-[#FFD000] text-black ring-2 ring-yellow-200' : 'bg-gray-200 text-gray-500'
                  }`}>
                  {done ? '✓' : idx + 1}
                </div>
                <span className={`text-[10px] mt-1 font-bold ${current ? 'text-black' : 'text-gray-500'}`}>{s}</span>
              </div>
            );
          })}
        </div>

        {/* Pickup Restaurant */}
        <div className="p-3 rounded-2xl bg-gray-50 border border-gray-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <img src="/images/food-biryani.jpg" alt="Restaurant" className="w-11 h-11 rounded-xl object-cover shrink-0" />
            <div className="min-w-0">
              <span className="text-[10px] font-bold text-gray-400 block">Pickup from</span>
              <h4 className="font-black text-xs text-gray-900 truncate">{job.pickupTitle || 'Paradise Biryani'}</h4>
              <p className="text-[10px] text-gray-500 truncate">{job.pickupAddress || 'Miyapur, Hyderabad'}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              onSendCallAlert?.();
              setCallTarget({ name: job.pickupTitle || 'Restaurant', phone: job.restaurantPhone || '+91 90001 11222', roleLabel: 'Restaurant Partner' });
            }}
            className="w-9 h-9 rounded-full bg-white border border-gray-200 flex items-center justify-center shrink-0 cursor-pointer hover:bg-gray-100"
            title="Call Restaurant"
          >
            <Phone className="w-4 h-4 text-gray-700" />
          </button>
        </div>

        {/* Deliver To Customer */}
        <div className="p-3 rounded-2xl bg-gray-50 border border-gray-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center shrink-0">
              <MapPin className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold text-gray-400 block">Deliver to</span>
              <h4 className="font-black text-xs text-gray-900 truncate">{job.customerName || 'Customer'}</h4>
              <p className="text-[10px] text-gray-500 truncate">{job.dropAddress || 'Hyderabad'}</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                onSendCallAlert?.();
                setCallTarget({ name: job.customerName || 'Customer', phone: job.customerPhone || '+91 99887 65432', roleLabel: 'Customer' });
              }}
              className="w-9 h-9 rounded-full bg-white border border-gray-200 flex items-center justify-center cursor-pointer hover:bg-gray-100"
              title="Call Customer"
            >
              <Phone className="w-4 h-4 text-gray-700" />
            </button>
            <button
              type="button"
              onClick={() => {
                setShowChatModal(true);
                onClearUnread?.();
              }}
              className="relative w-9 h-9 rounded-full bg-[#FFD000] text-black flex items-center justify-center cursor-pointer hover:bg-yellow-400"
              title="Message Customer / Restaurant"
            >
              <MessageSquare className="w-4 h-4" />
              {unreadChatCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[9px] font-black flex items-center justify-center">
                  {unreadChatCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {incomingCallAlert && (
          <div className="p-3 rounded-2xl bg-emerald-600 text-white flex items-center justify-between gap-2 text-xs">
            <div>
              <p className="font-black">📞 Incoming Call from {incomingCallAlert.callerName || 'Customer'}</p>
              <p className="text-[10px] opacity-90">{incomingCallAlert.callerPhone || 'Tap to view contact'}</p>
            </div>
            <button
              type="button"
              onClick={() => onDismissCallAlert?.()}
              className="px-2.5 py-1 rounded-lg bg-white text-emerald-800 font-black text-[10px] cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Delivery Code OTP */}
        <div className="bg-gray-50 p-3 rounded-2xl border border-gray-200 text-center space-y-2">
          <span className="text-xs font-bold text-gray-600 block">
            Delivery Code (ask customer at drop)
          </span>
          <div className="flex justify-center gap-2">
            {otpDigits.map((d, i) => (
              <input
                key={i}
                id={`food-otp-${i}`}
                type="text"
                inputMode="numeric"
                maxLength={1}
                value={d}
                onChange={(e) => handleFoodOtpChange(i, e.target.value)}
                onKeyDown={(e) => handleFoodOtpKeyDown(i, e)}
                disabled={stepIdx < 3}
                className="w-10 h-10 rounded-xl bg-white border-2 border-gray-300 text-center font-black text-base focus:border-[#FFD000] focus:outline-none disabled:bg-gray-100 disabled:text-gray-400"
              />
            ))}
          </div>
          {stageError && <p className="text-[11px] text-red-600 font-bold">{stageError}</p>}
        </div>

        {/* COD Tracking */}
        {job.codAmount > 0 && (
          <label className="flex items-center justify-between p-3 rounded-2xl bg-yellow-50 border border-yellow-200 text-xs font-bold cursor-pointer">
            <span>Collect COD Cash: ₹{job.codAmount}</span>
            <input type="checkbox" checked={codCollected} onChange={(e) => setCodCollected(e.target.checked)} className="w-4 h-4 accent-black" />
          </label>
        )}

        {stepIdx === 1 && (
          <button
            type="button"
            disabled={updatingStage}
            onClick={handleMarkPicked}
            className="w-full py-3.5 rounded-2xl bg-[#FFD000] text-black font-black text-xs shadow-md disabled:opacity-60"
          >
            {updatingStage ? 'Updating...' : '📦 Mark as Picked (I have collected the order)'}
          </button>
        )}

        {stepIdx === 2 && (
          <button
            type="button"
            disabled={updatingStage}
            onClick={handleArriving}
            className="w-full py-3.5 rounded-2xl bg-[#FFD000] text-black font-black text-xs shadow-md disabled:opacity-60"
          >
            {updatingStage ? 'Updating...' : 'Reached Customer & Verify OTP →'}
          </button>
        )}

        {stepIdx === 3 && (
          <button
            type="button"
            disabled={updatingStage}
            onClick={handleConfirmDelivered}
            className="w-full py-3.5 rounded-2xl bg-emerald-600 text-white font-black text-xs shadow-md disabled:opacity-60"
          >
            {updatingStage ? 'Verifying OTP...' : 'Confirm Order Delivered ✓'}
          </button>
        )}
      </div>

      {/* In-App Call Modal */}
      {callTarget && (
        <div className="fixed inset-0 z-[1100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setCallTarget(null)}>
          <div className="bg-white w-full max-w-xs rounded-3xl p-5 space-y-4 shadow-2xl text-center" onClick={(e) => e.stopPropagation()}>
            <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 mx-auto flex items-center justify-center">
              <Phone className="w-7 h-7" />
            </div>
            <div>
              <h3 className="font-black text-base text-gray-900">{callTarget.name}</h3>
              <p className="text-[11px] text-gray-500">{callTarget.roleLabel}</p>
              <p className="text-sm font-black text-emerald-700 mt-1">{callTarget.phone}</p>
              <p className="text-[11px] text-gray-500 mt-1">In-app call alert sent</p>
            </div>
            <div className="space-y-2">
              <a
                href={`tel:${String(callTarget.phone || '').replace(/\s+/g, '')}`}
                className="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs flex items-center justify-center gap-2"
              >
                <Phone className="w-4 h-4" />
                <span>Dial {callTarget.phone}</span>
              </a>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(callTarget.phone).catch(() => {});
                  setCallTarget(null);
                }}
                className="w-full py-2.5 rounded-2xl bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold text-xs cursor-pointer"
              >
                Copy Phone &amp; Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Live Chat Modal */}
      {showChatModal && (
        <div className="fixed inset-0 z-[1100] bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={() => setShowChatModal(false)}>
          <div className="bg-white w-full max-w-sm rounded-t-3xl sm:rounded-3xl p-4 space-y-3 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-2 border-b border-gray-100">
              <div>
                <h3 className="font-black text-sm text-gray-900">Order Chat · #{job.id}</h3>
                <p className="text-[10px] text-gray-500">{job.customerName || 'Customer'} &amp; {job.pickupTitle || 'Restaurant'}</p>
              </div>
              <button type="button" onClick={() => setShowChatModal(false)} className="w-7 h-7 rounded-full bg-gray-100 flex items-center justify-center text-xs font-black cursor-pointer">
                ✕
              </button>
            </div>
            <div className="h-48 overflow-y-auto space-y-2 p-2.5 bg-gray-50 rounded-2xl">
              {chatMessages.length === 0 ? (
                <p className="text-[11px] text-gray-400 text-center py-12 font-semibold">
                  No messages yet. Message customer or restaurant!
                </p>
              ) : (
                chatMessages.map((m) => (
                  <div key={m.id} className={`flex ${m.senderRole === 'rider' ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[78%] px-3 py-2 rounded-2xl text-xs font-medium ${
                        m.senderRole === 'rider'
                          ? 'bg-black text-[#FFD000] rounded-br-xs'
                          : 'bg-white border border-gray-200 text-gray-800 rounded-bl-xs'
                      }`}
                    >
                      {m.senderRole !== 'rider' && m.senderName && (
                        <span className="text-[9px] font-black text-gray-500 block mb-0.5">{m.senderName}</span>
                      )}
                      {m.text}
                    </div>
                  </div>
                ))
              )}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!chatInput.trim()) return;
                onSendChat?.(chatInput.trim());
                setChatInput('');
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Type a message..."
                className="flex-1 px-3 py-2.5 rounded-xl bg-gray-100 text-xs font-semibold focus:outline-none"
              />
              <button type="submit" className="px-4 py-2.5 rounded-xl bg-[#FFD000] text-black font-black text-xs cursor-pointer">
                Send
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export const TripCompletedScreen = ({ summary, onDone }) => {
  const [showPaymentDetails, setShowPaymentDetails] = useState(false);

  return (
    <div className="bg-white rounded-3xl border border-gray-200 shadow-lg overflow-hidden max-w-md mx-auto">
      <div className="bg-[#10151F] text-white p-6 text-center space-y-2">
        <div className="w-14 h-14 rounded-full bg-emerald-500 text-white mx-auto flex items-center justify-center shadow-lg">
          <CheckCircle2 className="w-8 h-8" />
        </div>
        <h2 className="text-lg font-black">Trip Completed</h2>
        <p className="text-xs text-gray-300">
          {summary.jobType === 'food'
            ? 'Food order delivered successfully'
            : summary.jobType === 'parcel'
              ? 'Parcel delivered successfully'
              : 'Ride successfully completed'}
        </p>
      </div>

      <div className="p-5 space-y-4">
        <div className="bg-gray-50 rounded-2xl border border-gray-200 p-4 space-y-2.5 text-xs">
          <h3 className="font-black text-gray-900 pb-2 border-b border-gray-200">Fare Summary</h3>
          <div className="flex justify-between">
            <span className="text-gray-600">Trip Fare</span>
            <span className="font-bold text-gray-900">₹{summary.fare}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-600">Platform Fee</span>
            <span className="font-bold text-red-600">- ₹{summary.platformFee}</span>
          </div>
          {summary.tips > 0 && (
            <div className="flex justify-between">
              <span className="text-gray-600">Customer Tip</span>
              <span className="font-bold text-emerald-600">+ ₹{summary.tips}</span>
            </div>
          )}
          <div className="flex justify-between pt-2 border-t border-gray-200 bg-yellow-50 -mx-4 -mb-4 p-4 rounded-b-2xl">
            <span className="font-black text-gray-900 text-sm">Your Earnings</span>
            <span className="font-black text-gray-900 text-base">₹{summary.netEarnings}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowPaymentDetails((prev) => !prev)}
          className="w-full text-left p-3.5 rounded-2xl bg-emerald-50 hover:bg-emerald-100/70 border border-emerald-200 flex items-center justify-between text-xs cursor-pointer transition"
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <div>
              <span className="font-black text-gray-900 block">Payment Status</span>
              <span className="text-[11px] text-emerald-800 font-semibold">
                {String(summary.paymentMode || '').toUpperCase() === 'CASH'
                  ? `Cash Collected (₹${summary.platformFee} V RIDE Commission Due)`
                  : `Paid by Customer (${summary.paymentMode || 'UPI'})`}
              </span>
            </div>
          </div>
          <ChevronRight className={`w-4 h-4 text-emerald-700 transition-transform ${showPaymentDetails ? 'rotate-90' : ''}`} />
        </button>

        {showPaymentDetails && (
          <div className="p-3.5 rounded-2xl bg-gray-50 border border-gray-200 space-y-1.5 text-[11px]">
            <div className="flex justify-between">
              <span className="text-gray-500">Payment Mode</span>
              <span className="font-bold text-gray-900">{summary.paymentMode || 'UPI'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Customer Paid</span>
              <span className="font-bold text-gray-900">₹{summary.fare}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Platform Commission</span>
              <span className="font-bold text-red-600">- ₹{summary.platformFee}</span>
            </div>
            <div className="flex justify-between pt-1.5 border-t border-gray-200">
              <span className="font-black text-gray-900">
                {String(summary.paymentMode || '').toUpperCase() === 'CASH' ? 'Cash Kept by You' : 'Net Credited to Wallet'}
              </span>
              <span className="font-black text-emerald-700">₹{summary.netEarnings}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Settlement Status</span>
              <span className="font-bold text-emerald-700">
                {String(summary.paymentMode || '').toUpperCase() === 'CASH' ? 'Commission Added to Cash Dues' : 'Settled ✓'}
              </span>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onDone}
          className="w-full py-3.5 rounded-2xl bg-[#FFD000] hover:bg-yellow-400 text-black font-black text-xs shadow-md active:scale-98 transition"
        >
          Done
        </button>
      </div>
    </div>
  );
};
