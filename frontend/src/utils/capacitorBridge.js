import { Capacitor } from '@capacitor/core';

export const isNativeApp = () => Capacitor.isNativePlatform();

/**
 * Initialize native Android/iOS bridge listeners (StatusBar + Hardware Back Button).
 * No-op on regular web browsers.
 */
export async function initCapacitorBridge({ navigate, getPathname, appMode = 'web' }) {
  if (!isNativeApp()) return () => {};

  const cleanups = [];

  try {
    const { StatusBar, Style } = await import('@capacitor/status-bar');
    await StatusBar.setOverlaysWebView({ overlay: false });
    await StatusBar.setStyle({ style: Style.Dark });
    await StatusBar.setBackgroundColor({ color: '#10151F' });
  } catch {
    // StatusBar plugin unavailable or unsupported on current platform
  }

  try {
    const { App } = await import('@capacitor/app');
    const rootPaths =
      appMode === 'partner'
        ? ['/partner', '/login/partner', '/rider', '/vendor', '/application-status']
        : ['/', '/customer', '/login/customer', '/login'];

    const listener = await App.addListener('backButton', ({ canGoBack }) => {
      const backEvent = new CustomEvent('vride:hardware-back', { cancelable: true });
      window.dispatchEvent(backEvent);
      if (backEvent.defaultPrevented) {
        return;
      }

      const currentPath = getPathname();
      const isRoot = rootPaths.includes(currentPath);
      if (!isRoot && canGoBack) {
        navigate(-1);
      } else {
        App.exitApp();
      }
    });
    cleanups.push(() => listener.remove());
  } catch {
    // App plugin unavailable
  }

  return () => {
    cleanups.forEach((fn) => {
      try {
        fn();
      } catch {
        // ignore cleanup error
      }
    });
  };
}

/**
 * Request permission and fetch high-accuracy GPS coordinates via @capacitor/geolocation.
 * Returns { coords: { lat, lng } | null, error: string }.
 */
export async function getNativeGpsCoordinates() {
  if (!isNativeApp()) {
    return { coords: null, error: '' };
  }

  try {
    const { Geolocation } = await import('@capacitor/geolocation');
    let perm = await Geolocation.checkPermissions();
    if (perm.location !== 'granted' && perm.coarseLocation !== 'granted') {
      perm = await Geolocation.requestPermissions();
    }

    if (perm.location !== 'granted' && perm.coarseLocation !== 'granted') {
      return {
        coords: null,
        error: 'Location permission is denied. Please enable Location in Android App Settings, or search your area manually below.'
      };
    }

    const pos = await Geolocation.getCurrentPosition({
      enableHighAccuracy: true,
      timeout: 12000,
      maximumAge: 0
    });

    return {
      coords: {
        lat: Number(pos.coords.latitude.toFixed(5)),
        lng: Number(pos.coords.longitude.toFixed(5))
      },
      error: ''
    };
  } catch {
    return {
      coords: null,
      error: 'Device GPS / Location is turned OFF or unavailable. Please turn ON location services and retry.'
    };
  }
}
