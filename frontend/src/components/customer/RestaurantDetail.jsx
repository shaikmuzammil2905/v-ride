import React, { useState, useEffect } from 'react';
import {
  ArrowLeft, Heart, Search, Star, Clock, ShieldCheck,
  Plus, Minus, ArrowRight, Tag, X, CheckCircle2
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiRequest, openRazorpayCheckout } from '../../services/api';
import { validateLocationAgainstBoundary } from '../../utils/boundaryHelper';

export const RestaurantDetail = ({ restaurantId = 'rest_paradise', autoOpenCart = false, onClearAutoOpenCart, onBack, onNavigateToTrack }) => {
  const {
    cartItems,
    addToCart,
    removeFromCart,
    cartCount,
    cartSubtotal,
    cartRestaurantId,
    cartRestaurantName,
    clearCart,
    setActiveFoodOrder,
    currentUser,
    setCurrentUser,
    activeBoundary,
    deductFromWallet,
    selectedLocation,
    selectedAddress,
    selectedCoords
  } = useApp();

  const [activeTab, setActiveTab] = useState('All');
  const [showMenuSearch, setShowMenuSearch] = useState(false);
  const [menuSearch, setMenuSearch] = useState('');
  const [isFavorite, setIsFavorite] = useState(() => {
    try {
      const favs = JSON.parse(localStorage.getItem('vride_fav_restaurants') || '[]');
      return Array.isArray(favs) && favs.includes(restaurantId);
    } catch {
      return false;
    }
  });
  const [showCartModal, setShowCartModal] = useState(false);
  const [deliveryAddress, setDeliveryAddress] = useState(() => selectedAddress || selectedLocation || '');
  const [couponCode, setCouponCode] = useState('');
  const [couponApplied, setCouponApplied] = useState(false);
  const [dbCoupons, setDbCoupons] = useState([]);
  const [vendorOffers, setVendorOffers] = useState([]);
  const [couponError, setCouponError] = useState('');
  const [checkoutError, setCheckoutError] = useState('');
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState(() => (localStorage.getItem('vride_autopay') === '1' ? 'wallet' : 'upi'));

  const [restaurantInfo, setRestaurantInfo] = useState({
    id: restaurantId,
    name: 'Restaurant',
    rating: 4.4,
    reviewsCount: '0',
    cuisines: ['Indian'],
    deliveryTime: '30–40 min',
    deliveryFee: 40,
    minOrder: 150,
    categories: ['All'],
    bannerImage: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=800&auto=format&fit=crop&q=80'
  });

  const [menuItems, setMenuItems] = useState([]);
  const [loadingMenu, setLoadingMenu] = useState(true);

  useEffect(() => {
    if (autoOpenCart) {
      setShowCartModal(true);
      onClearAutoOpenCart?.();
    }
  }, [autoOpenCart, onClearAutoOpenCart]);

  useEffect(() => {
    const id = restaurantId || 'rest_paradise';
    setLoadingMenu(true);
    setActiveTab('All');
    apiRequest(`/food/restaurants/${id}`).then((res) => {
      setLoadingMenu(false);
      if (res?.success && res.restaurant) {
        if (Array.isArray(res.offers)) setVendorOffers(res.offers);
        const r = res.restaurant;
        setRestaurantInfo({
          id: r.id,
          name: r.name,
          rating: Number(r.rating || 4.4),
          reviewsCount: r.reviews_count || '0',
          cuisines: Array.isArray(r.cuisines) && r.cuisines.length ? r.cuisines : [r.cuisine || 'Indian'],
          deliveryTime: r.delivery_time || '30–40 min',
          deliveryFee: Number(r.delivery_fee ?? 40),
          minOrder: Number(r.min_order ?? 150),
          categories: Array.isArray(r.categories) && r.categories.length ? r.categories : ['Recommended'],
          bannerImage: r.banner_image || r.image || 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=800&auto=format&fit=crop&q=80'
        });
        if (Array.isArray(res.menu)) {
          setMenuItems(
            res.menu.map((m) => ({
              id: m.id,
              name: m.name,
              description: m.description || '',
              price: Number(m.price),
              originalPrice: Number(m.original_price || m.price),
              isVeg: m.is_veg !== false,
              category: m.category || 'Recommended',
              image: m.image || 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=300&auto=format&fit=crop&q=80'
            }))
          );
        } else {
          setMenuItems([]);
        }
      }
    });
  }, [restaurantId]);

  useEffect(() => {
    setDeliveryAddress(selectedAddress || selectedLocation || '');
  }, [selectedAddress, selectedLocation]);

  useEffect(() => {
    apiRequest('/cms/coupons').then((res) => {
      if (res?.success && Array.isArray(res.coupons)) setDbCoupons(res.coupons);
    });
  }, []);

  // Bill computations
  const deliveryFee = cartItems.length > 0 ? Number(restaurantInfo.deliveryFee ?? 40) : 0;
  const tax = Math.round(cartSubtotal * 0.05);
  const cleanCoupon = couponCode.trim().toUpperCase();
  const matchedDbCoupon = dbCoupons.find((c) => String(c.code || '').toUpperCase() === cleanCoupon);
  const manualDiscount = !couponApplied
    ? 0
    : matchedDbCoupon
      ? cartSubtotal >= Number(matchedDbCoupon.min_order || 0)
        ? matchedDbCoupon.discount_type === 'percent'
          ? Math.min(Number(matchedDbCoupon.max_discount || 9999), Math.round(cartSubtotal * (Number(matchedDbCoupon.discount_value || 0) / 100)))
          : Math.min(cartSubtotal, Number(matchedDbCoupon.discount_value || 0))
        : 0
      : cleanCoupon === 'VRIDE20' && cartSubtotal >= 199
        ? Math.min(100, Math.round(cartSubtotal * 0.2))
        : cleanCoupon === 'FIRST50' && cartSubtotal >= 150
          ? 50
          : 0;
  const activeVendorOffer = vendorOffers
    .filter((o) => o.active !== false && cartSubtotal >= Number(o.min_order ?? o.minOrder ?? 0))
    .sort((a, b) => Number(b.discount_percent ?? b.discountPercent ?? 0) - Number(a.discount_percent ?? a.discountPercent ?? 0))[0];
  const autoOfferDiscount =
    manualDiscount === 0 && activeVendorOffer
      ? Math.min(cartSubtotal, Math.round(cartSubtotal * (Number(activeVendorOffer.discount_percent ?? activeVendorOffer.discountPercent ?? 0) / 100)))
      : 0;
  const discount = manualDiscount > 0 ? manualDiscount : autoOfferDiscount;
  const total = Math.max(0, cartSubtotal + deliveryFee + tax - discount);

  const handleApplyCoupon = () => {
    setCouponError('');
    const code = couponCode.trim().toUpperCase();
    if (!code) {
      setCouponApplied(false);
      return;
    }
    const found = dbCoupons.find((c) => String(c.code || '').toUpperCase() === code);
    if (found) {
      const minOrd = Number(found.min_order || 0);
      if (cartSubtotal < minOrd) {
        setCouponApplied(false);
        setCouponError(`${code} requires minimum ₹${minOrd} order.`);
        return;
      }
      setCouponApplied(true);
      return;
    }
    if (code === 'VRIDE20') {
      if (cartSubtotal < 199) {
        setCouponApplied(false);
        setCouponError('VRIDE20 requires minimum ₹199 order.');
        return;
      }
      setCouponApplied(true);
      return;
    }
    if (code === 'FIRST50') {
      if (cartSubtotal < 150) {
        setCouponApplied(false);
        setCouponError('FIRST50 requires minimum ₹150 order.');
        return;
      }
      setCouponApplied(true);
      return;
    }
    setCouponApplied(false);
    setCouponError('Invalid coupon code.');
  };

  const handlePlaceOrder = () => {
    if (submittingOrder) return;
    setCheckoutError('');
    if (cartItems.length === 0) {
      setCheckoutError('Your cart is empty. Please add items first.');
      return;
    }
    if (cartSubtotal < Number(restaurantInfo.minOrder || 0)) {
      setCheckoutError(`Minimum order amount is ₹${restaurantInfo.minOrder}. Please add ₹${Number(restaurantInfo.minOrder) - cartSubtotal} more.`);
      return;
    }
    const resolvedAddress = (deliveryAddress || selectedAddress || selectedLocation || '').trim();
    if (!resolvedAddress || resolvedAddress === 'Select Location') {
      setCheckoutError('Please enter a complete delivery address.');
      return;
    }
    const bndCheck = validateLocationAgainstBoundary(resolvedAddress, selectedCoords, activeBoundary);
    if (!bndCheck.allowed) {
      setCheckoutError(bndCheck.message || 'Delivery address is outside active service boundaries.');
      return;
    }
    if (paymentMethod === 'wallet' && Number(currentUser?.walletBalance || 0) < total) {
      setCheckoutError('Insufficient wallet balance. Please add money or pick another payment method.');
      return;
    }

    const finalizeOrder = async () => {
      setSubmittingOrder(true);
      const res = await apiRequest('/food/orders', {
        method: 'POST',
        body: JSON.stringify({
          userId: currentUser?.id || 'usr_srilatha',
          userName: currentUser?.name || 'Customer',
          restaurantId: cartRestaurantId || restaurantInfo.id,
          restaurantName: cartRestaurantName || restaurantInfo.name,
          items: cartItems,
          couponCode: couponApplied ? cleanCoupon : '',
          subtotal: cartSubtotal,
          deliveryFee,
          tax,
          discount,
          total,
          deliveryAddress: resolvedAddress,
          paymentMethod: paymentMethod.toUpperCase()
        })
      });
      setSubmittingOrder(false);
      if (!res?.success || !res?.order) {
        setCheckoutError(res?.message || 'Could not place order. Please try again.');
        return;
      }
      if (paymentMethod === 'wallet') {
        if (res.walletBalance !== undefined) {
          setCurrentUser((prev) => ({ ...prev, walletBalance: Number(res.walletBalance) }));
        } else {
          deductFromWallet(total);
        }
      }
      const o = res.order;
      const newOrder = {
        id: o.id,
        restaurantName: o.restaurant_name || cartRestaurantName || restaurantInfo.name,
        items: cartItems,
        subtotal: cartSubtotal,
        deliveryFee,
        tax,
        discount,
        total: Number(o.total || total),
        deliveryAddress: o.delivery_address || resolvedAddress,
        pickupCoords: [17.4483, 78.3915],
        dropCoords: Array.isArray(selectedCoords) && selectedCoords.length >= 2 ? selectedCoords : [17.4483, 78.3915],
        partnerName: o.partner_name || 'Assigning Rider...',
        partnerPhone: o.partner_phone || '',
        partnerRating: o.partner_rating || null,
        partnerTrips: o.partner_name ? 'Verified Partner' : 'Awaiting Assignment',
        partnerAvatar: o.partner_avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
        status: o.status || 'placed',
        currentStep: 1,
        etaText: o.eta_text || 'Order Placed',
        otp: o.otp || '----',
        paymentMethod: paymentMethod.toUpperCase(),
        createdAt: o.created_at || new Date().toISOString()
      };
      clearCart();
      setActiveFoodOrder(newOrder);
      setShowCartModal(false);
      onNavigateToTrack();
    };

    if (paymentMethod === 'upi') {
      openRazorpayCheckout({
        amount: total,
        name: 'V RIDE Food',
        description: `${cartRestaurantName || restaurantInfo.name} Order`,
        purpose: 'food_order',
        user: currentUser,
        onSuccess: () => finalizeOrder(),
        onFailure: (errMsg) => setCheckoutError(errMsg || 'Payment cancelled or failed.')
      });
      return;
    }

    finalizeOrder();
  };

  const tabOptions = [
    'All',
    ...Array.from(
      new Set(
        [...(restaurantInfo.categories || []), ...menuItems.map((m) => m.category)]
          .map((c) => String(c || '').trim())
          .filter((c) => c && c.toLowerCase() !== 'all')
      )
    )
  ];
  const visibleMenuItems = menuItems.filter((item) => {
    if (activeTab !== 'All' && item.category !== activeTab) return false;
    if (menuSearch.trim()) {
      const q = menuSearch.trim().toLowerCase();
      if (!item.name.toLowerCase().includes(q) && !(item.description || '').toLowerCase().includes(q)) return false;
    }
    return true;
  });

  return (
    <div className={`flex flex-col bg-white select-none ${cartCount > 0 ? 'main-content-with-cart' : 'pb-3'}`}>
      {/* Banner & Header matching Screen 7 in image.png */}
      <div className="relative h-48 bg-gray-900">
        <img
          src={restaurantInfo.bannerImage}
          alt={`${restaurantInfo.name} Banner`}
          className="w-full h-full object-cover opacity-90"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/40"></div>

        {/* Top Floating Controls */}
        <div className="absolute top-3 inset-x-3 flex items-center justify-between z-10">
          <button
            onClick={onBack}
            className="w-8 h-8 rounded-full bg-white/90 backdrop-blur-sm flex items-center justify-center text-gray-900 shadow active:scale-95"
            aria-label="Back"
          >
            <ArrowLeft className="w-4 h-4 stroke-[2.5]" />
          </button>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsFavorite(!isFavorite)}
              className="w-8 h-8 rounded-full bg-white/90 backdrop-blur-sm flex items-center justify-center shadow active:scale-95"
              aria-label="Favorite"
            >
              <Heart className={`w-4 h-4 ${isFavorite ? 'fill-red-500 text-red-500' : 'text-gray-800'}`} />
            </button>
            <button
              onClick={() => { setShowMenuSearch((v) => !v); setMenuSearch(''); }}
              className="w-8 h-8 rounded-full bg-white/90 backdrop-blur-sm flex items-center justify-center text-gray-800 shadow active:scale-95"
              aria-label="Search"
            >
              <Search className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Restaurant Info Card matching screenshot */}
      <div className="px-5 pt-3 pb-2 bg-white">
        <h1 className="text-lg font-black text-gray-900">{restaurantInfo.name}</h1>
        <div className="flex items-center gap-1.5 text-xs text-gray-500 mt-1">
          <span className="flex items-center gap-0.5 font-bold text-gray-900">
            <Star className="w-3.5 h-3.5 fill-yellow-400 text-yellow-400" />
            {restaurantInfo.rating}
          </span>
          <span className="text-gray-400">({restaurantInfo.reviewsCount} reviews)</span>
        </div>
        <p className="text-xs text-gray-500 font-medium mt-0.5">{restaurantInfo.cuisines.join(' · ')}</p>

        {/* Stats Row matching screenshot */}
        <div className="grid grid-cols-3 gap-2 py-3 mt-2 border-y border-gray-100 text-center">
          <div>
            <span className="text-xs font-bold text-gray-900 block">{restaurantInfo.deliveryTime}</span>
            <span className="text-[10px] text-gray-400">Delivery</span>
          </div>
          <div className="border-x border-gray-100">
            <span className="text-xs font-bold text-gray-900 block">₹{restaurantInfo.deliveryFee}</span>
            <span className="text-[10px] text-gray-400">Delivery Fee</span>
          </div>
          <div>
            <span className="text-xs font-bold text-gray-900 block">₹{restaurantInfo.minOrder}</span>
            <span className="text-[10px] text-gray-400">Min Order</span>
          </div>
        </div>
        {showMenuSearch && (
          <div className="mt-2">
            <input
              type="text"
              value={menuSearch}
              onChange={(e) => setMenuSearch(e.target.value)}
              placeholder="Search dishes in this menu..."
              className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 text-xs font-semibold focus:outline-none focus:border-[#FFD600]"
            />
          </div>
        )}
      </div>

      {/* Category Tabs */}
      <div className="px-5 pt-2 pb-1 flex gap-2 border-b border-gray-100 overflow-x-auto no-scrollbar">
        {tabOptions.map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-3 py-1.5 rounded-full text-xs font-bold transition whitespace-nowrap ${activeTab === tab
              ? 'bg-vride-yellow text-black shadow-xs'
              : 'text-gray-600 hover:bg-gray-100'
              }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Menu Item Cards matching screenshot */}
      <div className="px-5 pt-3 space-y-3">
        {loadingMenu ? (
          <div className="p-6 rounded-2xl bg-gray-50 border border-gray-100 text-center text-xs font-bold text-gray-500">
            Loading menu...
          </div>
        ) : visibleMenuItems.length === 0 ? (
          <div className="p-6 rounded-2xl bg-gray-50 border border-gray-100 text-center text-xs font-bold text-gray-500">
            No menu items available for this restaurant right now.
          </div>
        ) : (
          visibleMenuItems.map(item => {
            const inCart = cartItems.find(i => i.id === item.id);
            return (
              <div
                key={item.id}
                className="p-3 rounded-2xl bg-white border border-gray-100 shadow-sm flex items-center justify-between gap-3 hover:border-yellow-200 transition"
              >
                <div className="flex items-center gap-3">
                  <img
                    src={item.image}
                    alt={item.name}
                    className="w-16 h-16 rounded-xl object-cover shadow-xs"
                  />
                  <div>
                    {/* Veg / Non-veg tag icon */}
                    <div className="flex items-center gap-1.5">
                      <span className={`w-3 h-3 rounded-sm border flex items-center justify-center ${item.isVeg ? 'border-green-600' : 'border-red-600'}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${item.isVeg ? 'bg-green-600' : 'bg-red-600'}`}></span>
                      </span>
                      <h3 className="font-extrabold text-xs text-gray-900 leading-snug">{item.name}</h3>
                    </div>

                    <div className="flex items-center gap-2 mt-1">
                      <span className="font-black text-xs text-gray-900">₹{item.price}</span>
                      <span className="text-[11px] text-gray-400 line-through">₹{item.originalPrice}</span>
                    </div>
                  </div>
                </div>

                {/* Add / Quantity Button matching screenshot */}
                <div>
                  {inCart ? (
                    <div className="flex items-center gap-2 bg-yellow-50 border border-yellow-300 rounded-xl px-2 py-1">
                      <button
                        onClick={() => removeFromCart(item.id)}
                        className="w-6 h-6 rounded-lg bg-white text-black font-black flex items-center justify-center text-xs shadow-xs"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="text-xs font-black text-black px-1">{inCart.quantity}</span>
                      <button
                        onClick={() => addToCart(item, restaurantInfo.id, restaurantInfo.name)}
                        className="w-6 h-6 rounded-lg bg-vride-yellow text-black font-black flex items-center justify-center text-xs shadow-xs"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => addToCart(item, restaurantInfo.id, restaurantInfo.name)}
                      className="w-8 h-8 rounded-xl bg-vride-yellow text-black font-black flex items-center justify-center text-sm shadow-sm hover:bg-yellow-400 transition active:scale-95"
                    >
                      <Plus className="w-4 h-4 stroke-[3]" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Grand & Bright Floating Cart Bar (Above Bottom Navigation Bar) */}
      {cartCount > 0 && (
        <div className="floating-cart max-w-md mx-auto pointer-events-auto animate-slideUp">
          <div
            onClick={() => setShowCartModal(true)}
            className="bg-[#080808] border-2 border-[#FFD600] text-white p-3.5 rounded-2xl shadow-[0_12px_35px_rgba(0,0,0,0.35)] flex items-center justify-between cursor-pointer hover:bg-neutral-900 transition active:scale-98"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#FFD600] text-black flex items-center justify-center font-black text-sm shadow-md">
                {cartCount}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-black text-sm text-white tracking-wide">₹{cartSubtotal}</span>
                  <span className="text-[10px] font-bold text-emerald-400 bg-emerald-950/80 px-2 py-0.5 rounded-full border border-emerald-500/30">
                    {cartCount} {cartCount === 1 ? 'Item' : 'Items'} Added
                  </span>
                </div>
                <p className="text-[11px] text-gray-300 font-medium mt-0.5">{cartRestaurantName || restaurantInfo.name} · Tap to checkout</p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FFD600] text-black font-black text-xs shadow-sm hover:bg-yellow-400 transition">
              <span>View Cart</span>
              <ArrowRight className="w-4 h-4 stroke-[3]" />
            </div>
          </div>
        </div>
      )}

      {/* CART & CHECKOUT MODAL */}
      {showCartModal && (
        <div className="fixed inset-0 z-[1100] bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full max-w-sm rounded-t-3xl sm:rounded-2xl p-5 pb-6 shadow-2xl max-h-[86dvh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <h3 className="font-extrabold text-base text-gray-900">Your Cart</h3>
              <button
                onClick={() => setShowCartModal(false)}
                className="w-7 h-7 rounded-full bg-gray-100 flex items-center justify-center text-gray-500 font-bold text-xs"
              >
                ✕
              </button>
            </div>

            {/* Items in cart */}
            <div className="py-3 space-y-2.5">
              {cartItems.map(item => (
                <div key={item.id} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-gray-900">{item.name}</span>
                    <span className="text-gray-400">x{item.quantity}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-black text-gray-900">₹{item.price * item.quantity}</span>
                    <button
                      onClick={() => removeFromCart(item.id)}
                      className="text-red-500 font-bold hover:underline"
                    >
                      ✕
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Coupon Code Input */}
            <div className="p-3 bg-yellow-50/70 border border-yellow-200 rounded-xl my-2 space-y-2">
              <div className="flex items-center gap-2">
                <Tag className="w-4 h-4 text-amber-700 shrink-0" />
                <input
                  type="text"
                  value={couponCode}
                  onChange={(e) => { setCouponCode(e.target.value.toUpperCase()); setCouponError(''); }}
                  placeholder="Enter coupon (e.g. VRIDE20)"
                  className="flex-1 bg-white px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs font-bold uppercase focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleApplyCoupon}
                  className="px-3 py-1.5 rounded-lg bg-black text-[#FFD600] text-[11px] font-black"
                >
                  Apply
                </button>
                {couponApplied && discount > 0 && (
                  <button
                    type="button"
                    onClick={() => { setCouponApplied(false); setCouponCode(''); }}
                    className="text-[11px] font-bold text-red-600"
                  >
                    Remove
                  </button>
                )}
              </div>
              {couponError && <p className="text-[10px] font-bold text-red-600">{couponError}</p>}
              {couponApplied && manualDiscount > 0 && (
                <p className="text-[10px] font-bold text-emerald-700">✓ {cleanCoupon} applied (-₹{manualDiscount})</p>
              )}
              {manualDiscount === 0 && autoOfferDiscount > 0 && activeVendorOffer && (
                <p className="text-[10px] font-bold text-emerald-700">
                  ✓ Restaurant Offer: {activeVendorOffer.title} (-₹{autoOfferDiscount})
                </p>
              )}
            </div>

            {/* Bill Details */}
            <div className="py-3 border-t border-gray-100 text-xs space-y-1.5">
              <div className="flex justify-between text-gray-600">
                <span>Item Total</span>
                <span>₹{cartSubtotal}</span>
              </div>
              <div className="flex justify-between text-gray-600">
                <span>Delivery Fee</span>
                <span>₹{deliveryFee}</span>
              </div>
              <div className="flex justify-between text-gray-600">
                <span>Taxes & Charges (5%)</span>
                <span>₹{tax}</span>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-green-600 font-bold">
                  <span>{manualDiscount > 0 ? `Coupon Discount (${cleanCoupon})` : 'Restaurant Offer Discount'}</span>
                  <span>-₹{discount}</span>
                </div>
              )}
              <div className="flex justify-between font-black text-gray-900 text-sm pt-2 border-t border-gray-200">
                <span>To Pay</span>
                <span>₹{total}</span>
              </div>
            </div>

            {/* Delivery Address (Synced & Editable) */}
            <div className="p-3 bg-gray-50 rounded-xl my-2 text-xs space-y-1">
              <label className="text-[10px] text-gray-400 block font-bold uppercase">
                Deliver To (Flat / Street / Landmark)
              </label>
              <input
                type="text"
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                placeholder="Enter complete delivery address"
                className="w-full bg-white px-2.5 py-1.5 rounded-lg border border-gray-200 font-bold text-gray-800 text-xs focus:outline-none focus:border-black"
              />
            </div>

            {/* Payment Method Selector */}
            <div className="my-3 space-y-1.5">
              <label className="text-[10px] text-gray-500 font-bold block uppercase">Select Payment Method</label>
              <div className="grid grid-cols-3 gap-2 text-xs">
                <button
                  onClick={() => setPaymentMethod('upi')}
                  className={`p-2 rounded-xl border text-center font-bold ${paymentMethod === 'upi' ? 'bg-black text-white border-black' : 'bg-white border-gray-200'}`}
                >
                  UPI / GPay
                </button>
                <button
                  onClick={() => setPaymentMethod('wallet')}
                  className={`p-2 rounded-xl border text-center font-bold ${paymentMethod === 'wallet' ? 'bg-black text-white border-black' : 'bg-white border-gray-200'}`}
                >
                  Wallet (₹{Number(currentUser?.walletBalance ?? 0)})
                </button>
                <button
                  onClick={() => setPaymentMethod('cod')}
                  className={`p-2 rounded-xl border text-center font-bold ${paymentMethod === 'cod' ? 'bg-black text-white border-black' : 'bg-white border-gray-200'}`}
                >
                  Cash
                </button>
              </div>
            </div>

            {checkoutError && (
              <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-[11px] font-bold text-red-700 mb-2">
                {checkoutError}
              </div>
            )}

            {/* Place Order Button */}
            <button
              type="button"
              onClick={handlePlaceOrder}
              disabled={submittingOrder}
              className="w-full py-3.5 rounded-2xl bg-vride-yellow text-black font-extrabold text-sm shadow-yellow-glow hover:bg-yellow-400 disabled:opacity-60 transition active:scale-98"
            >
              {submittingOrder
                ? 'Placing Order...'
                : paymentMethod === 'cod'
                  ? `Place Order · ₹${total} (Cash)`
                  : `Pay ₹${total} & Place Order`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
export default RestaurantDetail;
