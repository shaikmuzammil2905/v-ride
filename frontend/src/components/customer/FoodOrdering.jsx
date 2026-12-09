import React, { useState, useEffect } from 'react';
import {
  Menu, Bell, Utensils, MapPin, ChevronDown, Search,
  Star, ChevronRight, Mic, ShoppingBag, X
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiRequest } from '../../services/api';
import { doesRestaurantMatchSelectedLocation, validateLocationAgainstBoundary } from '../../utils/boundaryHelper';
import DrawerMenu from '../common/DrawerMenu';
import LocationPickerModal from '../common/LocationPickerModal';

// Real Food Photography matching image copy 44.png (Zero emojis)
const FOOD_CATEGORIES = [
  {
    id: 'dosa',
    label: 'Dosa',
    image: 'https://images.unsplash.com/photo-1668236543090-82eba5ee5976?w=240&auto=format&fit=crop&q=80'
  },
  {
    id: 'idli',
    label: 'Idli',
    image: 'https://images.unsplash.com/photo-1589301760014-d929f3979dbc?w=240&auto=format&fit=crop&q=80'
  },
  {
    id: 'poori',
    label: 'Poori',
    image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=240&auto=format&fit=crop&q=80'
  },
  {
    id: 'cakes',
    label: 'Cakes',
    image: 'https://images.unsplash.com/photo-1578985545062-69928b1d9587?w=240&auto=format&fit=crop&q=80'
  },
  {
    id: 'khichdi',
    label: 'Khichdi',
    image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=240&auto=format&fit=crop&q=80'
  },
  {
    id: 'biryani',
    label: 'Biryani',
    image: '/images/food-biryani.jpg'
  }
];

const NINETY_NINE_MEALS = [
  {
    id: 'item_idli_99',
    categoryId: 'idli',
    name: 'Idli (3 pcs)',
    price: 35,
    originalPrice: 50,
    isVeg: true,
    image: 'https://images.unsplash.com/photo-1589301760014-d929f3979dbc?w=300&auto=format&fit=crop&q=80'
  },
  {
    id: 'item_dosa_plain',
    categoryId: 'dosa',
    name: 'Plain Dosa',
    price: 39,
    originalPrice: 59,
    isVeg: true,
    image: 'https://images.unsplash.com/photo-1668236543090-82eba5ee5976?w=300&auto=format&fit=crop&q=80'
  },
  {
    id: 'item_puli_dosa',
    categoryId: 'khichdi',
    name: 'Pulibongaram ...',
    price: 29,
    originalPrice: 50,
    isVeg: true,
    image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=300&auto=format&fit=crop&q=80'
  }
];

