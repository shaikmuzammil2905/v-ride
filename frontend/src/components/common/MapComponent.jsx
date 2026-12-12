import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Navigation, Plus, Minus, Crosshair, Maximize2, Minimize2 } from 'lucide-react';
import { calcDistanceKm, reverseGeocodeCoords } from '../../services/api';

const getVehicleEmoji = (vt = 'bike') => {
  const clean = String(vt).toLowerCase();
  return clean === 'auto' ? '🛺' : clean === 'car' || clean === 'cab' ? '🚗' : '🛵';
};

const createLeafletDotIcon = (isSinglePin, isDrop = false) =>
  L.divIcon({
    className: '',
    html: isDrop
      ? '<div style="width:16px;height:16px;border-radius:9999px;background:#ef4444;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.35);"></div>'
      : isSinglePin
        ? '<div style="width:22px;height:22px;border-radius:9999px;background:#2563eb;border:3px solid #fff;box-shadow:0 0 0 8px rgba(37,99,235,0.25);"></div>'
        : '<div style="width:16px;height:16px;border-radius:9999px;background:#10b981;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.35);"></div>',
    iconSize: isSinglePin && !isDrop ? [22, 22] : [16, 16],
    iconAnchor: isSinglePin && !isDrop ? [11, 11] : [8, 8]
  });

const createLeafletVehicleIcon = (vt) =>
  L.divIcon({
    className: '',
    html: `<div style="width:32px;height:32px;border-radius:9999px;background:#FFD600;border:2px solid #000;display:flex;align-items:center;justify-content:center;box-shadow:0 4px 10px rgba(0,0,0,0.3);font-size:15px;">${getVehicleEmoji(vt)}</div>`,
    iconSize: [32, 32],
    iconAnchor: [16, 16]
  });

