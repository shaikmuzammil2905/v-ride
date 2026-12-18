import React, { useState, useEffect } from 'react';
import {
  Home, Bike, UtensilsCrossed, Package, User
} from 'lucide-react';
import { useApp } from '../../context/AppContext';

import SplashScreen from '../common/SplashScreen';
import { LocationPickerModal } from '../common/LocationPickerModal';
import CustomerHome from './CustomerHome';
import RideBooking from './RideBooking';
import ParcelBooking from './ParcelBooking';
import FoodOrdering from './FoodOrdering';
import RestaurantDetail from './RestaurantDetail';
import TrackOrder from './TrackOrder';
import OrdersHistory from './OrdersHistory';
import SupportScreen from './SupportScreen';
import ProfileScreen from './ProfileScreen';
import WalletScreen from './WalletScreen';
import NotificationsScreen from './NotificationsScreen';

export const CustomerApp = () => {
  // Splash Screen State
  const [showSplash, setShowSplash] = useState(true);

  // Current screen state: 'home' | 'ride' | 'parcel' | 'food' | 'restaurant' | 'track' | 'orders' | 'support' | 'profile'
  const { cartRestaurantId, locationConfirmed, setActiveRide, setActiveParcel, setActiveFoodOrder, t } = useApp();
  const [currentScreen, setCurrentScreen] = useState('home');
  const [selectedRestaurantId, setSelectedRestaurantId] = useState('rest_paradise');
  const [openCartOnEnter, setOpenCartOnEnter] = useState(false);
  const [rebookRoute, setRebookRoute] = useState(null);

  useEffect(() => {
    const onHwBack = (e) => {
      if (currentScreen !== 'home') {
        e.preventDefault();
        setCurrentScreen(currentScreen === 'restaurant' ? 'food' : 'home');
      }
    };
    window.addEventListener('vride:hardware-back', onHwBack);
    return () => window.removeEventListener('vride:hardware-back', onHwBack);
  }, [currentScreen]);

  // Bottom Navigation tabs strictly per instructions:
  // 1. Home
  // 2. Rides
  // 3. Food
  // 4. Parcel
  // 5. Profile
  // (Wallet and Pick & Drop permanently removed)
  const bottomTabs = [
    { id: 'home', label: t('nav_home', 'Home'), icon: Home, targetScreen: 'home' },
    { id: 'rides', label: t('nav_rides', 'Rides'), icon: Bike, targetScreen: 'ride' },
    { id: 'food', label: t('nav_food', 'Food'), icon: UtensilsCrossed, targetScreen: 'food' },
    { id: 'parcel', label: t('nav_parcel', 'Parcel'), icon: Package, targetScreen: 'parcel' },
    { id: 'profile', label: t('nav_profile', 'Profile'), icon: User, targetScreen: 'profile' }
  ];

  const isTabActive = (tabId) => {
    switch (tabId) {
      case 'home':
        return currentScreen === 'home';
      case 'rides':
        return currentScreen === 'ride' || currentScreen === 'rides';
      case 'food':
        return currentScreen === 'food' || currentScreen === 'restaurant';
      case 'parcel':
        return currentScreen === 'parcel';
      case 'profile':
        return currentScreen === 'profile' || currentScreen === 'orders' || currentScreen === 'support';
      default:
        return false;
    }
  };

  const handleTabClick = (tab) => {
    setCurrentScreen(tab.targetScreen);
  };

  const renderScreen = () => {
    switch (currentScreen) {
      case 'home':
        return (
          <CustomerHome
            onNavigate={setCurrentScreen}
            onSelectRestaurant={(id) => {
              setSelectedRestaurantId(id);
              setOpenCartOnEnter(false);
              setCurrentScreen('restaurant');
            }}
            onRebookRide={(ride) => {
              setRebookRoute(ride);
              setCurrentScreen('ride');
            }}
          />
        );
      case 'ride':
      case 'rides':
        return (
          <RideBooking
            onNavigate={setCurrentScreen}
            onBack={() => setCurrentScreen('home')}
            rebookRoute={rebookRoute}
            onClearRebook={() => setRebookRoute(null)}
          />
        );
      case 'parcel':
        return <ParcelBooking onNavigate={setCurrentScreen} onBack={() => setCurrentScreen('home')} />;
      case 'food':
        return (
          <FoodOrdering
            onNavigate={setCurrentScreen}
            onBack={() => setCurrentScreen('home')}
            onSelectRestaurant={(id) => {
              setSelectedRestaurantId(id);
              setOpenCartOnEnter(false);
              setCurrentScreen('restaurant');
            }}
            onOpenCart={() => {
              setSelectedRestaurantId(cartRestaurantId || 'rest_paradise');
              setOpenCartOnEnter(true);
              setCurrentScreen('restaurant');
            }}
          />
        );
      case 'restaurant':
        return (
          <RestaurantDetail
            restaurantId={selectedRestaurantId}
            autoOpenCart={openCartOnEnter}
            onClearAutoOpenCart={() => setOpenCartOnEnter(false)}
            onBack={() => setCurrentScreen('food')}
            onNavigateToTrack={() => setCurrentScreen('track')}
          />
        );
      case 'track':
        return (
          <TrackOrder
            onBack={() => setCurrentScreen('home')}
            onNavigateHome={() => setCurrentScreen('home')}
          />
        );
      case 'orders':
      case 'orders_rides':
        return (
          <OrdersHistory
            initialFilter={currentScreen === 'orders_rides' ? 'ride' : 'all'}
            onTrackFood={() => setCurrentScreen('track')}
            onTrackOrder={(service, order) => {
              if (service === 'food') {
                if (order?.raw) {
                  setActiveFoodOrder({
                    ...order.raw,
                    id: order.id,
                    restaurantName: order.raw.restaurant_name || order.title,
                    status: order.status,
                    total: order.amount
                  });
                }
                setCurrentScreen('track');
              } else if (service === 'ride') {
                if (order?.raw) setActiveRide(order.raw);
                setCurrentScreen('ride');
              } else if (service === 'parcel') {
                if (order?.raw) setActiveParcel(order.raw);
                setCurrentScreen('parcel');
              } else {
                setCurrentScreen('orders');
              }
            }}
            onNavigate={setCurrentScreen}
          />
        );
      case 'support':
        return <SupportScreen onBack={() => setCurrentScreen('home')} />;
      case 'wallet':
        return <WalletScreen onBack={() => setCurrentScreen('home')} />;
      case 'notifications':
        return <NotificationsScreen onBack={() => setCurrentScreen('home')} onNavigate={setCurrentScreen} />;
      case 'profile':
        return <ProfileScreen onNavigate={setCurrentScreen} />;
      default:
        return <CustomerHome onNavigate={setCurrentScreen} />;
    }
  };

  return (
    <>
      {/* Animated Splash Screen on App Launch */}
      {showSplash && <SplashScreen onFinish={() => setShowSplash(false)} />}

      {/* First-time Location Gate (GPS or Manual) */}
      {!showSplash && !locationConfirmed && (
        <LocationPickerModal
          isOpen={true}
          required={true}
          title="Set Your Location to Continue"
          onClose={() => { }}
        />
      )}

      {/* Standalone Native Mobile Container */}
      <div className={`w-full h-[100dvh] bg-[#f8f9fa] flex flex-col items-center justify-start relative overflow-hidden ${!locationConfirmed ? 'pointer-events-none select-none' : ''}`}>
        <div className="w-full max-w-md h-[100dvh] bg-white flex flex-col relative shadow-md overflow-hidden">
          {/* Scrollable Screen Content with bottom clearance for fixed navigation */}
          <main className="flex-1 overflow-y-auto no-scrollbar relative pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))]">
            {renderScreen()}
          </main>

          {/* PERMANENTLY FIXED BOTTOM NAVIGATION BAR */}
          <nav
            aria-label="Bottom Navigation"
            className="bottom-navigation max-w-md mx-auto bg-[#0a0d14]/95 backdrop-blur-xl border-t border-white/10 px-3 pt-1.5 pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))] flex items-center justify-around shadow-[0_-8px_24px_rgba(0,0,0,0.4)]"
          >
            {bottomTabs.map(tab => {
              const Icon = tab.icon;
              const active = isTabActive(tab.id);
              return (
                <button
                  key={tab.id}
                  onClick={() => handleTabClick(tab)}
                  className={`flex flex-col items-center justify-center transition-all active:scale-95 ${active
                    ? 'bg-[#FFD600] text-black px-4 py-1.5 rounded-2xl shadow-[0_2px_14px_rgba(255,214,0,0.4)]'
                    : 'text-white/60 hover:text-white py-1 px-2.5'
                    }`}
                  aria-label={tab.label}
                >
                  <Icon className={`w-5 h-5 ${active ? 'stroke-[2.5] text-black' : 'stroke-[1.8] text-white/80'}`} />
                  <span className={`text-[10px] mt-0.5 tracking-tight ${active ? 'font-black text-black' : 'font-semibold text-white/70'}`}>
                    {tab.label}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>
      </div>
    </>
  );
};

export default CustomerApp;