export const FoodOrdering = ({ onNavigate, onSelectRestaurant, onOpenCart }) => {
  const { selectedLocation, selectedAddress, selectedCoords, cartItems, cartCount, cartSubtotal, cartRestaurantName, addToCart, activeBoundary, notifications, setNotifications } = useApp();
  const [locationOpen, setLocationOpen] = useState(false);
  const [showDrawer, setShowDrawer] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [voiceStatus, setVoiceStatus] = useState('');
  const [vegOnly, setVegOnly] = useState(false);
  const [activeSubFilter, setActiveSubFilter] = useState(':: ALL');
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [loadError, setLoadError] = useState('');
  const cartCounts = cartItems.reduce((acc, item) => {
    acc[item.id] = (acc[item.id] || 0) + Number(item.quantity || 1);
    return acc;
  }, {});

  const [restaurants, setRestaurants] = useState([]);
  const [loadingRestaurants, setLoadingRestaurants] = useState(true);

  useEffect(() => {
    setLoadingRestaurants(true);
    setLoadError('');
    apiRequest('/food/restaurants').then((res) => {
      setLoadingRestaurants(false);
      if (!res?.success) {
        setLoadError(res?.message || 'Unable to load restaurants right now.');
        return;
      }
      if (Array.isArray(res.restaurants)) {
        setRestaurants(
          res.restaurants.map((r) => ({
            id: r.id,
            name: r.name,
            city: r.city || '',
            area: r.area || '',
            address: r.address || '',
            rating: Number(r.rating || 4.4),
            restaurantType: r.restaurant_type || 'Both',
            isFeatured: Boolean(r.is_featured),
            categories: Array.isArray(r.categories) ? r.categories : [],
            cuisines: Array.isArray(r.cuisines) ? r.cuisines : (r.cuisine ? [r.cuisine] : ['Indian']),
            deliveryTime: r.delivery_time || '30–40 min',
            tag: r.is_featured ? 'Featured' : 'Available',
            image: r.image || 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=500&auto=format&fit=crop&q=80'
          }))
        );
      }
    });
  }, []);

  const handleAddMeal = (meal) => {
    addToCart({ id: meal.id, name: meal.name, price: meal.price, isVeg: meal.isVeg }, 'rest_99', '99 Store');
  };

  const handleVoiceSearch = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setVoiceStatus('Voice search is not supported in this browser.');
      setTimeout(() => setVoiceStatus(''), 2500);
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.lang = 'en-IN';
    recognition.onresult = (e) => {
      const transcript = e.results?.[0]?.[0]?.transcript || '';
      if (transcript) setSearchQuery(transcript);
      setVoiceStatus('');
    };
    recognition.onerror = () => setVoiceStatus('');
    setVoiceStatus('Listening...');
    recognition.start();
  };

  const visibleMeals = selectedCategory
    ? NINETY_NINE_MEALS.filter((item) => item.categoryId === selectedCategory)
    : NINETY_NINE_MEALS;

  const filteredRestaurants = restaurants.filter((r) => {
    const locText = `${r.city || ''} ${r.area || ''} ${r.address || ''}`;
    if (!validateLocationAgainstBoundary(locText, null, activeBoundary).allowed) {
      return false;
    }
    if (!doesRestaurantMatchSelectedLocation(locText, selectedLocation, selectedAddress, selectedCoords)) {
      return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      const matchName = r.name.toLowerCase().includes(q);
      const matchCuisine = r.cuisines.some((c) => c.toLowerCase().includes(q));
      if (!matchName && !matchCuisine) return false;
    }
    if (vegOnly) {
      const isVegRest =
        r.restaurantType === 'Veg' ||
        r.cuisines.some((c) => /veg|salad|healthy|south indian|bakery/i.test(c));
      if (!isVegRest) return false;
    }
    if (selectedCategory) {
      const cat = selectedCategory.toLowerCase();
      const matchCat =
        r.name.toLowerCase().includes(cat) ||
        r.cuisines.some((c) => c.toLowerCase().includes(cat)) ||
        r.categories.some((c) => c.toLowerCase().includes(cat));
      if (!matchCat) return false;
    }
    if (activeSubFilter === '🏷️ OFFERS' && !r.isFeatured) return false;
    if (activeSubFilter === '⚡ BOLT') {
      const mins = parseInt(String(r.deliveryTime || '35'), 10);
      if (Number.isFinite(mins) && mins > 30) return false;
    }
    if (activeSubFilter === '❤️ FOR YOU' && r.rating < 4.3) return false;
    return true;
  });

  return (
    <div className={`flex flex-col bg-white select-none ${cartCount > 0 ? 'main-content-with-cart' : 'pb-3'}`}>
      {/* 1. TOP NAVIGATION BAR (#11151C) */}
      <header className="sticky top-0 z-40 bg-[#11151C] px-4 py-3 md:px-6">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <button
            type="button"
            onClick={() => setShowDrawer(true)}
            aria-label="Open Menu"
            className="rounded-lg p-1.5 text-white transition hover:bg-white/10"
          >
            <Menu className="h-6 w-6" />
          </button>

          <div className="flex items-center gap-2.5 cursor-pointer" onClick={() => onNavigate('home')}>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFD400] shadow-md">
              <span className="text-xl font-black tracking-tighter text-[#11151C]">V</span>
            </div>
            <span className="text-lg font-black tracking-wide text-[#FFD400]">V RIDE</span>
          </div>

          <button
            type="button"
            onClick={() => {
              setShowNotifications(true);
              setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
            }}
            aria-label="Notifications"
            className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-white/5 text-white transition hover:bg-white/10"
          >
            <Bell className="h-5 w-5" />
            {notifications?.some((n) => !n.read) && (
              <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#FFD400] ring-2 ring-[#11151C]" />
            )}
          </button>
        </div>
      </header>

      {/* 2. DARK HERO BANNER WITH FULL-BLEED BIRYANI BACKGROUND */}
      <section
        className="relative overflow-hidden bg-[#11151C] pt-6 pb-14"
        style={{
          backgroundImage: 'url("/images/biryani-hero.png")',
          backgroundSize: 'cover',
          backgroundPosition: 'right center',
          backgroundRepeat: 'no-repeat',
          minHeight: '205px'
        }}
      >
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#11151C]/95 via-[#11151C]/65 to-transparent"
          aria-hidden="true"
        />

        <div className="relative z-10 mx-auto max-w-6xl px-4">
          <div className="max-w-[62%]">
            <h1 className="text-2xl font-extrabold tracking-tight text-white">
              Food <span className="text-[#FFD400]">Delivery</span>
            </h1>
            <div className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-gray-200">
              <Utensils className="h-3.5 w-3.5 shrink-0 text-[#FFD400]" />
              <span>From Your Favorite Restaurants</span>
            </div>
          </div>
        </div>
      </section>

      {/* 3. OVERLAPPING BOTTOM DELIVERY LOCATION BAR - EXACT MATCH TO image copy 43.png */}
      <div className="relative z-20 mx-auto w-full -mt-6 max-w-6xl px-2.5">
        <div className="relative rounded-3xl border border-white/20 bg-[#181E27] px-3.5 py-2.5 shadow-xl">
          <div className="flex items-center justify-between gap-2">
            <div className="relative flex items-center gap-2 min-w-0">
              <MapPin className="h-5 w-5 shrink-0 text-[#FFD400]" />
              <div className="min-w-0">
                <button
                  type="button"
                  onClick={() => setLocationOpen(true)}
                  className="flex flex-wrap items-center gap-1 text-left text-xs font-bold text-white cursor-pointer"
                >
                  <span>Deliver to</span>
                  <span className="text-[#FFD400] truncate max-w-[140px]">{selectedLocation}</span>
                  <ChevronDown className="h-3.5 w-3.5 text-[#FFD400] shrink-0" />
                </button>
                <p className="mt-0.5 text-[10px] font-medium text-gray-300 truncate">
                  {selectedLocation} • <span className="font-semibold text-white">Live Kitchens</span>
                </p>
              </div>
            </div>

            <span className="shrink-0 rounded-full bg-[#FFD400] px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-[#11151C] shadow-sm">
              V RIDE FOOD
            </span>
          </div>
        </div>
      </div>

      {/* 4. SEARCH BAR & FILTER PILLS */}
      <div className="px-3 pt-4 space-y-2.5">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search for 'Biryani', 'Pizza', 'Dosa'..."
              className="w-full pl-9 pr-9 py-2 rounded-2xl border border-gray-200 bg-gray-50 text-xs font-bold text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-[#FFD400]"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-black"
              >
                <X className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleVoiceSearch}
                aria-label="Voice search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#D97706]"
              >
                <Mic className="w-4 h-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setVegOnly(!vegOnly)}
            className={`px-3 py-2 rounded-2xl text-[10px] font-black flex items-center gap-1.5 border transition ${vegOnly ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-gray-800 border-gray-200'
              }`}
          >
            <span className={`w-2 h-2 rounded-full ${vegOnly ? 'bg-white' : 'bg-emerald-500'}`} />
            <span>VEG</span>
          </button>
        </div>
        {voiceStatus && (
          <p className="text-[11px] font-bold text-amber-700 px-1">{voiceStatus}</p>
        )}

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar text-xs">
          {[':: ALL', '99 STORE', '🏷️ OFFERS', '⚡ BOLT', '❤️ FOR YOU'].map((tab) => {
            const isActive = activeSubFilter === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveSubFilter(tab)}
                className={`px-3.5 py-1.5 rounded-full whitespace-nowrap text-[11px] font-extrabold transition ${isActive ? 'bg-[#FFD400] text-[#11151C] shadow-xs' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
              >
                {tab}
              </button>
            );
          })}
        </div>
      </div>

      {/* 5. "WHAT'S ON YOUR MIND?" & "99 STORE" (REAL FOOD PHOTOS) - EXACT MATCH TO image copy 44.png */}
      <div className="mx-auto w-full max-w-6xl space-y-5 bg-white px-3 py-4">
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-extrabold tracking-tight text-[#11151C]">
              What&apos;s on your mind?
            </h2>
            <button
              type="button"
              onClick={() => setSelectedCategory(null)}
              className="text-xs font-bold text-[#D97706] hover:text-[#B45309]"
            >
              View All &rarr;
            </button>
          </div>

          <div className="grid grid-cols-6 gap-1.5 sm:gap-3">
            {FOOD_CATEGORIES.map((cat) => {
              const isActive = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(isActive ? null : cat.id)}
                  className="group flex flex-col items-center text-center focus:outline-none"
                >
                  <div
                    className={`flex h-12 w-12 items-center justify-center overflow-hidden rounded-2xl bg-[#FFF9DC] p-1 transition sm:h-16 sm:w-16 ${isActive ? 'ring-2 ring-[#FFD400] scale-105' : 'group-hover:scale-105'
                      }`}
                  >
                    <img
                      src={cat.image}
                      alt={cat.label}
                      className="h-full w-full rounded-xl object-cover"
                    />
                  </div>
                  <span className="mt-1 text-[10px] font-semibold text-[#11151C] sm:text-xs">
                    {cat.label}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* 6. 99 STORE MEALS (Shown when 99 STORE tab active) & TOP RESTAURANTS */}
      {activeSubFilter === '99 STORE' && (
        <div className="px-3 pb-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="font-black text-sm text-gray-900">99 Store Value Meals</h3>
            <span className="text-xs font-bold text-emerald-700">{visibleMeals.length} Items</span>
          </div>
          {visibleMeals.length === 0 ? (
            <div className="p-4 text-center text-xs font-bold text-gray-500 bg-gray-50 rounded-2xl border border-gray-100">
              No 99 Store items match this category.
            </div>
          ) : (
            visibleMeals.map((meal) => (
              <div key={meal.id} className="p-3 rounded-2xl bg-white border border-gray-200 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <img src={meal.image} alt={meal.name} className="w-14 h-14 rounded-xl object-cover" />
                  <div>
                    <h4 className="font-extrabold text-xs text-gray-900">{meal.name}</h4>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="font-black text-xs text-gray-900">₹{meal.price}</span>
                      <span className="text-[11px] text-gray-400 line-through">₹{meal.originalPrice}</span>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleAddMeal(meal)}
                  className="px-3 py-1.5 rounded-xl bg-[#FFD400] text-black font-black text-xs"
                >
                  {cartCounts[meal.id] ? `Added (${cartCounts[meal.id]})` : '+ Add'}
                </button>
              </div>
            ))
          )}
        </div>
      )}

      <div className="px-3 space-y-3 pb-3">
        <div className="flex items-center justify-between">
          <h3 className="font-black text-sm text-gray-900">Top Restaurants to Explore</h3>
          <span className="text-xs font-bold text-gray-500">{filteredRestaurants.length} Available</span>
        </div>

        {loadingRestaurants && (
          <div className="p-6 text-center text-xs font-bold text-gray-500 bg-gray-50 rounded-2xl border border-gray-100">
            Loading restaurants...
          </div>
        )}

        {!loadingRestaurants && filteredRestaurants.length === 0 && (
          <div className="p-6 text-center text-xs font-bold text-gray-500 bg-gray-50 rounded-2xl border border-gray-100">
            {selectedLocation && selectedLocation !== 'Select Location'
              ? `No enrolled restaurants available near ${selectedLocation} yet.`
              : 'No restaurants match your current filters.'}
          </div>
        )}

        {filteredRestaurants.map((rest) => (
          <div
            key={rest.id}
            onClick={() => onSelectRestaurant(rest.id)}
            className="bg-white rounded-3xl border border-gray-200/80 shadow-xs overflow-hidden cursor-pointer hover:border-yellow-300 transition"
          >
            <div className="relative h-36 bg-gray-100">
              <img src={rest.image} alt={rest.name} className="w-full h-full object-cover" />
              <span className="absolute bottom-2.5 left-2.5 glass-btn-dark px-2.5 py-0.5 rounded-lg text-white font-black text-xs">
                {rest.tag}
              </span>
            </div>

            <div className="p-3.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h4 className="font-black text-sm text-gray-900 truncate">{rest.name}</h4>
                <div className="flex items-center gap-2 text-xs text-gray-500 mt-0.5">
                  <span className="flex items-center gap-0.5 font-bold text-gray-900">
                    <Star className="w-3.5 h-3.5 fill-yellow-400 text-yellow-400" />
                    {rest.rating}
                  </span>
                  <span>·</span>
                  <span>{rest.deliveryTime}</span>
                  <span>·</span>
                  <span className="truncate">{rest.cuisines.join(', ')}</span>
                </div>
                {rest.address && (
                  <p className="text-[10px] text-gray-400 font-medium truncate mt-0.5 flex items-center gap-1">
                    <MapPin className="w-2.5 h-2.5 shrink-0 text-[#D97706]" />
                    {rest.address}
                  </p>
                )}
              </div>

              <button className="shrink-0 rounded-xl bg-[#FFD400] px-3 py-1.5 text-black font-extrabold text-xs flex items-center gap-1 active:scale-95">
                <span>View Menu</span>
                <ChevronRight className="w-3.5 h-3.5 stroke-[2.5]" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* FLOATING CART PILL IF ITEMS ADDED - PROPERLY SPACED ABOVE BOTTOM NAV */}
      {cartCount > 0 && (
        <div className="floating-cart max-w-md mx-auto animate-slideUp">
          <div
            onClick={() => (onOpenCart ? onOpenCart() : onSelectRestaurant?.('rest_paradise'))}
            className="glass-btn-dark px-4 py-3 rounded-2xl flex items-center justify-between cursor-pointer border border-[#FFD400]/40 shadow-2xl"
          >
            <div className="flex items-center gap-2 text-white text-xs min-w-0">
              <ShoppingBag className="w-4 h-4 text-[#FFD400] shrink-0" />
              <span className="font-bold truncate">
                {cartCount} {cartCount === 1 ? 'item' : 'items'}{cartRestaurantName ? ` · ${cartRestaurantName}` : ''}
              </span>
              <span>·</span>
              <span className="font-black text-[#FFD400] shrink-0">₹{cartSubtotal}</span>
            </div>
            <button className="rounded-xl bg-[#FFD400] px-3.5 py-1.5 text-black font-black text-xs active:scale-95 shrink-0">
              View Cart →
            </button>
          </div>
        </div>
      )}

      {showNotifications && (
        <div
          onClick={() => setShowNotifications(false)}
          className="fixed inset-0 z-[1100] bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div onClick={(e) => e.stopPropagation()} className="bg-white w-full max-w-sm rounded-t-3xl sm:rounded-2xl p-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <h3 className="font-bold text-base text-gray-900 flex items-center gap-2"><Bell className="w-4 h-4 text-[#FFD400]" />Notifications</h3>
              <button onClick={() => setShowNotifications(false)} className="w-7 h-7 rounded-full bg-gray-100 flex items-center justify-center text-gray-500 font-bold text-xs">✕</button>
            </div>
            <div className="mt-3 space-y-2.5 max-h-72 overflow-y-auto">
              {(!notifications || notifications.length === 0) ? (
                <p className="py-6 text-xs text-gray-400 text-center font-medium">No notifications yet.</p>
              ) : (
                notifications.map((n) => (
                  <div key={n.id} className="p-3 rounded-xl bg-gray-50 border border-gray-100 text-xs">
                    <div className="flex items-center justify-between">
                      <h4 className="font-bold text-gray-900">{n.title}</h4>
                      <span className="text-[10px] text-gray-400">{n.time}</span>
                    </div>
                    <p className="text-gray-600 mt-1 leading-snug">{n.desc}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <LocationPickerModal
        isOpen={locationOpen}
        onClose={() => setLocationOpen(false)}
        title="Select Delivery Location"
      />
      <DrawerMenu isOpen={showDrawer} onClose={() => setShowDrawer(false)} onNavigate={onNavigate} />
    </div>
  );
};

export default FoodOrdering;
