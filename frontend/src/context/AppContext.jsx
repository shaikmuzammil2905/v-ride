import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { DEFAULT_HYDERABAD_DATA, apiRequest, authApiRequest } from '../services/api';
import { getSocket, joinSocketRoom } from '../services/socket';
import { translate } from '../utils/i18n';
import { playNotificationChime } from '../utils/soundAlerts';

const AppContext = createContext();

export const AppProvider = ({ children }) => {
  // App view toggle: 'customer' | 'partner' | 'admin' | 'website'
  const [currentPortal, setCurrentPortal] = useState('customer');
  // Mobile frame simulator mode for Customer App: true (phone mockup) | false (full responsive)
  const [isPhoneFrame, setIsPhoneFrame] = useState(true);
  const [appLanguage, setAppLanguageState] = useState(() => localStorage.getItem('vride_pref_lang') || 'English');
  const setAppLanguage = useCallback((lang) => {
    setAppLanguageState(lang);
    localStorage.setItem('vride_pref_lang', lang);
  }, []);
  const t = useCallback((key, fallback = '') => translate(appLanguage, key, fallback), [appLanguage]);

  // Unified Auth Session State
  const [authToken, setAuthToken] = useState(() => localStorage.getItem('vride_auth_token') || null);
  const [authUser, setAuthUser] = useState(() => {
    try {
      const saved = localStorage.getItem('vride_auth_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [authLoading, setAuthLoading] = useState(() => Boolean(localStorage.getItem('vride_auth_token')));

  const clearLegacyRoleKeys = () => {
    ['customer', 'admin', 'rider', 'vendor', 'partner', 'support'].forEach((r) => {
      localStorage.removeItem(`vride_auth_${r}`);
    });
    localStorage.removeItem('vride_partner_session');
  };

  const loginWithSession = useCallback((token, user) => {
    clearLegacyRoleKeys();
    localStorage.setItem('vride_auth_token', token);
    localStorage.setItem('vride_auth_user', JSON.stringify(user));
    localStorage.setItem(`vride_auth_${user.role}`, 'true');
    if (user.role === 'rider' || user.role === 'vendor') {
      localStorage.setItem('vride_partner_session', JSON.stringify({ role: user.role, token, user }));
    }
    setAuthToken(token);
    setAuthUser(user);

    if (user.role === 'customer') {
      setCurrentUser({
        ...user,
        savedAddresses: Array.isArray(user.savedAddresses) ? user.savedAddresses : []
      });
    } else if (user.role === 'rider') {
      setCurrentPartner((prev) => ({ ...prev, ...user }));
    }
  }, []);

  const logoutSession = useCallback(async () => {
    try {
      await authApiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // ignore network errors on logout
    }
    clearLegacyRoleKeys();
    localStorage.removeItem('vride_auth_token');
    localStorage.removeItem('vride_auth_user');
    localStorage.removeItem('vride_user');
    localStorage.removeItem('vride_active_food_order');
    localStorage.removeItem('vride_location_confirmed');
    localStorage.removeItem('vride_location_manual');
    localStorage.removeItem('vride_selected_location');
    localStorage.removeItem('vride_selected_address');
    localStorage.removeItem('vride_selected_coords');
    setAuthToken(null);
    setAuthUser(null);
    setActiveFoodOrder(null);
    setActiveRide(null);
    setActiveParcel(null);
    setCartItems([]);
    setLocationConfirmed(false);
    setSelectedLocationState('Select Location');
    localStorage.removeItem('vride_location_confirmed');
  }, []);

  useEffect(() => {
    let active = true;
    const verifyExistingSession = async () => {
      const token = localStorage.getItem('vride_auth_token');
      if (!token) {
        if (active) setAuthLoading(false);
        return;
      }
      const res = await authApiRequest('/auth/me', { method: 'GET' });
      if (!active) return;
      if (res?.success && res.user) {
        setAuthUser(res.user);
        localStorage.setItem('vride_auth_user', JSON.stringify(res.user));
        if (res.user.role === 'customer') {
          setCurrentUser({
            ...res.user,
            savedAddresses: Array.isArray(res.user.savedAddresses) ? res.user.savedAddresses : []
          });
        }
      } else if (res?.status === 401) {
        clearLegacyRoleKeys();
        localStorage.removeItem('vride_auth_token');
        localStorage.removeItem('vride_auth_user');
        setAuthToken(null);
        setAuthUser(null);
      }
      setAuthLoading(false);
    };
    verifyExistingSession();
    return () => { active = false; };
  }, []);

  // User state
  const [currentUser, setCurrentUser] = useState(() => {
    const saved = localStorage.getItem('vride_user');
    return saved ? JSON.parse(saved) : DEFAULT_HYDERABAD_DATA.user;
  });

  // Partner state
  const [currentPartner, setCurrentPartner] = useState(() => {
    const saved = localStorage.getItem('vride_partner');
    return saved ? JSON.parse(saved) : DEFAULT_HYDERABAD_DATA.partner;
  });

  // Customer selected location (persisted across page refreshes; cleared on logout)
  const [locationConfirmed, setLocationConfirmed] = useState(() => {
    const savedLoc = localStorage.getItem('vride_selected_location');
    return (
      localStorage.getItem('vride_location_confirmed') === '1' &&
      Boolean(savedLoc && savedLoc !== 'Select Location')
    );
  });
  const [selectedLocation, setSelectedLocationState] = useState(() => {
    return localStorage.getItem('vride_selected_location') || 'Select Location';
  });
  const [selectedAddress, setSelectedAddressState] = useState(() => {
    return localStorage.getItem('vride_selected_address') || localStorage.getItem('vride_selected_location') || '';
  });
  const [selectedCoords, setSelectedCoordsState] = useState(() => {
    try {
      const raw = localStorage.getItem('vride_selected_coords');
      const parsed = raw ? JSON.parse(raw) : null;
      return Array.isArray(parsed) && parsed.length >= 2 ? parsed : [17.4483, 78.3915];
    } catch {
      return [17.4483, 78.3915];
    }
  });

  const updateLocation = useCallback(({ label, address, coords, manual = true }) => {
    const cleanLabel = (label || address || '').trim();
    if (cleanLabel) {
      setSelectedLocationState(cleanLabel);
      localStorage.setItem('vride_selected_location', cleanLabel);
    }
    const cleanAddress = (address || label || '').trim();
    if (cleanAddress) {
      setSelectedAddressState(cleanAddress);
      localStorage.setItem('vride_selected_address', cleanAddress);
    }
    if (Array.isArray(coords) && coords.length >= 2 && Number.isFinite(coords[0]) && Number.isFinite(coords[1])) {
      setSelectedCoordsState(coords);
      localStorage.setItem('vride_selected_coords', JSON.stringify(coords));
    }
    if (manual) {
      localStorage.setItem('vride_location_manual', '1');
      localStorage.setItem('vride_location_confirmed', '1');
      setLocationConfirmed(true);
    }
  }, []);

  const setSelectedLocation = useCallback(
    (loc) => {
      updateLocation({ label: loc, address: loc, manual: true });
    },
    [updateLocation]
  );

  // Customer Active Booking / Order states
  const [activeRide, setActiveRide] = useState(null);
  const [activeParcel, setActiveParcel] = useState(null);
  const [activePickDrop, setActivePickDrop] = useState(null);
  const [activeFoodOrder, setActiveFoodOrder] = useState(() => {
    const saved = localStorage.getItem('vride_active_food_order');
    return saved ? JSON.parse(saved) : null;
  });

  const [activeBoundary, setActiveBoundary] = useState({
    id: 'bnd_default',
    name: 'Telangana & Andhra Pradesh',
    mode: 'multiple_states',
    states: ['Telangana', 'Andhra Pradesh'],
    cities: [],
    enabled: true,
    isActive: true
  });

  const refreshActiveBoundary = useCallback(async () => {
    const res = await apiRequest('/boundaries/active');
    if (res?.success && res.data) {
      setActiveBoundary(res.data);
    }
  }, []);

  useEffect(() => {
    refreshActiveBoundary();
    const socket = getSocket();
    if (!socket) return;
    const onBoundaryUpdate = (bnd) => {
      if (bnd && bnd.mode) setActiveBoundary(bnd);
    };
    socket.on('boundary:updated', onBoundaryUpdate);
    return () => {
      socket.off('boundary:updated', onBoundaryUpdate);
    };
  }, [refreshActiveBoundary]);

  // Real-time Socket.io sync for Customer active ride/order status & rider GPS
  useEffect(() => {
    if (authUser?.role !== 'customer') return;
    const socket = getSocket();
    if (!socket) return;
    joinSocketRoom({ role: 'customer', userId: authUser?.id || currentUser?.id });

    const onJobStatus = (payload) => {
      if (!payload) return;
      if (payload.jobType === 'ride') {
        setActiveRide((prev) =>
          prev && prev.id === payload.jobId
            ? {
              ...prev,
              status: payload.status,
              ...(payload.rider
                ? {
                  partnerName: payload.rider.name || prev.partnerName,
                  partnerPhone: payload.rider.phone || prev.partnerPhone,
                  vehicleModel: payload.rider.vehicleModel || prev.vehicleModel,
                  partnerRating: payload.rider.rating || prev.partnerRating
                }
                : {})
            }
            : prev
        );
      } else if (payload.jobType === 'parcel') {
        setActiveParcel((prev) => (prev && prev.id === payload.jobId ? { ...prev, status: payload.status } : prev));
      }
    };

    const onOrderStatus = (payload) => {
      if (!payload) return;
      setActiveFoodOrder((prev) =>
        prev && (prev.id === payload.orderId || prev.id?.toUpperCase() === payload.orderId?.toUpperCase())
          ? { ...prev, status: payload.status }
          : prev
      );
    };

    const onRiderLocation = (loc) => {
      if (!loc?.lat || !loc?.lng) return;
      setCurrentPartner((prev) => ({
        ...prev,
        location: { ...prev.location, lat: loc.lat, lng: loc.lng, address: loc.address || prev.location?.address }
      }));
    };

    const onNewNotification = (notif) => {
      if (!notif?.id) return;
      setNotifications((prev) => {
        if (prev.some((n) => n.id === notif.id)) return prev;
        playNotificationChime('customer_update');
        return [{
          id: notif.id,
          title: notif.title,
          desc: notif.desc || notif.message || '',
          message: notif.message || notif.desc || '',
          time: notif.time || 'Just now',
          read: false
        }, ...prev];
      });
    };

    socket.on('job:status_update', onJobStatus);
    socket.on('order:status_update', onOrderStatus);
    socket.on('rider:location_update', onRiderLocation);
    socket.on('notification:new', onNewNotification);

    return () => {
      socket.off('job:status_update', onJobStatus);
      socket.off('order:status_update', onOrderStatus);
      socket.off('rider:location_update', onRiderLocation);
      socket.off('notification:new', onNewNotification);
    };
  }, [authUser?.role, authUser?.id, currentUser?.id]);

  // Food Cart (starts empty; single-restaurant scoped)
  const [cartItems, setCartItems] = useState([]);

  // Notifications (loaded from backend + updated in real-time via Socket.io)
  const [notifications, setNotifications] = useState([]);

  useEffect(() => {
    let mounted = true;
    const loadNotifications = async () => {
      try {
        const uid = authUser?.id || currentUser?.id || '';
        const res = await apiRequest(uid ? `/cms/notifications?userId=${encodeURIComponent(uid)}` : '/cms/notifications');
        if (mounted && res?.success && Array.isArray(res.notifications)) {
          const readIds = new Set(JSON.parse(localStorage.getItem('vride_read_notif_ids') || '[]'));
          setNotifications(res.notifications.map((n) => ({
            id: n.id,
            title: n.title,
            desc: n.message || '',
            message: n.message || '',
            time: n.created_at ? new Date(n.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Recent',
            read: readIds.has(n.id)
          })));
        }
      } catch { }
    };
    loadNotifications();
    return () => { mounted = false; };
  }, [authUser?.id]);

  useEffect(() => {
    const readIds = notifications.filter((n) => n.read).map((n) => n.id);
    if (readIds.length > 0) {
      localStorage.setItem('vride_read_notif_ids', JSON.stringify(readIds.slice(0, 100)));
    }
  }, [notifications]);

  // Save changes to localStorage
  useEffect(() => {
    localStorage.setItem('vride_user', JSON.stringify(currentUser));
  }, [currentUser]);

  useEffect(() => {
    localStorage.setItem('vride_partner', JSON.stringify(currentPartner));
  }, [currentPartner]);

  useEffect(() => {
    const doneStatuses = ['delivered', 'completed', 'cancelled'];
    if (activeFoodOrder && !doneStatuses.includes(String(activeFoodOrder.status || '').toLowerCase())) {
      localStorage.setItem('vride_active_food_order', JSON.stringify(activeFoodOrder));
    } else {
      localStorage.removeItem('vride_active_food_order');
    }
  }, [activeFoodOrder]);

  // Cart calculations
  const cartSubtotal = cartItems.reduce((acc, item) => acc + (Number(item.price || 0) * Number(item.quantity || 1)), 0);
  const cartCount = cartItems.reduce((acc, item) => acc + Number(item.quantity || 1), 0);
  const cartRestaurantId = cartItems[0]?.restaurantId || null;
  const cartRestaurantName = cartItems[0]?.restaurantName || '';

  const addToCart = (item, restaurantId = 'rest_paradise', restaurantName = '') => {
    setCartItems(prev => {
      if (prev.length > 0 && prev[0].restaurantId && prev[0].restaurantId !== restaurantId) {
        return [{ ...item, quantity: 1, restaurantId, restaurantName }];
      }
      const existing = prev.find(i => i.id === item.id);
      if (existing) {
        return prev.map(i => i.id === item.id ? { ...i, quantity: i.quantity + 1 } : i);
      }
      return [...prev, { ...item, quantity: 1, restaurantId, restaurantName }];
    });
  };

  const removeFromCart = (itemId) => {
    setCartItems(prev => {
      const existing = prev.find(i => i.id === itemId);
      if (existing && existing.quantity > 1) {
        return prev.map(i => i.id === itemId ? { ...i, quantity: i.quantity - 1 } : i);
      }
      return prev.filter(i => i.id !== itemId);
    });
  };

  const clearCart = () => setCartItems([]);

  // Wallet operations
  const addMoneyToWallet = (amount) => {
    const updated = {
      ...currentUser,
      walletBalance: (currentUser.walletBalance || 0) + Number(amount)
    };
    setCurrentUser(updated);
  };

  const deductFromWallet = (amount) => {
    const amt = Number(amount);
    if (amt > 0 && (currentUser.walletBalance || 0) >= amt) {
      setCurrentUser(prev => ({ ...prev, walletBalance: prev.walletBalance - amt }));
      return true;
    }
    return false;
  };

  return (
    <AppContext.Provider
      value={{
        currentPortal,
        setCurrentPortal,
        isPhoneFrame,
        setIsPhoneFrame,
        authToken,
        authUser,
        authLoading,
        loginWithSession,
        logoutSession,
        currentUser,
        setCurrentUser,
        currentPartner,
        setCurrentPartner,
        selectedLocation,
        setSelectedLocation,
        selectedAddress,
        selectedCoords,
        locationConfirmed,
        activeBoundary,
        setActiveBoundary,
        refreshActiveBoundary,
        updateLocation,
        activeRide,
        setActiveRide,
        activeParcel,
        setActiveParcel,
        activePickDrop,
        setActivePickDrop,
        activeFoodOrder,
        setActiveFoodOrder,
        cartItems,
        setCartItems,
        cartSubtotal,
        cartCount,
        cartRestaurantId,
        cartRestaurantName,
        addToCart,
        removeFromCart,
        clearCart,
        notifications,
        setNotifications,
        addMoneyToWallet,
        deductFromWallet,
        appLanguage,
        setAppLanguage,
        t
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => useContext(AppContext);
