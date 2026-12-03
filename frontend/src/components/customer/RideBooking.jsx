import React, { useState, useEffect } from 'react';
import {
  ArrowLeft, ArrowUpDown, Info, Shield, Phone, MessageSquare,
  AlertTriangle, CheckCircle2, Star, Navigation, MapPin, Heart,
  Clock, Search, Plus, ChevronDown, ChevronRight, X
} from 'lucide-react';
import MapComponent from '../common/MapComponent';
import { useApp } from '../../context/AppContext';
import { apiRequest, calcDistanceKm, detectCurrentGpsWithAddress, openRazorpayCheckout, searchMapboxPlaces } from '../../services/api';
import { getSocket } from '../../services/socket';

export const RideBooking = ({ onNavigate, onBack }) => {
  const { currentUser, activeRide, setActiveRide, selectedLocation, selectedAddress, selectedCoords, updateLocation } = useApp();
  const [detectingGps, setDetectingGps] = useState(false);
  const [gpsNotice, setGpsNotice] = useState('');
  const [pickupManuallyEdited, setPickupManuallyEdited] = useState(false);
  const [paymentMode, setPaymentMode] = useState('razorpay'); // 'razorpay' | 'cash'

  // Booking states initialized dynamically from global AppContext location
  const [pickup, setPickup] = useState(() => selectedAddress || (selectedLocation !== 'Select Location' ? selectedLocation : ''));
  const [drop, setDrop] = useState('');
  const [pickupCoords, setPickupCoords] = useState(() => selectedCoords || [17.4483, 78.3915]);
  const [dropCoords, setDropCoords] = useState([17.4435, 78.3772]);
  const [pickupSuggestions, setPickupSuggestions] = useState([]);
  const [dropSuggestions, setDropSuggestions] = useState([]);
  const [formError, setFormError] = useState('');
  const [selectedVehicle, setSelectedVehicle] = useState('bike');
  const [bookingStep, setBookingStep] = useState('select'); // 'select' | 'searching' | 'confirmed' | 'live'
  const [rideOtp, setRideOtp] = useState('7391');
  const [liveFareMap, setLiveFareMap] = useState({});

  useEffect(() => {
    if (!pickupManuallyEdited) {
      const nextPickup = selectedAddress || (selectedLocation !== 'Select Location' ? selectedLocation : '');
      if (nextPickup) setPickup(nextPickup);
      if (Array.isArray(selectedCoords) && selectedCoords.length >= 2) {
        setPickupCoords(selectedCoords);
      }
    }
  }, [selectedLocation, selectedAddress, selectedCoords, pickupManuallyEdited]);

  const distanceKm = calcDistanceKm(pickupCoords, dropCoords);

  useEffect(() => {
    apiRequest('/rides/estimate', {
      method: 'POST',
      body: JSON.stringify({ vehicleType: selectedVehicle, distanceKm })
    }).then((res) => {
      if (res?.success && res.fare) {
        setLiveFareMap((prev) => ({ ...prev, [selectedVehicle]: res.fare }));
      }
    });
  }, [selectedVehicle, distanceKm]);

  // Modals
  const [showMapModal, setShowMapModal] = useState(false);
  const [showAllServicesModal, setShowAllServicesModal] = useState(false);
  const [showSosModal, setShowSosModal] = useState(false);
  const [sosAlertSent, setSosAlertSent] = useState(false);
  const [showForMeDropdown, setShowForMeDropdown] = useState(false);
  const [selectedRideFor, setSelectedRideFor] = useState('For me');

  // Swap pickup & drop
  const handleSwap = () => {
    if (!drop) return;
    const temp = pickup;
    setPickup(drop);
    setDrop(temp);
  };

  const vehicleFares = {
    bike: { label: 'Bike', fare: 68, fareRange: '₹56 - ₹72', time: '12 min', icon: '🛵', desc: 'Beat the traffic' },
    auto: { label: 'Auto', fare: 95, fareRange: '₹85 - ₹105', time: '14 min', icon: '🛺', desc: 'Everyday ride' },
    shared_auto: { label: 'Shared Auto', fare: 40, fareRange: '₹35 - ₹45', time: '18 min', icon: '🛺', desc: 'Pocket friendly' },
    cab_economy: { label: 'Cab Economy', fare: 135, fareRange: '₹120 - ₹150', time: '15 min', icon: '🚗', desc: 'Comfortable AC' },
    cab_premium: { label: 'Cab Premium', fare: 210, fareRange: '₹190 - ₹240', time: '15 min', icon: '✨', desc: 'Prime Sedan' }
  };

  const recentDestinations = [
    {
      id: 'loc_1',
      title: 'Hindu College of Pharmacy',
      address: 'Amaravati Road, Venugopalnagar, Gauthami Nagar, Hyderabad',
      fav: true
    },
    {
      id: 'loc_2',
      title: 'RTO Office Road',
      address: 'Swarnabharathi Nagar, Main Ring Road, Hyderabad',
      fav: true
    },
    {
      id: 'loc_3',
      title: 'Kukatpally Metro Station',
      address: 'JNTU Road, Kukatpally, Hyderabad',
      fav: true
    },
    {
      id: 'loc_4',
      title: 'Hitec City Cyber Towers',
      address: 'Madhapur, Hitec City, Hyderabad',
      fav: false
    },
    {
      id: 'loc_5',
      title: 'Gachibowli Stadium',
      address: 'Old Mumbai Highway, Gachibowli, Hyderabad',
      fav: false
    }
  ];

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

  const handleDropChange = async (val) => {
    setDrop(val);
    setFormError('');
    if (val.trim().length >= 2) {
      const results = await searchMapboxPlaces(val, pickupCoords);
      setDropSuggestions(results);
    } else {
      setDropSuggestions([]);
    }
  };

  useEffect(() => {
    if (bookingStep !== 'searching' || !activeRide?.id) return;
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
      setBookingStep('confirmed');
    };

    const socket = getSocket();
    const onJobStatus = (payload) => {
      if (payload?.jobType === 'ride' && payload?.jobId === activeRide.id && payload?.status === 'accepted') {
        applyAccepted(payload.rider || {}, 'accepted');
      }
    };
    socket?.on('job:status_update', onJobStatus);

    const poll = setInterval(async () => {
      const res = await apiRequest(`/rides/${activeRide.id}`);
      const r = res?.ride;
      if (r && r.status && r.status !== 'searching') {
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
      clearInterval(poll);
    };
  }, [bookingStep, activeRide?.id]);

  const confirmRideDispatch = async (paymentId = null) => {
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
        paymentMethod: paymentMode === 'razorpay' ? 'UPI' : 'Cash'
      })
    });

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
    setActiveRide(booked);
  };

  const handleBookRide = () => {
    if (!pickup.trim()) {
      setFormError('Please enter a pickup location.');
      return;
    }
    if (!drop.trim()) {
      setFormError('Please enter or tap a drop destination on the map.');
      return;
    }
    setFormError('');
    const fare = liveFareMap[selectedVehicle] || vehicleFares[selectedVehicle]?.fare || 68;
    if (paymentMode === 'razorpay') {
      openRazorpayCheckout({
        amount: fare,
        name: 'V RIDE Mobility',
        description: `${vehicleFares[selectedVehicle]?.label || 'Bike'} Ride Booking`,
        purpose: 'ride_payment',
        user: currentUser,
        onSuccess: ({ paymentId }) => confirmRideDispatch(paymentId),
        onFailure: () => {}
      });
      return;
    }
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
            Doorstep pickup in 2 to 5 minutes across Hyderabad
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

          {formError && (
            <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold">
              {formError}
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
                { id: 'bike', label: 'Bike', icon: '🛵', image: '/images/service-rides.jpg', fare: '₹56 - ₹72' },
                { id: 'auto', label: 'Auto', icon: '🛺', image: '/images/vehicle-auto.jpg', fare: '₹85 - ₹105' },
                { id: 'shared_auto', label: 'Shared Auto', icon: '🛺', image: '/images/vehicle-auto.jpg', fare: '₹35 - ₹45' },
                { id: 'cab_economy', label: 'Cab Economy', icon: '🚗', fare: '₹120 - ₹150' },
                { id: 'cab_premium', label: 'Cab Premium', icon: '✨', fare: '₹190 - ₹240' }
              ].map((v) => {
                const isSelected = selectedVehicle === v.id;
                return (
                  <button
                    key={v.id}
                    onClick={() => setSelectedVehicle(v.id)}
                    className={`p-2.5 rounded-2xl border transition-all text-left flex flex-col justify-between relative ${
                      isSelected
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
                    <span className="text-[10px] text-gray-500 font-bold block mt-0.5">{v.fare}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* ============================================================ */}
          {/* 4. EVERYTHING IN MINUTES BANNER                              */}
          {/* ============================================================ */}
          <div className="pt-2 space-y-2">
            <div className="p-3.5 rounded-2xl bg-[#FFF9D2] border border-yellow-300/80 flex items-center justify-between">
              <div>
                <span className="text-[9px] font-black uppercase tracking-wider text-yellow-900 block">
                  Everything In Minutes
                </span>
                <h4 className="font-black text-xs text-black">Beat the traffic with Bike Taxi</h4>
                <p className="text-[10px] text-gray-700 font-medium">Fast · Safe · Affordable</p>
              </div>
              <div className="text-2xl">🛵</div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div
                onClick={() => setSelectedVehicle('auto')}
                className="p-3 rounded-2xl bg-white border border-gray-200/80 hover:border-yellow-300 transition cursor-pointer flex items-center justify-between"
              >
                <div>
                  <h5 className="font-black text-xs text-gray-900">Your everyday rides</h5>
                  <p className="text-[10px] text-gray-500">Auto & Cabs</p>
                </div>
                <ChevronRight className="w-4 h-4 text-gray-400" />
              </div>

              <div
                onClick={() => setShowAllServicesModal(true)}
                className="p-3 rounded-2xl bg-white border border-gray-200/80 hover:border-yellow-300 transition cursor-pointer flex items-center justify-between"
              >
                <div>
                  <h5 className="font-black text-xs text-gray-900">Explore options</h5>
                  <p className="text-[10px] text-gray-500">All 5 categories</p>
                </div>
                <ChevronRight className="w-4 h-4 text-gray-400" />
              </div>
            </div>
          </div>

          {/* ============================================================ */}
          {/* 5. RECENT / SAVED PLACES LIST                                */}
          {/* ============================================================ */}
          <div className="space-y-2 pt-1">
            <h3 className="font-extrabold text-xs text-gray-900 uppercase tracking-wide">
              Recent & Saved Places
            </h3>

            <div className="divide-y divide-gray-100 border border-gray-100 rounded-3xl bg-white overflow-hidden shadow-2xs">
              {recentDestinations.map((dest) => (
                <div
                  key={dest.id}
                  onClick={() => handleSelectDestination(dest)}
                  className="flex items-center justify-between p-3 cursor-pointer hover:bg-yellow-50/60 transition active:scale-99"
                >
                  <div className="flex items-start gap-2.5 min-w-0 pr-2">
                    <Clock className="w-4 h-4 text-gray-400 mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <h4 className="font-bold text-xs text-gray-900 truncate">{dest.title}</h4>
                      <p className="text-[10px] text-gray-400 truncate">{dest.address}</p>
                    </div>
                  </div>
                  <Heart className={`w-4 h-4 shrink-0 transition ${dest.fav ? 'text-rose-500 fill-rose-500' : 'text-gray-300'}`} />
                </div>
              ))}
            </div>
          </div>

          {/* ============================================================ */}
          {/* 6. PAYMENT MODE & GLASSY BOOK RIDE BUTTON                    */}
          {/* ============================================================ */}
          <div className="pt-2 space-y-2">
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() => setPaymentMode('razorpay')}
                className={`py-2 px-3 rounded-xl border font-black ${
                  paymentMode === 'razorpay' ? 'bg-yellow-50 border-[#FFD600] text-black' : 'bg-white border-gray-200 text-gray-600'
                }`}
              >
                💳 Pay Online (Razorpay)
              </button>
              <button
                type="button"
                onClick={() => setPaymentMode('cash')}
                className={`py-2 px-3 rounded-xl border font-black ${
                  paymentMode === 'cash' ? 'bg-yellow-50 border-[#FFD600] text-black' : 'bg-white border-gray-200 text-gray-600'
                }`}
              >
                💵 Cash on Ride
              </button>
            </div>
            <button
              onClick={handleBookRide}
              className="glass-btn-yellow w-full py-3.5 rounded-2xl text-black font-black text-sm flex items-center justify-center gap-2 active:scale-98"
            >
              <span>Book {vehicleFares[selectedVehicle]?.label.toUpperCase()} · ₹{liveFareMap[selectedVehicle] || vehicleFares[selectedVehicle]?.fare}</span>
              <ChevronRight className="w-4 h-4 stroke-[3]" />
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
            onClick={() => {
              setBookingStep('select');
              setActiveRide(null);
            }}
            className="mt-2 px-4 py-2 rounded-xl bg-gray-100 text-xs font-bold text-gray-700 hover:bg-gray-200"
          >
            Cancel Search
          </button>
        </div>
      )}

      {/* CONFIRMED / ARRIVING DRIVER STATE */}
      {bookingStep === 'confirmed' && (
        <div className="p-4 space-y-4">
          {/* OTP Banner */}
          <div className="bg-[#FFFBE6] border border-yellow-300 p-4 rounded-3xl flex items-center justify-between shadow-xs">
            <div>
              <span className="text-[10px] font-bold text-gray-600 uppercase tracking-wider block">
                Share Ride Start OTP
              </span>
              <p className="text-2xl font-black text-black tracking-widest">{activeRide?.otp || rideOtp}</p>
            </div>
            <div className="text-right">
              <span className="text-xs font-black text-emerald-700 bg-emerald-100 px-3 py-1 rounded-full inline-block">
                Driver Arriving
              </span>
            </div>
          </div>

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
                    <span>· {activeRide?.vehicleModel || 'Verified Partner'}</span>
                  </div>
                </div>
              </div>

              <div className="text-right">
                <span className="text-xs font-black text-black block">TS 08 EA 4521</span>
                <span className="text-[10px] text-gray-500 block">Yellow Pulsar 150</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <a
                href="tel:+919848012345"
                className="glass-btn-dark py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>Call Driver</span>
              </a>
              <button
                onClick={() => alert('Chat with Ramesh: Driver says "I am at the main gate in 2 mins."')}
                className="glass-btn py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 text-gray-900"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Message</span>
              </button>
            </div>
          </div>

          {/* Action to complete or cancel */}
          <div className="pt-2 flex gap-2">
            <button
              onClick={() => {
                alert('Ride completed! Thank you for choosing V RIDE.');
                setBookingStep('select');
              }}
              className="glass-btn-yellow flex-1 py-3 rounded-2xl text-black font-black text-xs"
            >
              Complete Ride
            </button>
            <button
              onClick={() => setBookingStep('select')}
              className="glass-btn flex-1 py-3 rounded-2xl text-gray-700 font-bold text-xs"
            >
              Cancel Ride
            </button>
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
                onSelectLocation={(placeName) => setDrop(placeName)}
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
                  <span className="font-black text-xs text-black">{val.fareRange}</span>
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
