import React, { useState, useEffect, useRef } from 'react';
import {
  LayoutDashboard, Radio, Users, Utensils, Bike, ShoppingBag, Package, Car,
  Wallet, FileBarChart, MessageSquare, ShieldCheck, Settings, History,
  Search, Bell, Menu, X, Plus, Edit3, Trash2, MapPin, Clock, Eye,
  CheckCircle2, Download, Phone, RefreshCw, LogOut, Globe, DollarSign,
  ArrowLeft, ChevronRight, Send
} from 'lucide-react';
import MapComponent from '../common/MapComponent';
import AdminApprovalsModule from './AdminApprovalsModule';
import AdminBoundariesModule from './AdminBoundariesModule';
import CustomSelect from '../common/CustomSelect';
import { FALLBACK_INDIA_CATALOG } from '../../utils/boundaryHelper';

const formatIndianPhone = (raw) => {
  const str = String(raw || '').trim();
  if (!str || str === '-') return '-';
  const digits = str.replace(/\D/g, '');
  if (digits.length === 10) return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  if (digits.length === 12 && digits.startsWith('91')) return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  return str.startsWith('+') ? str : `+91 ${str}`;
};

const resolveCityStateLabel = (cityName) => {
  const cLower = String(cityName || '').trim().toLowerCase();
  if (!cLower) return 'Hyderabad, Telangana';
  for (const st of FALLBACK_INDIA_CATALOG) {
    if (st.cities.some((c) => c.city.toLowerCase() === cLower)) {
      return `${cityName}, ${st.state}`;
    }
  }
  return cityName;
};
import { apiRequest, strictApiRequest, uploadMediaToS3 } from '../../services/api';

export const AdminDashboard = ({ onLogout }) => {
  const mainScrollRef = useRef(null);
  const restVerifyRef = useRef(null);
  const riderVerifyRef = useRef(null);
  const [activeNav, setActiveNav] = useState('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [cityFilter, setCityFilter] = useState('All Cities');
  const [globalSearch, setGlobalSearch] = useState('');
  const [toast, setToast] = useState('');

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  // --- DATA STATES ---
  const [adminStats, setAdminStats] = useState(null);
  const [blockedCustomerIds, setBlockedCustomerIds] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('vride_admin_blocked_users') || '[]');
    } catch {
      return [];
    }
  });
  const [customers, setCustomers] = useState([]);
  const [selectedCustomer, setSelectedCustomer] = useState(null);

  const [restaurants, setRestaurants] = useState([]);
  const [restTab, setRestTab] = useState('all');
  const [restCuisineFilter, setRestCuisineFilter] = useState('all');
  const [selectedRest, setSelectedRest] = useState(null);
  const [selectedRestDocs, setSelectedRestDocs] = useState([]);
  const [selectedRestDocsLoading, setSelectedRestDocsLoading] = useState(false);

  useEffect(() => {
    if (!selectedRest) {
      setSelectedRestDocs([]);
      return;
    }
    let active = true;
    const appId = selectedRest.applicationId || selectedRest.id;
    setSelectedRestDocsLoading(true);
    strictApiRequest(`/admin/applications/${appId}/documents`)
      .then((res) => {
        if (!active) return;
        setSelectedRestDocs(res?.success && Array.isArray(res.data) ? res.data : []);
      })
      .finally(() => {
        if (active) setSelectedRestDocsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedRest?.id]);

  const [riders, setRiders] = useState([]);
  const [riderTab, setRiderTab] = useState('all');
  const [riderVehicleFilter, setRiderVehicleFilter] = useState('all');
  const [selectedRider, setSelectedRider] = useState(null);
  const [selectedRiderDocs, setSelectedRiderDocs] = useState([]);
  const [selectedRiderDocsLoading, setSelectedRiderDocsLoading] = useState(false);
  const [selectedLiveRiderId, setSelectedLiveRiderId] = useState(null);

  useEffect(() => {
    if (!selectedRider) {
      setSelectedRiderDocs([]);
      return;
    }
    let active = true;
    const appId = selectedRider.applicationId || selectedRider.id;
    setSelectedRiderDocsLoading(true);
    strictApiRequest(`/admin/applications/${appId}/documents`)
      .then((res) => {
        if (!active) return;
        setSelectedRiderDocs(res?.success && Array.isArray(res.data) ? res.data : []);
      })
      .finally(() => {
        if (active) setSelectedRiderDocsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedRider?.id]);

  const [foodOrders, setFoodOrders] = useState([]);
  const [selectedFoodOrder, setSelectedFoodOrder] = useState(null);
  const [foodTab, setFoodTab] = useState('all');
  const [foodPage, setFoodPage] = useState(1);

  const [parcels, setParcels] = useState([]);
  const [parcelTab, setParcelTab] = useState('all');
  const [parcelPage, setParcelPage] = useState(1);
  const [selectedParcel, setSelectedParcel] = useState(null);

  const [rides, setRides] = useState([]);
  const [rideTab, setRideTab] = useState('all');
  const [ridePage, setRidePage] = useState(1);
  const [liveRiderSearch, setLiveRiderSearch] = useState('');
  const [liveRiderStatus, setLiveRiderStatus] = useState('online'); // 'online' | 'on_trip' | 'all'
  const [liveRiderVehicle, setLiveRiderVehicle] = useState('all'); // 'all' | 'bike' | 'auto' | 'car'
  const [selectedRide, setSelectedRide] = useState(null);

  const [financeTab, setFinanceTab] = useState('overview');
  const [revenueServiceFilter, setRevenueServiceFilter] = useState('all'); // 'all' | 'food' | 'ride' | 'parcel'
  const [refundStatusFilter, setRefundStatusFilter] = useState('all'); // 'all' | 'pending' | 'processed'
  const [payouts, setPayouts] = useState([]);
  const [processedRefundIds, setProcessedRefundIds] = useState([]);
  const [refundModal, setRefundModal] = useState(null);
  const [withdrawalModal, setWithdrawalModal] = useState(null);
  const [bankApprovalForm, setBankApprovalForm] = useState({
    holderName: '',
    bankName: '',
    accountNumber: '',
    ifscCode: '',
    error: ''
  });

  const [tickets, setTickets] = useState([]);
  const [reportDatePreset, setReportDatePreset] = useState('all'); // 'today' | '7d' | '30d' | 'all' | 'custom'
  const [reportStartDate, setReportStartDate] = useState('');
  const [reportEndDate, setReportEndDate] = useState('');
  const [restDatePreset, setRestDatePreset] = useState('all');
  const [restStartDate, setRestStartDate] = useState('');
  const [restEndDate, setRestEndDate] = useState('');
  const [riderDatePreset, setRiderDatePreset] = useState('all');
  const [riderStartDate, setRiderStartDate] = useState('');
  const [riderEndDate, setRiderEndDate] = useState('');
  const [previewReportKey, setPreviewReportKey] = useState('orders');
  const [previewModalOpen, setPreviewModalOpen] = useState(false);

  const [adminAccounts, setAdminAccounts] = useState([]);
  const [newAdmin, setNewAdmin] = useState({ name: '', email: '', role: 'Support Admin', city: 'All Cities' });

  const [auditLogs, setAuditLogs] = useState([]);

  const [settings, setSettings] = useState({
    platformName: 'V RIDE',
    supportPhone: '1800-200-8743',
    restaurantCommission: 15,
    riderCommission: 10,
    baseFareBike: 25,
    perKmBike: 8,
    cities: 'Hyderabad, Vijayawada, Guntur',
    autoSurgeEnabled: true,
    rainSurgeMultiplier: 1.25,
    demandSurgeMultiplier: 1.3,
    peakSurgeMultiplier: 1.15
  });
  const [autoSurgeStatus, setAutoSurgeStatus] = useState(null);

  // CMS, Pricing Rules & Push Broadcast States
  const [banners, setBanners] = useState([]);
  const [newBanner, setNewBanner] = useState({ title: '', subtitle: '', button_text: 'Order Now', code: '', service: 'food', image: '' });
  const [bannerUploading, setBannerUploading] = useState(false);
  const [editingBannerId, setEditingBannerId] = useState(null);
  const [coupons, setCoupons] = useState([]);
  const [newCoupon, setNewCoupon] = useState({ code: '', title: '', discount_type: 'percent', discount_value: 20, min_order: 199, max_discount: 100 });
  const [editingCouponId, setEditingCouponId] = useState(null);
  const [pricingRules, setPricingRules] = useState([]);
  const [newPricingRule, setNewPricingRule] = useState({ service: 'bike', name: '', base_fare: 25, per_km_rate: 10, min_fare: 30, surge_multiplier: 1.0, commission_percent: 15 });
  const [editingRuleId, setEditingRuleId] = useState(null);
  const [marketingTab, setMarketingTab] = useState('banners');
  const [bannerAudienceFilter, setBannerAudienceFilter] = useState('all');
  const [showBannerModal, setShowBannerModal] = useState(false);
  const [showCouponModal, setShowCouponModal] = useState(false);
  const [broadcastForm, setBroadcastForm] = useState({
    title: '',
    message: '',
    targetRole: 'all',
    channels: ['in_app']
  });

  // Generic Add/Edit Modal
  const [modal, setModal] = useState({ open: false, type: '', data: {} });
  const [actionDialog, setActionDialog] = useState(null);
  const [actionInput, setActionInput] = useState('');
  const [actionError, setActionError] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [foodCategories, setFoodCategories] = useState([]);
  const [newFoodCategory, setNewFoodCategory] = useState('');
  const [editingFoodCatId, setEditingFoodCatId] = useState(null);
  const [editingFoodCatName, setEditingFoodCatName] = useState('');
  const [categoryRequests, setCategoryRequests] = useState([]);
  const [vendorPromos, setVendorPromos] = useState({ offers: [], coupons: [] });
  const [selectedSupportTicketId, setSelectedSupportTicketId] = useState(null);
  const [supportReplyDraft, setSupportReplyDraft] = useState('');
  const [resolvingTicket, setResolvingTicket] = useState(false);

  const [onboardingApps, setOnboardingApps] = useState([]);

  const normalizeTicket = (t) => ({
    ...t,
    userType: t.userType || t.role || 'Customer',
    userName: t.userName || t.user_name || 'User',
    category: t.category || 'General',
    subject: t.subject || '',
    message: t.message || '',
    priority: t.priority || 'Medium',
    status: t.status || 'open',
    adminReply: t.adminReply || t.admin_reply || ''
  });

  const normalizeAudit = (a) => ({
    ...a,
    admin: a.admin || a.admin_name || 'Admin',
    record: a.record || a.related_record || '-',
    time: a.time || (a.created_at ? new Date(a.created_at).toLocaleString('en-IN') : 'Recent')
  });

  const normalizeCustomer = (u) => ({
    ...u,
    name: u.name || 'Customer',
    phone: formatIndianPhone(u.phone),
    email: u.email || '',
    city: u.city || 'Hyderabad',
    orders: Number(u.orders ?? 0),
    rides: Number(u.rides ?? 0),
    walletBalance: Number(u.wallet_balance ?? 0),
    spent: Number(u.spent ?? 0),
    status: blockedCustomerIds.includes(u.id) ? 'blocked' : (u.status || 'active')
  });

  const normalizePayout = (w) => ({
    ...w,
    type: w.type || 'rider',
    riderId: w.riderId || w.partner_id || '-',
    rider: w.rider || w.partner_name || '-',
    amount: Number(w.amount ?? 0),
    method: w.method || w.bank_account || 'Bank',
    date: w.date || (w.requested_at || w.created_at ? new Date(w.requested_at || w.created_at).toLocaleDateString('en-IN') : 'Recent'),
    status: w.status ? w.status.charAt(0).toUpperCase() + w.status.slice(1).toLowerCase() : 'Pending'
  });

  const normalizeRide = (r) => ({
    ...r,
    customer: r.customer || r.user_name || '-',
    pickup: r.pickup || r.pickup_location || '-',
    drop: r.drop || r.drop_location || '-',
    rider: r.rider || r.assigned_rider_id || r.partner_id || r.partner_name || '-',
    vehicle: r.vehicle || r.vehicle_type || 'Bike',
    fare: Number(r.fare ?? 0),
    payment: r.payment || r.payment_method || 'UPI',
    status: r.status || 'searching',
    createdAtMs: r.created_at ? new Date(r.created_at).getTime() : Date.now()
  });

  const normalizeFoodOrder = (o) => ({
    ...o,
    restaurant: o.restaurant || o.restaurant_name || '-',
    restaurantId: o.restaurantId || o.restaurant_id || '',
    customer: o.customer || o.user_name || '-',
    pickup: o.pickup || o.restaurant_name || '-',
    drop: o.drop || o.delivery_address || '-',
    rider: o.rider || o.assigned_rider_id || o.partner_id || o.partner_name || '-',
    fare: Number(o.fare ?? o.total ?? 0),
    deliveryFee: Number(o.delivery_fee ?? 40),
    foodBase: o.total != null ? Math.max(0, Number(o.total) - Number(o.delivery_fee ?? 40)) : Number(o.subtotal ?? o.fare ?? 0),
    payment: o.payment || o.payment_method || 'UPI',
    status: o.status || 'placed',
    createdAtMs: o.created_at ? new Date(o.created_at).getTime() : Date.now()
  });

  const normalizeParcel = (p) => ({
    ...p,
    sender: p.sender || p.sender_name || '-',
    receiver: p.receiver || p.receiver_name || '-',
    pickup: p.pickup || p.pickup_address || '-',
    drop: p.drop || p.drop_address || '-',
    rider: p.rider || p.partner_id || p.partner_name || '-',
    type: p.type || p.package_type || p.package_size || 'Parcel',
    amount: Number(p.amount ?? p.fare ?? 0),
    payment: p.payment || p.payment_method || 'UPI',
    status: p.status || 'searching',
    createdAtMs: p.created_at ? new Date(p.created_at).getTime() : Date.now()
  });

  const normalizeRestaurant = (r) => ({
    ...r,
    name: r.name || 'Restaurant',
    owner: r.owner || 'Owner',
    area: r.area || r.address || 'Hyderabad',
    city: r.city || 'Hyderabad',
    cuisine: r.cuisine || (Array.isArray(r.cuisines) ? r.cuisines.join(', ') : 'Multi Cuisine'),
    appliedOn: r.appliedOn || (r.created_at ? new Date(r.created_at).toLocaleDateString('en-IN') : 'Recent'),
    status: r.status || 'pending',
    bankDetails: r.bankDetails || r.bank_details || null,
    docs: Array.isArray(r.docs) ? r.docs : ['FSSAI', 'GST', 'Bank']
  });

  const normalizeRider = (r) => ({
    ...r,
    name: r.name || 'Rider',
    city: r.city || 'Hyderabad',
    phone: formatIndianPhone(r.phone),
    vehicle: r.vehicle || r.vehicle_type || 'Bike',
    vehicleNo: r.vehicleNo || r.vehicle_number || '-',
    appliedOn: r.appliedOn || (r.created_at ? new Date(r.created_at).toLocaleDateString('en-IN') : 'Recent'),
    services: Array.isArray(r.services) ? r.services : ['Food', 'Parcel', 'Rides'],
    status: r.status || 'pending',
    online: r.online ?? r.is_online ?? false,
    bankDetails: r.bankDetails || r.bank_details || null,
    cashCollected: Number(r.cash_collected ?? r.cashCollected ?? 0)
  });

  const syncAll = async () => {
    const [
      statsRes,
      ticketsRes,
      adminsRes,
      auditRes,
      onboardRes,
      trackingRes,
      ordersRes,
      usersRes,
      payoutsRes,
      restListRes,
      partnersRes,
      bannersRes,
      couponsRes,
      pricingRes,
      autoSurgeRes,
      foodCatsRes,
      catReqsRes,
      vendorPromosRes
    ] = await Promise.all([
      apiRequest('/admin/stats'),
      apiRequest('/support/tickets'),
      apiRequest('/admin/accounts'),
      apiRequest('/admin/audit-logs'),
      apiRequest('/admin/onboarding'),
      apiRequest('/tracking/active'),
      apiRequest('/admin/orders'),
      apiRequest('/admin/users'),
      apiRequest('/admin/payouts'),
      apiRequest('/admin/restaurants'),
      apiRequest('/admin/partners'),
      apiRequest('/admin/banners'),
      apiRequest('/admin/coupons'),
      apiRequest('/admin/pricing-rules'),
      apiRequest('/admin/auto-surge-status'),
      apiRequest('/admin/food-categories'),
      apiRequest('/admin/category-requests'),
      apiRequest('/admin/vendor-promos')
    ]);
    if (statsRes?.success && statsRes.stats) setAdminStats(statsRes.stats);
    if (ticketsRes?.success && Array.isArray(ticketsRes.data)) setTickets(ticketsRes.data.map(normalizeTicket));
    if (adminsRes?.success && Array.isArray(adminsRes.data)) setAdminAccounts(adminsRes.data);
    if (auditRes?.success && Array.isArray(auditRes.data)) setAuditLogs(auditRes.data.map(normalizeAudit));
    if (usersRes?.success && Array.isArray(usersRes.data)) setCustomers(usersRes.data.map(normalizeCustomer));
    if (payoutsRes?.success && Array.isArray(payoutsRes.data)) setPayouts(payoutsRes.data.map(normalizePayout));
    if (bannersRes?.success && Array.isArray(bannersRes.data)) setBanners(bannersRes.data);
    if (couponsRes?.success && Array.isArray(couponsRes.data)) setCoupons(couponsRes.data);
    if (pricingRes?.success && Array.isArray(pricingRes.data)) setPricingRules(pricingRes.data);
    if (autoSurgeRes?.success && autoSurgeRes.data) setAutoSurgeStatus(autoSurgeRes.data);
    if (foodCatsRes?.success && Array.isArray(foodCatsRes.data)) setFoodCategories(foodCatsRes.data);
    if (catReqsRes?.success && Array.isArray(catReqsRes.data)) setCategoryRequests(catReqsRes.data);
    if (vendorPromosRes?.success && vendorPromosRes.data) setVendorPromos(vendorPromosRes.data);
    if (ordersRes?.success && ordersRes.data) {
      if (Array.isArray(ordersRes.data.rides)) setRides(ordersRes.data.rides.map(normalizeRide));
      if (Array.isArray(ordersRes.data.foodOrders)) {
        const mappedFood = ordersRes.data.foodOrders.map(normalizeFoodOrder);
        setFoodOrders(mappedFood);
        setSelectedFoodOrder((prev) => (prev ? mappedFood.find((x) => x.id === prev.id) || null : null));
      }
      if (Array.isArray(ordersRes.data.parcels)) setParcels(ordersRes.data.parcels.map(normalizeParcel));
    }

    let nextRestaurants = [];
    if (restListRes?.success && Array.isArray(restListRes.data)) {
      nextRestaurants = restListRes.data.map(normalizeRestaurant);
    }
    let nextRiders = [];
    if (partnersRes?.success && Array.isArray(partnersRes.data)) {
      nextRiders = partnersRes.data.map(normalizeRider);
    }
    if (onboardRes?.success && onboardRes.data) {
      setOnboardingApps(onboardRes.data.all || []);
      const apiRest = (onboardRes.data.restaurants || []).map(normalizeRestaurant);
      if (apiRest.length > 0) {
        const seen = new Set(nextRestaurants.map((x) => x.id));
        nextRestaurants = [...nextRestaurants, ...apiRest.filter((x) => !seen.has(x.id))];
      }
      const apiRiders = (onboardRes.data.riders || []).map(normalizeRider);
      if (apiRiders.length > 0) {
        const seenRiders = new Set(nextRiders.map((x) => x.id));
        nextRiders = [...nextRiders, ...apiRiders.filter((x) => !seenRiders.has(x.id))];
      }
    }
    if (nextRestaurants.length > 0) {
      setRestaurants(nextRestaurants);
    }

    if (trackingRes?.success && trackingRes.data?.riders?.length) {
      const trackMap = new Map(trackingRes.data.riders.map((r) => [r.id, normalizeRider(r)]));
      nextRiders = nextRiders.length > 0
        ? nextRiders.map((r) => {
            if (!trackMap.has(r.id)) return r;
            const tr = trackMap.get(r.id);
            return normalizeRider({
              ...r,
              ...tr,
              cashCollected: r.cashCollected ?? tr.cashCollected,
              bankDetails: r.bankDetails || tr.bankDetails,
              created_at: r.created_at
            });
          })
        : Array.from(trackMap.values());
    }
    if (nextRiders.length > 0) {
      setRiders(nextRiders);
      setSelectedRider((sr) => (sr ? nextRiders.find((x) => x.id === sr.id) || null : null));
    }
  };

  const handleManualRefresh = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    try {
      await Promise.all([
        syncAll(),
        new Promise((resolve) => setTimeout(resolve, 280))
      ]);
      showToast('Refreshed live operations data');
    } finally {
      setIsRefreshing(false);
    }
  };

  const submitOnboardingDecision = async (type, item, decision, remarks = '') => {
    const targetId = item.targetId || item.id;
    const res = await strictApiRequest(`/admin/onboarding/${type}/${targetId}/decision`, {
      method: 'PUT',
      body: JSON.stringify({ decision: decision === 'rejected' ? 'declined' : decision, remarks })
    });
    if (!res?.success) {
      showToast(res?.message || 'Failed to update status in database');
      return;
    }

    if (type === 'restaurant') {
      setRestaurants((p) => p.map((x) => (x.id === item.id ? { ...x, status: res.status } : x)));
      setSelectedRest((p) => (p ? { ...p, status: res.status } : p));
      addAudit(`${res.status} Restaurant`, 'Restaurants', item.id);
    } else {
      setRiders((p) => p.map((x) => (x.id === item.id ? { ...x, status: res.status } : x)));
      setSelectedRider((p) => (p ? { ...p, status: res.status } : p));
      addAudit(`${res.status} Rider`, 'Riders', item.id);
    }
    await syncAll();
    showToast(`${item.name} ${res.status}!`);
  };

  const handleOnboardingDecision = (type, item, decision) => {
    if (decision === 'rejected' || decision === 'declined') {
      setActionInput('');
      setActionError('');
      setActionDialog({
        mode: 'input',
        title: `Reject ${item.name}`,
        label: 'Mandatory rejection reason',
        placeholder: 'Enter reason for rejection...',
        confirmText: 'Reject Application',
        danger: true,
        onConfirm: async (val) => {
          if (!val.trim()) {
            setActionError('Rejection reason is required.');
            return false;
          }
          await submitOnboardingDecision(type, item, 'rejected', val.trim());
          return true;
        }
      });
      return;
    }
    submitOnboardingDecision(type, item, decision, '');
  };

  useEffect(() => {
    apiRequest('/admin/settings').then((res) => {
      if (res?.success && res.data && Object.keys(res.data).length > 0) {
        setSettings((prev) => ({ ...prev, ...res.data }));
      }
    });
    syncAll();
    const timer = setInterval(syncAll, 15000);
    return () => clearInterval(timer);
  }, []);

  const searchQ = globalSearch.trim().toLowerCase();
  const restaurantCityByKey = new Map();
  restaurants.forEach((r) => {
    const resolved = r.city || r.area || 'Hyderabad';
    if (r.id) restaurantCityByKey.set(String(r.id), resolved);
    if (r.name) restaurantCityByKey.set(String(r.name).toLowerCase(), resolved);
  });

  const resolveItemLocationText = (item, includeOrderFallback = false) => {
    const restLoc =
      (item.restaurantId && restaurantCityByKey.get(String(item.restaurantId))) ||
      (item.restaurant && restaurantCityByKey.get(String(item.restaurant).toLowerCase())) ||
      '';
    const raw = [item.city, item.area, item.address, item.pickup, item.drop, restLoc]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    if (raw.trim()) return raw;
    return includeOrderFallback ? 'hyderabad' : '';
  };

  const allOperatingCities = Array.from(
    new Set([
      ...String(settings.cities || '').split(',').map((c) => c.trim()).filter(Boolean),
      ...FALLBACK_INDIA_CATALOG.flatMap((st) => (st.cities || []).map((c) => c.city)),
      ...riders.map((r) => String(r.city || '').trim()).filter(Boolean),
      ...restaurants.map((r) => String(r.city || '').trim()).filter(Boolean)
    ])
  ).sort((a, b) => a.localeCompare(b));

  const matchesCity = (item, includeOrderFallback = false) => {
    if (cityFilter === 'All Cities') return true;
    const loc = resolveItemLocationText(item, includeOrderFallback);
    if (!loc) return true;
    const target = cityFilter.toLowerCase();
    if (loc.includes(target)) return true;
    const knownCities = allOperatingCities.map((c) => c.toLowerCase());
    const matchedKnown = knownCities.find((c) => loc.includes(c));
    if (matchedKnown) return matchedKnown === target;
    if (includeOrderFallback) return target === 'hyderabad';
    return false;
  };

  const matchesFilter = (item, fields = [], cityScoped = false) => {
    if (!matchesCity(item, cityScoped)) return false;
    if (!searchQ) return true;
    return fields.some((f) => String(item[f] || '').toLowerCase().includes(searchQ));
  };

  const isCustomerMatch = (rec, customer, fallbackNameField) => {
    if (rec.user_id && customer.id) return rec.user_id === customer.id;
    const recName = String(rec[fallbackNameField] || '').trim().toLowerCase();
    const custName = String(customer.name || '').trim().toLowerCase();
    return Boolean(recName && custName && recName === custName);
  };

  const enrichedCustomers = customers.map((c) => {
    const custFood = foodOrders.filter((o) => isCustomerMatch(o, c, 'customer'));
    const custParcels = parcels.filter((p) => isCustomerMatch(p, c, 'sender'));
    const custRides = rides.filter((r) => isCustomerMatch(r, c, 'customer'));
    const validSum = (arr, amtKey) =>
      arr
        .filter((x) => ['completed', 'delivered'].includes(String(x.status || '').toLowerCase()))
        .reduce((s, x) => s + Number(x[amtKey] || 0), 0);
    return {
      ...c,
      orders: custFood.length + custParcels.length,
      rides: custRides.length,
      spent: validSum(custFood, 'fare') + validSum(custParcels, 'amount') + validSum(custRides, 'fare'),
      foodHistory: custFood,
      parcelHistory: custParcels,
      rideHistory: custRides
    };
  });

  const filteredCustomers = enrichedCustomers.filter((c) => matchesFilter(c, ['id', 'name', 'phone', 'email', 'city']));
  const filteredRestaurants = restaurants.filter((r) => matchesFilter(r, ['id', 'name', 'owner', 'area', 'city', 'cuisine']));
  const filteredRiders = riders.filter((r) => matchesFilter(r, ['id', 'name', 'phone', 'city', 'vehicle', 'vehicleNo']));
  const filteredFoodOrders = foodOrders.filter((o) => matchesFilter(o, ['id', 'restaurant', 'customer', 'pickup', 'drop', 'rider', 'status'], true));
  const filteredParcels = parcels.filter((p) => matchesFilter(p, ['id', 'sender', 'receiver', 'pickup', 'drop', 'rider', 'type', 'status'], true));
  const filteredRides = rides.filter((r) => matchesFilter(r, ['id', 'customer', 'pickup', 'drop', 'rider', 'vehicle', 'status'], true));
  const filteredPayouts = payouts.filter((w) => matchesFilter(w, ['id', 'rider', 'riderId', 'method', 'status']));
  const filteredTickets = tickets.filter((t) => matchesFilter(t, ['id', 'userName', 'category', 'subject', 'message', 'status']));
  const filteredAuditLogs = auditLogs.filter((l) => matchesFilter(l, ['id', 'admin', 'action', 'module', 'record']));

  const cityCustomers = customers.filter((c) => matchesCity(c));
  const cityRestaurants = restaurants.filter((r) => matchesCity(r));
  const cityRiders = riders.filter((r) => matchesCity(r));
  const cityFoodOrders = foodOrders.filter((o) => matchesCity(o, true));
  const cityParcels = parcels.filter((p) => matchesCity(p, true));
  const cityRides = rides.filter((r) => matchesCity(r, true));

  const riderWithdrawals = filteredPayouts.filter((w) => w.type !== 'vendor');
  const vendorPayoutHistory = filteredPayouts.filter((w) => w.type === 'vendor');

  const computedSettlements = (() => {
    const map = new Map();
    const commRate = Number(settings.restaurantCommission ?? 15) / 100;
    cityFoodOrders
      .filter((o) => ['delivered', 'completed'].includes(String(o.status).toLowerCase()))
      .forEach((o) => {
        const key = o.restaurant || 'Restaurant';
        const cur = map.get(key) || {
          id: 'SET_' + key.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase(),
          restaurantId: o.restaurantId || key,
          restaurant: key,
          orders: 0,
          gross: 0,
          commission: 0
        };
        const orderFoodBase = Number(o.foodBase ?? o.fare ?? 0);
        cur.orders += 1;
        cur.gross += orderFoodBase;
        cur.commission += Math.round(orderFoodBase * commRate);
        map.set(key, cur);
      });
    return Array.from(map.values()).map((s) => {
      const net = Math.max(0, s.gross - s.commission);
      const paidEntry = vendorPayoutHistory.find(
        (p) => ['Approved', 'Paid', 'Settled'].includes(p.status) && (p.rider === s.restaurant || p.riderId === s.restaurantId)
      );
      return {
        ...s,
        net,
        status: paidEntry ? 'Paid' : 'Pending'
      };
    });
  })();

  const isPrepaidRefundable = (paymentMethod) => {
    const pm = String(paymentMethod || '').trim().toLowerCase();
    return ['upi', 'razorpay', 'online', 'wallet', 'card', 'netbanking'].includes(pm);
  };
  const derivedRefunds = [
    ...foodOrders
      .filter((o) => ['cancelled', 'rejected', 'refunded'].includes(String(o.status).toLowerCase()) && isPrepaidRefundable(o.payment))
      .map((o) => ({
        id: 'REF_' + o.id,
        orderType: 'food',
        orderId: o.id,
        userId: o.userId || o.user_id || '',
        customer: o.customer,
        phone: o.user_phone || '',
        amount: o.fare,
        reason: `Food order ${o.status}`,
        method: o.payment,
        status: o.status === 'refunded' || processedRefundIds.includes(o.id) ? 'Processed' : 'Pending'
      })),
    ...parcels
      .filter((p) => ['cancelled', 'refunded'].includes(String(p.status).toLowerCase()) && isPrepaidRefundable(p.payment))
      .map((p) => ({
        id: 'REF_' + p.id,
        orderType: 'parcel',
        orderId: p.id,
        userId: p.userId || p.user_id || '',
        customer: p.sender,
        phone: p.sender_phone || '',
        amount: p.amount,
        reason: `Parcel ${p.status}`,
        method: p.payment,
        status: p.status === 'refunded' || processedRefundIds.includes(p.id) ? 'Processed' : 'Pending'
      })),
    ...rides
      .filter((r) => ['cancelled', 'refunded'].includes(String(r.status).toLowerCase()) && isPrepaidRefundable(r.payment))
      .map((r) => ({
        id: 'REF_' + r.id,
        orderType: 'ride',
        orderId: r.id,
        userId: r.userId || r.user_id || '',
        customer: r.customer,
        phone: r.user_phone || '',
        amount: r.fare,
        reason: `Ride ${r.status}`,
        method: r.payment,
        status: r.status === 'refunded' || processedRefundIds.includes(r.id) ? 'Processed' : 'Pending'
      }))
  ];

  const isCancelledForQueue = (st) => ['cancelled', 'rejected', 'refunded'].includes(String(st || '').toLowerCase());
  const isCompletedForQueue = (item) => ['completed', 'delivered'].includes(String(item?.status || '').toLowerCase());
  const unassignedJobs = [
    ...cityFoodOrders
      .filter((o) => !isCancelledForQueue(o.status) && !isCompletedForQueue(o) && (o.rider === '-' || ['placed', 'unassigned', 'ready', 'ready_for_pickup'].includes(String(o.status).toLowerCase())))
      .map((o) => ({ id: o.id, orderType: 'food', type: 'FOOD', area: `${o.pickup} → ${o.drop}` })),
    ...cityParcels
      .filter((p) => !isCancelledForQueue(p.status) && !isCompletedForQueue(p) && p.rider === '-' && ['searching', 'pending'].includes(String(p.status).toLowerCase()))
      .map((p) => ({ id: p.id, orderType: 'parcel', type: 'PARCEL', area: `${p.pickup} → ${p.drop}` })),
    ...cityRides
      .filter((r) => !isCancelledForQueue(r.status) && !isCompletedForQueue(r) && r.rider === '-' && ['searching', 'pending'].includes(String(r.status).toLowerCase()))
      .map((r) => ({ id: r.id, orderType: 'ride', type: 'RIDE', area: `${r.pickup} → ${r.drop}` }))
  ];

  const resolveRiderDisplay = (riderVal) => {
    const raw = String(riderVal || '').trim();
    if (!raw || raw === '-') return '-';
    const match = riders.find(
      (x) =>
        String(x.id || '').toLowerCase() === raw.toLowerCase() ||
        String(x.name || '').toLowerCase() === raw.toLowerCase()
    );
    if (!match) return raw;
    return match.name ? `${match.name} (${match.id})` : raw;
  };

  const isCompletedOrder = (item) => ['completed', 'delivered'].includes(String(item?.status || '').toLowerCase());
  const isItemInDatePreset = (rawItem, preset, startStr, endStr) => {
    if (!preset || preset === 'all') return true;
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const ts = rawItem?.createdAtMs || (rawItem?.created_at ? new Date(rawItem.created_at).getTime() : rawItem?.requested_at ? new Date(rawItem.requested_at).getTime() : 0);
    if (!ts) return true;
    if (preset === 'today') return ts >= startOfToday;
    if (preset === '7d') return ts >= startOfToday - 6 * 86400000;
    if (preset === '30d') return ts >= startOfToday - 29 * 86400000;
    if (preset === 'custom') {
      const sTs = startStr ? new Date(`${startStr}T00:00:00`).getTime() : null;
      const eTs = endStr ? new Date(`${endStr}T23:59:59.999`).getTime() : null;
      if (sTs && ts < sTs) return false;
      if (eTs && ts > eTs) return false;
    }
    return true;
  };
  const isAllCities = cityFilter === 'All Cities';
  const totalFoodRevenue = foodOrders.filter(isCompletedOrder).reduce((s, o) => s + Number(o.fare || 0), 0);
  const totalParcelRevenue = parcels.filter(isCompletedOrder).reduce((s, p) => s + Number(p.amount || 0), 0);
  const totalRideRevenue = rides.filter(isCompletedOrder).reduce((s, r) => s + Number(r.fare || 0), 0);
  const combinedRevenue = adminStats?.totalRevenue ?? (totalFoodRevenue + totalParcelRevenue + totalRideRevenue);
  const combinedBookingsCount =
    adminStats
      ? Number(adminStats.totalFoodOrders || 0) + Number(adminStats.totalParcels || 0) + Number(adminStats.totalRides || 0)
      : foodOrders.length + parcels.length + rides.length;

  const cityFoodRevenue = cityFoodOrders.filter(isCompletedOrder).reduce((s, o) => s + Number(o.fare || 0), 0);
  const cityParcelRevenue = cityParcels.filter(isCompletedOrder).reduce((s, p) => s + Number(p.amount || 0), 0);
  const cityRideRevenue = cityRides.filter(isCompletedOrder).reduce((s, r) => s + Number(r.fare || 0), 0);
  const dashboardFoodCount = isAllCities ? (adminStats?.totalFoodOrders ?? foodOrders.length) : cityFoodOrders.length;
  const dashboardParcelCount = isAllCities ? (adminStats?.totalParcels ?? parcels.length) : cityParcels.length;
  const dashboardRideCount = isAllCities ? (adminStats?.totalRides ?? rides.length) : cityRides.length;
  const dashboardCombinedRevenue = isAllCities ? combinedRevenue : (cityFoodRevenue + cityParcelRevenue + cityRideRevenue);
  const dashboardCombinedBookings = isAllCities ? combinedBookingsCount : (cityFoodOrders.length + cityParcels.length + cityRides.length);
  const dashboardUsersCount = isAllCities ? (adminStats?.totalUsers ?? customers.length) : cityCustomers.length;
  const dashboardRestaurantsCount = isAllCities ? (adminStats?.totalRestaurants ?? restaurants.length) : cityRestaurants.length;
  const dashboardRidersCount = isAllCities ? (adminStats?.totalPartners ?? riders.length) : cityRiders.length;
  const dashboardOnlineRidersCount = isAllCities
    ? (adminStats?.onlinePartners ?? riders.filter((r) => r.online).length)
    : cityRiders.filter((r) => r.online).length;
  const dashboardPendingApprovals =
    cityRestaurants.filter((r) => r.status === 'pending').length +
    cityRiders.filter((r) => r.status === 'pending').length;

  const CITY_MAP_CONFIG = {
    Hyderabad: {
      pickupCoords: [17.4948, 78.3578],
      dropCoords: [17.4842, 78.3986],
      pickupName: 'Miyapur, Hyderabad',
      dropName: 'Kukatpally, Hyderabad'
    },
    Vijayawada: {
      pickupCoords: [16.5062, 80.6480],
      dropCoords: [16.5175, 80.6198],
      pickupName: 'Benz Circle, Vijayawada',
      dropName: 'Bus Stand, Vijayawada'
    },
    Guntur: {
      pickupCoords: [16.3067, 80.4365],
      dropCoords: [16.3008, 80.4428],
      pickupName: 'Brodipet, Guntur',
      dropName: 'Lakshmipuram, Guntur'
    }
  };
  const activeCityMap = CITY_MAP_CONFIG[cityFilter] || CITY_MAP_CONFIG.Hyderabad;
  const selectedLiveRider = filteredRiders.find((r) => r.id === selectedLiveRiderId) || null;
  const selectedRiderRoute = (() => {
    if (!selectedLiveRider) return null;
    const riderId = selectedLiveRider.id;
    const activeRide = rides.find(
      (r) =>
        (r.partner_id === riderId || r.assigned_rider_id === riderId || r.rider === riderId) &&
        !['completed', 'cancelled', 'refunded'].includes(String(r.status).toLowerCase())
    );
    const activeParcel = parcels.find(
      (p) =>
        (p.partner_id === riderId || p.rider === riderId) &&
        !['delivered', 'completed', 'cancelled'].includes(String(p.status).toLowerCase())
    );
    const activeFood = foodOrders.find(
      (o) =>
        (o.partner_id === riderId || o.assigned_rider_id === riderId || o.rider === riderId) &&
        !['delivered', 'completed', 'cancelled', 'rejected'].includes(String(o.status).toLowerCase())
    );
    const activeJob = activeRide || activeParcel || activeFood;
    if (!activeJob) return null;
    const rLat = Number(selectedLiveRider.location?.lat ?? selectedLiveRider.gps?.lat);
    const rLng = Number(selectedLiveRider.location?.lng ?? selectedLiveRider.gps?.lng);
    const pCoords =
      Array.isArray(activeRide?.pickup_coords) && activeRide.pickup_coords.length >= 2
        ? activeRide.pickup_coords.map(Number)
        : Number.isFinite(rLat) && Number.isFinite(rLng) && rLat !== 0
          ? [rLat, rLng]
          : activeCityMap.pickupCoords;
    const dCoords =
      Array.isArray(activeRide?.drop_coords) && activeRide.drop_coords.length >= 2
        ? activeRide.drop_coords.map(Number)
        : activeCityMap.dropCoords;
    return {
      pickupCoords: pCoords,
      dropCoords: dCoords,
      pickupName: activeJob.pickup || selectedLiveRider.location?.address || selectedLiveRider.city,
      dropName: activeJob.drop || 'Destination',
      vehicleType: String(selectedLiveRider.vehicle || 'bike').toLowerCase()
    };
  })();
  const selectedIdleRiderMarker =
    selectedLiveRider && !selectedRiderRoute
      ? [
        {
          id: selectedLiveRider.id,
          name: selectedLiveRider.name,
          vehicleType: selectedLiveRider.vehicle,
          lat: Number(selectedLiveRider.location?.lat ?? selectedLiveRider.gps?.lat) || activeCityMap.pickupCoords[0],
          lng: Number(selectedLiveRider.location?.lng ?? selectedLiveRider.gps?.lng) || activeCityMap.pickupCoords[1],
          address: selectedLiveRider.location?.address || `${selectedLiveRider.city} (Idle)`,
          statusLabel: `${selectedLiveRider.name} · Idle (No Active Trip)`
        }
      ]
      : null;
  const onlineFleetMarkers = filteredRiders
    .filter((r) => r.online)
    .map((r, idx) => {
      const lat = Number(r.location?.lat ?? r.gps?.lat);
      const lng = Number(r.location?.lng ?? r.gps?.lng);
      const fallbackLat = activeCityMap.pickupCoords[0] + idx * 0.004;
      const fallbackLng = activeCityMap.pickupCoords[1] + idx * 0.004;
      return {
        id: r.id,
        name: r.name,
        vehicleType: r.vehicle,
        lat: Number.isFinite(lat) && lat !== 0 ? lat : fallbackLat,
        lng: Number.isFinite(lng) && lng !== 0 ? lng : fallbackLng
      };
    });
  const totalRiderPayoutsPaid = riderWithdrawals
    .filter((w) => ['Approved', 'Paid', 'Settled'].includes(w.status))
    .reduce((s, w) => s + Number(w.amount || 0), 0);
  const totalSettlementsPaid = vendorPayoutHistory
    .filter((w) => ['Approved', 'Paid', 'Settled'].includes(w.status))
    .reduce((s, w) => s + Number(w.amount || 0), 0);
  const totalRefundsAmt = derivedRefunds.reduce((s, rf) => s + Number(rf.amount || 0), 0);
  const foodCommRate = Number(settings.restaurantCommission ?? 15) / 100;
  const riderCommRate = Number(settings.riderCommission ?? 10) / 100;
  const completedFoodForComm = (isAllCities ? foodOrders : cityFoodOrders).filter(isCompletedOrder);
  const completedParcelsForComm = (isAllCities ? parcels : cityParcels).filter(isCompletedOrder);
  const completedRidesForComm = (isAllCities ? rides : cityRides).filter(isCompletedOrder);
  const foodRevForComm = completedFoodForComm.reduce((s, o) => s + Number(o.foodBase ?? o.fare ?? 0), 0);
  const parcelRevForComm = isAllCities ? totalParcelRevenue : cityParcelRevenue;
  const rideRevForComm = isAllCities ? totalRideRevenue : cityRideRevenue;
  const foodCommTotal = completedFoodForComm.reduce((s, o) => s + Math.round(Number(o.foodBase ?? o.fare ?? 0) * foodCommRate), 0);
  const parcelCommTotal = completedParcelsForComm.reduce((s, p) => s + Math.round(Number(p.amount || 0) * riderCommRate), 0);
  const rideCommTotal = completedRidesForComm.reduce((s, r) => s + Math.round(Number(r.fare || 0) * riderCommRate), 0);
  const commissionEarned = foodCommTotal + parcelCommTotal + rideCommTotal;
  const unpaidLiveCashComm = (() => {
    const byRider = new Map();
    const isCashPay = (pm) => String(pm || '').trim().toLowerCase() === 'cash';
    completedRidesForComm.forEach((r) => {
      if (!isCashPay(r.payment)) return;
      const key = String(r.partner_id || r.assigned_rider_id || r.rider || '').trim().toLowerCase();
      if (!key || key === '-') return;
      byRider.set(key, (byRider.get(key) || 0) + Math.round(Number(r.fare || 0) * riderCommRate));
    });
    completedParcelsForComm.forEach((p) => {
      if (!isCashPay(p.payment)) return;
      const key = String(p.partner_id || p.assigned_rider_id || p.rider || '').trim().toLowerCase();
      if (!key || key === '-') return;
      byRider.set(key, (byRider.get(key) || 0) + Math.round(Number(p.amount || 0) * riderCommRate));
    });
    let unpaid = 0;
    byRider.forEach((commAmt, key) => {
      const mr = riders.find(
        (x) => String(x.id || '').toLowerCase() === key || String(x.name || '').toLowerCase() === key
      );
      const due = Number(mr?.cashCollected || 0);
      unpaid += Math.min(commAmt, due);
    });
    return unpaid;
  })();
  const receivedPlatformRevenue = Math.max(0, commissionEarned - unpaidLiveCashComm);

  const last7DaysTrend = (() => {
    const allOrders = [
      ...cityFoodOrders.filter(isCompletedOrder).map((o) => ({ ts: o.createdAtMs, amt: o.fare })),
      ...cityParcels.filter(isCompletedOrder).map((p) => ({ ts: p.createdAtMs, amt: p.amount })),
      ...cityRides.filter(isCompletedOrder).map((r) => ({ ts: r.createdAtMs, amt: r.fare }))
    ];
    const days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(Date.now() - (6 - i) * 86400000);
      return {
        key: d.toISOString().slice(0, 10),
        label: d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
        total: 0
      };
    });
    allOrders.forEach((entry) => {
      if (!entry.ts) return;
      const k = new Date(entry.ts).toISOString().slice(0, 10);
      const slot = days.find((x) => x.key === k);
      if (slot) slot.total += Number(entry.amt || 0);
    });
    return days;
  })();
  const maxTrendVal = Math.max(1, ...last7DaysTrend.map((d) => d.total));

  const calcGrowthBadge = (items, getMs = (x) => (x.created_at ? new Date(x.created_at).getTime() : x.createdAtMs || 0), getVal = () => 1) => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfYesterday = startOfToday - 86400000;
    let todayTotal = 0;
    let yesterdayTotal = 0;
    items.forEach((item) => {
      const ms = Number(getMs(item) || 0);
      const val = Number(getVal(item) || 0);
      if (!ms) return;
      if (ms >= startOfToday) todayTotal += val;
      else if (ms >= startOfYesterday && ms < startOfToday) yesterdayTotal += val;
    });
    if (todayTotal === 0 && yesterdayTotal === 0) return '+0.0%';
    if (yesterdayTotal === 0) return '+100.0%';
    const pct = ((todayTotal - yesterdayTotal) / yesterdayTotal) * 100;
    return `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`;
  };

  const calcCumulativeGrowthBadge = (items, getMs = (x) => (x.created_at ? new Date(x.created_at).getTime() : x.createdAtMs || 0)) => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const currentTotal = items.length;
    const previousTotal = items.filter((item) => {
      const ms = Number(getMs(item) || 0);
      return ms > 0 && ms < startOfToday;
    }).length;
    if (currentTotal === previousTotal) return '+0.0%';
    if (previousTotal === 0) return '+100.0%';
    const pct = ((currentTotal - previousTotal) / previousTotal) * 100;
    return `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`;
  };

  const usersGrowthPct = calcCumulativeGrowthBadge(cityCustomers);
  const restaurantsGrowthPct = calcCumulativeGrowthBadge(cityRestaurants);
  const ridersGrowthPct = calcCumulativeGrowthBadge(cityRiders);
  const allCityBookings = [
    ...cityFoodOrders.map((o) => ({ ts: o.createdAtMs, amt: o.fare })),
    ...cityParcels.map((p) => ({ ts: p.createdAtMs, amt: p.amount })),
    ...cityRides.map((r) => ({ ts: r.createdAtMs, amt: r.fare }))
  ];
  const allCityCompletedBookings = [
    ...cityFoodOrders.filter(isCompletedOrder).map((o) => ({ ts: o.createdAtMs, amt: o.fare })),
    ...cityParcels.filter(isCompletedOrder).map((p) => ({ ts: p.createdAtMs, amt: p.amount })),
    ...cityRides.filter(isCompletedOrder).map((r) => ({ ts: r.createdAtMs, amt: r.fare }))
  ];
  const bookingsGrowthPct = calcGrowthBadge(allCityBookings, (x) => x.ts);
  const revenueGrowthPct = calcGrowthBadge(allCityCompletedBookings, (x) => x.ts, (x) => x.amt);

  const doesRiderMatchJob = (r, job) => {
    const rLat = Number(r?.location?.lat ?? r?.gps?.lat ?? r?.lat);
    const rLng = Number(r?.location?.lng ?? r?.gps?.lng ?? r?.lng);
    const jCoords = Array.isArray(job?.pickup_coords) ? job.pickup_coords : Array.isArray(job?.pickupCoords) ? job.pickupCoords : null;
    if (Number.isFinite(rLat) && Number.isFinite(rLng) && jCoords && jCoords.length >= 2) {
      const jLat = Number(jCoords[0]);
      const jLng = Number(jCoords[1]);
      if (Number.isFinite(jLat) && Number.isFinite(jLng)) {
        const toRad = (v) => (v * Math.PI) / 180;
        const dLat = toRad(jLat - rLat);
        const dLng = toRad(jLng - rLng);
        const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(rLat)) * Math.cos(toRad(jLat)) * Math.sin(dLng / 2) ** 2;
        const distKm = 2 * 6371 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        if (distKm <= 65) return true;
        if (r.online || r.location?.updatedAt) return false;
      }
    }
    const jobLoc = `${job?.pickup || ''} ${job?.pickup_location || ''} ${job?.area || ''}`.toLowerCase();
    const rZone = `${r?.city || ''} ${r?.preferred_location || ''}`.toLowerCase();
    const tokens = rZone.split(',').map((t) => t.trim()).filter(Boolean);
    if (tokens.some((t) => jobLoc.includes(t))) return true;
    const jobZone = resolveCityStateLabel(job?.pickup || '').toLowerCase();
    return tokens.some((t) => jobZone.includes(t));
  };

  const handleAssignJob = async (job) => {
    const candidateRider = riders.find((r) => r.status === 'approved' && r.online && doesRiderMatchJob(r, job));
    if (!candidateRider) {
      showToast(`No online rider available near ${job.pickup || 'this pickup location'}`);
      return;
    }
    const riderId = candidateRider.id;
    const nextStatus = job.orderType === 'food' ? 'preparing' : 'accepted';
    const res = await strictApiRequest(`/admin/orders/${job.orderType}/${job.id}`, {
      method: 'PUT',
      body: JSON.stringify({ status: nextStatus, partnerId: riderId })
    });
    if (!res?.success) {
      showToast(res?.message || `Failed to update ${job.id}`);
      return;
    }
    if (job.orderType === 'food') {
      setFoodOrders((p) => p.map((x) => (x.id === job.id ? { ...x, rider: riderId, partner_id: riderId, status: nextStatus } : x)));
    } else if (job.orderType === 'parcel') {
      setParcels((p) => p.map((x) => (x.id === job.id ? { ...x, rider: riderId, partner_id: riderId, status: nextStatus } : x)));
    } else {
      setRides((p) => p.map((x) => (x.id === job.id ? { ...x, rider: riderId, partner_id: riderId, status: nextStatus } : x)));
    }
    addAudit(`Assigned Rider (${riderId})`, 'Live Ops', job.id);
    showToast(`Assigned ${job.id} to ${candidateRider?.name || riderId}`);
  };

  const addAudit = (action, moduleName, record) => {
    setAuditLogs((p) => [
      { id: 'AUD_' + Date.now(), admin: 'Operations Lead', action, module: moduleName, record, time: 'Just now' },
      ...p
    ]);
    apiRequest('/admin/audit-logs', {
      method: 'POST',
      body: JSON.stringify({ action, module: moduleName, relatedRecord: record })
    });
  };

  const handleDownloadCsv = (name, rows) => {
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${name}.csv`;
    a.click();
    showToast(`Exported ${name}.csv`);
  };

  const sidebarMenu = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'approvals', label: 'Partner & Rider Approvals', icon: CheckCircle2 },
    { id: 'live', label: 'Live Operations', icon: Radio },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'restaurants', label: 'Restaurants', icon: Utensils },
    { id: 'riders', label: 'Riders', icon: Bike },
    { id: 'food_orders', label: 'Food Orders', icon: ShoppingBag },
    { id: 'parcels', label: 'Parcels', icon: Package },
    { id: 'passenger_rides', label: 'Passenger Rides', icon: Car },
    { id: 'finance', label: 'Finance', icon: Wallet },
    { id: 'reports', label: 'Reports', icon: FileBarChart },
    { id: 'support', label: 'Support', icon: MessageSquare },
    { id: 'campaigns', label: 'Banners & Marketing', icon: Bell },
    { id: 'admin_roles', label: 'Admin & Roles', icon: ShieldCheck },
    { id: 'boundaries', label: 'Set Boundaries', icon: Globe },
    { id: 'settings', label: 'Settings', icon: Settings },
    { id: 'audit', label: 'Audit Logs', icon: History }
  ];

  const currentNavLabel = sidebarMenu.find((m) => m.id === activeNav)?.label || 'Dashboard';

  const navigateToSection = (navId) => {
    setActiveNav(navId);
    setMobileMenuOpen(false);
    setSelectedRest(null);
    setSelectedRider(null);
    setSelectedLiveRiderId(null);
    if (navId === 'restaurants') setRestTab('all');
    if (navId === 'riders') setRiderTab('all');
    if (navId === 'finance') setFinanceTab('overview');
    mainScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="h-screen h-[100dvh] overflow-hidden bg-[#F5F6F8] text-gray-900 flex flex-col md:flex-row select-none">
      {toast && (
        <div className="fixed bottom-5 right-5 z-[80] bg-[#10151F] text-[#FFD000] px-4 py-2.5 rounded-2xl shadow-xl text-xs font-black border border-[#FFD000]/40">
          {toast}
        </div>
      )}

      {/* MOBILE SIDEBAR BACKDROP */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 bg-black/60 md:hidden" onClick={() => setMobileMenuOpen(false)} />
      )}

      {/* FIXED DARK SIDEBAR (#10151F) */}
      <aside
        className={`fixed md:static inset-y-0 left-0 z-50 h-full w-64 shrink-0 bg-[#10151F] text-white flex flex-col transition-transform duration-200 ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
          }`}
      >
        <div className="px-4 py-4 shrink-0 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#FFD000] text-[#10151F] flex items-center justify-center font-black text-base">
              V
            </div>
            <div>
              <span className="font-black text-sm tracking-wider block leading-none">V RIDE</span>
              <span className="text-[10px] text-gray-400 font-bold">Admin Panel</span>
            </div>
          </div>
          <button onClick={() => setMobileMenuOpen(false)} className="md:hidden text-gray-400">
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto no-scrollbar p-2.5 space-y-0.5">
          {sidebarMenu.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                onClick={() => navigateToSection(item.id)}
                className={`w-full px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-3 transition ${active ? 'bg-[#FFD000] text-black font-black shadow-xs' : 'text-gray-300 hover:bg-white/10'
                  }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* MAIN CONTENT SHELL */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* CONSISTENT COMMON HEADER */}
        <header className="shrink-0 bg-white border-b border-gray-200 px-4 md:px-6 h-16 flex items-center justify-between z-30 gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button onClick={() => setMobileMenuOpen(true)} className="md:hidden p-2 rounded-xl bg-gray-100">
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-black text-sm md:text-base text-gray-900 truncate">{currentNavLabel}</h1>
              <p className="text-[10px] text-gray-500 font-semibold hidden sm:block">
                V RIDE Admin / {currentNavLabel}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 md:gap-3">
            <div className="hidden lg:flex relative">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Global search..."
                className="pl-8 pr-3 py-1.5 rounded-xl border border-gray-200 bg-gray-50 text-xs w-52"
              />
            </div>

            <CustomSelect
              size="sm"
              align="right"
              className="w-36"
              value={cityFilter}
              onChange={(val) => setCityFilter(val)}
              options={[
                { value: 'All Cities', label: 'All Cities' },
                ...allOperatingCities.map((city) => ({ value: city, label: city }))
              ]}
            />

            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={isRefreshing}
              className="p-2 rounded-xl bg-gray-100 hover:bg-gray-200 disabled:opacity-60 transition"
              title="Refresh"
            >
              <RefreshCw className={`w-4 h-4 text-gray-700 ${isRefreshing ? 'animate-spin' : ''}`} />
            </button>

            <div className="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-xl bg-[#10151F] text-white text-xs font-bold">
              <span className="w-5 h-5 rounded-full bg-[#FFD000] text-black flex items-center justify-center font-black text-[10px]">A</span>
              <span>Admin</span>
            </div>

            {onLogout && (
              <button onClick={onLogout} className="p-2 rounded-xl bg-red-50 text-red-600 hover:bg-red-100" title="Logout">
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        </header>

        {/* PAGE BODY */}
        <main
          ref={mainScrollRef}
          className={`flex-1 overflow-y-auto overflow-x-hidden p-4 md:p-6 space-y-5 transition-opacity duration-200 ${isRefreshing ? 'opacity-40 animate-pulse pointer-events-none' : 'opacity-100'}`}
        >
          {/* 1. DASHBOARD */}
          {activeNav === 'dashboard' && (
            <div className="space-y-5">
              {/* 6 Top KPI Cards */}
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                {[
                  { label: 'Total Users', val: Number(dashboardUsersCount).toLocaleString('en-IN'), diff: usersGrowthPct, nav: 'customers' },
                  { label: 'Total Restaurants', val: Number(dashboardRestaurantsCount).toLocaleString('en-IN'), diff: restaurantsGrowthPct, nav: 'restaurants' },
                  { label: 'Total Riders', val: Number(dashboardRidersCount).toLocaleString('en-IN'), diff: ridersGrowthPct, nav: 'riders' },
                  { label: 'Orders & Bookings', val: Number(dashboardCombinedBookings).toLocaleString('en-IN'), diff: bookingsGrowthPct, nav: 'all_orders' },
                  { label: 'Platform Revenue', val: `₹${Number(receivedPlatformRevenue).toLocaleString('en-IN')}`, diff: unpaidLiveCashComm > 0 ? `Need to come: ₹${unpaidLiveCashComm.toLocaleString('en-IN')} · Total ₹${Number(commissionEarned).toLocaleString('en-IN')}` : `Total Bookings ₹${Number(dashboardCombinedRevenue).toLocaleString('en-IN')} · ${revenueGrowthPct}`, nav: 'finance' },
                  { label: 'Pending Approvals', val: String(dashboardPendingApprovals), diff: 'Review →', nav: 'approvals' }
                ].map((c) => (
                  <div
                    key={c.label}
                    onClick={() => navigateToSection(c.nav)}
                    className="bg-white p-3.5 rounded-2xl border border-gray-200 shadow-xs cursor-pointer hover:border-[#FFD000] transition"
                  >
                    <span className="text-[11px] font-bold text-gray-500 block">{c.label}</span>
                    <span className="text-lg font-black text-gray-900 mt-1 block">{c.val}</span>
                    <span className={`text-[10px] font-bold ${String(c.diff).startsWith('-') ? 'text-red-600' : 'text-emerald-600'}`}>{c.diff}</span>
                  </div>
                ))}
              </div>

              {/* Services Overview + Revenue Trend */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs space-y-3">
                  <h3 className="font-black text-sm text-gray-900">Services Overview</h3>
                  {[
                    { label: 'Food Orders', count: String(dashboardFoodCount), rev: `₹${cityFoodRevenue.toLocaleString('en-IN')}`, nav: 'food_orders' },
                    { label: 'Parcel Deliveries', count: String(dashboardParcelCount), rev: `₹${cityParcelRevenue.toLocaleString('en-IN')}`, nav: 'parcels' },
                    { label: 'Passenger Rides', count: String(dashboardRideCount), rev: `₹${cityRideRevenue.toLocaleString('en-IN')}`, nav: 'passenger_rides' }
                  ].map((s) => (
                    <div
                      key={s.label}
                      onClick={() => navigateToSection(s.nav)}
                      className="p-3 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-between cursor-pointer hover:border-[#FFD000]"
                    >
                      <span className="font-bold text-xs">{s.label}</span>
                      <div className="text-right">
                        <span className="font-black text-xs mr-3">{s.count}</span>
                        <span className="font-black text-xs text-emerald-700">{s.rev}</span>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs space-y-2">
                  <div className="flex justify-between items-center">
                    <h3 className="font-black text-sm">Revenue Trend (Last 7 Days)</h3>
                    <span className="text-xs font-black text-emerald-600">₹{dashboardCombinedRevenue.toLocaleString('en-IN')}</span>
                  </div>
                  <svg viewBox="0 0 320 90" className="w-full h-28">
                    <polyline
                      fill="none"
                      stroke="#FFD000"
                      strokeWidth="4"
                      points={last7DaysTrend
                        .map((d, idx) => {
                          const x = 10 + idx * 50;
                          const y = Math.round(75 - (d.total / maxTrendVal) * 60);
                          return `${x},${y}`;
                        })
                        .join(' ')}
                    />
                    {last7DaysTrend.map((d, idx) => {
                      const x = 10 + idx * 50;
                      const y = Math.round(75 - (d.total / maxTrendVal) * 60);
                      return <circle key={d.key} cx={x} cy={y} r="4.5" fill="#10151F" stroke="#FFD000" strokeWidth="2" />;
                    })}
                  </svg>
                  <div className="flex justify-between text-[10px] text-gray-400 font-bold">
                    {last7DaysTrend.map((d) => <span key={d.key}>{d.label}</span>)}
                  </div>
                </div>
              </div>

              {/* Live Operations Map + Unassigned Jobs + Live Activity */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs space-y-2">
                  <div className="flex justify-between items-center">
                    <h3 className="font-black text-xs">Live Operations – {cityFilter}</h3>
                    <button onClick={() => navigateToSection('live')} className="text-[11px] font-bold text-blue-600">Full Map →</button>
                  </div>
                  <MapComponent height="180px" {...activeCityMap} fleetMarkers={onlineFleetMarkers} showRoute={false} animated={false} />
                </div>

                <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs space-y-2.5">
                  <h3 className="font-black text-xs">Unassigned Jobs ({unassignedJobs.length})</h3>
                  {unassignedJobs.length === 0 ? (
                    <p className="text-[11px] text-gray-500 py-4 text-center">All live requests are assigned.</p>
                  ) : (
                    unassignedJobs.slice(0, 4).map((j) => (
                      <div key={j.id} className="p-2.5 rounded-xl bg-gray-50 border flex items-center justify-between text-xs gap-2">
                        <div className="min-w-0">
                          <span className="font-black block truncate">{j.type} #{j.id}</span>
                          <span className="text-[10px] text-gray-500 block truncate">{j.area}</span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[10px]">
                            Searching
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              navigateToSection(
                                j.orderType === 'food' ? 'food_orders' : j.orderType === 'parcel' ? 'parcels' : 'passenger_rides'
                              )
                            }
                            className="px-2.5 py-1 rounded-lg bg-gray-900 text-white font-black text-[10px] cursor-pointer"
                          >
                            View
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs space-y-2">
                  <h3 className="font-black text-xs">Live Activity</h3>
                  {filteredAuditLogs.slice(0, 4).map((a) => (
                    <div key={a.id} className="text-[11px] py-1.5 border-b border-gray-100 last:border-0">
                      <span className="font-bold text-gray-900">{a.action}</span> · <span className="text-gray-500">{a.record}</span>
                      <span className="block text-[10px] text-gray-400">{a.time}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 1B. CENTRALIZED PARTNER & RIDER APPROVALS */}
          {activeNav === 'approvals' && (
            <AdminApprovalsModule
              applications={onboardingApps}
              onRefresh={syncAll}
              showToast={showToast}
            />
          )}

          {/* 1C. DYNAMIC RIDE BOUNDARY MANAGEMENT */}
          {activeNav === 'boundaries' && (
            <AdminBoundariesModule
              showToast={showToast}
              addAudit={addAudit}
            />
          )}

          {/* 2. LIVE OPERATIONS */}
          {activeNav === 'live' && (() => {
            const activeJobRiderIds = new Set(
              [
                ...cityRides.filter((x) => ['accepted', 'arrived_at_pickup', 'in_progress'].includes(String(x.status || '').toLowerCase())),
                ...cityParcels.filter((x) => ['accepted', 'arrived_at_pickup', 'in_transit', 'in_progress'].includes(String(x.status || '').toLowerCase())),
                ...cityFoodOrders.filter((x) => ['accepted_by_rider', 'picked_up', 'arriving'].includes(String(x.status || '').toLowerCase()))
              ]
                .map((x) => String(x.assigned_rider_id || x.partner_id || x.rider || '').toLowerCase())
                .filter(Boolean)
            );
            const isRiderOnTrip = (r) =>
              activeJobRiderIds.has(String(r.id || '').toLowerCase()) ||
              activeJobRiderIds.has(String(r.name || '').toLowerCase());

            const qLive = liveRiderSearch.trim().toLowerCase();
            const filteredLiveRiders = filteredRiders.filter((r) => {
              if (liveRiderStatus === 'online' && !r.online) return false;
              if (liveRiderStatus === 'on_trip' && !isRiderOnTrip(r)) return false;
              if (liveRiderVehicle !== 'all' && String(r.vehicle || '').trim().toLowerCase() !== liveRiderVehicle) return false;
              if (qLive) {
                const hay = `${r.name || ''} ${r.id || ''} ${r.phone || ''} ${r.city || ''} ${r.area || ''}`.toLowerCase();
                if (!hay.includes(qLive)) return false;
              }
              return true;
            });
            const visibleLiveIds = new Set(filteredLiveRiders.map((r) => r.id));
            const filteredFleetMarkers = onlineFleetMarkers.filter((m) => visibleLiveIds.has(m.id));
            const onlineCount = filteredRiders.filter((r) => r.online).length;
            const onTripCount = filteredRiders.filter((r) => isRiderOnTrip(r)).length;

            return (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="lg:col-span-2 bg-white p-4 rounded-2xl border border-gray-200 shadow-xs space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-black text-sm">
                      {selectedRiderRoute
                        ? `${selectedLiveRider.name} · ${selectedRiderRoute.pickupName} → ${selectedRiderRoute.dropName}`
                        : selectedLiveRider
                          ? `${selectedLiveRider.name} · Live GPS (No Active Trip)`
                          : `Real-Time Fleet & Delivery Map (${cityFilter})`}
                    </h2>
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-black">
                        {filteredFleetMarkers.length} Pin{filteredFleetMarkers.length === 1 ? '' : 's'} Shown
                      </span>
                      {selectedLiveRider && (
                        <button
                          type="button"
                          onClick={() => setSelectedLiveRiderId(null)}
                          className="px-3 py-1 rounded-xl bg-gray-100 hover:bg-gray-200 text-xs font-bold text-gray-800 cursor-pointer"
                        >
                          Show All Riders
                        </button>
                      )}
                    </div>
                  </div>
                  {selectedRiderRoute ? (
                    <MapComponent
                      height="390px"
                      pickupCoords={selectedRiderRoute.pickupCoords}
                      dropCoords={selectedRiderRoute.dropCoords}
                      pickupName={selectedRiderRoute.pickupName}
                      dropName={selectedRiderRoute.dropName}
                      vehicleType={selectedRiderRoute.vehicleType}
                      fleetMarkers={[]}
                      showRoute={true}
                      animated={true}
                    />
                  ) : selectedIdleRiderMarker ? (
                    <MapComponent
                      height="390px"
                      pickupCoords={[selectedIdleRiderMarker[0].lat, selectedIdleRiderMarker[0].lng]}
                      dropCoords={[selectedIdleRiderMarker[0].lat, selectedIdleRiderMarker[0].lng]}
                      pickupName={selectedIdleRiderMarker[0].address}
                      fleetMarkers={selectedIdleRiderMarker}
                      showRoute={false}
                      animated={false}
                    />
                  ) : (
                    <MapComponent height="390px" {...activeCityMap} fleetMarkers={filteredFleetMarkers} showRoute={false} animated={false} />
                  )}
                </div>
                <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-black text-sm">Fleet Tracker ({filteredLiveRiders.length})</h3>
                    <span className="text-[10px] font-bold text-gray-500">{onlineCount} Online · {onTripCount} On Trip</span>
                  </div>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={liveRiderSearch}
                      onChange={(e) => setLiveRiderSearch(e.target.value)}
                      placeholder="Search rider name, ID, phone..."
                      className="w-full pl-8 pr-3 py-2 rounded-xl border border-gray-200 bg-gray-50 text-xs font-semibold focus:outline-none focus:border-[#FFD000]"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { id: 'online', label: `Online (${onlineCount})` },
                      { id: 'on_trip', label: `On Trip (${onTripCount})` },
                      { id: 'all', label: `All (${filteredRiders.length})` }
                    ].map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setLiveRiderStatus(st.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-black cursor-pointer ${
                          liveRiderStatus === st.id ? 'bg-[#FFD000] text-black' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                    <select
                      aria-label="Filter live riders by vehicle"
                      value={liveRiderVehicle}
                      onChange={(e) => setLiveRiderVehicle(e.target.value)}
                      className="ml-auto px-2 py-1 rounded-lg border border-gray-200 bg-gray-50 text-[11px] font-bold text-gray-800 cursor-pointer"
                    >
                      <option value="all">All Vehicles</option>
                      <option value="bike">Bike</option>
                      <option value="auto">Auto</option>
                      <option value="car">Car</option>
                    </select>
                  </div>
                  <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                    {filteredLiveRiders.length === 0 ? (
                      <p className="text-xs text-gray-400 text-center py-6 font-semibold">No riders match the current filter.</p>
                    ) : (
                      filteredLiveRiders.map((r) => {
                        const isSelected = selectedLiveRiderId === r.id;
                        const onTrip = isRiderOnTrip(r);
                        return (
                          <div
                            key={r.id}
                            onClick={() => setSelectedLiveRiderId((prev) => (prev === r.id ? null : r.id))}
                            className={`p-3 rounded-xl border flex items-center justify-between text-xs cursor-pointer transition ${
                              isSelected
                                ? 'bg-[#FFF9DB] border-[#FFD000] shadow-xs'
                                : 'bg-gray-50 border-gray-200 hover:border-gray-300'
                            }`}
                          >
                            <div className="min-w-0 pr-2">
                              <span className="font-black block truncate">{r.name} ({r.id})</span>
                              <span className="text-[10px] text-gray-500 block truncate">{r.vehicle} · {r.city}{r.phone ? ` · ${r.phone}` : ''}</span>
                            </div>
                            <div className="flex flex-col items-end gap-1 shrink-0">
                              <span className={`px-2 py-0.5 rounded-full text-[9px] font-black ${r.online ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-200 text-gray-600'}`}>
                                {r.online ? 'ONLINE' : 'OFFLINE'}
                              </span>
                              {onTrip && (
                                <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-blue-100 text-blue-700">
                                  ON TRIP
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* 3. CUSTOMERS */}
          {activeNav === 'customers' && (
            <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
              <div className="p-4 border-b flex flex-wrap justify-between items-center gap-2">
                <h2 className="font-black text-sm">Customer Management ({filteredCustomers.length})</h2>
                <button
                  onClick={() => handleDownloadCsv('customers', [['ID', 'Name', 'Phone', 'City', 'Spent', 'Status'], ...filteredCustomers.map((c) => [c.id, c.name, c.phone, c.city, c.spent, c.status])])}
                  className="px-3 py-1.5 rounded-xl bg-[#FFD000] text-black font-black text-xs flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" /> Export CSV
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-gray-50 text-gray-500 uppercase text-[10px]">
                    <tr>
                      <th className="p-3">ID</th><th className="p-3">Name</th><th className="p-3">Phone</th>
                      <th className="p-3">Orders / Rides</th><th className="p-3">Spent</th><th className="p-3">Status</th><th className="p-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredCustomers.map((c) => (
                      <tr key={c.id} className="hover:bg-gray-50">
                        <td className="p-3 font-bold">{c.id}</td>
                        <td className="p-3 font-black">{c.name}</td>
                        <td className="p-3">{c.phone}</td>
                        <td className="p-3">{c.orders} / {c.rides}</td>
                        <td className="p-3 font-bold">₹{c.spent}</td>
                        <td className="p-3">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${c.status === 'blocked' ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-700'}`}>
                            {c.status}
                          </span>
                        </td>
                        <td className="p-3 flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedCustomer(c)}
                            className="px-2.5 py-1 rounded bg-[#FFD000] hover:bg-yellow-400 text-black font-black text-[10px] cursor-pointer"
                          >
                            View
                          </button>
                          <button
                            onClick={async () => {
                              const nextStatus = c.status === 'blocked' ? 'active' : 'blocked';
                              const res = await strictApiRequest(`/admin/users/${c.id}`, {
                                method: 'PUT',
                                body: JSON.stringify({ status: nextStatus })
                              });
                              if (!res?.success) {
                                showToast(res?.message || 'Failed to update customer status');
                                return;
                              }
                              const nextBlocked = nextStatus === 'blocked'
                                ? [...new Set([...blockedCustomerIds, c.id])]
                                : blockedCustomerIds.filter((id) => id !== c.id);
                              setBlockedCustomerIds(nextBlocked);
                              try { localStorage.setItem('vride_admin_blocked_users', JSON.stringify(nextBlocked)); } catch { }
                              setCustomers((p) => p.map((x) => (x.id === c.id ? { ...x, status: nextStatus } : x)));
                              addAudit(`${nextStatus === 'blocked' ? 'Blocked' : 'Unblocked'} Customer`, 'Customers', c.id);
                              showToast(`${c.name} marked ${nextStatus}`);
                            }}
                            className="px-2 py-1 rounded bg-gray-100 font-bold text-[10px]"
                          >
                            {c.status === 'blocked' ? 'Unblock' : 'Block'}
                          </button>
                          <button
                            onClick={() => {
                              setActionError('');
                              setActionDialog({
                                mode: 'confirm',
                                title: 'Delete Customer',
                                message: `Are you sure you want to permanently delete ${c.name} (${c.id})?`,
                                confirmText: 'Delete Customer',
                                danger: true,
                                onConfirm: async () => {
                                  const res = await strictApiRequest(`/admin/users/${c.id}`, { method: 'DELETE' });
                                  if (!res?.success) {
                                    showToast(res?.message || 'Failed to delete customer');
                                    return false;
                                  }
                                  setCustomers((p) => p.filter((x) => x.id !== c.id));
                                  addAudit('Deleted Customer', 'Customers', c.id);
                                  showToast(`Customer ${c.name} deleted`);
                                  return true;
                                }
                              });
                            }}
                            className="p-1 rounded bg-red-50 text-red-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {selectedCustomer && (
            <div
              className="fixed inset-0 z-[1100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
              onClick={() => setSelectedCustomer(null)}
            >
              <div
                className="bg-white rounded-3xl max-w-lg w-full max-h-[85vh] overflow-y-auto p-5 space-y-4 shadow-2xl text-xs"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-start justify-between border-b pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-black text-base text-gray-900">{selectedCustomer.name}</h3>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${selectedCustomer.status === 'blocked' ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-700'}`}>
                        {selectedCustomer.status}
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-500 font-semibold mt-0.5">Customer ID: {selectedCustomer.id}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedCustomer(null)}
                    className="w-7 h-7 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold cursor-pointer"
                  >
                    ✕
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5 bg-gray-50 p-3.5 rounded-2xl border border-gray-200">
                  <div><span className="text-[10px] text-gray-400 font-bold uppercase block">Phone</span><span className="font-bold text-gray-900">{selectedCustomer.phone}</span></div>
                  <div><span className="text-[10px] text-gray-400 font-bold uppercase block">Email</span><span className="font-bold text-gray-900 break-all">{selectedCustomer.email || 'Not provided'}</span></div>
                  <div><span className="text-[10px] text-gray-400 font-bold uppercase block">City</span><span className="font-bold text-gray-900">{selectedCustomer.city || 'Hyderabad'}</span></div>
                  <div><span className="text-[10px] text-gray-400 font-bold uppercase block">Wallet Balance</span><span className="font-black text-emerald-700">₹{Number(selectedCustomer.walletBalance ?? selectedCustomer.wallet_balance ?? 0)}</span></div>
                  <div><span className="text-[10px] text-gray-400 font-bold uppercase block">Completed Spent</span><span className="font-black text-gray-900">₹{selectedCustomer.spent}</span></div>
                  <div><span className="text-[10px] text-gray-400 font-bold uppercase block">Joined On</span><span className="font-bold text-gray-900">{selectedCustomer.created_at ? new Date(selectedCustomer.created_at).toLocaleDateString('en-IN') : 'Seeded'}</span></div>
                </div>

                {Array.isArray(selectedCustomer.saved_addresses || selectedCustomer.savedAddresses) && (selectedCustomer.saved_addresses || selectedCustomer.savedAddresses).length > 0 && (
                  <div className="space-y-1.5">
                    <h4 className="font-black text-xs text-gray-900 uppercase">Saved Addresses</h4>
                    <div className="space-y-1.5">
                      {(selectedCustomer.saved_addresses || selectedCustomer.savedAddresses).map((addr, idx) => (
                        <div key={addr.id || idx} className="p-2.5 rounded-xl bg-gray-50 border border-gray-200">
                          <span className="text-[10px] font-black uppercase text-blue-700">{addr.type || 'Address'}</span>
                          <p className="text-[11px] text-gray-700 mt-0.5">{addr.address || addr.label}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <h4 className="font-black text-xs text-gray-900 uppercase">
                    Booking History ({(selectedCustomer.foodHistory?.length || 0) + (selectedCustomer.parcelHistory?.length || 0) + (selectedCustomer.rideHistory?.length || 0)})
                  </h4>
                  {(() => {
                    const historyItems = [
                      ...(selectedCustomer.foodHistory || []).map((o) => ({ id: o.id, type: 'FOOD', route: `${o.pickup} → ${o.drop}`, amt: o.fare, status: o.status, ts: o.createdAtMs || 0 })),
                      ...(selectedCustomer.parcelHistory || []).map((p) => ({ id: p.id, type: 'PARCEL', route: `${p.pickup} → ${p.drop}`, amt: p.amount, status: p.status, ts: p.createdAtMs || 0 })),
                      ...(selectedCustomer.rideHistory || []).map((r) => ({ id: r.id, type: 'RIDE', route: `${r.pickup} → ${r.drop}`, amt: r.fare, status: r.status, ts: r.createdAtMs || 0 }))
                    ].sort((a, b) => b.ts - a.ts);
                    return historyItems.length === 0 ? (
                      <p className="text-[11px] text-gray-500 p-3 rounded-xl bg-gray-50 text-center">No bookings or rides yet.</p>
                    ) : (
                      <div className="max-h-52 overflow-y-auto divide-y divide-gray-100 border border-gray-200 rounded-2xl">
                        {historyItems.map((h) => (
                          <div key={`${h.type}_${h.id}`} className="p-2.5 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <span className="text-[10px] font-black text-gray-900">{h.type} · {h.id}</span>
                              <p className="text-[11px] text-gray-500 truncate">{h.route}</p>
                            </div>
                            <div className="text-right shrink-0">
                              <span className="font-black text-gray-900 block">₹{h.amt}</span>
                              <span className="text-[10px] font-bold uppercase text-gray-500">{h.status}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>
          )}

          {/* 4. RESTAURANTS DASHBOARD */}
          {activeNav === 'restaurants' && (() => {
            const totalRestCount = filteredRestaurants.length;
            const approvedRestList = filteredRestaurants.filter((r) => r.status === 'approved');
            const pendingRestList = filteredRestaurants.filter((r) => r.status === 'pending');
            const openRestList = filteredRestaurants.filter((r) => r.isOpen !== false && r.status === 'approved');
            const completedFoodList = cityFoodOrders.filter((o) => isCompletedOrder(o) && isItemInDatePreset(o, restDatePreset, restStartDate, restEndDate));
            const totalRestGross = completedFoodList.reduce((s, o) => s + Number(o.foodBase ?? o.fare ?? 0), 0);
            const ourTotalRestRevenue = completedFoodList.reduce((s, o) => s + Math.round(Number(o.foodBase ?? o.fare ?? 0) * foodCommRate), 0);

            const getRestStats = (rest) => {
              const rId = String(rest.id || '').toLowerCase();
              const rName = String(rest.name || '').toLowerCase();
              const ordersForRest = completedFoodList.filter((o) => {
                const oRestId = String(o.restaurantId || '').toLowerCase();
                const oRestName = String(o.restaurant || '').toLowerCase();
                return (oRestId && oRestId === rId) || (oRestName && oRestName === rName);
              });
              const grossFare = ordersForRest.reduce((s, o) => s + Number(o.foodBase ?? o.fare ?? 0), 0);
              const ourRevenue = ordersForRest.reduce((s, o) => s + Math.round(Number(o.foodBase ?? o.fare ?? 0) * foodCommRate), 0);
              return {
                orders: ordersForRest.length,
                grossFare,
                ourRevenue,
                restaurantShare: Math.max(0, grossFare - ourRevenue)
              };
            };

            const restsWithOrdersCount = filteredRestaurants.filter((r) => getRestStats(r).orders > 0).length;

            const cuisineOptions = Array.from(
              new Set(
                filteredRestaurants
                  .flatMap((r) => String(r.cuisine || '').split(',').map((c) => c.trim()).filter(Boolean))
              )
            ).sort((a, b) => a.localeCompare(b));

            const visibleRestaurants = filteredRestaurants.filter((r) => {
              const matchesStatus = restTab === 'open'
                ? (r.isOpen !== false && r.status === 'approved')
                : restTab === 'worked'
                  ? getRestStats(r).orders > 0
                  : restTab === 'all'
                    ? true
                    : r.status === restTab;
              if (!matchesStatus) return false;
              if (restCuisineFilter !== 'all') {
                return String(r.cuisine || '').toLowerCase().includes(restCuisineFilter.toLowerCase());
              }
              return true;
            });

            return (
              <div className="space-y-4">
                {/* Date Range Filter Bar */}
                <div className="bg-white rounded-2xl border border-gray-200 p-3.5 shadow-xs flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-black text-xs text-gray-900">Restaurant Activity Filter</h3>
                    <p className="text-[10px] text-gray-500">Filter orders &amp; revenue by date ({restsWithOrdersCount} restaurant(s) with orders in range)</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex bg-gray-100 p-1 rounded-xl text-[11px]">
                      {[
                        { id: 'today', label: 'Today' },
                        { id: '7d', label: 'Last 7 Days' },
                        { id: '30d', label: 'Last 30 Days' },
                        { id: 'all', label: 'All Time' },
                        { id: 'custom', label: 'Custom' }
                      ].map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setRestDatePreset(p.id)}
                          className={`px-2.5 py-1 rounded-lg font-black cursor-pointer transition ${
                            restDatePreset === p.id ? 'bg-[#FFD000] text-black shadow-xs' : 'text-gray-600 hover:text-gray-900'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                    {restDatePreset === 'custom' && (
                      <div className="flex items-center gap-1.5 text-[11px]">
                        <input type="date" value={restStartDate} onChange={(e) => setRestStartDate(e.target.value)} className="px-2 py-1 rounded-xl border border-gray-200 font-semibold bg-gray-50" />
                        <span className="text-gray-400 font-bold">to</span>
                        <input type="date" value={restEndDate} onChange={(e) => setRestEndDate(e.target.value)} className="px-2 py-1 rounded-xl border border-gray-200 font-semibold bg-gray-50" />
                      </div>
                    )}
                  </div>
                </div>
                {/* Restaurant Dashboard KPI Cards */}
                <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                  <div
                    onClick={() => { setRestTab('all'); setSelectedRest(null); }}
                    className="bg-white p-3.5 rounded-2xl border border-gray-200 shadow-xs cursor-pointer hover:border-gray-300 transition"
                  >
                    <div className="flex items-center justify-between text-gray-500 text-[10px] font-bold uppercase">
                      <span>Registered Restaurants</span>
                      <Utensils className="w-3.5 h-3.5 text-gray-700" />
                    </div>
                    <p className="text-lg font-black text-gray-900 mt-1">{totalRestCount}</p>
                    <p className="text-[10px] text-emerald-700 font-bold mt-0.5">{approvedRestList.length} Approved &amp; Active</p>
                  </div>

                  <div
                    onClick={() => { setRestTab('open'); setSelectedRest(null); }}
                    className="bg-white p-3.5 rounded-2xl border border-emerald-200 shadow-xs cursor-pointer hover:bg-emerald-50/40 transition"
                  >
                    <div className="flex items-center justify-between text-emerald-700 text-[10px] font-bold uppercase">
                      <span>Open Now</span>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    </div>
                    <p className="text-lg font-black text-emerald-700 mt-1">{openRestList.length}</p>
                    <p className="text-[10px] text-gray-600 font-semibold mt-0.5 truncate">
                      {openRestList.length > 0 ? openRestList.map((r) => r.name).join(', ') : 'None open'}
                    </p>
                  </div>

                  <div
                    onClick={() => { setRestTab('pending'); setSelectedRest(null); }}
                    className={`bg-white p-3.5 rounded-2xl border shadow-xs cursor-pointer transition ${pendingRestList.length > 0 ? 'border-amber-300 bg-amber-50/30 hover:bg-amber-50/60' : 'border-gray-200 hover:border-gray-300'}`}
                  >
                    <div className="flex items-center justify-between text-amber-700 text-[10px] font-bold uppercase">
                      <span>Waiting Approval</span>
                      <Clock className="w-3.5 h-3.5 text-amber-600" />
                    </div>
                    <p className="text-lg font-black text-amber-700 mt-1">{pendingRestList.length}</p>
                    <p className="text-[10px] text-gray-500 font-semibold mt-0.5">
                      {pendingRestList.length > 0 ? 'Click to verify documents' : 'All partners verified'}
                    </p>
                  </div>

                  <div className="bg-white p-3.5 rounded-2xl border border-gray-200 shadow-xs">
                    <div className="flex items-center justify-between text-gray-500 text-[10px] font-bold uppercase">
                      <span>Food Orders Done</span>
                      <ShoppingBag className="w-3.5 h-3.5 text-blue-600" />
                    </div>
                    <p className="text-lg font-black text-gray-900 mt-1">{completedFoodList.length}</p>
                    <p className="text-[10px] text-gray-500 font-semibold mt-0.5">
                      Delivered across {totalRestCount} partners
                    </p>
                  </div>

                  <div className="bg-white p-3.5 rounded-2xl border border-gray-200 shadow-xs col-span-2 md:col-span-1">
                    <div className="flex items-center justify-between text-gray-500 text-[10px] font-bold uppercase">
                      <span>Total Revenue Earned</span>
                      <Wallet className="w-3.5 h-3.5 text-emerald-600" />
                    </div>
                    <p className="text-lg font-black text-gray-900 mt-1">₹{ourTotalRestRevenue.toLocaleString('en-IN')}</p>
                    <p className="text-[10px] text-gray-500 font-semibold mt-0.5">
                      Platform Earnings ({settings.restaurantCommission || 15}%)
                    </p>
                  </div>
                </div>

                {/* Full-Width Restaurant Directory Table */}
                <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
                  <div className="p-4 border-b flex flex-wrap justify-between items-center gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { id: 'all', label: `All (${totalRestCount})` },
                        { id: 'worked', label: `With Orders (${restsWithOrdersCount})` },
                        { id: 'open', label: `Open (${openRestList.length})` },
                        { id: 'pending', label: `Waiting Approval (${pendingRestList.length})` },
                        { id: 'approved', label: `Approved (${approvedRestList.length})` },
                        { id: 'rejected', label: 'Rejected' }
                      ].map((t) => (
                        <button
                          key={t.id}
                          onClick={() => {
                            setRestTab(t.id);
                            setSelectedRest(null);
                          }}
                          className={`px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer transition ${restTab === t.id ? 'bg-[#FFD000] text-black' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        aria-label="Filter by cuisine"
                        value={restCuisineFilter}
                        onChange={(e) => setRestCuisineFilter(e.target.value)}
                        className="px-3 py-1.5 rounded-xl border border-gray-200 bg-gray-50 text-xs font-bold text-gray-800 focus:outline-none focus:border-[#FFD000] cursor-pointer"
                      >
                        <option value="all">All Cuisines</option>
                        {cuisineOptions.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                      <button
                        onClick={() => setModal({ open: true, type: 'restaurant', data: { name: '', owner: '', area: '', city: 'Hyderabad', cuisine: '' } })}
                        className="px-3.5 py-1.5 rounded-xl bg-[#FFD000] hover:bg-yellow-400 text-black font-black text-xs flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Restaurant
                      </button>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-gray-50 border-b text-[10px] uppercase tracking-wider text-gray-500 font-black">
                        <tr>
                          <th className="py-2.5 px-3">Restaurant</th>
                          <th className="py-2.5 px-3">Owner &amp; Phone</th>
                          <th className="py-2.5 px-3">Area / City</th>
                          <th className="py-2.5 px-3">Cuisine</th>
                          <th className="py-2.5 px-3">Orders &amp; Revenue</th>
                          <th className="py-2.5 px-3">Approval</th>
                          <th className="py-2.5 px-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {visibleRestaurants.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="py-8 text-center text-xs text-gray-400 font-semibold">
                              No restaurants found in this filter.
                            </td>
                          </tr>
                        ) : (
                          visibleRestaurants.map((r) => {
                            const rStats = getRestStats(r);
                            return (
                              <tr key={r.id} className="hover:bg-gray-50/80 transition align-top">
                                <td className="py-2.5 px-3">
                                  <p className="font-black text-gray-900">{r.name}</p>
                                  <p className="text-[10px] text-gray-500">{r.id} · {r.appliedOn}</p>
                                </td>
                                <td className="py-2.5 px-3 whitespace-nowrap">
                                  <p className="font-bold text-gray-800">{r.owner || '-'}</p>
                                  <p className="text-[10px] text-gray-500">{formatIndianPhone(r.phone)}</p>
                                </td>
                                <td className="py-2.5 px-3">
                                  <p className="font-semibold text-gray-800 leading-snug">{r.area ? `${r.area}, ${r.city}` : resolveCityStateLabel(r.city)}</p>
                                </td>
                                <td className="py-2.5 px-3">
                                  <p className="text-gray-700 font-semibold leading-snug">{r.cuisine || 'Multi Cuisine'}</p>
                                </td>
                                <td className="py-2.5 px-3 whitespace-nowrap">
                                  <p className="font-black text-gray-900">₹{rStats.grossFare.toLocaleString('en-IN')}</p>
                                  <p className="text-[10px] text-gray-500 font-semibold">{rStats.orders} orders</p>
                                </td>
                                <td className="py-2.5 px-3 whitespace-nowrap">
                                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${r.status === 'approved' ? 'bg-emerald-100 text-emerald-700' : r.status === 'rejected' ? 'bg-red-100 text-red-700' : 'bg-yellow-100 text-yellow-800'}`}>
                                    {r.status}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 whitespace-nowrap">
                                  <div className="flex items-center justify-end gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => setSelectedRest(r)}
                                      className="px-2.5 py-1 rounded-lg bg-[#FFD000] hover:bg-yellow-400 text-black font-black text-[11px] cursor-pointer"
                                    >
                                      {r.status === 'pending' ? 'Verify' : 'Details'}
                                    </button>
                                    <button
                                      type="button"
                                      aria-label={`Remove ${r.name}`}
                                      title="Remove Restaurant"
                                      onClick={() => {
                                        setActionError('');
                                        setActionDialog({
                                          mode: 'confirm',
                                          title: 'Remove Restaurant',
                                          message: `Are you sure you want to permanently remove ${r.name} (${r.id})?`,
                                          confirmText: 'Remove Restaurant',
                                          danger: true,
                                          onConfirm: async () => {
                                            const res = await strictApiRequest(`/admin/restaurants/${r.id}`, { method: 'DELETE' });
                                            if (!res?.success) {
                                              showToast(res?.message || 'Failed to remove restaurant');
                                              return false;
                                            }
                                            setRestaurants((p) => p.filter((x) => x.id !== r.id));
                                            if (selectedRest?.id === r.id) setSelectedRest(null);
                                            addAudit('Removed Restaurant', 'Restaurants', r.id);
                                            showToast(`Restaurant ${r.name} removed`);
                                            return true;
                                          }
                                        });
                                      }}
                                      className="p-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 cursor-pointer transition"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Restaurant Verification & Details Modal */}
                {selectedRest && (
                  <div
                    className="fixed inset-0 z-[1100] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
                    onClick={() => setSelectedRest(null)}
                  >
                    <div
                      ref={restVerifyRef}
                      className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-3.5 max-h-[88vh] overflow-y-auto"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center justify-between pb-2 border-b">
                        <h3 className="font-black text-sm text-gray-900">Restaurant Details – {selectedRest.id}</h3>
                        <button
                          type="button"
                          onClick={() => setSelectedRest(null)}
                          className="w-7 h-7 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-600 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex items-center gap-3 p-3 rounded-xl bg-gray-50">
                        <div className="w-10 h-10 rounded-full bg-[#FFD000] text-black flex items-center justify-center font-black">
                          {(selectedRest.name || 'R').charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0 flex-1">
                          <span className="font-black text-sm block truncate">{selectedRest.name}</span>
                          <span className="text-[11px] text-gray-500">Applied: {selectedRest.appliedOn}</span>
                        </div>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${selectedRest.status === 'approved' ? 'bg-emerald-100 text-emerald-700' : selectedRest.status === 'rejected' ? 'bg-red-100 text-red-700' : 'bg-yellow-100 text-yellow-800'}`}>
                          {selectedRest.status}
                        </span>
                      </div>

                      {(() => {
                        const restStats = getRestStats(selectedRest);
                        return (
                          <div className="grid grid-cols-2 gap-2">
                            <div className="p-2.5 rounded-xl bg-gray-50 border border-gray-100">
                              <p className="text-[10px] font-bold uppercase text-gray-400">Orders Completed</p>
                              <p className="text-base font-black text-gray-900">{restStats.orders}</p>
                            </div>
                            <div className="p-2.5 rounded-xl bg-gray-50 border border-gray-100">
                              <p className="text-[10px] font-bold uppercase text-gray-400">Order Total</p>
                              <p className="text-base font-black text-gray-900">₹{restStats.grossFare.toLocaleString('en-IN')}</p>
                            </div>
                            <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-100">
                              <p className="text-[10px] font-bold uppercase text-emerald-700">Our Revenue ({settings.restaurantCommission || 15}%)</p>
                              <p className="text-base font-black text-emerald-700">₹{restStats.ourRevenue.toLocaleString('en-IN')}</p>
                            </div>
                            <div className="p-2.5 rounded-xl bg-gray-50 border border-gray-100">
                              <p className="text-[10px] font-bold uppercase text-gray-400">Restaurant Share</p>
                              <p className="text-base font-black text-gray-800">₹{restStats.restaurantShare.toLocaleString('en-IN')}</p>
                            </div>
                          </div>
                        );
                      })()}

                      <div className="space-y-1.5 text-xs">
                        <span className="font-black block text-gray-800">Details &amp; Documents</span>
                        <p><strong>Owner:</strong> {selectedRest.owner || '-'}</p>
                        {selectedRest.phone && <p><strong>Phone:</strong> {formatIndianPhone(selectedRest.phone)}</p>}
                        {selectedRest.email && <p><strong>Email:</strong> {selectedRest.email}</p>}
                        <p><strong>Location:</strong> {selectedRest.area ? `${selectedRest.area}, ${selectedRest.city}` : resolveCityStateLabel(selectedRest.city)}</p>
                        <p><strong>Cuisine:</strong> {selectedRest.cuisine || 'Multi Cuisine'}</p>
                        {selectedRest.address && <p><strong>Address:</strong> {selectedRest.address}</p>}
                        {selectedRest.bankDetails?.bankName && (
                          <p><strong>Bank:</strong> {selectedRest.bankDetails.bankName} ({selectedRest.bankDetails.ifscCode})</p>
                        )}

                        <div className="pt-2 space-y-1.5">
                          <span className="font-black block text-gray-800">Uploaded Files</span>
                          {selectedRestDocsLoading ? (
                            <p className="text-[11px] text-gray-500 p-2 rounded-lg bg-gray-50">Loading uploaded documents...</p>
                          ) : selectedRestDocs.length > 0 ? (
                            selectedRestDocs.map((doc) => (
                              <div key={doc.id} className="flex items-center justify-between gap-2 p-2 rounded-lg bg-gray-50 border border-gray-100">
                                <div className="min-w-0">
                                  <p className="font-bold text-gray-900 capitalize truncate">
                                    {String(doc.category || 'Document').replace(/-/g, ' ')}
                                  </p>
                                  <p className="text-[10px] text-gray-500 truncate">{doc.originalFilename || 'Attached file'}</p>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {doc.viewUrl && (
                                    <a
                                      href={doc.viewUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="px-2.5 py-1 rounded-lg bg-[#FFD000] hover:bg-yellow-400 text-black font-black text-[11px] inline-flex items-center gap-1"
                                    >
                                      <Eye className="w-3 h-3" /> View
                                    </a>
                                  )}
                                  {doc.downloadUrl && (
                                    <a
                                      href={doc.downloadUrl}
                                      download={doc.originalFilename}
                                      className="px-2 py-1 rounded-lg bg-white border border-gray-200 hover:bg-gray-100 text-gray-700 font-bold text-[11px] inline-flex items-center gap-1"
                                    >
                                      <Download className="w-3 h-3" />
                                    </a>
                                  )}
                                </div>
                              </div>
                            ))
                          ) : (() => {
                            const rawDocs = selectedRest.documents?.uploadedDocuments || selectedRest.uploadedDocuments;
                            const entries = rawDocs && typeof rawDocs === 'object'
                              ? Object.entries(rawDocs).filter(([, val]) => val && (typeof val === 'object' ? Object.keys(val).length > 0 : Boolean(val)))
                              : [];
                            if (entries.length === 0) {
                              return <p className="text-[11px] text-gray-500 p-2 rounded-lg bg-gray-50">No uploaded document files attached.</p>;
                            }
                            return entries.map(([catKey, val]) => {
                              const fileUrl = val?.viewUrl || val?.url || val?.s3Url || val?.fileUrl || (typeof val === 'string' && val.startsWith('http') ? val : '');
                              const fileName = val?.originalFilename || val?.fileName || val?.name || 'Uploaded';
                              return (
                                <div key={catKey} className="flex items-center justify-between gap-2 p-2 rounded-lg bg-gray-50 border border-gray-100">
                                  <div className="min-w-0">
                                    <p className="font-bold text-gray-900 capitalize truncate">
                                      {catKey.replace(/([A-Z])/g, ' $1').trim()}
                                    </p>
                                    <p className="text-[10px] text-gray-500 truncate">{fileName}</p>
                                  </div>
                                  {fileUrl ? (
                                    <a
                                      href={fileUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="px-2.5 py-1 rounded-lg bg-[#FFD000] hover:bg-yellow-400 text-black font-black text-[11px] inline-flex items-center gap-1 shrink-0"
                                    >
                                      <Eye className="w-3 h-3" /> View
                                    </a>
                                  ) : (
                                    <span className="text-[10px] font-bold text-emerald-700 shrink-0">✓ Uploaded</span>
                                  )}
                                </div>
                              );
                            });
                          })()}
                        </div>
                      </div>

                      {selectedRest.status === 'approved' ? (
                        <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 font-black text-xs text-center">
                          ✓ Approved &amp; Active
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-2 text-xs">
                          <button
                            onClick={() => handleOnboardingDecision('restaurant', selectedRest, 'approved')}
                            className="py-2 rounded-xl bg-emerald-600 text-white font-black cursor-pointer"
                          >
                            Approve Restaurant
                          </button>
                          {selectedRest.status !== 'rejected' && selectedRest.status !== 'declined' && (
                            <button
                              onClick={() => handleOnboardingDecision('restaurant', selectedRest, 'rejected')}
                              className="py-2 rounded-xl bg-red-600 text-white font-black cursor-pointer"
                            >
                              Reject Restaurant
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Default Food Categories & Vendor Custom Category Requests */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3 text-xs">
                    <div>
                      <h3 className="font-black text-sm text-gray-900">Default Food Categories ({foodCategories.length})</h3>
                      <p className="text-[11px] text-gray-500">Vendors choose from these active categories when adding menu items</p>
                    </div>
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const clean = newFoodCategory.trim();
                        if (!clean) return;
                        const res = await strictApiRequest('/admin/food-categories', {
                          method: 'POST',
                          body: JSON.stringify({ name: clean, sortOrder: foodCategories.length, active: true })
                        });
                        if (!res?.success) return showToast(res?.message || 'Failed to add category');
                        if (res.data) setFoodCategories((p) => [...p, res.data]);
                        setNewFoodCategory('');
                        showToast(`Added category "${clean}"`);
                      }}
                      className="flex gap-2"
                    >
                      <input
                        type="text"
                        value={newFoodCategory}
                        onChange={(e) => setNewFoodCategory(e.target.value)}
                        placeholder="Add new default category..."
                        className="flex-1 px-3 py-2 rounded-xl border border-gray-200 font-semibold"
                      />
                      <button type="submit" className="px-4 py-2 rounded-xl bg-[#FFD000] text-black font-black cursor-pointer shrink-0">
                        + Add
                      </button>
                    </form>
                    <div className="space-y-1.5 max-h-64 overflow-y-auto">
                      {foodCategories.map((c) => (
                        <div key={c.id} className="p-2.5 rounded-xl bg-gray-50 border border-gray-200 flex items-center justify-between gap-2">
                          {editingFoodCatId === c.id ? (
                            <div className="flex items-center gap-2 flex-1">
                              <input
                                type="text"
                                value={editingFoodCatName}
                                onChange={(e) => setEditingFoodCatName(e.target.value)}
                                className="flex-1 px-2.5 py-1 rounded-lg border border-[#FFD000] bg-white font-bold"
                              />
                              <button
                                type="button"
                                onClick={async () => {
                                  const clean = editingFoodCatName.trim();
                                  if (!clean) return;
                                  const res = await strictApiRequest(`/admin/food-categories/${c.id}`, {
                                    method: 'PUT',
                                    body: JSON.stringify({ name: clean })
                                  });
                                  if (!res?.success) return showToast(res?.message || 'Failed to update category');
                                  setFoodCategories((p) => p.map((x) => (x.id === c.id ? { ...x, name: clean } : x)));
                                  setEditingFoodCatId(null);
                                  showToast('Category updated');
                                }}
                                className="px-2.5 py-1 rounded-lg bg-[#10151F] text-[#FFD000] font-black text-[10px] cursor-pointer"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingFoodCatId(null)}
                                className="px-2 py-1 rounded-lg bg-gray-200 text-gray-700 font-bold text-[10px] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <>
                              <span className="font-bold text-gray-900">{c.name}</span>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const nextActive = c.active === false;
                                    const res = await strictApiRequest(`/admin/food-categories/${c.id}`, {
                                      method: 'PUT',
                                      body: JSON.stringify({ active: nextActive })
                                    });
                                    if (!res?.success) return showToast(res?.message || 'Failed to update status');
                                    setFoodCategories((p) => p.map((x) => (x.id === c.id ? { ...x, active: nextActive } : x)));
                                  }}
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-black cursor-pointer ${c.active !== false ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-200 text-gray-600'}`}
                                >
                                  {c.active !== false ? 'Active' : 'Disabled'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingFoodCatId(c.id);
                                    setEditingFoodCatName(c.name);
                                  }}
                                  className="p-1 text-blue-600 hover:bg-blue-50 rounded-lg cursor-pointer"
                                  title="Edit category"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    if (!window.confirm(`Delete category "${c.name}"?`)) return;
                                    const res = await strictApiRequest(`/admin/food-categories/${c.id}`, { method: 'DELETE' });
                                    if (!res?.success) return showToast(res?.message || 'Failed to delete category');
                                    setFoodCategories((p) => p.filter((x) => x.id !== c.id));
                                    showToast(`Deleted "${c.name}"`);
                                  }}
                                  className="p-1 text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                                  title="Delete category"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3 text-xs">
                    <div>
                      <h3 className="font-black text-sm text-gray-900">Vendor Category Requests ({categoryRequests.filter((r) => r.status === 'pending').length} Pending)</h3>
                      <p className="text-[11px] text-gray-500">Approve to add the requested category to global food categories</p>
                    </div>
                    <div className="space-y-2 max-h-72 overflow-y-auto">
                      {categoryRequests.length === 0 ? (
                        <p className="text-xs text-gray-500 py-6 text-center">No vendor category requests yet.</p>
                      ) : (
                        categoryRequests.map((reqItem) => {
                          const st = String(reqItem.status || 'pending').toLowerCase();
                          return (
                            <div key={reqItem.id} className="p-3 rounded-xl bg-gray-50 border border-gray-200 flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <p className="font-black text-gray-900 truncate">{reqItem.category_name}</p>
                                <p className="text-[11px] text-gray-500 truncate">Requested by {reqItem.restaurant_name || reqItem.restaurant_id}</p>
                              </div>
                              {st === 'pending' ? (
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const res = await strictApiRequest(`/admin/category-requests/${reqItem.id}`, {
                                        method: 'PUT',
                                        body: JSON.stringify({ status: 'approved' })
                                      });
                                      if (!res?.success) return showToast(res?.message || 'Failed to approve');
                                      setCategoryRequests((p) => p.map((x) => (x.id === reqItem.id ? { ...x, status: 'approved' } : x)));
                                      const catsRefresh = await apiRequest('/admin/food-categories');
                                      if (catsRefresh?.success && Array.isArray(catsRefresh.data)) setFoodCategories(catsRefresh.data);
                                      showToast(`Approved & added "${reqItem.category_name}"`);
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-black text-[10px] cursor-pointer"
                                  >
                                    Approve &amp; Add
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const res = await strictApiRequest(`/admin/category-requests/${reqItem.id}`, {
                                        method: 'PUT',
                                        body: JSON.stringify({ status: 'rejected' })
                                      });
                                      if (!res?.success) return showToast(res?.message || 'Failed to reject');
                                      setCategoryRequests((p) => p.map((x) => (x.id === reqItem.id ? { ...x, status: 'rejected' } : x)));
                                      showToast(`Rejected "${reqItem.category_name}"`);
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-red-50 text-red-600 font-black text-[10px] cursor-pointer"
                                  >
                                    Reject
                                  </button>
                                </div>
                              ) : (
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase shrink-0 ${st === 'approved' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                                  {st}
                                </span>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* 5. RIDERS DASHBOARD */}
          {activeNav === 'riders' && (() => {
            const registeredCount = filteredRiders.length;
            const onlineRidersList = filteredRiders.filter((r) => r.online);
            const pendingRidersList = filteredRiders.filter((r) => r.status === 'pending');
            const approvedRidersList = filteredRiders.filter((r) => r.status === 'approved');

            const completedRidesList = cityRides.filter((r) => isCompletedOrder(r) && isItemInDatePreset(r, riderDatePreset, riderStartDate, riderEndDate));
            const completedParcelsList = cityParcels.filter((p) => isCompletedOrder(p) && isItemInDatePreset(p, riderDatePreset, riderStartDate, riderEndDate));
            const completedFoodList = cityFoodOrders.filter((o) => isCompletedOrder(o) && isItemInDatePreset(o, riderDatePreset, riderStartDate, riderEndDate));

            const foodDeliveryTotalList = completedFoodList.reduce((s, o) => s + Number(o.deliveryFee ?? o.delivery_fee ?? 40), 0);
            const riderRevenueTotal =
              completedRidesList.reduce((s, r) => s + Number(r.fare || 0), 0) +
              completedParcelsList.reduce((s, p) => s + Number(p.amount || 0), 0) +
              foodDeliveryTotalList;
            const wholeRiderPlatformFee =
              completedRidesList.reduce((s, r) => s + Math.round(Number(r.fare || 0) * riderCommRate), 0) +
              completedParcelsList.reduce((s, p) => s + Math.round(Number(p.amount || 0) * riderCommRate), 0);
            const wholeRiderEarned = Math.max(0, riderRevenueTotal - wholeRiderPlatformFee);

            const totalTripsDone = completedRidesList.length + completedParcelsList.length + completedFoodList.length;

            const getRiderStats = (r) => {
              const rId = String(r.id || '').toLowerCase();
              const rName = String(r.name || '').toLowerCase();
              const matchesRider = (itemRider) => {
                const val = String(itemRider || '').toLowerCase();
                return Boolean(val && (val === rId || val === rName));
              };
              const rRides = completedRidesList.filter((x) => matchesRider(x.rider || x.assigned_rider_id || x.partner_id));
              const rParcels = completedParcelsList.filter((x) => matchesRider(x.rider || x.assigned_rider_id || x.partner_id));
              const rFood = completedFoodList.filter((x) => matchesRider(x.rider || x.assigned_rider_id || x.partner_id));
              const foodDeliveryFees = rFood.reduce((s, x) => s + Number(x.deliveryFee ?? x.delivery_fee ?? 40), 0);
              const grossFare =
                rRides.reduce((s, x) => s + Number(x.fare || 0), 0) +
                rParcels.reduce((s, x) => s + Number(x.amount || 0), 0) +
                foodDeliveryFees;
              const platformFee =
                rRides.reduce((s, x) => s + Math.round(Number(x.fare || 0) * riderCommRate), 0) +
                rParcels.reduce((s, x) => s + Math.round(Number(x.amount || 0) * riderCommRate), 0);
              const riderEarned = Math.max(0, grossFare - platformFee);
              return {
                trips: rRides.length + rParcels.length + rFood.length,
                grossFare,
                platformFee,
                riderEarned,
                revenue: grossFare
              };
            };

            const getRiderAreaLabel = (r) => {
              const rawLoc = r.location?.address || r.area || '';
              if (rawLoc && !/^GPS\s*\(/i.test(String(rawLoc).trim())) {
                const parts = String(rawLoc).split(',').map((s) => s.trim()).filter(Boolean);
                return parts.slice(0, 2).join(', ') || rawLoc;
              }
              return resolveCityStateLabel(r.city);
            };

            const focusedRider = selectedLiveRiderId
              ? onlineRidersList.find((r) => r.id === selectedLiveRiderId) || null
              : null;
            const ridersMapMarkers = focusedRider
              ? onlineFleetMarkers.filter((m) => m.id === focusedRider.id)
              : onlineFleetMarkers;

            const areaSummaryMap = new Map();
            filteredRiders.forEach((r) => {
              const area = getRiderAreaLabel(r);
              const prev = areaSummaryMap.get(area) || { area, total: 0, online: 0, riders: [] };
              prev.total += 1;
              if (r.online) prev.online += 1;
              prev.riders.push(r.name);
              areaSummaryMap.set(area, prev);
            });
            const areaSummaries = Array.from(areaSummaryMap.values()).sort((a, b) => b.online - a.online || b.total - a.total);

            const workedRidersCount = filteredRiders.filter((r) => getRiderStats(r).trips > 0).length;

            const visibleRiders = filteredRiders.filter((r) => {
              const matchesStatus = riderTab === 'online'
                ? Boolean(r.online)
                : riderTab === 'worked'
                  ? getRiderStats(r).trips > 0
                  : riderTab === 'all'
                    ? true
                    : r.status === riderTab;
              if (!matchesStatus) return false;
              if (riderVehicleFilter !== 'all') {
                return String(r.vehicle || '').trim().toLowerCase() === riderVehicleFilter;
              }
              return true;
            });

            return (
              <div className="space-y-4">
                {/* Date Range Filter Bar */}
                <div className="bg-white rounded-2xl border border-gray-200 p-3.5 shadow-xs flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-black text-xs text-gray-900">Rider Work &amp; Earnings Filter</h3>
                    <p className="text-[10px] text-gray-500">See which riders had work in range ({workedRidersCount} active rider(s) with trips)</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex bg-gray-100 p-1 rounded-xl text-[11px]">
                      {[
                        { id: 'today', label: 'Today' },
                        { id: '7d', label: 'Last 7 Days' },
                        { id: '30d', label: 'Last 30 Days' },
                        { id: 'all', label: 'All Time' },
                        { id: 'custom', label: 'Custom' }
                      ].map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setRiderDatePreset(p.id)}
                          className={`px-2.5 py-1 rounded-lg font-black cursor-pointer transition ${
                            riderDatePreset === p.id ? 'bg-[#FFD000] text-black shadow-xs' : 'text-gray-600 hover:text-gray-900'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                    {riderDatePreset === 'custom' && (
                      <div className="flex items-center gap-1.5 text-[11px]">
                        <input type="date" value={riderStartDate} onChange={(e) => setRiderStartDate(e.target.value)} className="px-2 py-1 rounded-xl border border-gray-200 font-semibold bg-gray-50" />
                        <span className="text-gray-400 font-bold">to</span>
                        <input type="date" value={riderEndDate} onChange={(e) => setRiderEndDate(e.target.value)} className="px-2 py-1 rounded-xl border border-gray-200 font-semibold bg-gray-50" />
                      </div>
                    )}
                  </div>
                </div>
                {/* Rider Dashboard KPI Cards */}
                <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                  <div
                    onClick={() => { setRiderTab('all'); setSelectedRider(null); }}
                    className="bg-white p-3.5 rounded-2xl border border-gray-200 shadow-xs cursor-pointer hover:border-gray-300 transition"
                  >
                    <div className="flex items-center justify-between text-gray-500 text-[10px] font-bold uppercase">
                      <span>Registered Riders</span>
                      <Users className="w-3.5 h-3.5 text-gray-700" />
                    </div>
                    <p className="text-lg font-black text-gray-900 mt-1">{registeredCount}</p>
                    <p className="text-[10px] text-emerald-700 font-bold mt-0.5">{approvedRidersList.length} Approved &amp; Active</p>
                  </div>

                  <div
                    onClick={() => { setRiderTab('online'); setSelectedRider(null); }}
                    className="bg-white p-3.5 rounded-2xl border border-emerald-200 shadow-xs cursor-pointer hover:bg-emerald-50/40 transition"
                  >
                    <div className="flex items-center justify-between text-emerald-700 text-[10px] font-bold uppercase">
                      <span>Online Now</span>
                      <Radio className="w-3.5 h-3.5 text-emerald-600" />
                    </div>
                    <p className="text-lg font-black text-emerald-700 mt-1">{onlineRidersList.length}</p>
                    <p className="text-[10px] text-gray-600 font-semibold mt-0.5 truncate">
                      {onlineRidersList.length > 0 ? onlineRidersList.map((r) => r.name).join(', ') : 'No riders online'}
                    </p>
                  </div>

                  <div
                    onClick={() => { setRiderTab('pending'); setSelectedRider(null); }}
                    className={`bg-white p-3.5 rounded-2xl border shadow-xs cursor-pointer transition ${pendingRidersList.length > 0 ? 'border-amber-300 bg-amber-50/30 hover:bg-amber-50/60' : 'border-gray-200 hover:border-gray-300'}`}
                  >
                    <div className="flex items-center justify-between text-amber-700 text-[10px] font-bold uppercase">
                      <span>Waiting Approval</span>
                      <Clock className="w-3.5 h-3.5 text-amber-600" />
                    </div>
                    <p className="text-lg font-black text-amber-700 mt-1">{pendingRidersList.length}</p>
                    <p className="text-[10px] text-gray-500 font-semibold mt-0.5">
                      {pendingRidersList.length > 0 ? 'Click to verify documents' : 'All riders verified'}
                    </p>
                  </div>

                  <div className="bg-white p-3.5 rounded-2xl border border-gray-200 shadow-xs">
                    <div className="flex items-center justify-between text-gray-500 text-[10px] font-bold uppercase">
                      <span>Trips Completed</span>
                      <Bike className="w-3.5 h-3.5 text-blue-600" />
                    </div>
                    <p className="text-lg font-black text-gray-900 mt-1">{totalTripsDone}</p>
                    <p className="text-[10px] text-gray-500 font-semibold mt-0.5">
                      {completedRidesList.length} Rides · {completedParcelsList.length} Parcels · {completedFoodList.length} Food
                    </p>
                  </div>

                  <div className="bg-white p-3.5 rounded-2xl border border-gray-200 shadow-xs col-span-2 md:col-span-1">
                    <div className="flex items-center justify-between text-gray-500 text-[10px] font-bold uppercase">
                      <span>Total Revenue Earned</span>
                      <Wallet className="w-3.5 h-3.5 text-emerald-600" />
                    </div>
                    <p className="text-lg font-black text-gray-900 mt-1">₹{wholeRiderPlatformFee.toLocaleString('en-IN')}</p>
                    <p className="text-[10px] text-gray-500 font-semibold mt-0.5">
                      Platform Earnings ({settings.riderCommission || 10}%)
                    </p>
                  </div>
                </div>

                {/* Live Rider Map + Area Coverage & Online Members */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  <div className="lg:col-span-2 bg-white p-4 rounded-2xl border border-gray-200 shadow-xs space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-black text-sm text-gray-900">
                          {focusedRider ? `Live Location: ${focusedRider.name}` : 'Where Your Riders Are Right Now'}
                        </h3>
                        <p className="text-[11px] text-gray-500">
                          {focusedRider
                            ? `${getRiderAreaLabel(focusedRider)} · ${focusedRider.vehicle} (${focusedRider.vehicleNo})`
                            : 'Live GPS pins for all online riders. Click any rider below to zoom in.'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {focusedRider && (
                          <button
                            type="button"
                            onClick={() => setSelectedLiveRiderId(null)}
                            className="px-2.5 py-1 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-800 text-[11px] font-black cursor-pointer"
                          >
                            Show All Online
                          </button>
                        )}
                        <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-black">
                          {onlineFleetMarkers.length} Online
                        </span>
                      </div>
                    </div>
                    <MapComponent height="285px" {...activeCityMap} fleetMarkers={ridersMapMarkers} showRoute={false} animated={false} />
                  </div>

                  <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs flex flex-col gap-3">
                    <div>
                      <h3 className="font-black text-sm text-gray-900 flex items-center gap-1.5">
                        <MapPin className="w-4 h-4 text-red-500" />
                        <span>Riders by Area ({filteredRiders.length})</span>
                      </h3>
                      <p className="text-[11px] text-gray-500">Click an online rider to locate them on the map.</p>
                    </div>

                    <div className="space-y-2 max-h-[275px] overflow-y-auto pr-1">
                      {filteredRiders.length === 0 ? (
                        <p className="text-xs text-gray-400">No riders in selected filter.</p>
                      ) : (
                        [...filteredRiders]
                          .sort((a, b) => Number(Boolean(b.online)) - Number(Boolean(a.online)))
                          .map((r) => {
                            const isFocused = selectedLiveRiderId === r.id;
                            return (
                              <button
                                key={r.id}
                                type="button"
                                onClick={() => r.online && setSelectedLiveRiderId((prev) => (prev === r.id ? null : r.id))}
                                className={`w-full text-left p-2.5 rounded-xl border flex items-center justify-between gap-2 transition ${isFocused
                                  ? 'bg-[#FFF9DB] border-[#FFD000]'
                                  : r.online
                                    ? 'bg-gray-50 border-gray-100 hover:bg-emerald-50/50 cursor-pointer'
                                    : 'bg-gray-50/60 border-gray-100 cursor-default'
                                  }`}
                              >
                                <div className="min-w-0">
                                  <p className="text-xs font-black text-gray-900 truncate">{r.name}</p>
                                  <p className="text-[11px] text-gray-500 truncate">{getRiderAreaLabel(r)}</p>
                                </div>
                                <span
                                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase shrink-0 ${r.online ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-200 text-gray-600'
                                    }`}
                                >
                                  {r.online ? 'Online' : 'Offline'}
                                </span>
                              </button>
                            );
                          })
                      )}
                    </div>
                  </div>
                </div>

                {/* Full-Width Rider Directory Table */}
                <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
                  <div className="p-4 border-b flex flex-wrap justify-between items-center gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { id: 'all', label: `All (${registeredCount})` },
                        { id: 'worked', label: `Worked (${workedRidersCount})` },
                        { id: 'online', label: `Online (${onlineRidersList.length})` },
                        { id: 'pending', label: `Waiting Approval (${pendingRidersList.length})` },
                        { id: 'approved', label: `Approved (${approvedRidersList.length})` },
                        { id: 'rejected', label: 'Rejected' }
                      ].map((t) => (
                        <button
                          key={t.id}
                          onClick={() => {
                            setRiderTab(t.id);
                            setSelectedRider(null);
                          }}
                          className={`px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer transition ${riderTab === t.id ? 'bg-[#FFD000] text-black' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        aria-label="Filter by vehicle"
                        value={riderVehicleFilter}
                        onChange={(e) => setRiderVehicleFilter(e.target.value)}
                        className="px-3 py-1.5 rounded-xl border border-gray-200 bg-gray-50 text-xs font-bold text-gray-800 focus:outline-none focus:border-[#FFD000] cursor-pointer"
                      >
                        <option value="all">All Vehicles</option>
                        <option value="bike">Bike</option>
                        <option value="scooter">Scooter</option>
                        <option value="auto">Auto</option>
                        <option value="car">Car</option>
                      </select>
                      <button
                        onClick={() => setModal({ open: true, type: 'rider', data: { name: '', city: 'Hyderabad', phone: '', vehicle: 'Bike', vehicleNo: '' } })}
                        className="px-3.5 py-1.5 rounded-xl bg-[#FFD000] hover:bg-yellow-400 text-black font-black text-xs flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Rider
                      </button>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-gray-50 border-b text-[10px] uppercase tracking-wider text-gray-500 font-black">
                        <tr>
                          <th className="py-3 px-4">Rider</th>
                          <th className="py-3 px-3">Duty Status</th>
                          <th className="py-3 px-3">Current Area</th>
                          <th className="py-3 px-3">Vehicle</th>
                          <th className="py-3 px-3">Trips</th>
                          <th className="py-3 px-3">Revenue</th>
                          <th className="py-3 px-3">Approval</th>
                          <th className="py-3 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {visibleRiders.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="py-8 text-center text-xs text-gray-400 font-semibold">
                              No riders found in this filter.
                            </td>
                          </tr>
                        ) : (
                          visibleRiders.map((r) => {
                            const rStats = getRiderStats(r);
                            const areaLabel = getRiderAreaLabel(r);
                            return (
                              <tr key={r.id} className="hover:bg-gray-50/80 transition">
                                <td className="py-3 px-4">
                                  <p className="font-black text-gray-900">{r.name}</p>
                                  <p className="text-[11px] text-gray-500">{r.phone} · {r.id}</p>
                                </td>
                                <td className="py-3 px-3">
                                  <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${r.online ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-gray-100 text-gray-500'}`}>
                                    <span className={`w-1.5 h-1.5 rounded-full ${r.online ? 'bg-emerald-500' : 'bg-gray-400'}`} />
                                    {r.online ? 'Online' : 'Offline'}
                                  </span>
                                </td>
                                <td className="py-3 px-3 max-w-[200px]">
                                  <p className="font-semibold text-gray-800 truncate">{areaLabel}</p>
                                </td>
                                <td className="py-3 px-3">
                                  <p className="font-bold text-gray-800 capitalize">{r.vehicle}</p>
                                  <p className="text-[10px] text-gray-500">{r.vehicleNo}</p>
                                </td>
                                <td className="py-3 px-3 font-black text-gray-900">{rStats.trips}</td>
                                <td className="py-3 px-3 font-black text-gray-900">
                                  ₹{rStats.grossFare.toLocaleString('en-IN')}
                                </td>
                                <td className="py-3 px-3">
                                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${r.status === 'approved' ? 'bg-emerald-100 text-emerald-700' : r.status === 'rejected' ? 'bg-red-100 text-red-700' : 'bg-yellow-100 text-yellow-800'}`}>
                                    {r.status}
                                  </span>
                                </td>
                                <td className="py-3 px-4">
                                  <div className="flex items-center justify-end gap-1.5">
                                    {r.online && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setSelectedLiveRiderId(r.id);
                                          mainScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                                        }}
                                        className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold text-[11px] cursor-pointer"
                                      >
                                        Locate
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => setSelectedRider(r)}
                                      className="px-3 py-1 rounded-lg bg-[#FFD000] hover:bg-yellow-400 text-black font-black text-[11px] cursor-pointer"
                                    >
                                      {r.status === 'pending' ? 'Verify' : 'Details'}
                                    </button>
                                    <button
                                      type="button"
                                      aria-label={`Remove ${r.name}`}
                                      title="Remove Rider"
                                      onClick={() => {
                                        setActionError('');
                                        setActionDialog({
                                          mode: 'confirm',
                                          title: 'Remove Rider',
                                          message: `Are you sure you want to permanently remove ${r.name} (${r.id})?`,
                                          confirmText: 'Remove Rider',
                                          danger: true,
                                          onConfirm: async () => {
                                            const res = await strictApiRequest(`/admin/partners/${r.id}`, { method: 'DELETE' });
                                            if (!res?.success) {
                                              showToast(res?.message || 'Failed to remove rider');
                                              return false;
                                            }
                                            setRiders((p) => p.filter((x) => x.id !== r.id));
                                            if (selectedRider?.id === r.id) setSelectedRider(null);
                                            addAudit('Removed Rider', 'Riders', r.id);
                                            showToast(`Rider ${r.name} removed`);
                                            return true;
                                          }
                                        });
                                      }}
                                      className="p-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 cursor-pointer transition"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Rider Verification & Details Modal */}
                {selectedRider && (
                  <div
                    className="fixed inset-0 z-[1100] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
                    onClick={() => setSelectedRider(null)}
                  >
                    <div
                      ref={riderVerifyRef}
                      className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-3.5 max-h-[88vh] overflow-y-auto"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center justify-between pb-2 border-b">
                        <h3 className="font-black text-sm text-gray-900">Rider Details – {selectedRider.id}</h3>
                        <button
                          type="button"
                          onClick={() => setSelectedRider(null)}
                          className="w-7 h-7 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-600 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex items-center gap-3 p-3 rounded-xl bg-gray-50">
                        <div className="w-10 h-10 rounded-full bg-[#FFD000] text-black flex items-center justify-center font-black">
                          {(selectedRider.name || 'R').charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0 flex-1">
                          <span className="font-black text-sm block truncate">{selectedRider.name}</span>
                          <span className="text-[11px] text-gray-500">Applied: {selectedRider.appliedOn}</span>
                        </div>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${selectedRider.online ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-200 text-gray-600'}`}>
                          {selectedRider.online ? 'Online' : 'Offline'}
                        </span>
                      </div>

                      {(() => {
                        const rStats = getRiderStats(selectedRider);
                        return (
                          <div className="grid grid-cols-2 gap-2">
                            <div className="p-2.5 rounded-xl bg-gray-50 border border-gray-100">
                              <p className="text-[10px] font-bold uppercase text-gray-400">Trips Completed</p>
                              <p className="text-base font-black text-gray-900">{rStats.trips}</p>
                            </div>
                            <div className="p-2.5 rounded-xl bg-gray-50 border border-gray-100">
                              <p className="text-[10px] font-bold uppercase text-gray-400">Full Trip Fare</p>
                              <p className="text-base font-black text-gray-900">₹{rStats.grossFare.toLocaleString('en-IN')}</p>
                            </div>
                            <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-100">
                              <p className="text-[10px] font-bold uppercase text-blue-700">Rider Earned ({100 - Number(settings.riderCommission || 10)}%)</p>
                              <p className="text-base font-black text-blue-800">₹{rStats.riderEarned.toLocaleString('en-IN')}</p>
                            </div>
                            <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-100">
                              <p className="text-[10px] font-bold uppercase text-emerald-700">Platform Fee ({settings.riderCommission || 10}%)</p>
                              <p className="text-base font-black text-emerald-700">₹{rStats.platformFee.toLocaleString('en-IN')}</p>
                            </div>
                          </div>
                        );
                      })()}

                      <div className="space-y-1.5 text-xs">
                        <span className="font-black block text-gray-800">Documents &amp; Profile</span>
                        {selectedRider.phone && <p><strong>Phone:</strong> {selectedRider.phone}</p>}
                        {selectedRider.email && <p><strong>Email:</strong> {selectedRider.email}</p>}
                        <p><strong>Current Area:</strong> {getRiderAreaLabel(selectedRider)}</p>
                        <p><strong>Operating Zone:</strong> {resolveCityStateLabel(selectedRider.city)}</p>
                        <p><strong>Vehicle:</strong> {selectedRider.vehicle} ({selectedRider.vehicleNo})</p>
                        {selectedRider.documents && typeof selectedRider.documents === 'object' && Object.keys(selectedRider.documents).length > 0 ? (
                          Object.entries(selectedRider.documents)
                            .filter(([docKey, docVal]) => docKey !== 'uploadedDocuments' && docVal !== null && typeof docVal !== 'object')
                            .map(([docKey, docVal]) => (
                              <div key={docKey} className="flex justify-between gap-2 p-2 rounded-lg bg-gray-50">
                                <span className="capitalize text-gray-600">{docKey.replace(/([A-Z])/g, ' $1').trim()}</span>
                                <span className="font-bold text-gray-900 text-right truncate max-w-[180px]">{String(docVal || 'Pending')}</span>
                              </div>
                            ))
                        ) : null}

                        <div className="pt-2 space-y-1.5">
                          <span className="font-black block text-gray-800">Uploaded Files</span>
                          {selectedRiderDocsLoading ? (
                            <p className="text-[11px] text-gray-500 p-2 rounded-lg bg-gray-50">Loading uploaded documents...</p>
                          ) : selectedRiderDocs.length > 0 ? (
                            selectedRiderDocs.map((doc) => (
                              <div key={doc.id} className="flex items-center justify-between gap-2 p-2 rounded-lg bg-gray-50 border border-gray-100">
                                <div className="min-w-0">
                                  <p className="font-bold text-gray-900 capitalize truncate">
                                    {String(doc.category || 'Document').replace(/-/g, ' ')}
                                  </p>
                                  <p className="text-[10px] text-gray-500 truncate">{doc.originalFilename || 'Attached file'}</p>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {doc.viewUrl && (
                                    <a
                                      href={doc.viewUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="px-2.5 py-1 rounded-lg bg-[#FFD000] hover:bg-yellow-400 text-black font-black text-[11px] inline-flex items-center gap-1"
                                    >
                                      <Eye className="w-3 h-3" /> View
                                    </a>
                                  )}
                                  {doc.downloadUrl && (
                                    <a
                                      href={doc.downloadUrl}
                                      download={doc.originalFilename}
                                      className="px-2 py-1 rounded-lg bg-white border border-gray-200 hover:bg-gray-100 text-gray-700 font-bold text-[11px] inline-flex items-center gap-1"
                                    >
                                      <Download className="w-3 h-3" />
                                    </a>
                                  )}
                                </div>
                              </div>
                            ))
                          ) : (() => {
                            const rawDocs = selectedRider.documents?.uploadedDocuments || selectedRider.uploadedDocuments;
                            const entries = rawDocs && typeof rawDocs === 'object'
                              ? Object.entries(rawDocs).filter(([, val]) => val && (typeof val === 'object' ? Object.keys(val).length > 0 : Boolean(val)))
                              : [];
                            if (entries.length === 0) {
                              return <p className="text-[11px] text-gray-500 p-2 rounded-lg bg-gray-50">No uploaded document files attached.</p>;
                            }
                            return entries.map(([catKey, val]) => {
                              const fileUrl = val?.viewUrl || val?.url || val?.s3Url || val?.fileUrl || (typeof val === 'string' && val.startsWith('http') ? val : '');
                              const fileName = val?.originalFilename || val?.fileName || val?.name || 'Uploaded';
                              return (
                                <div key={catKey} className="flex items-center justify-between gap-2 p-2 rounded-lg bg-gray-50 border border-gray-100">
                                  <div className="min-w-0">
                                    <p className="font-bold text-gray-900 capitalize truncate">
                                      {catKey.replace(/([A-Z])/g, ' $1').trim()}
                                    </p>
                                    <p className="text-[10px] text-gray-500 truncate">{fileName}</p>
                                  </div>
                                  {fileUrl ? (
                                    <a
                                      href={fileUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="px-2.5 py-1 rounded-lg bg-[#FFD000] hover:bg-yellow-400 text-black font-black text-[11px] inline-flex items-center gap-1 shrink-0"
                                    >
                                      <Eye className="w-3 h-3" /> View
                                    </a>
                                  ) : (
                                    <span className="text-[10px] font-bold text-emerald-700 shrink-0">✓ Uploaded</span>
                                  )}
                                </div>
                              );
                            });
                          })()}
                        </div>
                      </div>

                      {selectedRider.status === 'approved' ? (
                        <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 font-black text-xs text-center">
                          ✓ Approved &amp; Active
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-2 text-xs">
                          <button
                            onClick={() => handleOnboardingDecision('rider', selectedRider, 'approved')}
                            className="py-2 rounded-xl bg-emerald-600 text-white font-black cursor-pointer"
                          >
                            Approve Rider
                          </button>
                          {selectedRider.status !== 'rejected' && selectedRider.status !== 'declined' && (
                            <button
                              onClick={() => handleOnboardingDecision('rider', selectedRider, 'rejected')}
                              className="py-2 rounded-xl bg-red-600 text-white font-black cursor-pointer"
                            >
                              Reject Rider
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Default Food Categories & Vendor Custom Category Requests */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3 text-xs">
                    <div>
                      <h3 className="font-black text-sm text-gray-900">Default Food Categories ({foodCategories.length})</h3>
                      <p className="text-[11px] text-gray-500">Vendors choose from these active categories when adding menu items</p>
                    </div>
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const clean = newFoodCategory.trim();
                        if (!clean) return;
                        const res = await strictApiRequest('/admin/food-categories', {
                          method: 'POST',
                          body: JSON.stringify({ name: clean, sortOrder: foodCategories.length, active: true })
                        });
                        if (!res?.success) return showToast(res?.message || 'Failed to add category');
                        if (res.data) setFoodCategories((p) => [...p, res.data]);
                        setNewFoodCategory('');
                        showToast(`Added category "${clean}"`);
                      }}
                      className="flex gap-2"
                    >
                      <input
                        type="text"
                        value={newFoodCategory}
                        onChange={(e) => setNewFoodCategory(e.target.value)}
                        placeholder="Add new default category..."
                        className="flex-1 px-3 py-2 rounded-xl border border-gray-200 font-semibold"
                      />
                      <button type="submit" className="px-4 py-2 rounded-xl bg-[#FFD000] text-black font-black cursor-pointer shrink-0">
                        + Add
                      </button>
                    </form>
                    <div className="space-y-1.5 max-h-64 overflow-y-auto">
                      {foodCategories.map((c) => (
                        <div key={c.id} className="p-2.5 rounded-xl bg-gray-50 border border-gray-200 flex items-center justify-between gap-2">
                          {editingFoodCatId === c.id ? (
                            <div className="flex items-center gap-2 flex-1">
                              <input
                                type="text"
                                value={editingFoodCatName}
                                onChange={(e) => setEditingFoodCatName(e.target.value)}
                                className="flex-1 px-2.5 py-1 rounded-lg border border-[#FFD000] bg-white font-bold"
                              />
                              <button
                                type="button"
                                onClick={async () => {
                                  const clean = editingFoodCatName.trim();
                                  if (!clean) return;
                                  const res = await strictApiRequest(`/admin/food-categories/${c.id}`, {
                                    method: 'PUT',
                                    body: JSON.stringify({ name: clean })
                                  });
                                  if (!res?.success) return showToast(res?.message || 'Failed to update category');
                                  setFoodCategories((p) => p.map((x) => (x.id === c.id ? { ...x, name: clean } : x)));
                                  setEditingFoodCatId(null);
                                  showToast('Category updated');
                                }}
                                className="px-2.5 py-1 rounded-lg bg-[#10151F] text-[#FFD000] font-black text-[10px] cursor-pointer"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingFoodCatId(null)}
                                className="px-2 py-1 rounded-lg bg-gray-200 text-gray-700 font-bold text-[10px] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <>
                              <span className="font-bold text-gray-900">{c.name}</span>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const nextActive = c.active === false;
                                    const res = await strictApiRequest(`/admin/food-categories/${c.id}`, {
                                      method: 'PUT',
                                      body: JSON.stringify({ active: nextActive })
                                    });
                                    if (!res?.success) return showToast(res?.message || 'Failed to update status');
                                    setFoodCategories((p) => p.map((x) => (x.id === c.id ? { ...x, active: nextActive } : x)));
                                  }}
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-black cursor-pointer ${c.active !== false ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-200 text-gray-600'}`}
                                >
                                  {c.active !== false ? 'Active' : 'Disabled'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingFoodCatId(c.id);
                                    setEditingFoodCatName(c.name);
                                  }}
                                  className="p-1 text-blue-600 hover:bg-blue-50 rounded-lg cursor-pointer"
                                  title="Edit category"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    if (!window.confirm(`Delete category "${c.name}"?`)) return;
                                    const res = await strictApiRequest(`/admin/food-categories/${c.id}`, { method: 'DELETE' });
                                    if (!res?.success) return showToast(res?.message || 'Failed to delete category');
                                    setFoodCategories((p) => p.filter((x) => x.id !== c.id));
                                    showToast(`Deleted "${c.name}"`);
                                  }}
                                  className="p-1 text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                                  title="Delete category"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3 text-xs">
                    <div>
                      <h3 className="font-black text-sm text-gray-900">Vendor Category Requests ({categoryRequests.filter((r) => r.status === 'pending').length} Pending)</h3>
                      <p className="text-[11px] text-gray-500">Approve to add the requested category to global food categories</p>
                    </div>
                    <div className="space-y-2 max-h-72 overflow-y-auto">
                      {categoryRequests.length === 0 ? (
                        <p className="text-xs text-gray-500 py-6 text-center">No vendor category requests yet.</p>
                      ) : (
                        categoryRequests.map((reqItem) => {
                          const st = String(reqItem.status || 'pending').toLowerCase();
                          return (
                            <div key={reqItem.id} className="p-3 rounded-xl bg-gray-50 border border-gray-200 flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <p className="font-black text-gray-900 truncate">{reqItem.category_name}</p>
                                <p className="text-[11px] text-gray-500 truncate">Requested by {reqItem.restaurant_name || reqItem.restaurant_id}</p>
                              </div>
                              {st === 'pending' ? (
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const res = await strictApiRequest(`/admin/category-requests/${reqItem.id}`, {
                                        method: 'PUT',
                                        body: JSON.stringify({ status: 'approved' })
                                      });
                                      if (!res?.success) return showToast(res?.message || 'Failed to approve');
                                      setCategoryRequests((p) => p.map((x) => (x.id === reqItem.id ? { ...x, status: 'approved' } : x)));
                                      const catsRefresh = await apiRequest('/admin/food-categories');
                                      if (catsRefresh?.success && Array.isArray(catsRefresh.data)) setFoodCategories(catsRefresh.data);
                                      showToast(`Approved & added "${reqItem.category_name}"`);
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-black text-[10px] cursor-pointer"
                                  >
                                    Approve &amp; Add
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const res = await strictApiRequest(`/admin/category-requests/${reqItem.id}`, {
                                        method: 'PUT',
                                        body: JSON.stringify({ status: 'rejected' })
                                      });
                                      if (!res?.success) return showToast(res?.message || 'Failed to reject');
                                      setCategoryRequests((p) => p.map((x) => (x.id === reqItem.id ? { ...x, status: 'rejected' } : x)));
                                      showToast(`Rejected "${reqItem.category_name}"`);
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-red-50 text-red-600 font-black text-[10px] cursor-pointer"
                                  >
                                    Reject
                                  </button>
                                </div>
                              ) : (
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase shrink-0 ${st === 'approved' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                                  {st}
                                </span>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>


              </div>    );
          })()}

          {/* 5B. ALL ORDERS & BOOKINGS HISTORY */}
          {activeNav === 'all_orders' && (
            <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
              <div className="p-4 border-b flex flex-wrap justify-between items-center gap-2">
                <div>
                  <h2 className="font-black text-sm">All Orders &amp; Bookings History ({filteredFoodOrders.length + filteredParcels.length + filteredRides.length})</h2>
                  <p className="text-[11px] text-gray-500">Combined history across Food Orders, Parcel Deliveries, and Passenger Rides.</p>
                </div>
                <div className="flex gap-1.5 text-[11px] font-black">
                  <button type="button" onClick={() => navigateToSection('food_orders')} className="px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-yellow-100 text-gray-800 cursor-pointer">Food ({filteredFoodOrders.length})</button>
                  <button type="button" onClick={() => navigateToSection('parcels')} className="px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-yellow-100 text-gray-800 cursor-pointer">Parcels ({filteredParcels.length})</button>
                  <button type="button" onClick={() => navigateToSection('passenger_rides')} className="px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-yellow-100 text-gray-800 cursor-pointer">Rides ({filteredRides.length})</button>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-gray-50 text-gray-500 text-[10px] uppercase">
                    <tr>
                      <th className="p-3">Order ID</th><th className="p-3">Service</th><th className="p-3">Customer</th>
                      <th className="p-3">Route</th><th className="p-3">Rider</th><th className="p-3">Amount</th><th className="p-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {[
                      ...filteredFoodOrders.map((o) => ({ id: o.id, service: 'FOOD', customer: o.customer, route: `${o.pickup} → ${o.drop}`, rider: o.rider, amt: o.fare, status: o.status, ts: o.createdAtMs || 0, nav: 'food_orders' })),
                      ...filteredParcels.map((p) => ({ id: p.id, service: 'PARCEL', customer: p.sender, route: `${p.pickup} → ${p.drop}`, rider: p.rider, amt: p.amount, status: p.status, ts: p.createdAtMs || 0, nav: 'parcels' })),
                      ...filteredRides.map((r) => ({ id: r.id, service: 'RIDE', customer: r.customer, route: `${r.pickup} → ${r.drop}`, rider: r.rider, amt: r.fare, status: r.status, ts: r.createdAtMs || 0, nav: 'passenger_rides' }))
                    ]
                      .sort((a, b) => b.ts - a.ts)
                      .map((item) => (
                        <tr key={`${item.service}_${item.id}`} onClick={() => navigateToSection(item.nav)} className="hover:bg-yellow-50/50 cursor-pointer">
                          <td className="p-3 font-black">{item.id}</td>
                          <td className="p-3"><span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-800 font-black text-[10px]">{item.service}</span></td>
                          <td className="p-3">{item.customer}</td>
                          <td className="p-3 max-w-xs truncate">{item.route}</td>
                          <td className="p-3 font-bold">{item.rider}</td>
                          <td className="p-3 font-bold">₹{item.amt}</td>
                          <td className="p-3">
                            <span className={`px-2 py-0.5 rounded-full font-black text-[10px] ${['completed', 'delivered'].includes(String(item.status).toLowerCase())
                              ? 'bg-emerald-50 text-emerald-700'
                              : String(item.status).toLowerCase() === 'cancelled'
                                ? 'bg-red-50 text-red-700'
                                : 'bg-amber-50 text-amber-700'
                              }`}>{item.status}</span>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 6. FOOD ORDERS */}
          {activeNav === 'food_orders' && (() => {
            const PAGE_SIZE = 10;
            const shortPlace = (txt) => {
              const parts = String(txt || '-').split(',').map((s) => s.trim()).filter(Boolean);
              return parts.slice(0, 2).join(', ') || '-';
            };
            const isCancelled = (s) => ['cancelled', 'rejected', 'refunded'].includes(String(s || '').toLowerCase());
            const statusPill = (st) => {
              const s = String(st || '').toLowerCase();
              if (['delivered', 'completed'].includes(s)) return 'bg-emerald-100 text-emerald-700';
              if (s === 'refunded') return 'bg-purple-100 text-purple-700';
              if (['cancelled', 'rejected'].includes(s)) return 'bg-red-100 text-red-700';
              return 'bg-blue-100 text-blue-700';
            };

            const activeFood = filteredFoodOrders.filter((o) => !isCompletedOrder(o) && !isCancelled(o.status));
            const doneFood = filteredFoodOrders.filter(isCompletedOrder);
            const cancelledFood = filteredFoodOrders.filter((o) => isCancelled(o.status));
            const foodCommissionGained = doneFood.reduce((s, o) => s + Math.round(Number(o.foodBase ?? o.fare ?? 0) * foodCommRate), 0);

            const visibleFood = filteredFoodOrders.filter((o) => {
              if (foodTab === 'active') return !isCompletedOrder(o) && !isCancelled(o.status);
              if (foodTab === 'completed') return isCompletedOrder(o);
              if (foodTab === 'cancelled') return isCancelled(o.status);
              return true;
            });
            const totalPages = Math.max(1, Math.ceil(visibleFood.length / PAGE_SIZE));
            const safePage = Math.min(foodPage, totalPages);
            const pagedFood = visibleFood.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

            return (
              <div className="space-y-4">
                <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                  <div onClick={() => { setFoodTab('all'); setFoodPage(1); }} className="bg-white p-3.5 rounded-2xl border border-gray-200 shadow-xs cursor-pointer">
                    <div className="flex items-center justify-between text-gray-500 text-[10px] font-bold uppercase">
                      <span>Total Food Orders</span>
                      <ShoppingBag className="w-3.5 h-3.5 text-gray-700" />
                    </div>
                    <p className="text-lg font-black text-gray-900 mt-1">{filteredFoodOrders.length}</p>
                    <p className="text-[10px] text-gray-500 font-semibold mt-0.5">All recorded orders</p>
                  </div>
                  <div onClick={() => { setFoodTab('active'); setFoodPage(1); }} className="bg-white p-3.5 rounded-2xl border border-blue-200 shadow-xs cursor-pointer">
                    <div className="flex items-center justify-between text-blue-700 text-[10px] font-bold uppercase">
                      <span>Active / In Progress</span>
                      <Clock className="w-3.5 h-3.5 text-blue-600" />
                    </div>
                    <p className="text-lg font-black text-blue-700 mt-1">{activeFood.length}</p>
                    <p className="text-[10px] text-gray-500 font-semibold mt-0.5">Click to filter active</p>
                  </div>
                  <div onClick={() => { setFoodTab('completed'); setFoodPage(1); }} className="bg-white p-3.5 rounded-2xl border border-emerald-200 shadow-xs cursor-pointer">
                    <div className="flex items-center justify-between text-emerald-700 text-[10px] font-bold uppercase">
                      <span>Delivered</span>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    </div>
                    <p className="text-lg font-black text-emerald-700 mt-1">{doneFood.length}</p>
                    <p className="text-[10px] text-gray-500 font-semibold mt-0.5">Completed deliveries</p>
                  </div>
                  <div onClick={() => { setFoodTab('cancelled'); setFoodPage(1); }} className="bg-white p-3.5 rounded-2xl border border-gray-200 shadow-xs cursor-pointer">
                    <div className="flex items-center justify-between text-red-700 text-[10px] font-bold uppercase">
                      <span>Cancelled / Refunded</span>
                      <X className="w-3.5 h-3.5 text-red-500" />
                    </div>
                    <p className="text-lg font-black text-red-700 mt-1">{cancelledFood.length}</p>
                    <p className="text-[10px] text-gray-500 font-semibold mt-0.5">Click to inspect</p>
                  </div>
                  <div className="bg-emerald-50/70 p-3.5 rounded-2xl border border-emerald-200 shadow-xs">
                    <div className="flex items-center justify-between text-emerald-800 text-[10px] font-bold uppercase">
                      <span>Platform Revenue</span>
                      <DollarSign className="w-3.5 h-3.5 text-emerald-700" />
                    </div>
                    <p className="text-lg font-black text-emerald-700 mt-1">₹{foodCommissionGained.toLocaleString('en-IN')}</p>
                    <p className="text-[10px] text-emerald-700 font-semibold mt-0.5">{settings.restaurantCommission || 15}% from delivered orders</p>
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
                  <div className="p-3.5 border-b flex flex-wrap justify-between items-center gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { id: 'all', label: `All (${filteredFoodOrders.length})` },
                        { id: 'active', label: `Active (${activeFood.length})` },
                        { id: 'completed', label: `Delivered (${doneFood.length})` },
                        { id: 'cancelled', label: `Cancelled (${cancelledFood.length})` }
                      ].map((t) => (
                        <button
                          key={t.id}
                          onClick={() => { setFoodTab(t.id); setFoodPage(1); }}
                          className={`px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer ${foodTab === t.id ? 'bg-[#FFD000] text-black' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                    <span className="text-[11px] text-gray-500 font-semibold">Page {safePage} of {totalPages}</span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-gray-50 border-b text-gray-500 text-[10px] uppercase font-black">
                        <tr>
                          <th className="py-2.5 px-3">Order</th>
                          <th className="py-2.5 px-3">Customer &amp; Drop</th>
                          <th className="py-2.5 px-3">Rider</th>
                          <th className="py-2.5 px-3">Order Total</th>
                          <th className="py-2.5 px-3">Status</th>
                          <th className="py-2.5 px-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {pagedFood.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="p-6 text-center text-gray-500 font-semibold">
                              No food delivery orders in this filter.
                            </td>
                          </tr>
                        ) : (
                          pagedFood.map((o) => (
                            <tr
                              key={o.id}
                              onClick={() => setSelectedFoodOrder(o)}
                              className="hover:bg-yellow-50/50 cursor-pointer transition"
                            >
                              <td className="py-2.5 px-3">
                                <p className="font-black text-gray-900">{o.restaurant}</p>
                                <p className="text-[10px] text-gray-500">{o.id} · {o.createdAtMs ? new Date(o.createdAtMs).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) : 'Recent'}</p>
                              </td>
                              <td className="py-2.5 px-3">
                                <p className="font-bold text-gray-800">{o.customer}</p>
                                <p className="text-[10px] text-gray-500">{shortPlace(o.drop)}</p>
                              </td>
                              <td className="py-2.5 px-3 font-semibold text-gray-700">{resolveRiderDisplay(o.rider)}</td>
                              <td className="py-2.5 px-3 font-black text-gray-900">₹{o.fare}</td>
                              <td className="py-2.5 px-3">
                                <span className={`px-2 py-0.5 rounded-full font-black text-[10px] uppercase ${statusPill(o.status)}`}>
                                  {String(o.status || '').replace(/_/g, ' ')}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-right">
                                <button
                                  type="button"
                                  onClick={(e) => { e.stopPropagation(); setSelectedFoodOrder(o); }}
                                  className="px-3 py-1 rounded-lg bg-[#FFD000] text-black font-black text-[11px] cursor-pointer"
                                >
                                  Details
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                  {totalPages > 1 && (
                    <div className="p-3 border-t flex items-center justify-between text-xs">
                      <span className="text-gray-500 font-semibold">
                        Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, visibleFood.length)} of {visibleFood.length}
                      </span>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          disabled={safePage <= 1}
                          onClick={() => setFoodPage((p) => Math.max(1, p - 1))}
                          className="px-3 py-1 rounded-lg bg-gray-100 font-bold disabled:opacity-40 cursor-pointer"
                        >
                          Prev
                        </button>
                        <button
                          type="button"
                          disabled={safePage >= totalPages}
                          onClick={() => setFoodPage((p) => Math.min(totalPages, p + 1))}
                          className="px-3 py-1 rounded-lg bg-gray-100 font-bold disabled:opacity-40 cursor-pointer"
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Food Order Details Modal */}
                {selectedFoodOrder && (() => {
                  const st = String(selectedFoodOrder.status || '').toLowerCase();
                  const isCancelledFood = ['cancelled', 'rejected', 'refunded'].includes(st);
                  const fullAmt = Number(selectedFoodOrder.fare || 0);
                  const riderFeeAmt = isCancelledFood ? 0 : Number(selectedFoodOrder.deliveryFee ?? selectedFoodOrder.delivery_fee ?? 40);
                  const foodBaseAmt = isCancelledFood ? 0 : Number(selectedFoodOrder.foodBase ?? Math.max(0, fullAmt - riderFeeAmt));
                  const platAmt = isCancelledFood ? 0 : Math.round(foodBaseAmt * foodCommRate);
                  const restAmt = isCancelledFood ? 0 : Math.max(0, foodBaseAmt - platAmt);
                  const stageIdx = ['delivered', 'completed'].includes(st)
                    ? 4
                    : ['picked_up', 'arriving'].includes(st)
                      ? 3
                      : ['ready', 'accepted_by_rider'].includes(st)
                        ? 2
                        : ['preparing', 'accepted'].includes(st)
                          ? 1
                          : 0;
                  return (
                    <div className="fixed inset-0 z-[1100] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4" onClick={() => setSelectedFoodOrder(null)}>
                      <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-3 text-xs" onClick={(e) => e.stopPropagation()}>
                        <div className="flex justify-between items-center pb-2 border-b">
                          <div className="flex items-center gap-2">
                            <h3 className="font-black text-sm">Order #{selectedFoodOrder.id}</h3>
                            <span className={`text-[10px] font-black px-2 py-0.5 rounded-full uppercase ${statusPill(selectedFoodOrder.status)}`}>
                              {String(selectedFoodOrder.status || '').replace(/_/g, ' ')}
                            </span>
                          </div>
                          <button type="button" onClick={() => setSelectedFoodOrder(null)} className="w-7 h-7 rounded-full bg-gray-100 flex items-center justify-center cursor-pointer">
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          <div className="p-2 rounded-xl bg-gray-50 border border-gray-100">
                            <p className="text-[9px] font-bold uppercase text-gray-400">Full Amount</p>
                            <p className="text-sm font-black text-gray-900">₹{fullAmt.toLocaleString('en-IN')}</p>
                          </div>
                          <div className="p-2 rounded-xl bg-emerald-50 border border-emerald-100">
                            <p className="text-[9px] font-bold uppercase text-emerald-700">Platform ({settings.restaurantCommission ?? 15}%)</p>
                            <p className="text-sm font-black text-emerald-700">₹{platAmt.toLocaleString('en-IN')}</p>
                          </div>
                          <div className="p-2 rounded-xl bg-amber-50 border border-amber-100">
                            <p className="text-[9px] font-bold uppercase text-amber-800">Rest. Share</p>
                            <p className="text-sm font-black text-amber-900">₹{restAmt.toLocaleString('en-IN')}</p>
                          </div>
                          <div className="p-2 rounded-xl bg-blue-50 border border-blue-100">
                            <p className="text-[9px] font-bold uppercase text-blue-700">Rider Fee</p>
                            <p className="text-sm font-black text-blue-900">₹{riderFeeAmt.toLocaleString('en-IN')}</p>
                          </div>
                        </div>
                        <div className="p-2.5 rounded-xl bg-gray-50 space-y-1">
                          <p><strong>Customer:</strong> {selectedFoodOrder.customer}</p>
                          <p><strong>Restaurant:</strong> {selectedFoodOrder.restaurant}</p>
                          <p><strong>Assigned Rider:</strong> {resolveRiderDisplay(selectedFoodOrder.rider)}</p>
                          <p><strong>Delivery Address:</strong> {selectedFoodOrder.drop}</p>
                          <p><strong>Payment:</strong> {selectedFoodOrder.payment}</p>
                        </div>
                        {isCancelledFood ? (
                          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 font-bold">
                            Order {String(selectedFoodOrder.status || '').toUpperCase()} — No platform revenue earned.
                          </div>
                        ) : (
                          <div className="space-y-2">
                            {['Order Placed', 'Preparing / Rider Assigned', 'Ready for Pickup', 'Order Picked Up', 'Delivered'].map((step, i) => (
                              <div key={step} className="flex items-center gap-2">
                                <span className={`w-2.5 h-2.5 rounded-full ${i <= stageIdx ? 'bg-emerald-500' : 'bg-gray-300'}`}></span>
                                <span className="font-semibold">{step}</span>
                              </div>
                            ))}
                          </div>
                        )}
                        {!isCancelledFood && !['delivered', 'completed'].includes(st) && (
                          <button
                            onClick={() => {
                              const defaultRider = selectedFoodOrder.rider !== '-' ? selectedFoodOrder.rider : (riders.find((r) => r.status === 'approved')?.id || riders[0]?.id || 'ptn_ramesh');
                              setActionInput(defaultRider);
                              setActionError('');
                              setActionDialog({
                                mode: 'select_rider',
                                title: `Dispatch Rider · #${selectedFoodOrder.id}`,
                                label: 'Select Rider Partner',
                                confirmText: 'Assign & Dispatch',
                                onConfirm: async (nextRider) => {
                                  if (!nextRider) return false;
                                  const res = await strictApiRequest(`/admin/orders/food/${selectedFoodOrder.id}`, {
                                    method: 'PUT',
                                    body: JSON.stringify({ status: 'preparing', partnerId: nextRider })
                                  });
                                  if (!res?.success) {
                                    showToast(res?.message || 'Failed to update food order');
                                    return false;
                                  }
                                  setFoodOrders((p) => p.map((x) => (x.id === selectedFoodOrder.id ? { ...x, rider: nextRider, partner_id: nextRider, status: 'preparing' } : x)));
                                  setSelectedFoodOrder((p) => ({ ...p, rider: nextRider, partner_id: nextRider, status: 'preparing' }));
                                  addAudit(`Dispatched ${nextRider}`, 'Food Orders', selectedFoodOrder.id);
                                  showToast(`Dispatched ${nextRider} to #${selectedFoodOrder.id}`);
                                  return true;
                                }
                              });
                            }}
                            className="w-full py-2.5 rounded-xl bg-[#FFD000] text-black font-black text-xs cursor-pointer"
                          >
                            🛵 Reassign / Dispatch Rider
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })()}
              </div>
            );
          })()}

          {/* 7. PARCELS */}
          {activeNav === 'parcels' && (() => {
            const PAGE_SIZE = 10;
            const shortPlace = (txt) => {
              const parts = String(txt || '-').split(',').map((s) => s.trim()).filter(Boolean);
              return parts.slice(0, 2).join(', ') || '-';
            };
            const isCancelled = (s) => ['cancelled', 'rejected', 'refunded'].includes(String(s || '').toLowerCase());
            const statusPill = (st) => {
              const s = String(st || '').toLowerCase();
              if (['delivered', 'completed'].includes(s)) return 'bg-emerald-100 text-emerald-700';
              if (s === 'refunded') return 'bg-purple-100 text-purple-700';
              if (['cancelled', 'rejected'].includes(s)) return 'bg-red-100 text-red-700';
              return 'bg-blue-100 text-blue-700';
            };

            const activeParcels = filteredParcels.filter((p) => !isCompletedOrder(p) && !isCancelled(p.status));
            const doneParcels = filteredParcels.filter(isCompletedOrder);
            const cancelledParcels = filteredParcels.filter((p) => isCancelled(p.status));
            const parcelCommissionGained = doneParcels.reduce((s, p) => s + Math.round(Number(p.amount || 0) * riderCommRate), 0);

            const visibleParcels = filteredParcels.filter((p) => {
              if (parcelTab === 'active') return !isCompletedOrder(p) && !isCancelled(p.status);
              if (parcelTab === 'completed') return isCompletedOrder(p);
              if (parcelTab === 'cancelled') return isCancelled(p.status);
              return true;
            });
            const totalPages = Math.max(1, Math.ceil(visibleParcels.length / PAGE_SIZE));
            const safePage = Math.min(parcelPage, totalPages);
            const pagedParcels = visibleParcels.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

            return (
              <div className="space-y-4">
                <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                  <div onClick={() => { setParcelTab('all'); setParcelPage(1); }} className="bg-white p-3.5 rounded-2xl border border-gray-200 shadow-xs cursor-pointer">
                    <div className="flex items-center justify-between text-gray-500 text-[10px] font-bold uppercase">
                      <span>Total Parcels</span>
                      <Package className="w-3.5 h-3.5 text-gray-700" />
                    </div>
                    <p className="text-lg font-black text-gray-900 mt-1">{filteredParcels.length}</p>
                    <p className="text-[10px] text-gray-500 font-semibold mt-0.5">All parcel requests</p>
                  </div>
                  <div onClick={() => { setParcelTab('active'); setParcelPage(1); }} className="bg-white p-3.5 rounded-2xl border border-blue-200 shadow-xs cursor-pointer">
                    <div className="flex items-center justify-between text-blue-700 text-[10px] font-bold uppercase">
                      <span>Active / In Transit</span>
                      <Clock className="w-3.5 h-3.5 text-blue-600" />
                    </div>
                    <p className="text-lg font-black text-blue-700 mt-1">{activeParcels.length}</p>
                    <p className="text-[10px] text-gray-500 font-semibold mt-0.5">Click to assign/track</p>
                  </div>
                  <div onClick={() => { setParcelTab('completed'); setParcelPage(1); }} className="bg-white p-3.5 rounded-2xl border border-emerald-200 shadow-xs cursor-pointer">
                    <div className="flex items-center justify-between text-emerald-700 text-[10px] font-bold uppercase">
                      <span>Delivered</span>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    </div>
                    <p className="text-lg font-black text-emerald-700 mt-1">{doneParcels.length}</p>
                    <p className="text-[10px] text-gray-500 font-semibold mt-0.5">Completed parcels</p>
                  </div>
                  <div onClick={() => { setParcelTab('cancelled'); setParcelPage(1); }} className="bg-white p-3.5 rounded-2xl border border-gray-200 shadow-xs cursor-pointer">
                    <div className="flex items-center justify-between text-red-700 text-[10px] font-bold uppercase">
                      <span>Cancelled / Refunded</span>
                      <X className="w-3.5 h-3.5 text-red-500" />
                    </div>
                    <p className="text-lg font-black text-red-700 mt-1">{cancelledParcels.length}</p>
                    <p className="text-[10px] text-gray-500 font-semibold mt-0.5">Click to view history</p>
                  </div>
                  <div className="bg-emerald-50/70 p-3.5 rounded-2xl border border-emerald-200 shadow-xs">
                    <div className="flex items-center justify-between text-emerald-800 text-[10px] font-bold uppercase">
                      <span>Platform Revenue</span>
                      <DollarSign className="w-3.5 h-3.5 text-emerald-700" />
                    </div>
                    <p className="text-lg font-black text-emerald-700 mt-1">₹{parcelCommissionGained.toLocaleString('en-IN')}</p>
                    <p className="text-[10px] text-emerald-700 font-semibold mt-0.5">{settings.riderCommission || 10}% from delivered parcels</p>
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
                  <div className="p-3.5 border-b flex flex-wrap justify-between items-center gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { id: 'all', label: `All (${filteredParcels.length})` },
                        { id: 'active', label: `Active (${activeParcels.length})` },
                        { id: 'completed', label: `Delivered (${doneParcels.length})` },
                        { id: 'cancelled', label: `Cancelled / Refunded (${cancelledParcels.length})` }
                      ].map((t) => (
                        <button
                          key={t.id}
                          onClick={() => { setParcelTab(t.id); setParcelPage(1); }}
                          className={`px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer ${parcelTab === t.id ? 'bg-[#FFD000] text-black' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                    <span className="text-[11px] text-gray-500 font-semibold">Page {safePage} of {totalPages}</span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-gray-50 border-b text-gray-500 text-[10px] uppercase font-black">
                        <tr>
                          <th className="py-2.5 px-3">Parcel</th>
                          <th className="py-2.5 px-3">Sender → Receiver</th>
                          <th className="py-2.5 px-3">Route (Area)</th>
                          <th className="py-2.5 px-3">Type &amp; Fare</th>
                          <th className="py-2.5 px-3">Status</th>
                          <th className="py-2.5 px-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {pagedParcels.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="p-6 text-center text-gray-500 font-semibold">
                              No parcel deliveries in this filter.
                            </td>
                          </tr>
                        ) : pagedParcels.map((p) => (
                          <tr key={p.id} className="hover:bg-gray-50/80 transition">
                            <td className="py-2.5 px-3">
                              <p className="font-black text-gray-900">{p.id}</p>
                              <p className="text-[10px] text-gray-500">{p.createdAtMs ? new Date(p.createdAtMs).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) : 'Recent'}</p>
                            </td>
                            <td className="py-2.5 px-3">
                              <p className="font-bold text-gray-800">{p.sender} → {p.receiver}</p>
                            </td>
                            <td className="py-2.5 px-3">
                              <p className="text-gray-700 font-medium">{shortPlace(p.pickup)} → {shortPlace(p.drop)}</p>
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <p className="font-black text-emerald-700">₹{p.amount}</p>
                              <p className="text-[10px] text-gray-500">{p.type}</p>
                            </td>
                            <td className="py-2.5 px-3">
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${statusPill(p.status)}`}>
                                {String(p.status || '').replace(/_/g, ' ')}
                              </span>
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setSelectedParcel(p)}
                                  className="px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold text-[11px] cursor-pointer"
                                >
                                  Details
                                </button>
                                {!['delivered', 'completed', 'cancelled', 'refunded'].includes(String(p.status || '').toLowerCase()) && (
                                  <button
                                    onClick={() => {
                                      const defaultRider = p.rider !== '-' ? p.rider : (riders.find((r) => r.status === 'approved')?.id || riders[0]?.id || 'ptn_ramesh');
                                      setActionInput(defaultRider);
                                      setActionError('');
                                      setActionDialog({
                                        mode: 'select_rider',
                                        title: `Assign Rider · Parcel ${p.id}`,
                                        label: 'Select Rider Partner',
                                        confirmText: 'Assign Rider',
                                        onConfirm: async (nextRider) => {
                                          if (!nextRider) return false;
                                          const res = await strictApiRequest(`/admin/orders/parcel/${p.id}`, {
                                            method: 'PUT',
                                            body: JSON.stringify({ status: 'accepted', partnerId: nextRider })
                                          });
                                          if (!res?.success) {
                                            showToast(res?.message || 'Failed to assign rider to parcel');
                                            return false;
                                          }
                                          setParcels((prev) => prev.map((x) => (x.id === p.id ? { ...x, rider: nextRider, partner_id: nextRider, status: 'accepted' } : x)));
                                          addAudit(`Assigned Rider (${nextRider})`, 'Parcels', p.id);
                                          showToast(`Rider ${nextRider} assigned to ${p.id}`);
                                          return true;
                                        }
                                      });
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-[#FFD000] text-black font-black text-[11px] cursor-pointer"
                                  >
                                    Assign
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {totalPages > 1 && (
                    <div className="p-3 border-t flex items-center justify-between text-xs">
                      <span className="text-gray-500 font-semibold">
                        Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, visibleParcels.length)} of {visibleParcels.length}
                      </span>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          disabled={safePage <= 1}
                          onClick={() => setParcelPage((p) => Math.max(1, p - 1))}
                          className="px-3 py-1 rounded-lg bg-gray-100 font-bold disabled:opacity-40 cursor-pointer"
                        >
                          Prev
                        </button>
                        <button
                          type="button"
                          disabled={safePage >= totalPages}
                          onClick={() => setParcelPage((p) => Math.min(totalPages, p + 1))}
                          className="px-3 py-1 rounded-lg bg-gray-100 font-bold disabled:opacity-40 cursor-pointer"
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {selectedParcel && (
                  <div className="fixed inset-0 z-[1100] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4" onClick={() => setSelectedParcel(null)}>
                    <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-3 text-xs" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-between pb-2 border-b">
                        <h3 className="font-black text-sm">Parcel #{selectedParcel.id}</h3>
                        <button type="button" onClick={() => setSelectedParcel(null)} className="w-7 h-7 rounded-full bg-gray-100 flex items-center justify-center cursor-pointer">
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="grid grid-cols-3 gap-2 pt-1">
                        {(() => {
                          const isCan = isCancelled(selectedParcel.status);
                          const full = Number(selectedParcel.amount || 0);
                          const plat = isCan ? 0 : Math.round(full * riderCommRate);
                          const rShare = isCan ? 0 : Math.max(0, full - plat);
                          return (
                            <>
                              <div className="p-2 rounded-xl bg-gray-50 border border-gray-100">
                                <p className="text-[9px] font-bold uppercase text-gray-400">Full Amount</p>
                                <p className="text-sm font-black text-gray-900">₹{full.toLocaleString('en-IN')}</p>
                              </div>
                              <div className="p-2 rounded-xl bg-emerald-50 border border-emerald-100">
                                <p className="text-[9px] font-bold uppercase text-emerald-700">Platform ({settings.riderCommission || 10}%)</p>
                                <p className="text-sm font-black text-emerald-700">₹{plat.toLocaleString('en-IN')}</p>
                              </div>
                              <div className="p-2 rounded-xl bg-blue-50 border border-blue-100">
                                <p className="text-[9px] font-bold uppercase text-blue-700">Rider Share</p>
                                <p className="text-sm font-black text-blue-800">₹{rShare.toLocaleString('en-IN')}</p>
                              </div>
                            </>
                          );
                        })()}
                      </div>
                      <div className="space-y-1.5">
                        <p><strong>Status:</strong> <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${statusPill(selectedParcel.status)}`}>{selectedParcel.status}</span></p>
                        <p><strong>Sender → Receiver:</strong> {selectedParcel.sender} → {selectedParcel.receiver}</p>
                        <p><strong>Package Type:</strong> {selectedParcel.type}</p>
                        <p><strong>Pickup Full Address:</strong> {selectedParcel.pickup}</p>
                        <p><strong>Drop Full Address:</strong> {selectedParcel.drop}</p>
                        <p><strong>Assigned Rider:</strong> {resolveRiderDisplay(selectedParcel.rider)}</p>
                        <p><strong>Payment:</strong> {selectedParcel.payment}</p>
                        <p><strong>Date:</strong> {selectedParcel.createdAtMs ? new Date(selectedParcel.createdAtMs).toLocaleString('en-IN') : 'Recent'}</p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Default Food Categories & Vendor Custom Category Requests */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3 text-xs">
                    <div>
                      <h3 className="font-black text-sm text-gray-900">Default Food Categories ({foodCategories.length})</h3>
                      <p className="text-[11px] text-gray-500">Vendors choose from these active categories when adding menu items</p>
                    </div>
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const clean = newFoodCategory.trim();
                        if (!clean) return;
                        const res = await strictApiRequest('/admin/food-categories', {
                          method: 'POST',
                          body: JSON.stringify({ name: clean, sortOrder: foodCategories.length, active: true })
                        });
                        if (!res?.success) return showToast(res?.message || 'Failed to add category');
                        if (res.data) setFoodCategories((p) => [...p, res.data]);
                        setNewFoodCategory('');
                        showToast(`Added category "${clean}"`);
                      }}
                      className="flex gap-2"
                    >
                      <input
                        type="text"
                        value={newFoodCategory}
                        onChange={(e) => setNewFoodCategory(e.target.value)}
                        placeholder="Add new default category..."
                        className="flex-1 px-3 py-2 rounded-xl border border-gray-200 font-semibold"
                      />
                      <button type="submit" className="px-4 py-2 rounded-xl bg-[#FFD000] text-black font-black cursor-pointer shrink-0">
                        + Add
                      </button>
                    </form>
                    <div className="space-y-1.5 max-h-64 overflow-y-auto">
                      {foodCategories.map((c) => (
                        <div key={c.id} className="p-2.5 rounded-xl bg-gray-50 border border-gray-200 flex items-center justify-between gap-2">
                          {editingFoodCatId === c.id ? (
                            <div className="flex items-center gap-2 flex-1">
                              <input
                                type="text"
                                value={editingFoodCatName}
                                onChange={(e) => setEditingFoodCatName(e.target.value)}
                                className="flex-1 px-2.5 py-1 rounded-lg border border-[#FFD000] bg-white font-bold"
                              />
                              <button
                                type="button"
                                onClick={async () => {
                                  const clean = editingFoodCatName.trim();
                                  if (!clean) return;
                                  const res = await strictApiRequest(`/admin/food-categories/${c.id}`, {
                                    method: 'PUT',
                                    body: JSON.stringify({ name: clean })
                                  });
                                  if (!res?.success) return showToast(res?.message || 'Failed to update category');
                                  setFoodCategories((p) => p.map((x) => (x.id === c.id ? { ...x, name: clean } : x)));
                                  setEditingFoodCatId(null);
                                  showToast('Category updated');
                                }}
                                className="px-2.5 py-1 rounded-lg bg-[#10151F] text-[#FFD000] font-black text-[10px] cursor-pointer"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingFoodCatId(null)}
                                className="px-2 py-1 rounded-lg bg-gray-200 text-gray-700 font-bold text-[10px] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <>
                              <span className="font-bold text-gray-900">{c.name}</span>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const nextActive = c.active === false;
                                    const res = await strictApiRequest(`/admin/food-categories/${c.id}`, {
                                      method: 'PUT',
                                      body: JSON.stringify({ active: nextActive })
                                    });
                                    if (!res?.success) return showToast(res?.message || 'Failed to update status');
                                    setFoodCategories((p) => p.map((x) => (x.id === c.id ? { ...x, active: nextActive } : x)));
                                  }}
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-black cursor-pointer ${c.active !== false ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-200 text-gray-600'}`}
                                >
                                  {c.active !== false ? 'Active' : 'Disabled'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingFoodCatId(c.id);
                                    setEditingFoodCatName(c.name);
                                  }}
                                  className="p-1 text-blue-600 hover:bg-blue-50 rounded-lg cursor-pointer"
                                  title="Edit category"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    if (!window.confirm(`Delete category "${c.name}"?`)) return;
                                    const res = await strictApiRequest(`/admin/food-categories/${c.id}`, { method: 'DELETE' });
                                    if (!res?.success) return showToast(res?.message || 'Failed to delete category');
                                    setFoodCategories((p) => p.filter((x) => x.id !== c.id));
                                    showToast(`Deleted "${c.name}"`);
                                  }}
                                  className="p-1 text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                                  title="Delete category"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3 text-xs">
                    <div>
                      <h3 className="font-black text-sm text-gray-900">Vendor Category Requests ({categoryRequests.filter((r) => r.status === 'pending').length} Pending)</h3>
                      <p className="text-[11px] text-gray-500">Approve to add the requested category to global food categories</p>
                    </div>
                    <div className="space-y-2 max-h-72 overflow-y-auto">
                      {categoryRequests.length === 0 ? (
                        <p className="text-xs text-gray-500 py-6 text-center">No vendor category requests yet.</p>
                      ) : (
                        categoryRequests.map((reqItem) => {
                          const st = String(reqItem.status || 'pending').toLowerCase();
                          return (
                            <div key={reqItem.id} className="p-3 rounded-xl bg-gray-50 border border-gray-200 flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <p className="font-black text-gray-900 truncate">{reqItem.category_name}</p>
                                <p className="text-[11px] text-gray-500 truncate">Requested by {reqItem.restaurant_name || reqItem.restaurant_id}</p>
                              </div>
                              {st === 'pending' ? (
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const res = await strictApiRequest(`/admin/category-requests/${reqItem.id}`, {
                                        method: 'PUT',
                                        body: JSON.stringify({ status: 'approved' })
                                      });
                                      if (!res?.success) return showToast(res?.message || 'Failed to approve');
                                      setCategoryRequests((p) => p.map((x) => (x.id === reqItem.id ? { ...x, status: 'approved' } : x)));
                                      const catsRefresh = await apiRequest('/admin/food-categories');
                                      if (catsRefresh?.success && Array.isArray(catsRefresh.data)) setFoodCategories(catsRefresh.data);
                                      showToast(`Approved & added "${reqItem.category_name}"`);
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-black text-[10px] cursor-pointer"
                                  >
                                    Approve &amp; Add
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const res = await strictApiRequest(`/admin/category-requests/${reqItem.id}`, {
                                        method: 'PUT',
                                        body: JSON.stringify({ status: 'rejected' })
                                      });
                                      if (!res?.success) return showToast(res?.message || 'Failed to reject');
                                      setCategoryRequests((p) => p.map((x) => (x.id === reqItem.id ? { ...x, status: 'rejected' } : x)));
                                      showToast(`Rejected "${reqItem.category_name}"`);
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-red-50 text-red-600 font-black text-[10px] cursor-pointer"
                                  >
                                    Reject
                                  </button>
                                </div>
                              ) : (
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase shrink-0 ${st === 'approved' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                                  {st}
                                </span>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>


              </div>    );
          })()}

          {/* 8. PASSENGER RIDES */}
          {activeNav === 'passenger_rides' && (() => {
            const PAGE_SIZE = 10;
            const shortPlace = (txt) => {
              const parts = String(txt || '-').split(',').map((s) => s.trim()).filter(Boolean);
              return parts.slice(0, 2).join(', ') || '-';
            };
            const isCancelled = (s) => ['cancelled', 'rejected', 'refunded'].includes(String(s || '').toLowerCase());
            const statusPill = (st) => {
              const s = String(st || '').toLowerCase();
              if (['delivered', 'completed'].includes(s)) return 'bg-emerald-100 text-emerald-700';
              if (s === 'refunded') return 'bg-purple-100 text-purple-700';
              if (['cancelled', 'rejected'].includes(s)) return 'bg-red-100 text-red-700';
              return 'bg-blue-100 text-blue-700';
            };

            const activeRides = filteredRides.filter((r) => !isCompletedOrder(r) && !isCancelled(r.status));
            const doneRides = filteredRides.filter(isCompletedOrder);
            const cancelledRides = filteredRides.filter((r) => isCancelled(r.status));
            const rideCommissionGained = doneRides.reduce((s, r) => s + Math.round(Number(r.fare || 0) * riderCommRate), 0);

            const visibleRides = filteredRides.filter((r) => {
              if (rideTab === 'active') return !isCompletedOrder(r) && !isCancelled(r.status);
              if (rideTab === 'completed') return isCompletedOrder(r);
              if (rideTab === 'cancelled') return isCancelled(r.status);
              return true;
            });
            const totalPages = Math.max(1, Math.ceil(visibleRides.length / PAGE_SIZE));
            const safePage = Math.min(ridePage, totalPages);
            const pagedRides = visibleRides.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

            return (
              <div className="space-y-4">
                <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                  <div onClick={() => { setRideTab('all'); setRidePage(1); }} className="bg-white p-3.5 rounded-2xl border border-gray-200 shadow-xs cursor-pointer">
                    <div className="flex items-center justify-between text-gray-500 text-[10px] font-bold uppercase">
                      <span>Total Rides</span>
                      <Car className="w-3.5 h-3.5 text-gray-700" />
                    </div>
                    <p className="text-lg font-black text-gray-900 mt-1">{filteredRides.length}</p>
                    <p className="text-[10px] text-gray-500 font-semibold mt-0.5">All passenger bookings</p>
                  </div>
                  <div onClick={() => { setRideTab('active'); setRidePage(1); }} className="bg-white p-3.5 rounded-2xl border border-blue-200 shadow-xs cursor-pointer">
                    <div className="flex items-center justify-between text-blue-700 text-[10px] font-bold uppercase">
                      <span>Active / On Trip</span>
                      <Clock className="w-3.5 h-3.5 text-blue-600" />
                    </div>
                    <p className="text-lg font-black text-blue-700 mt-1">{activeRides.length}</p>
                    <p className="text-[10px] text-gray-500 font-semibold mt-0.5">Click to filter live rides</p>
                  </div>
                  <div onClick={() => { setRideTab('completed'); setRidePage(1); }} className="bg-white p-3.5 rounded-2xl border border-emerald-200 shadow-xs cursor-pointer">
                    <div className="flex items-center justify-between text-emerald-700 text-[10px] font-bold uppercase">
                      <span>Completed</span>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    </div>
                    <p className="text-lg font-black text-emerald-700 mt-1">{doneRides.length}</p>
                    <p className="text-[10px] text-gray-500 font-semibold mt-0.5">Completed trips</p>
                  </div>
                  <div onClick={() => { setRideTab('cancelled'); setRidePage(1); }} className="bg-white p-3.5 rounded-2xl border border-gray-200 shadow-xs cursor-pointer">
                    <div className="flex items-center justify-between text-red-700 text-[10px] font-bold uppercase">
                      <span>Cancelled</span>
                      <X className="w-3.5 h-3.5 text-red-500" />
                    </div>
                    <p className="text-lg font-black text-red-700 mt-1">{cancelledRides.length}</p>
                    <p className="text-[10px] text-gray-500 font-semibold mt-0.5">Click to view history</p>
                  </div>
                  <div className="bg-emerald-50/70 p-3.5 rounded-2xl border border-emerald-200 shadow-xs">
                    <div className="flex items-center justify-between text-emerald-800 text-[10px] font-bold uppercase">
                      <span>Platform Revenue</span>
                      <DollarSign className="w-3.5 h-3.5 text-emerald-700" />
                    </div>
                    <p className="text-lg font-black text-emerald-700 mt-1">₹{rideCommissionGained.toLocaleString('en-IN')}</p>
                    <p className="text-[10px] text-emerald-700 font-semibold mt-0.5">{settings.riderCommission || 10}% from completed rides</p>
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
                  <div className="p-3.5 border-b flex flex-wrap justify-between items-center gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { id: 'all', label: `All (${filteredRides.length})` },
                        { id: 'active', label: `Active (${activeRides.length})` },
                        { id: 'completed', label: `Completed (${doneRides.length})` },
                        { id: 'cancelled', label: `Cancelled (${cancelledRides.length})` }
                      ].map((t) => (
                        <button
                          key={t.id}
                          onClick={() => { setRideTab(t.id); setRidePage(1); }}
                          className={`px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer ${rideTab === t.id ? 'bg-[#FFD000] text-black' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                    <span className="text-[11px] text-gray-500 font-semibold">Page {safePage} of {totalPages}</span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-gray-50 border-b text-gray-500 text-[10px] uppercase font-black">
                        <tr>
                          <th className="py-2.5 px-3">Ride</th>
                          <th className="py-2.5 px-3">Customer &amp; Route</th>
                          <th className="py-2.5 px-3">Rider &amp; Vehicle</th>
                          <th className="py-2.5 px-3">Fare</th>
                          <th className="py-2.5 px-3">Status</th>
                          <th className="py-2.5 px-3 text-right">Details</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {pagedRides.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="p-6 text-center text-gray-500 font-semibold">
                              No passenger rides in this filter.
                            </td>
                          </tr>
                        ) : pagedRides.map((r) => (
                          <tr key={r.id} className="hover:bg-gray-50/80 transition">
                            <td className="py-2.5 px-3">
                              <p className="font-black text-gray-900">{r.id}</p>
                              <p className="text-[10px] text-gray-500">{r.createdAtMs ? new Date(r.createdAtMs).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) : 'Recent'}</p>
                            </td>
                            <td className="py-2.5 px-3">
                              <p className="font-bold text-gray-800">{r.customer}</p>
                              <p className="text-[10px] text-gray-500">{shortPlace(r.pickup)} → {shortPlace(r.drop)}</p>
                            </td>
                            <td className="py-2.5 px-3">
                              <p className="font-bold text-gray-800">{resolveRiderDisplay(r.rider)}</p>
                              <p className="text-[10px] text-gray-500 capitalize">{String(r.vehicle || '').replace(/_/g, ' ')}</p>
                            </td>
                            <td className="py-2.5 px-3 font-black text-emerald-700">₹{r.fare}</td>
                            <td className="py-2.5 px-3">
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${statusPill(r.status)}`}>
                                {String(r.status || '').replace(/_/g, ' ')}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              <button
                                type="button"
                                onClick={() => setSelectedRide(r)}
                                className="px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold text-[11px] cursor-pointer"
                              >
                                Details
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {totalPages > 1 && (
                    <div className="p-3 border-t flex items-center justify-between text-xs">
                      <span className="text-gray-500 font-semibold">
                        Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, visibleRides.length)} of {visibleRides.length}
                      </span>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          disabled={safePage <= 1}
                          onClick={() => setRidePage((p) => Math.max(1, p - 1))}
                          className="px-3 py-1 rounded-lg bg-gray-100 font-bold disabled:opacity-40 cursor-pointer"
                        >
                          Prev
                        </button>
                        <button
                          type="button"
                          disabled={safePage >= totalPages}
                          onClick={() => setRidePage((p) => Math.min(totalPages, p + 1))}
                          className="px-3 py-1 rounded-lg bg-gray-100 font-bold disabled:opacity-40 cursor-pointer"
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {selectedRide && (
                  <div className="fixed inset-0 z-[1100] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4" onClick={() => setSelectedRide(null)}>
                    <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-3 text-xs" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-between pb-2 border-b">
                        <h3 className="font-black text-sm">Ride #{selectedRide.id}</h3>
                        <button type="button" onClick={() => setSelectedRide(null)} className="w-7 h-7 rounded-full bg-gray-100 flex items-center justify-center cursor-pointer">
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="grid grid-cols-3 gap-2 pt-1">
                        {(() => {
                          const isCan = isCancelled(selectedRide.status);
                          const full = Number(selectedRide.fare || 0);
                          const plat = isCan ? 0 : Math.round(full * riderCommRate);
                          const rShare = isCan ? 0 : Math.max(0, full - plat);
                          return (
                            <>
                              <div className="p-2 rounded-xl bg-gray-50 border border-gray-100">
                                <p className="text-[9px] font-bold uppercase text-gray-400">Full Fare</p>
                                <p className="text-sm font-black text-gray-900">₹{full.toLocaleString('en-IN')}</p>
                              </div>
                              <div className="p-2 rounded-xl bg-emerald-50 border border-emerald-100">
                                <p className="text-[9px] font-bold uppercase text-emerald-700">Platform ({settings.riderCommission || 10}%)</p>
                                <p className="text-sm font-black text-emerald-700">₹{plat.toLocaleString('en-IN')}</p>
                              </div>
                              <div className="p-2 rounded-xl bg-blue-50 border border-blue-100">
                                <p className="text-[9px] font-bold uppercase text-blue-700">Rider Share</p>
                                <p className="text-sm font-black text-blue-800">₹{rShare.toLocaleString('en-IN')}</p>
                              </div>
                            </>
                          );
                        })()}
                      </div>
                      <div className="space-y-1.5">
                        <p><strong>Status:</strong> <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${statusPill(selectedRide.status)}`}>{selectedRide.status}</span></p>
                        <p><strong>Customer:</strong> {selectedRide.customer}</p>
                        <p><strong>Rider:</strong> {resolveRiderDisplay(selectedRide.rider)} ({selectedRide.vehicle})</p>
                        <p><strong>Pickup Full Address:</strong> {selectedRide.pickup}</p>
                        <p><strong>Drop Full Address:</strong> {selectedRide.drop}</p>
                        <p><strong>Payment:</strong> {selectedRide.payment}</p>
                        <p><strong>Date:</strong> {selectedRide.createdAtMs ? new Date(selectedRide.createdAtMs).toLocaleString('en-IN') : 'Recent'}</p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Default Food Categories & Vendor Custom Category Requests */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3 text-xs">
                    <div>
                      <h3 className="font-black text-sm text-gray-900">Default Food Categories ({foodCategories.length})</h3>
                      <p className="text-[11px] text-gray-500">Vendors choose from these active categories when adding menu items</p>
                    </div>
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const clean = newFoodCategory.trim();
                        if (!clean) return;
                        const res = await strictApiRequest('/admin/food-categories', {
                          method: 'POST',
                          body: JSON.stringify({ name: clean, sortOrder: foodCategories.length, active: true })
                        });
                        if (!res?.success) return showToast(res?.message || 'Failed to add category');
                        if (res.data) setFoodCategories((p) => [...p, res.data]);
                        setNewFoodCategory('');
                        showToast(`Added category "${clean}"`);
                      }}
                      className="flex gap-2"
                    >
                      <input
                        type="text"
                        value={newFoodCategory}
                        onChange={(e) => setNewFoodCategory(e.target.value)}
                        placeholder="Add new default category..."
                        className="flex-1 px-3 py-2 rounded-xl border border-gray-200 font-semibold"
                      />
                      <button type="submit" className="px-4 py-2 rounded-xl bg-[#FFD000] text-black font-black cursor-pointer shrink-0">
                        + Add
                      </button>
                    </form>
                    <div className="space-y-1.5 max-h-64 overflow-y-auto">
                      {foodCategories.map((c) => (
                        <div key={c.id} className="p-2.5 rounded-xl bg-gray-50 border border-gray-200 flex items-center justify-between gap-2">
                          {editingFoodCatId === c.id ? (
                            <div className="flex items-center gap-2 flex-1">
                              <input
                                type="text"
                                value={editingFoodCatName}
                                onChange={(e) => setEditingFoodCatName(e.target.value)}
                                className="flex-1 px-2.5 py-1 rounded-lg border border-[#FFD000] bg-white font-bold"
                              />
                              <button
                                type="button"
                                onClick={async () => {
                                  const clean = editingFoodCatName.trim();
                                  if (!clean) return;
                                  const res = await strictApiRequest(`/admin/food-categories/${c.id}`, {
                                    method: 'PUT',
                                    body: JSON.stringify({ name: clean })
                                  });
                                  if (!res?.success) return showToast(res?.message || 'Failed to update category');
                                  setFoodCategories((p) => p.map((x) => (x.id === c.id ? { ...x, name: clean } : x)));
                                  setEditingFoodCatId(null);
                                  showToast('Category updated');
                                }}
                                className="px-2.5 py-1 rounded-lg bg-[#10151F] text-[#FFD000] font-black text-[10px] cursor-pointer"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingFoodCatId(null)}
                                className="px-2 py-1 rounded-lg bg-gray-200 text-gray-700 font-bold text-[10px] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <>
                              <span className="font-bold text-gray-900">{c.name}</span>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const nextActive = c.active === false;
                                    const res = await strictApiRequest(`/admin/food-categories/${c.id}`, {
                                      method: 'PUT',
                                      body: JSON.stringify({ active: nextActive })
                                    });
                                    if (!res?.success) return showToast(res?.message || 'Failed to update status');
                                    setFoodCategories((p) => p.map((x) => (x.id === c.id ? { ...x, active: nextActive } : x)));
                                  }}
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-black cursor-pointer ${c.active !== false ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-200 text-gray-600'}`}
                                >
                                  {c.active !== false ? 'Active' : 'Disabled'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingFoodCatId(c.id);
                                    setEditingFoodCatName(c.name);
                                  }}
                                  className="p-1 text-blue-600 hover:bg-blue-50 rounded-lg cursor-pointer"
                                  title="Edit category"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    if (!window.confirm(`Delete category "${c.name}"?`)) return;
                                    const res = await strictApiRequest(`/admin/food-categories/${c.id}`, { method: 'DELETE' });
                                    if (!res?.success) return showToast(res?.message || 'Failed to delete category');
                                    setFoodCategories((p) => p.filter((x) => x.id !== c.id));
                                    showToast(`Deleted "${c.name}"`);
                                  }}
                                  className="p-1 text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                                  title="Delete category"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3 text-xs">
                    <div>
                      <h3 className="font-black text-sm text-gray-900">Vendor Category Requests ({categoryRequests.filter((r) => r.status === 'pending').length} Pending)</h3>
                      <p className="text-[11px] text-gray-500">Approve to add the requested category to global food categories</p>
                    </div>
                    <div className="space-y-2 max-h-72 overflow-y-auto">
                      {categoryRequests.length === 0 ? (
                        <p className="text-xs text-gray-500 py-6 text-center">No vendor category requests yet.</p>
                      ) : (
                        categoryRequests.map((reqItem) => {
                          const st = String(reqItem.status || 'pending').toLowerCase();
                          return (
                            <div key={reqItem.id} className="p-3 rounded-xl bg-gray-50 border border-gray-200 flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <p className="font-black text-gray-900 truncate">{reqItem.category_name}</p>
                                <p className="text-[11px] text-gray-500 truncate">Requested by {reqItem.restaurant_name || reqItem.restaurant_id}</p>
                              </div>
                              {st === 'pending' ? (
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const res = await strictApiRequest(`/admin/category-requests/${reqItem.id}`, {
                                        method: 'PUT',
                                        body: JSON.stringify({ status: 'approved' })
                                      });
                                      if (!res?.success) return showToast(res?.message || 'Failed to approve');
                                      setCategoryRequests((p) => p.map((x) => (x.id === reqItem.id ? { ...x, status: 'approved' } : x)));
                                      const catsRefresh = await apiRequest('/admin/food-categories');
                                      if (catsRefresh?.success && Array.isArray(catsRefresh.data)) setFoodCategories(catsRefresh.data);
                                      showToast(`Approved & added "${reqItem.category_name}"`);
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-black text-[10px] cursor-pointer"
                                  >
                                    Approve &amp; Add
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const res = await strictApiRequest(`/admin/category-requests/${reqItem.id}`, {
                                        method: 'PUT',
                                        body: JSON.stringify({ status: 'rejected' })
                                      });
                                      if (!res?.success) return showToast(res?.message || 'Failed to reject');
                                      setCategoryRequests((p) => p.map((x) => (x.id === reqItem.id ? { ...x, status: 'rejected' } : x)));
                                      showToast(`Rejected "${reqItem.category_name}"`);
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-red-50 text-red-600 font-black text-[10px] cursor-pointer"
                                  >
                                    Reject
                                  </button>
                                </div>
                              ) : (
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase shrink-0 ${st === 'approved' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                                  {st}
                                </span>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>


              </div>    );
          })()}

          {/* 9. FINANCE */}
          {activeNav === 'finance' && (() => {
            const pendingWithdrawals = riderWithdrawals.filter((w) => w.status === 'Pending');
            const pendingSettlements = computedSettlements.filter((s) => s.status !== 'Paid');
            const pendingRefunds = derivedRefunds.filter((rf) => rf.status !== 'Processed');

            const openRefundApprovalModal = (rf) => {
              setBankApprovalForm((p) => ({ ...p, error: '' }));
              setRefundModal(rf);
            };

            const openWithdrawalApprovalModal = (w) => {
              const isVendor = w.type === 'vendor';
              const matchedPartner = isVendor
                ? restaurants.find(
                    (r) =>
                      String(r.id || '').toLowerCase() === String(w.riderId || '').toLowerCase() ||
                      String(r.name || '').toLowerCase() === String(w.rider || '').toLowerCase()
                  )
                : riders.find(
                    (r) =>
                      String(r.id || '').toLowerCase() === String(w.riderId || '').toLowerCase() ||
                      String(r.name || '').toLowerCase() === String(w.rider || '').toLowerCase()
                  );
              const rawBank = matchedPartner?.bankDetails || matchedPartner?.bank_details || {};
              const primaryAcc = Array.isArray(rawBank.accounts) && rawBank.accounts.length > 0
                ? (rawBank.accounts.find((a) => a.isPrimary) || rawBank.accounts[0])
                : rawBank;
              const requestedAcc = w.bank_account || (w.method && w.method !== 'Bank' ? w.method : '');
              const unmaskedAcc = primaryAcc.accountNumber || rawBank.accountNumber || '';
              setBankApprovalForm({
                holderName: primaryAcc.accountHolder || rawBank.accountHolder || w.rider || matchedPartner?.name || '',
                bankName: primaryAcc.bankName || rawBank.bankName || '',
                accountNumber: unmaskedAcc || requestedAcc || rawBank.accountNumberMasked || '',
                ifscCode: primaryAcc.ifsc || primaryAcc.ifscCode || rawBank.ifsc || rawBank.ifscCode || w.ifsc || '',
                upiId: primaryAcc.upiId || rawBank.upiId || '',
                utr: '',
                error: ''
              });
              setWithdrawalModal(w);
            };

            const findRefundCustomer = (rf) => {
              if (!rf) return null;
              return (
                customers.find((c) => rf.userId && String(c.id).toLowerCase() === String(rf.userId).toLowerCase()) ||
                customers.find((c) => rf.customer && String(c.name || '').toLowerCase() === String(rf.customer).toLowerCase()) ||
                null
              );
            };

            const handleConfirmRefundToWallet = async (e) => {
              e.preventDefault();
              if (!refundModal) return;
              const matchedCust = findRefundCustomer(refundModal);
              const res = await strictApiRequest(`/admin/orders/${refundModal.orderType}/${refundModal.orderId}`, {
                method: 'PUT',
                body: JSON.stringify({
                  status: 'refunded',
                  creditToWallet: true,
                  userId: matchedCust?.id || refundModal.userId || null,
                  refundAmount: Number(refundModal.amount || 0)
                })
              });
              if (!res?.success) {
                setBankApprovalForm((p) => ({ ...p, error: res?.message || 'Failed to process refund' }));
                return;
              }
              const creditedAmt = Number(res.walletCredited ?? refundModal.amount ?? 0);
              if (matchedCust) {
                setCustomers((prev) =>
                  prev.map((c) =>
                    c.id === matchedCust.id
                      ? { ...c, walletBalance: res.newWalletBalance ?? (Number(c.walletBalance || 0) + creditedAmt) }
                      : c
                  )
                );
              }
              setProcessedRefundIds((p) => [...p, refundModal.orderId]);
              if (refundModal.orderType === 'food') {
                setFoodOrders((p) => p.map((x) => (x.id === refundModal.orderId ? { ...x, status: 'refunded' } : x)));
              } else if (refundModal.orderType === 'parcel') {
                setParcels((p) => p.map((x) => (x.id === refundModal.orderId ? { ...x, status: 'refunded' } : x)));
              } else {
                setRides((p) => p.map((x) => (x.id === refundModal.orderId ? { ...x, status: 'refunded' } : x)));
              }
              addAudit('Credited Refund to Wallet', 'Finance', `${refundModal.orderId} (₹${refundModal.amount})`);
              showToast(`₹${refundModal.amount} credited to ${matchedCust?.name || refundModal.customer || 'customer'}'s wallet!`);
              setRefundModal(null);
            };

            const handleConfirmWithdrawalWithBank = async (e) => {
              e.preventDefault();
              if (!withdrawalModal) return;
              const { holderName, bankName, accountNumber, ifscCode, utr } = bankApprovalForm;
              if (!holderName.trim() || (!accountNumber.trim() && !bankApprovalForm.upiId?.trim())) {
                setBankApprovalForm((p) => ({ ...p, error: 'Account Holder Name and Account Number (or UPI ID) are required.' }));
                return;
              }
              const cleanIfsc = ifscCode.trim().toUpperCase();
              const bankSummary = `${bankName.trim() ? `${bankName.trim()} - ` : ''}${accountNumber.trim() || bankApprovalForm.upiId}${cleanIfsc ? ` (${cleanIfsc})` : ''}`;
              const res = await strictApiRequest(`/admin/payouts/${withdrawalModal.id}`, {
                method: 'PUT',
                body: JSON.stringify({
                  status: 'settled',
                  allowManualSettlement: true,
                  deductCashDue: withdrawalModal.type !== 'vendor',
                  utr: utr?.trim() || undefined,
                  bank_account: bankSummary,
                  bankDetails: {
                    holderName: holderName.trim(),
                    bankName: bankName.trim(),
                    accountNumber: accountNumber.trim(),
                    ifscCode: cleanIfsc
                  }
                })
              });
              if (!res?.success) {
                setBankApprovalForm((p) => ({ ...p, error: res?.message || 'Failed to complete payout' }));
                return;
              }
              const updatedPayout = res.payout
                ? normalizePayout(res.payout)
                : { ...withdrawalModal, status: 'Settled', method: bankSummary, utr: utr?.trim() || withdrawalModal.utr };
              setPayouts((p) => p.map((x) => (x.id === withdrawalModal.id ? updatedPayout : x)));
              if (res.remainingCashDue !== undefined && withdrawalModal.riderId) {
                setRiders((prev) => prev.map((r) => (r.id === withdrawalModal.riderId ? { ...r, cashCollected: Number(res.remainingCashDue) } : r)));
              }
              addAudit(
                withdrawalModal.type === 'vendor' ? 'Completed Vendor Payout' : 'Completed Rider Payout',
                'Finance',
                `${withdrawalModal.rider} · ₹${updatedPayout.amount}${res.deductedCash > 0 ? ` (₹${res.deductedCash} due deducted)` : ''}${utr?.trim() ? ` · UTR ${utr.trim()}` : ''} (${withdrawalModal.id})`
              );
              showToast(
                res.deductedCash > 0
                  ? `Payout ${withdrawalModal.id} settled! ₹${res.deductedCash} cash due deducted, ₹${updatedPayout.amount} paid.`
                  : `Payout ${withdrawalModal.id} marked as Settled!`
              );
              setWithdrawalModal(null);
            };

            const handleNotifyDueRider = async (r) => {
              if (!r) return;
              const dueAmt = Number(r.cashCollected || 0);
              const res = await strictApiRequest('/admin/broadcast', {
                method: 'POST',
                body: JSON.stringify({
                  targetRole: 'rider',
                  targetId: r.id,
                  title: 'Cash Commission Due Reminder',
                  message: `Hi ${r.name}, you have ₹${dueAmt.toLocaleString('en-IN')} pending cash commission due to V RIDE. Please pay it from your Rider Wallet.`
                })
              });
              if (!res?.success) {
                showToast(res?.message || `Failed to notify ${r.name}`);
                return;
              }
              addAudit('Sent Due Reminder', 'Finance', `${r.name} (${r.id}) · ₹${dueAmt} due`);
              showToast(`Reminder notification sent to ${r.name} (₹${dueAmt} due)!`);
            };

            const handleNotifyAllDueRiders = async () => {
              if (ridersDue.length === 0) return;
              await Promise.all(ridersDue.map((r) => handleNotifyDueRider(r)));
            };

            const pendingVendorPayoutsCount = vendorPayoutHistory.filter((w) => w.status === 'Pending').length;
            const ridersDue = riders.filter((r) => Number(r.cashCollected || 0) > 0);
            const totalRiderCashDue = ridersDue.reduce((s, r) => s + Number(r.cashCollected || 0), 0);

            return (
              <div className="space-y-4">
                {/* 5 Plain-Language Finance KPI Cards */}
                <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                  <div
                    onClick={() => setFinanceTab('revenue')}
                    className="bg-white p-3.5 rounded-2xl border border-gray-200 shadow-xs cursor-pointer hover:border-gray-300 transition"
                  >
                    <span className="text-[10px] font-bold text-gray-500 uppercase block">Total Paid by Customers</span>
                    <span className="text-lg font-black text-gray-900 mt-1 block">₹{Number(dashboardCombinedRevenue).toLocaleString('en-IN')}</span>
                    <span className="text-[10px] text-gray-500 font-semibold">Food, rides &amp; parcels · See split →</span>
                  </div>
                  <div
                    onClick={() => setFinanceTab('revenue')}
                    className="bg-white p-3.5 rounded-2xl border border-emerald-200 shadow-xs cursor-pointer hover:bg-emerald-50/30 transition"
                  >
                    <span className="text-[10px] font-bold text-emerald-700 uppercase block">V RIDE Earnings (Received)</span>
                    <span className="text-lg font-black text-emerald-700 mt-1 block">₹{Number(receivedPlatformRevenue).toLocaleString('en-IN')}</span>
                    <span className="text-[10px] text-gray-500 font-semibold">
                      {unpaidLiveCashComm > 0
                        ? `₹${unpaidLiveCashComm.toLocaleString('en-IN')} still to collect from riders`
                        : `In V RIDE account (Food ${settings.restaurantCommission ?? 15}% · Rides ${settings.riderCommission ?? 10}%)`}
                    </span>
                  </div>
                  <div
                    onClick={() => setFinanceTab('withdrawals')}
                    className="bg-white p-3.5 rounded-2xl border border-gray-200 shadow-xs cursor-pointer hover:border-[#FFD000] transition"
                  >
                    <span className="text-[10px] font-bold text-gray-500 uppercase block">Paid to Riders</span>
                    <span className="text-lg font-black text-gray-900 mt-1 block">₹{Number(totalRiderPayoutsPaid).toLocaleString('en-IN')}</span>
                    <span className={`text-[10px] font-bold ${pendingWithdrawals.length > 0 ? 'text-amber-700' : 'text-gray-500'}`}>
                      {pendingWithdrawals.length > 0
                        ? `${pendingWithdrawals.length} request${pendingWithdrawals.length > 1 ? 's' : ''} waiting to pay`
                        : 'All rider requests paid'}
                    </span>
                  </div>
                  <div
                    onClick={() => setFinanceTab('settlements')}
                    className="bg-white p-3.5 rounded-2xl border border-gray-200 shadow-xs cursor-pointer hover:border-[#FFD000] transition"
                  >
                    <span className="text-[10px] font-bold text-gray-500 uppercase block">Paid to Restaurants</span>
                    <span className="text-lg font-black text-gray-900 mt-1 block">₹{Number(totalSettlementsPaid).toLocaleString('en-IN')}</span>
                    <span className={`text-[10px] font-bold ${pendingVendorPayoutsCount > 0 ? 'text-amber-700' : 'text-gray-500'}`}>
                      {pendingVendorPayoutsCount > 0
                        ? `${pendingVendorPayoutsCount} request${pendingVendorPayoutsCount > 1 ? 's' : ''} waiting to pay`
                        : 'All restaurant requests paid'}
                    </span>
                  </div>
                  <div
                    onClick={() => setFinanceTab('refunds')}
                    className="bg-white p-3.5 rounded-2xl border border-gray-200 shadow-xs cursor-pointer hover:border-[#FFD000] transition col-span-2 lg:col-span-1"
                  >
                    <span className="text-[10px] font-bold text-gray-500 uppercase block">Refunded to Customers</span>
                    <span className="text-lg font-black text-gray-900 mt-1 block">₹{Number(totalRefundsAmt).toLocaleString('en-IN')}</span>
                    <span className={`text-[10px] font-bold ${pendingRefunds.length > 0 ? 'text-red-600' : 'text-gray-500'}`}>
                      {pendingRefunds.length > 0
                        ? `${pendingRefunds.length} waiting for wallet refund`
                        : 'All refunds completed'}
                    </span>
                  </div>
                </div>

                {/* Clean Navigation Tabs */}
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: 'overview', label: 'Overview' },
                    { id: 'revenue', label: 'Money Split' },
                    { id: 'settlements', label: `Restaurant Payouts (${vendorPayoutHistory.length})` },
                    { id: 'withdrawals', label: `Rider Payouts (${riderWithdrawals.length})` },
                    { id: 'refunds', label: `Refunds (${derivedRefunds.length})` }
                  ].map((t) => (
                    <button
                      key={t.id}
                      onClick={() => setFinanceTab(t.id)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-black transition cursor-pointer ${financeTab === t.id ? 'bg-[#FFD000] text-black shadow-xs' : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'}`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {financeTab === 'overview' && (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3">
                      <div>
                        <h3 className="font-black text-sm text-gray-900">Things To Do Today</h3>
                        <p className="text-[11px] text-gray-500">Requests from restaurants, riders, and customers waiting for your action</p>
                      </div>
                      <div className="space-y-2 text-xs">
                        <div className="p-3 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-between gap-2">
                          <div>
                            <p className="font-black text-gray-900">Pay Restaurant Requests</p>
                            <p className={`text-[11px] ${pendingVendorPayoutsCount > 0 ? 'text-amber-700 font-bold' : 'text-gray-500'}`}>
                              {pendingVendorPayoutsCount > 0
                                ? `${pendingVendorPayoutsCount} restaurant payout${pendingVendorPayoutsCount > 1 ? 's' : ''} waiting to be sent`
                                : 'No restaurant payouts waiting right now'}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setFinanceTab('settlements')}
                            className="px-3 py-1.5 rounded-lg bg-[#FFD000] text-black font-black text-[11px] cursor-pointer shrink-0"
                          >
                            {pendingVendorPayoutsCount > 0 ? 'Pay Now →' : 'View →'}
                          </button>
                        </div>
                        <div className="p-3 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-between gap-2">
                          <div>
                            <p className="font-black text-gray-900">Pay Rider Requests</p>
                            <p className={`text-[11px] ${pendingWithdrawals.length > 0 ? 'text-amber-700 font-bold' : 'text-gray-500'}`}>
                              {pendingWithdrawals.length > 0
                                ? `${pendingWithdrawals.length} rider payout${pendingWithdrawals.length > 1 ? 's' : ''} waiting to be sent`
                                : 'No rider payouts waiting right now'}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setFinanceTab('withdrawals')}
                            className="px-3 py-1.5 rounded-lg bg-[#FFD000] text-black font-black text-[11px] cursor-pointer shrink-0"
                          >
                            {pendingWithdrawals.length > 0 ? 'Pay Now →' : 'View →'}
                          </button>
                        </div>
                        <div className="p-3 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-between gap-2">
                          <div>
                            <p className="font-black text-gray-900">Customer Refunds</p>
                            <p className={`text-[11px] ${pendingRefunds.length > 0 ? 'text-red-600 font-bold' : 'text-gray-500'}`}>
                              {pendingRefunds.length} waiting · {derivedRefunds.length - pendingRefunds.length} already refunded
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setFinanceTab('refunds')}
                            className="px-3 py-1.5 rounded-lg bg-[#FFD000] text-black font-black text-[11px] cursor-pointer shrink-0"
                          >
                            {pendingRefunds.length > 0 ? 'Refund →' : 'View →'}
                          </button>
                        </div>
                        {ridersDue.length > 0 && (
                          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-2">
                            <div>
                              <p className="font-black text-amber-900">Money Riders Need to Pay V RIDE</p>
                              <p className="text-[11px] text-amber-800">
                                {ridersDue.length} rider{ridersDue.length > 1 ? 's' : ''} owe ₹{totalRiderCashDue.toLocaleString('en-IN')} from cash trips
                              </p>
                            </div>
                            <span className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 font-black text-[11px] shrink-0">
                              ₹{totalRiderCashDue.toLocaleString('en-IN')} Due
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3">
                      <div>
                        <h3 className="font-black text-sm text-gray-900">Simple Money Summary</h3>
                        <p className="text-[11px] text-gray-500">Where V RIDE&apos;s money came from and where it went</p>
                      </div>
                      <div className="space-y-2 text-xs">
                        <p className="text-[10px] font-black uppercase text-gray-400 tracking-wider">1. Money Earned by V RIDE</p>
                        <div className="flex justify-between p-2.5 rounded-xl bg-gray-50">
                          <span className="text-gray-600 font-semibold">From Food Orders ({settings.restaurantCommission ?? 15}% fee)</span>
                          <span className="font-black text-emerald-700">₹{foodCommTotal.toLocaleString('en-IN')}</span>
                        </div>
                        <div className="flex justify-between p-2.5 rounded-xl bg-gray-50">
                          <span className="text-gray-600 font-semibold">From Rides &amp; Parcels ({settings.riderCommission ?? 10}% fee)</span>
                          <span className="font-black text-emerald-700">₹{(parcelCommTotal + rideCommTotal).toLocaleString('en-IN')}</span>
                        </div>
                        {unpaidLiveCashComm > 0 && (
                          <div className="flex justify-between p-2.5 rounded-xl bg-amber-50 border border-amber-100">
                            <span className="text-amber-800 font-bold">Still With Riders (Unpaid Cash Trips)</span>
                            <span className="font-black text-amber-800">- ₹{Number(unpaidLiveCashComm).toLocaleString('en-IN')}</span>
                          </div>
                        )}
                        <div className="flex justify-between items-center p-2.5 rounded-xl bg-emerald-50 border border-emerald-100">
                          <div>
                            <span className="text-emerald-900 font-black block">Actually Received by V RIDE</span>
                            <span className="text-[10px] text-emerald-700">Money safely in V RIDE account</span>
                          </div>
                          <span className="font-black text-sm text-emerald-700">₹{Number(receivedPlatformRevenue).toLocaleString('en-IN')}</span>
                        </div>

                        <p className="text-[10px] font-black uppercase text-gray-400 tracking-wider pt-1">2. Money Paid Out</p>
                        <div className="grid grid-cols-3 gap-2">
                          <div className="p-2.5 rounded-xl bg-gray-50">
                            <span className="text-[10px] text-gray-500 font-semibold block">To Restaurants</span>
                            <span className="font-black text-gray-900">₹{Number(totalSettlementsPaid).toLocaleString('en-IN')}</span>
                          </div>
                          <div className="p-2.5 rounded-xl bg-gray-50">
                            <span className="text-[10px] text-gray-500 font-semibold block">To Riders</span>
                            <span className="font-black text-gray-900">₹{Number(totalRiderPayoutsPaid).toLocaleString('en-IN')}</span>
                          </div>
                          <div className="p-2.5 rounded-xl bg-gray-50">
                            <span className="text-[10px] text-gray-500 font-semibold block">Refunded</span>
                            <span className="font-black text-gray-900">₹{Number(totalRefundsAmt).toLocaleString('en-IN')}</span>
                          </div>
                        </div>

                        {ridersDue.length > 0 && (
                          <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 space-y-1.5 mt-1">
                            <div className="flex justify-between items-center gap-2">
                              <div>
                                <span className="text-amber-900 font-black block">3. Cash Riders Still Owe V RIDE ({ridersDue.length})</span>
                                <span className="text-[10px] text-amber-800">Riders collected cash from customers and owe V RIDE&apos;s share</span>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="font-black text-amber-800">₹{totalRiderCashDue.toLocaleString('en-IN')}</span>
                                {ridersDue.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={handleNotifyAllDueRiders}
                                    className="px-2 py-1 rounded-lg bg-amber-900 hover:bg-black text-white font-black text-[10px] cursor-pointer"
                                  >
                                    Notify All
                                  </button>
                                )}
                              </div>
                            </div>
                            {ridersDue.map((r) => (
                              <div key={r.id} className="flex items-center justify-between gap-2 text-[11px] text-amber-900/90 pt-1 border-t border-amber-200/60">
                                <span className="truncate">{r.name} ({r.phone})</span>
                                <div className="flex items-center gap-2 shrink-0">
                                  <span className="font-bold">₹{Number(r.cashCollected).toLocaleString('en-IN')} to pay</span>
                                  <button
                                    type="button"
                                    onClick={() => handleNotifyDueRider(r)}
                                    className="px-2 py-0.5 rounded-md bg-[#FFD000] hover:bg-yellow-400 text-black font-black text-[10px] cursor-pointer"
                                  >
                                    Notify
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {financeTab === 'revenue' && (() => {
                  const doneFood = (isAllCities ? foodOrders : cityFoodOrders).filter(isCompletedOrder);
                  const doneRides = (isAllCities ? rides : cityRides).filter(isCompletedOrder);
                  const doneParcels = (isAllCities ? parcels : cityParcels).filter(isCompletedOrder);

                  const foodGmv = doneFood.reduce((s, o) => s + Number(o.fare || 0), 0);
                  const foodDeliveryTotal = doneFood.reduce((s, o) => s + Number(o.deliveryFee ?? o.delivery_fee ?? 40), 0);
                  const foodRestShare = Math.max(0, foodRevForComm - foodCommTotal);
                  const rideShare = Math.max(0, rideRevForComm - rideCommTotal);
                  const parcelShare = Math.max(0, parcelRevForComm - parcelCommTotal);
                  const totalMainGmv = foodGmv + rideRevForComm + parcelRevForComm;
                  const totalPartnerRiderShare = Math.max(0, totalMainGmv - commissionEarned);
                  const commissionReceived = Math.max(0, Number(commissionEarned || 0) - Number(totalRiderCashDue || 0));
                  const riderDueByNameOrId = new Map();
                  ridersDue.forEach((rd) => {
                    if (rd.id) riderDueByNameOrId.set(String(rd.id), Number(rd.cashCollected || 0));
                    if (rd.name) riderDueByNameOrId.set(String(rd.name).toLowerCase(), Number(rd.cashCollected || 0));
                  });
                  const isRowDueFromRider = (partyKey, payStr) => {
                    const pUpper = String(payStr || '').toUpperCase();
                    if (['UPI', 'WALLET', 'RAZORPAY', 'ONLINE'].includes(pUpper)) return false;
                    const dueAmt = riderDueByNameOrId.get(String(partyKey || '')) ?? riderDueByNameOrId.get(String(partyKey || '').toLowerCase()) ?? 0;
                    return dueAmt > 0;
                  };
                  const formatCustomerPayBadge = (payStr) => {
                    const pUpper = String(payStr || '').toUpperCase();
                    if (!pUpper || pUpper === 'PENDING') return 'CASH';
                    return pUpper;
                  };

                  const ledgerRows = [
                    ...doneFood.map((o) => {
                      const mainAmt = Number(o.fare || 0);
                      const delivFee = Number(o.deliveryFee ?? o.delivery_fee ?? 40);
                      const baseAmt = Number(o.foodBase ?? Math.max(0, mainAmt - delivFee));
                      const commAmt = Math.round(baseAmt * foodCommRate);
                      const partnerShare = Math.max(0, mainAmt - commAmt);
                      return {
                        id: o.id,
                        service: 'food',
                        serviceLabel: 'Food Order',
                        customer: o.customer,
                        party: `${o.restaurant} + Rider (₹${delivFee})`,
                        mainAmt,
                        commAmt,
                        partnerShare,
                        payment: formatCustomerPayBadge(o.payment),
                        commSettled: !isRowDueFromRider(o.rider, o.payment),
                        ts: o.createdAtMs || 0
                      };
                    }),
                    ...doneRides.map((r) => {
                      const mainAmt = Number(r.fare || 0);
                      const commAmt = Math.round(mainAmt * riderCommRate);
                      return {
                        id: r.id,
                        service: 'ride',
                        serviceLabel: 'Passenger Ride',
                        customer: r.customer,
                        party: resolveRiderDisplay(r.rider),
                        mainAmt,
                        commAmt,
                        partnerShare: Math.max(0, mainAmt - commAmt),
                        payment: formatCustomerPayBadge(r.payment),
                        commSettled: !isRowDueFromRider(r.rider, r.payment),
                        ts: r.createdAtMs || 0
                      };
                    }),
                    ...doneParcels.map((p) => {
                      const mainAmt = Number(p.amount || 0);
                      const commAmt = Math.round(mainAmt * riderCommRate);
                      return {
                        id: p.id,
                        service: 'parcel',
                        serviceLabel: 'Parcel Delivery',
                        customer: p.sender,
                        party: resolveRiderDisplay(p.rider),
                        mainAmt,
                        commAmt,
                        partnerShare: Math.max(0, mainAmt - commAmt),
                        payment: formatCustomerPayBadge(p.payment),
                        commSettled: !isRowDueFromRider(p.rider, p.payment),
                        ts: p.createdAtMs || 0
                      };
                    })
                  ]
                    .filter((row) => revenueServiceFilter === 'all' || row.service === revenueServiceFilter)
                    .sort((a, b) => b.ts - a.ts);

                  return (
                    <div className="space-y-4">
                      {/* 4 Clarity Cards: GMV vs Commission Received vs Pending Rider Dues vs Partner Share */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs">
                          <span className="text-[10px] font-bold uppercase text-gray-500 block">Total Bookings (GMV)</span>
                          <p className="text-2xl font-black text-gray-900 mt-1">₹{totalMainGmv.toLocaleString('en-IN')}</p>
                          <p className="text-[11px] text-gray-500 mt-0.5">
                            {doneFood.length + doneRides.length + doneParcels.length} completed orders &amp; rides
                          </p>
                        </div>
                        <div className="bg-emerald-50 p-4 rounded-2xl border border-emerald-200 shadow-xs">
                          <span className="text-[10px] font-bold uppercase text-emerald-800 block">Commission Received</span>
                          <p className="text-2xl font-black text-emerald-700 mt-1">₹{commissionReceived.toLocaleString('en-IN')}</p>
                          <p className="text-[11px] text-emerald-700 font-semibold mt-0.5">
                            Total Billed ₹{Number(commissionEarned).toLocaleString('en-IN')} · Settled to Admin
                          </p>
                        </div>
                        <div className={`p-4 rounded-2xl border shadow-xs ${totalRiderCashDue > 0 ? 'bg-amber-50 border-amber-200' : 'bg-gray-50 border-gray-200'}`}>
                          <span className={`text-[10px] font-bold uppercase block ${totalRiderCashDue > 0 ? 'text-amber-800' : 'text-gray-500'}`}>Pending Rider Dues</span>
                          <p className={`text-2xl font-black mt-1 ${totalRiderCashDue > 0 ? 'text-amber-700' : 'text-gray-900'}`}>₹{Number(totalRiderCashDue || 0).toLocaleString('en-IN')}</p>
                          <p className={`text-[11px] font-semibold mt-0.5 ${totalRiderCashDue > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
                            {ridersDue.length > 0 ? `${ridersDue.length} rider(s) owe cash fee` : 'All rider dues settled ✓'}
                          </p>
                        </div>
                        <div className="bg-blue-50/70 p-4 rounded-2xl border border-blue-200 shadow-xs">
                          <span className="text-[10px] font-bold uppercase text-blue-800 block">Partner &amp; Rider Share</span>
                          <p className="text-2xl font-black text-blue-900 mt-1">₹{totalPartnerRiderShare.toLocaleString('en-IN')}</p>
                          <p className="text-[11px] text-blue-700 mt-0.5">
                            Restaurants ₹{foodRestShare.toLocaleString('en-IN')} · Delivery &amp; Rides ₹{(foodDeliveryTotal + rideShare + parcelShare).toLocaleString('en-IN')}
                          </p>
                        </div>
                      </div>

                      {/* Service-by-Service Breakdown Table */}
                      <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-xs">
                        <div className="p-4 border-b">
                          <h3 className="font-black text-sm text-gray-900">Service-Wise Revenue &amp; Commission Split</h3>
                          <p className="text-[11px] text-gray-500">Exact breakdown showing Main Amount, Commission Rate, Platform Fee, and Partner/Rider Share.</p>
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-gray-50 border-b text-[10px] uppercase text-gray-500 font-black">
                              <tr>
                                <th className="py-2.5 px-4">Service</th>
                                <th className="py-2.5 px-3">Completed</th>
                                <th className="py-2.5 px-3">Main Amount (GMV)</th>
                                <th className="py-2.5 px-3">Rate</th>
                                <th className="py-2.5 px-3">Platform Commission</th>
                                <th className="py-2.5 px-4">Partner / Rider Share</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                              <tr>
                                <td className="py-3 px-4 font-black text-gray-900">Food Orders</td>
                                <td className="py-3 px-3 font-semibold">{doneFood.length}</td>
                                <td className="py-3 px-3 font-bold">₹{foodGmv.toLocaleString('en-IN')}</td>
                                <td className="py-3 px-3 font-semibold">{settings.restaurantCommission ?? 15}% (excl. delivery)</td>
                                <td className="py-3 px-3 font-black text-emerald-700">₹{foodCommTotal.toLocaleString('en-IN')}</td>
                                <td className="py-3 px-4 font-bold text-blue-800">₹{(foodRestShare + foodDeliveryTotal).toLocaleString('en-IN')}</td>
                              </tr>
                              <tr>
                                <td className="py-3 px-4 font-black text-gray-900">Passenger Rides</td>
                                <td className="py-3 px-3 font-semibold">{doneRides.length}</td>
                                <td className="py-3 px-3 font-bold">₹{rideRevForComm.toLocaleString('en-IN')}</td>
                                <td className="py-3 px-3 font-semibold">{settings.riderCommission ?? 10}%</td>
                                <td className="py-3 px-3 font-black text-emerald-700">₹{rideCommTotal.toLocaleString('en-IN')}</td>
                                <td className="py-3 px-4 font-bold text-blue-800">₹{rideShare.toLocaleString('en-IN')}</td>
                              </tr>
                              <tr>
                                <td className="py-3 px-4 font-black text-gray-900">Parcel Deliveries</td>
                                <td className="py-3 px-3 font-semibold">{doneParcels.length}</td>
                                <td className="py-3 px-3 font-bold">₹{parcelRevForComm.toLocaleString('en-IN')}</td>
                                <td className="py-3 px-3 font-semibold">{settings.riderCommission ?? 10}%</td>
                                <td className="py-3 px-3 font-black text-emerald-700">₹{parcelCommTotal.toLocaleString('en-IN')}</td>
                                <td className="py-3 px-4 font-bold text-blue-800">₹{parcelShare.toLocaleString('en-IN')}</td>
                              </tr>
                              <tr className="bg-emerald-50/60 font-black">
                                <td className="py-3 px-4 text-gray-900">TOTAL</td>
                                <td className="py-3 px-3">{doneFood.length + doneRides.length + doneParcels.length}</td>
                                <td className="py-3 px-3 text-gray-900">₹{totalMainGmv.toLocaleString('en-IN')}</td>
                                <td className="py-3 px-3">—</td>
                                <td className="py-3 px-3 text-emerald-700">₹{Number(commissionEarned).toLocaleString('en-IN')}</td>
                                <td className="py-3 px-4 text-blue-900">₹{totalPartnerRiderShare.toLocaleString('en-IN')}</td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      </div>

                      {/* Order-by-Order Commission Ledger */}
                      <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-xs">
                        <div className="p-4 border-b flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h3 className="font-black text-sm text-gray-900">Order-by-Order Commission Ledger ({ledgerRows.length})</h3>
                            <p className="text-[11px] text-gray-500">Trace Main Amount, Platform Commission, and Partner/Rider Share per booking.</p>
                          </div>
                          <div className="flex gap-1 bg-gray-100 p-1 rounded-xl text-[11px] font-black">
                            {[
                              { id: 'all', label: 'All' },
                              { id: 'food', label: 'Food' },
                              { id: 'ride', label: 'Rides' },
                              { id: 'parcel', label: 'Parcels' }
                            ].map((f) => (
                              <button
                                key={f.id}
                                type="button"
                                onClick={() => setRevenueServiceFilter(f.id)}
                                className={`px-2.5 py-1 rounded-lg cursor-pointer ${revenueServiceFilter === f.id ? 'bg-[#FFD000] text-black' : 'text-gray-600'}`}
                              >
                                {f.label}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div className="overflow-x-auto max-h-[380px]">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-gray-50 border-b text-[10px] uppercase text-gray-500 font-black sticky top-0">
                              <tr>
                                <th className="py-2.5 px-4">Order / Service</th>
                                <th className="py-2.5 px-3">Customer</th>
                                <th className="py-2.5 px-3">Partner / Rider</th>
                                <th className="py-2.5 px-3">Main Amount</th>
                                <th className="py-2.5 px-3">Platform Fee</th>
                                <th className="py-2.5 px-3">Partner Share</th>
                                <th className="py-2.5 px-3">Customer Paid</th>
                                <th className="py-2.5 px-4">Commission Status</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                              {ledgerRows.length === 0 ? (
                                <tr>
                                  <td colSpan={8} className="p-6 text-center text-gray-500 font-semibold">No completed orders in this filter.</td>
                                </tr>
                              ) : (
                                ledgerRows.slice(0, 50).map((row) => (
                                  <tr key={`${row.service}_${row.id}`} className="hover:bg-gray-50/80">
                                    <td className="py-2.5 px-4">
                                      <span className="font-black text-gray-900 block">#{row.id}</span>
                                      <span className="text-[10px] font-bold text-gray-500">{row.serviceLabel}</span>
                                    </td>
                                    <td className="py-2.5 px-3 font-semibold text-gray-800">{row.customer || '-'}</td>
                                    <td className="py-2.5 px-3 text-gray-600 max-w-[180px] truncate">{row.party}</td>
                                    <td className="py-2.5 px-3 font-bold text-gray-900">₹{row.mainAmt.toLocaleString('en-IN')}</td>
                                    <td className="py-2.5 px-3 font-black text-emerald-700">₹{row.commAmt.toLocaleString('en-IN')}</td>
                                    <td className="py-2.5 px-3 font-bold text-blue-800">₹{row.partnerShare.toLocaleString('en-IN')}</td>
                                    <td className="py-2.5 px-3 uppercase font-bold text-[10px] text-gray-700">{row.payment}</td>
                                    <td className="py-2.5 px-4">
                                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${row.commSettled
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : 'bg-amber-100 text-amber-800'
                                        }`}>
                                        {row.commSettled ? 'Settled ✓' : 'Due from Rider'}
                                      </span>
                                    </td>
                                  </tr>
                                ))
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {financeTab === 'settlements' && (
                  <div className="space-y-4">
                    <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
                      <div className="p-4 border-b flex justify-between items-center">
                        <h3 className="font-black text-sm">Vendor Withdrawal Requests ({vendorPayoutHistory.length})</h3>
                        <span className="text-[11px] font-bold text-amber-700">
                          {vendorPayoutHistory.filter((w) => w.status === 'Pending').length} Pending Approval
                        </span>
                      </div>
                      {vendorPayoutHistory.length === 0 ? (
                        <p className="text-xs text-gray-500 p-6 text-center">No vendor withdrawal requests yet.</p>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-gray-50 border-b text-[10px] uppercase text-gray-500 font-black">
                              <tr>
                                <th className="py-2.5 px-4">Restaurant</th>
                                <th className="py-2.5 px-3">Amount</th>
                                <th className="py-2.5 px-3">Bank / IFSC</th>
                                <th className="py-2.5 px-3">Date</th>
                                <th className="py-2.5 px-3">Status</th>
                                <th className="py-2.5 px-4 text-right">Approval</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                              {vendorPayoutHistory.map((w) => (
                                <tr key={w.id} className="hover:bg-gray-50/80">
                                  <td className="py-2.5 px-4">
                                    <p className="font-black text-gray-900">{w.rider}</p>
                                    <p className="text-[10px] text-gray-500">{w.riderId} · {w.id}</p>
                                  </td>
                                  <td className="py-2.5 px-3 font-black text-gray-900">₹{w.amount}</td>
                                  <td className="py-2.5 px-3 text-gray-600 font-semibold">
                                    <p>{w.method}{w.ifsc ? ` (${w.ifsc})` : ''}</p>
                                    {(w.transfer_mode || w.utr) && (
                                      <p className="text-[10px] text-gray-400">
                                        {w.transfer_mode || 'BANK'}{w.utr ? ` · UTR: ${w.utr}` : ''}
                                      </p>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-3 text-gray-500">{w.date}</td>
                                  <td className="py-2.5 px-3">
                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                                      w.status === 'Pending'
                                        ? 'bg-amber-100 text-amber-800'
                                        : w.status === 'Rejected'
                                          ? 'bg-red-100 text-red-700'
                                          : 'bg-emerald-100 text-emerald-700'
                                    }`}>
                                      {w.status}
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-4 text-right">
                                    {w.status === 'Pending' ? (
                                      <div className="inline-flex items-center gap-1.5">
                                        <button
                                          type="button"
                                          onClick={() => openWithdrawalApprovalModal(w)}
                                          className="px-3.5 py-1 rounded-lg bg-[#FFD000] hover:bg-yellow-400 text-black font-black text-[11px] cursor-pointer"
                                        >
                                          Payout
                                        </button>
                                        <button
                                          type="button"
                                          onClick={async () => {
                                            if (!window.confirm(`Reject ${w.rider}'s ₹${w.amount} withdrawal and refund to wallet?`)) return;
                                            const res = await strictApiRequest(`/admin/payouts/${w.id}`, {
                                              method: 'PUT',
                                              body: JSON.stringify({ status: 'rejected' })
                                            });
                                            if (!res?.success) {
                                              showToast(res?.message || 'Failed to reject vendor withdrawal');
                                              return;
                                            }
                                            setPayouts((p) => p.map((x) => (x.id === w.id ? { ...x, status: 'Rejected' } : x)));
                                            addAudit('Rejected Vendor Withdrawal', 'Finance', `${w.rider} · ₹${w.amount} refunded (${w.id})`);
                                            showToast(`Withdrawal ${w.id} rejected & ₹${w.amount} refunded to vendor wallet.`);
                                          }}
                                          className="px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 font-black text-[11px] cursor-pointer"
                                        >
                                          Reject
                                        </button>
                                      </div>
                                    ) : (
                                      <span className={`font-black ${w.status === 'Rejected' ? 'text-red-600' : 'text-emerald-700'}`}>
                                        {w.status} {w.status === 'Rejected' ? '✕' : '✓'}
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>

                    <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
                      <div className="p-4 border-b flex justify-between items-center">
                        <h3 className="font-black text-sm">Restaurant Settlements ({computedSettlements.length})</h3>
                      </div>
                      {computedSettlements.length === 0 ? (
                        <p className="text-xs text-gray-500 p-6 text-center">No restaurant orders to settle yet.</p>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-gray-50 border-b text-[10px] uppercase text-gray-500 font-black">
                              <tr>
                                <th className="py-2.5 px-4">Restaurant</th>
                                <th className="py-2.5 px-3">Orders</th>
                                <th className="py-2.5 px-3">Food Sales</th>
                                <th className="py-2.5 px-3">Platform Fee</th>
                                <th className="py-2.5 px-3">Net Payable</th>
                                <th className="py-2.5 px-4 text-right">Action</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                              {computedSettlements.map((s) => (
                                <tr key={s.id} className="hover:bg-gray-50/80">
                                  <td className="py-2.5 px-4 font-black text-gray-900">{s.restaurant}</td>
                                  <td className="py-2.5 px-3 font-semibold">{s.orders}</td>
                                  <td className="py-2.5 px-3 font-semibold">₹{s.gross}</td>
                                  <td className="py-2.5 px-3 text-emerald-700 font-bold">₹{s.commission}</td>
                                  <td className="py-2.5 px-3 font-black text-gray-900">₹{s.net}</td>
                                  <td className="py-2.5 px-4 text-right">
                                    <button
                                      disabled={s.status === 'Paid'}
                                      onClick={async () => {
                                        const res = await strictApiRequest('/admin/payouts', {
                                          method: 'POST',
                                          body: JSON.stringify({
                                            partner_id: s.restaurantId,
                                            partner_name: s.restaurant,
                                            type: 'vendor',
                                            amount: s.net,
                                            bank_account: 'Vendor Settlement Bank',
                                            status: 'settled'
                                          })
                                        });
                                        if (!res?.success) {
                                          showToast(res?.message || 'Failed to record settlement');
                                          return;
                                        }
                                        if (res.data) setPayouts((p) => [normalizePayout(res.data), ...p]);
                                        addAudit('Processed Restaurant Settlement', 'Finance', s.restaurant);
                                        showToast(`Settlement for ${s.restaurant} recorded!`);
                                      }}
                                      className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-black text-[11px] disabled:opacity-60 cursor-pointer"
                                    >
                                      {s.status === 'Paid' ? 'Paid ✓' : 'Process Settlement'}
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {financeTab === 'withdrawals' && (
                  <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
                    <div className="p-4 border-b flex justify-between items-center">
                      <h3 className="font-black text-sm">Rider Withdrawals ({riderWithdrawals.length})</h3>
                      <span className="text-[11px] font-bold text-amber-700">{pendingWithdrawals.length} Pending Approval</span>
                    </div>
                    {riderWithdrawals.length === 0 ? (
                      <p className="text-xs text-gray-500 p-6 text-center">No rider withdrawal requests yet.</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-gray-50 border-b text-[10px] uppercase text-gray-500 font-black">
                            <tr>
                              <th className="py-2.5 px-4">Rider</th>
                              <th className="py-2.5 px-3">Amount</th>
                              <th className="py-2.5 px-3">Pending Cash Due</th>
                              <th className="py-2.5 px-3">Bank / Method</th>
                              <th className="py-2.5 px-3">Date</th>
                              <th className="py-2.5 px-3">Status</th>
                              <th className="py-2.5 px-4 text-right">Approval</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100">
                            {riderWithdrawals.map((w) => {
                              const matchedR = riders.find((r) => String(r.id || '').toLowerCase() === String(w.riderId || '').toLowerCase());
                              const cashDue = Number(matchedR?.cashCollected || 0);
                              const estDeducted = w.status === 'Pending' && cashDue > 0 ? Math.min(Number(w.amount || 0), cashDue) : 0;
                              const estNet = Math.max(0, Number(w.amount || 0) - estDeducted);
                              return (
                              <tr key={w.id} className="hover:bg-gray-50/80">
                                <td className="py-2.5 px-4">
                                  <p className="font-black text-gray-900">{w.rider}</p>
                                  <p className="text-[10px] text-gray-500">{w.riderId} · {w.id}</p>
                                </td>
                                <td className="py-2.5 px-3">
                                  <span className="font-black text-gray-900 block">₹{w.amount}</span>
                                  {estDeducted > 0 && (
                                    <span className="text-[10px] font-bold text-amber-700 block">
                                      Pay ₹{estNet} (after −₹{estDeducted} due)
                                    </span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3">
                                  {w.status !== 'Pending' ? (
                                    <span className="text-[10px] font-semibold text-gray-400">—</span>
                                  ) : cashDue > 0 ? (
                                    <div className="inline-flex items-center gap-1.5">
                                      <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[10px] font-black">
                                        ₹{cashDue} Due
                                      </span>
                                      {matchedR && (
                                        <button
                                          type="button"
                                          onClick={() => handleNotifyDueRider(matchedR)}
                                          className="px-2 py-0.5 rounded-md bg-amber-100 hover:bg-amber-200 text-amber-900 text-[10px] font-black cursor-pointer"
                                        >
                                          Notify
                                        </button>
                                      )}
                                    </div>
                                  ) : (
                                    <span className="text-[10px] font-bold text-emerald-700">Clear ✓</span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 text-gray-600 font-semibold">{w.method}</td>
                                <td className="py-2.5 px-3 text-gray-500">{w.date}</td>
                                <td className="py-2.5 px-3">
                                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${w.status === 'Pending' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700'}`}>
                                    {w.status}
                                  </span>
                                </td>
                                <td className="py-2.5 px-4 text-right">
                                  {w.status === 'Pending' ? (
                                    <button
                                      type="button"
                                      onClick={() => openWithdrawalApprovalModal(w)}
                                      className="px-3.5 py-1 rounded-lg bg-[#FFD000] hover:bg-yellow-400 text-black font-black text-[11px] cursor-pointer"
                                    >
                                      Payout
                                    </button>
                                  ) : (
                                    <span className="font-black text-emerald-700">{w.status} ✓</span>
                                  )}
                                </td>
                              </tr>
                            );})}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {financeTab === 'refunds' && (() => {
                  const processedRefunds = derivedRefunds.filter((rf) => rf.status === 'Processed');
                  const pendingRefundsAmt = pendingRefunds.reduce((s, rf) => s + Number(rf.amount || 0), 0);
                  const processedRefundsAmt = processedRefunds.reduce((s, rf) => s + Number(rf.amount || 0), 0);
                  const visibleRefunds = derivedRefunds.filter((rf) => {
                    if (refundStatusFilter === 'pending') return rf.status !== 'Processed';
                    if (refundStatusFilter === 'processed') return rf.status === 'Processed';
                    return true;
                  });

                  return (
                    <div className="space-y-4">
                      {/* 3 Refund Summary Cards */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="bg-white p-3.5 rounded-2xl border border-gray-200 shadow-xs">
                          <span className="text-[10px] font-bold uppercase text-gray-500 block">Total Refundable</span>
                          <span className="text-xl font-black text-gray-900 mt-1 block">₹{totalRefundsAmt.toLocaleString('en-IN')}</span>
                          <span className="text-[10px] text-gray-500 font-semibold">{derivedRefunds.length} prepaid cancellation(s)</span>
                        </div>
                        <div className="bg-amber-50/70 p-3.5 rounded-2xl border border-amber-200 shadow-xs">
                          <span className="text-[10px] font-bold uppercase text-amber-800 block">Pending Approval</span>
                          <span className="text-xl font-black text-amber-800 mt-1 block">₹{pendingRefundsAmt.toLocaleString('en-IN')}</span>
                          <span className="text-[10px] text-amber-700 font-semibold">{pendingRefunds.length} awaiting wallet credit</span>
                        </div>
                        <div className="bg-emerald-50/70 p-3.5 rounded-2xl border border-emerald-200 shadow-xs">
                          <span className="text-[10px] font-bold uppercase text-emerald-800 block">Processed &amp; Credited</span>
                          <span className="text-xl font-black text-emerald-700 mt-1 block">₹{processedRefundsAmt.toLocaleString('en-IN')}</span>
                          <span className="text-[10px] text-emerald-700 font-semibold">{processedRefunds.length} refunded to customer wallet</span>
                        </div>
                      </div>

                      <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-xs">
                        <div className="p-4 border-b flex flex-wrap justify-between items-center gap-2">
                          <div>
                            <h3 className="font-black text-sm text-gray-900">Refund Management ({visibleRefunds.length})</h3>
                            <p className="text-[11px] text-gray-500">Verify prepaid cancelled orders and credit refunds directly to the customer&apos;s wallet.</p>
                          </div>
                          <div className="flex bg-gray-100 p-1 rounded-xl text-[11px] font-black">
                            {[
                              { id: 'all', label: `All (${derivedRefunds.length})` },
                              { id: 'pending', label: `Pending (${pendingRefunds.length})` },
                              { id: 'processed', label: `Processed (${processedRefunds.length})` }
                            ].map((f) => (
                              <button
                                key={f.id}
                                type="button"
                                onClick={() => setRefundStatusFilter(f.id)}
                                className={`px-2.5 py-1 rounded-lg cursor-pointer ${refundStatusFilter === f.id ? 'bg-[#FFD000] text-black' : 'text-gray-600'}`}
                              >
                                {f.label}
                              </button>
                            ))}
                          </div>
                        </div>
                        {visibleRefunds.length === 0 ? (
                          <p className="text-xs text-gray-500 p-6 text-center">No refund records match this filter.</p>
                        ) : (
                          <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                              <thead className="bg-gray-50 border-b text-[10px] uppercase text-gray-500 font-black">
                                <tr>
                                  <th className="py-2.5 px-4">Refund / Order</th>
                                  <th className="py-2.5 px-3">Service</th>
                                  <th className="py-2.5 px-3">Customer</th>
                                  <th className="py-2.5 px-3">Reason &amp; Payment</th>
                                  <th className="py-2.5 px-3">Amount</th>
                                  <th className="py-2.5 px-3">Status</th>
                                  <th className="py-2.5 px-4 text-right">Action</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-gray-100">
                                {visibleRefunds.map((rf) => (
                                  <tr key={rf.id} className="hover:bg-gray-50/80">
                                    <td className="py-2.5 px-4">
                                      <p className="font-black text-gray-900">{rf.id}</p>
                                      <p className="text-[10px] text-gray-500">Order #{rf.orderId}</p>
                                    </td>
                                    <td className="py-2.5 px-3">
                                      <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-800 text-[10px] font-black uppercase">
                                        {rf.orderType}
                                      </span>
                                    </td>
                                    <td className="py-2.5 px-3">
                                      <span className="font-bold text-gray-800 block">{rf.customer || '-'}</span>
                                      {rf.phone && <span className="text-[10px] text-gray-500">{formatIndianPhone(rf.phone)}</span>}
                                    </td>
                                    <td className="py-2.5 px-3 text-gray-600">{rf.reason} · <span className="font-bold">{rf.method}</span></td>
                                    <td className="py-2.5 px-3 font-black text-gray-900">₹{Number(rf.amount || 0).toLocaleString('en-IN')}</td>
                                    <td className="py-2.5 px-3">
                                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${rf.status === 'Processed' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}`}>
                                        {rf.status}
                                      </span>
                                    </td>
                                    <td className="py-2.5 px-4 text-right">
                                      {rf.status === 'Processed' ? (
                                        <span className="font-black text-emerald-700">Credited ✓</span>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => openRefundApprovalModal(rf)}
                                          className="px-3 py-1 rounded-lg bg-[#FFD000] hover:bg-yellow-400 text-black font-black text-[11px] cursor-pointer"
                                        >
                                          Process Refund
                                        </button>
                                      )}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* Refund Customer Confirmation & Wallet Credit Modal */}
                {refundModal && (() => {
                  const matchedCust = findRefundCustomer(refundModal);
                  const currentWallet = Number(matchedCust?.walletBalance || 0);
                  const refundAmt = Number(refundModal.amount || 0);
                  return (
                    <div className="fixed inset-0 z-[1100] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4" onClick={() => setRefundModal(null)}>
                      <form onSubmit={handleConfirmRefundToWallet} className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-3.5 text-xs" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-between pb-2 border-b">
                          <h3 className="font-black text-sm">Confirm Customer &amp; Credit Wallet</h3>
                          <button type="button" onClick={() => setRefundModal(null)} className="w-7 h-7 rounded-full bg-gray-100 flex items-center justify-center cursor-pointer">
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="p-3 rounded-xl bg-gray-50 border border-gray-200 space-y-1">
                          <p className="text-[10px] font-black uppercase text-gray-400">Customer Details</p>
                          <p className="font-black text-sm text-gray-900">{matchedCust?.name || refundModal.customer || 'Customer'}</p>
                          <p className="text-gray-600">
                            <strong>ID:</strong> {matchedCust?.id || refundModal.userId || '-'} · <strong>Phone:</strong> {formatIndianPhone(matchedCust?.phone || refundModal.phone)}
                          </p>
                          {matchedCust?.email && <p className="text-gray-600"><strong>Email:</strong> {matchedCust.email}</p>}
                        </div>

                        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-1">
                          <p className="font-black text-gray-900">Order #{refundModal.orderId} · {refundModal.reason}</p>
                          <p className="text-[11px] text-amber-900">Original Payment: {refundModal.method}</p>
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                          <div className="p-2.5 rounded-xl bg-gray-50 border border-gray-100">
                            <p className="text-[9px] font-bold uppercase text-gray-400">Current Wallet</p>
                            <p className="text-sm font-black text-gray-900">₹{currentWallet.toLocaleString('en-IN')}</p>
                          </div>
                          <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
                            <p className="text-[9px] font-bold uppercase text-emerald-700">Refund Credit</p>
                            <p className="text-sm font-black text-emerald-700">+₹{refundAmt.toLocaleString('en-IN')}</p>
                          </div>
                          <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200">
                            <p className="text-[9px] font-bold uppercase text-blue-700">New Balance</p>
                            <p className="text-sm font-black text-blue-800">₹{(currentWallet + refundAmt).toLocaleString('en-IN')}</p>
                          </div>
                        </div>

                        {bankApprovalForm.error && (
                          <p className="p-2 rounded-xl bg-red-50 border border-red-200 text-red-700 font-bold text-[11px]">{bankApprovalForm.error}</p>
                        )}
                        <div className="flex gap-2 pt-1">
                          <button type="button" onClick={() => setRefundModal(null)} className="px-4 py-2.5 rounded-xl bg-gray-100 font-bold cursor-pointer">
                            Cancel
                          </button>
                          <button type="submit" className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black cursor-pointer">
                            Confirm &amp; Credit ₹{refundAmt} to Wallet
                          </button>
                        </div>
                      </form>
                    </div>
                  );
                })()}

                {/* Rider Withdrawal Bank Verification & Approval Modal */}
                {withdrawalModal && (() => {
                  const isVendorPayout = withdrawalModal.type === 'vendor';
                  const mr = !isVendorPayout
                    ? riders.find((r) => String(r.id || '').toLowerCase() === String(withdrawalModal.riderId || '').toLowerCase())
                    : null;
                  const cashDue = Number(mr?.cashCollected || 0);
                  const deducted = !isVendorPayout && cashDue > 0 ? Math.min(Number(withdrawalModal.amount || 0), cashDue) : 0;
                  const netRelease = Math.max(0, Number(withdrawalModal.amount || 0) - deducted);
                  const copyField = (label, val) => {
                    if (!val) return;
                    navigator.clipboard?.writeText(String(val));
                    showToast(`${label} copied!`);
                  };
                  const copyAllBankDetails = () => {
                    const text = [
                      `Payee: ${bankApprovalForm.holderName || withdrawalModal.rider}`,
                      `Amount: ₹${netRelease}`,
                      bankApprovalForm.bankName ? `Bank: ${bankApprovalForm.bankName}` : '',
                      bankApprovalForm.accountNumber ? `Account No: ${bankApprovalForm.accountNumber}` : '',
                      bankApprovalForm.ifscCode ? `IFSC: ${bankApprovalForm.ifscCode}` : '',
                      bankApprovalForm.upiId ? `UPI ID: ${bankApprovalForm.upiId}` : ''
                    ].filter(Boolean).join('\n');
                    navigator.clipboard?.writeText(text);
                    showToast('All bank details copied to clipboard!');
                  };

                  return (
                    <div className="fixed inset-0 z-[1100] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4" onClick={() => setWithdrawalModal(null)}>
                      <form onSubmit={handleConfirmWithdrawalWithBank} className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-3 text-xs max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-between pb-2 border-b">
                          <div>
                            <h3 className="font-black text-sm">
                              {isVendorPayout ? 'Vendor' : 'Rider'} Payout · {withdrawalModal.id}
                            </h3>
                            <p className="text-[11px] text-gray-500">Copy bank details, transfer manually, then mark completed.</p>
                          </div>
                          <button type="button" onClick={() => setWithdrawalModal(null)} className="w-7 h-7 rounded-full bg-gray-100 flex items-center justify-center cursor-pointer shrink-0">
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        {/* Amount Banner */}
                        <div className="p-3.5 rounded-xl bg-gray-900 text-white flex items-center justify-between gap-2">
                          <div>
                            <span className="text-[10px] font-bold uppercase text-gray-400 block">
                              Transfer Amount ({withdrawalModal.rider})
                            </span>
                            <span className="text-xl font-black text-[#FFD000]">₹{netRelease.toLocaleString('en-IN')}</span>
                            {deducted > 0 && (
                              <span className="text-[10px] text-amber-300 block">
                                Requested ₹{withdrawalModal.amount} − ₹{deducted} Cash Due
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => copyField('Amount', netRelease)}
                            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white font-black text-[11px] cursor-pointer shrink-0"
                          >
                            Copy ₹{netRelease}
                          </button>
                        </div>

                        {deducted > 0 && (
                          <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px]">
                            <p className="font-black">Pending Cash Due Auto-Deducted: ₹{deducted.toLocaleString('en-IN')}</p>
                            <p className="text-amber-800 mt-0.5">
                              {netRelease > 0
                                ? `₹${deducted} will be cut from ₹${withdrawalModal.amount} to clear ${withdrawalModal.rider}'s due. Transfer only ₹${netRelease} to their bank.`
                                : `The entire ₹${withdrawalModal.amount} withdrawal goes toward clearing ${withdrawalModal.rider}'s ₹${cashDue} cash due. No bank transfer needed.`}
                            </p>
                          </div>
                        )}

                        {/* Copyable Bank Details Card */}
                        <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-black uppercase text-gray-500">Beneficiary Bank Details</span>
                            <button
                              type="button"
                              onClick={copyAllBankDetails}
                              className="px-2.5 py-1 rounded-lg bg-[#FFD000] hover:bg-yellow-400 text-black font-black text-[10px] cursor-pointer"
                            >
                              Copy All Details
                            </button>
                          </div>
                          {/[•*]/.test(String(bankApprovalForm.accountNumber || '')) && (
                            <p className="text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                              Only a masked account number is stored from earlier onboarding. Ask the partner to save their full account number in Profile → Bank Details.
                            </p>
                          )}
                          {[
                            { label: 'Account Holder', value: bankApprovalForm.holderName },
                            { label: 'Bank Name', value: bankApprovalForm.bankName },
                            { label: 'Account Number', value: bankApprovalForm.accountNumber, mono: true },
                            { label: 'IFSC Code', value: bankApprovalForm.ifscCode, mono: true },
                            { label: 'UPI ID', value: bankApprovalForm.upiId }
                          ].filter((r) => r.value).map((row) => (
                            <div key={row.label} className="flex items-center justify-between gap-2 bg-white px-2.5 py-2 rounded-lg border border-gray-200/80">
                              <div className="min-w-0">
                                <span className="text-[10px] text-gray-400 font-bold block">{row.label}</span>
                                <span className={`font-black text-gray-900 truncate block ${row.mono ? 'tracking-wider' : ''}`}>
                                  {row.value}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => copyField(row.label, row.value)}
                                className="px-2.5 py-1 rounded-md bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold text-[10px] cursor-pointer shrink-0"
                              >
                                Copy
                              </button>
                            </div>
                          ))}
                        </div>

                        {/* Step 2: Optional UTR / Reference */}
                        <div>
                          <label className="text-[10px] font-bold text-gray-500 uppercase block mb-1">
                            Bank UTR / Reference No. (Optional)
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. UTR1234567890"
                            value={bankApprovalForm.utr || ''}
                            onChange={(e) => setBankApprovalForm((p) => ({ ...p, utr: e.target.value, error: '' }))}
                            className="w-full px-3 py-2 rounded-xl border border-gray-200 font-bold"
                          />
                        </div>

                        {bankApprovalForm.error && (
                          <p className="p-2 rounded-xl bg-red-50 border border-red-200 text-red-700 font-bold text-[11px]">{bankApprovalForm.error}</p>
                        )}

                        <div className="flex items-center gap-2 pt-1">
                          <button type="button" onClick={() => setWithdrawalModal(null)} className="px-3.5 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 font-bold cursor-pointer">
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              if (!window.confirm(`Reject ₹${withdrawalModal.amount} withdrawal and refund to ${withdrawalModal.rider}'s wallet?`)) return;
                              const res = await strictApiRequest(`/admin/payouts/${withdrawalModal.id}`, {
                                method: 'PUT',
                                body: JSON.stringify({ status: 'rejected' })
                              });
                              if (!res?.success) {
                                setBankApprovalForm((p) => ({ ...p, error: res?.message || 'Failed to reject payout' }));
                                return;
                              }
                              setPayouts((p) => p.map((x) => (x.id === withdrawalModal.id ? { ...x, status: 'Rejected' } : x)));
                              addAudit('Rejected Withdrawal', 'Finance', `${withdrawalModal.rider} · ₹${withdrawalModal.amount} refunded (${withdrawalModal.id})`);
                              showToast(`Payout ${withdrawalModal.id} rejected & refunded.`);
                              setWithdrawalModal(null);
                            }}
                            className="px-3.5 py-2.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 font-black cursor-pointer"
                          >
                            Reject
                          </button>
                          <button type="submit" className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black cursor-pointer">
                            {netRelease === 0 && deducted > 0 ? 'Settle via Due Deduction ✓' : 'Completed (Settled) ✓'}
                          </button>
                        </div>
                      </form>
                    </div>
                  );
                })()}
              </div>
            );
          })()}

          {/* 10. REPORTS */}
          {activeNav === 'reports' && (() => {
            const now = new Date();
            const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
            const isInDateRange = (rawItem) => {
              if (reportDatePreset === 'all') return true;
              const ts = rawItem?.createdAtMs || (rawItem?.created_at ? new Date(rawItem.created_at).getTime() : rawItem?.requested_at ? new Date(rawItem.requested_at).getTime() : 0);
              if (!ts) return true;
              if (reportDatePreset === 'today') return ts >= startOfToday;
              if (reportDatePreset === '7d') return ts >= startOfToday - 6 * 86400000;
              if (reportDatePreset === '30d') return ts >= startOfToday - 29 * 86400000;
              if (reportDatePreset === 'custom') {
                const sTs = reportStartDate ? new Date(`${reportStartDate}T00:00:00`).getTime() : null;
                const eTs = reportEndDate ? new Date(`${reportEndDate}T23:59:59.999`).getTime() : null;
                if (sTs && ts < sTs) return false;
                if (eTs && ts > eTs) return false;
                return true;
              }
              return true;
            };

            const rFood = cityFoodOrders.filter(isInDateRange);
            const rParcels = cityParcels.filter(isInDateRange);
            const rRides = cityRides.filter(isInDateRange);
            const rWithdrawals = riderWithdrawals.filter(isInDateRange);
            const rCustomers = cityCustomers.filter(isInDateRange);

            const foodRate = Number(settings.restaurantCommission ?? 15) / 100;
            const riderRate = Number(settings.riderCommission ?? 10) / 100;
            const doneFoodList = rFood.filter(isCompletedOrder);
            const doneParcelList = rParcels.filter(isCompletedOrder);
            const doneRideList = rRides.filter(isCompletedOrder);
            const rFoodGross = doneFoodList.reduce((s, o) => s + Number(o.foodBase ?? o.fare ?? 0), 0);
            const rFoodGmv = doneFoodList.reduce((s, o) => s + Number(o.fare || 0), 0);
            const rParcelGross = doneParcelList.reduce((s, p) => s + Number(p.amount || 0), 0);
            const rRideGross = doneRideList.reduce((s, r) => s + Number(r.fare || 0), 0);
            const rGrossTotal = rFoodGmv + rParcelGross + rRideGross;
            const rFoodComm = doneFoodList.reduce((s, o) => s + Math.round(Number(o.foodBase ?? o.fare ?? 0) * foodRate), 0);
            const rParcelComm = doneParcelList.reduce((s, p) => s + Math.round(Number(p.amount || 0) * riderRate), 0);
            const rRideComm = doneRideList.reduce((s, r) => s + Math.round(Number(r.fare || 0) * riderRate), 0);
            const rTotalComm = rFoodComm + rParcelComm + rRideComm;
            const totalBookingsInRange = rFood.length + rParcels.length + rRides.length;
            const approvedWithdrawalsInRange = rWithdrawals.filter((w) => ['Approved', 'Paid', 'Settled'].includes(w.status));
            const pendingWithdrawalsInRange = rWithdrawals.filter((w) => w.status === 'Pending');
            const totalPayoutsInRange = approvedWithdrawalsInRange.reduce((s, w) => s + Number(w.amount || 0), 0);

            const fmtDate = (item) => {
              const ts = item?.createdAtMs || (item?.created_at ? new Date(item.created_at).getTime() : 0);
              return ts ? new Date(ts).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : (item?.date || 'Recent');
            };

            const reportRangeLabel =
              reportDatePreset === 'today'
                ? 'Today'
                : reportDatePreset === '7d'
                  ? 'Last_7_Days'
                  : reportDatePreset === '30d'
                    ? 'Last_30_Days'
                    : reportDatePreset === 'custom'
                      ? `${reportStartDate || 'Start'}_to_${reportEndDate || 'End'}`
                      : 'All_Time';

            const reportConfigs = [
              {
                key: 'orders',
                name: 'Orders & Bookings Report',
                desc: 'All food orders, parcels & passenger rides with routes, riders, and status.',
                icon: ShoppingBag,
                badge: `${totalBookingsInRange} rows`,
                rows: () => [
                  ['Date', 'Order ID', 'Service', 'Customer', 'Route', 'Rider', 'Amount (INR)', 'Payment', 'Status'],
                  ...rFood.map((o) => [fmtDate(o), o.id, 'Food', o.customer, `${o.pickup} -> ${o.drop}`, resolveRiderDisplay(o.rider), o.fare, o.payment, o.status]),
                  ...rParcels.map((p) => [fmtDate(p), p.id, 'Parcel', p.sender, `${p.pickup} -> ${p.drop}`, resolveRiderDisplay(p.rider), p.amount, p.payment, p.status]),
                  ...rRides.map((r) => [fmtDate(r), r.id, 'Ride', r.customer, `${r.pickup} -> ${r.drop}`, resolveRiderDisplay(r.rider), r.fare, r.payment, r.status])
                ]
              },
              {
                key: 'revenue',
                name: 'Revenue & Commission Report',
                desc: 'Completed bookings gross value, V RIDE platform commission, and partner share.',
                icon: DollarSign,
                badge: `₹${rTotalComm.toLocaleString('en-IN')} earned`,
                rows: () => [
                  ['Service', 'Completed Count', 'Gross Revenue (INR)', 'Platform Commission (INR)', 'Partner Share (INR)'],
                  ['Food Orders', doneFoodList.length, rFoodGross, rFoodComm, rFoodGross - rFoodComm],
                  ['Parcels', doneParcelList.length, rParcelGross, rParcelComm, rParcelGross - rParcelComm],
                  ['Passenger Rides', doneRideList.length, rRideGross, rRideComm, rRideGross - rRideComm],
                  ['TOTAL', doneFoodList.length + doneParcelList.length + doneRideList.length, rGrossTotal, rTotalComm, rGrossTotal - rTotalComm]
                ]
              },
              {
                key: 'payouts',
                name: 'Rider Earnings & Payouts Report',
                desc: 'Rider withdrawal requests, bank/UPI accounts, cash dues, and approval status.',
                icon: Bike,
                badge: `${rWithdrawals.length} payouts`,
                rows: () => [
                  ['Payout ID', 'Rider ID', 'Rider Name', 'Amount (INR)', 'Pending Cash Due (INR)', 'Bank / Method', 'Date', 'Status'],
                  ...rWithdrawals.map((w) => {
                    const mr = riders.find((r) => String(r.id || '').toLowerCase() === String(w.riderId || '').toLowerCase());
                    return [w.id, w.riderId, w.rider, w.amount, Number(mr?.cashCollected || 0), w.method, w.date, w.status];
                  })
                ]
              },
              {
                key: 'settlements',
                name: 'Restaurant Settlements Report',
                desc: 'Restaurant-wise delivered order totals, commission deductions, and net payouts.',
                icon: Utensils,
                badge: `${computedSettlements.length} partners`,
                rows: () => [
                  ['Settlement ID', 'Restaurant', 'Orders', 'Gross (INR)', 'Commission (INR)', 'Net Payable (INR)', 'Status'],
                  ...computedSettlements.map((s) => [s.id, s.restaurant, s.orders, s.gross, s.commission, s.net, s.status])
                ]
              },
              {
                key: 'customers',
                name: 'Customer Growth Report',
                desc: 'Registered customers, contact details, total orders/rides, and spend summary.',
                icon: Users,
                badge: `${rCustomers.length} users`,
                rows: () => [
                  ['Customer ID', 'Name', 'Phone', 'Email', 'City', 'Orders', 'Rides', 'Spent (INR)', 'Status'],
                  ...rCustomers.map((c) => [c.id, c.name, c.phone, c.email, c.city, c.orders, c.rides, c.spent, c.status])
                ]
              }
            ];

            const activePreviewReport = reportConfigs.find((rc) => rc.key === previewReportKey) || reportConfigs[0];
            const previewMatrix = activePreviewReport.rows();
            const previewHeaders = previewMatrix[0] || [];
            const previewBody = previewMatrix.slice(1, 26);

            return (
              <div className="space-y-4">
                {/* Date Range Filter Header */}
                <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-black text-sm text-gray-900">Reports &amp; Exports Center</h2>
                    <p className="text-[11px] text-gray-500">Filter by date range, preview live rows, and export CSV or Excel.</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex bg-gray-100 p-1 rounded-xl text-xs">
                      {[
                        { id: 'today', label: 'Today' },
                        { id: '7d', label: 'Last 7 Days' },
                        { id: '30d', label: 'Last 30 Days' },
                        { id: 'all', label: 'All Time' },
                        { id: 'custom', label: 'Custom' }
                      ].map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setReportDatePreset(p.id)}
                          className={`px-3 py-1.5 rounded-lg font-black cursor-pointer transition ${
                            reportDatePreset === p.id ? 'bg-[#FFD000] text-black shadow-xs' : 'text-gray-600 hover:text-gray-900'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                    {reportDatePreset === 'custom' && (
                      <div className="flex items-center gap-1.5 text-xs">
                        <input
                          type="date"
                          value={reportStartDate}
                          onChange={(e) => setReportStartDate(e.target.value)}
                          className="px-2.5 py-1.5 rounded-xl border border-gray-200 font-semibold bg-gray-50"
                        />
                        <span className="text-gray-400 font-bold">to</span>
                        <input
                          type="date"
                          value={reportEndDate}
                          onChange={(e) => setReportEndDate(e.target.value)}
                          className="px-2.5 py-1.5 rounded-xl border border-gray-200 font-semibold bg-gray-50"
                        />
                      </div>
                    )}
                  </div>
                </div>

                {/* 4 KPI Summary Cards for Selected Date Range */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="bg-white p-3.5 rounded-2xl border border-gray-200 shadow-xs">
                    <span className="text-[10px] font-bold text-gray-500 uppercase block">Bookings in Range</span>
                    <span className="text-xl font-black text-gray-900 mt-1 block">{totalBookingsInRange}</span>
                    <span className="text-[10px] text-gray-500 font-semibold">{rFood.length} Food · {rParcels.length} Parcel · {rRides.length} Rides</span>
                  </div>
                  <div className="bg-white p-3.5 rounded-2xl border border-gray-200 shadow-xs">
                    <span className="text-[10px] font-bold text-gray-500 uppercase block">Completed Gross Value</span>
                    <span className="text-xl font-black text-gray-900 mt-1 block">₹{rGrossTotal.toLocaleString('en-IN')}</span>
                    <span className="text-[10px] text-gray-500 font-semibold">Delivered &amp; completed orders</span>
                  </div>
                  <div className="bg-emerald-50/70 p-3.5 rounded-2xl border border-emerald-200 shadow-xs">
                    <span className="text-[10px] font-bold text-emerald-800 uppercase block">Platform Revenue</span>
                    <span className="text-xl font-black text-emerald-700 mt-1 block">₹{rTotalComm.toLocaleString('en-IN')}</span>
                    <span className="text-[10px] text-emerald-700 font-semibold">V RIDE commission earned</span>
                  </div>
                  <div className="bg-white p-3.5 rounded-2xl border border-gray-200 shadow-xs">
                    <span className="text-[10px] font-bold text-gray-500 uppercase block">Rider Payouts Paid</span>
                    <span className="text-xl font-black text-gray-900 mt-1 block">₹{totalPayoutsInRange.toLocaleString('en-IN')}</span>
                    <span className="text-[10px] text-gray-500 font-semibold">{approvedWithdrawalsInRange.length} approved · {pendingWithdrawalsInRange.length} pending</span>
                  </div>
                </div>

                {/* 5 Rich Report Cards */}
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                  {reportConfigs.map((rep) => {
                    const Icon = rep.icon;
                    const isSelected = previewReportKey === rep.key;
                    return (
                      <div
                        key={rep.key}
                        onClick={() => setPreviewReportKey(rep.key)}
                        className={`bg-white rounded-2xl border p-4 space-y-3 transition cursor-pointer ${
                          isSelected ? 'border-[#FFD000] ring-2 ring-[#FFD000]/30 shadow-sm' : 'border-gray-200 hover:border-gray-300'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <div className="w-9 h-9 rounded-xl bg-yellow-50 border border-yellow-200 text-amber-800 flex items-center justify-center shrink-0">
                              <Icon className="w-4 h-4" />
                            </div>
                            <div>
                              <h3 className="font-black text-xs text-gray-900">{rep.name}</h3>
                              <span className="text-[10px] font-bold text-emerald-700">{rep.badge}</span>
                            </div>
                          </div>
                        </div>
                        <p className="text-[11px] text-gray-500 leading-relaxed">{rep.desc}</p>
                        <div className="flex items-center gap-2 pt-1 border-t border-gray-100">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setPreviewReportKey(rep.key);
                              setPreviewModalOpen(true);
                            }}
                            className={`px-3 py-1.5 rounded-lg text-[11px] font-black flex items-center gap-1 cursor-pointer ${
                              isSelected ? 'bg-[#FFD000] text-black' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                            }`}
                          >
                            <Eye className="w-3 h-3" />
                            <span>Preview</span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); handleDownloadCsv(`${rep.name}_${reportRangeLabel}`, rep.rows()); }}
                            className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-black text-[11px] flex items-center gap-1 cursor-pointer"
                          >
                            <Download className="w-3 h-3" />
                            <span>CSV</span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); handleDownloadCsv(`${rep.name}_${reportRangeLabel}_excel`, rep.rows()); }}
                            className="px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-800 font-black text-[11px] flex items-center gap-1 cursor-pointer"
                          >
                            <Download className="w-3 h-3" />
                            <span>Excel</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Live Report Preview Table */}
                <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-xs">
                  <div className="p-4 border-b flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-black text-sm text-gray-900">{activePreviewReport.name} · Live Preview</h3>
                      <p className="text-[11px] text-gray-500">
                        Showing {previewBody.length} of {Math.max(0, previewMatrix.length - 1)} record(s) for <strong>{reportRangeLabel.replace(/_/g, ' ')}</strong>
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleDownloadCsv(`${activePreviewReport.name}_${reportRangeLabel}`, previewMatrix)}
                        className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download CSV</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadCsv(`${activePreviewReport.name}_${reportRangeLabel}_excel`, previewMatrix)}
                        className="px-3.5 py-1.5 rounded-xl bg-black hover:bg-neutral-800 text-[#FFD000] font-black text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download Excel</span>
                      </button>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-gray-50 border-b text-[10px] uppercase text-gray-500 font-black">
                        <tr>
                          {previewHeaders.map((h) => (
                            <th key={h} className="py-2.5 px-3 whitespace-nowrap">{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {previewBody.length === 0 ? (
                          <tr>
                            <td colSpan={Math.max(1, previewHeaders.length)} className="p-6 text-center text-gray-500 font-semibold">
                              No records found for the selected date range.
                            </td>
                          </tr>
                        ) : (
                          previewBody.map((row, idx) => (
                            <tr key={idx} className="hover:bg-gray-50/80">
                              {row.map((cell, cIdx) => (
                                <td key={cIdx} className="py-2.5 px-3 text-gray-800 font-medium max-w-[220px] truncate">
                                  {String(cell ?? '-')}
                                </td>
                              ))}
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Live Report Preview Modal */}
                {previewModalOpen && (
                  <div
                    className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4"
                    onClick={() => setPreviewModalOpen(false)}
                  >
                    <div
                      className="bg-white rounded-2xl border border-gray-200 shadow-2xl w-full max-w-5xl max-h-[85vh] flex flex-col overflow-hidden"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="p-4 border-b flex flex-wrap items-center justify-between gap-3 bg-gray-50/70">
                        <div>
                          <h3 className="font-black text-sm text-gray-900">{activePreviewReport.name} · Live Preview</h3>
                          <p className="text-[11px] text-gray-500">
                            Showing {Math.min(100, Math.max(0, previewMatrix.length - 1))} of {Math.max(0, previewMatrix.length - 1)} record(s) for <strong>{reportRangeLabel.replace(/_/g, ' ')}</strong>
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleDownloadCsv(`${activePreviewReport.name}_${reportRangeLabel}`, previewMatrix)}
                            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs flex items-center gap-1.5 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Download CSV</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadCsv(`${activePreviewReport.name}_${reportRangeLabel}_excel`, previewMatrix)}
                            className="px-3 py-1.5 rounded-xl bg-black hover:bg-neutral-800 text-[#FFD000] font-black text-xs flex items-center gap-1.5 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Download Excel</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setPreviewModalOpen(false)}
                            className="p-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-600 cursor-pointer"
                            aria-label="Close preview"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                      <div className="overflow-auto flex-1">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-gray-50 border-b text-[10px] uppercase text-gray-500 font-black sticky top-0 z-10">
                            <tr>
                              {previewHeaders.map((h) => (
                                <th key={h} className="py-2.5 px-3 whitespace-nowrap">{h}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100">
                            {previewMatrix.length <= 1 ? (
                              <tr>
                                <td colSpan={Math.max(1, previewHeaders.length)} className="p-8 text-center text-gray-500 font-semibold">
                                  No records found for the selected date range.
                                </td>
                              </tr>
                            ) : (
                              previewMatrix.slice(1, 101).map((row, idx) => (
                                <tr key={idx} className="hover:bg-gray-50/80">
                                  {row.map((cell, cIdx) => (
                                    <td key={cIdx} className="py-2.5 px-3 text-gray-800 font-medium max-w-[240px] truncate" title={String(cell ?? '-')}>
                                      {String(cell ?? '-')}
                                    </td>
                                  ))}
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}

                {/* Default Food Categories & Vendor Custom Category Requests */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3 text-xs">
                    <div>
                      <h3 className="font-black text-sm text-gray-900">Default Food Categories ({foodCategories.length})</h3>
                      <p className="text-[11px] text-gray-500">Vendors choose from these active categories when adding menu items</p>
                    </div>
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const clean = newFoodCategory.trim();
                        if (!clean) return;
                        const res = await strictApiRequest('/admin/food-categories', {
                          method: 'POST',
                          body: JSON.stringify({ name: clean, sortOrder: foodCategories.length, active: true })
                        });
                        if (!res?.success) return showToast(res?.message || 'Failed to add category');
                        if (res.data) setFoodCategories((p) => [...p, res.data]);
                        setNewFoodCategory('');
                        showToast(`Added category "${clean}"`);
                      }}
                      className="flex gap-2"
                    >
                      <input
                        type="text"
                        value={newFoodCategory}
                        onChange={(e) => setNewFoodCategory(e.target.value)}
                        placeholder="Add new default category..."
                        className="flex-1 px-3 py-2 rounded-xl border border-gray-200 font-semibold"
                      />
                      <button type="submit" className="px-4 py-2 rounded-xl bg-[#FFD000] text-black font-black cursor-pointer shrink-0">
                        + Add
                      </button>
                    </form>
                    <div className="space-y-1.5 max-h-64 overflow-y-auto">
                      {foodCategories.map((c) => (
                        <div key={c.id} className="p-2.5 rounded-xl bg-gray-50 border border-gray-200 flex items-center justify-between gap-2">
                          {editingFoodCatId === c.id ? (
                            <div className="flex items-center gap-2 flex-1">
                              <input
                                type="text"
                                value={editingFoodCatName}
                                onChange={(e) => setEditingFoodCatName(e.target.value)}
                                className="flex-1 px-2.5 py-1 rounded-lg border border-[#FFD000] bg-white font-bold"
                              />
                              <button
                                type="button"
                                onClick={async () => {
                                  const clean = editingFoodCatName.trim();
                                  if (!clean) return;
                                  const res = await strictApiRequest(`/admin/food-categories/${c.id}`, {
                                    method: 'PUT',
                                    body: JSON.stringify({ name: clean })
                                  });
                                  if (!res?.success) return showToast(res?.message || 'Failed to update category');
                                  setFoodCategories((p) => p.map((x) => (x.id === c.id ? { ...x, name: clean } : x)));
                                  setEditingFoodCatId(null);
                                  showToast('Category updated');
                                }}
                                className="px-2.5 py-1 rounded-lg bg-[#10151F] text-[#FFD000] font-black text-[10px] cursor-pointer"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingFoodCatId(null)}
                                className="px-2 py-1 rounded-lg bg-gray-200 text-gray-700 font-bold text-[10px] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <>
                              <span className="font-bold text-gray-900">{c.name}</span>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const nextActive = c.active === false;
                                    const res = await strictApiRequest(`/admin/food-categories/${c.id}`, {
                                      method: 'PUT',
                                      body: JSON.stringify({ active: nextActive })
                                    });
                                    if (!res?.success) return showToast(res?.message || 'Failed to update status');
                                    setFoodCategories((p) => p.map((x) => (x.id === c.id ? { ...x, active: nextActive } : x)));
                                  }}
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-black cursor-pointer ${c.active !== false ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-200 text-gray-600'}`}
                                >
                                  {c.active !== false ? 'Active' : 'Disabled'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingFoodCatId(c.id);
                                    setEditingFoodCatName(c.name);
                                  }}
                                  className="p-1 text-blue-600 hover:bg-blue-50 rounded-lg cursor-pointer"
                                  title="Edit category"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    if (!window.confirm(`Delete category "${c.name}"?`)) return;
                                    const res = await strictApiRequest(`/admin/food-categories/${c.id}`, { method: 'DELETE' });
                                    if (!res?.success) return showToast(res?.message || 'Failed to delete category');
                                    setFoodCategories((p) => p.filter((x) => x.id !== c.id));
                                    showToast(`Deleted "${c.name}"`);
                                  }}
                                  className="p-1 text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                                  title="Delete category"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3 text-xs">
                    <div>
                      <h3 className="font-black text-sm text-gray-900">Vendor Category Requests ({categoryRequests.filter((r) => r.status === 'pending').length} Pending)</h3>
                      <p className="text-[11px] text-gray-500">Approve to add the requested category to global food categories</p>
                    </div>
                    <div className="space-y-2 max-h-72 overflow-y-auto">
                      {categoryRequests.length === 0 ? (
                        <p className="text-xs text-gray-500 py-6 text-center">No vendor category requests yet.</p>
                      ) : (
                        categoryRequests.map((reqItem) => {
                          const st = String(reqItem.status || 'pending').toLowerCase();
                          return (
                            <div key={reqItem.id} className="p-3 rounded-xl bg-gray-50 border border-gray-200 flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <p className="font-black text-gray-900 truncate">{reqItem.category_name}</p>
                                <p className="text-[11px] text-gray-500 truncate">Requested by {reqItem.restaurant_name || reqItem.restaurant_id}</p>
                              </div>
                              {st === 'pending' ? (
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const res = await strictApiRequest(`/admin/category-requests/${reqItem.id}`, {
                                        method: 'PUT',
                                        body: JSON.stringify({ status: 'approved' })
                                      });
                                      if (!res?.success) return showToast(res?.message || 'Failed to approve');
                                      setCategoryRequests((p) => p.map((x) => (x.id === reqItem.id ? { ...x, status: 'approved' } : x)));
                                      const catsRefresh = await apiRequest('/admin/food-categories');
                                      if (catsRefresh?.success && Array.isArray(catsRefresh.data)) setFoodCategories(catsRefresh.data);
                                      showToast(`Approved & added "${reqItem.category_name}"`);
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-black text-[10px] cursor-pointer"
                                  >
                                    Approve &amp; Add
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const res = await strictApiRequest(`/admin/category-requests/${reqItem.id}`, {
                                        method: 'PUT',
                                        body: JSON.stringify({ status: 'rejected' })
                                      });
                                      if (!res?.success) return showToast(res?.message || 'Failed to reject');
                                      setCategoryRequests((p) => p.map((x) => (x.id === reqItem.id ? { ...x, status: 'rejected' } : x)));
                                      showToast(`Rejected "${reqItem.category_name}"`);
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-red-50 text-red-600 font-black text-[10px] cursor-pointer"
                                  >
                                    Reject
                                  </button>
                                </div>
                              ) : (
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase shrink-0 ${st === 'approved' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                                  {st}
                                </span>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>


              </div>    );
          })()}

          {/* 11. SUPPORT */}
          {activeNav === 'support' && (
            <div className="bg-white rounded-2xl border border-gray-200 p-5 space-y-3">
              {(() => {
                const activeTicket = selectedSupportTicketId
                  ? tickets.find((x) => x.id === selectedSupportTicketId) || null
                  : null;

                if (activeTicket) {
                  const rawMsg = String(activeTicket.message || '');
                  const marker = '--- AI Chat Transcript ---';
                  const hasTranscript = rawMsg.includes(marker);
                  const [notePart, transcriptPart] = hasTranscript
                    ? rawMsg.split(marker).map((s) => s.trim())
                    : [rawMsg.trim(), ''];
                  const chatLines = transcriptPart
                    ? transcriptPart.split('\n').map((l) => l.trim()).filter(Boolean)
                    : [];
                  const attachUrl = activeTicket.attachment_url || activeTicket.attachmentUrl || '';

                  return (
                    <div className="space-y-4 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSupportTicketId(null);
                            setSupportReplyDraft('');
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 font-black text-gray-800 cursor-pointer transition"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                          <span>Back to All Tickets</span>
                        </button>
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase ${activeTicket.status === 'resolved' ? 'bg-emerald-100 text-emerald-700' : 'bg-yellow-100 text-yellow-800'}`}>
                          {activeTicket.status}
                        </span>
                      </div>

                      {/* Ticket Header */}
                      <div className="p-4 rounded-2xl bg-[#10151F] text-white space-y-1">
                        <div className="flex items-center gap-2 text-[10px] text-gray-400 font-bold uppercase">
                          <span className="font-mono text-[#FFD000]">#{activeTicket.id}</span>
                          <span>·</span>
                          <span>{activeTicket.userType}</span>
                          <span>·</span>
                          <span>{activeTicket.category}</span>
                        </div>
                        <h3 className="font-black text-base text-white">{activeTicket.subject}</h3>
                        <p className="text-[11px] text-gray-300">
                          From: <strong className="text-white">{activeTicket.userName}</strong>
                        </p>
                      </div>

                      {/* Conversation / Chat Transcript */}
                      <div className="p-4 rounded-2xl bg-[#F4F6FA] border border-gray-200 space-y-3 max-h-[420px] overflow-y-auto">
                        {notePart && (
                          <div className="p-3 rounded-xl bg-white border border-gray-200 shadow-2xs">
                            <span className="text-[10px] font-black uppercase text-gray-400 block mb-1">
                              {hasTranscript ? 'User Note' : 'Message'}
                            </span>
                            <p className="text-xs text-gray-800 whitespace-pre-line leading-relaxed">{notePart}</p>
                          </div>
                        )}

                        {chatLines.length > 0 && (
                          <div className="space-y-2">
                            <span className="text-[10px] font-black uppercase tracking-wider text-gray-500 block">
                              AI Support Chat History
                            </span>
                            {chatLines.map((line, idx) => {
                              const isAi = /^AI:/i.test(line);
                              const colonIdx = line.indexOf(':');
                              const senderLabel = colonIdx > -1 ? line.slice(0, colonIdx).trim() : (isAi ? 'AI' : activeTicket.userName);
                              const bodyText = colonIdx > -1 ? line.slice(colonIdx + 1).trim() : line;
                              return (
                                <div key={idx} className={`flex flex-col ${isAi ? 'items-start' : 'items-end'}`}>
                                  <div
                                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                                      isAi
                                        ? 'bg-white border border-gray-200 text-gray-800 rounded-bl-xs shadow-2xs'
                                        : 'bg-[#10151F] text-white rounded-br-xs shadow-xs'
                                    }`}
                                  >
                                    <span className={`text-[9px] font-black uppercase block mb-0.5 ${isAi ? 'text-amber-600' : 'text-[#FFD000]'}`}>
                                      {isAi ? 'V RIDE AI' : senderLabel}
                                    </span>
                                    <p className="whitespace-pre-line">{bodyText}</p>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {attachUrl && (
                          <div className="p-3 rounded-xl bg-white border border-gray-200 space-y-1.5">
                            <span className="text-[10px] font-black uppercase text-gray-400 block">Attachment</span>
                            <img src={attachUrl} alt="Ticket attachment" className="max-h-52 rounded-lg border object-contain" />
                          </div>
                        )}

                        {activeTicket.adminReply && (
                          <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200">
                            <span className="text-[10px] font-black uppercase text-emerald-700 block mb-1">
                              Admin Support Reply
                            </span>
                            <p className="text-xs font-semibold text-emerald-950 whitespace-pre-line">
                              {activeTicket.adminReply}
                            </p>
                          </div>
                        )}
                      </div>

                      {/* Reply & Resolve Form */}
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          const reply = supportReplyDraft.trim();
                          if (!reply) return showToast('Please enter a support reply.');
                          setResolvingTicket(true);
                          const res = await strictApiRequest(`/support/tickets/${activeTicket.id}`, {
                            method: 'PUT',
                            body: JSON.stringify({ status: 'resolved', admin_reply: reply })
                          });
                          setResolvingTicket(false);
                          if (!res?.success) {
                            showToast(res?.message || 'Failed to update ticket');
                            return;
                          }
                          setTickets((p) => p.map((x) => (x.id === activeTicket.id ? { ...x, status: 'resolved', adminReply: reply } : x)));
                          addAudit('Resolved Support Ticket', 'Support', activeTicket.id);
                          showToast(`Ticket #${activeTicket.id} resolved`);
                          setSupportReplyDraft('');
                        }}
                        className="p-3.5 rounded-2xl bg-gray-50 border border-gray-200 space-y-2.5"
                      >
                        <label className="text-[10px] font-black uppercase text-gray-500 block">
                          Admin Reply &amp; Resolution
                        </label>
                        <textarea
                          rows={2}
                          value={supportReplyDraft}
                          onChange={(e) => setSupportReplyDraft(e.target.value)}
                          placeholder="Write your reply to the user..."
                          className="w-full p-2.5 rounded-xl border border-gray-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#FFD000]"
                        />
                        <div className="flex justify-end">
                          <button
                            type="submit"
                            disabled={resolvingTicket}
                            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>{resolvingTicket ? 'Sending...' : 'Reply & Resolve'}</span>
                          </button>
                        </div>
                      </form>
                    </div>
                  );
                }

                return (
                  <>
                    <h2 className="font-black text-sm">Support Ticket Management ({filteredTickets.length})</h2>
                    {filteredTickets.length === 0 ? (
                      <p className="text-xs text-gray-500 py-4 text-center">No support tickets found.</p>
                    ) : (
                      <div className="space-y-2.5">
                        {filteredTickets.map((t) => {
                          const previewText = String(t.message || '').split('--- AI Chat Transcript ---')[0].trim()
                            || `${t.userName} · ${t.category}`;
                          const hasAiChat = String(t.message || '').includes('--- AI Chat Transcript ---');
                          return (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => {
                                setSelectedSupportTicketId(t.id);
                                setSupportReplyDraft(t.adminReply || '');
                              }}
                              className="w-full text-left p-3.5 rounded-xl bg-gray-50 hover:bg-amber-50/40 border border-gray-200 hover:border-[#FFD000] transition cursor-pointer flex items-center justify-between gap-3 text-xs"
                            >
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-black text-gray-900">#{t.id} · {t.subject}</span>
                                  {hasAiChat && (
                                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[9px] font-black uppercase">
                                      AI Chat Attached
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-gray-500 font-semibold">
                                  {t.userName} ({t.userType}) · {t.category}
                                </p>
                                <p className="text-gray-600 line-clamp-1">{previewText}</p>
                                {t.adminReply && (
                                  <p className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg inline-block">
                                    Admin Reply: {t.adminReply}
                                  </p>
                                )}
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${t.status === 'resolved' ? 'bg-emerald-100 text-emerald-700' : 'bg-yellow-100 text-yellow-800'}`}>
                                  {t.status}
                                </span>
                                <ChevronRight className="w-4 h-4 text-gray-400" />
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          )}

          {/* 11B. BANNERS, COUPONS & IN-APP ANNOUNCEMENTS */}
          {activeNav === 'campaigns' && (
            <div className="space-y-5">
              {/* Segregated 3-Tab Switcher */}
              <div className="bg-white p-2 rounded-2xl border border-gray-200 flex flex-wrap items-center gap-2">
                {[
                  { id: 'banners', label: `📢 Banners (${banners.length})` },
                  { id: 'coupons', label: `🎟️ Promo Coupons (${coupons.length})` },
                  { id: 'announcements', label: '🔔 In-App Announcements' }
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setMarketingTab(tab.id)}
                    className={`px-4 py-2 rounded-xl text-xs font-black transition cursor-pointer ${
                      marketingTab === tab.id
                        ? 'bg-[#FFD000] text-black shadow-sm'
                        : 'bg-gray-50 text-gray-600 hover:bg-gray-100'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* TAB 3: In-App Bell Announcements */}
              {marketingTab === 'announcements' && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!broadcastForm.title.trim() || !broadcastForm.message.trim()) return;
                  const payload = { ...broadcastForm, channels: ['in_app'] };
                  const res = await strictApiRequest('/admin/broadcast', {
                    method: 'POST',
                    body: JSON.stringify(payload)
                  });
                  if (!res?.success) {
                    showToast(res?.message || 'Announcement failed');
                    return;
                  }
                  addAudit('Sent In-App Announcement', 'Campaigns', broadcastForm.title);
                  setBroadcastForm({ title: '', message: '', targetRole: 'all', channels: ['in_app'] });
                  showToast('In-app announcement sent to Bell tray!');
                }}
                className="bg-white p-5 rounded-2xl border border-gray-200 space-y-3 text-xs"
              >
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <h2 className="font-black text-sm">In-App Bell Announcements</h2>
                    <p className="text-[11px] text-gray-500 font-medium">
                      Sends an instant alert to the Bell (🔔) notification tray inside the Customer, Rider, or Restaurant app.
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black">
                    In-App Bell Only
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                  <input
                    required
                    placeholder="Title (e.g. Weekend Promo)"
                    value={broadcastForm.title}
                    onChange={(e) => setBroadcastForm((p) => ({ ...p, title: e.target.value }))}
                    className="p-2.5 rounded-xl border font-semibold"
                  />
                  <CustomSelect
                    value={broadcastForm.targetRole}
                    onChange={(val) => setBroadcastForm((p) => ({ ...p, targetRole: val }))}
                    options={[
                      { value: 'all', label: 'All Users & Partners' },
                      { value: 'customer', label: 'Customers Only' },
                      { value: 'rider', label: 'Riders Only' },
                      { value: 'vendor', label: 'Restaurants Only' }
                    ]}
                  />
                  <button type="submit" className="py-2.5 px-4 rounded-xl bg-[#FFD000] text-black font-black cursor-pointer">
                    Send Announcement
                  </button>
                </div>
                <textarea
                  rows={3}
                  required
                  placeholder="Write your in-app announcement message..."
                  value={broadcastForm.message}
                  onChange={(e) => setBroadcastForm((p) => ({ ...p, message: e.target.value }))}
                  className="w-full p-2.5 rounded-xl border font-semibold"
                />
              </form>
              )}

              {/* TAB 1: Promotional Banners */}
              {marketingTab === 'banners' && (
                <div className="bg-white p-5 rounded-2xl border border-gray-200 space-y-4 text-xs">
                  <div className="flex items-center justify-between flex-wrap gap-3">
                    <div>
                      <h3 className="font-black text-base text-gray-900">Promotional Banners ({banners.length})</h3>
                      <p className="text-[11px] text-gray-500 font-medium">
                        Upload photo banners or text alerts for Customer App, Rider App, or Restaurant App.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingBannerId(null);
                        const defaultService = bannerAudienceFilter === 'rider' ? 'rider' : bannerAudienceFilter === 'vendor' ? 'vendor' : 'food';
                        setNewBanner({ title: '', subtitle: '', button_text: 'Order Now', code: '', service: defaultService, image: '' });
                        setShowBannerModal(true);
                      }}
                      className="px-4 py-2.5 rounded-xl bg-[#FFD000] hover:bg-yellow-400 text-black font-black text-xs shadow-xs cursor-pointer"
                    >
                      + Add New Banner
                    </button>
                  </div>

                  {/* Audience Filter Pills */}
                  <div className="flex items-center gap-1.5 flex-wrap pt-1">
                    {[
                      { id: 'all', label: `All (${banners.length})` },
                      { id: 'customer', label: 'Customer App' },
                      { id: 'rider', label: 'Rider App' },
                      { id: 'vendor', label: 'Restaurant App' }
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setBannerAudienceFilter(f.id)}
                        className={`px-3.5 py-1.5 rounded-full text-[11px] font-black transition cursor-pointer ${
                          bannerAudienceFilter === f.id
                            ? 'bg-gray-900 text-[#FFD000]'
                            : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {(() => {
                      const filteredBanners = banners.filter((b) => {
                        const s = String(b.service || '').toLowerCase();
                        if (bannerAudienceFilter === 'all') return true;
                        if (bannerAudienceFilter === 'customer') return ['food', 'ride', 'rides', 'parcel', 'parcels', 'customer', 'all'].includes(s);
                        if (bannerAudienceFilter === 'rider') return s === 'rider' || s === 'partners';
                        if (bannerAudienceFilter === 'vendor') return s === 'vendor' || s === 'partners';
                        return true;
                      });
                      if (filteredBanners.length === 0) {
                        return (
                          <div className="md:col-span-2 p-8 text-center rounded-2xl border border-dashed border-gray-200 text-gray-500 font-semibold">
                            No banners for this app yet. Click <strong>+ Add New Banner</strong> to create one.
                          </div>
                        );
                      }
                      const audienceLabel = (srv) => {
                        if (srv === 'rider') return 'Rider App';
                        if (srv === 'vendor') return 'Restaurant App';
                        if (srv === 'partners') return 'Riders & Restaurants';
                        if (srv === 'ride' || srv === 'rides') return 'Customer · Rides';
                        if (srv === 'parcel' || srv === 'parcels') return 'Customer · Parcel';
                        return 'Customer · Food';
                      };
                      return filteredBanners.map((b) => {
                        const hasPhoto = typeof b.image === 'string' && /^(https?:\/\/|data:image\/|\/)/i.test(b.image.trim());
                        return (
                          <div
                            key={b.id}
                            className={`rounded-2xl border overflow-hidden flex flex-col justify-between bg-white shadow-xs ${
                              b.active !== false ? 'border-gray-200' : 'border-gray-200 opacity-70'
                            }`}
                          >
                            {hasPhoto ? (
                              <div className="relative h-28 bg-gray-100">
                                <img src={b.image} alt={b.title} className="w-full h-full object-cover" />
                                <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-black/75 text-[#FFD000] text-[10px] font-black">
                                  {audienceLabel(b.service)}
                                </span>
                              </div>
                            ) : (
                              <div className="px-3.5 py-2 bg-amber-50 border-b border-amber-100 flex items-center justify-between">
                                <span className="text-[10px] font-black text-amber-900">{audienceLabel(b.service)}</span>
                                <span className="text-[10px] font-bold text-amber-700">Text Only (No Photo)</span>
                              </div>
                            )}
                            <div className="p-3.5 space-y-2 flex-1 flex flex-col justify-between">
                              <div>
                                <div className="flex items-start justify-between gap-2">
                                  <h4 className="font-black text-sm text-gray-900 leading-snug">{b.title}</h4>
                                  {b.code && (
                                    <span className="px-2 py-0.5 rounded-md bg-gray-100 border border-gray-200 text-[10px] font-black shrink-0">
                                      {b.code}
                                    </span>
                                  )}
                                </div>
                                {b.subtitle && (
                                  <p className="text-[11px] text-gray-500 mt-1 line-clamp-2">{b.subtitle}</p>
                                )}
                              </div>
                              <div className="flex items-center justify-between gap-2 pt-2 border-t border-gray-100">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const nextActive = !b.active;
                                    const res = await strictApiRequest(`/admin/banners/${b.id}`, { method: 'PUT', body: JSON.stringify({ active: nextActive }) });
                                    if (!res?.success) return showToast(res?.message || 'Failed to update banner');
                                    setBanners((p) => p.map((x) => (x.id === b.id ? { ...x, active: nextActive } : x)));
                                  }}
                                  className={`px-2.5 py-1 rounded-full text-[10px] font-black cursor-pointer ${
                                    b.active !== false ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-200 text-gray-600'
                                  }`}
                                >
                                  {b.active !== false ? '● Active' : 'Paused'}
                                </button>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingBannerId(b.id);
                                      setNewBanner({
                                        title: b.title || '',
                                        subtitle: b.subtitle || '',
                                        button_text: b.button_text || 'Order Now',
                                        code: b.code || '',
                                        service: b.service || 'food',
                                        image: b.image || ''
                                      });
                                      setShowBannerModal(true);
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                                  >
                                    <Edit3 className="w-3 h-3" /> Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      if (!window.confirm(`Delete banner "${b.title || b.id}"?`)) return;
                                      const res = await strictApiRequest(`/admin/banners/${b.id}`, { method: 'DELETE' });
                                      if (!res?.success) return showToast(res?.message || 'Failed to delete banner');
                                      setBanners((p) => p.filter((x) => x.id !== b.id));
                                      addAudit('Deleted Banner', 'CMS', b.title || b.id);
                                      showToast('Banner deleted');
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                                  >
                                    <Trash2 className="w-3 h-3" /> Delete
                                  </button>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      });
                    })()}
                  </div>
                </div>
              )}

              {/* Banner Create / Edit Popup Modal */}
              {showBannerModal && (
                <div
                  className="fixed inset-0 z-[1100] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
                  onClick={() => setShowBannerModal(false)}
                >
                  <form
                    onClick={(e) => e.stopPropagation()}
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!newBanner.title.trim()) return;
                      const payload = {
                        ...newBanner,
                        title: newBanner.title.trim(),
                        code: (newBanner.code || '').trim().toUpperCase(),
                      };
                      if (editingBannerId) {
                        const res = await strictApiRequest(`/admin/banners/${editingBannerId}`, {
                          method: 'PUT',
                          body: JSON.stringify(payload)
                        });
                        if (!res?.success) {
                          showToast(res?.message || 'Failed to update banner');
                          return;
                        }
                        setBanners((p) => p.map((x) => (x.id === editingBannerId ? (res.data || { ...x, ...payload }) : x)));
                        setEditingBannerId(null);
                        setShowBannerModal(false);
                        addAudit('Updated Banner', 'CMS', res.data?.title || payload.title);
                        showToast('Banner updated!');
                        return;
                      }
                      const res = await strictApiRequest('/admin/banners', {
                        method: 'POST',
                        body: JSON.stringify({ ...payload, active: true })
                      });
                      if (!res?.success) {
                        showToast(res?.message || 'Failed to create banner');
                        return;
                      }
                      if (res.data) setBanners((p) => [res.data, ...p]);
                      setShowBannerModal(false);
                      addAudit('Created Banner', 'CMS', res.data?.title || payload.title);
                      showToast('Banner published!');
                    }}
                    className="bg-white rounded-3xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 space-y-4 shadow-2xl text-xs"
                  >
                    <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                      <h3 className="font-black text-base text-gray-900">
                        {editingBannerId ? 'Edit Banner' : 'Create New Banner'}
                      </h3>
                      <button
                        type="button"
                        onClick={() => setShowBannerModal(false)}
                        className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 font-black text-gray-700 cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[11px] font-black text-gray-700 block">
                        1. Where should this banner show?
                      </label>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                        {[
                          { value: 'food', label: 'Customer · Food' },
                          { value: 'ride', label: 'Customer · Rides' },
                          { value: 'parcel', label: 'Customer · Parcel' },
                          { value: 'rider', label: 'Rider App' },
                          { value: 'vendor', label: 'Restaurant App' },
                          { value: 'partners', label: 'Riders & Restaurants' }
                        ].map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setNewBanner((p) => ({ ...p, service: opt.value }))}
                            className={`px-2.5 py-2 rounded-xl border text-[11px] font-black cursor-pointer transition ${
                              newBanner.service === opt.value
                                ? 'bg-[#10151F] text-[#FFD000] border-[#10151F]'
                                : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[11px] font-black text-gray-700 block">
                        2. Banner Photo <span className="text-gray-400 font-semibold">(Wide 1200×400 px works best)</span>
                      </label>
                      {typeof newBanner.image === 'string' && /^(https?:\/\/|data:image\/|\/)/i.test(newBanner.image.trim()) && (
                        <div className="relative rounded-xl overflow-hidden border border-gray-200">
                          <img src={newBanner.image} alt="Banner preview" className="w-full h-32 object-cover" />
                          <button
                            type="button"
                            onClick={() => setNewBanner((p) => ({ ...p, image: '' }))}
                            className="absolute top-2 right-2 px-2.5 py-1 rounded-lg bg-red-600 text-white font-black text-[10px] cursor-pointer shadow"
                          >
                            Remove Photo
                          </button>
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="px-3.5 py-2 rounded-xl bg-gray-900 hover:bg-black text-[#FFD000] text-[11px] font-black cursor-pointer shrink-0">
                          {bannerUploading ? 'Uploading...' : 'Upload Photo'}
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            disabled={bannerUploading}
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              setBannerUploading(true);
                              try {
                                const uploadRes = await uploadMediaToS3(file, 'banners');
                                const uploadedUrl = typeof uploadRes === 'string'
                                  ? uploadRes
                                  : (uploadRes?.success ? (uploadRes.url || uploadRes.data?.url || uploadRes.fileUrl || '') : '');
                                if (uploadedUrl && /^(https?:\/\/|data:image\/|\/)/i.test(uploadedUrl)) {
                                  setNewBanner((p) => ({ ...p, image: uploadedUrl }));
                                  showToast('Banner photo uploaded!');
                                } else {
                                  const reader = new FileReader();
                                  reader.onload = () => {
                                    setNewBanner((p) => ({ ...p, image: String(reader.result || '') }));
                                    showToast('Banner photo attached!');
                                  };
                                  reader.readAsDataURL(file);
                                }
                              } finally {
                                setBannerUploading(false);
                                e.target.value = '';
                              }
                            }}
                          />
                        </label>
                        <input
                          type="text"
                          placeholder="Or paste photo link (https://...)"
                          value={newBanner.image || ''}
                          onChange={(e) => setNewBanner((p) => ({ ...p, image: e.target.value }))}
                          className="flex-1 min-w-[160px] p-2 rounded-xl border font-semibold"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="text-[11px] font-black text-gray-700 block">
                        3. Heading &amp; Short Message
                      </label>
                      <input
                        required
                        placeholder="Banner Heading (e.g. Weekend Bonus ₹150)"
                        value={newBanner.title}
                        onChange={(e) => setNewBanner((p) => ({ ...p, title: e.target.value }))}
                        className="w-full p-2.5 rounded-xl border font-semibold"
                      />
                      <input
                        placeholder="Short Message (optional)"
                        value={newBanner.subtitle}
                        onChange={(e) => setNewBanner((p) => ({ ...p, subtitle: e.target.value }))}
                        className="w-full p-2.5 rounded-xl border font-semibold"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[11px] font-black text-gray-700 block">
                        4. Promo Code <span className="text-gray-400 font-semibold">(Optional)</span>
                      </label>
                      <input
                        placeholder="e.g. VRIDE20"
                        value={newBanner.code}
                        onChange={(e) => setNewBanner((p) => ({ ...p, code: e.target.value }))}
                        className="w-full p-2.5 rounded-xl border uppercase font-semibold"
                      />
                    </div>

                    <div className="flex gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setShowBannerModal(false)}
                        className="px-4 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-black cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={bannerUploading}
                        className="flex-1 py-2.5 rounded-xl bg-[#FFD000] hover:bg-yellow-400 text-black font-black cursor-pointer"
                      >
                        {editingBannerId ? 'Save Changes' : 'Publish Banner'}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* TAB 2: Promo Coupons + Vendor Approvals */}
              {marketingTab === 'coupons' && (
                <div className="space-y-5">
                <div className="bg-white p-5 rounded-2xl border border-gray-200 space-y-4 text-xs">
                  <div className="flex items-center justify-between flex-wrap gap-3">
                    <div>
                      <h3 className="font-black text-base text-gray-900">Promo Coupons ({coupons.length})</h3>
                      <p className="text-[11px] text-gray-500 font-medium">
                        Coupons created here show in Customer Rewards &amp; work at checkout.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCouponId(null);
                        setNewCoupon({ code: '', title: '', discount_type: 'percent', discount_value: 20, min_order: 199, max_discount: 100 });
                        setShowCouponModal(true);
                      }}
                      className="px-4 py-2.5 rounded-xl bg-[#FFD000] hover:bg-yellow-400 text-black font-black text-xs shadow-xs cursor-pointer"
                    >
                      + Add New Coupon
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {coupons.length === 0 ? (
                      <div className="md:col-span-2 p-8 text-center rounded-2xl border border-dashed border-gray-200 text-gray-500 font-semibold">
                        No promo coupons yet. Click <strong>+ Add New Coupon</strong> to create one.
                      </div>
                    ) : coupons.map((c) => (
                      <div key={c.id} className="p-3.5 rounded-2xl border border-gray-200 bg-gray-50/70 flex flex-col justify-between gap-2.5">
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="px-2.5 py-0.5 rounded-lg bg-[#10151F] text-[#FFD000] font-black text-xs">{c.code}</span>
                            <button
                              type="button"
                              onClick={async () => {
                                const nextActive = !c.active;
                                const res = await strictApiRequest(`/admin/coupons/${c.id}`, { method: 'PUT', body: JSON.stringify({ active: nextActive }) });
                                if (!res?.success) return showToast(res?.message || 'Failed to update coupon');
                                setCoupons((p) => p.map((x) => (x.id === c.id ? { ...x, active: nextActive } : x)));
                              }}
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-black cursor-pointer ${c.active !== false ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-200 text-gray-600'}`}
                            >
                              {c.active !== false ? '● Active' : 'Paused'}
                            </button>
                          </div>
                          <p className="font-bold text-gray-900 mt-1.5">{c.title}</p>
                          <p className="text-[11px] text-gray-500">
                            {c.discount_type === 'flat' ? `Flat ₹${c.discount_value} OFF` : `${c.discount_value}% OFF (up to ₹${c.max_discount || 100})`} · Min Order ₹{c.min_order || 0}
                          </p>
                        </div>
                        <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-gray-200/70">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCouponId(c.id);
                              setNewCoupon({
                                code: c.code || '',
                                title: c.title || '',
                                discount_type: c.discount_type || 'percent',
                                discount_value: Number(c.discount_value ?? 0),
                                min_order: Number(c.min_order ?? 0),
                                max_discount: Number(c.max_discount ?? 100)
                              });
                              setShowCouponModal(true);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" /> Edit
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              if (!window.confirm(`Delete coupon "${c.code}"?`)) return;
                              const res = await strictApiRequest(`/admin/coupons/${c.id}`, { method: 'DELETE' });
                              if (!res?.success) return showToast(res?.message || 'Failed to delete coupon');
                              setCoupons((p) => p.filter((x) => x.id !== c.id));
                              addAudit('Deleted Coupon', 'CMS', c.code || c.id);
                              showToast('Coupon deleted');
                            }}
                            className="px-2.5 py-1 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" /> Delete
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Coupon Create / Edit Popup Modal */}
                {showCouponModal && (
                  <div
                    className="fixed inset-0 z-[1100] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
                    onClick={() => setShowCouponModal(false)}
                  >
                    <form
                      onClick={(e) => e.stopPropagation()}
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!newCoupon.code.trim()) return;
                        if (newCoupon.discount_type === 'percent' && (Number(newCoupon.discount_value) <= 0 || Number(newCoupon.discount_value) > 100)) {
                          showToast('Percentage discount must be between 1% and 100%.');
                          return;
                        }
                        const payload = {
                          ...newCoupon,
                          code: newCoupon.code.trim().toUpperCase(),
                        };
                        if (editingCouponId) {
                          const res = await strictApiRequest(`/admin/coupons/${editingCouponId}`, {
                            method: 'PUT',
                            body: JSON.stringify(payload)
                          });
                          if (!res?.success) {
                            showToast(res?.message || 'Failed to update coupon');
                            return;
                          }
                          setCoupons((p) => p.map((x) => (x.id === editingCouponId ? (res.data || { ...x, ...payload }) : x)));
                          setEditingCouponId(null);
                          setShowCouponModal(false);
                          addAudit('Updated Coupon', 'CMS', res.data?.code || payload.code);
                          showToast('Coupon updated!');
                          return;
                        }
                        const res = await strictApiRequest('/admin/coupons', {
                          method: 'POST',
                          body: JSON.stringify({ ...payload, active: true })
                        });
                        if (!res?.success) {
                          showToast(res?.message || 'Failed to create coupon');
                          return;
                        }
                        if (res.data) setCoupons((p) => [res.data, ...p]);
                        setShowCouponModal(false);
                        addAudit('Created Coupon', 'CMS', res.data?.code || payload.code);
                        showToast('Coupon created!');
                      }}
                      className="bg-white rounded-3xl max-w-md w-full p-5 space-y-3.5 shadow-2xl text-xs"
                    >
                      <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                        <h3 className="font-black text-base text-gray-900">
                          {editingCouponId ? 'Edit Coupon' : 'Create New Coupon'}
                        </h3>
                        <button
                          type="button"
                          onClick={() => setShowCouponModal(false)}
                          className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 font-black text-gray-700 cursor-pointer"
                        >
                          ✕
                        </button>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-black text-gray-700 block">1. Coupon Code (what customer types)</label>
                        <input required placeholder="e.g. VRIDE20" value={newCoupon.code} onChange={(e) => setNewCoupon((p) => ({ ...p, code: e.target.value }))} className="w-full p-2.5 rounded-xl border uppercase font-semibold" />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-black text-gray-700 block">2. Offer Description</label>
                        <input required placeholder="e.g. 20% OFF on Food Orders" value={newCoupon.title} onChange={(e) => setNewCoupon((p) => ({ ...p, title: e.target.value }))} className="w-full p-2.5 rounded-xl border font-semibold" />
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="space-y-1">
                          <label className="text-[11px] font-black text-gray-700 block">3. Discount Type</label>
                          <select value={newCoupon.discount_type} onChange={(e) => setNewCoupon((p) => ({ ...p, discount_type: e.target.value }))} className="w-full p-2.5 rounded-xl border bg-white font-semibold">
                            <option value="percent">Percent (%)</option>
                            <option value="flat">Flat Amount (₹)</option>
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-black text-gray-700 block">
                            {newCoupon.discount_type === 'flat' ? 'Amount (₹)' : 'Percent (%)'}
                          </label>
                          <input type="number" min="0" value={newCoupon.discount_value} onChange={(e) => setNewCoupon((p) => ({ ...p, discount_value: Math.max(0, Number(e.target.value)) }))} className="w-full p-2.5 rounded-xl border font-semibold" />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-black text-gray-700 block">4. Minimum Order (₹)</label>
                          <input type="number" min="0" value={newCoupon.min_order} onChange={(e) => setNewCoupon((p) => ({ ...p, min_order: Math.max(0, Number(e.target.value)) }))} className="w-full p-2.5 rounded-xl border font-semibold" />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-black text-gray-700 block">Max Discount Cap (₹)</label>
                          <input type="number" min="0" value={newCoupon.max_discount} onChange={(e) => setNewCoupon((p) => ({ ...p, max_discount: Math.max(0, Number(e.target.value)) }))} className="w-full p-2.5 rounded-xl border font-semibold" />
                        </div>
                      </div>
                      <div className="flex gap-2 pt-2">
                        <button type="button" onClick={() => setShowCouponModal(false)} className="px-4 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-black cursor-pointer">
                          Cancel
                        </button>
                        <button type="submit" className="flex-1 py-2.5 rounded-xl bg-[#FFD000] hover:bg-yellow-400 text-black font-black cursor-pointer">
                          {editingCouponId ? 'Save Changes' : 'Create Coupon'}
                        </button>
                      </div>
                    </form>
                  </div>
                )}

              {/* Vendor Offer & Coupon Approvals */}
              <div className="bg-white p-5 rounded-2xl border border-gray-200 space-y-3 text-xs">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <h3 className="font-black text-sm text-gray-900">Vendor Offer & Coupon Approvals</h3>
                    <p className="text-[11px] text-gray-500 font-medium">High-value vendor promotions (&gt;30% or &gt;₹150) require Admin approval before going live</p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-[11px] font-black">
                    {[...(vendorPromos.offers || []), ...(vendorPromos.coupons || [])].filter((p) => p.approval_status === 'pending_approval').length} Pending
                  </span>
                </div>

                {(() => {
                  const combined = [
                    ...(vendorPromos.offers || []).map((o) => ({ ...o, promoType: 'offer' })),
                    ...(vendorPromos.coupons || []).map((c) => ({ ...c, promoType: 'coupon' }))
                  ].sort((a, b) => {
                    const aPend = a.approval_status === 'pending_approval' ? 0 : 1;
                    const bPend = b.approval_status === 'pending_approval' ? 0 : 1;
                    return aPend - bPend;
                  });
                  if (combined.length === 0) {
                    return <p className="text-xs text-gray-400 py-4 text-center font-semibold">No vendor offers or coupons submitted yet.</p>;
                  }
                  const handlePromoDecision = async (item, status) => {
                    const res = await strictApiRequest(`/admin/vendor-promos/${item.promoType}/${item.id}/decide`, {
                      method: 'PUT',
                      body: JSON.stringify({ status })
                    });
                    if (!res?.success) {
                      showToast(res?.message || 'Failed to update promo status');
                      return;
                    }
                    setVendorPromos((prev) => ({
                      offers: item.promoType === 'offer'
                        ? (prev.offers || []).map((x) => (x.id === item.id ? { ...x, approval_status: status, active: status === 'approved' } : x))
                        : prev.offers,
                      coupons: item.promoType === 'coupon'
                        ? (prev.coupons || []).map((x) => (x.id === item.id ? { ...x, approval_status: status, active: status === 'approved' } : x))
                        : prev.coupons
                    }));
                    addAudit(`${status} Vendor ${item.promoType}`, 'Campaigns', item.code || item.title);
                    showToast(`Vendor ${item.promoType} ${status}!`);
                  };
                  return (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {combined.map((item) => {
                        const dType = item.discount_type || 'percent';
                        const dVal = Number(item.discount_value ?? item.discount_percent ?? 0);
                        const approval = item.approval_status || 'approved';
                        return (
                          <div
                            key={`${item.promoType}-${item.id}`}
                            className={`p-3.5 rounded-xl border space-y-2 ${approval === 'pending_approval' ? 'bg-amber-50/40 border-amber-200' : 'bg-gray-50 border-gray-200'}`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-black uppercase ${item.promoType === 'coupon' ? 'bg-amber-100 text-amber-800' : 'bg-blue-100 text-blue-800'}`}>
                                    {item.promoType}
                                  </span>
                                  {item.code && <span className="font-black text-gray-900">{item.code}</span>}
                                  <span className="font-bold text-gray-800 truncate">{item.title}</span>
                                </div>
                                <p className="text-[11px] text-gray-600 font-semibold mt-0.5">
                                  {item.restaurant_name || item.restaurant_id} · {dType === 'flat' ? `Flat ₹${dVal} OFF` : `${dVal}% OFF`}
                                  {Number(item.max_discount || 0) > 0 && dType === 'percent' ? ` (Max ₹${item.max_discount})` : ''}
                                  {` · Min ₹${Number(item.min_order || 0)}`}
                                </p>
                                <p className="text-[10px] text-gray-400 font-medium">
                                  Scope: {item.scope === 'all' || !item.scope ? 'Storewide' : `${item.scope} (${item.target_name || item.target_id})`}
                                  {item.start_date ? ` · Start: ${item.start_date}` : ''}
                                  {item.valid_until ? ` · Till: ${item.valid_until}` : ''}
                                  {item.promoType === 'coupon' && Number(item.usage_limit || 0) > 0 ? ` · Limit: ${item.used_count || 0}/${item.usage_limit}` : ''}
                                </p>
                              </div>
                              <span className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-black ${
                                approval === 'pending_approval'
                                  ? 'bg-amber-100 text-amber-800'
                                  : approval === 'rejected'
                                    ? 'bg-red-100 text-red-700'
                                    : 'bg-emerald-100 text-emerald-700'
                              }`}>
                                {approval === 'pending_approval' ? 'Pending' : approval === 'rejected' ? 'Rejected' : 'Approved'}
                              </span>
                            </div>

                            {approval === 'pending_approval' && (
                              <div className="flex items-center justify-end gap-2 pt-2 border-t border-amber-200/60">
                                <button
                                  type="button"
                                  onClick={() => handlePromoDecision(item, 'rejected')}
                                  className="px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 font-bold text-[11px] cursor-pointer"
                                >
                                  Reject
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handlePromoDecision(item, 'approved')}
                                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] cursor-pointer"
                                >
                                  Approve &amp; Go Live
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
                </div>
              )}
            </div>
          )}

          {/* 12. ADMIN & ROLES */}
          {activeNav === 'admin_roles' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await strictApiRequest('/admin/accounts', { method: 'POST', body: JSON.stringify(newAdmin) });
                  if (!res?.success) {
                    showToast(res?.message || 'Failed to create admin account');
                    return;
                  }
                  const created = res.data || { id: 'ADM_' + Date.now(), ...newAdmin, active: true };
                  setAdminAccounts((p) => [created, ...p]);
                  setNewAdmin({ name: '', email: '', role: 'Support Admin', city: 'All Cities' });
                  addAudit('Created Admin Account', 'Admin & Roles', created.email);
                  showToast('Admin account created!');
                }}
                className="bg-white p-5 rounded-2xl border border-gray-200 space-y-3"
              >
                <h2 className="font-black text-sm">Create Support / Operations Admin</h2>
                <input required placeholder="Full Name" value={newAdmin.name} onChange={(e) => setNewAdmin((p) => ({ ...p, name: e.target.value }))} className="w-full p-2.5 rounded-xl border text-xs" />
                <input required type="email" placeholder="Email" value={newAdmin.email} onChange={(e) => setNewAdmin((p) => ({ ...p, email: e.target.value }))} className="w-full p-2.5 rounded-xl border text-xs" />
                <CustomSelect
                  value={newAdmin.role}
                  onChange={(val) => setNewAdmin((p) => ({ ...p, role: val }))}
                  options={['Support Admin', 'Operations Admin', 'Finance Admin', 'Restaurant Admin', 'Rider Admin']}
                />
                <CustomSelect
                  value={newAdmin.city}
                  onChange={(val) => setNewAdmin((p) => ({ ...p, city: val }))}
                  options={['All Cities', 'Hyderabad', 'Vijayawada', 'Guntur']}
                />
                <button type="submit" className="w-full py-2.5 rounded-xl bg-[#FFD000] text-black font-black text-xs">+ Create Admin</button>
              </form>

              <div className="bg-white p-5 rounded-2xl border border-gray-200 space-y-2.5">
                <h3 className="font-black text-sm">Authorized Admin Accounts</h3>
                {adminAccounts.map((a) => (
                  <div key={a.id} className="p-3 rounded-xl bg-gray-50 border flex justify-between items-center text-xs">
                    <div>
                      <span className="font-black block">{a.name} ({a.role})</span>
                      <span className="text-gray-500">{a.email} · {a.city}</span>
                    </div>
                    {a.role !== 'Super Admin' && a.role !== 'super_admin' && (
                      <button
                        onClick={() => {
                          setActionError('');
                          setActionDialog({
                            mode: 'confirm',
                            title: 'Revoke Admin Access',
                            message: `Revoke administrator access for ${a.name} (${a.email})?`,
                            confirmText: 'Revoke Access',
                            danger: true,
                            onConfirm: async () => {
                              const res = await strictApiRequest(`/admin/accounts/${a.id}`, { method: 'DELETE' });
                              if (!res?.success) {
                                showToast(res?.message || 'Failed to revoke admin account');
                                return false;
                              }
                              setAdminAccounts((p) => p.filter((x) => x.id !== a.id));
                              addAudit('Revoked Admin Account', 'Admin & Roles', a.email);
                              showToast(`Revoked ${a.name}`);
                              return true;
                            }
                          });
                        }}
                        className="text-red-600 font-bold"
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 13. SETTINGS & PRICING RULES */}
          {activeNav === 'settings' && (() => {
            return (
              <div className="space-y-5">
                {/* Header & Quick Summary Bar */}
                <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-yellow-50 border border-yellow-200 text-amber-800 flex items-center justify-center shrink-0">
                      <Settings className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="font-black text-sm text-gray-900">Platform &amp; Pricing Settings</h2>
                      <p className="text-[11px] text-gray-500">Configure platform commissions, base fares, and service fare rules.</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="px-3 py-1 rounded-full bg-gray-100 text-gray-800 font-bold">
                      Food Platform Fee: <strong>{settings.restaurantCommission}%</strong>
                    </span>
                    <span className="px-3 py-1 rounded-full bg-gray-100 text-gray-800 font-bold">
                      Ride/Parcel Platform Fee: <strong>{settings.riderCommission}%</strong>
                    </span>
                    <span className="px-3 py-1 rounded-full bg-amber-50 text-amber-800 font-bold">
                      {pricingRules.length} Pricing Rules
                    </span>
                  </div>
                </div>

                {/* Top 2-Column Configuration Cards */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  {/* Left: Platform Settings */}
                  <div className="lg:col-span-5 bg-white p-5 rounded-2xl border border-gray-200 shadow-xs flex flex-col justify-between space-y-4">
                    <div className="space-y-4">
                      <div>
                        <h3 className="font-black text-sm text-gray-900">Platform Settings</h3>
                        <p className="text-[11px] text-gray-500">Global commission rates &amp; bike base fare (service zones are managed in Set Boundaries).</p>
                      </div>
                      <div className="grid grid-cols-2 gap-3 text-xs items-end">
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-gray-500 uppercase block">Platform Fee on Food (%)</label>
                          <input
                            type="number"
                            min="0"
                            max="100"
                            value={settings.restaurantCommission}
                            onChange={(e) => setSettings((p) => ({ ...p, restaurantCommission: Math.max(0, Number(e.target.value)) }))}
                            className="w-full p-2.5 rounded-xl border font-bold bg-gray-50/50 focus:bg-white"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-gray-500 uppercase block">Platform Fee on Rides &amp; Parcels (%)</label>
                          <input
                            type="number"
                            min="0"
                            max="100"
                            value={settings.riderCommission}
                            onChange={(e) => setSettings((p) => ({ ...p, riderCommission: Math.max(0, Number(e.target.value)) }))}
                            className="w-full p-2.5 rounded-xl border font-bold bg-gray-50/50 focus:bg-white"
                          />
                        </div>
                        <div className="space-y-1 col-span-2">
                          <label className="text-[10px] font-bold text-gray-500 uppercase block">Bike Base Fare (₹)</label>
                          <input
                            type="number"
                            min="0"
                            value={settings.baseFareBike}
                            onChange={(e) => setSettings((p) => ({ ...p, baseFareBike: Math.max(0, Number(e.target.value)) }))}
                            className="w-full p-2.5 rounded-xl border font-bold bg-gray-50/50 focus:bg-white"
                          />
                        </div>
                        <div className="col-span-2 rounded-xl border border-gray-200 bg-gray-50/70 p-3 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <p className="text-xs font-black text-gray-900">Auto-Surge (Rain, Demand &amp; Peak)</p>
                              <p className="text-[10px] text-gray-500">Automatically applies surge during rain, high demand, or rush hours.</p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setSettings((p) => ({ ...p, autoSurgeEnabled: !p.autoSurgeEnabled }))}
                              className={`px-3 py-1 rounded-full text-[10px] font-black cursor-pointer transition ${
                                settings.autoSurgeEnabled !== false
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-gray-200 text-gray-700'
                              }`}
                            >
                              {settings.autoSurgeEnabled !== false ? 'ON' : 'OFF'}
                            </button>
                          </div>
                          {autoSurgeStatus && (
                            <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                              <span className={`px-2 py-0.5 rounded-full ${autoSurgeStatus.weather?.raining ? 'bg-blue-100 text-blue-800' : 'bg-white text-gray-600 border border-gray-200'}`}>
                                {autoSurgeStatus.weather?.raining ? '🌧 Rain Detected' : '☀ Clear Weather'}
                                {autoSurgeStatus.weather?.tempC != null ? ` (${autoSurgeStatus.weather.tempC}°C)` : ''}
                              </span>
                              <span className={`px-2 py-0.5 rounded-full ${autoSurgeStatus.demand?.highDemand ? 'bg-amber-100 text-amber-800' : 'bg-white text-gray-600 border border-gray-200'}`}>
                                Demand: {autoSurgeStatus.demand?.activeSearching ?? 0} req / {autoSurgeStatus.demand?.onlineRiders ?? 0} riders
                              </span>
                              <span className={`px-2 py-0.5 rounded-full ${autoSurgeStatus.peakHour ? 'bg-purple-100 text-purple-800' : 'bg-white text-gray-600 border border-gray-200'}`}>
                                {autoSurgeStatus.peakHour ? '⏰ Peak Hour' : 'Off-Peak'}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-gray-900 text-[#FFD000]">
                                Auto: ×{Number(autoSurgeStatus.autoMultiplier || 1).toFixed(2)}
                              </span>
                            </div>
                          )}
                          <div className="grid grid-cols-3 gap-2">
                            <div>
                              <label className="text-[9px] font-bold text-gray-500 uppercase block">Rain (×)</label>
                              <input
                                type="number"
                                step="0.05"
                                min="1"
                                value={settings.rainSurgeMultiplier ?? 1.25}
                                onChange={(e) => setSettings((p) => ({ ...p, rainSurgeMultiplier: Math.max(1, Number(e.target.value)) }))}
                                className="w-full p-1.5 rounded-lg border font-bold bg-white text-xs"
                              />
                            </div>
                            <div>
                              <label className="text-[9px] font-bold text-gray-500 uppercase block">Demand (×)</label>
                              <input
                                type="number"
                                step="0.05"
                                min="1"
                                value={settings.demandSurgeMultiplier ?? 1.3}
                                onChange={(e) => setSettings((p) => ({ ...p, demandSurgeMultiplier: Math.max(1, Number(e.target.value)) }))}
                                className="w-full p-1.5 rounded-lg border font-bold bg-white text-xs"
                              />
                            </div>
                            <div>
                              <label className="text-[9px] font-bold text-gray-500 uppercase block">Peak (×)</label>
                              <input
                                type="number"
                                step="0.05"
                                min="1"
                                value={settings.peakSurgeMultiplier ?? 1.15}
                                onChange={(e) => setSettings((p) => ({ ...p, peakSurgeMultiplier: Math.max(1, Number(e.target.value)) }))}
                                className="w-full p-1.5 rounded-lg border font-bold bg-white text-xs"
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Company Payment QR Code (shown to Riders at Drop Pay & Finish) */}
                    <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="text-xs font-black text-gray-900 block">Company Payment QR Code (Rider Drop Collection)</span>
                          <span className="text-[11px] text-gray-500">
                            Upload the UPI QR shown to customers at ride drop-off. If empty, riders see an empty state.
                          </span>
                        </div>
                        {settings.paymentQrUrl && (
                          <button
                            type="button"
                            onClick={() => setSettings((p) => ({ ...p, paymentQrUrl: '' }))}
                            className="px-2.5 py-1 rounded-lg bg-red-50 text-red-600 border border-red-200 text-[10px] font-black shrink-0 cursor-pointer"
                          >
                            Remove QR
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-3">
                        {settings.paymentQrUrl ? (
                          <img
                            src={settings.paymentQrUrl}
                            alt="Company Payment QR"
                            className="w-20 h-20 object-contain rounded-xl border border-gray-200 bg-white p-1 shrink-0"
                          />
                        ) : (
                          <div className="w-20 h-20 rounded-xl border border-dashed border-gray-300 bg-white flex items-center justify-center text-[10px] font-bold text-gray-400 text-center p-1 shrink-0">
                            No QR
                          </div>
                        )}
                        <div className="flex-1 space-y-1.5">
                          <input
                            type="file"
                            accept="image/*"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              showToast('Uploading payment QR...');
                              const uploaded = await uploadMediaToS3(file, 'admin-qr');
                              if (!uploaded?.url) {
                                showToast('Failed to upload QR image');
                                return;
                              }
                              setSettings((p) => ({ ...p, paymentQrUrl: uploaded.url }));
                              showToast('QR uploaded! Click "Save Platform Settings" to apply.');
                            }}
                            className="block w-full text-[11px] text-gray-600 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-[11px] file:font-black file:bg-[#FFD000] file:text-black hover:file:bg-yellow-400 cursor-pointer"
                          />
                          <input
                            type="url"
                            value={settings.paymentQrUrl || ''}
                            onChange={(e) => setSettings((p) => ({ ...p, paymentQrUrl: e.target.value }))}
                            placeholder="Or paste QR image URL..."
                            className="w-full p-1.5 rounded-lg border bg-white text-[11px] font-semibold"
                          />
                        </div>
                      </div>
                    </div>

                    {/* High-Demand Hotspots Editor (shown on Rider App Home) */}
                    <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="text-xs font-black text-gray-900 block">High-Demand Hotspots (Rider App)</span>
                          <span className="text-[11px] text-gray-500">
                            Areas shown on Rider Home screen. Click &quot;Save Platform Settings&quot; after editing.
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setSettings((p) => ({
                              ...p,
                              highDemandAreas: [...(Array.isArray(p.highDemandAreas) ? p.highDemandAreas : []), { name: '', demand: 'High' }]
                            }))
                          }
                          className="px-2.5 py-1 rounded-lg bg-[#FFD000] text-black text-[10px] font-black shrink-0 cursor-pointer"
                        >
                          + Add Area
                        </button>
                      </div>
                      {(!Array.isArray(settings.highDemandAreas) || settings.highDemandAreas.length === 0) ? (
                        <p className="text-[11px] text-gray-500 italic">No hotspots configured yet. Click &quot;+ Add Area&quot; to add your city&apos;s areas.</p>
                      ) : (
                        <div className="space-y-2">
                          {settings.highDemandAreas.map((area, idx) => (
                            <div key={idx} className="flex items-center gap-2">
                              <input
                                type="text"
                                value={area.name || ''}
                                placeholder="Area name (e.g. Nagarkurnool)"
                                onChange={(e) =>
                                  setSettings((p) => ({
                                    ...p,
                                    highDemandAreas: (p.highDemandAreas || []).map((a, i) => (i === idx ? { ...a, name: e.target.value } : a))
                                  }))
                                }
                                className="flex-1 p-1.5 rounded-lg border bg-white text-xs font-semibold"
                              />
                              <select
                                value={area.demand || 'High'}
                                onChange={(e) =>
                                  setSettings((p) => ({
                                    ...p,
                                    highDemandAreas: (p.highDemandAreas || []).map((a, i) => (i === idx ? { ...a, demand: e.target.value } : a))
                                  }))
                                }
                                className="p-1.5 rounded-lg border bg-white text-xs font-bold"
                              >
                                <option value="High">High</option>
                                <option value="Medium">Medium</option>
                                <option value="Low">Low</option>
                              </select>
                              <button
                                type="button"
                                onClick={() =>
                                  setSettings((p) => ({
                                    ...p,
                                    highDemandAreas: (p.highDemandAreas || []).filter((_, i) => i !== idx)
                                  }))
                                }
                                className="px-2 py-1 rounded-lg bg-red-50 text-red-600 text-[11px] font-black cursor-pointer"
                              >
                                ✕
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={async () => {
                        const res = await strictApiRequest('/admin/settings', { method: 'PUT', body: JSON.stringify(settings) });
                        if (!res?.success) return showToast(res?.message || 'Failed to save settings');
                        if (settings.baseFareBike !== undefined) {
                          setPricingRules((prev) =>
                            prev.map((r) => (r.service === 'bike' ? { ...r, base_fare: Number(settings.baseFareBike) } : r))
                          );
                        }
                        const surgeRes = await apiRequest('/admin/auto-surge-status');
                        if (surgeRes?.success && surgeRes.data) setAutoSurgeStatus(surgeRes.data);
                        addAudit('Updated Platform Settings', 'Settings', 'Global');
                        showToast('Platform settings saved! New rates apply to upcoming orders & rides.');
                      }}
                      className="w-full py-2.5 rounded-xl bg-[#FFD000] hover:bg-[#f2c600] text-black font-black text-xs cursor-pointer transition"
                    >
                      Save Platform Settings
                    </button>
                  </div>

                  {/* Right: Add / Edit Pricing Rule */}
                  <div className="lg:col-span-7 bg-white p-5 rounded-2xl border border-gray-200 shadow-xs space-y-4 text-xs">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="font-black text-sm text-gray-900">
                          {editingRuleId ? 'Edit Pricing Rule' : 'Add New Pricing Rule'}
                        </h3>
                        <p className="text-[11px] text-gray-500">Define base fare, per-km rate, and surge multiplier.</p>
                      </div>
                      {editingRuleId && (
                        <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black">
                          Editing Rule
                        </span>
                      )}
                    </div>
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!newPricingRule.name.trim()) return;
                        const payload = { ...newPricingRule, name: newPricingRule.name.trim() };
                        if (editingRuleId) {
                          const res = await strictApiRequest(`/admin/pricing-rules/${editingRuleId}`, {
                            method: 'PUT',
                            body: JSON.stringify(payload)
                          });
                          if (!res?.success) return showToast(res?.message || 'Failed to update pricing rule');
                          setPricingRules((p) => p.map((x) => (x.id === editingRuleId ? (res.data || { ...x, ...payload }) : x)));
                          if (payload.service === 'bike' && payload.base_fare !== undefined) {
                            setSettings((p) => ({ ...p, baseFareBike: Number(payload.base_fare) }));
                          }
                          setEditingRuleId(null);
                          setNewPricingRule({ service: 'bike', name: '', base_fare: 25, per_km_rate: 10, min_fare: 30, surge_multiplier: 1.0, commission_percent: 15 });
                          addAudit('Updated Pricing Rule', 'Settings', payload.name);
                          showToast('Pricing rule updated!');
                          return;
                        }
                        const res = await strictApiRequest('/admin/pricing-rules', {
                          method: 'POST',
                          body: JSON.stringify(payload)
                        });
                        if (!res?.success) return showToast(res?.message || 'Failed to add pricing rule');
                        if (res.data) setPricingRules((p) => [res.data, ...p]);
                        setNewPricingRule({ service: 'bike', name: '', base_fare: 25, per_km_rate: 10, min_fare: 30, surge_multiplier: 1.0, commission_percent: 15 });
                        addAudit('Created Pricing Rule', 'Settings', payload.name);
                        showToast('Pricing rule added!');
                      }}
                      className="grid grid-cols-2 sm:grid-cols-3 gap-3"
                    >
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase block">Service Type</label>
                        <select value={newPricingRule.service} onChange={(e) => setNewPricingRule((p) => ({ ...p, service: e.target.value }))} className="w-full p-2.5 rounded-xl border font-bold bg-white">
                          <option value="bike">Bike Ride</option>
                          <option value="auto">Auto Rickshaw</option>
                          <option value="car">Cab / Car</option>
                          <option value="parcel_small">Parcel Small</option>
                          <option value="parcel_medium">Parcel Medium</option>
                          <option value="parcel_large">Parcel Large</option>
                          <option value="pickdrop">Pick &amp; Drop</option>
                          <option value="food_delivery">Food Delivery</option>
                          <option value="express">Express / Custom</option>
                        </select>
                      </div>
                      <div className="space-y-1 sm:col-span-2">
                        <label className="text-[10px] font-bold text-gray-500 uppercase block">Rule Name</label>
                        <input required placeholder="e.g. Standard Bike, Night Surge" value={newPricingRule.name} onChange={(e) => setNewPricingRule((p) => ({ ...p, name: e.target.value }))} className="w-full p-2.5 rounded-xl border font-semibold" />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase block">Base Fare (₹)</label>
                        <input type="number" min="0" placeholder="e.g. 25" value={newPricingRule.base_fare} onChange={(e) => setNewPricingRule((p) => ({ ...p, base_fare: Math.max(0, Number(e.target.value)) }))} className="w-full p-2.5 rounded-xl border font-bold" />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase block">Per Km Rate (₹)</label>
                        <input type="number" min="0" placeholder="e.g. 10" value={newPricingRule.per_km_rate} onChange={(e) => setNewPricingRule((p) => ({ ...p, per_km_rate: Math.max(0, Number(e.target.value)) }))} className="w-full p-2.5 rounded-xl border font-bold" />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase block">Surge Multiplier (×)</label>
                        <input type="number" min="0.5" step="0.1" placeholder="e.g. 1.0" value={newPricingRule.surge_multiplier} onChange={(e) => setNewPricingRule((p) => ({ ...p, surge_multiplier: Number(e.target.value) }))} className="w-full p-2.5 rounded-xl border font-bold" />
                      </div>
                      <div className="col-span-2 sm:col-span-3 flex gap-2 pt-1">
                        <button type="submit" className="flex-1 py-2.5 px-4 rounded-xl bg-[#FFD000] hover:bg-[#f2c600] text-black font-black cursor-pointer transition">
                          {editingRuleId ? 'Save Rule Changes' : '+ Add Pricing Rule'}
                        </button>
                        {editingRuleId && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingRuleId(null);
                              setNewPricingRule({ service: 'bike', name: '', base_fare: 25, per_km_rate: 10, min_fare: 30, surge_multiplier: 1.0, commission_percent: 15 });
                            }}
                            className="px-4 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-black cursor-pointer"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </form>
                  </div>
                </div>

                {/* Pricing Rules Table */}
                <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
                  <div className="p-4 border-b flex items-center justify-between">
                    <div>
                      <h3 className="font-black text-sm text-gray-900">Active Pricing Rules ({pricingRules.length})</h3>
                      <p className="text-[11px] text-gray-500">Manage base fares, per-kilometer rates, and live surge multipliers.</p>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-gray-50 border-b text-[10px] uppercase text-gray-500 font-black">
                        <tr>
                          <th className="py-2.5 px-4">Service</th>
                          <th className="py-2.5 px-4">Rule Name</th>
                          <th className="py-2.5 px-4">Base Fare</th>
                          <th className="py-2.5 px-4">Per Km</th>
                          <th className="py-2.5 px-4">Surge</th>
                          <th className="py-2.5 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {pricingRules.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="p-6 text-center text-gray-500 font-semibold">
                              No pricing rules configured yet.
                            </td>
                          </tr>
                        ) : (
                          pricingRules.map((rule) => {
                            const surgeVal = Number(rule.surge_multiplier || 1);
                            return (
                              <tr key={rule.id} className={`hover:bg-gray-50/80 ${editingRuleId === rule.id ? 'bg-amber-50/70' : ''}`}>
                                <td className="py-3 px-4">
                                  <span className="px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-800 text-[10px] font-black uppercase">
                                    {rule.service}
                                  </span>
                                </td>
                                <td className="py-3 px-4 font-black text-gray-900">{rule.name}</td>
                                <td className="py-3 px-4 font-bold text-gray-700">₹{Number(rule.base_fare || 0).toFixed(2)}</td>
                                <td className="py-3 px-4 font-bold text-gray-700">₹{Number(rule.per_km_rate || 0).toFixed(2)}</td>
                                <td className="py-3 px-4">
                                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${surgeVal > 1 ? 'bg-amber-100 text-amber-800' : 'bg-emerald-50 text-emerald-700'}`}>
                                    ×{surgeVal.toFixed(2)}
                                  </span>
                                </td>
                                <td className="py-3 px-4">
                                  <div className="flex items-center justify-end gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setActionInput(String(rule.surge_multiplier || 1));
                                        setActionError('');
                                        setActionDialog({
                                          mode: 'input',
                                          inputType: 'number',
                                          title: `Update Surge · ${rule.name}`,
                                          label: 'Surge Multiplier (e.g. 1.0, 1.5, 2.0)',
                                          placeholder: '1.0',
                                          confirmText: 'Save Surge',
                                          onConfirm: async (val) => {
                                            const nextSurge = Number(val);
                                            if (!Number.isFinite(nextSurge) || nextSurge <= 0) {
                                              setActionError('Enter a valid surge multiplier greater than 0.');
                                              return false;
                                            }
                                            const res = await strictApiRequest(`/admin/pricing-rules/${rule.id}`, {
                                              method: 'PUT',
                                              body: JSON.stringify({ surge_multiplier: nextSurge })
                                            });
                                            if (!res?.success) {
                                              showToast(res?.message || 'Failed to update rule');
                                              return false;
                                            }
                                            setPricingRules((p) => p.map((x) => (x.id === rule.id ? { ...x, surge_multiplier: nextSurge } : x)));
                                            showToast(`Updated ${rule.name} surge to ×${nextSurge}`);
                                            return true;
                                          }
                                        });
                                      }}
                                      className="px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold text-[11px] cursor-pointer"
                                    >
                                      Surge
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingRuleId(rule.id);
                                        setNewPricingRule({
                                          service: rule.service || 'bike',
                                          name: rule.name || '',
                                          base_fare: Number(rule.base_fare ?? 0),
                                          per_km_rate: Number(rule.per_km_rate ?? 0),
                                          min_fare: Number(rule.min_fare ?? 0),
                                          surge_multiplier: Number(rule.surge_multiplier ?? 1),
                                          commission_percent: Number(rule.commission_percent ?? 15)
                                        });
                                      }}
                                      className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg cursor-pointer"
                                      title="Edit rule"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        if (!window.confirm(`Delete pricing rule "${rule.name || rule.service}"?`)) return;
                                        const res = await strictApiRequest(`/admin/pricing-rules/${rule.id}`, { method: 'DELETE' });
                                        if (!res?.success) return showToast(res?.message || 'Failed to delete rule');
                                        if (editingRuleId === rule.id) {
                                          setEditingRuleId(null);
                                          setNewPricingRule({ service: 'bike', name: '', base_fare: 25, per_km_rate: 10, min_fare: 30, surge_multiplier: 1.0, commission_percent: 15 });
                                        }
                                        setPricingRules((p) => p.filter((x) => x.id !== rule.id));
                                        addAudit('Deleted Pricing Rule', 'Settings', rule.name || rule.service);
                                        showToast('Pricing rule deleted');
                                      }}
                                      className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                                      title="Delete rule"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* 14. AUDIT LOGS */}
          {activeNav === 'audit' && (
            <div className="bg-white rounded-2xl border border-gray-200 p-5 space-y-2.5">
              <h2 className="font-black text-sm">System Audit Logs (Immutable)</h2>
              {filteredAuditLogs.length === 0 ? (
                <p className="text-xs text-gray-500 py-4 text-center">No audit log entries recorded yet.</p>
              ) : filteredAuditLogs.map((l) => (
                <div key={l.id} className="p-3 rounded-xl bg-gray-50 border flex justify-between text-xs">
                  <div>
                    <span className="font-black">{l.action}</span> · <span className="text-gray-600">{l.module} ({l.record})</span>
                    <span className="block text-[10px] text-gray-400">By {l.admin}</span>
                  </div>
                  <span className="text-[11px] text-gray-500">{l.time}</span>
                </div>
              ))}
            </div>
          )}

        </main>
      </div>

      {/* ADD MODAL FOR RESTAURANT / RIDER */}
      {modal.open && (
        <div className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (modal.type === 'restaurant') {
                const res = await strictApiRequest('/admin/restaurants', {
                  method: 'POST',
                  body: JSON.stringify({
                    name: modal.data.name,
                    owner: modal.data.owner,
                    area: modal.data.area,
                    city: modal.data.city,
                    cuisine: modal.data.cuisine,
                    status: 'pending'
                  })
                });
                if (!res?.success) {
                  showToast(res?.message || 'Failed to add restaurant');
                  return;
                }
                const created = normalizeRestaurant(res.data || { id: 'rest_' + Date.now(), ...modal.data, status: 'pending' });
                setRestaurants((p) => [created, ...p]);
                addAudit('Added Restaurant', 'Restaurants', created.name);
              } else if (modal.type === 'rider') {
                const res = await strictApiRequest('/admin/partners', {
                  method: 'POST',
                  body: JSON.stringify({
                    name: modal.data.name,
                    city: modal.data.city,
                    phone: modal.data.phone,
                    vehicle_type: modal.data.vehicle,
                    vehicle_number: modal.data.vehicleNo,
                    status: 'pending',
                    is_online: false
                  })
                });
                if (!res?.success) {
                  showToast(res?.message || 'Failed to add rider');
                  return;
                }
                const created = normalizeRider(res.data || { id: 'ptn_' + Date.now(), ...modal.data, status: 'pending' });
                setRiders((p) => [created, ...p]);
                addAudit('Added Rider', 'Riders', created.name);
              }
              setModal({ open: false, type: '', data: {} });
              showToast('Saved to database!');
            }}
            className="bg-white rounded-3xl max-w-sm w-full p-5 space-y-3"
          >
            <div className="flex justify-between items-center pb-2 border-b">
              <h3 className="font-black text-sm uppercase">Add {modal.type}</h3>
              <button type="button" onClick={() => setModal({ open: false, type: '', data: {} })}><X className="w-4 h-4" /></button>
            </div>
            {Object.keys(modal.data).map((k) => {
              const label = k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
              if (k === 'city') {
                return (
                  <div key={k} className="space-y-1">
                    <label className="text-[10px] font-bold uppercase text-gray-500 block">{label}</label>
                    <select
                      value={modal.data[k]}
                      onChange={(e) => setModal((p) => ({ ...p, data: { ...p.data, [k]: e.target.value } }))}
                      className="w-full p-2.5 rounded-xl border text-xs font-semibold bg-white"
                    >
                      {Array.from(
                        new Set([
                          ...String(settings.cities || 'Hyderabad, Vijayawada, Guntur')
                            .split(',')
                            .map((c) => c.trim())
                            .filter(Boolean),
                          ...FALLBACK_INDIA_CATALOG.flatMap((st) => st.cities.map((c) => c.city))
                        ])
                      ).map((city) => (
                        <option key={city} value={city}>{city}</option>
                      ))}
                    </select>
                  </div>
                );
              }
              if (k === 'vehicle') {
                return (
                  <div key={k} className="space-y-1">
                    <label className="text-[10px] font-bold uppercase text-gray-500 block">Vehicle Type</label>
                    <select
                      value={modal.data[k]}
                      onChange={(e) => setModal((p) => ({ ...p, data: { ...p.data, [k]: e.target.value } }))}
                      className="w-full p-2.5 rounded-xl border text-xs font-semibold bg-white"
                    >
                      <option value="bike">Bike</option>
                      <option value="auto">Auto</option>
                      <option value="car">Cab / Car</option>
                    </select>
                  </div>
                );
              }
              return (
                <div key={k} className="space-y-1">
                  <label className="text-[10px] font-bold uppercase text-gray-500 block">{label}</label>
                  <input
                    required
                    type={k === 'phone' ? 'tel' : 'text'}
                    placeholder={`Enter ${label}`}
                    value={modal.data[k]}
                    onChange={(e) => setModal((p) => ({ ...p, data: { ...p.data, [k]: e.target.value } }))}
                    className="w-full p-2.5 rounded-xl border text-xs font-semibold"
                  />
                </div>
              );
            })}
            <button type="submit" className="w-full py-3 rounded-xl bg-[#FFD000] text-black font-black text-xs">Save</button>
          </form>
        </div>
      )}

      {/* IN-APP ACTION / CONFIRM / RIDER-SELECT MODAL */}
      {actionDialog && (
        <div className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-5 space-y-3 shadow-2xl">
            <div className="flex justify-between items-center pb-2 border-b">
              <h3 className="font-black text-sm text-gray-900">{actionDialog.title}</h3>
              <button type="button" onClick={() => setActionDialog(null)}><X className="w-4 h-4 text-gray-500" /></button>
            </div>
            {actionDialog.message && (
              <p className="text-xs text-gray-600 font-medium">{actionDialog.message}</p>
            )}
            {actionDialog.mode === 'input' && (
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold uppercase text-gray-500 block">{actionDialog.label}</label>
                <input
                  type={actionDialog.inputType || 'text'}
                  step={actionDialog.inputType === 'number' ? '0.1' : undefined}
                  value={actionInput}
                  onChange={(e) => { setActionInput(e.target.value); setActionError(''); }}
                  placeholder={actionDialog.placeholder}
                  autoFocus
                  className="w-full p-2.5 rounded-xl border border-gray-200 text-xs font-semibold focus:outline-none focus:border-[#FFD000]"
                />
              </div>
            )}
            {actionDialog.mode === 'select_rider' && (
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold uppercase text-gray-500 block">{actionDialog.label}</label>
                <select
                  value={actionInput}
                  onChange={(e) => setActionInput(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-gray-200 text-xs font-bold bg-white"
                >
                  {riders.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.id}) · {r.vehicle} · {r.online ? 'ONLINE' : 'OFFLINE'}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {actionError && <p className="text-[11px] font-bold text-red-600">{actionError}</p>}
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setActionDialog(null)}
                className="flex-1 py-2.5 rounded-xl bg-gray-100 text-gray-700 font-bold text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const ok = await actionDialog.onConfirm(actionInput);
                  if (ok) setActionDialog(null);
                }}
                className={`flex-1 py-2.5 rounded-xl font-black text-xs ${actionDialog.danger ? 'bg-red-600 text-white' : 'bg-[#FFD000] text-black'
                  }`}
              >
                {actionDialog.confirmText || 'Confirm'}
              </button>
            </div>
          </div>

        </div>
      )}
    </div>
  );
};

export default AdminDashboard;
