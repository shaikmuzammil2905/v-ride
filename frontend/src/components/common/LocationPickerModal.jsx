import React, { useEffect, useState } from 'react';
import { MapPin, Navigation, Search, X, Loader2, Bookmark, AlertCircle } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { detectCurrentGpsWithAddress, searchMapboxPlaces } from '../../services/api';

const POPULAR_AREAS = [
  { label: 'Madhapur, Hyderabad', address: 'Madhapur, Hyderabad, Telangana', coords: [17.4483, 78.3915] },
  { label: 'Hitec City, Hyderabad', address: 'Hitec City, Hyderabad, Telangana', coords: [17.4435, 78.3772] },
  { label: 'Gachibowli, Hyderabad', address: 'Gachibowli, Hyderabad, Telangana', coords: [17.4401, 78.3489] },
  { label: 'Kukatpally, Hyderabad', address: 'Kukatpally, Hyderabad, Telangana', coords: [17.4842, 78.3986] },
  { label: 'Miyapur, Hyderabad', address: 'Miyapur, Hyderabad, Telangana', coords: [17.4948, 78.3578] },
  { label: 'Jubilee Hills, Hyderabad', address: 'Jubilee Hills, Hyderabad, Telangana', coords: [17.4319, 78.4073] },
  { label: 'Banjara Hills, Hyderabad', address: 'Banjara Hills, Hyderabad, Telangana', coords: [17.4156, 78.4347] },
  { label: 'Ameerpet, Hyderabad', address: 'Ameerpet, Hyderabad, Telangana', coords: [17.4375, 78.4482] },
];

/**
 * Shared live location selector (GPS + IP fallback + Mapbox/Nominatim search + saved hubs).
 * Updates global AppContext location and coordinates across Home, Rides, Food, and Parcel.
 */
export const LocationPickerModal = ({ isOpen, onClose, title = 'Select Location' }) => {
  const { currentUser, selectedLocation, selectedCoords, updateLocation } = useApp();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [detecting, setDetecting] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!isOpen) {
      setQuery('');
      setResults([]);
      setNotice('');
      return;
    }
  }, [isOpen]);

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

  if (!isOpen) return null;

  const handleSelect = (label, address, coords) => {
    updateLocation({ label, address, coords, manual: true });
    onClose();
  };

  const handleDetectCurrent = async () => {
    setDetecting(true);
    setNotice('');
    const gps = await detectCurrentGpsWithAddress();
    setDetecting(false);

    if (gps.isFallback) {
      setNotice(gps.notice || 'Could not detect exact location automatically. Please search your area below.');
      return;
    }

    const label = gps.shortLabel || (gps.area && gps.city ? `${gps.area}, ${gps.city}` : gps.city);
    updateLocation({
      label,
      address: gps.address || label,
      coords: [gps.lat, gps.lng],
      manual: true,
    });

    if (gps.source === 'ip' && gps.notice) {
      setNotice(`Detected via network (${label}). For street-level precision, search your street below.`);
      return;
    }
    onClose();
  };

  const savedAddresses = Array.isArray(currentUser?.savedAddresses) ? currentUser.savedAddresses : [];

  return (
    <div
      className="fixed inset-0 z-[1100] bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="bg-white w-full max-w-sm rounded-t-3xl sm:rounded-2xl p-5 shadow-2xl animate-slideUp max-h-[85dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3 border-b border-gray-100 shrink-0">
          <h3 className="font-extrabold text-base text-gray-900">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close location modal"
            className="w-7 h-7 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-600 font-bold text-xs cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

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

        {/* Auto-detect Live GPS / Network Location Button */}
        <button
          type="button"
          onClick={handleDetectCurrent}
          disabled={detecting}
          className="mt-2.5 w-full text-left px-3 py-2.5 rounded-xl text-xs font-black bg-[#FFF9DB] hover:bg-[#FFF3BF] border border-[#FFD400] text-black flex items-center justify-between transition shrink-0 cursor-pointer disabled:opacity-60"
        >
          <span className="flex items-center gap-2">
            {detecting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-700" />
            ) : (
              <MapPin className="w-3.5 h-3.5 text-red-500" />
            )}
            {detecting ? 'Detecting your location...' : 'Use Current Live Location'}
          </span>
          <span className="text-[10px] font-black uppercase text-amber-800">GPS</span>
        </button>

        {notice && (
          <div className="mt-2 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-medium text-amber-900 flex items-start gap-2 shrink-0">
            <AlertCircle className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
            <span>{notice}</span>
          </div>
        )}

        {/* Search Results OR Saved / Popular Locations */}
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
                  onClick={() => handleSelect(item.shortLabel || item.title, item.address, item.coords)}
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
              {savedAddresses.length > 0 && (
                <div className="pb-2">
                  <p className="px-1 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-gray-400">
                    Saved Addresses
                  </p>
                  {savedAddresses.map((addr) => {
                    const label = addr.address?.split(',').slice(-2).join(',').trim() || addr.address;
                    return (
                      <button
                        key={addr.id}
                        type="button"
                        onClick={() => handleSelect(label, addr.address, addr.coords)}
                        className="w-full text-left px-3 py-2 rounded-xl hover:bg-gray-50 flex items-start gap-2.5 transition cursor-pointer"
                      >
                        <Bookmark className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <span className="text-[10px] font-black uppercase text-blue-700">{addr.type}</span>
                          <p className="text-xs font-semibold text-gray-800 truncate">{addr.address}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              <p className="px-1 pt-1 text-[10px] font-extrabold uppercase tracking-wider text-gray-400">
                Popular Areas
              </p>
              {POPULAR_AREAS.map((area) => {
                const isSelected = selectedLocation === area.label;
                return (
                  <button
                    key={area.label}
                    type="button"
                    onClick={() => handleSelect(area.label, area.address, area.coords)}
                    className={`w-full text-left px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between transition cursor-pointer ${
                      isSelected ? 'bg-yellow-50 text-black border border-yellow-300' : 'hover:bg-gray-50 text-gray-700'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Navigation className="w-3.5 h-3.5 text-gray-400" />
                      {area.label}
                    </span>
                    {isSelected && <span className="text-xs text-yellow-600 font-bold">✓</span>}
                  </button>
                );
              })}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default LocationPickerModal;
