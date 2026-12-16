import React, { useState, useEffect } from 'react';
import {
  ArrowLeft, Headphones, Phone, MessageSquare, Star,
  ChevronRight, ChevronDown, CheckCircle2, ShieldCheck, Navigation, X
} from 'lucide-react';
import MapComponent from '../common/MapComponent';
import { useApp } from '../../context/AppContext';
import { apiRequest } from '../../services/api';
import { getSocket } from '../../services/socket';

export const TrackOrder = ({ onBack, onNavigateHome }) => {
  const { activeFoodOrder, setActiveFoodOrder, authUser } = useApp();
  const [showSupportBanner, setShowSupportBanner] = useState(false);

  useEffect(() => {
    if (!activeFoodOrder?.id) return;
    apiRequest(`/food/orders/${activeFoodOrder.id}`).then((res) => {
      if (res?.success && res.order) {
        const o = res.order;
        setActiveFoodOrder((prev) => ({
          ...prev,
          status: o.status || prev?.status,
          partnerName: o.partner_name || prev?.partnerName || 'Assigning Rider...',
          partnerPhone: o.partner_phone || prev?.partnerPhone || '',
          otp: o.otp || prev?.otp
        }));
      }
    });
  }, [activeFoodOrder?.id]);
  const [showOrderDetails, setShowOrderDetails] = useState(false);
  const [showChatModal, setShowChatModal] = useState(false);
  const [showCallModal, setShowCallModal] = useState(false);
  const [incomingCallBanner, setIncomingCallBanner] = useState(null);
  const [chatMessages, setChatMessages] = useState([]);
  const [newChatInput, setNewChatInput] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [cancelledPopup, setCancelledPopup] = useState(false);

  useEffect(() => {
    const orderId = activeFoodOrder?.id;
    if (!orderId) return;
    const socket = getSocket();
    if (!socket) return;
    const onChat = (msg) => {
      if (msg?.jobId !== orderId) return;
      setChatMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
    };
    const onCall = (alert) => {
      if (alert?.jobId !== orderId || alert.callerRole === 'customer') return;
      setIncomingCallBanner(alert);
    };
    socket.on('ride:chat', onChat);
    socket.on('ride:call_alert', onCall);
    return () => {
      socket.off('ride:chat', onChat);
      socket.off('ride:call_alert', onCall);
    };
  }, [activeFoodOrder?.id]);

  const handleSendChat = () => {
    const clean = newChatInput.trim();
    if (!clean || !activeFoodOrder?.id) return;
    const msg = {
      id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      jobId: activeFoodOrder.id,
      jobType: 'food',
      senderRole: 'customer',
      senderName: authUser?.name || 'Customer',
      text: clean,
      timestamp: new Date().toISOString()
    };
    getSocket()?.emit('ride:chat', msg);
    setChatMessages((prev) => [...prev, msg]);
    setNewChatInput('');
  };

  if (!activeFoodOrder) {
    return (
      <div className="flex flex-col min-h-full bg-white pb-8 select-none">
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-gray-100">
          <button onClick={onBack} className="p-1 rounded-full hover:bg-gray-100 text-gray-800">
            <ArrowLeft className="w-5 h-5 stroke-[2.2]" />
          </button>
          <h1 className="text-base font-bold text-gray-900">Track Order</h1>
        </div>
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-3">
          <p className="text-sm font-bold text-gray-800">No active food order</p>
          <p className="text-xs text-gray-500">Place a food order from any restaurant to track it live here.</p>
          <button
            onClick={onNavigateHome}
            className="px-5 py-2.5 rounded-xl bg-[#FFD000] text-black font-black text-xs"
          >
            Back to Home
          </button>
        </div>
      </div>
    );
  }

  const statusStepMap = {
    placed: 1,
    accepted: 2,
    preparing: 2,
    ready: 2,
    accepted_by_rider: 3,
    picked_up: 3,
    arriving: 4,
    delivered: 5,
    completed: 5
  };
  const currentStatusLower = String(activeFoodOrder?.status || 'placed').toLowerCase();
  const stepNum = statusStepMap[currentStatusLower] || activeFoodOrder?.currentStep || 1;
  const progressWidths = { 1: '0%', 2: '25%', 3: '50%', 4: '75%', 5: '100%' };
  const orderItems = Array.isArray(activeFoodOrder?.items) ? activeFoodOrder.items : [];
  const totalItemCount = orderItems.reduce((sum, i) => sum + Number(i.quantity || i.qty || 1), 0);
  const partnerName = activeFoodOrder?.partnerName || 'Assigning Rider...';
  const partnerPhone = activeFoodOrder?.partnerPhone || '';
  const partnerRating = activeFoodOrder?.partnerRating || null;
  const partnerTrips = activeFoodOrder?.partnerTrips || 'Awaiting Assignment';
  const partnerAvatar = activeFoodOrder?.partnerAvatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150';
  const hasRealCoords =
    Array.isArray(activeFoodOrder?.pickupCoords) &&
    activeFoodOrder.pickupCoords.length >= 2 &&
    Array.isArray(activeFoodOrder?.dropCoords) &&
    activeFoodOrder.dropCoords.length >= 2;

  return (
    <div className="flex flex-col min-h-full bg-white pb-8 select-none">
      {/* Header matching Screen 8 in image.png */}
      <div className="flex items-center justify-between px-4 py-3.5 border-b border-gray-100 bg-white sticky top-0 z-20">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="p-1 rounded-full hover:bg-gray-100 text-gray-800 transition active:scale-95"
            aria-label="Go back"
          >
            <ArrowLeft className="w-5 h-5 stroke-[2.2]" />
          </button>
          <h1 className="text-base font-bold text-gray-900">Track Order</h1>
        </div>

        {/* Headset support icon matching screenshot */}
        <button
          type="button"
          onClick={() => setShowSupportBanner((p) => !p)}
          className="p-1.5 rounded-full hover:bg-gray-100 text-gray-800 transition"
          aria-label="Support"
        >
          <Headphones className="w-5 h-5" />
        </button>
      </div>

      {showSupportBanner && (
        <div className="mx-4 mt-3 p-3 rounded-2xl bg-yellow-50 border border-yellow-200 text-xs text-gray-800 flex items-center justify-between gap-2">
          <span>24x7 Priority Support Helpline: <strong className="text-black">1800-200-8743</strong></span>
          <a href="tel:18002008743" className="px-2.5 py-1 rounded-lg bg-black text-[#FFD600] font-black text-[10px]">Call</a>
        </div>
      )}

      {/* Map View matching reference screenshot */}
      <div className="p-4 bg-white">
        <MapComponent
          pickupCoords={hasRealCoords ? activeFoodOrder.pickupCoords : [17.4483, 78.3915]}
          dropCoords={hasRealCoords ? activeFoodOrder.dropCoords : [17.4483, 78.3915]}
          pickupName={activeFoodOrder.restaurantName || 'Restaurant'}
          dropName={activeFoodOrder.deliveryAddress || 'Delivery Address'}
          vehicleType="bike"
          showRoute={hasRealCoords}
          animated={hasRealCoords}
          height="220px"
        />
      </div>

      <div className="px-5 space-y-4">
        {/* Status Heading */}
        <div>
          <h2 className="text-lg font-black text-gray-900 leading-tight">
            {(() => {
              const st = String(activeFoodOrder?.status || 'placed').toLowerCase();
              if (st === 'delivered' || st === 'completed') return 'Order Delivered';
              if (st === 'arriving') return 'Arriving Soon';
              if (st === 'picked_up') return 'Order Picked Up';
              if (st === 'accepted_by_rider') return 'Rider Assigned';
              if (st === 'ready') return 'Ready for Pickup';
              if (st === 'accepted' || st === 'preparing') return 'Preparing Your Order';
              return 'Order Placed';
            })()}
          </h2>
          <p className="text-xs text-gray-500 font-medium mt-0.5 capitalize">
            Status: {(activeFoodOrder?.status || 'placed').replace(/_/g, ' ')} · {activeFoodOrder.restaurantName}
          </p>
        </div>

        {/* Stepper Progress: Order Placed -> Preparing -> Picked Up -> Arriving -> Delivered */}
        <div className="py-2">
          <div className="relative flex items-center justify-between">
            <div className="absolute top-1/2 left-0 right-0 h-1 bg-gray-200 -translate-y-1/2 z-0"></div>
            <div
              className={`absolute top-1/2 left-0 h-1 -translate-y-1/2 z-0 transition-all ${stepNum >= 5 ? 'bg-emerald-500' : 'bg-vride-yellow'}`}
              style={{ width: progressWidths[stepNum] || '0%' }}
            ></div>

            {[
              { step: 1, label: 'Order Placed' },
              { step: 2, label: 'Preparing' },
              { step: 3, label: 'Picked Up' },
              { step: 4, label: 'Arriving' },
              { step: 5, label: 'Delivered' }
            ].map((s) => {
              const doneOrCurrent = stepNum >= s.step;
              const isCurrent = stepNum === s.step;
              const isDeliveredFinal = stepNum >= 5;
              return (
                <div key={s.step} className="relative z-10 flex flex-col items-center">
                  <span
                    className={`w-4 h-4 rounded-full border-2 border-white ${
                      isDeliveredFinal
                        ? 'bg-emerald-500 ring-2 ring-emerald-200'
                        : doneOrCurrent
                          ? 'bg-vride-yellow ring-2 ring-yellow-400'
                          : 'bg-gray-300'
                    } ${isCurrent && !isDeliveredFinal ? 'animate-pulse' : ''}`}
                  ></span>
                  <span className={`text-[10px] font-bold mt-1 ${
                    isDeliveredFinal && s.step === 5
                      ? 'text-emerald-700 font-black'
                      : doneOrCurrent
                        ? 'text-gray-900'
                        : 'text-gray-400'
                  }`}>
                    {s.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Driver Card */}
        <div className="p-3.5 rounded-2xl bg-white border border-gray-100 shadow-sm flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            {activeFoodOrder?.partner_name ? (
              <img
                src={partnerAvatar}
                alt={partnerName}
                className="w-12 h-12 rounded-full object-cover ring-2 ring-yellow-400 shrink-0"
              />
            ) : (
              <div className="w-12 h-12 rounded-full bg-yellow-50 border border-yellow-200 flex items-center justify-center text-xl shrink-0 animate-pulse">
                🛵
              </div>
            )}
            <div className="min-w-0">
              <h3 className="font-extrabold text-sm text-gray-900 truncate">
                {activeFoodOrder?.partner_name
                  ? partnerName
                  : ['delivered', 'completed'].includes(String(activeFoodOrder?.status || '').toLowerCase())
                    ? 'Delivered by Restaurant Partner'
                    : ['rejected', 'cancelled'].includes(String(activeFoodOrder?.status || '').toLowerCase())
                      ? 'Order Cancelled'
                      : 'Finding a Delivery Partner'}
              </h3>
              {activeFoodOrder?.partner_name ? (
                <div className="flex items-center gap-1 text-xs text-gray-500 mt-0.5">
                  {partnerRating && (
                    <>
                      <Star className="w-3.5 h-3.5 fill-yellow-400 text-yellow-400" />
                      <span className="font-bold text-gray-900">{partnerRating}</span>
                    </>
                  )}
                  <span>({partnerTrips})</span>
                </div>
              ) : (
                <p className="text-[11px] text-gray-500 mt-0.5">
                  {['delivered', 'completed'].includes(String(activeFoodOrder?.status || '').toLowerCase())
                    ? `${activeFoodOrder?.restaurant_name || 'Restaurant'} completed delivery`
                    : ['ready', 'ready_for_pickup'].includes(String(activeFoodOrder?.status || '').toLowerCase())
                      ? 'Order is ready! Waiting for a nearby rider to accept'
                      : 'Assigned once restaurant marks order ready'}
                </p>
              )}
            </div>
          </div>

          {activeFoodOrder?.partner_name && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (activeFoodOrder?.id) {
                    getSocket()?.emit('ride:call_alert', {
                      jobId: activeFoodOrder.id,
                      callerRole: 'customer',
                      callerName: authUser?.name || 'Customer',
                      callerPhone: authUser?.phone || ''
                    });
                  }
                  setShowCallModal(true);
                }}
                className="w-9 h-9 rounded-full bg-yellow-100 text-yellow-800 flex items-center justify-center hover:bg-yellow-200 transition active:scale-95 cursor-pointer"
                title="Call Delivery Partner"
              >
                <Phone className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setShowChatModal(true)}
                className="w-9 h-9 rounded-full bg-yellow-100 text-yellow-800 flex items-center justify-center hover:bg-yellow-200 transition active:scale-95 cursor-pointer"
                title="Chat with Partner / Restaurant"
              >
                <MessageSquare className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {incomingCallBanner && (
          <div className="p-3 rounded-2xl bg-emerald-600 text-white flex items-center justify-between gap-2 text-xs shadow-md">
            <div>
              <p className="font-black">📞 Incoming Call from {incomingCallBanner.callerName || 'Partner'}</p>
              <p className="text-[11px] opacity-90">{incomingCallBanner.callerPhone || partnerPhone || 'Tap to view contact'}</p>
            </div>
            <button
              type="button"
              onClick={() => setIncomingCallBanner(null)}
              className="px-2.5 py-1 rounded-lg bg-white text-emerald-800 font-black text-[11px] cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Delivery OTP Badge (hide after delivery/cancellation) */}
        {!['delivered', 'completed', 'cancelled', 'rejected'].includes(String(activeFoodOrder?.status || '').toLowerCase()) && (
          <div className="p-3 bg-yellow-50 rounded-2xl border border-yellow-200 flex items-center justify-between text-xs">
            <div>
              <span className="text-[10px] font-bold text-gray-500 uppercase block">Delivery OTP</span>
              <span className="font-black text-black text-lg tracking-wider">
                {activeFoodOrder?.otp || '----'}
              </span>
            </div>
            <span className="text-[11px] text-gray-600 font-medium max-w-[170px] text-right">
              {activeFoodOrder?.partner_name
                ? `Share this OTP with ${partnerName} upon arrival`
                : 'Share this OTP with your delivery partner upon arrival'}
            </span>
          </div>
        )}

        {/* Order Details Expandable */}
        <div className="border border-gray-100 rounded-2xl bg-white overflow-hidden shadow-xs">
          <button
            onClick={() => setShowOrderDetails(!showOrderDetails)}
            className="w-full p-3.5 flex items-center justify-between text-left hover:bg-gray-50 transition"
          >
            <div className="flex items-center gap-2.5">
              <span className="p-1.5 rounded-lg bg-gray-100 text-gray-700">📦</span>
              <div>
                <h4 className="font-bold text-xs text-gray-900">Order Details</h4>
                <p className="text-[11px] text-gray-500 font-medium">
                  {(() => {
                    const cnt = totalItemCount || orderItems.length;
                    return `${cnt} ${cnt === 1 ? 'Item' : 'Items'} · ₹${activeFoodOrder.total || 0}`;
                  })()}
                </p>
              </div>
            </div>
            {showOrderDetails ? (
              <ChevronDown className="w-4 h-4 text-gray-400" />
            ) : (
              <ChevronRight className="w-4 h-4 text-gray-400" />
            )}
          </button>

          {showOrderDetails && (
            <div className="p-3.5 pt-0 border-t border-gray-100 text-xs space-y-2">
              {orderItems.map((item, idx) => {
                const q = Number(item.quantity || item.qty || 1);
                return (
                  <div key={item.id || idx} className="flex justify-between py-1">
                    <span className="text-gray-700">{q}x {item.name}</span>
                    <span className="font-bold text-gray-900">₹{Number(item.price || 0) * q}</span>
                  </div>
                );
              })}
              <div className="pt-2 border-t border-gray-100 flex justify-between font-bold">
                <span>Total ({activeFoodOrder.paymentMethod || 'UPI'})</span>
                <span className="text-black">₹{activeFoodOrder.total || 0}</span>
              </div>
            </div>
          )}
        </div>

        {['placed', 'accepted', 'preparing', 'ready'].includes(String(activeFoodOrder.status || 'placed').toLowerCase()) && (
          <button
            type="button"
            disabled={cancelling}
            onClick={async () => {
              setCancelling(true);
              const res = await apiRequest(`/food/orders/${activeFoodOrder.id}/status`, {
                method: 'PUT',
                body: JSON.stringify({ status: 'cancelled' })
              });
              setCancelling(false);
              if (res?.success) {
                setCancelledPopup(true);
              }
            }}
            className="w-full py-3 rounded-2xl bg-red-50 text-red-700 border border-red-200 font-bold text-xs hover:bg-red-100 transition cursor-pointer disabled:opacity-60"
          >
            {cancelling ? 'Cancelling Order...' : 'Cancel Food Order'}
          </button>
        )}

        {['delivered', 'completed', 'cancelled', 'rejected'].includes(String(activeFoodOrder.status || '').toLowerCase()) && (
          <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2.5 text-center">
            <p className="text-xs font-black text-emerald-900">
              {['cancelled', 'rejected'].includes(String(activeFoodOrder.status || '').toLowerCase())
                ? 'This order has been closed.'
                : 'Your order has been delivered! Enjoy your meal.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setActiveFoodOrder(null);
                onNavigateHome?.();
              }}
              className="w-full py-3 rounded-xl bg-[#FFD000] hover:bg-yellow-400 text-black font-black text-xs cursor-pointer shadow-xs"
            >
              Done · Back to Home
            </button>
          </div>
        )}
      </div>

      {cancelledPopup && (
        <div className="fixed inset-0 z-[1100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xs w-full p-5 space-y-3 text-center shadow-2xl">
            <div className="w-12 h-12 rounded-full bg-red-50 text-red-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <h3 className="font-black text-base text-gray-900">Food Order Cancelled Successfully</h3>
            <p className="text-xs text-gray-500">Your food order has been cancelled.</p>
            <button
              type="button"
              onClick={() => {
                setCancelledPopup(false);
                setActiveFoodOrder(null);
                onNavigateHome?.();
              }}
              className="w-full py-2.5 rounded-xl bg-[#FFD400] hover:bg-yellow-400 text-black font-black text-xs cursor-pointer"
            >
              OK
            </button>
          </div>
        </div>
      )}

      {/* IN-APP CALL MODAL */}
      {showCallModal && (
        <div className="fixed inset-0 z-[1100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setShowCallModal(false)}>
          <div className="bg-white w-full max-w-xs rounded-3xl p-5 space-y-4 shadow-2xl text-center" onClick={(e) => e.stopPropagation()}>
            <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 mx-auto flex items-center justify-center">
              <Phone className="w-7 h-7" />
            </div>
            <div>
              <h3 className="font-black text-base text-gray-900">{partnerName}</h3>
              <p className="text-sm font-black text-emerald-700 mt-1">{partnerPhone || '+91 98480 12345'}</p>
              <p className="text-[11px] text-gray-500 mt-1">In-app call alert sent to delivery partner</p>
            </div>
            <div className="space-y-2">
              <a
                href={`tel:${String(partnerPhone || '+919848012345').replace(/\s+/g, '')}`}
                className="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs flex items-center justify-center gap-2"
              >
                <Phone className="w-4 h-4" />
                <span>Dial {partnerPhone || '+91 98480 12345'}</span>
              </a>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(partnerPhone || '+919848012345').catch(() => { });
                  setShowCallModal(false);
                }}
                className="w-full py-2.5 rounded-2xl bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold text-xs cursor-pointer"
              >
                Copy Phone &amp; Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CHAT MODAL */}
      {showChatModal && (
        <div className="fixed inset-0 z-[1100] bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={() => setShowChatModal(false)}>
          <div className="bg-white w-full max-w-sm rounded-t-3xl sm:rounded-3xl p-4 space-y-3 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            {/* Chat header */}
            <div className="flex items-center justify-between pb-2 border-b border-gray-100">
              <div className="flex items-center gap-2.5">
                <img
                  src={partnerAvatar}
                  alt={partnerName}
                  className="w-8 h-8 rounded-full object-cover"
                />
                <div>
                  <h4 className="font-bold text-xs text-gray-900">{partnerName} (Partner)</h4>
                  <span className="text-[10px] text-green-600 font-bold">● Live Order #{activeFoodOrder?.id}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowChatModal(false)}
                className="w-7 h-7 rounded-full bg-gray-100 flex items-center justify-center text-gray-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Chat messages stream */}
            <div className="h-52 overflow-y-auto space-y-2 p-2.5 bg-gray-50 rounded-2xl">
              {chatMessages.length === 0 ? (
                <p className="text-[11px] text-gray-400 text-center py-14 font-semibold">
                  No messages yet. Say hi to {partnerName}!
                </p>
              ) : (
                chatMessages.map((msg) => {
                  const isMine = msg.senderRole === 'customer' || msg.sender === 'user';
                  return (
                    <div key={msg.id} className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                      <div
                        className={`max-w-[78%] px-3 py-2 rounded-2xl text-xs font-medium ${isMine
                          ? 'bg-black text-[#FFD600] rounded-br-xs'
                          : 'bg-white border border-gray-200 text-gray-800 rounded-bl-xs'
                          }`}
                      >
                        {!isMine && msg.senderName && (
                          <span className="text-[9px] font-black text-gray-500 block mb-0.5">{msg.senderName}</span>
                        )}
                        {msg.text}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Input bar */}
            <div className="pt-1 flex gap-2">
              <input
                type="text"
                value={newChatInput}
                onChange={(e) => setNewChatInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSendChat()}
                placeholder="Type a message..."
                className="flex-1 px-3 py-2.5 rounded-xl bg-gray-100 text-xs font-medium focus:outline-none"
              />
              <button
                type="button"
                onClick={handleSendChat}
                className="px-4 py-2.5 rounded-xl bg-[#FFD600] text-black font-black text-xs shadow-xs cursor-pointer"
              >
                Send
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
export default TrackOrder;
