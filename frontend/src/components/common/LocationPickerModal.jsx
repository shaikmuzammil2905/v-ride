import React, { useEffect, useState } from 'react';
import { MapPin, Navigation, Search, X, ArrowLeft, Loader2, Bookmark, AlertCircle, Edit3, Check, Phone, Home, Briefcase, Trash2, Plus, Clock } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { detectCurrentGpsWithAddress, searchMapboxPlaces, fetchNearbyPlaces, apiRequest } from '../../services/api';
import { formatActiveRegionLabel, getActiveBoundaryCities, validateLocationAgainstBoundary } from '../../utils/boundaryHelper';
import MapComponent from './MapComponent';

const TS_AP_CITIES = [
  { label: 'Hyderabad, Telangana', address: 'Hyderabad, Telangana', coords: [17.3850, 78.4867] },
  { label: 'Nagarkurnool, Telangana', address: 'Nagarkurnool, Telangana', coords: [16.4833, 78.3167] },
  { label: 'Mahbubnagar, Telangana', address: 'Mahbubnagar, Telangana', coords: [16.7488, 78.0035] },
  { label: 'Warangal, Telangana', address: 'Warangal, Telangana', coords: [17.9689, 79.5941] },
  { label: 'Karimnagar, Telangana', address: 'Karimnagar, Telangana', coords: [18.4386, 79.1288] },
  { label: 'Vijayawada, Andhra Pradesh', address: 'Vijayawada, Andhra Pradesh', coords: [16.5062, 80.6480] },
  { label: 'Visakhapatnam, Andhra Pradesh', address: 'Visakhapatnam, Andhra Pradesh', coords: [17.6868, 83.2185] },
  { label: 'Tirupati, Andhra Pradesh', address: 'Tirupati, Andhra Pradesh', coords: [13.6288, 79.4192] },
];

/**
 * Shared live location selector (GPS + Mapbox/Nominatim search + saved hubs).
 * Updates global AppContext location and coordinates across Home, Rides, Food, and Parcel.
 */
