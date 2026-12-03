import React, { useState, useEffect } from 'react';
import {
  ArrowLeft, Check, Package, ChevronDown, CheckCircle2,
  ShieldCheck, Phone, MapPin, ArrowRight, Menu, Bell, Navigation
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  apiRequest,
  calcDistanceKm,
  detectCurrentGpsWithAddress,
  openRazorpayCheckout,
  searchMapboxPlaces
} from '../../services/api';
import { getSocket } from '../../services/socket';
import DrawerMenu from '../common/DrawerMenu';
import MapComponent from '../common/MapComponent';

export const ParcelBooking = ({ onNavigate, onBack }) => {
  const {
    currentUser,
    activeParcel,
    setActiveParcel,
    selectedLocation,
    selectedAddress,
    selectedCoords,
    updateLocation
  } = useApp();
  const [showDrawer, setShowDrawer] = useState(false);
  const [detectingGps, setDetectingGps] = useState(false);
  const [gpsNotice, setGpsNotice] = useState('');
  const [formError, setFormError] = useState('');
  const [pickupManuallyEdited, setPickupManuallyEdited] = useState(false);

  const [pickup, setPickup] = useState(() => selectedAddress || (selectedLocation !== 'Select Location' ? selectedLocation : ''));
  const [delivery, setDelivery] = useState('');
  const [pickupCoords, setPickupCoords] = useState(() => selectedCoords || [17.4483, 78.3915]);
  const [deliveryCoords, setDeliveryCoords] = useState([17.4401, 78.3489]);
  const [pickupSuggestions, setPickupSuggestions] = useState([]);
  const [deliverySuggestions, setDeliverySuggestions] = useState([]);
  const [showMapPicker, setShowMapPicker] = useState(false);
  const [parcelSize, setParcelSize] = useState('small'); // 'small' | 'medium' | 'large'
  const [itemType, setItemType] = useState('Documents');
  const [senderPhone, setSenderPhone] = useState('+91 98765 43210');
  const [receiverPhone, setReceiverPhone] = useState('+91 99887 65432');
  const [receiverName, setReceiverName] = useState('Anil Kumar');
  const [instructions, setInstructions] = useState('Hand over directly to reception, 3rd floor');
  const [isBooked, setIsBooked] = useState(false);
  const [pickupOtp, setPickupOtp] = useState('6192');
  const [deliveryOtp, setDeliveryOtp] = useState('4018');
  const [estimatedFare, setEstimatedFare] = useState(null);

  useEffect(() => {
    if (!pickupManuallyEdited) {
      const nextPickup = selectedAddress || (selectedLocation !== 'Select Location' ? selectedLocation : '');
      if (nextPickup) setPickup(nextPickup);
      if (Array.isArray(selectedCoords) && selectedCoords.length >= 2) {
        setPickupCoords(selectedCoords);
      }
    }
  }, [selectedLocation, selectedAddress, selectedCoords, pickupManuallyEdited]);

  const distanceKm = delivery.trim() ? calcDistanceKm(pickupCoords, deliveryCoords) : 6.0;

  const fareMap = {
    small: 85,
    medium: 120,
    large: 175
  };

  useEffect(() => {
    if (!isBooked || !activeParcel?.id || activeParcel.status !== 'searching') return;
    const socket = getSocket();
    const onJobStatus = (payload) => {
      if (payload?.jobType === 'parcel' && payload?.jobId === activeParcel.id && payload?.status === 'accepted') {
        setActiveParcel((prev) =>
          prev
            ? {
                ...prev,
                status: 'accepted',
                partnerName: payload.rider?.name || 'V RIDE Partner',
                partnerPhone: payload.rider?.phone || ''
              }
            : prev
        );
      }
    };
    socket?.on('job:status_update', onJobStatus);
    return () => {
      socket?.off('job:status_update', onJobStatus);
    };
  }, [isBooked, activeParcel?.id, activeParcel?.status]);

  useEffect(() => {
    apiRequest('/parcels/estimate', {
      method: 'POST',
      body: JSON.stringify({ size: parcelSize, distanceKm })
    }).then((res) => {
      if (res?.success && res.fare) setEstimatedFare(res.fare);
    });
  }, [parcelSize, distanceKm]);

  const handleUseLiveGps = async () => {
    setDetectingGps(true);
    setGpsNotice('');
    const gps = await detectCurrentGpsWithAddress();
    setDetectingGps(false);
    if (gps.isFallback) {
      setGpsNotice(gps.notice || 'Exact GPS blocked on HTTP. Search your pickup area below.');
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
      setGpsNotice(`Approximate location (${label}). Refine street below if needed.`);
    }
    setPickupSuggestions([]);
  };

  const handlePickupChange = async (val) => {
    setPickupManuallyEdited(true);
    setPickup(val);
    setGpsNotice('');
    setFormError('');
    if (val.trim().length >= 2) {
      const results = await searchMapboxPlaces(val, pickupCoords);
      setPickupSuggestions(results);
    } else {
      setPickupSuggestions([]);
    }
  };

  const handleDeliveryChange = async (val) => {
    setDelivery(val);
    setFormError('');
    if (val.trim().length >= 2) {
      const results = await searchMapboxPlaces(val, pickupCoords);
      setDeliverySuggestions(results);
    } else {
      setDeliverySuggestions([]);
    }
  };

  const handleContinue = () => {
    if (!pickup.trim()) {
      setFormError('Please enter or select a pickup location.');
      return;
    }
    if (!delivery.trim()) {
      setFormError('Please enter or pick a delivery destination.');
      return;
    }
    setFormError('');
    const finalFare = estimatedFare || fareMap[parcelSize];
    openRazorpayCheckout({
      amount: finalFare,
      name: 'V RIDE Parcel',
      description: `Express Parcel (${parcelSize.toUpperCase()})`,
      purpose: 'parcel_payment',
      user: currentUser,
      onSuccess: async ({ paymentId }) => {
        const res = await apiRequest('/parcels/book', {
          method: 'POST',
          body: JSON.stringify({
            userId: currentUser?.id || 'usr_srilatha',
            senderName: currentUser?.name || 'Sri Latha',
            senderPhone,
            receiverName,
            receiverPhone,
            pickupAddress: pickup,
            dropAddress: delivery,
            packageSize: parcelSize,
            packageType: itemType,
            distanceKm,
            paymentMethod: 'UPI'
          })
        });
        const p = res?.parcel;
        if (p?.otp) {
          setPickupOtp(p.otp);
          setDeliveryOtp(p.otp);
        }
        const parcelOrder = {
          id: p?.id || 'pcl_' + Date.now(),
          pickup: p?.pickup_address || pickup,
          delivery: p?.drop_address || delivery,
          parcelSize: p?.package_size || parcelSize,
          itemType: p?.package_type || itemType,
          fare: Number(p?.fare || finalFare),
          paymentId,
          senderPhone,
          receiverName,
          receiverPhone,
          instructions,
          pickupOtp: p?.otp || pickupOtp,
          deliveryOtp: p?.otp || deliveryOtp,
          partnerName: p?.partner_name || null,
          partnerPhone: p?.partner_phone || null,
          status: p?.status || 'searching'
        };
        setActiveParcel(parcelOrder);
        setIsBooked(true);
      },
      onFailure: () => {}
    });
  };

  return (
    <div className="flex flex-col bg-white pb-2 select-none">
      {/* 1. TOP NAVIGATION BAR (#11151C) - EXACT MATCH TO image copy 42.png */}
      <header className="sticky top-0 z-30 bg-[#11151C] px-4 py-3 md:px-6">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <button
            type="button"
            onClick={() => setShowDrawer(true)}
            aria-label="Open Menu"
            className="rounded-lg p-1.5 text-white transition hover:bg-white/10 active:scale-95"
          >
            <Menu className="h-6 w-6" />
          </button>

          <div className="flex items-center gap-2.5 cursor-pointer" onClick={onBack}>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFD400] shadow-md">
              <span className="text-xl font-black tracking-tighter text-[#11151C]">V</span>
            </div>
            <span className="text-lg font-black tracking-wide text-[#FFD400]">V RIDE</span>
          </div>

          <button
            type="button"
            onClick={() => onNavigate && onNavigate('support')}
            aria-label="Notifications"
            className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-white/5 text-white transition hover:bg-white/10"
          >
            <Bell className="h-5 w-5" />
            <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#FFD400] ring-2 ring-[#11151C]" />
          </button>
        </div>
      </header>

      {/* 2. PARCEL HERO BANNER SECTION WITH FULL-BLEED BIKE BACKGROUND */}
      <section
        className="relative overflow-hidden bg-[#11151C] pt-6 pb-14"
        style={{
          backgroundImage: 'url("/images/bike-hero-bg.png")',
          backgroundSize: 'cover',
          backgroundPosition: 'right center',
          backgroundRepeat: 'no-repeat'
        }}
      >
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#11151C]/95 via-[#11151C]/65 to-transparent"
          aria-hidden="true"
        />

        <div className="relative z-10 mx-auto max-w-6xl px-4">
          <div className="max-w-[62%]">
            <h1 className="text-2xl font-extrabold tracking-tight text-white">
              Send <span className="text-[#FFD400]">Parcels</span>
            </h1>
            <p className="mt-1 text-xs font-medium tracking-wide text-gray-200">
              Fast • Safe • Reliable Delivery
            </p>
          </div>
        </div>

        <div className="pointer-events-none absolute bottom-0 left-0 right-0 w-full overflow-hidden leading-none">
          <svg viewBox="0 0 1440 110" preserveAspectRatio="none" className="h-8 w-full">
            <path d="M0,85 C480,105 960,15 1440,75 L1440,110 L0,110 Z" fill="#FFD400" />
            <path d="M0,100 C480,115 960,35 1440,95 L1440,110 L0,110 Z" fill="#FFFFFF" />
          </svg>
        </div>
      </section>

      <DrawerMenu isOpen={showDrawer} onClose={() => setShowDrawer(false)} onNavigate={onNavigate} />

      {!isBooked ? (
        <div className="px-5 pt-4 space-y-4">
          {/* Top banner removed per user instruction image copy 7.png */}

          {/* Locations Card with Live Search & Map Picking */}
          <div className="bg-[#f9fafb] p-3.5 rounded-2xl border border-gray-200 space-y-3">
            {/* Pickup */}
            <div className="flex items-center gap-2.5 pb-2.5 border-b border-gray-200">
              <span className="w-2.5 h-2.5 rounded-full bg-green-500 ring-2 ring-green-200 shrink-0"></span>
              <div className="flex-1 min-w-0">
                <label className="text-[10px] text-gray-400 block font-semibold uppercase">Pickup Location</label>
                <input
                  type="text"
                  value={pickup}
                  onChange={(e) => handlePickupChange(e.target.value)}
                  placeholder="Search pickup location"
                  className="w-full text-xs font-bold text-gray-900 bg-transparent focus:outline-none placeholder:text-gray-400"
                />
              </div>
              <button
                type="button"
                onClick={handleUseLiveGps}
                className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-[10px] font-black flex items-center gap-1 hover:bg-emerald-100 shrink-0 cursor-pointer"
              >
                <Navigation className="w-3 h-3" />
                <span>{detectingGps ? '...' : 'GPS'}</span>
              </button>
            </div>

            {pickupSuggestions.length > 0 && (
              <div className="bg-white border border-gray-200 rounded-xl shadow-lg divide-y divide-gray-100 max-h-40 overflow-y-auto z-30">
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
                    className="w-full text-left px-3 py-2 text-xs hover:bg-yellow-50 cursor-pointer"
                  >
                    <p className="font-bold text-gray-900 truncate">{s.title}</p>
                    <p className="text-[10px] text-gray-500 truncate">{s.address}</p>
                  </button>
                ))}
              </div>
            )}

            {/* Delivery Location */}
            <div className="flex items-center gap-2.5">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500 ring-2 ring-red-200 shrink-0"></span>
              <div className="flex-1 min-w-0">
                <label className="text-[10px] text-gray-400 block font-semibold uppercase">Delivery Location</label>
                <input
                  type="text"
                  value={delivery}
                  onChange={(e) => handleDeliveryChange(e.target.value)}
                  placeholder="Search delivery address or landmark..."
                  className="w-full text-xs font-bold text-gray-900 bg-transparent focus:outline-none placeholder:text-gray-400"
                />
              </div>
              <button
                type="button"
                onClick={() => setShowMapPicker((v) => !v)}
                className="px-2 py-1 rounded-lg bg-yellow-100 text-amber-900 text-[10px] font-black flex items-center gap-1 hover:bg-yellow-200 shrink-0 cursor-pointer"
              >
                <MapPin className="w-3 h-3" />
                <span>{showMapPicker ? 'Hide' : 'Map'}</span>
              </button>
            </div>

            {deliverySuggestions.length > 0 && (
              <div className="bg-white border border-gray-200 rounded-xl shadow-lg divide-y divide-gray-100 max-h-40 overflow-y-auto z-30">
                {deliverySuggestions.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setDelivery(s.address);
                      setDeliveryCoords(s.coords);
                      setDeliverySuggestions([]);
                      setFormError('');
                    }}
                    className="w-full text-left px-3 py-2 text-xs hover:bg-yellow-50 cursor-pointer"
                  >
                    <p className="font-bold text-gray-900 truncate">{s.title}</p>
                    <p className="text-[10px] text-gray-500 truncate">{s.address}</p>
                  </button>
                ))}
              </div>
            )}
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

          {(showMapPicker || delivery.trim()) && (
            <MapComponent
              pickupCoords={pickupCoords}
              dropCoords={deliveryCoords}
              pickupName={pickup || 'Pickup'}
              dropName={delivery || 'Tap map to set Delivery'}
              vehicleType="bike"
              animated={false}
              interactive={true}
              height="160px"
              onSelectLocation={(placeName, coords) => {
                setDelivery(placeName);
                if (coords) setDeliveryCoords(coords);
                setFormError('');
              }}
            />
          )}

          {/* Parcel Details Section matching reference screenshot */}
          <div className="space-y-3">
            <h3 className="text-xs font-extrabold text-gray-900 uppercase tracking-wide">Parcel Details</h3>

            {/* Size options cards: Small / Medium / Large */}
            <div className="grid grid-cols-3 gap-2.5">
              {/* Small */}
              <button
                onClick={() => setParcelSize('small')}
                className={`flex flex-col items-center justify-center p-3 rounded-2xl border transition-all ${
                  parcelSize === 'small'
                    ? 'border-black bg-yellow-50 text-black font-extrabold shadow-sm'
                    : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                }`}
              >
                <Package className="w-5 h-5 mb-1" />
                <span className="text-xs font-bold">Small</span>
                <span className="text-[10px] text-gray-400">(≤ 1 kg)</span>
              </button>

              {/* Medium */}
              <button
                onClick={() => setParcelSize('medium')}
                className={`flex flex-col items-center justify-center p-3 rounded-2xl border transition-all ${
                  parcelSize === 'medium'
                    ? 'border-black bg-yellow-50 text-black font-extrabold shadow-sm'
                    : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                }`}
              >
                <Package className="w-5 h-5 mb-1" />
                <span className="text-xs font-bold">Medium</span>
                <span className="text-[10px] text-gray-400">(1 - 5 kg)</span>
              </button>

              {/* Large */}
              <button
                onClick={() => setParcelSize('large')}
                className={`flex flex-col items-center justify-center p-3 rounded-2xl border transition-all ${
                  parcelSize === 'large'
                    ? 'border-black bg-yellow-50 text-black font-extrabold shadow-sm'
                    : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                }`}
              >
                <Package className="w-5 h-5 mb-1" />
                <span className="text-xs font-bold">Large</span>
                <span className="text-[10px] text-gray-400">(&gt; 5 kg)</span>
              </button>
            </div>

            {/* Item Type dropdown matching reference screenshot */}
            <div>
              <label className="text-[10px] text-gray-500 font-semibold block mb-1">Item Type</label>
              <div className="relative">
                <select
                  value={itemType}
                  onChange={(e) => setItemType(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 bg-white text-xs font-bold text-gray-900 appearance-none focus:outline-none focus:border-black cursor-pointer"
                >
                  <option value="Documents">Documents</option>
                  <option value="Clothes">Clothes & Apparel</option>
                  <option value="Electronics">Electronics & Gadgets</option>
                  <option value="Food & Snacks">Food & Home Snacks</option>
                  <option value="Medicines">Medicines & Healthcare</option>
                  <option value="Gift items">Gift items</option>
                  <option value="Other">Other</option>
                </select>
                <ChevronDown className="w-4 h-4 text-gray-500 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            {/* Receiver Contact Details */}
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <div>
                <label className="text-[10px] text-gray-500 font-semibold block mb-1">Receiver Name</label>
                <input
                  type="text"
                  value={receiverName}
                  onChange={(e) => setReceiverName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs font-medium focus:outline-none"
                />
              </div>
              <div>
                <label className="text-[10px] text-gray-500 font-semibold block mb-1">Receiver Phone</label>
                <input
                  type="text"
                  value={receiverPhone}
                  onChange={(e) => setReceiverPhone(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs font-medium focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Fare Summary */}
          <div className="p-3 bg-gray-50 rounded-xl flex items-center justify-between text-xs">
            <span className="font-semibold text-gray-600">
              Delivery Fare ({distanceKm} km)
            </span>
            <span className="font-black text-gray-900 text-sm">₹{estimatedFare || fareMap[parcelSize]}</span>
          </div>

          {/* Continue Button matching reference screenshot */}
          <button
            onClick={handleContinue}
            className="w-full py-3.5 rounded-2xl bg-vride-yellow text-black font-extrabold text-sm shadow-yellow-glow hover:bg-yellow-400 transition active:scale-98"
          >
            Continue
          </button>
        </div>
      ) : (
        /* Confirmed State */
        <div className="px-5 pt-6 space-y-4">
          <div className="bg-green-50 border border-green-200 p-4 rounded-2xl text-center space-y-2">
            <div className="w-12 h-12 rounded-full bg-green-500 text-white flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <h3 className="font-extrabold text-base text-gray-900">
              {activeParcel?.status === 'searching' ? 'Finding Nearby Delivery Partner...' : 'Parcel Pickup Scheduled!'}
            </h3>
            <p className="text-xs text-gray-600">
              {activeParcel?.status === 'searching'
                ? 'Your parcel request has been sent to nearby online riders. Waiting for acceptance...'
                : `Partner ${activeParcel?.partnerName || 'V RIDE Partner'} has been assigned and is heading to your pickup location.`}
            </p>
          </div>

          {/* OTPs */}
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 bg-yellow-50 rounded-2xl border border-yellow-300 text-center">
              <span className="text-[10px] font-bold text-gray-500 uppercase">Pickup OTP</span>
              <p className="text-xl font-black text-black">{pickupOtp}</p>
            </div>
            <div className="p-3 bg-blue-50 rounded-2xl border border-blue-300 text-center">
              <span className="text-[10px] font-bold text-gray-500 uppercase">Delivery OTP</span>
              <p className="text-xl font-black text-black">{deliveryOtp}</p>
            </div>
          </div>

          <div className="bg-gray-50 p-3.5 rounded-2xl text-xs space-y-1.5">
            <div className="flex justify-between font-bold">
              <span>Estimated Fare:</span>
              <span>₹{fareMap[parcelSize]}</span>
            </div>
            <div className="flex justify-between text-gray-500">
              <span>Category:</span>
              <span className="capitalize">{parcelSize} ({itemType})</span>
            </div>
            <div className="flex justify-between text-gray-500">
              <span>Receiver:</span>
              <span>{receiverName} ({receiverPhone})</span>
            </div>
          </div>

          <button
            onClick={() => {
              setIsBooked(false);
              onNavigate('home');
            }}
            className="w-full py-3 rounded-2xl bg-black text-white font-bold text-xs"
          >
            Back to Home
          </button>
        </div>
      )}
    </div>
  );
};
export default ParcelBooking;
