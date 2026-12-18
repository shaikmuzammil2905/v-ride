import React, { useState, useEffect, useRef } from 'react';
import {
  Home, ClipboardList, UtensilsCrossed, Wallet, User,
  ChevronRight, Plus, Search, Phone, MessageSquare, ArrowLeft,
  Camera, Edit3, Trash2, BarChart3, Settings, Users, Tag, Star,
  HelpCircle, Download, Clock, PauseCircle, CheckCircle2, X,
  Building2, CreditCard, FileText, ShieldCheck, Store
} from 'lucide-react';
import PartnerHeader from '../common/PartnerHeader';
import {
  VendorStaffView,
  VendorOffersView,
  VendorReviewsView,
  VendorSupportView
} from './VendorSubViews';
import { apiRequest, strictApiRequest, uploadMediaToS3, detectCurrentGpsWithAddress } from '../../services/api';
import { getSocket, joinSocketRoom } from '../../services/socket';
import { useApp } from '../../context/AppContext';

export const VendorPanel = ({ onLogout }) => {
  const { authUser } = useApp();
  const resolvedRestaurantId = authUser?.restaurant_id || authUser?.restaurantId || authUser?.id || 'rest_paradise';
  const [activeTab, setActiveTab] = useState('home'); // 'home' | 'orders' | 'menu' | 'wallet' | 'profile'
  const [subPage, setSubPage] = useState(null); // null | 'order_detail' | 'item_form' | 'reports' | 'settings' | 'bank' | 'staff' | 'offers' | 'reviews' | 'support'
  const subPageRef = useRef(subPage);
  subPageRef.current = subPage;
  const [savingLocation, setSavingLocation] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [period, setPeriod] = useState('Today');
  const [commissionRate, setCommissionRate] = useState(0.15);
  const [toast, setToast] = useState('');
  const [showOrderChatModal, setShowOrderChatModal] = useState(false);
  const [showOrderCallModal, setShowOrderCallModal] = useState(false);
  const [orderChatMessages, setOrderChatMessages] = useState([]);
  const [orderChatInput, setOrderChatInput] = useState('');
  const [incomingCallAlert, setIncomingCallAlert] = useState(null);
  const [selectedWalletTx, setSelectedWalletTx] = useState(null);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  // Real-time Socket.io listener for new food orders & status updates
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;
    joinSocketRoom({ role: 'vendor', restaurantId: resolvedRestaurantId });

    const onNewOrder = (order) => {
      if (!order?.id) return;
      if (order.restaurant_id && order.restaurant_id !== resolvedRestaurantId) return;
      const formatted = {
        id: order.id,
        status: order.status === 'placed' ? 'new' : (order.status || 'new'),
        timeAgo: 'Just now',
        placedAt: new Date().toLocaleString('en-IN'),
        createdAtMs: order.created_at ? new Date(order.created_at).getTime() : Date.now(),
        customerName: order.user_name || 'Customer',
        customerPhone: order.user_phone || '+919876543210',
        address: order.delivery_address || 'Hyderabad',
        distance: '4.0 km',
        items: Array.isArray(order.items) ? order.items : [],
        total: Number(order.total || order.subtotal || 0),
        subtotal: Number(order.subtotal || order.total || 0),
        deliveryFee: Number(order.delivery_fee ?? 40),
        paymentMethod: order.payment_method || 'UPI',
        packaging: Number(order.packaging || 0),
        commissionRate
      };
      setOrders((prev) => (prev.some((o) => o.id === formatted.id) ? prev : [formatted, ...prev]));
      showToast(`New Order #${formatted.id} received!`);
    };

    const onRideChat = (msg) => {
      if (!msg?.jobId) return;
      setOrderChatMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      if (msg.senderRole !== 'vendor') {
        showToast(`💬 ${msg.senderName || 'Message'} (#${msg.jobId}): ${msg.text}`);
      }
    };

    const onCallAlert = (alert) => {
      if (!alert?.jobId || alert.callerRole === 'vendor') return;
      setIncomingCallAlert(alert);
      showToast(`📞 Incoming call from ${alert.callerName || 'Customer/Rider'}`);
    };

    socket.on('order:new', onNewOrder);
    socket.on('ride:chat', onRideChat);
    socket.on('ride:call_alert', onCallAlert);
    return () => {
      socket.off('order:new', onNewOrder);
      socket.off('ride:chat', onRideChat);
      socket.off('ride:call_alert', onCallAlert);
    };
  }, [resolvedRestaurantId]);

  const [restaurant, setRestaurant] = useState({
    id: resolvedRestaurantId,
    name: authUser?.name || 'Paradise Biryani',
    address: 'Miyapur, Hyderabad',
    code: 'RST1024',
    isOpen: true,
    pauseOrders: false,
    operatingHours: '10:00 AM – 11:00 PM',
    prepTime: '20 Minutes',
    rating: 4.6,
    reviewsCount: 0,
    walletBalance: 0,
    bankDetails: {}
  });

  const [notifications, setNotifications] = useState([]);

  // Orders
  const [orderTab, setOrderTab] = useState('new'); // 'new' | 'preparing' | 'ready' | 'completed'
  const [orderSearch, setOrderSearch] = useState('');
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [orders, setOrders] = useState([]);

  // Menu Management matching image copy 35.png
  const [menuTab, setMenuTab] = useState('items'); // 'items' | 'categories'
  const [menuSearch, setMenuSearch] = useState('');
  const [menuItems, setMenuItems] = useState([
    { id: 'm1', name: 'Chicken Biryani', category: 'Biryani', price: 249, offerPrice: 229, isVeg: false, available: true, description: 'Aromatic basmati rice with tender chicken and Hyderabadi spices.', image: '/images/food-biryani.jpg' },
    { id: 'm2', name: 'Mutton Biryani', category: 'Biryani', price: 349, offerPrice: 319, isVeg: false, available: true, description: 'Slow-cooked mutton dum biryani.', image: 'https://images.unsplash.com/photo-1633945274405-b6c8069047b0?w=300&auto=format&fit=crop&q=80' },
    { id: 'm3', name: 'Paneer Biryani', category: 'Biryani', price: 229, offerPrice: 199, isVeg: true, available: true, description: 'Soft paneer cubes layered with saffron rice.', image: 'https://images.unsplash.com/photo-1589302168068-964664d93dc0?w=300&auto=format&fit=crop&q=80' },
    { id: 'm4', name: 'Veg Fried Rice', category: 'Chinese', price: 179, offerPrice: 159, isVeg: true, available: true, description: 'Wok-tossed basmati rice with crisp veggies.', image: 'https://images.unsplash.com/photo-1603133872878-684f208fb84b?w=300&auto=format&fit=crop&q=80' },
    { id: 'm5', name: 'Chicken 65', category: 'Starters', price: 199, offerPrice: 179, isVeg: false, available: true, description: 'Crispy spicy South Indian fried chicken.', image: 'https://images.unsplash.com/photo-1610057099443-fde8c4d50f91?w=300&auto=format&fit=crop&q=80' }
  ]);
  const [categories, setCategories] = useState([
    { id: 'c1', name: 'Biryani', enabled: true },
    { id: 'c2', name: 'Starters', enabled: true },
    { id: 'c3', name: 'Chinese', enabled: true }
  ]);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [addingCategory, setAddingCategory] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Staff, Offers, Reviews
  const [staffList, setStaffList] = useState([
    { id: 'st1', name: 'Vikram Rao', role: 'Kitchen Manager', active: true },
    { id: 'st2', name: 'Sandeep K', role: 'Order Dispatcher', active: true }
  ]);
  const [offersList, setOffersList] = useState([
    { id: 'of1', title: '20% OFF on Biryani Combos', minOrder: 299, active: true }
  ]);
  const [reviewsList, setReviewsList] = useState([
    { id: 'rv1', customer: 'Kavya R.', rating: 5, comment: 'Hot dum biryani delivered quickly!', reply: 'Thank you for ordering!' }
  ]);

  // Wallet Withdraw, Banking & Rejection Modal
  const [showWithdraw, setShowWithdraw] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawing, setWithdrawing] = useState(false);
  const [payoutsList, setPayoutsList] = useState([]);
  const [transactionsList, setTransactionsList] = useState([]);
  const [txFilter, setTxFilter] = useState('all'); // 'all' | 'credit' | 'debit'
  const [walletActivityTab, setWalletActivityTab] = useState('transactions'); // 'transactions' | 'payouts'
  const [walletPeriod, setWalletPeriod] = useState('Today'); // 'Today' | 'This Week' | 'This Month' | 'All Time'
  const [bankForm, setBankForm] = useState({
    accountHolder: '',
    bankName: '',
    accountNumber: '',
    ifsc: '',
    upiId: '',
    preferredMethod: 'Bank Transfer'
  });
  const [savingBank, setSavingBank] = useState(false);
  const [savedBanks, setSavedBanks] = useState([]);
  const [showBankForm, setShowBankForm] = useState(false);
  const showBankFormRef = React.useRef(false);
  useEffect(() => {
    showBankFormRef.current = showBankForm;
  }, [showBankForm]);
  const [editingBankIdx, setEditingBankIdx] = useState(null);
  const [rejectingOrderId, setRejectingOrderId] = useState(null);
  const [rejectReason, setRejectReason] = useState('Item unavailable');
  const [customRejectReason, setCustomRejectReason] = useState('');

  useEffect(() => {
    const syncDashboard = () => {
      apiRequest(`/vendor/${resolvedRestaurantId}/dashboard`).then((res) => {
        if (res?.success && res.data) {
          if (res.data.commissionRate !== undefined) {
            setCommissionRate(Number(res.data.commissionRate));
          }
          if (res.data.restaurant) {
            setRestaurant((prev) => ({
              ...prev,
              ...res.data.restaurant,
              address: subPageRef.current === 'settings' ? prev.address : res.data.restaurant.address,
              id: resolvedRestaurantId
            }));
            const bd = res.data.restaurant.bankDetails || {};
            const listFromBd = Array.isArray(bd.accounts)
              ? bd.accounts
              : bd.accountNumber || bd.bankName || bd.upiId
                ? [{
                    id: bd.id || 'bnk_primary',
                    accountHolder: bd.accountHolder || res.data.restaurant.name || '',
                    bankName: bd.bankName || '',
                    accountNumber: bd.accountNumber || '',
                    ifsc: bd.ifsc || '',
                    upiId: bd.upiId || '',
                    preferredMethod: bd.preferredMethod || 'Bank Transfer',
                    isPrimary: true
                  }]
                : [];
            setSavedBanks(listFromBd);
            if (!showBankFormRef.current) {
              const primary = listFromBd.find((a) => a.isPrimary) || listFromBd[0] || bd;
              setBankForm((prev) => ({
                accountHolder: primary.accountHolder || prev.accountHolder || res.data.restaurant.name || '',
                bankName: primary.bankName || prev.bankName || '',
                accountNumber: primary.accountNumber || prev.accountNumber || '',
                ifsc: primary.ifsc || prev.ifsc || '',
                upiId: primary.upiId || prev.upiId || '',
                preferredMethod: primary.preferredMethod || prev.preferredMethod || 'Bank Transfer'
              }));
            }
          }
          if (Array.isArray(res.data.orders)) {
            const rate = Number(res.data.commissionRate ?? commissionRate);
            setOrders(
              res.data.orders.map((o) => ({
                id: o.id,
                status: o.status === 'placed' ? 'new' : o.status,
                timeAgo: o.created_at ? new Date(o.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : 'Live',
                placedAt: o.created_at ? new Date(o.created_at).toLocaleString('en-IN') : 'Today',
                createdAtMs: o.created_at ? new Date(o.created_at).getTime() : Date.now(),
                customerName: o.user_name || 'Customer',
                customerPhone: o.user_phone || '+919876543210',
                address: o.delivery_address || 'Hyderabad',
                distance: '4.0 km',
                items: Array.isArray(o.items) ? o.items : [],
                total: Number(o.total || o.subtotal || 0),
                subtotal: Number(o.subtotal || o.total || 0),
                deliveryFee: Number(o.delivery_fee ?? 40),
                paymentMethod: o.payment_method || 'UPI',
                partnerName: o.partner_name || '',
                partnerPhone: o.partner_phone || '',
                packaging: Number(o.packaging || 0),
                commissionRate: rate
              }))
            );
          }
          if (Array.isArray(res.data.menuItems)) {
            setMenuItems(
              res.data.menuItems.map((m) => ({
                id: m.id,
                name: m.name,
                category: m.category || 'Recommended',
                price: Number(m.price),
                offerPrice: m.original_price && Number(m.original_price) > Number(m.price) ? Number(m.original_price) : '',
                isVeg: m.is_veg !== false,
                available: m.is_available !== false,
                description: m.description || '',
                image: m.image || '/images/food-biryani.jpg'
              }))
            );
          }
          if (Array.isArray(res.data.categories) && res.data.categories.length > 0) {
            setCategories(
              res.data.categories.map((c) => ({
                id: c.id,
                name: c.name,
                enabled: c.active !== false
              }))
            );
          }
          if (Array.isArray(res.data.staff)) setStaffList(res.data.staff);
          if (Array.isArray(res.data.offers)) setOffersList(res.data.offers);
          if (Array.isArray(res.data.reviews)) setReviewsList(res.data.reviews);
          if (Array.isArray(res.data.payouts)) setPayoutsList(res.data.payouts);
          if (Array.isArray(res.data.transactions)) setTransactionsList(res.data.transactions);
        }
      });
    };
    syncDashboard();
    const timer = setInterval(syncDashboard, 15000);
    return () => clearInterval(timer);
  }, [resolvedRestaurantId]);

  const handleToggleOpen = async () => {
    const nextOpen = !restaurant.isOpen;
    const res = await apiRequest(`/vendor/${restaurant.id}/settings`, {
      method: 'PUT',
      body: JSON.stringify({ isOpen: nextOpen })
    });
    if (res && !res.success) {
      showToast(res.message || 'Failed to update restaurant status');
      return;
    }
    setRestaurant((prev) => ({ ...prev, isOpen: nextOpen }));
    showToast(nextOpen ? 'Restaurant is now OPEN' : 'Restaurant set to OFFLINE');
  };

  const executeOrderTransition = async (orderId, nextStatus, reason = '') => {
    const res = await apiRequest(`/vendor/orders/${orderId}/transition`, {
      method: 'PUT',
      body: JSON.stringify({ status: nextStatus, reason })
    });
    if (res && !res.success) {
      showToast(res.message || 'Failed to update order status');
      return;
    }
    setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, status: nextStatus, rejectionReason: reason } : o)));
    if (selectedOrder?.id === orderId) {
      setSelectedOrder((prev) => ({ ...prev, status: nextStatus, rejectionReason: reason }));
    }
    showToast(`Order #${orderId} marked ${nextStatus.toUpperCase()}`);
  };

  const handleOrderTransition = async (orderId, nextStatus) => {
    if (nextStatus === 'rejected') {
      setRejectingOrderId(orderId);
      setRejectReason('Item unavailable');
      setCustomRejectReason('');
      return;
    }
    await executeOrderTransition(orderId, nextStatus);
  };

  const handleSaveMenuItem = async (e) => {
    e.preventDefault();
    if (!editingItem?.name?.trim() || Number(editingItem.price) <= 0) {
      showToast('Enter a valid item name and price');
      return;
    }
    const isNew = !editingItem.id;
    const apiPayload = {
      restaurant_id: restaurant.id,
      name: editingItem.name.trim(),
      description: editingItem.description || '',
      price: Number(editingItem.price),
      original_price: Number(editingItem.offerPrice || editingItem.price),
      is_veg: Boolean(editingItem.isVeg),
      category: editingItem.category || 'Recommended',
      image: editingItem.image || '',
      is_available: Boolean(editingItem.available)
    };
    const res = isNew
      ? await apiRequest('/admin/menu-items', { method: 'POST', body: JSON.stringify(apiPayload) })
      : await apiRequest(`/admin/menu-items/${editingItem.id}`, { method: 'PUT', body: JSON.stringify(apiPayload) });

    if (res && !res.success) {
      showToast(res.message || 'Failed to save menu item');
      return;
    }

    const row = res?.data;
    const saved = {
      id: row?.id || editingItem.id || 'm_' + Date.now(),
      name: row?.name || apiPayload.name,
      category: row?.category || apiPayload.category,
      price: Number(row?.price ?? apiPayload.price),
      offerPrice: Number(row?.original_price ?? apiPayload.original_price),
      isVeg: row ? row.is_veg !== false : apiPayload.is_veg,
      available: row ? row.is_available !== false : apiPayload.is_available,
      description: row?.description ?? apiPayload.description,
      image: row?.image || apiPayload.image
    };
    if (isNew) {
      setMenuItems((prev) => [saved, ...prev]);
    } else {
      setMenuItems((prev) => prev.map((m) => (m.id === saved.id ? saved : m)));
    }
    setSubPage(null);
    setEditingItem(null);
    showToast(isNew ? 'Menu item added!' : 'Menu item updated!');
  };

  const handleExportCsv = (reportName) => {
    const rows = [
      ['Order ID', 'Date', 'Customer', 'Status', 'Gross (INR)', 'Platform Fee (INR)', 'Net Earnings (INR)'],
      ...orders.map((o) => {
        const { gross, commission, net } = orderTotals(o);
        return [o.id, o.placedAt || 'Recent', o.customerName, o.status, gross, commission, net];
      })
    ];
    const csv = rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${reportName.toLowerCase().replace(/\s+/g, '_')}.csv`;
    a.click();
    showToast(`Downloaded ${reportName} CSV`);
  };

  const navTabs = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'orders', label: 'Orders', icon: ClipboardList },
    { id: 'menu', label: 'Menu', icon: UtensilsCrossed },
    { id: 'wallet', label: 'Wallet', icon: Wallet },
    { id: 'profile', label: 'Profile', icon: User }
  ];

  const orderTotals = (ord) => {
    const itemTotal = (ord.items || []).reduce((s, i) => s + Number(i.price || 0) * Number(i.qty ?? i.quantity ?? 1), 0);
    const deliveryFee = Number(ord.deliveryFee ?? 0);
    const customerTotal = Number(ord.total || ord.subtotal || itemTotal);
    const gross = ord.total ? Math.max(0, Number(ord.total) - deliveryFee) : Number(ord.subtotal || itemTotal);
    const rate = Number(ord.commissionRate ?? commissionRate ?? 0.15);
    const commission = Math.round(gross * rate);
    const net = Math.max(0, gross - commission);
    return { itemTotal, deliveryFee, customerTotal, gross, rate, commission, net };
  };

  const mapOrderToTab = (status) => {
    const s = String(status || 'new').toLowerCase();
    if (s === 'new' || s === 'placed') return 'new';
    if (s === 'accepted' || s === 'preparing') return 'preparing';
    if (s === 'ready' || s === 'accepted_by_rider' || s === 'picked_up' || s === 'arriving') return 'ready';
    if (s === 'delivered' || s === 'completed') return 'completed';
    if (s === 'cancelled' || s === 'rejected') return 'cancelled';
    return s;
  };

  const activeNonRejectedOrders = orders.filter((o) =>
    ['delivered', 'completed'].includes(String(o.status || '').toLowerCase())
  );
  const nowDate = new Date();
  const startOfTodayMs = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate()).getTime();
  const isWithinPeriod = (ord, targetPeriod) => {
    if (!ord.createdAtMs) return true;
    if (targetPeriod === 'Today') return ord.createdAtMs >= startOfTodayMs;
    if (targetPeriod === 'This Week') return ord.createdAtMs >= startOfTodayMs - 6 * 86400000;
    return ord.createdAtMs >= startOfTodayMs - 29 * 86400000;
  };
  const periodOrders = activeNonRejectedOrders.filter((o) => isWithinPeriod(o, period));
  const periodRevenue = periodOrders.reduce((s, o) => s + orderTotals(o).gross, 0);
  const periodCommission = periodOrders.reduce((s, o) => s + orderTotals(o).commission, 0);
  const periodNetRevenue = periodOrders.reduce((s, o) => s + orderTotals(o).net, 0);
  const todayOrdersList = activeNonRejectedOrders.filter((o) => isWithinPeriod(o, 'Today'));
  const todayRevenue = todayOrdersList.reduce((s, o) => s + orderTotals(o).gross, 0);
  const todayNetRevenue = todayOrdersList.reduce((s, o) => s + orderTotals(o).net, 0);
  const weekRevenue = activeNonRejectedOrders
    .filter((o) => isWithinPeriod(o, 'This Week'))
    .reduce((s, o) => s + orderTotals(o).gross, 0);
  const weekNetRevenue = activeNonRejectedOrders
    .filter((o) => isWithinPeriod(o, 'This Week'))
    .reduce((s, o) => s + orderTotals(o).net, 0);
  const monthRevenue = activeNonRejectedOrders
    .filter((o) => isWithinPeriod(o, 'This Month'))
    .reduce((s, o) => s + orderTotals(o).gross, 0);
  const monthNetRevenue = activeNonRejectedOrders
    .filter((o) => isWithinPeriod(o, 'This Month'))
    .reduce((s, o) => s + orderTotals(o).net, 0);
  const allTimeGross = activeNonRejectedOrders.reduce((s, o) => s + orderTotals(o).gross, 0);
  const allTimeCommission = activeNonRejectedOrders.reduce((s, o) => s + orderTotals(o).commission, 0);
  const allTimeNet = activeNonRejectedOrders.reduce((s, o) => s + orderTotals(o).net, 0);
  const avgOrderValue = activeNonRejectedOrders.length > 0
    ? Math.round(allTimeGross / activeNonRejectedOrders.length)
    : 0;
  const chartSlotHeights = [8, 10, 12, 14, 16, 18, 20].map((hr) => {
    const slotRevenue = todayOrdersList.reduce((sum, o) => {
      const h = o.createdAtMs ? new Date(o.createdAtMs).getHours() : 12;
      return h >= hr && h < hr + 2 ? sum + orderTotals(o).gross : sum;
    }, 0);
    return slotRevenue;
  });
  const maxSlotRev = Math.max(1, ...chartSlotHeights);
  const computedReviewRating = reviewsList.length > 0
    ? (reviewsList.reduce((s, r) => s + Number(r.rating || 5), 0) / reviewsList.length).toFixed(1)
    : restaurant.rating;

  return (
    <div className="min-h-screen bg-[#F5F6F8] text-gray-900 flex flex-col select-none">
      {toast && (
        <div className="fixed top-16 right-4 z-50 bg-[#10151F] text-[#FFD000] px-4 py-2.5 rounded-2xl shadow-xl text-xs font-black border border-[#FFD000]/40">
          {toast}
        </div>
      )}

      <PartnerHeader
        roleLabel="RESTAURANT PARTNER"
        userName={`${restaurant.name} · ${restaurant.address}`}
        notifications={notifications}
        onMarkAllRead={() => setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))}
        onToggleMenu={() => setMenuOpen((prev) => !prev)}
        onLogout={onLogout}
        rightSlot={
          <button
            type="button"
            onClick={handleToggleOpen}
            className={`px-2.5 py-1 rounded-full text-[10px] font-black transition ${restaurant.isOpen ? 'bg-emerald-500 text-black' : 'bg-red-500 text-white'
              }`}
          >
            {restaurant.isOpen ? 'OPEN' : 'CLOSED'}
          </button>
        }
      />

      <div className="flex-1 flex flex-col md:flex-row">
        {/* Mobile Slide-Out Menu Drawer */}
        {menuOpen && (
          <div className="fixed inset-0 z-50 flex md:hidden" onClick={() => setMenuOpen(false)}>
            <div className="fixed inset-0 bg-black/50 backdrop-blur-[1px]" />
            <aside
              className="relative z-10 w-64 max-w-[82vw] bg-[#10151F] text-white flex flex-col p-4 space-y-2 shadow-2xl h-full"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between pb-3 border-b border-white/10">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[#FFD000] text-[#10151F] flex items-center justify-center font-black text-base shrink-0">
                    V
                  </div>
                  <div className="min-w-0">
                    <span className="font-black text-sm tracking-wider block leading-none">V RIDE</span>
                    <span className="text-[10px] text-gray-400 font-semibold truncate block">{restaurant.name}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMenuOpen(false)}
                  className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                  aria-label="Close menu"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-1 flex-1 pt-1 overflow-y-auto">
                {navTabs.map((t) => {
                  const Icon = t.icon;
                  const active = activeTab === t.id && !subPage;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setSubPage(null);
                        setActiveTab(t.id);
                        setMenuOpen(false);
                      }}
                      className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-3 transition cursor-pointer ${active ? 'bg-[#FFD000] text-black font-black' : 'text-gray-300 hover:bg-white/10'
                        }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
                <div className="pt-2 mt-2 border-t border-white/10 space-y-1">
                  {[
                    { label: 'Bank & Payout Details', page: 'bank' },
                    { label: 'Reports & Analytics', page: 'reports' },
                    { label: 'Restaurant Settings', page: 'settings' }
                  ].map((item) => (
                    <button
                      key={item.page}
                      type="button"
                      onClick={() => {
                        setActiveTab('profile');
                        setSubPage(item.page);
                        setMenuOpen(false);
                      }}
                      className="w-full px-3.5 py-2 rounded-xl text-xs font-semibold text-gray-300 hover:bg-white/10 text-left cursor-pointer"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
              {onLogout && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onLogout();
                  }}
                  className="w-full py-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-400 font-black text-xs cursor-pointer"
                >
                  Logout
                </button>
              )}
            </aside>
          </div>
        )}

        {/* Desktop Sidebar */}
        <aside className="hidden md:flex md:w-60 bg-[#10151F] text-white flex-col p-4 space-y-1.5 shrink-0">
          {navTabs.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id && !subPage;
            return (
              <button
                key={t.id}
                onClick={() => { setSubPage(null); setActiveTab(t.id); }}
                className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-3 transition ${active ? 'bg-[#FFD000] text-black font-black' : 'text-gray-300 hover:bg-white/10'
                  }`}
              >
                <Icon className="w-4 h-4" />
                <span>{t.label}</span>
              </button>
            );
          })}
          <div className="pt-3 mt-3 border-t border-white/10 space-y-1">
            <button onClick={() => setSubPage('reports')} className="w-full px-3.5 py-2 rounded-xl text-xs font-bold text-gray-300 hover:bg-white/10 flex items-center gap-2.5">
              <BarChart3 className="w-4 h-4 text-[#FFD000]" />
              <span>Reports & Analytics</span>
            </button>
            <button onClick={() => setSubPage('settings')} className="w-full px-3.5 py-2 rounded-xl text-xs font-bold text-gray-300 hover:bg-white/10 flex items-center gap-2.5">
              <Settings className="w-4 h-4 text-[#FFD000]" />
              <span>Restaurant Settings</span>
            </button>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 max-w-4xl w-full mx-auto pb-24 md:pb-8">
          {/* SUBPAGE: ORDER DETAILS */}
          {subPage === 'order_detail' && selectedOrder && (() => {
            const { itemTotal, deliveryFee, customerTotal, gross, rate, commission, net } = orderTotals(selectedOrder);
            return (
              <div className="p-4 space-y-4">
                <button type="button" onClick={() => setSubPage(null)} className="flex items-center gap-1.5 text-xs font-black text-gray-700">
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back to Orders</span>
                </button>

                <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-4 shadow-xs">
                  <div className="flex items-start justify-between">
                    <div>
                      <h2 className="font-black text-base text-gray-900">#{selectedOrder.id}</h2>
                      <p className="text-[11px] text-gray-500">Placed at {selectedOrder.placedAt}</p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-red-50 text-red-700 text-[10px] font-black uppercase">
                      {selectedOrder.status}
                    </span>
                  </div>

                  <div className="p-3 rounded-xl bg-gray-50 border border-gray-200 flex items-center justify-between">
                    <div>
                      <span className="font-black text-xs block">{selectedOrder.customerName}</span>
                      <span className="text-[11px] text-gray-500">{selectedOrder.address} · {selectedOrder.distance}</span>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          getSocket()?.emit('ride:call_alert', {
                            jobId: selectedOrder.id,
                            callerRole: 'vendor',
                            callerName: restaurant.name || 'Restaurant',
                            callerPhone: restaurant.phone || '+91 90001 11222'
                          });
                          setShowOrderCallModal(true);
                        }}
                        className="p-2 rounded-full bg-white border hover:bg-gray-100 cursor-pointer"
                        title="Call Customer"
                      >
                        <Phone className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowOrderChatModal(true)}
                        className="p-2 rounded-full bg-white border hover:bg-gray-100 cursor-pointer"
                        title="Message Customer / Rider"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2 text-xs">
                    <h4 className="font-black text-gray-900">Order Items ({selectedOrder.items.length})</h4>
                    {selectedOrder.items.map((it, i) => {
                      const itemQty = Number(it.qty ?? it.quantity ?? 1);
                      return (
                        <div key={i} className="flex justify-between py-1 border-b border-gray-100">
                          <span className="font-semibold">{it.name} × {itemQty}</span>
                          <span className="font-bold">₹{Number(it.price || 0) * itemQty}</span>
                        </div>
                      );
                    })}
                    <div className="flex justify-between text-gray-600 pt-1">
                      <span>Items Subtotal</span><span>₹{itemTotal.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between text-gray-600">
                      <span>Customer Paid (incl. ₹{deliveryFee} Rider Fee)</span><span>₹{customerTotal.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between text-gray-800 font-bold">
                      <span>Food Share Base (Excl. Rider Fee)</span><span>₹{gross.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between text-red-600">
                      <span>Platform Commission ({Math.round(rate * 100)}%)</span><span>- ₹{commission.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between p-3 rounded-xl bg-yellow-50 font-black text-sm text-gray-900">
                      <span>Net Vendor Payout</span><span>₹{net.toLocaleString('en-IN')}</span>
                    </div>
                    {String(selectedOrder.paymentMethod || '').toUpperCase() === 'CASH' && (
                      <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-bold">
                        💵 Cash on Delivery (₹{gross.toLocaleString('en-IN')}): Rider collects cash from customer and settles with restaurant/platform.
                      </div>
                    )}
                    {selectedOrder.partnerName && (
                      <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-[11px] font-bold flex items-center justify-between">
                        <span>🛵 Delivery Partner: {selectedOrder.partnerName}</span>
                        {selectedOrder.partnerPhone && <span>{selectedOrder.partnerPhone}</span>}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 pt-2">
                    {['new', 'placed'].includes(selectedOrder.status) && (
                      <>
                        <button onClick={() => handleOrderTransition(selectedOrder.id, 'rejected')} className="py-3 rounded-xl bg-red-50 text-red-700 font-black text-xs cursor-pointer">
                          Reject
                        </button>
                        <button onClick={() => handleOrderTransition(selectedOrder.id, 'preparing')} className="py-3 rounded-xl bg-[#FFD000] text-black font-black text-xs cursor-pointer">
                          Accept Order
                        </button>
                      </>
                    )}
                    {['accepted', 'preparing'].includes(selectedOrder.status) && (
                      <button onClick={() => handleOrderTransition(selectedOrder.id, 'ready')} className="col-span-2 py-3 rounded-xl bg-[#FFD000] text-black font-black text-xs cursor-pointer">
                        Mark Ready for Pickup →
                      </button>
                    )}
                    {['ready', 'accepted_by_rider'].includes(selectedOrder.status) && (
                      <button onClick={() => handleOrderTransition(selectedOrder.id, 'picked_up')} className="col-span-2 py-3 rounded-xl bg-black text-[#FFD000] font-black text-xs cursor-pointer">
                        Mark Picked Up by {selectedOrder.partnerName || 'Rider'} →
                      </button>
                    )}
                    {['picked_up', 'arriving'].includes(selectedOrder.status) && (
                      <>
                        <button onClick={() => handleOrderTransition(selectedOrder.id, 'delivered')} className="py-3 rounded-xl bg-emerald-600 text-white font-black text-xs cursor-pointer">
                          Mark Delivered ✓
                        </button>
                        <button onClick={() => setSubPage(null)} className="py-3 rounded-xl bg-gray-100 text-gray-800 font-black text-xs cursor-pointer">
                          Close Order Screen
                        </button>
                      </>
                    )}
                    {['delivered', 'completed', 'rejected', 'cancelled'].includes(selectedOrder.status) && (
                      <button onClick={() => setSubPage(null)} className="col-span-2 py-3 rounded-xl bg-gray-100 text-gray-800 font-black text-xs cursor-pointer">
                        Close Order Screen
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* SUBPAGE: ADD / EDIT MENU ITEM */}
          {subPage === 'item_form' && editingItem && (
            <div className="p-4 space-y-4">
              <button type="button" onClick={() => { setSubPage(null); setEditingItem(null); }} className="flex items-center gap-1.5 text-xs font-black text-gray-700">
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Menu Management</span>
              </button>

              <form onSubmit={handleSaveMenuItem} className="bg-white rounded-2xl border border-gray-200 p-5 space-y-3.5 shadow-xs">
                <h2 className="font-black text-base">{editingItem.id ? 'Edit Item' : 'Add New Item'}</h2>

                <div className="flex items-center gap-4">
                  {editingItem.image ? (
                    <img src={editingItem.image} alt="Item" className="w-24 h-20 rounded-xl object-cover bg-gray-100 border" />
                  ) : (
                    <div className="w-24 h-20 rounded-xl bg-gray-50 border border-dashed border-gray-300 flex flex-col items-center justify-center text-[10px] text-gray-400 font-bold">
                      <Camera className="w-4 h-4 mb-1" />
                      <span>No Photo</span>
                    </div>
                  )}
                  <div className="flex flex-col gap-1.5">
                    <label className="px-3.5 py-2 rounded-xl border border-gray-300 bg-gray-50 text-xs font-bold cursor-pointer flex items-center gap-1.5">
                      <Camera className="w-4 h-4" />
                      <span>{uploadingPhoto ? 'Uploading...' : editingItem.image ? 'Change Photo' : 'Upload Photo'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          setUploadingPhoto(true);
                          const res = await uploadMediaToS3(f, 'menu-items');
                          setUploadingPhoto(false);
                          if (res?.success && res.data?.url) {
                            setEditingItem((p) => ({ ...p, image: res.data.url }));
                            showToast('Menu photo uploaded!');
                          } else {
                            showToast('Photo upload failed');
                          }
                        }}
                      />
                    </label>
                    {editingItem.image && (
                      <button
                        type="button"
                        onClick={() => setEditingItem((p) => ({ ...p, image: '' }))}
                        className="text-[11px] font-bold text-red-600 text-left px-1 cursor-pointer"
                      >
                        Remove Photo
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <label className="text-[10px] font-bold uppercase text-gray-500 block mb-1">Item Name *</label>
                  <input
                    required
                    value={editingItem.name}
                    onChange={(e) => setEditingItem((p) => ({ ...p, name: e.target.value }))}
                    className="w-full p-2.5 rounded-xl border border-gray-200 text-xs font-semibold"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] font-bold uppercase text-gray-500 block mb-1">Category *</label>
                    <select
                      value={editingItem.category}
                      onChange={(e) => setEditingItem((p) => ({ ...p, category: e.target.value }))}
                      className="w-full p-2.5 rounded-xl border border-gray-200 text-xs font-semibold"
                    >
                      {categories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] font-bold uppercase text-gray-500 block mb-1">Dietary</label>
                    <select
                      value={editingItem.isVeg ? 'veg' : 'nonveg'}
                      onChange={(e) => setEditingItem((p) => ({ ...p, isVeg: e.target.value === 'veg' }))}
                      className="w-full p-2.5 rounded-xl border border-gray-200 text-xs font-semibold"
                    >
                      <option value="veg">Veg</option>
                      <option value="nonveg">Non-Veg</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] font-bold uppercase text-gray-500 block mb-1">Price (₹) *</label>
                    <input
                      type="number"
                      required
                      value={editingItem.price}
                      onChange={(e) => setEditingItem((p) => ({ ...p, price: e.target.value }))}
                      className="w-full p-2.5 rounded-xl border border-gray-200 text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold uppercase text-gray-500 block mb-1">Offer Price (₹)</label>
                    <input
                      type="number"
                      value={editingItem.offerPrice}
                      onChange={(e) => setEditingItem((p) => ({ ...p, offerPrice: e.target.value }))}
                      className="w-full p-2.5 rounded-xl border border-gray-200 text-xs font-semibold"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[10px] font-bold uppercase text-gray-500 block mb-1">Description</label>
                  <textarea
                    rows={2}
                    value={editingItem.description}
                    onChange={(e) => setEditingItem((p) => ({ ...p, description: e.target.value }))}
                    className="w-full p-2.5 rounded-xl border border-gray-200 text-xs font-semibold"
                  />
                </div>

                <label className="flex items-center justify-between py-2 text-xs font-bold">
                  <span>Availability</span>
                  <input
                    type="checkbox"
                    checked={editingItem.available}
                    onChange={(e) => setEditingItem((p) => ({ ...p, available: e.target.checked }))}
                    className="w-4 h-4 accent-emerald-600"
                  />
                </label>

                <button type="submit" className="w-full py-3 rounded-2xl bg-[#FFD000] text-black font-black text-xs shadow-md">
                  Save Item
                </button>
              </form>
            </div>
          )}

          {/* SUBPAGE: REPORTS */}
          {subPage === 'reports' && (
            <div className="p-4 space-y-4">
              <button type="button" onClick={() => setSubPage(null)} className="flex items-center gap-1.5 text-xs font-black text-gray-700">
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </button>

              <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-gray-500 block">Today&apos;s Gross Sales</span>
                    <p className="text-2xl font-black text-gray-900">₹{todayRevenue.toLocaleString('en-IN')}</p>
                    <span className="text-[11px] font-bold text-emerald-600">
                      {todayOrdersList.length} Orders Today · Net ₹{todayNetRevenue.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="text-right text-xs">
                    <span className="font-black block">{activeNonRejectedOrders.length} Completed Orders</span>
                    <span className="text-gray-500">₹{avgOrderValue.toLocaleString('en-IN')} Avg. Order Value</span>
                    <span className="text-[10px] text-emerald-700 font-bold block mt-0.5">
                      All-Time Net: ₹{allTimeNet.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-7 gap-2 items-end h-28 pt-2">
                  {chartSlotHeights.map((val, idx) => {
                    const pct = todayRevenue > 0 ? Math.max(8, Math.round((val / maxSlotRev) * 100)) : 8;
                    return (
                      <div key={idx} className="flex flex-col items-center gap-1 h-full justify-end">
                        <div className="w-full bg-emerald-500 rounded-t-md" style={{ height: `${pct}%` }} title={`₹${val}`} />
                        <span className="text-[9px] text-gray-400 font-bold">{8 + idx * 2}</span>
                      </div>
                    );
                  })}
                </div>

                <div className="divide-y divide-gray-100">
                  {['Sales Report', 'Item Wise Report', 'Order Report'].map((rep) => (
                    <button
                      key={rep}
                      type="button"
                      onClick={() => handleExportCsv(rep)}
                      className="w-full py-3 flex items-center justify-between text-xs font-bold hover:text-black"
                    >
                      <span>{rep}</span>
                      <span className="flex items-center gap-1 text-blue-600">
                        <Download className="w-3.5 h-3.5" /> CSV
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* SUBPAGE: SETTINGS / STAFF / OFFERS / REVIEWS / SUPPORT */}
          {subPage && !['order_detail', 'item_form', 'reports'].includes(subPage) && (
            <div className="p-4 space-y-4">
              <button type="button" onClick={() => setSubPage(null)} className="flex items-center gap-1.5 text-xs font-black text-gray-700">
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Profile</span>
              </button>

              {subPage === 'bank' && (() => {
                const primaryBank = savedBanks.find((a) => a.isPrimary) || savedBanks[0] || (bankForm.accountNumber ? bankForm : null);
                const maskedAcc = primaryBank?.accountNumber
                  ? `•••• •••• ${String(primaryBank.accountNumber).slice(-4)}`
                  : 'Not Added';

                const persistBanksList = async (nextAccounts, toastMsg) => {
                  setSavingBank(true);
                  const nextPrimary = nextAccounts.find((a) => a.isPrimary) || nextAccounts[0] || {};
                  const payload = {
                    accountHolder: nextPrimary.accountHolder || '',
                    bankName: nextPrimary.bankName || '',
                    accountNumber: nextPrimary.accountNumber || '',
                    ifsc: nextPrimary.ifsc || '',
                    upiId: nextPrimary.upiId || '',
                    preferredMethod: nextPrimary.preferredMethod || 'Bank Transfer',
                    accounts: nextAccounts
                  };
                  const res = await apiRequest(`/vendor/${restaurant.id}/profile`, {
                    method: 'PUT',
                    body: JSON.stringify({ bankDetails: payload })
                  });
                  setSavingBank(false);
                  if (res && !res.success) {
                    showToast(res.message || 'Failed to save bank details');
                    return false;
                  }
                  setSavedBanks(nextAccounts);
                  setRestaurant((p) => ({ ...p, bankDetails: payload }));
                  if (nextPrimary.accountNumber || nextPrimary.upiId) {
                    setBankForm({
                      accountHolder: nextPrimary.accountHolder || '',
                      bankName: nextPrimary.bankName || '',
                      accountNumber: nextPrimary.accountNumber || '',
                      ifsc: nextPrimary.ifsc || '',
                      upiId: nextPrimary.upiId || '',
                      preferredMethod: nextPrimary.preferredMethod || 'Bank Transfer'
                    });
                  }
                  showToast(toastMsg);
                  return true;
                };

                const isAddingOrEditing = showBankForm || savedBanks.length === 0;

                return (
                  <div className="space-y-4 text-xs">
                    {/* Visual Linked Settlement Card */}
                    <div className="bg-gradient-to-br from-[#10151F] via-[#1B2232] to-[#10151F] text-white rounded-3xl p-5 shadow-lg space-y-4 border border-white/10">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-10 h-10 rounded-2xl bg-[#FFD000] text-black flex items-center justify-center shrink-0">
                            <Building2 className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block truncate">Settlement Account</span>
                            <h2 className="font-black text-sm text-white truncate">{primaryBank?.bankName || 'Link Bank Account'}</h2>
                          </div>
                        </div>
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-black whitespace-nowrap shrink-0 ${primaryBank?.accountNumber ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30' : 'bg-amber-500/20 text-amber-300 border border-amber-400/30'}`}>
                          {primaryBank?.accountNumber ? '✓ Saved' : 'Setup Needed'}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-3 pt-1">
                        <div>
                          <span className="text-[10px] text-gray-400 block">Account Number</span>
                          <span className="font-black text-sm tracking-wider text-[#FFD000]">{maskedAcc}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-gray-400 block">IFSC Code</span>
                          <span className="font-black text-sm tracking-wide text-white">{primaryBank?.ifsc || '—'}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-gray-400 block">Account Holder</span>
                          <span className="font-bold text-white truncate block">{primaryBank?.accountHolder || restaurant.name}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-gray-400 block">UPI / Mode</span>
                          <span className="font-bold text-white truncate block">{primaryBank?.upiId || primaryBank?.preferredMethod || 'Bank Transfer'}</span>
                        </div>
                      </div>
                    </div>

                    {/* Quick Wallet & Instant Withdraw Strip */}
                    <div className="bg-yellow-50 border border-[#FFD000] rounded-2xl p-4 flex items-center justify-between gap-3">
                      <div>
                        <span className="text-[10px] font-bold uppercase text-gray-600 block">Available for Payout</span>
                        <span className="text-xl font-black text-gray-900">₹{Number(restaurant.walletBalance || 0).toLocaleString('en-IN')}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setWithdrawAmount(restaurant.walletBalance > 0 ? String(Math.min(2500, restaurant.walletBalance)) : '');
                          setShowWithdraw(true);
                        }}
                        className="px-4 py-2.5 rounded-xl bg-black text-[#FFD000] font-black text-xs cursor-pointer shrink-0"
                      >
                        Withdraw Now →
                      </button>
                    </div>

                    {/* Saved Bank Accounts List */}
                    {savedBanks.length > 0 && (
                      <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <h3 className="font-black text-sm text-gray-900">Saved Bank Accounts ({savedBanks.length})</h3>
                            <p className="text-[11px] text-gray-500">Your verified settlement accounts.</p>
                          </div>
                          {!isAddingOrEditing && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingBankIdx(null);
                                setBankForm({
                                  accountHolder: '',
                                  bankName: '',
                                  accountNumber: '',
                                  ifsc: '',
                                  upiId: '',
                                  preferredMethod: 'Bank Transfer'
                                });
                                setShowBankForm(true);
                              }}
                              className="px-3 py-1.5 rounded-xl bg-[#FFD000] hover:bg-[#f2c600] text-black font-black text-[11px] cursor-pointer shrink-0"
                            >
                              + Add New Bank
                            </button>
                          )}
                        </div>
                        <div className="space-y-2">
                          {savedBanks.map((acc, idx) => (
                            <div
                              key={acc.id || idx}
                              className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${
                                acc.isPrimary ? 'bg-emerald-50/50 border-emerald-200' : 'bg-gray-50 border-gray-200'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-black text-gray-900 truncate">{acc.bankName || 'UPI Account'}</span>
                                  {acc.isPrimary && (
                                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[9px] font-black whitespace-nowrap">
                                      ✓ Saved · Primary
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-gray-600 truncate mt-0.5">
                                  {acc.accountHolder}
                                  {acc.accountNumber ? ` · •••• ${String(acc.accountNumber).slice(-4)}` : ''}
                                  {acc.ifsc ? ` · ${acc.ifsc}` : ''}
                                </p>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {!acc.isPrimary && (
                                  <button
                                    type="button"
                                    disabled={savingBank}
                                    onClick={() => {
                                      const next = savedBanks.map((x, i) => ({ ...x, isPrimary: i === idx }));
                                      persistBanksList(next, 'Primary settlement bank updated!');
                                    }}
                                    className="px-2 py-1 rounded-lg bg-white border border-gray-200 text-[10px] font-black text-gray-700 hover:border-[#FFD000] cursor-pointer"
                                  >
                                    Set Primary
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingBankIdx(idx);
                                    setBankForm({
                                      accountHolder: acc.accountHolder || '',
                                      bankName: acc.bankName || '',
                                      accountNumber: acc.accountNumber || '',
                                      ifsc: acc.ifsc || '',
                                      upiId: acc.upiId || '',
                                      preferredMethod: acc.preferredMethod || 'Bank Transfer'
                                    });
                                    setShowBankForm(true);
                                  }}
                                  className="p-1.5 rounded-lg bg-white border border-gray-200 text-blue-600 hover:bg-blue-50 cursor-pointer"
                                  title="Edit bank account"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={savingBank}
                                  onClick={async () => {
                                    const remaining = savedBanks.filter((_, i) => i !== idx);
                                    const next = remaining.length > 0 && !remaining.some((x) => x.isPrimary)
                                      ? remaining.map((x, i) => ({ ...x, isPrimary: i === 0 }))
                                      : remaining;
                                    const ok = await persistBanksList(next, 'Bank account deleted');
                                    if (ok && next.length === 0) {
                                      setBankForm({
                                        accountHolder: '',
                                        bankName: '',
                                        accountNumber: '',
                                        ifsc: '',
                                        upiId: '',
                                        preferredMethod: 'Bank Transfer'
                                      });
                                      setEditingBankIdx(null);
                                      setShowBankForm(true);
                                    } else if (ok && editingBankIdx === idx) {
                                      setEditingBankIdx(null);
                                      setShowBankForm(false);
                                    }
                                  }}
                                  className="p-1.5 rounded-lg bg-white border border-gray-200 text-red-600 hover:bg-red-50 cursor-pointer disabled:opacity-50"
                                  title="Delete bank account"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Add / Edit Bank Form (shown only when adding new or editing) */}
                    {isAddingOrEditing && (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          const cleaned = {
                            id: editingBankIdx !== null ? (savedBanks[editingBankIdx]?.id || `bnk_${Date.now()}`) : `bnk_${Date.now()}`,
                            accountHolder: String(bankForm.accountHolder || '').trim(),
                            bankName: String(bankForm.bankName || '').trim(),
                            accountNumber: String(bankForm.accountNumber || '').trim(),
                            ifsc: String(bankForm.ifsc || '').trim().toUpperCase(),
                            upiId: String(bankForm.upiId || '').trim(),
                            preferredMethod: bankForm.preferredMethod || 'Bank Transfer',
                            isPrimary: editingBankIdx !== null ? Boolean(savedBanks[editingBankIdx]?.isPrimary) : true
                          };
                          let nextAccounts;
                          if (editingBankIdx !== null) {
                            nextAccounts = savedBanks.map((x, i) => (i === editingBankIdx ? cleaned : x));
                          } else {
                            nextAccounts = [cleaned, ...savedBanks.map((x) => ({ ...x, isPrimary: false }))];
                          }
                          const ok = await persistBanksList(nextAccounts, editingBankIdx !== null ? 'Bank details updated!' : 'New bank account saved!');
                          if (ok) {
                            setShowBankForm(false);
                            setEditingBankIdx(null);
                          }
                        }}
                        className="bg-white rounded-2xl border border-gray-200 p-4 space-y-4"
                      >
                        <div className="flex items-center justify-between border-b border-gray-100 pb-2.5">
                          <div>
                            <h3 className="font-black text-sm text-gray-900">
                              {editingBankIdx !== null ? 'Edit Bank Account' : 'Add New Bank Account'}
                            </h3>
                            <p className="text-[11px] text-gray-500">Enter your restaurant&apos;s bank details for NEFT/IMPS settlements.</p>
                          </div>
                          {savedBanks.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setShowBankForm(false);
                                setEditingBankIdx(null);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 font-black text-[11px] cursor-pointer"
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold text-gray-500 uppercase block">Account Holder Name *</label>
                            <input
                              required
                              placeholder="e.g. Paradise Food Court Pvt Ltd"
                              value={bankForm.accountHolder}
                              onChange={(e) => setBankForm((p) => ({ ...p, accountHolder: e.target.value }))}
                              className="w-full p-2.5 rounded-xl border border-gray-200 bg-gray-50/50 focus:bg-white font-semibold"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold text-gray-500 uppercase block">Bank Name *</label>
                            <input
                              required
                              placeholder="e.g. HDFC Bank, SBI, ICICI"
                              value={bankForm.bankName}
                              onChange={(e) => setBankForm((p) => ({ ...p, bankName: e.target.value }))}
                              className="w-full p-2.5 rounded-xl border border-gray-200 bg-gray-50/50 focus:bg-white font-semibold"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold text-gray-500 uppercase block">Account Number *</label>
                            <input
                              required
                              placeholder="Enter bank account number"
                              value={bankForm.accountNumber}
                              onChange={(e) => setBankForm((p) => ({ ...p, accountNumber: e.target.value }))}
                              className="w-full p-2.5 rounded-xl border border-gray-200 bg-gray-50/50 focus:bg-white font-bold"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold text-gray-500 uppercase block">IFSC Code *</label>
                            <input
                              required
                              placeholder="e.g. HDFC0001234"
                              value={bankForm.ifsc}
                              onChange={(e) => setBankForm((p) => ({ ...p, ifsc: e.target.value.toUpperCase() }))}
                              className="w-full p-2.5 rounded-xl border border-gray-200 bg-gray-50/50 focus:bg-white font-bold uppercase"
                            />
                          </div>
                        </div>

                        <div className="border-t border-gray-100 pt-3">
                          <h3 className="font-black text-sm text-gray-900 mb-2">UPI &amp; Payout Preference</h3>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="space-y-1">
                              <label className="text-[10px] font-bold text-gray-500 uppercase block">UPI ID (Optional)</label>
                              <input
                                placeholder="e.g. restaurant@okhdfcbank"
                                value={bankForm.upiId}
                                onChange={(e) => setBankForm((p) => ({ ...p, upiId: e.target.value }))}
                                className="w-full p-2.5 rounded-xl border border-gray-200 bg-gray-50/50 focus:bg-white font-semibold"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[10px] font-bold text-gray-500 uppercase block">Preferred Payout Mode</label>
                              <select
                                value={bankForm.preferredMethod}
                                onChange={(e) => setBankForm((p) => ({ ...p, preferredMethod: e.target.value }))}
                                className="w-full p-2.5 rounded-xl border border-gray-200 font-bold bg-white"
                              >
                                <option value="Bank Transfer">Bank Transfer (IMPS / NEFT)</option>
                                <option value="UPI">UPI Instant Settlement</option>
                              </select>
                            </div>
                          </div>
                        </div>

                        <button
                          type="submit"
                          disabled={savingBank}
                          className="w-full py-3 rounded-xl bg-[#FFD000] hover:bg-[#f2c600] text-black font-black text-xs cursor-pointer disabled:opacity-60"
                        >
                          {savingBank ? 'Saving Bank Details...' : editingBankIdx !== null ? 'Save Bank Changes' : 'Save New Bank Account'}
                        </button>
                      </form>
                    )}
                  </div>
                );
              })()}

              {subPage === 'documents' && (
                <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3 text-xs">
                  <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                    <div>
                      <h2 className="font-black text-sm text-gray-900">Business Documents</h2>
                      <p className="text-[11px] text-gray-500">Compliance &amp; food safety records for {restaurant.name}</p>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-black">
                      ✓ Verified Partner
                    </span>
                  </div>
                  {[
                    { title: 'FSSAI Food License', sub: 'Valid Food Safety & Standards Registration', status: 'Verified' },
                    { title: 'GSTIN Registration', sub: 'Tax & Invoicing Compliance', status: 'Verified' },
                    { title: 'PAN & Owner KYC', sub: `Partner ID: ${restaurant.code}`, status: 'Verified' }
                  ].map((doc) => (
                    <div key={doc.title} className="p-3 rounded-xl bg-gray-50 border border-gray-200 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                          <ShieldCheck className="w-4 h-4" />
                        </div>
                        <div>
                          <p className="font-black text-gray-900">{doc.title}</p>
                          <p className="text-[10px] text-gray-500">{doc.sub}</p>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-black shrink-0">
                        ✓ {doc.status}
                      </span>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => setSubPage('support')}
                    className="w-full py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 font-black text-xs cursor-pointer"
                  >
                    Request Document Update via Support
                  </button>
                </div>
              )}

              {subPage === 'settings' && (
                <div className="bg-white rounded-2xl border border-gray-200 divide-y divide-gray-100">
                  <div className="p-4 flex items-center justify-between">
                    <div>
                      <span className="font-black text-xs block">Restaurant Status</span>
                      <span className="text-[11px] text-emerald-600 font-bold">{restaurant.isOpen ? 'Open – Receiving Orders' : 'Closed'}</span>
                    </div>
                    <input type="checkbox" checked={restaurant.isOpen} onChange={handleToggleOpen} className="w-5 h-5 accent-emerald-600" />
                  </div>
                  <div className="p-4 space-y-2">
                    <span className="font-black text-xs block">Restaurant Address & GPS</span>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={restaurant.address}
                        onChange={(e) => setRestaurant((p) => ({ ...p, address: e.target.value }))}
                        placeholder="Enter area, city, state..."
                        className="flex-1 text-[11px] text-gray-700 font-semibold border border-gray-200 rounded-lg px-2.5 py-2"
                      />
                      <button
                        type="button"
                        disabled={savingLocation}
                        onClick={async () => {
                          const cleanAddr = String(restaurant.address || '').trim();
                          if (!cleanAddr) {
                            showToast('Please enter a restaurant address');
                            return;
                          }
                          setSavingLocation(true);
                          try {
                            const targetId = resolvedRestaurantId || restaurant.id;
                            const res = await strictApiRequest(`/vendor/${targetId}/settings`, {
                              method: 'PUT',
                              body: JSON.stringify({ address: cleanAddr })
                            });
                            if (!res?.success) {
                              showToast(res?.message || 'Failed to save address');
                              return;
                            }
                            if (res.data) {
                              setRestaurant((p) => ({
                                ...p,
                                address: res.data.address || cleanAddr,
                                city: res.data.city ?? p.city,
                                area: res.data.area ?? p.area
                              }));
                            }
                            showToast('Restaurant address saved!');
                          } finally {
                            setSavingLocation(false);
                          }
                        }}
                        className="px-3 py-2 rounded-xl bg-gray-900 text-white font-black text-[10px] shrink-0 disabled:opacity-50"
                      >
                        {savingLocation ? 'Saving...' : 'Save'}
                      </button>
                      <button
                        type="button"
                        disabled={savingLocation}
                        onClick={async () => {
                          setSavingLocation(true);
                          try {
                            const gps = await detectCurrentGpsWithAddress();
                            if (!gps?.address || !gps?.lat || !gps?.lng) {
                              showToast(gps?.notice || 'Could not detect GPS location');
                              return;
                            }
                            const targetId = resolvedRestaurantId || restaurant.id;
                            const res = await strictApiRequest(`/vendor/${targetId}/settings`, {
                              method: 'PUT',
                              body: JSON.stringify({
                                address: gps.address,
                                area: gps.area || '',
                                city: gps.city || '',
                                gps: { lat: gps.lat, lng: gps.lng }
                              })
                            });
                            if (!res?.success) {
                              showToast(res?.message || 'Failed to save GPS location');
                              return;
                            }
                            setRestaurant((p) => ({
                              ...p,
                              address: res.data?.address || gps.address,
                              area: res.data?.area || gps.area || p.area,
                              city: res.data?.city || gps.city || p.city,
                              gps: { lat: gps.lat, lng: gps.lng }
                            }));
                            showToast(`GPS Address saved (${gps.city || gps.lat}, ${gps.lng})`);
                          } finally {
                            setSavingLocation(false);
                          }
                        }}
                        className="px-3 py-2 rounded-xl bg-[#FFD000] text-black font-black text-[10px] shrink-0 disabled:opacity-50"
                      >
                        Auto GPS
                      </button>
                    </div>
                  </div>
                  <div className="p-4 flex items-center justify-between gap-3">
                    <div className="flex-1">
                      <span className="font-black text-xs block">Operating Hours</span>
                      <input
                        type="text"
                        value={restaurant.operatingHours}
                        onChange={(e) => setRestaurant((p) => ({ ...p, operatingHours: e.target.value }))}
                        onBlur={async () => {
                          await apiRequest(`/vendor/${restaurant.id}/settings`, { method: 'PUT', body: JSON.stringify({ operatingHours: restaurant.operatingHours }) });
                          showToast('Operating hours saved');
                        }}
                        className="mt-1 w-full text-[11px] text-gray-700 font-semibold border border-gray-200 rounded-lg px-2.5 py-1.5"
                      />
                    </div>
                  </div>
                  <div className="p-4 flex items-center justify-between gap-3">
                    <div className="flex-1">
                      <span className="font-black text-xs block">Preparation Time</span>
                      <select
                        value={restaurant.prepTime}
                        onChange={async (e) => {
                          const prepTime = e.target.value;
                          setRestaurant((p) => ({ ...p, prepTime }));
                          await apiRequest(`/vendor/${restaurant.id}/settings`, { method: 'PUT', body: JSON.stringify({ prepTime }) });
                          showToast(`Prep time set to ${prepTime}`);
                        }}
                        className="mt-1 w-full text-[11px] text-gray-700 font-semibold border border-gray-200 rounded-lg px-2.5 py-1.5 bg-white"
                      >
                        <option value="15 Minutes">15 Minutes</option>
                        <option value="20 Minutes">20 Minutes</option>
                        <option value="25 Minutes">25 Minutes</option>
                        <option value="30 Minutes">30 Minutes</option>
                        <option value="45 Minutes">45 Minutes</option>
                      </select>
                    </div>
                  </div>
                  <div className="p-4 flex items-center justify-between">
                    <div>
                      <span className="font-black text-xs block">Pause Orders</span>
                      <span className="text-[11px] text-gray-500">Temporarily stop receiving orders</span>
                    </div>
                    <input
                      type="checkbox"
                      checked={restaurant.pauseOrders}
                      onChange={async (e) => {
                        const pauseOrders = e.target.checked;
                        await apiRequest(`/vendor/${restaurant.id}/settings`, { method: 'PUT', body: JSON.stringify({ pauseOrders }) });
                        setRestaurant((p) => ({ ...p, pauseOrders }));
                        showToast(pauseOrders ? 'Orders paused' : 'Orders resumed');
                      }}
                      className="w-5 h-5 accent-amber-500"
                    />
                  </div>
                </div>
              )}

              {subPage === 'staff' && (
                <VendorStaffView
                  restaurantId={restaurant.id}
                  staffList={staffList}
                  setStaffList={setStaffList}
                  showToast={showToast}
                />
              )}

              {subPage === 'offers' && (
                <VendorOffersView
                  restaurantId={restaurant.id}
                  offersList={offersList}
                  setOffersList={setOffersList}
                  showToast={showToast}
                />
              )}

              {subPage === 'reviews' && (
                <VendorReviewsView
                  restaurantId={restaurant.id}
                  reviewsList={reviewsList}
                  setReviewsList={setReviewsList}
                  showToast={showToast}
                />
              )}

              {subPage === 'support' && (
                <VendorSupportView
                  restaurant={restaurant}
                  showToast={showToast}
                />
              )}
            </div>
          )}

          {/* TAB 1: HOME DASHBOARD */}
          {!subPage && activeTab === 'home' && (
            <div className="p-4 space-y-4">
              {/* Restaurant Banner Card */}
              <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <img src="/images/food-biryani.jpg" alt="Restaurant" className="w-12 h-12 rounded-xl object-cover" />
                  <div>
                    <h2 className="font-black text-sm text-gray-900">{restaurant.name}</h2>
                    <p className="text-[11px] text-gray-500">📍 {restaurant.address}</p>
                  </div>
                </div>
                <button
                  onClick={handleToggleOpen}
                  className={`px-3 py-1 rounded-full text-xs font-black ${restaurant.isOpen ? 'bg-emerald-500 text-white' : 'bg-red-500 text-white'
                    }`}
                >
                  {restaurant.isOpen ? 'Open' : 'Offline'}
                </button>
              </div>

              {/* Period Tabs */}
              <div className="grid grid-cols-3 gap-2 bg-white p-1.5 rounded-2xl border border-gray-200">
                {['Today', 'This Week', 'This Month'].map((p) => (
                  <button
                    key={p}
                    onClick={() => setPeriod(p)}
                    className={`py-2 rounded-xl text-xs font-black transition ${period === p ? 'bg-[#FFD000] text-black shadow-xs' : 'text-gray-600'
                      }`}
                  >
                    {p}
                  </button>
                ))}
              </div>

              {/* 4 KPI Cards */}
              <div className="grid grid-cols-2 gap-3">
                <div onClick={() => setActiveTab('orders')} className="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs cursor-pointer hover:border-[#FFD000]">
                  <span className="text-xs font-bold text-gray-500 block">🛒 Orders</span>
                  <span className="text-2xl font-black text-gray-900 mt-1 block">{periodOrders.length}</span>
                  <span className="text-[11px] font-bold text-emerald-600">{period}</span>
                </div>
                <div onClick={() => setSubPage('reports')} className="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs cursor-pointer hover:border-[#FFD000]">
                  <span className="text-xs font-bold text-gray-500 block">💰 Revenue (Gross)</span>
                  <span className="text-2xl font-black text-gray-900 mt-1 block">₹{periodRevenue.toLocaleString('en-IN')}</span>
                  <span className="text-[11px] font-bold text-emerald-600">Net ₹{periodNetRevenue.toLocaleString('en-IN')} · {period}</span>
                </div>
                <div onClick={() => setSubPage('reviews')} className="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs cursor-pointer hover:border-[#FFD000]">
                  <span className="text-xs font-bold text-gray-500 block">⭐ Rating</span>
                  <span className="text-2xl font-black text-gray-900 mt-1 block">{computedReviewRating} ★</span>
                  <span className="text-[11px] text-gray-500">({reviewsList.length} reviews)</span>
                </div>
                <div onClick={() => setActiveTab('wallet')} className="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs cursor-pointer hover:border-[#FFD000]">
                  <span className="text-xs font-bold text-gray-500 block">💳 Wallet</span>
                  <span className="text-2xl font-black text-gray-900 mt-1 block">₹{restaurant.walletBalance.toLocaleString('en-IN')}</span>
                  <span className="text-[11px] text-emerald-600 font-bold">Available</span>
                </div>
              </div>

              {/* Today's Sales Line Chart */}
              <div onClick={() => setSubPage('reports')} className="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs space-y-3 cursor-pointer">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-gray-500 block">Today&apos;s Sales</span>
                    <span className="text-xl font-black text-gray-900">₹{todayRevenue.toLocaleString('en-IN')}</span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-gray-400" />
                </div>
                <svg viewBox="0 0 300 80" className="w-full h-24">
                  <polyline
                    fill="none"
                    stroke="#16A34A"
                    strokeWidth="3"
                    points={[10, 55, 100, 150, 200, 245, 290]
                      .map((x, idx) => {
                        const y = todayRevenue > 0 ? Math.round(68 - (chartSlotHeights[idx] / maxSlotRev) * 53) : 68;
                        return `${x},${y}`;
                      })
                      .join(' ')}
                  />
                  {[10, 55, 100, 150, 200, 245, 290].map((x, idx) => {
                    const y = todayRevenue > 0 ? Math.round(68 - (chartSlotHeights[idx] / maxSlotRev) * 53) : 68;
                    return <circle key={idx} cx={x} cy={y} r="4" fill="#16A34A" />;
                  })}
                </svg>
                <div className="flex justify-between text-[10px] text-gray-400 font-bold">
                  <span>8 AM</span><span>10 AM</span><span>12 PM</span><span>2 PM</span><span>4 PM</span><span>6 PM</span><span>8 PM</span>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: ORDERS */}
          {!subPage && activeTab === 'orders' && (
            <div className="p-4 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h1 className="text-lg font-black">Orders</h1>
                <div className="relative flex-1 max-w-xs">
                  <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Search #FOD..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-gray-200 bg-white text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-5 gap-1 bg-white p-1 rounded-2xl border border-gray-200 overflow-x-auto">
                {[
                  { id: 'new', label: `New (${orders.filter((o) => mapOrderToTab(o.status) === 'new').length})` },
                  { id: 'preparing', label: `Preparing (${orders.filter((o) => mapOrderToTab(o.status) === 'preparing').length})` },
                  { id: 'ready', label: `Ready (${orders.filter((o) => mapOrderToTab(o.status) === 'ready').length})` },
                  { id: 'completed', label: `Done (${orders.filter((o) => mapOrderToTab(o.status) === 'completed').length})` },
                  { id: 'cancelled', label: `Cancelled (${orders.filter((o) => mapOrderToTab(o.status) === 'cancelled').length})` }
                ].map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setOrderTab(t.id)}
                    className={`py-2 rounded-xl text-[11px] font-black transition ${orderTab === t.id ? 'bg-[#FFD000] text-black' : 'text-gray-600'
                      }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="space-y-3">
                {orders
                  .filter((o) => mapOrderToTab(o.status) === orderTab && (!orderSearch || o.id.toLowerCase().includes(orderSearch.toLowerCase())))
                  .map((ord) => {
                    const { gross, net } = orderTotals(ord);
                    return (
                      <div
                        key={ord.id}
                        onClick={() => { setSelectedOrder(ord); setSubPage('order_detail'); }}
                        className="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs space-y-3 cursor-pointer hover:border-[#FFD000]"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="font-black text-sm">#{ord.id}</span>
                            <span className="px-2 py-0.5 rounded bg-red-100 text-red-700 text-[9px] font-black uppercase">{ord.status}</span>
                          </div>
                          <span className="text-[11px] text-gray-400">{ord.timeAgo}</span>
                        </div>
                        <div className="text-xs">
                          <span className="font-bold text-gray-900">{ord.items.length} Items · Gross ₹{gross.toLocaleString('en-IN')} <span className="text-emerald-700">(Net ₹{net.toLocaleString('en-IN')})</span></span>
                          <p className="text-gray-500 text-[11px]">{ord.customerName} · {ord.address}</p>
                        </div>
                        {['new', 'placed'].includes(ord.status) && (
                          <div className="grid grid-cols-2 gap-2" onClick={(e) => e.stopPropagation()}>
                            <button onClick={() => handleOrderTransition(ord.id, 'rejected')} className="py-2 rounded-xl bg-red-50 text-red-700 font-black text-xs">
                              Reject
                            </button>
                            <button onClick={() => handleOrderTransition(ord.id, 'preparing')} className="py-2 rounded-xl bg-[#FFD000] text-black font-black text-xs">
                              Accept
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* TAB 3: MENU MANAGEMENT */}
          {!subPage && activeTab === 'menu' && (
            <div className="p-4 space-y-3.5">
              <h1 className="text-lg font-black">Menu Management</h1>

              <div className="grid grid-cols-2 gap-2 bg-white p-1.5 rounded-2xl border border-gray-200">
                <button
                  onClick={() => setMenuTab('items')}
                  className={`py-2 rounded-xl text-xs font-black ${menuTab === 'items' ? 'bg-[#FFD000] text-black' : 'text-gray-600'}`}
                >
                  Items
                </button>
                <button
                  onClick={() => setMenuTab('categories')}
                  className={`py-2 rounded-xl text-xs font-black ${menuTab === 'categories' ? 'bg-[#FFD000] text-black' : 'text-gray-600'}`}
                >
                  Categories
                </button>
              </div>

              {menuTab === 'items' ? (
                <>
                  <div className="relative">
                    <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={menuSearch}
                      onChange={(e) => setMenuSearch(e.target.value)}
                      placeholder="Search food item..."
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-gray-200 bg-white text-xs font-medium"
                    />
                  </div>

                  <div className="bg-white rounded-2xl border border-gray-200 divide-y divide-gray-100">
                    {menuItems
                      .filter((m) => !menuSearch || m.name.toLowerCase().includes(menuSearch.toLowerCase()))
                      .map((item) => (
                        <div key={item.id} className="p-3.5 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            {item.image ? (
                              <img src={item.image} alt={item.name} className="w-12 h-12 rounded-xl object-cover bg-gray-100" />
                            ) : (
                              <div className="w-12 h-12 rounded-xl bg-gray-100 border border-gray-200 flex items-center justify-center text-gray-400">
                                <UtensilsCrossed className="w-4 h-4" />
                              </div>
                            )}
                            <div>
                              <h4 className="font-black text-xs text-gray-900">{item.name}</h4>
                              <span className="text-xs font-bold text-gray-600">₹{item.price}</span>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={item.available}
                              onChange={async () => {
                                const nextAvailable = !item.available;
                                const res = await apiRequest(`/admin/menu-items/${item.id}`, {
                                  method: 'PUT',
                                  body: JSON.stringify({ is_available: nextAvailable })
                                });
                                if (res && !res.success) {
                                  showToast(res.message || 'Failed to update availability');
                                  return;
                                }
                                setMenuItems((p) => p.map((x) => (x.id === item.id ? { ...x, available: nextAvailable } : x)));
                                showToast(`${item.name} marked ${nextAvailable ? 'available' : 'unavailable'}`);
                              }}
                              className="w-4 h-4 accent-emerald-600"
                            />
                            <button
                              onClick={() => { setEditingItem(item); setSubPage('item_form'); }}
                              className="p-1.5 rounded-lg bg-gray-100 hover:bg-gray-200"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={async () => {
                                if (!window.confirm(`Delete "${item.name}" from menu?`)) return;
                                const res = await apiRequest(`/admin/menu-items/${item.id}`, { method: 'DELETE' });
                                if (res && !res.success) {
                                  showToast(res.message || 'Failed to delete item');
                                  return;
                                }
                                setMenuItems((p) => p.filter((x) => x.id !== item.id));
                                showToast('Item deleted');
                              }}
                              className="p-1.5 rounded-lg bg-red-50 text-red-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                  </div>

                  <button
                    onClick={() => {
                      setEditingItem({ name: '', category: categories[0]?.name || 'Recommended', price: 199, offerPrice: 179, isVeg: false, available: true, description: '', image: '' });
                      setSubPage('item_form');
                    }}
                    className="w-full py-3.5 rounded-2xl bg-[#FFD000] text-black font-black text-xs shadow-md"
                  >
                    + Add New Item
                  </button>
                </>
              ) : (
                <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3">
                  <h3 className="font-black text-xs">Food Categories</h3>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const cleanName = newCategoryName.trim();
                      if (!cleanName) {
                        showToast('Please enter a category name');
                        return;
                      }
                      if (categories.some((c) => c.name.trim().toLowerCase() === cleanName.toLowerCase())) {
                        showToast(`Category "${cleanName}" already exists`);
                        return;
                      }
                      if (addingCategory) return;
                      setAddingCategory(true);
                      try {
                        const targetId = resolvedRestaurantId || restaurant.id;
                        const res = await strictApiRequest(`/vendor/${targetId}/categories`, {
                          method: 'POST',
                          body: JSON.stringify({ name: cleanName, sortOrder: categories.length, active: true })
                        });
                        if (!res?.success || !res?.data) {
                          showToast(res?.message || 'Failed to add category');
                          return;
                        }
                        const created = res.data;
                        setCategories((p) => [...p, { id: created.id, name: created.name, enabled: created.active !== false }]);
                        setNewCategoryName('');
                        showToast(`Category "${created.name}" added!`);
                      } finally {
                        setAddingCategory(false);
                      }
                    }}
                    className="flex gap-2"
                  >
                    <input
                      type="text"
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      placeholder="New category name..."
                      className="flex-1 px-3 py-2 rounded-xl border border-gray-200 text-xs font-semibold"
                    />
                    <button
                      type="submit"
                      disabled={addingCategory}
                      className="px-3.5 py-2 rounded-xl bg-[#FFD000] text-black font-black text-xs shrink-0 disabled:opacity-50"
                    >
                      {addingCategory ? 'Adding...' : '+ Add Category'}
                    </button>
                  </form>
                  {categories.map((c) => (
                    <div key={c.id} className="p-3 rounded-xl bg-gray-50 border flex justify-between items-center text-xs font-bold">
                      <span>{c.name}</span>
                      <button
                        type="button"
                        onClick={async () => {
                          if (['c1', 'c2', 'c3'].includes(c.id)) {
                            setCategories((p) => p.filter((x) => x.id !== c.id));
                            showToast(`Category "${c.name}" deleted`);
                            return;
                          }
                          const targetId = resolvedRestaurantId || restaurant.id;
                          const res = await strictApiRequest(`/vendor/${targetId}/categories/${c.id}`, { method: 'DELETE' });
                          if (!res?.success) {
                            showToast(res?.message || 'Failed to delete category');
                            return;
                          }
                          setCategories((p) => p.filter((x) => x.id !== c.id));
                          showToast(`Category "${c.name}" deleted`);
                        }}
                        className="text-red-600"
                      >
                        Delete
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: WALLET & BANKING */}
          {!subPage && activeTab === 'wallet' && (() => {
            const primaryBank = savedBanks.find((a) => a.isPrimary) || savedBanks[0] || (bankForm.accountNumber ? bankForm : null);
            const maskedAccount = primaryBank?.accountNumber ? `•••• ${String(primaryBank.accountNumber).slice(-4)}` : '';
            const pendingPayoutsTotal = payoutsList
              .filter((p) => String(p.status || '').toLowerCase() === 'pending')
              .reduce((s, p) => s + Number(p.amount || 0), 0);
            const settledPayoutsTotal = payoutsList
              .filter((p) => ['approved', 'paid', 'settled'].includes(String(p.status || '').toLowerCase()))
              .reduce((s, p) => s + Number(p.amount || 0), 0);
            const filteredTx = transactionsList.filter((t) => txFilter === 'all' || String(t.type || '').toLowerCase() === txFilter);

            const wGross = walletPeriod === 'Today'
              ? todayRevenue
              : walletPeriod === 'This Week'
                ? weekRevenue
                : walletPeriod === 'This Month'
                  ? monthRevenue
                  : allTimeGross;
            const wNet = walletPeriod === 'Today'
              ? todayNetRevenue
              : walletPeriod === 'This Week'
                ? weekNetRevenue
                : walletPeriod === 'This Month'
                  ? monthNetRevenue
                  : allTimeNet;
            const wComm = Math.max(0, wGross - wNet);

            return (
              <div className="p-4 space-y-4">
                {/* 1. Hero Dark Wallet Card */}
                <div className="bg-gradient-to-br from-[#10151F] via-[#1B2232] to-[#10151F] text-white rounded-3xl p-5 shadow-lg space-y-4 border border-white/10">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">Available Wallet Balance</span>
                      <p className="text-3xl font-black text-white mt-1">₹{Number(restaurant.walletBalance || 0).toLocaleString('en-IN')}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setWithdrawAmount(restaurant.walletBalance > 0 ? String(Math.min(2500, restaurant.walletBalance)) : '');
                        setShowWithdraw(true);
                      }}
                      className="px-4 py-2.5 rounded-xl bg-[#FFD000] hover:bg-[#f2c600] text-black font-black text-xs cursor-pointer shrink-0 shadow-sm"
                    >
                      Withdraw →
                    </button>
                  </div>

                  {/* Linked Bank Pill inside Hero Card */}
                  <div
                    onClick={() => { setActiveTab('profile'); setSubPage('bank'); }}
                    className="p-2.5 rounded-2xl bg-white/10 border border-white/10 flex items-center justify-between gap-2 cursor-pointer hover:bg-white/15 transition"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Building2 className="w-4 h-4 text-[#FFD000] shrink-0" />
                      <span className="text-[11px] font-bold text-gray-100 truncate">
                        {primaryBank?.bankName
                          ? `${primaryBank.bankName}${maskedAccount ? ` · ${maskedAccount}` : ''}`
                          : (primaryBank?.upiId || 'Link settlement bank account')}
                      </span>
                    </div>
                    <span className="text-[10px] font-black text-[#FFD000] whitespace-nowrap shrink-0">
                      {primaryBank?.accountNumber ? 'Manage ›' : '+ Add ›'}
                    </span>
                  </div>

                  {/* 3 Quick Mini Stats */}
                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/10 text-center">
                    <div>
                      <span className="text-[10px] text-gray-400 block">Today Net</span>
                      <span className="font-black text-sm text-emerald-400">₹{todayNetRevenue.toLocaleString('en-IN')}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-gray-400 block">Pending Payout</span>
                      <span className="font-black text-sm text-[#FFD000]">₹{pendingPayoutsTotal.toLocaleString('en-IN')}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-gray-400 block">Total Settled</span>
                      <span className="font-black text-sm text-white">₹{settledPayoutsTotal.toLocaleString('en-IN')}</span>
                    </div>
                  </div>
                </div>

                {/* 2. Single Clear Earnings Breakdown Card with Period Selector */}
                <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3 text-xs shadow-xs">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-black text-sm text-gray-900">Earnings Breakdown</h3>
                    <button
                      type="button"
                      onClick={() => setSubPage('reports')}
                      className="text-[11px] font-black text-blue-600 hover:underline cursor-pointer whitespace-nowrap"
                    >
                      Reports ›
                    </button>
                  </div>

                  <div className="grid grid-cols-4 gap-1 bg-gray-100 p-1 rounded-xl text-[10px] font-black">
                    {['Today', 'This Week', 'This Month', 'All Time'].map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setWalletPeriod(p)}
                        className={`py-1.5 rounded-lg cursor-pointer transition whitespace-nowrap ${
                          walletPeriod === p ? 'bg-[#FFD000] text-black shadow-xs' : 'text-gray-600'
                        }`}
                      >
                        {p === 'This Week' ? '7 Days' : p === 'This Month' ? '30 Days' : p}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div className="p-2.5 rounded-xl bg-gray-50 border border-gray-100">
                      <span className="text-[9px] font-bold uppercase text-gray-500 block">Food Sales</span>
                      <span className="text-sm font-black text-gray-900 mt-0.5 block">₹{wGross.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-red-50/70 border border-red-100">
                      <span className="text-[9px] font-bold uppercase text-red-700 block">Fee ({Math.round(commissionRate * 100)}%)</span>
                      <span className="text-sm font-black text-red-600 mt-0.5 block">-₹{wComm.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
                      <span className="text-[9px] font-bold uppercase text-emerald-800 block">Your Net</span>
                      <span className="text-sm font-black text-emerald-700 mt-0.5 block">₹{wNet.toLocaleString('en-IN')}</span>
                    </div>
                  </div>
                </div>

                {/* 3. Tabbed Activity Center: Transactions | Payout Requests */}
                <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3 text-xs shadow-xs">
                  <div className="grid grid-cols-2 gap-1.5 bg-gray-100 p-1 rounded-xl font-black text-xs">
                    <button
                      type="button"
                      onClick={() => setWalletActivityTab('transactions')}
                      className={`py-2 rounded-lg cursor-pointer transition ${
                        walletActivityTab === 'transactions' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-500'
                      }`}
                    >
                      Transactions ({transactionsList.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setWalletActivityTab('payouts')}
                      className={`py-2 rounded-lg cursor-pointer transition ${
                        walletActivityTab === 'payouts' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-500'
                      }`}
                    >
                      Payout Requests ({payoutsList.length})
                    </button>
                  </div>

                  {walletActivityTab === 'transactions' ? (
                    <>
                      <div className="flex items-center gap-1.5">
                        {[
                          { id: 'all', label: 'All' },
                          { id: 'credit', label: 'Order Credits' },
                          { id: 'debit', label: 'Bank Payouts' }
                        ].map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setTxFilter(f.id)}
                            className={`px-3 py-1 rounded-full text-[11px] font-black cursor-pointer whitespace-nowrap ${
                              txFilter === f.id ? 'bg-[#FFD000] text-black' : 'bg-gray-100 text-gray-600'
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>

                      {filteredTx.length === 0 ? (
                        <p className="text-gray-400 text-center py-6 font-semibold">No transactions recorded yet.</p>
                      ) : (
                        <div className="divide-y divide-gray-100">
                          {filteredTx.map((tx) => {
                            const isCredit = String(tx.type || '').toLowerCase() === 'credit';
                            return (
                              <button
                                key={tx.id}
                                type="button"
                                onClick={() => setSelectedWalletTx({ kind: 'tx', item: tx })}
                                className="w-full text-left flex items-center justify-between py-2.5 gap-2.5 hover:bg-gray-50/90 rounded-lg px-1 transition cursor-pointer"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 font-black text-xs ${
                                    isCredit ? 'bg-emerald-50 text-emerald-700' : 'bg-blue-50 text-blue-700'
                                  }`}>
                                    {isCredit ? '+' : '🏦'}
                                  </div>
                                  <div className="min-w-0">
                                    <span className="font-black text-gray-900 block truncate">{tx.title || tx.category}</span>
                                    <span className="text-[10px] text-gray-500 block truncate">{tx.category} · {tx.date || 'Recent'}</span>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <div className="text-right">
                                    <span className={`font-black block ${isCredit ? 'text-emerald-700' : 'text-gray-900'}`}>
                                      {isCredit ? '+' : '-'}₹{Number(tx.amount || 0).toLocaleString('en-IN')}
                                    </span>
                                    <span className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded-full ${
                                      tx.status === 'pending' ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'
                                    }`}>
                                      {tx.status || 'paid'}
                                    </span>
                                  </div>
                                  <ChevronRight className="w-3.5 h-3.5 text-gray-400" />
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </>
                  ) : payoutsList.length === 0 ? (
                    <p className="text-gray-400 text-center py-6 font-semibold">No payout requests yet.</p>
                  ) : (
                    <div className="divide-y divide-gray-100">
                      {payoutsList.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setSelectedWalletTx({ kind: 'payout', item: p })}
                          className="w-full text-left flex items-center justify-between py-2.5 gap-2.5 hover:bg-gray-50/90 rounded-lg px-1 transition cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-8 h-8 rounded-xl bg-yellow-50 text-amber-800 flex items-center justify-center shrink-0">
                              <Building2 className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <span className="font-black text-gray-900 block truncate">{p.bank_account || p.bank || 'Bank Account'}</span>
                              <span className="text-[10px] text-gray-500">{p.date || (p.created_at ? new Date(p.created_at).toLocaleDateString('en-IN') : 'Recent')}</span>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <div className="text-right">
                              <span className="font-black text-gray-900 block">₹{Number(p.amount || 0).toLocaleString('en-IN')}</span>
                              <span className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded-full ${
                                String(p.status).toLowerCase() === 'pending'
                                  ? 'bg-amber-100 text-amber-700'
                                  : String(p.status).toLowerCase() === 'rejected'
                                    ? 'bg-red-100 text-red-700'
                                    : 'bg-emerald-100 text-emerald-700'
                              }`}>
                                {p.status || 'pending'}
                              </span>
                            </div>
                            <ChevronRight className="w-3.5 h-3.5 text-gray-400" />
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* TAB 5: PROFILE */}
          {!subPage && activeTab === 'profile' && (() => {
            const bankSub = bankForm.bankName
              ? `${bankForm.bankName}${bankForm.accountNumber ? ` · •••• ${String(bankForm.accountNumber).slice(-4)}` : ''}`
              : (bankForm.upiId || 'Link your bank account for payouts');
            const profileGroups = [
              {
                heading: 'Business & Banking',
                items: [
                  {
                    icon: Store,
                    iconBg: 'bg-yellow-50 text-amber-700',
                    label: 'Restaurant Details & Settings',
                    sub: `${restaurant.operatingHours} · Prep ${restaurant.prepTime}`,
                    action: () => setSubPage('settings')
                  },
                  {
                    icon: FileText,
                    iconBg: 'bg-emerald-50 text-emerald-700',
                    label: 'Business Documents (FSSAI / GST)',
                    sub: 'Food license, GSTIN & partner KYC',
                    badge: '✓ Verified',
                    badgeClass: 'bg-emerald-100 text-emerald-700',
                    action: () => setSubPage('documents')
                  },
                  {
                    icon: Building2,
                    iconBg: 'bg-blue-50 text-blue-700',
                    label: 'Bank & Payout Details',
                    sub: bankSub,
                    badge: bankForm.accountNumber ? '✓ Linked' : 'Add Bank',
                    badgeClass: bankForm.accountNumber ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800',
                    action: () => setSubPage('bank')
                  }
                ]
              },
              {
                heading: 'Growth & Operations',
                items: [
                  {
                    icon: BarChart3,
                    iconBg: 'bg-purple-50 text-purple-700',
                    label: 'Reports & Analytics',
                    sub: `${activeNonRejectedOrders.length} completed · Net ₹${allTimeNet.toLocaleString('en-IN')}`,
                    action: () => setSubPage('reports')
                  },
                  {
                    icon: Users,
                    iconBg: 'bg-gray-100 text-gray-700',
                    label: 'Staff Management',
                    sub: `${staffList.length} team member(s)`,
                    action: () => setSubPage('staff')
                  },
                  {
                    icon: Tag,
                    iconBg: 'bg-orange-50 text-orange-700',
                    label: 'Offers & Promotions',
                    sub: `${offersList.filter((o) => o.active !== false).length} active offer(s)`,
                    action: () => setSubPage('offers')
                  }
                ]
              },
              {
                heading: 'Feedback & Support',
                items: [
                  {
                    icon: Star,
                    iconBg: 'bg-yellow-50 text-amber-600',
                    label: 'Customer Ratings & Reviews',
                    sub: `${computedReviewRating} ★ (${reviewsList.length} review${reviewsList.length === 1 ? '' : 's'})`,
                    action: () => setSubPage('reviews')
                  },
                  {
                    icon: HelpCircle,
                    iconBg: 'bg-red-50 text-red-600',
                    label: 'Help & Support',
                    sub: 'Raise a ticket or contact V RIDE partner desk',
                    action: () => setSubPage('support')
                  }
                ]
              }
            ];

            return (
              <div className="p-4 space-y-4">
                {/* Rich Restaurant Profile Header */}
                <div className="bg-[#10151F] text-white p-5 rounded-3xl shadow-md space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img src="/images/food-biryani.jpg" alt={restaurant.name} className="w-14 h-14 rounded-2xl object-cover border-2 border-[#FFD000] shrink-0" />
                      <div className="min-w-0">
                        <h2 className="font-black text-base text-white flex items-center gap-1.5 truncate">
                          <span className="truncate">{restaurant.name}</span>
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        </h2>
                        <p className="text-[11px] text-gray-400 truncate">ID: {restaurant.code} · {restaurant.address}</p>
                      </div>
                    </div>
                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-black shrink-0 ${restaurant.isOpen ? 'bg-emerald-500 text-black' : 'bg-red-500 text-white'}`}>
                      {restaurant.isOpen ? 'OPEN' : 'CLOSED'}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/10 text-center">
                    <div>
                      <span className="text-[10px] text-gray-400 block">Rating</span>
                      <span className="font-black text-sm text-[#FFD000]">{computedReviewRating} ★</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-gray-400 block">Wallet</span>
                      <span className="font-black text-sm text-white">₹{Number(restaurant.walletBalance || 0).toLocaleString('en-IN')}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-gray-400 block">Orders</span>
                      <span className="font-black text-sm text-emerald-400">{activeNonRejectedOrders.length}</span>
                    </div>
                  </div>
                </div>

                {/* Grouped Profile Sections */}
                {profileGroups.map((grp) => (
                  <div key={grp.heading} className="space-y-1.5">
                    <h3 className="text-[10px] font-black uppercase tracking-wider text-gray-400 px-1">{grp.heading}</h3>
                    <div className="bg-white rounded-2xl border border-gray-200 divide-y divide-gray-100 overflow-hidden shadow-xs">
                      {grp.items.map((row) => {
                        const Icon = row.icon;
                        return (
                          <button
                            key={row.label}
                            type="button"
                            onClick={row.action}
                            className="w-full p-3.5 flex items-center justify-between gap-3 text-left hover:bg-gray-50 transition cursor-pointer"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${row.iconBg}`}>
                                <Icon className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <span className="font-black text-xs text-gray-900 block truncate">{row.label}</span>
                                <span className="text-[11px] text-gray-500 font-medium block truncate">{row.sub}</span>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {row.badge && (
                                <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${row.badgeClass}`}>
                                  {row.badge}
                                </span>
                              )}
                              <ChevronRight className="w-4 h-4 text-gray-400" />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            );
          })()}
        </main>
      </div>

      {/* MOBILE BOTTOM NAVIGATION */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-[#10151F] border-t border-white/10 px-2 py-1.5 flex items-center justify-around z-40">
        {navTabs.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id && !subPage;
          return (
            <button
              key={t.id}
              onClick={() => { setSubPage(null); setActiveTab(t.id); }}
              className={`flex flex-col items-center px-3 py-1.5 rounded-2xl transition ${active ? 'bg-[#FFD000] text-black font-black' : 'text-gray-400'
                }`}
            >
              <Icon className="w-4 h-4" />
              <span className="text-[10px] mt-0.5">{t.label}</span>
            </button>
          );
        })}
      </nav>

      {/* WITHDRAW MODAL */}
      {showWithdraw && (() => {
        const primaryBank = savedBanks.find((a) => a.isPrimary) || savedBanks[0] || (bankForm.accountNumber ? bankForm : null);
        const transferLabel = primaryBank?.bankName
          ? `${primaryBank.bankName}${primaryBank.accountNumber ? ` (•••• ${String(primaryBank.accountNumber).slice(-4)})` : ''}`
          : (primaryBank?.upiId || 'Default Bank Account');
        return (
          <div className="fixed inset-0 z-[1100] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4" onClick={() => !withdrawing && setShowWithdraw(false)}>
            <div className="bg-white rounded-3xl max-w-sm w-full p-5 space-y-3 shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex justify-between items-center pb-2 border-b">
                <h3 className="font-black text-sm">Vendor Wallet Withdrawal</h3>
                <button type="button" onClick={() => !withdrawing && setShowWithdraw(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
              </div>
              <p className="text-xs text-gray-500">Available: <strong>₹{Number(restaurant.walletBalance || 0).toLocaleString('en-IN')}</strong></p>
              <p className="text-[11px] text-gray-600 bg-gray-50 p-2.5 rounded-xl border">
                Transfer to: <strong>{transferLabel}</strong>
              </p>
              <input
                type="number"
                min="1"
                placeholder="Enter amount (₹)"
                value={withdrawAmount}
                onChange={(e) => setWithdrawAmount(e.target.value)}
                className="w-full p-3 rounded-xl border text-lg font-black"
              />
              <button
                type="button"
                disabled={withdrawing}
                onClick={async () => {
                  const amt = Number(withdrawAmount);
                  if (!amt || amt <= 0 || amt > restaurant.walletBalance) {
                    return showToast('Enter a valid positive amount within balance');
                  }
                  setWithdrawing(true);
                  const res = await apiRequest(`/vendor/${restaurant.id}/withdraw`, {
                    method: 'POST',
                    body: JSON.stringify({ amount: amt, method: transferLabel, ifsc: primaryBank?.ifsc || '' })
                  });
                  setWithdrawing(false);
                  if (!res?.success) {
                    return showToast(res?.message || 'Withdrawal failed');
                  }
                  setRestaurant((p) => ({ ...p, walletBalance: res?.walletBalance ?? (p.walletBalance - amt) }));
                  if (res?.payout) setPayoutsList((p) => [res.payout, ...p]);
                  if (res?.transaction) setTransactionsList((p) => [res.transaction, ...p]);
                  setShowWithdraw(false);
                  showToast(`₹${amt} withdrawal requested!`);
                }}
                className="w-full py-3 rounded-2xl bg-[#FFD000] hover:bg-[#f2c600] text-black font-black text-xs cursor-pointer disabled:opacity-60"
              >
                {withdrawing ? 'Submitting Request...' : 'Confirm Withdrawal'}
              </button>
            </div>
          </div>
        );
      })()}

      {/* VENDOR IN-APP CALL MODAL */}
      {showOrderCallModal && selectedOrder && (
        <div className="fixed inset-0 z-[1100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setShowOrderCallModal(false)}>
          <div className="bg-white w-full max-w-xs rounded-3xl p-5 space-y-4 shadow-2xl text-center" onClick={(e) => e.stopPropagation()}>
            <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 mx-auto flex items-center justify-center">
              <Phone className="w-7 h-7" />
            </div>
            <div>
              <h3 className="font-black text-base text-gray-900">{selectedOrder.customerName}</h3>
              <p className="text-sm font-black text-emerald-700 mt-1">{selectedOrder.customerPhone || '+91 98765 43210'}</p>
              <p className="text-[11px] text-gray-500 mt-1">In-app call alert sent</p>
            </div>
            <div className="space-y-2">
              <a
                href={`tel:${String(selectedOrder.customerPhone || '+919876543210').replace(/\s+/g, '')}`}
                className="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs flex items-center justify-center gap-2"
              >
                <Phone className="w-4 h-4" />
                <span>Dial {selectedOrder.customerPhone || '+91 98765 43210'}</span>
              </a>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(selectedOrder.customerPhone || '+919876543210').catch(() => { });
                  setShowOrderCallModal(false);
                }}
                className="w-full py-2.5 rounded-2xl bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold text-xs cursor-pointer"
              >
                Copy Phone &amp; Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VENDOR ORDER CHAT MODAL */}
      {showOrderChatModal && selectedOrder && (() => {
        const msgs = orderChatMessages.filter((m) => m.jobId === selectedOrder.id);
        return (
          <div className="fixed inset-0 z-[1100] bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={() => setShowOrderChatModal(false)}>
            <div className="bg-white w-full max-w-sm rounded-t-3xl sm:rounded-3xl p-4 space-y-3 shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                <div>
                  <h3 className="font-black text-sm text-gray-900">Order Chat · #{selectedOrder.id}</h3>
                  <p className="text-[10px] text-gray-500">{selectedOrder.customerName}{selectedOrder.partnerName ? ` · Rider: ${selectedOrder.partnerName}` : ''}</p>
                </div>
                <button type="button" onClick={() => setShowOrderChatModal(false)} className="w-7 h-7 rounded-full bg-gray-100 flex items-center justify-center text-xs font-black cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="h-52 overflow-y-auto space-y-2 p-2.5 bg-gray-50 rounded-2xl">
                {msgs.length === 0 ? (
                  <p className="text-[11px] text-gray-400 text-center py-14 font-semibold">
                    No messages yet. Message customer or rider!
                  </p>
                ) : (
                  msgs.map((m) => (
                    <div key={m.id} className={`flex ${m.senderRole === 'vendor' ? 'justify-end' : 'justify-start'}`}>
                      <div
                        className={`max-w-[78%] px-3 py-2 rounded-2xl text-xs font-medium ${m.senderRole === 'vendor'
                            ? 'bg-black text-[#FFD000] rounded-br-xs'
                            : 'bg-white border border-gray-200 text-gray-800 rounded-bl-xs'
                          }`}
                      >
                        {m.senderRole !== 'vendor' && m.senderName && (
                          <span className="text-[9px] font-black text-gray-500 block mb-0.5">{m.senderName}</span>
                        )}
                        {m.text}
                      </div>
                    </div>
                  ))
                )}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean = orderChatInput.trim();
                  if (!clean) return;
                  const msg = {
                    id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                    jobId: selectedOrder.id,
                    jobType: 'food',
                    senderRole: 'vendor',
                    senderName: restaurant.name || 'Restaurant',
                    text: clean,
                    timestamp: new Date().toISOString()
                  };
                  getSocket()?.emit('ride:chat', msg);
                  setOrderChatMessages((prev) => [...prev, msg]);
                  setOrderChatInput('');
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={orderChatInput}
                  onChange={(e) => setOrderChatInput(e.target.value)}
                  placeholder="Type a message..."
                  className="flex-1 px-3 py-2.5 rounded-xl bg-gray-100 text-xs font-semibold focus:outline-none"
                />
                <button type="submit" className="px-4 py-2.5 rounded-xl bg-[#FFD000] text-black font-black text-xs cursor-pointer">
                  Send
                </button>
              </form>
            </div>
          </div>
        );
      })()}

      {/* INCOMING CALL ALERT BANNER */}
      {incomingCallAlert && (
        <div className="fixed bottom-20 md:bottom-6 right-4 z-[1050] bg-emerald-600 text-white p-3.5 rounded-2xl shadow-2xl flex items-center gap-3 text-xs max-w-xs">
          <div>
            <p className="font-black">📞 Call from {incomingCallAlert.callerName || 'Customer'}</p>
            <p className="text-[11px] opacity-90">{incomingCallAlert.callerPhone || `Order #${incomingCallAlert.jobId}`}</p>
          </div>
          <button
            type="button"
            onClick={() => setIncomingCallAlert(null)}
            className="px-2.5 py-1 rounded-lg bg-white text-emerald-800 font-black text-[11px] cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* ORDER REJECTION REASON MODAL */}
      {rejectingOrderId && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-5 space-y-3 text-xs">
            <div className="flex justify-between items-center pb-2 border-b">
              <h3 className="font-black text-sm text-gray-900">Reject Order #{rejectingOrderId}</h3>
              <button onClick={() => setRejectingOrderId(null)}><X className="w-4 h-4" /></button>
            </div>
            <p className="text-gray-600 font-semibold">Select a reason for rejecting this order:</p>
            <div className="space-y-1.5">
              {['Item unavailable', 'Restaurant too busy', 'Technical issue', 'Incorrect order', 'Other'].map((r) => (
                <label
                  key={r}
                  className={`flex items-center gap-2.5 p-2.5 rounded-xl border cursor-pointer ${rejectReason === r ? 'bg-red-50 border-red-300 font-black text-red-900' : 'bg-gray-50 border-gray-200 font-semibold'
                    }`}
                >
                  <input
                    type="radio"
                    name="rejectReason"
                    checked={rejectReason === r}
                    onChange={() => setRejectReason(r)}
                    className="accent-red-600"
                  />
                  <span>{r}</span>
                </label>
              ))}
            </div>
            {rejectReason === 'Other' && (
              <input
                type="text"
                value={customRejectReason}
                onChange={(e) => setCustomRejectReason(e.target.value)}
                placeholder="Enter custom reason..."
                className="w-full px-3 py-2 rounded-xl border border-gray-200 font-semibold"
              />
            )}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setRejectingOrderId(null)}
                className="py-2.5 rounded-xl bg-gray-100 font-bold text-gray-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const finalReason = rejectReason === 'Other' && customRejectReason.trim() ? customRejectReason.trim() : rejectReason;
                  const id = rejectingOrderId;
                  setRejectingOrderId(null);
                  await executeOrderTransition(id, 'rejected', finalReason);
                }}
                className="py-2.5 rounded-xl bg-red-600 text-white font-black"
              >
                Confirm Reject
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Transaction / Payout Details Modal */}
      {selectedWalletTx && (() => {
        const isPayout = selectedWalletTx.kind === 'payout';
        const item = selectedWalletTx.item;
        const isCredit = !isPayout && String(item.type || '').toLowerCase() === 'credit';
        const linkedJobId = item.job_id || (isPayout ? item.id : null);
        const matchedOrder = linkedJobId ? orders.find((o) => o.id === linkedJobId) : null;
        const matchedPayout = !isPayout && item.job_id ? payoutsList.find((p) => p.id === item.job_id) : (isPayout ? item : null);
        const statusText = String(item.status || (isPayout ? 'pending' : 'paid')).toUpperCase();
        const isPending = statusText === 'PENDING';
        const isRejected = statusText === 'REJECTED' || statusText === 'FAILED';

        return (
          <div
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4"
            onClick={() => setSelectedWalletTx(null)}
          >
            <div
              className="bg-white rounded-3xl max-w-sm w-full p-5 shadow-2xl space-y-3.5 text-xs"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                <div>
                  <h3 className="font-black text-sm text-gray-900">
                    {isPayout ? 'Payout Request Details' : 'Transaction Details'}
                  </h3>
                  <p className="text-[10px] text-gray-500 font-semibold">{item.id}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedWalletTx(null)}
                  className="w-7 h-7 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4 text-gray-600" />
                </button>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#10151F] text-white flex items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold uppercase text-gray-400 block">
                    {isCredit ? 'Credited to Wallet' : 'Bank Withdrawal'}
                  </span>
                  <span className={`text-2xl font-black mt-0.5 block ${isCredit ? 'text-emerald-400' : 'text-[#FFD000]'}`}>
                    {isCredit ? '+' : '-'}₹{Number(item.amount || 0).toLocaleString('en-IN')}
                  </span>
                </div>
                <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase ${
                  isPending
                    ? 'bg-amber-400/20 text-amber-300'
                    : isRejected
                      ? 'bg-red-500/20 text-red-300'
                      : 'bg-emerald-500/20 text-emerald-300'
                }`}>
                  {statusText}
                </span>
              </div>

              <div className="p-3 rounded-2xl bg-gray-50 border border-gray-100 space-y-2">
                <div>
                  <span className="text-[10px] font-bold uppercase text-gray-400 block">Description</span>
                  <p className="font-bold text-gray-900 mt-0.5 leading-relaxed">
                    {isPayout
                      ? `Bank Payout to ${item.bank_account || item.bank || 'Saved Bank Account'}`
                      : (item.title || item.category || 'Wallet Transaction')}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1.5 border-t border-gray-200/70">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-gray-400 block">Category</span>
                    <span className="font-bold text-gray-800">{isPayout ? 'Bank Payout' : (item.category || 'General')}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-gray-400 block">Date</span>
                    <span className="font-bold text-gray-800">
                      {item.date || (item.created_at ? new Date(item.created_at).toLocaleString('en-IN') : 'Recent')}
                    </span>
                  </div>
                </div>

                {linkedJobId && (
                  <div className="pt-1.5 border-t border-gray-200/70 flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase text-gray-400">Reference ID</span>
                    <span className="font-mono font-bold text-gray-800 text-[11px]">{linkedJobId}</span>
                  </div>
                )}

                {matchedPayout && (
                  <div className="pt-1.5 border-t border-gray-200/70 space-y-1">
                    {matchedPayout.bank_account && (
                      <div className="flex justify-between gap-2">
                        <span className="text-gray-500 font-semibold">Bank Account</span>
                        <span className="font-bold text-gray-900 text-right">{matchedPayout.bank_account}</span>
                      </div>
                    )}
                    {matchedPayout.ifsc && (
                      <div className="flex justify-between gap-2">
                        <span className="text-gray-500 font-semibold">IFSC Code</span>
                        <span className="font-mono font-bold text-gray-900">{matchedPayout.ifsc}</span>
                      </div>
                    )}
                    {matchedPayout.utr && (
                      <div className="flex justify-between gap-2">
                        <span className="text-gray-500 font-semibold">Bank UTR / Ref</span>
                        <span className="font-mono font-bold text-emerald-700">{matchedPayout.utr}</span>
                      </div>
                    )}
                  </div>
                )}

                {matchedOrder && (
                  <div className="pt-1.5 border-t border-gray-200/70 space-y-1">
                    <div className="flex justify-between">
                      <span className="text-gray-500 font-semibold">Customer</span>
                      <span className="font-bold text-gray-900">{matchedOrder.customerName}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-500 font-semibold">Food Subtotal</span>
                      <span className="font-bold text-gray-900">₹{Number(matchedOrder.subtotal || matchedOrder.total || 0)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-500 font-semibold">Payment Mode</span>
                      <span className="font-bold text-gray-900">{matchedOrder.paymentMethod || 'Online'}</span>
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setSelectedWalletTx(null)}
                className="w-full py-2.5 rounded-xl bg-gray-900 text-white font-black cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

export default VendorPanel;