export const LocationPickerModal = ({ isOpen, onClose, title = 'Select Location', required = false }) => {
  const { currentUser, setCurrentUser, selectedLocation, selectedAddress, selectedCoords, updateLocation, activeBoundary } = useApp();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [detecting, setDetecting] = useState(false);
  const [gpsEnabled, setGpsEnabled] = useState(() => localStorage.getItem('vride_gps_enabled') !== '0');
  const [showPermissionPrompt, setShowPermissionPrompt] = useState(false);
  const [recentSearches, setRecentSearches] = useState(() => {
    try {
      const uid = currentUser?.id || 'guest';
      const raw = localStorage.getItem(`vride_recent_locations_${uid}`);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [notice, setNotice] = useState('');
  const [nearbyPlaces, setNearbyPlaces] = useState([]);
  const [trackedLocation, setTrackedLocation] = useState(null);
  const [addingNewAddress, setAddingNewAddress] = useState(false);
  const [addSearchQuery, setAddSearchQuery] = useState('');
  const [addSearchResults, setAddSearchResults] = useState([]);
  const [addSearching, setAddSearching] = useState(false);
  const [editingTracked, setEditingTracked] = useState(false);
  const [editLabel, setEditLabel] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [confirmStep, setConfirmStep] = useState(false);
  const [houseNo, setHouseNo] = useState('');
  const [landmark, setLandmark] = useState('');
  const [receiverPhone, setReceiverPhone] = useState('');
  const [saveAsTag, setSaveAsTag] = useState('Home');
  const [customTagName, setCustomTagName] = useState('');
  const [editingSavedId, setEditingSavedId] = useState(null);
  const [savingAddr, setSavingAddr] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setQuery('');
      setResults([]);
      setNotice('');
      setTrackedLocation(null);
      setShowPermissionPrompt(false);
      setAddingNewAddress(false);
      setAddSearchQuery('');
      setAddSearchResults([]);
      setAddSearching(false);
      setEditingTracked(false);
      setEditLabel('');
      setEditAddress('');
      setConfirmStep(false);
      setHouseNo('');
      setLandmark('');
      setSaveAsTag('Home');
      setCustomTagName('');
      setEditingSavedId(null);
      setSavingAddr(false);
      return;
    }
    setReceiverPhone(currentUser?.phone || '');
    if (Array.isArray(selectedCoords) && selectedCoords.length >= 2) {
      fetchNearbyPlaces(selectedCoords[0], selectedCoords[1], selectedLocation).then((places) => {
        setNearbyPlaces(places);
      });
    }
    if (gpsEnabled && navigator.permissions?.query) {
      navigator.permissions.query({ name: 'geolocation' }).then((status) => {
        if (status.state === 'prompt') {
          runGpsDetection();
        }
      }).catch(() => {});
    }
  }, [isOpen, selectedCoords?.[0], selectedCoords?.[1]]);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }
    let active = true;
    setSearching(true);
    const timer = setTimeout(async () => {
      const found = await searchMapboxPlaces(trimmed, selectedCoords);
      if (active) {
        setResults(found);
        setSearching(false);
      }
    }, 280);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, selectedCoords]);

  useEffect(() => {
    const trimmed = addSearchQuery.trim();
    if (!addingNewAddress || trimmed.length < 2) {
      setAddSearchResults([]);
      setAddSearching(false);
      return;
    }
    let active = true;
    setAddSearching(true);
    const timer = setTimeout(async () => {
      const found = await searchMapboxPlaces(trimmed, selectedCoords);
      if (active) {
        setAddSearchResults(found);
        setAddSearching(false);
      }
    }, 280);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [addSearchQuery, addingNewAddress, selectedCoords]);

  if (!isOpen) return null;

  const addRecentSearch = (item) => {
    if (!item?.address) return;
    const uid = currentUser?.id || 'guest';
    setRecentSearches((prev) => {
      const next = [item, ...prev.filter((r) => r.address !== item.address)].slice(0, 5);
      try {
        localStorage.setItem(`vride_recent_locations_${uid}`, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  };

  const clearRecentSearches = () => {
    const uid = currentUser?.id || 'guest';
    setRecentSearches([]);
    localStorage.removeItem(`vride_recent_locations_${uid}`);
  };

  const handleSelect = (label, address, coords, recordRecent = false) => {
    const check = validateLocationAgainstBoundary(`${label || ''} ${address || ''}`, coords, activeBoundary);
    if (!check.allowed) {
      setNotice(check.message || `Our service is not available for "${label}".`);
      return;
    }
    if (recordRecent) {
      addRecentSearch({ id: `rec_${Date.now()}`, title: label, shortLabel: label, address, coords });
    }
    setNotice('');
    updateLocation({ label, address, coords, manual: true });
    onClose?.();
  };

  const openMapForLocation = (label, address, coords, recordRecent = false) => {
    const check = validateLocationAgainstBoundary(`${label || ''} ${address || ''}`, coords, activeBoundary);
    if (!check.allowed) {
      setNotice(check.message || `Our service is not available for "${label}".`);
      return;
    }
    if (recordRecent) {
      addRecentSearch({ id: `rec_${Date.now()}`, title: label, shortLabel: label, address, coords });
    }
    const cleanLabel = label || address;
    const cleanAddr = address || cleanLabel;
    setEditingSavedId(null);
    setAddingNewAddress(false);
    setTrackedLocation({ label: cleanLabel, address: cleanAddr, coords });
    setEditLabel(cleanLabel);
    setEditAddress(cleanAddr);
    setEditingTracked(false);
    setConfirmStep(false);
    setNotice('');
  };

  const proceedToSaveAddressPage = () => {
    if (!trackedLocation) return;
    const finalLabel = (editLabel || trackedLocation.label || '').trim();
    const finalAddress = (editAddress || trackedLocation.address || finalLabel).trim();
    if (!finalAddress) {
      setNotice('Please enter a valid address.');
      return;
    }
    const check = validateLocationAgainstBoundary(`${finalLabel} ${finalAddress}`, trackedLocation.coords, activeBoundary);
    if (!check.allowed) {
      setNotice(check.message || 'Please choose a location within the active service area.');
      return;
    }
    if (!editingSavedId) {
      const existing = Array.isArray(currentUser?.savedAddresses) ? currentUser.savedAddresses : [];
      const hasHome = existing.some((a) => String(a.type || '').trim().toLowerCase() === 'home');
      const hasWork = existing.some((a) => String(a.type || '').trim().toLowerCase() === 'work');
      if (!hasHome) setSaveAsTag('Home');
      else if (!hasWork) setSaveAsTag('Work');
      else setSaveAsTag('Custom');
    }
    setNotice('');
    setConfirmStep(true);
  };

  const runGpsDetection = async () => {
    setDetecting(true);
    setNotice('');

    let browserPermState = 'prompt';
    try {
      if (navigator.permissions?.query) {
        const permStatus = await navigator.permissions.query({ name: 'geolocation' });
        browserPermState = permStatus.state;
      }
    } catch {
      // ignore if permissions API unavailable
    }

    if (browserPermState === 'denied') {
      setDetecting(false);
      setGpsEnabled(false);
      localStorage.setItem('vride_gps_enabled', '0');
      setShowPermissionPrompt(false);
      setNotice('Location is blocked in your browser settings. Click the site settings icon next to the URL, change Location to Allow or Ask, and tap Location OFF again.');
      return;
    }

    const gps = await detectCurrentGpsWithAddress({ strictGps: true });
    setDetecting(false);

    if (!gps || gps.isFallback || !Number.isFinite(gps.lat) || !Number.isFinite(gps.lng)) {
      setGpsEnabled(false);
      localStorage.setItem('vride_gps_enabled', '0');
      setShowPermissionPrompt(false);
      setNotice(gps?.notice || 'Location permission denied or GPS is turned OFF. Please grant location permission or search your city/area below.');
      return;
    }

    setGpsEnabled(true);
    localStorage.setItem('vride_gps_enabled', '1');
    setShowPermissionPrompt(false);

    const label = gps.shortLabel || (gps.area && gps.city ? `${gps.area}, ${gps.city}` : gps.city);
    const check = validateLocationAgainstBoundary(`${label || ''} ${gps.address || ''}`, [gps.lat, gps.lng], activeBoundary);
    if (!check.allowed) {
      setNotice(check.message || `Your current location (${label}) is outside our active service area.`);
      return;
    }

    const fullAddr = gps.address || label;
    setEditingSavedId(null);
    setTrackedLocation({ label, address: fullAddr, coords: [gps.lat, gps.lng] });
    setAddingNewAddress(false);
    setEditLabel(label);
    setEditAddress(fullAddr);
    setEditingTracked(false);
    setConfirmStep(false);
    fetchNearbyPlaces(gps.lat, gps.lng, label).then((places) => setNearbyPlaces(places));
  };

  const handleDetectCurrent = async () => {
    await runGpsDetection();
  };

  const handleSaveConfirmedAddress = async (e) => {
    e.preventDefault();
    if (!trackedLocation) return;
    const rawDigits = String(receiverPhone || '').replace(/\D/g, '');
    if (rawDigits.length < 10) {
      setNotice('Please enter a valid 10-digit phone number.');
      return;
    }
    const cleanPhone = rawDigits.length === 10
      ? `+91 ${rawDigits.slice(0, 5)} ${rawDigits.slice(5)}`
      : rawDigits.length === 12 && rawDigits.startsWith('91')
        ? `+91 ${rawDigits.slice(2, 7)} ${rawDigits.slice(7)}`
        : String(receiverPhone || '').trim();
    const baseLabel = (editLabel || trackedLocation.label || '').trim();
    const baseAddress = (editAddress || trackedLocation.address || baseLabel).trim();
    const prefixParts = [houseNo.trim(), landmark.trim()].filter(Boolean);
    const fullAddress = prefixParts.length > 0 ? `${prefixParts.join(', ')}, ${baseAddress}` : baseAddress;
    const check = validateLocationAgainstBoundary(`${baseLabel} ${fullAddress}`, trackedLocation.coords, activeBoundary);
    if (!check.allowed) {
      setNotice(check.message || 'Please select a location within the active service area.');
      return;
    }

    const finalTagType = saveAsTag === 'Custom' ? (customTagName.trim() || 'Other') : saveAsTag;
    const existing = Array.isArray(currentUser?.savedAddresses) ? currentUser.savedAddresses : [];
    const otherSaved = existing.filter((a) => a.id !== editingSavedId);
    const duplicateTag = otherSaved.some(
      (a) => String(a.type || '').trim().toLowerCase() === finalTagType.trim().toLowerCase()
    );
    if (duplicateTag) {
      setNotice(`"${finalTagType}" is already saved in your addresses. Please choose another label or edit the existing one.`);
      return;
    }

    setSavingAddr(true);
    const addrId = editingSavedId || `addr_${Date.now()}`;
    const newAddr = {
      id: addrId,
      type: finalTagType,
      label: baseLabel || fullAddress,
      address: fullAddress,
      phone: cleanPhone,
      coords: trackedLocation.coords
    };
    const updatedAddresses = editingSavedId
      ? existing.map((a) => (a.id === editingSavedId ? newAddr : a))
      : [newAddr, ...existing.filter((a) => a.address !== fullAddress)];

    if (currentUser?.id) {
      await apiRequest('/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({ savedAddresses: updatedAddresses })
      });
    }
    setCurrentUser((prev) => ({
      ...prev,
      savedAddresses: updatedAddresses
    }));
    setSavingAddr(false);
    setEditingSavedId(null);
    setAddingNewAddress(false);
    setNotice('');
    updateLocation({ label: baseLabel || fullAddress, address: fullAddress, coords: trackedLocation.coords, manual: true });
    onClose?.();
  };

  const handleEditSavedAddress = (addr) => {
    const coords = Array.isArray(addr.coords) && addr.coords.length >= 2 ? addr.coords : selectedCoords;
    const label = addr.label || addr.address?.split(',').slice(-2).join(',').trim() || addr.address;
    setEditingSavedId(addr.id);
    setTrackedLocation({ label, address: addr.address, coords });
    setEditLabel(label);
    setEditAddress(addr.address || '');
    setHouseNo('');
    setLandmark('');
    setReceiverPhone(addr.phone || currentUser?.phone || '');
    if (addr.type === 'Home' || addr.type === 'Work') {
      setSaveAsTag(addr.type);
      setCustomTagName('');
    } else {
      setSaveAsTag('Custom');
      setCustomTagName(addr.type || '');
    }
    setEditingTracked(false);
    setConfirmStep(true);
    setNotice('');
  };

  const handleDeleteSavedAddress = async (addrId) => {
    const existing = Array.isArray(currentUser?.savedAddresses) ? currentUser.savedAddresses : [];
    const updatedAddresses = existing.filter((a) => a.id !== addrId);
    setCurrentUser((prev) => ({
      ...prev,
      savedAddresses: updatedAddresses
    }));
    if (currentUser?.id) {
      await apiRequest('/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({ savedAddresses: updatedAddresses })
      });
    }
  };

  const handleToggleGps = () => {
    if (!gpsEnabled) {
      runGpsDetection();
    } else {
      setGpsEnabled(false);
      localStorage.setItem('vride_gps_enabled', '0');
      setShowPermissionPrompt(false);
      setTrackedLocation(null);
      setAddingNewAddress(false);
      setConfirmStep(false);
      setNotice('Location is OFF. Please grant location permission or search your city/area below.');
    }
  };

  const handleDetectForAddAddress = async () => {
    setDetecting(true);
    setNotice('');
    const gps = await detectCurrentGpsWithAddress({ strictGps: true });
    setDetecting(false);

    if (!gps || gps.isFallback || !Number.isFinite(gps.lat) || !Number.isFinite(gps.lng)) {
      setGpsEnabled(false);
      localStorage.setItem('vride_gps_enabled', '0');
      setTrackedLocation(null);
      setNotice('Please grant location permission or search your city/area below.');
      return;
    }

    setGpsEnabled(true);
    localStorage.setItem('vride_gps_enabled', '1');

    const label = gps.shortLabel || (gps.area && gps.city ? `${gps.area}, ${gps.city}` : gps.city);
    const fullAddr = gps.address || label;
    const check = validateLocationAgainstBoundary(`${label || ''} ${fullAddr || ''}`, [gps.lat, gps.lng], activeBoundary);
    if (!check.allowed) {
      setTrackedLocation(null);
      setNotice(check.message || 'Your current location is outside our active service area. Search your city below.');
      return;
    }

    setTrackedLocation({ label, address: fullAddr, coords: [gps.lat, gps.lng] });
    setEditLabel(label);
    setEditAddress(fullAddr);
    setEditingTracked(false);
  };

  const handleStartAddNewAddress = () => {
    setEditingSavedId(null);
    setTrackedLocation(null);
    setAddSearchQuery('');
    setAddSearchResults([]);
    setEditLabel('');
    setEditAddress('');
    setHouseNo('');
    setLandmark('');
    setReceiverPhone(currentUser?.phone || '');
    setSaveAsTag('Home');
    setCustomTagName('');
    setEditingTracked(false);
    setConfirmStep(false);
    setAddingNewAddress(true);
    setNotice('');

    if (gpsEnabled) {
      handleDetectForAddAddress();
    }
  };

  const regionLabel = formatActiveRegionLabel(activeBoundary);
  const boundaryCities = getActiveBoundaryCities(activeBoundary);

  const savedAddresses = Array.isArray(currentUser?.savedAddresses) ? currentUser.savedAddresses : [];
  const otherSavedAddresses = savedAddresses.filter((a) => a.id !== editingSavedId);
  const isHomeSaved = otherSavedAddresses.some((a) => String(a.type || '').trim().toLowerCase() === 'home');
  const isWorkSaved = otherSavedAddresses.some((a) => String(a.type || '').trim().toLowerCase() === 'work');

  const isSavePage = Boolean(trackedLocation && confirmStep);
  const isMapPage = Boolean(!addingNewAddress && trackedLocation && !confirmStep);

  const headerTitle = isSavePage
    ? 'Save Address Details'
    : isMapPage
      ? 'Confirm Location on Map'
      : title;

  const handleHeaderBack = () => {
    setNotice('');
    if (isSavePage) {
      setConfirmStep(false);
      return;
    }
    if (isMapPage) {
      setTrackedLocation(null);
      return;
    }
    if (addingNewAddress) {
      setAddingNewAddress(false);
      setTrackedLocation(null);
      return;
    }
    onClose?.();
  };

  return (
    <div className="fixed inset-0 z-[1100] bg-white flex flex-col animate-fadeIn">
      {/* Full-frame Swiggy/Zomato-style Top Header */}
      <header className="w-full border-b border-gray-100 bg-white shrink-0">
        <div className="max-w-2xl mx-auto px-4 sm:px-6 py-3.5 flex items-center gap-3">
          {(!required || isSavePage || isMapPage || addingNewAddress) && (
            <button
              type="button"
              onClick={handleHeaderBack}
              aria-label="Back"
              className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-800 shrink-0 cursor-pointer transition"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div className="min-w-0 flex-1">
            <h3 className="font-extrabold text-base sm:text-lg text-gray-900 truncate">{headerTitle}</h3>
            {required && !isSavePage && !isMapPage && (
              <p className="text-[11px] sm:text-xs text-gray-500 mt-0.5">
                Choose GPS or search manually to enable rides, food &amp; parcels.
              </p>
            )}
          </div>
          {!required && (
            <button
              type="button"
              onClick={() => onClose?.()}
              aria-label="Close location screen"
              className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-600 font-bold text-xs shrink-0 cursor-pointer transition"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      <div className="w-full max-w-2xl mx-auto flex-1 flex flex-col overflow-hidden px-4 sm:px-6 py-4">

        {!addingNewAddress && !trackedLocation && !confirmStep && (
          <>
            {/* Live Place Search Box */}
            <div className="relative mt-3 shrink-0">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search area, street, landmark, or city..."
            autoFocus
            className="w-full pl-9 pr-8 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-xs font-bold text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-[#FFD400] focus:bg-white"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Auto-detect Live GPS + ON/OFF Toggle */}
        <div className="mt-2.5 flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDetectCurrent}
            disabled={detecting}
            className="flex-1 text-left px-3 py-2.5 rounded-xl text-xs font-black bg-[#FFF9DB] hover:bg-[#FFF3BF] border border-[#FFD400] text-black flex items-center justify-between transition cursor-pointer disabled:opacity-60"
          >
            <span className="flex items-center gap-2">
              {detecting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-700" />
              ) : (
                <MapPin className="w-3.5 h-3.5 text-red-500" />
              )}
              {detecting ? 'Detecting location...' : 'Use Current Live Location'}
            </span>
            <span className="text-[10px] font-black uppercase text-amber-800">GPS</span>
          </button>

          <button
            type="button"
            onClick={handleToggleGps}
            aria-label="Toggle GPS Location"
            className={`px-3 py-2.5 rounded-xl text-[11px] font-black border transition cursor-pointer shrink-0 ${
              gpsEnabled
                ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                : 'bg-gray-100 border-gray-300 text-gray-600'
            }`}
          >
            {gpsEnabled ? 'Location ON' : 'Location OFF'}
          </button>
        </div>

        {showPermissionPrompt && !gpsEnabled && (
          <div className="mt-2.5 p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-2 shrink-0">
            <p className="text-[11px] font-semibold text-amber-900 flex items-start gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
              <span>Location is turned OFF. Please grant location permission to detect your current GPS location.</span>
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={runGpsDetection}
                disabled={detecting}
                className="flex-1 py-1.5 px-3 rounded-lg bg-[#FFD400] hover:bg-yellow-400 text-black text-[11px] font-black flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {detecting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Navigation className="w-3.5 h-3.5" />}
                <span>{detecting ? 'Requesting permission...' : 'Grant Location Permission'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowPermissionPrompt(false)}
                className="px-2.5 py-1.5 rounded-lg bg-white border border-amber-200 text-[11px] font-bold text-gray-700 hover:bg-gray-50 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
          </>
        )}

        {addingNewAddress && !confirmStep && (
          <div className="mt-2.5 p-3 rounded-xl bg-gray-50 border border-gray-200 space-y-2.5 overflow-y-auto flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-gray-800 flex items-center gap-1.5">
                <Plus className="w-3.5 h-3.5 text-amber-600" /> Add New Address
              </span>
              <button
                type="button"
                onClick={() => {
                  setAddingNewAddress(false);
                  setTrackedLocation(null);
                  setAddSearchQuery('');
                  setAddSearchResults([]);
                  setNotice('');
                }}
                className="px-2 py-1 rounded-lg bg-white border border-gray-200 text-[10px] font-bold text-gray-600 hover:bg-gray-100 cursor-pointer"
              >
                Back
              </button>
            </div>

            {(!gpsEnabled || (!trackedLocation && !detecting)) && (
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
                <p className="text-[11px] font-semibold text-amber-900 flex items-start gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                  <span>
                    {gpsEnabled
                      ? 'Please grant location permission to auto-detect, or search your city/area below.'
                      : 'Location is OFF. Please grant location permission or search your city/area below.'}
                  </span>
                </p>
                <button
                  type="button"
                  onClick={handleDetectForAddAddress}
                  disabled={detecting}
                  className="w-full py-1.5 px-3 rounded-lg bg-[#FFD400] hover:bg-yellow-400 text-black text-[11px] font-black flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {detecting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Navigation className="w-3.5 h-3.5" />}
                  <span>{detecting ? 'Detecting location...' : 'Grant Location Permission'}</span>
                </button>
              </div>
            )}

            {/* Search Bar inside Add New Address */}
            <div className="relative">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={addSearchQuery}
                onChange={(e) => setAddSearchQuery(e.target.value)}
                placeholder="Search your city, area, building, or street..."
                className="w-full pl-9 pr-8 py-2 rounded-xl border border-gray-200 bg-white text-xs font-bold text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-[#FFD400]"
              />
              {addSearchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setAddSearchQuery('');
                    setAddSearchResults([]);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {addSearchQuery.trim().length >= 2 && (
              <div className="max-h-44 overflow-y-auto rounded-xl border border-gray-200 bg-white divide-y divide-gray-100">
                {addSearching ? (
                  <div className="py-4 text-center text-xs font-semibold text-gray-500 flex items-center justify-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-gray-400" />
                    Searching cities &amp; places...
                  </div>
                ) : addSearchResults.length === 0 ? (
                  <div className="py-4 text-center text-xs font-semibold text-gray-500">
                    No places found for &ldquo;{addSearchQuery}&rdquo;.
                  </div>
                ) : (
                  addSearchResults.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        const label = item.shortLabel || item.title;
                        setTrackedLocation({ label, address: item.address, coords: item.coords });
                        setEditLabel(label);
                        setEditAddress(item.address);
                        setAddSearchQuery('');
                        setAddSearchResults([]);
                        setEditingTracked(false);
                        setNotice('');
                      }}
                      className="w-full text-left px-3 py-2 hover:bg-yellow-50 transition flex items-start gap-2 cursor-pointer"
                    >
                      <MapPin className="w-3.5 h-3.5 text-[#D97706] shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-gray-900 truncate">{item.title}</p>
                        <p className="text-[10px] text-gray-500 truncate">{item.address}</p>
                      </div>
                    </button>
                  ))
                )}
              </div>
            )}

            {!trackedLocation && addSearchQuery.trim().length < 2 && (
              <div className="space-y-1">
                <p className="px-1 text-[10px] font-extrabold uppercase tracking-wider text-gray-400">
                  Select Your City
                </p>
                <div className="max-h-44 overflow-y-auto rounded-xl border border-gray-200 bg-white divide-y divide-gray-100">
                  {boundaryCities.map((city) => (
                    <button
                      key={city.label}
                      type="button"
                      onClick={() => {
                        setTrackedLocation({ label: city.label, address: city.address, coords: city.coords });
                        setEditLabel(city.label);
                        setEditAddress(city.address);
                        setEditingTracked(true);
                        setNotice('');
                      }}
                      className="w-full text-left px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-yellow-50 flex items-center gap-2 cursor-pointer"
                    >
                      <Navigation className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                      <span>{city.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {trackedLocation && (
              <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 flex items-center gap-1">
                    <MapPin className="w-3 h-3" /> Selected Pin
                  </span>
                  <button
                    type="button"
                    onClick={() => setEditingTracked((prev) => !prev)}
                    className="px-2 py-1 rounded-lg bg-white border border-emerald-200 text-[10px] font-black text-gray-800 hover:bg-gray-50 flex items-center gap-1 cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>{editingTracked ? 'Done Editing' : 'Edit'}</span>
                  </button>
                </div>

                <div className="rounded-xl overflow-hidden border border-emerald-200">
                  <MapComponent
                    height="200px"
                    showRoute={false}
                    animated={false}
                    interactive={true}
                    pickupCoords={trackedLocation.coords}
                    pickupName={editLabel || trackedLocation.label}
                    onSelectLocation={(placeName, newCoords) => {
                      const shortName = String(placeName || '').split(',').slice(0, 2).join(', ').trim() || placeName;
                      if (Array.isArray(newCoords) && newCoords.length >= 2) {
                        setTrackedLocation({ label: shortName, address: placeName, coords: newCoords });
                      }
                      setEditLabel(shortName);
                      setEditAddress(placeName);
                    }}
                  />
                </div>

                {editingTracked ? (
                  <div className="space-y-1.5">
                    <input
                      type="text"
                      value={editLabel}
                      onChange={(e) => setEditLabel(e.target.value)}
                      placeholder="Area / City label"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-white text-xs font-bold text-gray-900 focus:outline-none focus:border-[#FFD400]"
                    />
                    <input
                      type="text"
                      value={editAddress}
                      onChange={(e) => setEditAddress(e.target.value)}
                      placeholder="House/Flat No., Street, Landmark, City"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-white text-[11px] font-medium text-gray-800 focus:outline-none focus:border-[#FFD400]"
                    />
                  </div>
                ) : (
                  <div>
                    <p className="text-xs font-black text-gray-900">{editLabel || trackedLocation.label}</p>
                    <p className="text-[11px] text-gray-600 leading-snug mt-0.5">{editAddress || trackedLocation.address}</p>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    const finalLabel = (editLabel || trackedLocation.label || '').trim();
                    const finalAddress = (editAddress || trackedLocation.address || finalLabel).trim();
                    if (!finalAddress) {
                      setNotice('Please enter a valid address.');
                      return;
                    }
                    const check = validateLocationAgainstBoundary(`${finalLabel} ${finalAddress}`, trackedLocation.coords, activeBoundary);
                    if (!check.allowed) {
                      setNotice(check.message || 'Please choose a location within the active service area.');
                      return;
                    }
                    setNotice('');
                    setConfirmStep(true);
                  }}
                  className="w-full py-2 rounded-xl bg-[#FFD400] hover:bg-yellow-400 text-black font-black text-xs flex items-center justify-center gap-1.5 shadow-xs cursor-pointer transition"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Confirm Location</span>
                </button>
              </div>
            )}
          </div>
        )}

        {!addingNewAddress && trackedLocation && !confirmStep && (
          <div className="flex-1 flex flex-col gap-3 min-h-0">
            <div className="flex-1 min-h-[300px] rounded-2xl overflow-hidden border border-gray-200 shadow-xs">
              <MapComponent
                height="100%"
                showRoute={false}
                animated={false}
                interactive={true}
                pickupCoords={trackedLocation.coords}
                pickupName={editLabel || trackedLocation.label}
                onSelectLocation={(placeName, newCoords) => {
                  const shortName = String(placeName || '').split(',').slice(0, 2).join(', ').trim() || placeName;
                  if (Array.isArray(newCoords) && newCoords.length >= 2) {
                    setTrackedLocation({ label: shortName, address: placeName, coords: newCoords });
                  }
                  setEditLabel(shortName);
                  setEditAddress(placeName);
                }}
              />
            </div>

            <div className="p-4 rounded-2xl bg-white border border-gray-200 shadow-sm space-y-3 shrink-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 flex items-center gap-1">
                  <Navigation className="w-3 h-3" /> Selected Location
                </span>
                <button
                  type="button"
                  onClick={() => setEditingTracked((prev) => !prev)}
                  className="px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-gray-200 text-[11px] font-black text-gray-800 flex items-center gap-1 cursor-pointer"
                >
                  <Edit3 className="w-3 h-3" />
                  <span>{editingTracked ? 'Done Editing' : 'Edit'}</span>
                </button>
              </div>

              {editingTracked ? (
                <div className="space-y-2">
                  <input
                    type="text"
                    value={editLabel}
                    onChange={(e) => setEditLabel(e.target.value)}
                    placeholder="Area / City label"
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 text-xs font-bold text-gray-900 focus:outline-none focus:border-[#FFD400] focus:bg-white"
                  />
                  <input
                    type="text"
                    value={editAddress}
                    onChange={(e) => setEditAddress(e.target.value)}
                    placeholder="House/Flat No., Street, Landmark, City"
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 text-xs font-medium text-gray-800 focus:outline-none focus:border-[#FFD400] focus:bg-white"
                  />
                </div>
              ) : (
                <div>
                  <p className="text-sm font-black text-gray-900">{editLabel || trackedLocation.label}</p>
                  <p className="text-xs text-gray-600 leading-snug mt-0.5">{editAddress || trackedLocation.address}</p>
                </div>
              )}

              <button
                type="button"
                onClick={proceedToSaveAddressPage}
                className="w-full py-3 rounded-xl bg-[#FFD400] hover:bg-yellow-400 text-black font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-sm cursor-pointer transition"
              >
                <Check className="w-4 h-4" />
                <span>Confirm Location</span>
              </button>
            </div>
          </div>
        )}

        {trackedLocation && confirmStep && (
          <form onSubmit={handleSaveConfirmedAddress} className="flex-1 overflow-y-auto space-y-4 pr-0.5">
            <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] font-black uppercase text-emerald-700">Confirmed Location</p>
                <p className="text-sm font-black text-gray-900 truncate">{editLabel || trackedLocation.label}</p>
                <p className="text-xs text-gray-600 leading-snug">{editAddress || trackedLocation.address}</p>
              </div>
              <button
                type="button"
                onClick={() => setConfirmStep(false)}
                className="text-xs font-black text-amber-700 hover:underline shrink-0 cursor-pointer"
              >
                Change
              </button>
            </div>

            <div>
              <label className="text-[10px] font-bold uppercase text-gray-500 block mb-1">
                Plot / House / Flat No.
              </label>
              <input
                type="text"
                value={houseNo}
                onChange={(e) => setHouseNo(e.target.value)}
                placeholder="e.g. Plot 12, Flat 204, Floor 2"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white text-xs font-semibold text-gray-900 focus:outline-none focus:border-[#FFD400]"
              />
            </div>

            <div>
              <label className="text-[10px] font-bold uppercase text-gray-500 block mb-1">
                Landmark / Delivery Note (Optional)
              </label>
              <input
                type="text"
                value={landmark}
                onChange={(e) => setLandmark(e.target.value)}
                placeholder="e.g. Near Bus Stand, Call on arrival"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white text-xs font-semibold text-gray-900 focus:outline-none focus:border-[#FFD400]"
              />
            </div>

            <div>
              <label className="text-[10px] font-bold uppercase text-gray-500 block mb-1">
                Receiver Phone Number
              </label>
              <div className="relative">
                <Phone className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  required
                  value={receiverPhone}
                  onChange={(e) => setReceiverPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white text-xs font-semibold text-gray-900 focus:outline-none focus:border-[#FFD400]"
                />
              </div>
            </div>

            <div>
              <label className="text-[10px] font-bold uppercase text-gray-500 block mb-1.5">
                Save As
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'Home', icon: Home, disabled: isHomeSaved },
                  { id: 'Work', icon: Briefcase, disabled: isWorkSaved },
                  { id: 'Custom', icon: Bookmark, disabled: false }
                ].map((tag) => {
                  const Icon = tag.icon;
                  const active = saveAsTag === tag.id;
                  return (
                    <button
                      key={tag.id}
                      type="button"
                      disabled={tag.disabled}
                      onClick={() => !tag.disabled && setSaveAsTag(tag.id)}
                      title={tag.disabled ? `${tag.id} is already saved` : `Save as ${tag.id}`}
                      className={`py-2 px-2 rounded-xl text-xs font-black flex items-center justify-center gap-1 border transition ${
                        tag.disabled
                          ? 'bg-gray-100 border-gray-200 text-gray-400 cursor-not-allowed'
                          : active
                            ? 'bg-[#FFD400] border-[#FFD400] text-black cursor-pointer'
                            : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-100 cursor-pointer'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{tag.disabled ? `${tag.id} (Saved)` : tag.id}</span>
                    </button>
                  );
                })}
              </div>
              {saveAsTag === 'Custom' && (
                <input
                  type="text"
                  value={customTagName}
                  onChange={(e) => setCustomTagName(e.target.value)}
                  placeholder="Enter custom name (e.g. Hostel, Office, Parents)"
                  className="mt-2 w-full px-3.5 py-2.5 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white text-xs font-semibold text-gray-900 focus:outline-none focus:border-[#FFD400]"
                />
              )}
            </div>

            <div className="space-y-2 pt-1">
              <button
                type="submit"
                disabled={savingAddr}
                className="w-full py-3 rounded-xl bg-[#FFD400] hover:bg-yellow-400 text-black font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-60 transition"
              >
                <Check className="w-4 h-4" />
                <span>
                  {savingAddr
                    ? 'Saving Address...'
                    : `Save as ${saveAsTag === 'Custom' ? (customTagName.trim() || 'Custom') : saveAsTag} & Continue`}
                </span>
              </button>

              {!editingSavedId && (
                <button
                  type="button"
                  onClick={() => {
                    const baseLabel = (editLabel || trackedLocation.label || '').trim();
                    const baseAddress = (editAddress || trackedLocation.address || baseLabel).trim();
                    const prefixParts = [houseNo.trim(), landmark.trim()].filter(Boolean);
                    const fullAddress = prefixParts.length > 0 ? `${prefixParts.join(', ')}, ${baseAddress}` : baseAddress;
                    handleSelect(baseLabel || fullAddress, fullAddress, trackedLocation.coords, true);
                  }}
                  className="w-full py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold text-xs cursor-pointer transition"
                >
                  Use Location Without Saving
                </button>
              )}
            </div>
          </form>
        )}

        {notice && (
          <div className="mt-2 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-medium text-amber-900 flex items-start gap-2 shrink-0">
            <AlertCircle className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
            <span>{notice}</span>
          </div>
        )}

        {/* Search Results OR Saved / Popular Locations */}
        {!addingNewAddress && !trackedLocation && !confirmStep && (
        <div className="mt-3 space-y-1.5 overflow-y-auto flex-1 pr-0.5">
          {query.trim().length >= 2 ? (
            searching ? (
              <div className="py-6 text-center text-xs font-semibold text-gray-500 flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-gray-400" />
                Searching places...
              </div>
            ) : results.length === 0 ? (
              <div className="py-6 text-center text-xs font-semibold text-gray-500">
                No matching locations found for &ldquo;{query}&rdquo;.
              </div>
            ) : (
              results.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openMapForLocation(item.shortLabel || item.title, item.address, item.coords, true)}
                  className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-yellow-50 transition flex items-start gap-2.5 cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5 text-[#D97706] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-gray-900 truncate">{item.title}</p>
                    <p className="text-[10px] text-gray-500 truncate">{item.address}</p>
                  </div>
                </button>
              ))
            )
          ) : (
            <>
              <div className="pb-2">
                <div className="flex items-center justify-between px-1 pb-1">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-gray-400">
                    Saved Addresses
                  </p>
                  <button
                    type="button"
                    onClick={handleStartAddNewAddress}
                    className="inline-flex items-center gap-1 text-[11px] font-black text-amber-700 hover:text-black cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add New Address</span>
                  </button>
                </div>

                {savedAddresses.length === 0 ? (
                  <p className="px-3 py-2 text-[11px] text-gray-400 font-medium">
                    No saved addresses yet. Click &ldquo;+ Add New Address&rdquo; above.
                  </p>
                ) : (
                  savedAddresses.map((addr) => {
                    const label = addr.label || addr.address?.split(',').slice(-2).join(',').trim() || addr.address;
                    return (
                      <div
                        key={addr.id}
                        className="w-full px-3 py-2 rounded-xl hover:bg-gray-50 flex items-start justify-between gap-2 transition"
                      >
                        <button
                          type="button"
                          onClick={() => handleSelect(label, addr.address, addr.coords)}
                          className="flex-1 text-left flex items-start gap-2.5 min-w-0 cursor-pointer"
                        >
                          <Bookmark className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[10px] font-black uppercase text-blue-700">{addr.type}</span>
                              {addr.phone && <span className="text-[10px] text-gray-400 font-semibold">· {addr.phone}</span>}
                            </div>
                            <p className="text-xs font-semibold text-gray-800 truncate">{addr.address}</p>
                          </div>
                        </button>
                        <div className="flex items-center gap-1 shrink-0 pt-0.5">
                          <button
                            type="button"
                            onClick={() => handleEditSavedAddress(addr)}
                            aria-label="Edit saved address"
                            className="p-1.5 rounded-lg bg-gray-100 hover:bg-yellow-100 text-gray-700 cursor-pointer"
                            title="Edit address"
                          >
                            <Edit3 className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSavedAddress(addr.id)}
                            aria-label="Delete saved address"
                            className="p-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 cursor-pointer"
                            title="Delete address"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {recentSearches.length > 0 && (
                <div className="pb-2">
                  <div className="flex items-center justify-between px-1 pt-1 pb-1">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-gray-400">
                      Recently Searched
                    </p>
                    <button
                      type="button"
                      onClick={clearRecentSearches}
                      className="text-[10px] font-bold text-gray-400 hover:text-gray-700 cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                  {recentSearches.map((rec) => (
                    <button
                      key={rec.id || rec.address}
                      type="button"
                      onClick={() => openMapForLocation(rec.shortLabel || rec.title, rec.address, rec.coords, true)}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-yellow-50 transition flex items-start gap-2.5 cursor-pointer"
                    >
                      <Clock className="w-3.5 h-3.5 text-gray-400 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-gray-900 truncate">{rec.title || rec.shortLabel}</p>
                        <p className="text-[10px] text-gray-500 truncate">{rec.address}</p>
                      </div>
                    </button>
                  ))}
                </div>
              )}

            </>
          )}
        </div>
        )}
      </div>
    </div>
  );
};

export default LocationPickerModal;