export const MapComponent = ({
  pickupCoords = [17.4948, 78.3578], // [lat, lng]
  dropCoords = [17.4842, 78.3986],   // [lat, lng]
  pickupName = 'Miyapur, Hyderabad',
  dropName = 'Kukatpally, Hyderabad',
  vehicleType = 'bike',
  riderCoords = null,
  routeLabel = 'Live Route',
  startPinLabel = 'Pickup',
  endPinLabel = 'Drop',
  showStartNavigation = false,
  animated = true,
  interactive = false,
  showRoute = true,
  fleetMarkers = [],
  onSelectLocation,
  height = '230px'
}) => {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const pickupMarkerRef = useRef(null);
  const dropMarkerRef = useRef(null);
  const riderMarkerRef = useRef(null);
  const routeLayerRef = useRef(null);
  const fleetMarkerRefs = useRef([]);
  const myLocationMarkerRef = useRef(null);
  const watchIdRef = useRef(null);
  const routePointsRef = useRef([]); // [[lat, lng], ...]
  const routeAbortRef = useRef(null);
  const geoAbortRef = useRef(null);
  const interactiveRef = useRef(interactive);
  const showRouteRef = useRef(showRoute);
  const onSelectLocationRef = useRef(onSelectLocation);
  const latestCoordsRef = useRef({
    pickupLatLng: [Number(pickupCoords[0]), Number(pickupCoords[1])],
    dropLatLng: [Number(dropCoords[0]), Number(dropCoords[1])]
  });

  const [routeInfo, setRouteInfo] = useState({ distanceKm: '5.4', durationMin: '12' });
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isTrackingSelf, setIsTrackingSelf] = useState(false);
  const [myLiveCoords, setMyLiveCoords] = useState(null);
  const [selectedLabel, setSelectedLabel] = useState(pickupName);

  const pLatLng = [Number(pickupCoords[0]), Number(pickupCoords[1])];
  const dLatLng = [Number(dropCoords[0]), Number(dropCoords[1])];

  interactiveRef.current = interactive;
  showRouteRef.current = showRoute;
  onSelectLocationRef.current = onSelectLocation;
  latestCoordsRef.current = { pickupLatLng: pLatLng, dropLatLng: dLatLng };

  const fetchRoutePoints = async (pickup, drop) => {
    routeAbortRef.current?.abort();
    const controller = new AbortController();
    routeAbortRef.current = controller;

    let latLngPath = [pickup, drop];
    const fallbackKm = calcDistanceKm(pickup, drop);
    let distKm = fallbackKm.toFixed(1);
    let durMin = Math.max(3, Math.round(fallbackKm * 3)).toString();

    try {
      const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${pickup[1]},${pickup[0]};${drop[1]},${drop[0]}?overview=full&geometries=geojson`;
      const res = await fetch(osrmUrl, { signal: controller.signal });
      if (res.ok) {
        const data = await res.json();
        const route = data?.routes?.[0];
        if (route?.geometry?.coordinates?.length > 1) {
          latLngPath = route.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
          distKm = (route.distance / 1000).toFixed(1);
          durMin = Math.max(1, Math.round(route.duration / 60)).toString();
        }
      }
    } catch (err) {
      if (err?.name === 'AbortError') return null;
    }

    if (controller.signal.aborted) return null;
    setRouteInfo({ distanceKm: distKm, durationMin: durMin });
    routePointsRef.current = latLngPath;
    return latLngPath;
  };

  const resolveAndEmitLocation = async (lat, lng) => {
    geoAbortRef.current?.abort();
    const ctrl = new AbortController();
    geoAbortRef.current = ctrl;
    try {
      const resolved = await reverseGeocodeCoords(lat, lng);
      if (ctrl.signal.aborted) return;
      const placeName = resolved?.address || resolved?.shortLabel || `${lat.toFixed(5)}, ${lng.toFixed(5)}, Hyderabad`;
      setSelectedLabel(placeName);
      onSelectLocationRef.current?.(placeName, [lat, lng]);
    } catch {
      if (ctrl.signal.aborted) return;
      const fallback = `${lat.toFixed(5)}, ${lng.toFixed(5)}, Hyderabad`;
      setSelectedLabel(fallback);
      onSelectLocationRef.current?.(fallback, [lat, lng]);
    }
  };

  const handleMapSelect = (lat, lng) => {
    if (!interactiveRef.current) return;
    if (!showRouteRef.current && pickupMarkerRef.current) {
      pickupMarkerRef.current.setLatLng([lat, lng]);
    } else if (dropMarkerRef.current) {
      dropMarkerRef.current.setLatLng([lat, lng]);
    }
    resolveAndEmitLocation(lat, lng);
  };

  // Initialize fresh Leaflet + OpenStreetMap instance once
  useEffect(() => {
    if (!mapContainerRef.current) return;
    let cancelled = false;

    const { pickupLatLng: initP, dropLatLng: initD } = latestCoordsRef.current;
    const isSinglePinMode = !showRoute && !(Array.isArray(fleetMarkers) && fleetMarkers.length > 0);

    const map = L.map(mapContainerRef.current, {
      center: isSinglePinMode ? initP : [(initP[0] + initD[0]) / 2, (initP[1] + initD[1]) / 2],
      zoom: isSinglePinMode ? 17 : 12,
      zoomControl: false,
      attributionControl: false
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19
    }).addTo(map);

    mapRef.current = map;

    const pickupMarker = L.marker(initP, {
      icon: createLeafletDotIcon(isSinglePinMode, false),
      draggable: Boolean(interactive && isSinglePinMode),
      opacity: showRoute || interactive ? 1 : 0
    })
      .bindPopup(isSinglePinMode ? pickupName : `Pickup: ${pickupName}`)
      .addTo(map);

    if (interactive && isSinglePinMode) {
      pickupMarker.on('dragend', () => {
        const pos = pickupMarker.getLatLng();
        resolveAndEmitLocation(pos.lat, pos.lng);
      });
    }
    pickupMarkerRef.current = pickupMarker;

    if (!isSinglePinMode) {
      dropMarkerRef.current = L.marker(initD, {
        icon: createLeafletDotIcon(false, true),
        draggable: Boolean(interactive),
        opacity: showRoute ? 1 : 0
      }).bindPopup(`${endPinLabel}: ${dropName}`);

      if (showRoute) {
        dropMarkerRef.current
          .bindTooltip(endPinLabel, { permanent: true, direction: 'top', offset: [0, -8], className: 'font-bold text-[10px]' })
          .addTo(map);
        pickupMarker.bindTooltip(startPinLabel, { permanent: true, direction: 'top', offset: [0, -8], className: 'font-bold text-[10px]' });
      }

      if (interactive) {
        dropMarkerRef.current.addTo(map);
        dropMarkerRef.current.on('dragend', () => {
          const pos = dropMarkerRef.current.getLatLng();
          resolveAndEmitLocation(pos.lat, pos.lng);
        });
      }

      riderMarkerRef.current = L.marker(initP, {
        icon: createLeafletVehicleIcon(vehicleType),
        opacity: showRoute || (Array.isArray(riderCoords) && riderCoords.length >= 2) ? 1 : 0
      }).addTo(map);
    }

    map.on('click', (e) => handleMapSelect(e.latlng.lat, e.latlng.lng));

    if (showRoute) {
      fetchRoutePoints(initP, initD).then((path) => {
        if (!path || cancelled || mapRef.current !== map) return;
        routeLayerRef.current = L.polyline(path, {
          color: '#111111',
          weight: 4.5,
          opacity: 0.9
        }).addTo(map);
        map.fitBounds(L.latLngBounds(path), { padding: [36, 36], maxZoom: 15 });
      });
    }

    return () => {
      cancelled = true;
      routeAbortRef.current?.abort();
      geoAbortRef.current?.abort();
      fleetMarkerRefs.current.forEach((m) => m.remove());
      fleetMarkerRefs.current = [];
      map.remove();
      pickupMarkerRef.current = null;
      dropMarkerRef.current = null;
      riderMarkerRef.current = null;
      routeLayerRef.current = null;
      mapRef.current = null;
    };
  }, []);

  // Update markers & route cleanly without recreating map
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const hasFleet = Array.isArray(fleetMarkers) && fleetMarkers.length > 0;
    const isSinglePinMode = !showRoute && !hasFleet;

    if (!interactive) {
      setSelectedLabel(
        hasFleet && fleetMarkers.length === 1 && fleetMarkers[0].address
          ? fleetMarkers[0].address
          : pickupName
      );
    }

    if (pickupMarkerRef.current) {
      pickupMarkerRef.current.setLatLng(pLatLng);
      pickupMarkerRef.current.setOpacity(showRoute || interactive ? 1 : 0);
      pickupMarkerRef.current.setTooltipContent?.(startPinLabel);
    }
    if (dropMarkerRef.current) {
      dropMarkerRef.current.setLatLng(dLatLng);
      dropMarkerRef.current.setOpacity(showRoute ? 1 : 0);
      if (showRoute) {
        if (!map.hasLayer(dropMarkerRef.current)) dropMarkerRef.current.addTo(map);
        if (!dropMarkerRef.current.getTooltip()) {
          dropMarkerRef.current.bindTooltip(endPinLabel, { permanent: true, direction: 'top', offset: [0, -8], className: 'font-bold text-[10px]' });
        } else {
          dropMarkerRef.current.setTooltipContent?.(endPinLabel);
        }
      } else {
        dropMarkerRef.current.unbindTooltip?.();
        if (!interactive && map.hasLayer(dropMarkerRef.current)) {
          map.removeLayer(dropMarkerRef.current);
        }
      }
    }
    const hasLiveRider = Array.isArray(riderCoords) && riderCoords.length >= 2 && Number.isFinite(Number(riderCoords[0])) && Number.isFinite(Number(riderCoords[1]));
    if (riderMarkerRef.current) {
      riderMarkerRef.current.setLatLng(hasLiveRider ? [Number(riderCoords[0]), Number(riderCoords[1])] : pLatLng);
      riderMarkerRef.current.setIcon(createLeafletVehicleIcon(vehicleType));
      riderMarkerRef.current.setOpacity((showRoute || hasLiveRider) && !hasFleet ? 1 : 0);
    }

    if (isSinglePinMode) {
      if (routeLayerRef.current) {
        routeLayerRef.current.remove();
        routeLayerRef.current = null;
      }
      routePointsRef.current = [];
      map.setView(pLatLng, Math.max(map.getZoom() || 17, 16), { animate: true });
    } else if (showRoute) {
      fetchRoutePoints(pLatLng, dLatLng).then((path) => {
        if (!path || mapRef.current !== map) return;
        if (routeLayerRef.current) {
          routeLayerRef.current.setLatLngs(path);
        } else {
          routeLayerRef.current = L.polyline(path, {
            color: '#111111',
            weight: 4.5,
            opacity: 0.9
          }).addTo(map);
        }
        map.fitBounds(L.latLngBounds(path), { padding: [36, 36], maxZoom: 15 });
      });
    }
  }, [pLatLng[0], pLatLng[1], dLatLng[0], dLatLng[1], pickupName, dropName, vehicleType, interactive, showRoute]);

  // Render live fleet markers (Admin Live Operations map)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    fleetMarkerRefs.current.forEach((m) => m.remove());
    fleetMarkerRefs.current = [];

    const hasFleet = Array.isArray(fleetMarkers) && fleetMarkers.length > 0;
    if (!hasFleet) return;

    const pts = [];
    fleetMarkers.forEach((f) => {
      const lat = Number(f.lat);
      const lng = Number(f.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
      const vt = String(f.vehicleType || 'bike').toLowerCase();
      const marker = L.marker([lat, lng], { icon: createLeafletVehicleIcon(vt) })
        .bindPopup(`${f.name || 'Rider'} (${f.id || ''}) · ${vt.toUpperCase()} · ONLINE`)
        .addTo(map);
      if (f.name) {
        marker.bindTooltip(f.name, {
          permanent: fleetMarkers.length <= 4,
          direction: 'top',
          offset: [0, -16],
          className: 'font-bold text-[10px]'
        });
      }
      fleetMarkerRefs.current.push(marker);
      pts.push([lat, lng]);
    });
    if (pts.length > 0) {
      map.fitBounds(L.latLngBounds(pts), { padding: [60, 60], maxZoom: 13 });
    }
  }, [fleetMarkers]);

  // Animate rider along fetched route coordinates only when live GPS riderCoords is not provided
  useEffect(() => {
    const hasLiveRider = Array.isArray(riderCoords) && riderCoords.length >= 2 && Number.isFinite(Number(riderCoords[0])) && Number.isFinite(Number(riderCoords[1]));
    if (hasLiveRider && riderMarkerRef.current) {
      riderMarkerRef.current.setLatLng([Number(riderCoords[0]), Number(riderCoords[1])]);
      return;
    }
    if (!animated) return;
    let step = 0;
    const interval = setInterval(() => {
      const pts = routePointsRef.current;
      if (pts && pts.length > 1 && riderMarkerRef.current) {
        step = (step + 1) % pts.length;
        riderMarkerRef.current.setLatLng(pts[step]);
      }
    }, 350);
    return () => clearInterval(interval);
  }, [animated, riderCoords?.[0], riderCoords?.[1]]);

  const handleZoomIn = () => mapRef.current?.zoomIn();
  const handleZoomOut = () => mapRef.current?.zoomOut();

  const handleRecenter = () => {
    const map = mapRef.current;
    if (!map) return;
    const isSinglePinMode = !showRoute && !(Array.isArray(fleetMarkers) && fleetMarkers.length > 0);
    const center = isSinglePinMode
      ? pLatLng
      : [(pLatLng[0] + dLatLng[0]) / 2, (pLatLng[1] + dLatLng[1]) / 2];
    map.setView(center, isSinglePinMode ? 17 : 12, { animate: true });
  };

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const t = setTimeout(() => {
      map.invalidateSize();
    }, 80);
    return () => clearTimeout(t);
  }, [isFullscreen]);

  useEffect(() => {
    const map = mapRef.current;
    if (!isTrackingSelf) {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      if (myLocationMarkerRef.current) {
        myLocationMarkerRef.current.remove();
        myLocationMarkerRef.current = null;
      }
      return;
    }

    const updateMyPin = (lat, lng) => {
      setMyLiveCoords([lat, lng]);
      if (!mapRef.current) return;
      if (!myLocationMarkerRef.current) {
        myLocationMarkerRef.current = L.marker([lat, lng], {
          icon: createLeafletDotIcon(true, false),
          zIndexOffset: 1000
        })
          .bindPopup('Your Live Location')
          .addTo(mapRef.current);
      } else {
        myLocationMarkerRef.current.setLatLng([lat, lng]);
      }
      mapRef.current.setView([lat, lng], Math.max(mapRef.current.getZoom() || 15, 16), { animate: true });
    };

    const fallback = Array.isArray(riderCoords) && riderCoords.length >= 2 ? riderCoords : pLatLng;
    updateMyPin(Number(fallback[0]), Number(fallback[1]));

    if (navigator.geolocation) {
      watchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => updateMyPin(pos.coords.latitude, pos.coords.longitude),
        () => { },
        { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
      );
    }

    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      if (myLocationMarkerRef.current) {
        myLocationMarkerRef.current.remove();
        myLocationMarkerRef.current = null;
      }
    };
  }, [isTrackingSelf]);

  const handleToggleStartTracking = () => {
    if (!isFullscreen) setIsFullscreen(true);
    setIsTrackingSelf((v) => !v);
  };

  return (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-[1200] w-screen h-[100dvh] bg-[#e8f1f5] select-none'
          : 'relative w-full rounded-2xl overflow-hidden bg-[#e8f1f5] border border-gray-200 shadow-inner select-none'
      }
      style={isFullscreen ? undefined : { height }}
    >
      <div ref={mapContainerRef} className="w-full h-full" />

      {/* Fullscreen & Start Live Track Toggles */}
      {showRoute && !interactive && (
        <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 z-[400]">
          <button
            type="button"
            onClick={() => setIsFullscreen((v) => !v)}
            className="bg-white/95 backdrop-blur-sm px-2.5 py-1.5 rounded-full shadow-md border border-gray-200 flex items-center gap-1.5 text-[11px] font-black text-gray-800 hover:bg-gray-100 cursor-pointer"
            title={isFullscreen ? 'Exit Full Map' : 'Full Page Map'}
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span>{isFullscreen ? 'Exit' : 'Full Map'}</span>
          </button>
          {showStartNavigation && (
            <button
              type="button"
              onClick={handleToggleStartTracking}
              className={`px-2.5 py-1.5 rounded-full shadow-md flex items-center gap-1 text-[11px] font-black cursor-pointer ${isTrackingSelf ? 'bg-blue-600 text-white' : 'bg-[#FFD600] text-black'
                }`}
              title="Start Live GPS Tracking"
            >
              <Navigation className="w-3 h-3" />
              <span>{isTrackingSelf ? 'Tracking ●' : 'Start'}</span>
            </button>
          )}
        </div>
      )}

      {/* Fullscreen Bottom Navigation HUD */}
      {isFullscreen && showRoute && (
        <div className="absolute bottom-4 left-4 right-14 sm:max-w-md bg-white/95 backdrop-blur-md p-3.5 rounded-2xl shadow-2xl border border-gray-200 z-[400] space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <div className="min-w-0">
              <span className="text-[10px] font-black uppercase text-emerald-700 block">
                {isTrackingSelf ? '● Live GPS Tracking Active' : routeLabel}
              </span>
              <p className="font-black text-gray-900 truncate">{dropName || 'Destination'}</p>
              {myLiveCoords && isTrackingSelf && (
                <p className="text-[10px] text-gray-500 font-mono">
                  GPS: {myLiveCoords[0].toFixed(5)}, {myLiveCoords[1].toFixed(5)}
                </p>
              )}
            </div>
            <span className="px-2.5 py-1 rounded-full bg-gray-100 text-gray-900 font-black text-[11px] shrink-0 whitespace-nowrap">
              {routeInfo.distanceKm} km · {routeInfo.durationMin} min
            </span>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setIsTrackingSelf((v) => !v)}
              className={`flex-1 py-2 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer ${isTrackingSelf ? 'bg-blue-600 text-white' : 'bg-[#FFD600] text-black'
                }`}
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>{isTrackingSelf ? 'Stop Live Track' : 'Start Live Track'}</span>
            </button>
            <a
              href={`https://www.google.com/maps/dir/?api=1&destination=${dLatLng[0]},${dLatLng[1]}`}
              target="_blank"
              rel="noreferrer"
              className="px-3.5 py-2 rounded-xl bg-black text-white font-black text-xs flex items-center justify-center gap-1 shrink-0"
            >
              <span>Google Maps ↗</span>
            </a>
          </div>
        </div>
      )}

      {/* Floating GPS details badge */}
      {!isFullscreen && (
        <div className="absolute bottom-2.5 left-2.5 max-w-[75%] bg-white/95 backdrop-blur-sm px-2.5 py-1 rounded-full shadow-md border border-gray-100 flex items-center gap-1.5 text-[11px] font-bold text-gray-800 z-[400] pointer-events-none truncate">
          <Navigation className="w-3 h-3 text-blue-500 fill-blue-500 shrink-0" />
          <span className="truncate">
            {Array.isArray(fleetMarkers) && fleetMarkers.length > 0
              ? fleetMarkers.length === 1 && fleetMarkers[0].statusLabel
                ? fleetMarkers[0].statusLabel
                : `${fleetMarkers.length} Online Riders Live`
              : showRoute
                ? `${routeLabel} · ${Number(routeInfo.distanceKm) < 1 ? `${Math.max(10, Math.round(Number(routeInfo.distanceKm) * 1000))} m` : `${routeInfo.distanceKm} km`} (${routeInfo.durationMin} min)`
                : 'Live GPS Location'}
          </span>
        </div>
      )}

      {interactive && (
        <div className="absolute bottom-2.5 left-2.5 bg-white/95 backdrop-blur-sm px-2.5 py-1 rounded-full shadow-sm border border-gray-100 text-[10px] font-bold text-gray-700 z-[400] pointer-events-none">
          Tap map or drag pin for exact spot
        </div>
      )}

      {/* Interactive Mobile Map Controls (Zoom +, Zoom -, Recenter) */}
      <div className="absolute bottom-2.5 right-2.5 flex flex-col gap-1.5 z-[400]">
        <button
          type="button"
          onClick={handleRecenter}
          className="w-7 h-7 rounded-lg bg-white/95 shadow-md border border-gray-200 flex items-center justify-center text-gray-700 hover:bg-gray-100 active:scale-90 transition"
          title="Recenter GPS"
        >
          <Crosshair className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={handleZoomIn}
          className="w-7 h-7 rounded-lg bg-white/95 shadow-md border border-gray-200 flex items-center justify-center text-gray-700 hover:bg-gray-100 active:scale-90 transition font-black text-xs"
          title="Zoom In"
        >
          <Plus className="w-3.5 h-3.5 stroke-[3]" />
        </button>
        <button
          type="button"
          onClick={handleZoomOut}
          className="w-7 h-7 rounded-lg bg-white/95 shadow-md border border-gray-200 flex items-center justify-center text-gray-700 hover:bg-gray-100 active:scale-90 transition font-black text-xs"
          title="Zoom Out"
        >
          <Minus className="w-3.5 h-3.5 stroke-[3]" />
        </button>
      </div>
    </div>
  );
};

export default MapComponent;
