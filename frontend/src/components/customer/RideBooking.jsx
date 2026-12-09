import React, { useState, useEffect, useRef } from 'react';
import {
  ArrowLeft, ArrowUpDown, Info, Shield, Phone, MessageSquare,
  AlertTriangle, CheckCircle2, Star, Navigation, MapPin, Heart,
  Clock, Search, Plus, ChevronDown, ChevronRight, X
} from 'lucide-react';
import MapComponent from '../common/MapComponent';
import { useApp } from '../../context/AppContext';
import { apiRequest, calcDistanceKm, detectCurrentGpsWithAddress, fetchNearbyPlaces, openRazorpayCheckout, searchMapboxPlaces } from '../../services/api';
import { formatActiveRegionLabel, validateLocationAgainstBoundary } from '../../utils/boundaryHelper';
import { getSocket } from '../../services/socket';

export const RideBooking = ({ onNavigate, onBack, rebookRoute, onClearRebook }) => {
  const { currentUser, setCurrentUser, activeRide, setActiveRide, activeBoundary, selectedLocation, selectedAddress, selectedCoords, updateLocation } = useApp();
  const [detectingGps, setDetectingGps] = useState(false);
  const [gpsNotice, setGpsNotice] = useState('');
  const [pickupManuallyEdited, setPickupManuallyEdited] = useState(false);
  const [paymentMode, setPaymentMode] = useState(() => (localStorage.getItem('vride_autopay') === '1' ? 'wallet' : 'razorpay'));
  const [showWalletConfirmModal, setShowWalletConfirmModal] = useState(false);
  const [isPayingRide, setIsPayingRide] = useState(false);

  // Booking states initialized dynamically from global AppContext location
  const [pickup, setPickup] = useState(() => activeRide?.pickup || selectedAddress || (selectedLocation !== 'Select Location' ? selectedLocation : ''));
  const [drop, setDrop] = useState(() => activeRide?.drop || '');
  const [pickupCoords, setPickupCoords] = useState(() => activeRide?.pickupCoords || selectedCoords || [17.4483, 78.3915]);
  const [dropCoords, setDropCoords] = useState(() => activeRide?.dropCoords || [17.4435, 78.3772]);
  const [pickupSuggestions, setPickupSuggestions] = useState([]);
  const [dropSuggestions, setDropSuggestions] = useState([]);
  const [formError, setFormError] = useState('');
  const [selectedVehicle, setSelectedVehicle] = useState(() => activeRide?.vehicleType || 'bike');
  const [bookingStep, setBookingStep] = useState(() =>
    activeRide?.id ? (activeRide.status === 'searching' ? 'searching' : 'confirmed') : 'select'
  ); // 'select' | 'searching' | 'confirmed'
  const [rideOtp, setRideOtp] = useState('7391');
  const [liveFareMap, setLiveFareMap] = useState({});
  const [driverMsgNotice, setDriverMsgNotice] = useState('');
  const [ratingRideId, setRatingRideId] = useState(null);
  const [rideRating, setRideRating] = useState(5);
  const [rideReview, setRideReview] = useState('');
  const [cancelledPopup, setCancelledPopup] = useState(false);
  const [ridePaid, setRidePaid] = useState(false);
  const [chatMessages, setChatMessages] = useState([]);
  const [showChatModal, setShowChatModal] = useState(false);
  const [showCallModal, setShowCallModal] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [riderLiveCoords, setRiderLiveCoords] = useState(null);

  useEffect(() => {
    if (!rebookRoute) return;
    if (rebookRoute.pickup_location) {
      setPickupManuallyEdited(true);
      setPickup(rebookRoute.pickup_location);
    }
    if (rebookRoute.drop_location) setDrop(rebookRoute.drop_location);
    if (Array.isArray(rebookRoute.pickup_coords) && rebookRoute.pickup_coords.length >= 2) {
      setPickupCoords(rebookRoute.pickup_coords);
    }
    if (Array.isArray(rebookRoute.drop_coords) && rebookRoute.drop_coords.length >= 2) {
      setDropCoords(rebookRoute.drop_coords);
    }
    if (rebookRoute.vehicle_type) setSelectedVehicle(rebookRoute.vehicle_type);
    onClearRebook?.();
  }, [rebookRoute, onClearRebook]);

  useEffect(() => {
    if (!pickupManuallyEdited) {
      const nextPickup = selectedAddress || (selectedLocation !== 'Select Location' ? selectedLocation : '');
      if (nextPickup) setPickup(nextPickup);
      if (Array.isArray(selectedCoords) && selectedCoords.length >= 2) {
        setPickupCoords(selectedCoords);
      }
    }
  }, [selectedLocation, selectedAddress, selectedCoords, pickupManuallyEdited]);

  const straightKm = calcDistanceKm(pickupCoords, dropCoords);
  const distanceKm = Number(Math.max(1, Math.min(500, straightKm * 1.25)).toFixed(2));

  const pickupCheck = !pickup.trim()
    ? { allowed: true }
    : validateLocationAgainstBoundary(pickup, pickupCoords, activeBoundary);
  const dropCheck = !drop.trim()
    ? { allowed: true }
    : validateLocationAgainstBoundary(drop, dropCoords, activeBoundary);
  const serviceAreaError = !pickupCheck.allowed
    ? (pickupCheck.message || 'Our service is not available for this pickup location.')
    : !dropCheck.allowed
      ? (dropCheck.message || 'Our service is not available for this drop location.')
      : '';
  const isRideBookingBlocked = Boolean(serviceAreaError);

  useEffect(() => {
    apiRequest('/rides/estimate', {
      method: 'POST',
      body: JSON.stringify({
        vehicleType: selectedVehicle,
        pickupCoords,
        dropCoords,
        distanceKm
      })
    }).then((res) => {
      if (res?.success && res.fare) {
        setLiveFareMap((prev) => ({ ...prev, [selectedVehicle]: Number(res.fare) }));
      }
    });
  }, [selectedVehicle, pickupCoords[0], pickupCoords[1], dropCoords[0], dropCoords[1], distanceKm]);

  // Modals
  const [showMapModal, setShowMapModal] = useState(false);
  const [showAllServicesModal, setShowAllServicesModal] = useState(false);
  const [showSosModal, setShowSosModal] = useState(false);
  const [sosAlertSent, setSosAlertSent] = useState(false);
  const [showForMeDropdown, setShowForMeDropdown] = useState(false);
  const [selectedRideFor, setSelectedRideFor] = useState('For me');

  // Swap pickup & drop (including coordinates)
  const handleSwap = () => {
    if (!drop) return;
    const temp = pickup;
    const tempCoords = pickupCoords;
    setPickupManuallyEdited(true);
    setPickup(drop);
    setDrop(temp);
    setPickupCoords(dropCoords);
    setDropCoords(tempCoords);
  };

  const getFareForVehicle = (key) => {
    if (liveFareMap[key]) return liveFareMap[key];
    const km = Math.max(1, Number(distanceKm || 5.4));
    const formulas = {
      bike: Math.max(35, Math.round(25 + km * 8)),
      auto: Math.max(50, Math.round(35 + km * 12)),
      shared_auto: Math.max(25, Math.round((35 + km * 12) * 0.5)),
      cab_economy: Math.max(100, Math.round(60 + km * 16)),
      cab_premium: Math.max(100, Math.round((60 + km * 16) * 1.45))
    };
    return formulas[key] || 68;
  };

  const getFareRangeForVehicle = (key) => {
    const f = getFareForVehicle(key);
    return `₹${Math.max(30, f - 8)} - ₹${f + 8}`;
  };

  const vehicleFares = {
    bike: { label: 'Bike', fare: 68, fareRange: '₹56 - ₹72', time: '12 min', icon: '🛵', desc: 'Beat the traffic' },
    auto: { label: 'Auto', fare: 95, fareRange: '₹85 - ₹105', time: '14 min', icon: '🛺', desc: 'Everyday ride' },
    shared_auto: { label: 'Shared Auto', fare: 40, fareRange: '₹35 - ₹45', time: '18 min', icon: '🛺', desc: 'Pocket friendly' },
    cab_economy: { label: 'Cab Economy', fare: 135, fareRange: '₹120 - ₹150', time: '15 min', icon: '🚗', desc: 'Comfortable AC' },
    cab_premium: { label: 'Cab Premium', fare: 210, fareRange: '₹190 - ₹240', time: '15 min', icon: '✨', desc: 'Prime Sedan' }
  };

  const [nearbyDestinations, setNearbyDestinations] = useState([]);

  useEffect(() => {
    if (Array.isArray(pickupCoords) && pickupCoords.length >= 2) {
      fetchNearbyPlaces(pickupCoords[0], pickupCoords[1], pickup || selectedLocation).then((places) => {
        setNearbyDestinations(places);
      });
    }
  }, [pickupCoords?.[0], pickupCoords?.[1], pickup]);

  const handleSelectDestination = (dest) => {
    setDrop(dest.title + ', ' + dest.address);
    if (dest.coords) setDropCoords(dest.coords);
    setDropSuggestions([]);
    setFormError('');
  };

  const handleUseLiveGps = async () => {
    setDetectingGps(true);
    setGpsNotice('');
    const gps = await detectCurrentGpsWithAddress();
    setDetectingGps(false);
    if (gps.isFallback) {
      setGpsNotice(gps.notice || 'Exact GPS blocked on HTTP. Please type your pickup area below.');
      return;
    }
    const label = gps.shortLabel || (gps.area && gps.city ? `${gps.area}, ${gps.city}` : gps.city);
    setPickupManuallyEdited(true);
    setPickup(gps.address || label);
    if (gps.lat && gps.lng) {
      setPickupCoords([gps.lat, gps.lng]);
      updateLocation({ label, address: gps.address || label, coords: [gps.lat, gps.lng], manual: true });
    }
    if (gps.source === 'ip' && gps.notice) {
      setGpsNotice(`Approximate location (${label}). Refine pickup street below if needed.`);
    }
    setPickupSuggestions([]);
  };

  const handlePickupChange = async (val) => {
    setPickupManuallyEdited(true);
    setPickup(val);
    setGpsNotice('');
    if (val.trim().length >= 2) {
      const results = await searchMapboxPlaces(val, pickupCoords);
      setPickupSuggestions(results);
    } else {
      setPickupSuggestions([]);
    }
  };

  const dropSearchSeqRef = useRef(0);

  const handleDropChange = async (val) => {
    setDrop(val);
    setFormError('');
    const seq = ++dropSearchSeqRef.current;
    if (val.trim().length >= 2) {
      const results = await searchMapboxPlaces(val, pickupCoords);
      if (dropSearchSeqRef.current !== seq) return;
      setDropSuggestions(results);
    } else {
      setDropSuggestions([]);
    }
  };

  useEffect(() => {
    if (!['searching', 'confirmed', 'live'].includes(bookingStep) || !activeRide?.id) return;
    const applyAccepted = (riderData = {}, nextStatus = 'accepted') => {
      setActiveRide((prev) =>
        prev
          ? {
            ...prev,
            status: nextStatus,
            partnerName: riderData.name || prev.partnerName || 'V RIDE Partner',
            partnerPhone: riderData.phone || prev.partnerPhone || '',
            vehicleModel: riderData.vehicleModel || prev.vehicleModel || 'Bike',
            partnerRating: riderData.rating || prev.partnerRating || 4.8
          }
          : prev
      );
      if (nextStatus !== 'searching') {
        setBookingStep('confirmed');
      }
    };

    const socket = getSocket();
    const onJobStatus = (payload) => {
      if (payload?.jobType === 'ride' && payload?.jobId === activeRide.id && payload?.status) {
        if (payload.status === 'cancelled') {
          setActiveRide(null);
          setBookingStep('select');
          setCancelledPopup(true);
          return;
        }
        if (payload.status === 'completed') {
          setRidePaid(true);
          setRatingRideId(activeRide.id);
          setActiveRide(null);
          return;
        }
        applyAccepted(payload.rider || {}, payload.status);
      }
    };
    const onRideChat = (msg) => {
      if (msg?.jobId !== activeRide.id) return;
      setChatMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      if (msg.senderRole === 'rider') {
        setUnreadChatCount((c) => c + 1);
        setDriverMsgNotice(`💬 ${msg.senderName || 'Driver'}: ${msg.text}`);
        setTimeout(() => setDriverMsgNotice(''), 5000);
      }
    };
    const onCallAlert = (alert) => {
      if (alert?.jobId !== activeRide.id || alert.callerRole !== 'rider') return;
      setDriverMsgNotice(`📞 ${alert.callerName || 'Your driver'} is calling you...`);
      setTimeout(() => setDriverMsgNotice(''), 6000);
    };
    const onRiderLocation = (loc) => {
      if (!loc || !Number.isFinite(Number(loc.lat)) || !Number.isFinite(Number(loc.lng))) return;
      if (activeRide?.partnerId && loc.riderId && loc.riderId !== activeRide.partnerId) return;
      setRiderLiveCoords([Number(loc.lat), Number(loc.lng)]);
    };
    socket?.on('job:status_update', onJobStatus);
    socket?.on('ride:chat', onRideChat);
    socket?.on('ride:call_alert', onCallAlert);
    socket?.on('rider:location_update', onRiderLocation);

    const poll = setInterval(async () => {
      const res = await apiRequest(`/rides/${activeRide.id}`);
      const r = res?.ride;
      if (r) {
        const pLoc = r.partner_location;
        if (pLoc && Number.isFinite(Number(pLoc.lat)) && Number.isFinite(Number(pLoc.lng))) {
          setRiderLiveCoords([Number(pLoc.lat), Number(pLoc.lng)]);
        }
        if (Array.isArray(r.pickup_coords) && r.pickup_coords.length >= 2) {
          setPickupCoords(r.pickup_coords);
        }
        if (Array.isArray(r.drop_coords) && r.drop_coords.length >= 2) {
          setDropCoords(r.drop_coords);
        }
      }
      if (r && r.status && r.status !== 'searching') {
        if (r.status === 'cancelled') {
          setActiveRide(null);
          setBookingStep('select');
          return;
        }
        if (r.status === 'completed') {
          setRidePaid(true);
          setRatingRideId(r.id || activeRide.id);
          setActiveRide(null);
          return;
        }
        applyAccepted(
          {
            name: r.partner_name,
            phone: r.partner_phone,
            vehicleModel: r.partner_vehicle,
            rating: r.partner_rating
          },
          r.status
        );
      }
    }, 4000);

    return () => {
      socket?.off('job:status_update', onJobStatus);
      socket?.off('ride:chat', onRideChat);
      socket?.off('ride:call_alert', onCallAlert);
      socket?.off('rider:location_update', onRiderLocation);
      clearInterval(poll);
    };
  }, [bookingStep, activeRide?.id]);

  const confirmRideDispatch = async (paymentId = null) => {
    setRidePaid(false);
    setBookingStep('searching');
    const finalDrop = drop || 'Kukatpally Metro Station, Hyderabad';
    const fallbackFare = liveFareMap[selectedVehicle] || vehicleFares[selectedVehicle]?.fare || 68;

    const res = await apiRequest('/rides/book', {
      method: 'POST',
      body: JSON.stringify({
        userId: currentUser?.id || 'usr_srilatha',
        userName: currentUser?.name || 'Sri Latha',
        userPhone: currentUser?.phone || '+91 98765 43210',
        vehicleType: selectedVehicle,
        pickupLocation: pickup,
        dropLocation: finalDrop,
        pickupCoords,
        dropCoords,
        distanceKm,
        paymentMethod: 'PENDING'
      })
    });

    if (!res?.success || !res?.ride) {
      setBookingStep('select');
      setFormError(res?.message || 'Unable to book ride for the selected route.');
      return;
    }

    const r = res?.ride;
    if (r?.otp) setRideOtp(r.otp);
    const booked = {
      id: r?.id || 'ride_' + Date.now(),
      pickup: r?.pickup_location || pickup,
      drop: r?.drop_location || finalDrop,
      vehicleType: r?.vehicle_type || selectedVehicle,
      fare: Number(r?.fare || fallbackFare),
      paymentId,
      paymentMode,
      partnerName: r?.partner_name || null,
      partnerPhone: r?.partner_phone || null,
      partnerRating: Number(r?.partner_rating || 4.8),
      vehicleModel: r?.partner_vehicle || (selectedVehicle === 'bike' ? 'Bajaj Pulsar 150' : selectedVehicle === 'auto' ? 'Auto Rickshaw' : 'Cab'),
      otp: r?.otp || rideOtp,
      status: r?.status || 'searching'
    };
    setRidePaid(false);
    setChatMessages([]);
    setUnreadChatCount(0);
    setDriverMsgNotice('');
    setActiveRide(booked);
  };

  const sendRideChat = (text) => {
    const clean = String(text || '').trim();
    if (!clean || !activeRide?.id) return;
    const socket = getSocket();
    const msg = {
      id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      jobId: activeRide.id,
      jobType: 'ride',
      senderRole: 'customer',
      senderName: currentUser?.name || 'Customer',
      text: clean,
      timestamp: new Date().toISOString()
    };
    socket?.emit('ride:chat', msg);
    setChatMessages((prev) => [...prev, msg]);
    setChatInput('');
  };

  const handlePayActiveRide = async (method, paymentId = null) => {
    if (!activeRide?.id) return;
    setIsPayingRide(true);
    setFormError('');
    const res = await apiRequest(`/rides/${activeRide.id}/pay`, {
      method: 'POST',
      body: JSON.stringify({ paymentMethod: method, paymentId })
    });
    setIsPayingRide(false);
    if (!res?.success) {
      setFormError(res?.message || 'Payment failed. Please try again.');
      return false;
    }
    if (res.walletBalance !== undefined && res.walletBalance !== null) {
      setCurrentUser((prev) => ({ ...prev, walletBalance: Number(res.walletBalance) }));
    }
    const updatedMethod = res.ride?.payment_method || method;
    setActiveRide((prev) => (prev ? { ...prev, paymentMethod: updatedMethod, payment_method: updatedMethod, payment_mode: updatedMethod } : prev));
    if (['UPI', 'WALLET'].includes(String(updatedMethod).toUpperCase())) {
      setRidePaid(true);
    }
    setShowWalletConfirmModal(false);
    return true;
  };

  const handleBookRide = async () => {
    if (!pickup.trim()) {
      setFormError('Please enter a pickup location.');
      return;
    }
    if (!drop.trim()) {
      setFormError('Please enter or tap a drop destination on the map.');
      return;
    }
    if (!pickupCheck.allowed) {
      setFormError(pickupCheck.message || 'Our service is not available for this pickup location.');
      return;
    }
    if (!dropCheck.allowed) {
      setFormError(dropCheck.message || 'Our service is not available for this drop location.');
      return;
    }
    setFormError('');
    confirmRideDispatch(null);
  };

  return (
    <div className="flex flex-col min-h-full bg-white pb-28 select-none">
      {/* ============================================================ */}
      {/* 1. DARK HEADER WITH FULL-BLEED BIKE BACKGROUND & YELLOW WAVE */}
      {/* ============================================================ */}
      <div
        className="relative bg-[#0b0e14] text-white pt-3 pb-7 px-4 overflow-hidden"
        style={{
          backgroundImage: 'url("/images/bike-hero-bg.png")',
          backgroundSize: 'cover',
          backgroundPosition: 'right center',
          backgroundRepeat: 'no-repeat'
        }}
      >
        {/* Left gradient overlay for crisp text contrast */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0b0e14]/95 via-[#0b0e14]/70 to-transparent" aria-hidden="true" />

        {/* Top bar with back arrow and glassy dropdown */}
        <div className="flex items-center justify-between relative z-10">
          <div className="flex items-center gap-3">
            <button
              onClick={onBack}
              className="p-1.5 rounded-full glass-btn-dark hover:bg-white/10 text-white transition active:scale-95"
              aria-label="Go back"
            >
              <ArrowLeft className="w-5 h-5 stroke-[2.2]" />
            </button>
            <span className="font-extrabold text-sm text-white">Where would you like to go?</span>
          </div>

          {/* Glassy 'For me v' Dropdown Pill */}
          <div className="relative">
            <button
              onClick={() => setShowForMeDropdown(!showForMeDropdown)}
              className="glass-pill-dark px-3 py-1 rounded-full text-xs font-bold text-white flex items-center gap-1.5 active:scale-95"
            >
              <span>{selectedRideFor}</span>
              <ChevronDown className="w-3.5 h-3.5 text-gray-400" />
            </button>

            {showForMeDropdown && (
              <div className="absolute right-0 mt-2 w-44 bg-[#161c28] border border-white/15 rounded-2xl shadow-2xl z-30 p-1.5 text-xs font-bold animate-fadeIn text-white">
                <button
                  onClick={() => { setSelectedRideFor('For me'); setShowForMeDropdown(false); }}
                  className="w-full text-left px-3 py-2 rounded-xl hover:bg-white/10 text-white flex items-center gap-2"
                >
                  <span>👤 For me</span>
                </button>
                <button
                  onClick={() => { setSelectedRideFor('For someone else'); setShowForMeDropdown(false); }}
                  className="w-full text-left px-3 py-2 rounded-xl hover:bg-white/10 text-white flex items-center gap-2"
                >
                  <span>👥 For someone else</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Fast Mobility Banner Copy over Bike Hero */}
        <div className="mt-4 relative z-10 max-w-[60%]">
          <span className="text-[10px] font-black uppercase text-[#FFD600] tracking-wider block">
            V RIDE FAST MOBILITY
          </span>
          <p className="text-xs text-gray-200 font-medium mt-0.5 leading-snug">
            Doorstep pickup in minutes across {formatActiveRegionLabel(activeBoundary)}
          </p>
        </div>

        {/* Yellow Wave Bottom Accent */}
        <div className="absolute bottom-0 left-0 right-0 h-1.5 bg-[#FFD600]"></div>
      </div>

      {/* ============================================================ */}
      {/* 2. PICKUP & DROP INPUT CARD                                  */}
      {/* ============================================================ */}
      {bookingStep === 'select' && (
        <div className="p-3.5 space-y-3">
          {/* LIVE INTERACTIVE MAPBOX MAP */}
          <MapComponent
            pickupCoords={pickupCoords}
            dropCoords={dropCoords}
            pickupName={pickup || 'Pickup'}
            dropName={drop || 'Tap map to set Drop'}
            vehicleType={selectedVehicle}
            showRoute={Boolean(drop.trim())}
            animated={false}
            interactive={true}
            height="185px"
            onSelectLocation={(placeName, coords) => {
              setDrop(placeName);
              if (coords) setDropCoords(coords);
              setFormError('');
            }}
          />

          <div className="bg-[#f9fafb] p-3.5 rounded-3xl border border-gray-200 relative space-y-3 shadow-2xs">
            {/* Pickup Location input with green dot */}
            <div className="flex items-center gap-2.5 pb-2 border-b border-gray-200/80">
              <span className="w-3 h-3 rounded-full bg-emerald-500 ring-2 ring-emerald-200 shrink-0"></span>
              <div className="flex-1 min-w-0">
                <label className="text-[9px] text-gray-400 font-extrabold uppercase tracking-wider block">
                  Pickup Location
                </label>
                <input
                  type="text"
                  value={pickup}
                  onChange={(e) => handlePickupChange(e.target.value)}
                  placeholder="Search pickup point"
                  className="w-full text-xs font-bold text-gray-900 bg-transparent focus:outline-none truncate"
                />
              </div>
              <button
                type="button"
                onClick={handleUseLiveGps}
                className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-[10px] font-black flex items-center gap-1 hover:bg-emerald-100 transition shrink-0"
                title="Use Live GPS"
              >
                <Navigation className="w-3 h-3" />
                <span>{detectingGps ? '...' : 'GPS'}</span>
              </button>
            </div>

            {pickupSuggestions.length > 0 && (
              <div className="bg-white border border-gray-200 rounded-2xl shadow-lg divide-y divide-gray-100 max-h-40 overflow-y-auto z-30">
                {pickupSuggestions.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setPickupManuallyEdited(true);
                      setPickup(s.address);
                      setPickupCoords(s.coords);
                      updateLocation({ label: s.shortLabel || s.title, address: s.address, coords: s.coords, manual: true });
                      setPickupSuggestions([]);
                    }}
                    className="w-full text-left px-3 py-2 text-xs hover:bg-yellow-50"
                  >
                    <p className="font-bold text-gray-900 truncate">{s.title}</p>
                    <p className="text-[10px] text-gray-500 truncate">{s.address}</p>
                  </button>
                ))}
              </div>
            )}

            {/* Drop Location input with orange pin */}
            <div className="flex items-center gap-2.5 pt-1">
              <span className="w-3 h-3 rounded-full bg-orange-500 ring-2 ring-orange-200 shrink-0"></span>
              <div className="flex-1 min-w-0">
                <label className="text-[9px] text-gray-400 font-extrabold uppercase tracking-wider block">
                  Drop Location
                </label>
                <input
                  type="text"
                  value={drop}
                  onChange={(e) => handleDropChange(e.target.value)}
                  placeholder="Search destination or tap map"
                  className="w-full text-xs font-bold text-gray-900 bg-transparent focus:outline-none placeholder:text-gray-400"
                />
              </div>
            </div>

            {dropSuggestions.length > 0 && (
              <div className="bg-white border border-gray-200 rounded-2xl shadow-lg divide-y divide-gray-100 max-h-40 overflow-y-auto z-30">
                {dropSuggestions.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      dropSearchSeqRef.current += 1;
                      setDrop(s.address);
                      setDropCoords(s.coords);
                      setDropSuggestions([]);
                      setFormError('');
                    }}
                    className="w-full text-left px-3 py-2 text-xs hover:bg-yellow-50"
                  >
                    <p className="font-bold text-gray-900 truncate">{s.title}</p>
                    <p className="text-[10px] text-gray-500 truncate">{s.address}</p>
                  </button>
                ))}
              </div>
            )}

            {/* Swap Button */}
            <button
              onClick={handleSwap}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 p-2 rounded-full bg-white border border-gray-300 shadow-xs hover:bg-gray-50 text-gray-700 active:scale-95"
              title="Swap Locations"
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
            </button>
          </div>

          {gpsNotice && (
            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-semibold">
              {gpsNotice}
            </div>
          )}

          {(serviceAreaError || formError) && (
            <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold">
              {serviceAreaError || formError}
            </div>
          )}

          {/* Action Row: Glassy Map Picker button & All Ride Options */}
          <div className="flex items-center justify-between px-1">
            <button
              onClick={() => setShowMapModal(true)}
              className="glass-btn inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-extrabold text-gray-900 active:scale-95"
            >
              <MapPin className="w-3.5 h-3.5 text-black" />
              <span>Map Picker</span>
            </button>

            <button
              onClick={() => setShowAllServicesModal(true)}
              className="text-xs font-extrabold text-gray-800 hover:text-black hover:underline"
            >
              All Ride Options →
            </button>
          </div>

          {/* ============================================================ */}
          {/* 3. SELECT VEHICLE CATEGORY (5 CARDS)                         */}
          {/* EXACT MATCH TO image copy 29.png                             */}
          {/* ============================================================ */}
          <div className="space-y-2 pt-1">
            <h3 className="font-extrabold text-xs text-gray-900 uppercase tracking-wide">
              Select Vehicle Category
            </h3>

            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'bike', label: 'Bike', icon: '🛵', image: '/images/service-rides.jpg' },
                { id: 'auto', label: 'Auto', icon: '🛺', image: '/images/vehicle-auto.jpg' },
                { id: 'shared_auto', label: 'Shared Auto', icon: '🛺', image: '/images/vehicle-auto.jpg' },
                { id: 'cab_economy', label: 'Cab Economy', icon: '🚗' },
                { id: 'cab_premium', label: 'Cab Premium', icon: '✨' }
              ].map((v) => {
                const isSelected = selectedVehicle === v.id;
                const dynamicRange = getFareRangeForVehicle(v.id);
                return (
                  <button
                    key={v.id}
                    onClick={() => setSelectedVehicle(v.id)}
                    className={`p-2.5 rounded-2xl border transition-all text-left flex flex-col justify-between relative ${isSelected
                      ? 'border-yellow-400 bg-[#FFFBE6] text-black font-extrabold shadow-sm'
                      : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                      }`}
                  >
                    {isSelected && (
                      <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-black text-white text-[9px] flex items-center justify-center font-black z-10">
                        ✓
                      </span>
                    )}
                    {v.image ? (
                      <div className="w-12 h-9 mb-1 flex items-center justify-start">
                        <img src={v.image} alt={v.label} className="w-full h-full object-contain mix-blend-multiply" />
                      </div>
                    ) : (
                      <span className="text-xl mb-1">{v.icon}</span>
                    )}
                    <span className="text-xs font-black block leading-tight">{v.label}</span>
                    <span className="text-[10px] text-gray-500 font-bold block mt-0.5">{dynamicRange}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* ============================================================ */}
          {/* 4. NEARBY SUGGESTED PLACES (DYNAMIC AROUND PICKUP)           */}
          {/* ============================================================ */}
          {nearbyDestinations.length > 0 && (
            <div className="space-y-2 pt-1">
              <h3 className="font-extrabold text-xs text-gray-900 uppercase tracking-wide">
                Suggested Places Nearby
              </h3>

              <div className="divide-y divide-gray-100 border border-gray-100 rounded-3xl bg-white overflow-hidden shadow-2xs">
                {nearbyDestinations.map((dest) => (
                  <div
                    key={dest.id}
                    onClick={() => handleSelectDestination(dest)}
                    className="flex items-center justify-between p-3 cursor-pointer hover:bg-yellow-50/60 transition active:scale-99"
                  >
                    <div className="flex items-start gap-2.5 min-w-0 pr-2">
                      <MapPin className="w-4 h-4 text-[#D97706] mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <h4 className="font-bold text-xs text-gray-900 truncate">{dest.title}</h4>
                        <p className="text-[10px] text-gray-400 truncate">{dest.address}</p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-300 shrink-0" />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ============================================================ */}
          {/* 6. GLASSY BOOK RIDE BUTTON                                   */}
          {/* ============================================================ */}
          <div className="pt-2 space-y-2">
            <button
              type="button"
              onClick={handleBookRide}
              disabled={isRideBookingBlocked}
              className={`w-full py-3.5 rounded-2xl font-black text-sm flex items-center justify-center gap-2 transition ${isRideBookingBlocked
                ? 'bg-gray-200 text-gray-500 cursor-not-allowed'
                : 'glass-btn-yellow text-black active:scale-98'
                }`}
            >
              <span>
                {isRideBookingBlocked
                  ? 'Service Unavailable for Selected Route'
                  : !drop.trim()
                    ? 'Select Drop Location to Book'
                    : `Book ${vehicleFares[selectedVehicle]?.label.toUpperCase()} · ₹${getFareForVehicle(selectedVehicle)}`}
              </span>
              {!isRideBookingBlocked && <ChevronRight className="w-4 h-4 stroke-[3]" />}
            </button>
          </div>
        </div>
      )}

      {/* SEARCHING DRIVER STATE */}
      {bookingStep === 'searching' && (
        <div className="px-5 py-12 text-center space-y-4">
          <div className="relative w-16 h-16 mx-auto">
            <div className="w-16 h-16 rounded-full border-4 border-yellow-200 border-t-[#FFD600] animate-spin"></div>
            <span className="absolute inset-0 flex items-center justify-center text-xl">
              {vehicleFares[selectedVehicle]?.icon || '🛵'}
            </span>
          </div>
          <h3 className="font-black text-base text-gray-900">
            Finding nearby {vehicleFares[selectedVehicle]?.label} partners...
          </h3>
          <p className="text-xs text-gray-500">Waiting for an online rider to accept your request</p>
          <button
            type="button"
            onClick={async () => {
              if (activeRide?.id) {
                await apiRequest(`/rides/${activeRide.id}/status`, {
                  method: 'PUT',
                  body: JSON.stringify({ status: 'cancelled' })
                });
              }
              setBookingStep('select');
              setActiveRide(null);
              setCancelledPopup(true);
            }}
            className="mt-2 px-4 py-2 rounded-xl bg-gray-100 text-xs font-bold text-gray-700 hover:bg-gray-200 cursor-pointer"
          >
            Cancel Search
          </button>
        </div>
      )}

      {/* CONFIRMED / ARRIVING / ON TRIP / COMPLETED DRIVER STATE */}
      {bookingStep === 'confirmed' && (() => {
        const rideStatus = String(activeRide?.status || 'accepted').toLowerCase();
        const rideFareAmt = Number(activeRide?.fare || getFareForVehicle(selectedVehicle));
        const curPayMethod = String(activeRide?.paymentMethod || activeRide?.payment_method || activeRide?.payment_mode || 'PENDING').toUpperCase();
        const isAlreadyPaid = ridePaid || ['UPI', 'WALLET', 'RAZORPAY', 'ONLINE'].includes(curPayMethod);
        const isCashSelected = curPayMethod === 'CASH';
        const driverDistKm = riderLiveCoords && Array.isArray(pickupCoords)
          ? calcDistanceKm(riderLiveCoords, pickupCoords)
          : null;
        const driverDistLabel = driverDistKm !== null
          ? (driverDistKm < 1 ? `${Math.max(10, Math.round(driverDistKm * 1000))} m away` : `${driverDistKm} km away`)
          : null;
        return (
          <div className="p-4 space-y-3.5">
            {/* Live Route Map: Always shows Pickup -> Drop route + Driver Live GPS + Full Map toggle */}
            <div className="rounded-3xl overflow-hidden border border-gray-200 shadow-xs">
              <MapComponent
                pickupCoords={pickupCoords}
                dropCoords={dropCoords}
                pickupName={activeRide?.pickup || pickup || 'Pickup'}
                dropName={activeRide?.drop || drop || 'Drop'}
                vehicleType={activeRide?.vehicleType || selectedVehicle}
                riderCoords={riderLiveCoords}
                routeLabel={rideStatus === 'in_progress' ? 'On Trip' : 'Live Route'}
                animated={!riderLiveCoords}
                showRoute={true}
                height="220px"
              />
            </div>

            {/* Live Stage Banner */}
            {rideStatus === 'in_progress' ? (
              <div className="space-y-3">
                <div className="bg-emerald-50 border border-emerald-300 p-4 rounded-3xl flex items-center justify-between shadow-xs">
                  <div>
                    <span className="text-[10px] font-black text-emerald-700 uppercase tracking-wider block">
                      Ride Started
                    </span>
                    <p className="text-sm font-black text-gray-900 mt-0.5">You are on your trip</p>
                    <p className="text-[11px] text-gray-600 truncate max-w-[210px]">Heading to {drop || activeRide?.drop_location || 'Destination'}</p>
                  </div>
                  <span className="text-xs font-black text-white bg-emerald-600 px-3 py-1 rounded-full animate-pulse">
                    ● On Trip
                  </span>
                </div>

                {/* Post-Start Payment Card */}
                <div className="bg-white border border-gray-200 p-4 rounded-3xl space-y-2.5 shadow-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-gray-900">Trip Payment · ₹{rideFareAmt}</span>
                    {isAlreadyPaid ? (
                      <span className="text-[10px] font-black bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full">
                        {curPayMethod === 'WALLET' ? 'Paid via Wallet ✓' : 'Paid Online ✓'}
                      </span>
                    ) : isCashSelected ? (
                      <span className="text-[10px] font-black bg-amber-100 text-amber-800 px-2.5 py-0.5 rounded-full">
                        Cash Selected
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold text-gray-500">Choose how to pay</span>
                    )}
                  </div>

                  {!isAlreadyPaid && (
                    <div className="grid grid-cols-3 gap-1.5 text-xs">
                      <button
                        type="button"
                        disabled={isPayingRide}
                        onClick={() => {
                          openRazorpayCheckout({
                            amount: rideFareAmt,
                            name: 'V RIDE Trip Fare',
                            description: `Ride Fare (${activeRide?.id || 'Trip'})`,
                            purpose: 'ride_payment',
                            user: currentUser,
                            onSuccess: ({ paymentId }) => handlePayActiveRide('UPI', paymentId),
                            onFailure: (errMsg) => setFormError(errMsg || 'Payment cancelled.')
                          });
                        }}
                        className="py-2.5 px-2 rounded-xl border border-gray-200 bg-white hover:border-[#FFD600] hover:bg-yellow-50 font-black text-gray-800 cursor-pointer"
                      >
                        💳 Online
                      </button>
                      <button
                        type="button"
                        disabled={isPayingRide}
                        onClick={() => setShowWalletConfirmModal(true)}
                        className="py-2.5 px-2 rounded-xl border border-gray-200 bg-white hover:border-[#FFD600] hover:bg-yellow-50 font-black text-gray-800 cursor-pointer"
                      >
                        👛 Wallet (₹{currentUser?.walletBalance ?? 0})
                      </button>
                      <button
                        type="button"
                        disabled={isPayingRide}
                        onClick={() => handlePayActiveRide('Cash')}
                        className={`py-2.5 px-2 rounded-xl border font-black cursor-pointer ${isCashSelected ? 'bg-yellow-50 border-[#FFD600] text-black' : 'bg-white border-gray-200 text-gray-800 hover:border-[#FFD600]'}`}
                      >
                        💵 Cash
                      </button>
                    </div>
                  )}
                  {isCashSelected && !isAlreadyPaid && (
                    <p className="text-[11px] text-amber-700 font-semibold">
                      Pay ₹{rideFareAmt} cash directly to {activeRide?.partnerName || 'the driver'} when the trip ends.
                    </p>
                  )}
                </div>
              </div>
            ) : rideStatus === 'completed' ? (
              <div className="bg-emerald-50 border border-emerald-300 p-4 rounded-3xl space-y-3 shadow-xs">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-black text-emerald-700 uppercase tracking-wider block">
                      Trip Completed · Fare Generated
                    </span>
                    <p className="text-2xl font-black text-gray-900 mt-0.5">₹{rideFareAmt}</p>
                  </div>
                  <span className="text-xs font-black text-emerald-800 bg-emerald-200/70 px-3 py-1 rounded-full">
                    {isAlreadyPaid ? 'Paid ✓' : 'Payment Due'}
                  </span>
                </div>
                {!isAlreadyPaid ? (
                  <div className="space-y-2 pt-1">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={isPayingRide}
                        onClick={() => {
                          openRazorpayCheckout({
                            amount: rideFareAmt,
                            name: 'V RIDE Trip Fare',
                            description: `Ride Fare (${activeRide?.id || 'Trip'})`,
                            purpose: 'ride_payment',
                            user: currentUser,
                            onSuccess: async ({ paymentId }) => {
                              const ok = await handlePayActiveRide('UPI', paymentId);
                              if (ok) {
                                setRatingRideId(activeRide?.id);
                                setActiveRide(null);
                              }
                            },
                            onFailure: (errMsg) => setFormError(errMsg || 'Payment cancelled.')
                          });
                        }}
                        className="py-2.5 rounded-xl bg-[#FFD400] hover:bg-yellow-400 text-black font-black text-xs cursor-pointer"
                      >
                        💳 Pay ₹{rideFareAmt} Online
                      </button>
                      <button
                        type="button"
                        disabled={isPayingRide}
                        onClick={() => setShowWalletConfirmModal(true)}
                        className="py-2.5 rounded-xl bg-black hover:bg-neutral-800 text-[#FFD400] font-black text-xs cursor-pointer"
                      >
                        👛 Wallet (₹{currentUser?.walletBalance ?? 0})
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={isPayingRide}
                      onClick={async () => {
                        await handlePayActiveRide('Cash');
                        setRidePaid(true);
                        setRatingRideId(activeRide?.id);
                        setActiveRide(null);
                      }}
                      className="w-full py-2 rounded-xl bg-white border border-emerald-300 text-emerald-800 font-bold text-xs cursor-pointer"
                    >
                      💵 Paid ₹{rideFareAmt} Cash to Rider ✓
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setRatingRideId(activeRide?.id);
                      setActiveRide(null);
                    }}
                    className="w-full py-2.5 rounded-xl bg-[#FFD400] hover:bg-yellow-400 text-black font-black text-xs cursor-pointer"
                  >
                    Rate Your Ride &amp; Finish
                  </button>
                )}
              </div>
            ) : (
              <div className="bg-[#FFFBE6] border-2 border-[#FFD600] p-4 rounded-3xl space-y-3 shadow-xs">
                <div className="grid grid-cols-3 gap-1.5 text-[10px] font-bold">
                  <div className="py-1 px-2 rounded-lg text-center bg-emerald-100 text-emerald-800">1. Accepted</div>
                  <div className={`py-1 px-2 rounded-lg text-center ${rideStatus === 'arrived_at_pickup' ? 'bg-[#FFD600] text-black' : 'bg-yellow-100 text-amber-800'}`}>
                    {rideStatus === 'arrived_at_pickup' ? '2. At Pickup' : '2. Arriving'}
                  </div>
                  <div className="py-1 px-2 rounded-lg text-center bg-white/80 text-gray-400">3. Trip &amp; Pay</div>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-extrabold text-gray-600 uppercase tracking-wider whitespace-nowrap">
                    Ride Start OTP
                  </span>
                  <span className="text-[11px] font-black text-emerald-800 bg-emerald-100 px-3 py-1 rounded-full whitespace-nowrap">
                    {rideStatus === 'arrived_at_pickup'
                      ? 'Driver at Pickup'
                      : driverDistLabel
                        ? `Driver ${driverDistLabel}`
                        : 'Driver Arriving'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {String(activeRide?.otp || rideOtp).split('').map((digit, i) => (
                      <span key={i} className="w-9 h-10 rounded-xl bg-white border-2 border-[#FFD600] flex items-center justify-center text-lg font-black text-black shadow-xs">
                        {digit}
                      </span>
                    ))}
                  </div>
                  <p className="text-[11px] font-semibold text-gray-500 text-right whitespace-nowrap">Pay after ride starts</p>
                </div>
              </div>
            )}

            {/* Assigned Driver Card */}
            <div className="bg-white border border-gray-200 p-4 rounded-3xl shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-yellow-400 flex items-center justify-center font-bold text-black text-base">
                    {(activeRide?.partnerName || 'VR').slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <h4 className="font-extrabold text-sm text-gray-900">{activeRide?.partnerName || 'V RIDE Partner'}</h4>
                    <div className="flex items-center gap-1 text-[11px] text-gray-500">
                      <Star className="w-3 h-3 fill-yellow-400 text-yellow-400" />
                      <span className="font-bold text-gray-900">{activeRide?.partnerRating || 4.8}</span>
                      <span>· {activeRide?.partnerPhone || 'Verified Partner'}</span>
                    </div>
                  </div>
                </div>

                <div className="text-right">
                  <span className="text-xs font-black text-black block">{activeRide?.vehicleModel || 'Verified Vehicle'}</span>
                  <span className="text-xs font-black text-emerald-700 block">₹{rideFareAmt}</span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    getSocket()?.emit('ride:call_alert', {
                      jobId: activeRide?.id,
                      callerRole: 'customer',
                      callerName: currentUser?.name || 'Customer',
                      callerPhone: currentUser?.phone || ''
                    });
                    setShowCallModal(true);
                  }}
                  className="bg-black hover:bg-neutral-800 text-white py-2.5 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>Call</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowChatModal(true);
                    setUnreadChatCount(0);
                  }}
                  className="bg-gray-100 hover:bg-gray-200 py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 text-gray-900 relative cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Message</span>
                  {unreadChatCount > 0 && (
                    <span className="absolute -top-1.5 -right-1 w-5 h-5 rounded-full bg-red-600 text-white text-[10px] font-black flex items-center justify-center">
                      {unreadChatCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setShowSosModal(true)}
                  className="py-2.5 rounded-xl bg-red-600 text-white font-black text-xs flex items-center justify-center gap-1"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>SOS</span>
                </button>
              </div>
              {driverMsgNotice && (
                <div className="p-2 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-800 flex items-center justify-between gap-2">
                  <span>{driverMsgNotice}</span>
                  <button type="button" onClick={() => setDriverMsgNotice('')} className="text-emerald-700 font-black cursor-pointer">✕</button>
                </div>
              )}
            </div>

            {/* Trip & Route Details Card */}
            <div className="bg-white border border-gray-200 p-4 rounded-3xl shadow-xs space-y-3">
              <div className="flex items-center justify-between text-xs pb-2 border-b border-gray-100">
                <span className="font-black text-gray-900">Trip Details</span>
                <span className="font-mono text-[10px] text-gray-500">#{activeRide?.id}</span>
              </div>
              <div className="space-y-2.5 text-xs">
                <div className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="text-[10px] font-bold text-gray-400 uppercase block">Pickup</span>
                    <span className="font-semibold text-gray-800 leading-snug">{activeRide?.pickup || pickup || 'Pickup Location'}</span>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Navigation className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                  <div>
                    <span className="text-[10px] font-bold text-gray-400 uppercase block">Drop</span>
                    <span className="font-semibold text-gray-800 leading-snug">{activeRide?.drop || drop || 'Drop Location'}</span>
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-gray-100 text-center">
                <div className="p-2 rounded-xl bg-gray-50">
                  <span className="text-[9px] font-bold text-gray-400 uppercase block">Vehicle</span>
                  <span className="text-xs font-black text-gray-900 capitalize">{String(activeRide?.vehicleType || selectedVehicle).replace(/_/g, ' ')}</span>
                </div>
                <div className="p-2 rounded-xl bg-gray-50">
                  <span className="text-[9px] font-bold text-gray-400 uppercase block">Distance</span>
                  <span className="text-xs font-black text-gray-900">{distanceKm} km</span>
                </div>
                <div className="p-2 rounded-xl bg-gray-50">
                  <span className="text-[9px] font-bold text-gray-400 uppercase block">Payment</span>
                  <span className="text-xs font-black text-emerald-700">
                    {isAlreadyPaid ? `${curPayMethod} ✓` : isCashSelected ? 'Cash' : `₹${rideFareAmt} Due`}
                  </span>
                </div>
              </div>
            </div>

            {/* Cancel only before trip starts */}
            {['accepted', 'arrived_at_pickup'].includes(rideStatus) && (
              <div className="pt-2 flex gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    if (activeRide?.id) {
                      const res = await apiRequest(`/rides/${activeRide.id}/status`, {
                        method: 'PUT',
                        body: JSON.stringify({ status: 'cancelled' })
                      });
                      if (!res?.success) {
                        setFormError(res?.message || 'Could not cancel ride.');
                        return;
                      }
                    }
                    setActiveRide(null);
                    setBookingStep('select');
                    setCancelledPopup(true);
                  }}
                  className="glass-btn flex-1 py-3 rounded-2xl text-gray-700 font-bold text-xs cursor-pointer"
                >
                  Cancel Ride
                </button>
              </div>
            )}
          </div>
        );
      })()}

      {showCallModal && activeRide && (() => {
        const rawPhone = String(activeRide.partnerPhone || '+919848012345').trim();
        const telHref = `tel:${rawPhone.replace(/\s+/g, '')}`;
        return (
          <div className="fixed inset-0 z-[1100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setShowCallModal(false)}>
            <div className="bg-white w-full max-w-xs rounded-3xl p-5 space-y-4 shadow-2xl text-center" onClick={(e) => e.stopPropagation()}>
              <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 mx-auto flex items-center justify-center">
                <Phone className="w-7 h-7" />
              </div>
              <div>
                <h3 className="font-black text-base text-gray-900">{activeRide.partnerName || 'V RIDE Driver'}</h3>
                <p className="text-sm font-black text-emerald-700 mt-1">{rawPhone}</p>
                <p className="text-[11px] text-gray-500 mt-1">In-app call alert sent to driver</p>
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
                  onClick={() => {
                    navigator.clipboard?.writeText(rawPhone).catch(() => { });
                    setDriverMsgNotice(`Copied ${rawPhone}`);
                    setTimeout(() => setDriverMsgNotice(''), 2500);
                    setShowCallModal(false);
                  }}
                  className="w-full py-2.5 rounded-2xl bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold text-xs cursor-pointer"
                >
                  Copy Phone Number
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {showChatModal && activeRide && (
        <div className="fixed inset-0 z-[1100] bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={() => setShowChatModal(false)}>
          <div className="bg-white w-full max-w-sm rounded-t-3xl sm:rounded-3xl p-4 space-y-3 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-2 border-b border-gray-100">
              <div>
                <h3 className="font-black text-sm text-gray-900">Chat with {activeRide.partnerName || 'Driver'}</h3>
                <p className="text-[10px] text-gray-500">Live Ride #{activeRide.id}</p>
              </div>
              <button type="button" onClick={() => setShowChatModal(false)} className="w-7 h-7 rounded-full bg-gray-100 flex items-center justify-center">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="h-48 overflow-y-auto space-y-2 p-2 bg-gray-50 rounded-2xl">
              {chatMessages.length === 0 ? (
                <p className="text-xs text-gray-400 text-center py-14">No messages yet. Send a quick message below.</p>
              ) : (
                chatMessages.map((m) => (
                  <div key={m.id} className={`flex ${m.senderRole === 'customer' ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[80%] px-3 py-2 rounded-2xl text-xs ${m.senderRole === 'customer' ? 'bg-black text-white' : 'bg-white border border-gray-200 text-gray-900'}`}>
                      <p className="font-semibold">{m.text}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {["I'm at pickup", 'Please call me', 'Coming in 2 mins'].map((quick) => (
                <button
                  key={quick}
                  type="button"
                  onClick={() => sendRideChat(quick)}
                  className="px-2.5 py-1 rounded-full bg-yellow-50 border border-yellow-200 text-[10px] font-bold text-gray-800 hover:bg-yellow-100 cursor-pointer"
                >
                  {quick}
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendRideChat(chatInput);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Type message to driver..."
                className="flex-1 px-3 py-2 rounded-xl border border-gray-200 text-xs font-semibold focus:outline-none focus:border-black"
              />
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#FFD400] text-black font-black text-xs cursor-pointer">
                Send
              </button>
            </form>
          </div>
        </div>
      )}

      {showWalletConfirmModal && activeRide && (() => {
        const fareAmt = Number(activeRide?.fare || getFareForVehicle(selectedVehicle));
        const curBal = Number(currentUser?.walletBalance ?? 0);
        const canAfford = curBal >= fareAmt;
        return (
          <div className="fixed inset-0 z-[1100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn">
            <div className="bg-white rounded-3xl max-w-xs w-full p-5 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between">
                <h3 className="font-black text-base text-gray-900">Confirm Wallet Payment</h3>
                <button
                  type="button"
                  onClick={() => setShowWalletConfirmModal(false)}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-3.5 rounded-2xl bg-gray-50 border border-gray-100 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-gray-500">Ride Fare</span>
                  <span className="font-black text-gray-900">₹{fareAmt}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Current Wallet Balance</span>
                  <span className="font-bold text-gray-800">₹{curBal}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-gray-200">
                  <span className="font-bold text-gray-700">Balance After Payment</span>
                  <span className={`font-black ${canAfford ? 'text-emerald-600' : 'text-red-600'}`}>
                    {canAfford ? `₹${curBal - fareAmt}` : 'Insufficient Balance'}
                  </span>
                </div>
              </div>
              {!canAfford && (
                <p className="text-[11px] font-bold text-red-600">
                  Please add money to your Wallet or choose Online / Cash.
                </p>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowWalletConfirmModal(false)}
                  className="flex-1 py-2.5 rounded-xl bg-gray-100 text-gray-700 font-bold text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!canAfford || isPayingRide}
                  onClick={async () => {
                    const ok = await handlePayActiveRide('WALLET');
                    if (ok && String(activeRide?.status || '').toLowerCase() === 'completed') {
                      setRatingRideId(activeRide?.id);
                      setActiveRide(null);
                    }
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-[#FFD400] hover:bg-yellow-400 disabled:opacity-50 text-black font-black text-xs cursor-pointer"
                >
                  {isPayingRide ? 'Processing...' : `Confirm & Pay ₹${fareAmt}`}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {cancelledPopup && (
        <div className="fixed inset-0 z-[1100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white rounded-3xl max-w-xs w-full p-5 space-y-3 text-center shadow-2xl">
            <div className="w-12 h-12 rounded-full bg-red-50 text-red-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <h3 className="font-black text-base text-gray-900">Ride Cancelled Successfully</h3>
            <p className="text-xs text-gray-500">Your ride has been cancelled.</p>
            <button
              type="button"
              onClick={() => setCancelledPopup(false)}
              className="w-full py-2.5 rounded-xl bg-[#FFD400] hover:bg-yellow-400 text-black font-black text-xs cursor-pointer"
            >
              OK
            </button>
          </div>
        </div>
      )}

      {ratingRideId && (
        <div className="fixed inset-0 z-[1100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-5 space-y-3 text-center">
            <h3 className="font-black text-sm text-gray-900">Rate Your Ride</h3>
            <div className="flex justify-center gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRideRating(n)}
                  className={`w-9 h-9 rounded-full font-black text-sm ${n <= rideRating ? 'bg-[#FFD600] text-black' : 'bg-gray-100 text-gray-400'}`}
                >
                  ★
                </button>
              ))}
            </div>
            <input
              type="text"
              value={rideReview}
              onChange={(e) => setRideReview(e.target.value)}
              placeholder="Optional feedback..."
              className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setRatingRideId(null);
                  setDrop('');
                  setDropCoords(pickupCoords);
                  setRiderLiveCoords(null);
                  setBookingStep('select');
                }}
                className="flex-1 py-2 rounded-xl bg-gray-100 text-xs font-bold"
              >
                Skip
              </button>
              <button
                type="button"
                onClick={async () => {
                  await apiRequest(`/rides/${ratingRideId}/rate`, {
                    method: 'POST',
                    body: JSON.stringify({ rating: rideRating, review: rideReview })
                  });
                  setRatingRideId(null);
                  setRideReview('');
                  setDrop('');
                  setDropCoords(pickupCoords);
                  setRiderLiveCoords(null);
                  setBookingStep('select');
                }}
                className="flex-1 py-2 rounded-xl bg-[#FFD600] text-black font-black text-xs"
              >
                Submit Rating
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SOS EMERGENCY MODAL */}
      {showSosModal && (
        <div className="fixed inset-0 z-[1100] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between pb-2 border-b">
              <h3 className="font-black text-sm text-red-700 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" /> Emergency SOS
              </h3>
              <button onClick={() => { setShowSosModal(false); setSosAlertSent(false); }} className="w-7 h-7 rounded-full bg-gray-100 flex items-center justify-center font-bold">✕</button>
            </div>
            <p className="text-gray-600">Need immediate help during your ride? Call Police (112) or notify the V RIDE 24/7 Safety Team.</p>
            {sosAlertSent && (
              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold">
                ✓ Safety alert triggered with your live route details.
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <a href="tel:112" className="py-2.5 rounded-xl bg-red-600 text-white font-black text-center">Call 112</a>
              <button
                type="button"
                onClick={async () => {
                  await apiRequest('/support/ticket', {
                    method: 'POST',
                    body: JSON.stringify({
                      category: 'Emergency SOS',
                      subject: `SOS Alert during Ride ${activeRide?.id || ''}`,
                      message: `Customer SOS triggered at ${pickup} -> ${drop}. Driver: ${activeRide?.partnerName || 'Assigned Partner'}`,
                      orderId: activeRide?.id || null
                    })
                  });
                  setSosAlertSent(true);
                }}
                className="py-2.5 rounded-xl bg-[#FFD000] text-black font-black"
              >
                Notify V RIDE
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MAP PICKER MODAL */}
      {showMapModal && (
        <div className="fixed inset-0 z-[1100] bg-black/70 backdrop-blur-sm flex flex-col justify-end animate-fadeIn">
          <div className="bg-white rounded-t-3xl max-w-md w-full mx-auto p-4 space-y-3 h-[75vh] flex flex-col">
            <div className="flex items-center justify-between pb-2 border-b border-gray-100">
              <h3 className="font-black text-sm text-gray-900">Pick Location on Hyderabad Map</h3>
              <button
                onClick={() => setShowMapModal(false)}
                className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-gray-600 font-bold text-xs"
              >
                ✕
              </button>
            </div>
            <div className="flex-1 rounded-2xl overflow-hidden border border-gray-200">
              <MapComponent
                height="100%"
                interactive={true}
                onSelectLocation={(placeName, coords) => {
                  setDrop(placeName);
                  if (Array.isArray(coords) && coords.length >= 2) setDropCoords(coords);
                }}
              />
            </div>
            <button
              onClick={() => {
                if (!drop) setDrop('Selected Map Point, Hitec City, Hyderabad');
                setShowMapModal(false);
              }}
              className="glass-btn-yellow w-full py-3 rounded-2xl text-black font-black text-xs"
            >
              Confirm Selected Pin
            </button>
          </div>
        </div>
      )}

      {/* ALL SERVICES MODAL */}
      {showAllServicesModal && (
        <div className="fixed inset-0 z-[1100] bg-black/70 backdrop-blur-sm flex flex-col justify-end animate-fadeIn">
          <div className="bg-white rounded-t-3xl max-w-md w-full mx-auto p-5 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-gray-100">
              <h3 className="font-black text-sm text-gray-900">All V RIDE Mobility Services</h3>
              <button
                onClick={() => setShowAllServicesModal(false)}
                className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-gray-600 font-bold text-xs"
              >
                ✕
              </button>
            </div>
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {Object.entries(vehicleFares).map(([key, val]) => (
                <div
                  key={key}
                  onClick={() => {
                    setSelectedVehicle(key);
                    setShowAllServicesModal(false);
                  }}
                  className="p-3 rounded-2xl border border-gray-200 hover:border-yellow-400 hover:bg-yellow-50/50 cursor-pointer flex items-center justify-between transition"
                >
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">{val.icon}</span>
                    <div>
                      <h4 className="font-black text-xs text-gray-900">{val.label}</h4>
                      <p className="text-[10px] text-gray-500">{val.desc} · {val.time}</p>
                    </div>
                  </div>
                  <span className="font-black text-xs text-black">{getFareRangeForVehicle(key)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default RideBooking;
