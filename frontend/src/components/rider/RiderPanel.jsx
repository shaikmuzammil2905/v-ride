import React, { useState, useEffect, useRef } from 'react';
import {
  Home, Wallet, Clock, User, Bike, Utensils, ChevronRight, ArrowLeft,
  Building2, Smartphone, Plus, ShieldCheck, FileText, CreditCard,
  Star, Settings, HelpCircle, AlertTriangle, TrendingUp, MapPin,
  Upload, CheckCircle2, X, Award, Edit3, Trash2
} from 'lucide-react';
import PartnerHeader from '../common/PartnerHeader';
import {
  IncomingRequestScreen,
  RideInProgressScreen,
  FoodDeliveryScreen,
  TripCompletedScreen
} from './RiderWorkflowViews';
import { apiRequest, openRazorpayCheckout, reverseGeocodeCoords, uploadMediaToS3 } from '../../services/api';
import { getSocket, joinSocketRoom } from '../../services/socket';
import { useApp } from '../../context/AppContext';
import { validateLocationAgainstBoundary, formatBoundarySummary, doesRestaurantMatchSelectedLocation } from '../../utils/boundaryHelper';

export const RiderPanel = ({ onLogout }) => {
  const { authUser, activeBoundary } = useApp();
  const resolvedRiderId = authUser?.profile_id || authUser?.id || 'ptn_ramesh';
  const [activeTab, setActiveTab] = useState('home'); // 'home' | 'wallet' | 'history' | 'profile'
  const [menuOpen, setMenuOpen] = useState(false);
  const [workflowMode, setWorkflowMode] = useState(null); // null | 'incoming' | 'ride_progress' | 'food_delivery' | 'completed'
  const [activeJob, setActiveJob] = useState(null);
  const [isRideMinimized, setIsRideMinimized] = useState(false);
  const [paymentQrUrl, setPaymentQrUrl] = useState('');
  const [chatMessages, setChatMessages] = useState([]);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [incomingCallAlert, setIncomingCallAlert] = useState(null);
  const [jobTypeFilter, setJobTypeFilter] = useState('all'); // 'all' | 'ride' | 'parcel' | 'food'
  const [completedSummary, setCompletedSummary] = useState(null);
  const [toast, setToast] = useState('');

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const bankStorageKey = `vride_rider_bank_${resolvedRiderId}`;
  const settingsStorageKey = `vride_rider_settings_${resolvedRiderId}`;
  const savedBankLabel = (() => {
    try { return localStorage.getItem(bankStorageKey) || 'SBI ···· 4821 (UPI Enabled)'; } catch { return 'SBI ···· 4821 (UPI Enabled)'; }
  })();
  const savedSettings = (() => {
    try {
      const raw = JSON.parse(localStorage.getItem(settingsStorageKey) || '{}');
      return { language: raw.language || 'English', notifEnabled: raw.notifEnabled !== false, batterySaver: Boolean(raw.batterySaver) };
    } catch {
      return { language: 'English', notifEnabled: true, batterySaver: false };
    }
  })();

  // Rider Core State (synced with backend)
  const [rider, setRider] = useState({
    id: resolvedRiderId,
    name: authUser?.name || 'Raju Kumar',
    shortName: (authUser?.name || 'Raju').split(' ')[0],
    phone: authUser?.phone || '+91 97034 56789',
    city: authUser?.city || 'Hyderabad',
    state: authUser?.state || '',
    vehicleType: authUser?.vehicleType || 'Bike',
    vehicleModel: 'Honda Activa 6G',
    vehicleNumber: 'TS 09 AB 4321',
    status: 'approved',
    isOnline: true,
    walletBalance: 0,
    rating: 4.8,
    totalTrips: 0,
    bankLabel: savedBankLabel
  });

  const [todayStats, setTodayStats] = useState({
    earnings: 0,
    compare: '+0%',
    trips: 0,
    onlineTime: '0h 0m',
    incentiveCurrent: 0,
    incentiveTarget: 600,
    incentivePercent: 0
  });

  const [availableJobs, setAvailableJobs] = useState([]);
  const [rejectedJobIds, setRejectedJobIds] = useState([]);
  const [highDemandAreas, setHighDemandAreas] = useState([
    { name: 'Miyapur', demand: 'High' },
    { name: 'Kukatpally', demand: 'High' },
    { name: 'Hitech City', demand: 'Medium' }
  ]);
  const [supportTickets, setSupportTickets] = useState([]);
  const [supportCategory, setSupportCategory] = useState('Trip / Fare Issue');
  const [supportSubject, setSupportSubject] = useState('');
  const [supportMessage, setSupportMessage] = useState('');
  const [supportSubmitting, setSupportSubmitting] = useState(false);
  const [selectedSupportTicket, setSelectedSupportTicket] = useState(null);

  const [notifications, setNotifications] = useState([]);

  const [transactions, setTransactions] = useState([]);
  const [txFilter, setTxFilter] = useState('All');

  const [historyTab, setHistoryTab] = useState('all'); // 'all' | 'rides' | 'food' | 'parcels'
  const [historyDateFilter, setHistoryDateFilter] = useState('Last 7 Days');
  const [customHistoryDate, setCustomHistoryDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [historyStatusFilter, setHistoryStatusFilter] = useState('All Status');
  const [selectedHistoryItem, setSelectedHistoryItem] = useState(null);

  const [historyRecords, setHistoryRecords] = useState([]);

  // Modals
  const [showWithdrawModal, setShowWithdrawModal] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawMode, setWithdrawMode] = useState('bank'); // 'bank' | 'upi'
  const [useRegisteredBank, setUseRegisteredBank] = useState(true);
  const [withdrawBankName, setWithdrawBankName] = useState('');
  const [withdrawBankAccount, setWithdrawBankAccount] = useState('');
  const [withdrawIfsc, setWithdrawIfsc] = useState('');
  const [withdrawUpi, setWithdrawUpi] = useState('');
  const [withdrawError, setWithdrawError] = useState('');
  const [withdrawSubmitting, setWithdrawSubmitting] = useState(false);
  const [payoutsList, setPayoutsList] = useState([]);
  const [profileModal, setProfileModal] = useState(null); // dedicated sub-page: 'documents' | 'vehicle' | 'bank' | 'ratings' | 'settings' | 'support' | 'demand' | 'earnings'
  const [sosConfirming, setSosConfirming] = useState(false);
  const [savedBanks, setSavedBanks] = useState([]);
  const [showBankForm, setShowBankForm] = useState(false);
  const [showVehicleForm, setShowVehicleForm] = useState(false);
  const [editingBankIdx, setEditingBankIdx] = useState(null);
  const [savingBank, setSavingBank] = useState(false);
  const [bankForm, setBankForm] = useState({
    accountHolder: '',
    bankName: '',
    accountNumber: '',
    ifsc: '',
    upiId: '',
    preferredMethod: 'Bank Transfer'
  });

  const openSubPage = (page) => {
    setProfileModal(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const switchTab = (tab) => {
    setWorkflowMode(null);
    setProfileModal(null);
    setSelectedHistoryItem(null);
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const [liveGps, setLiveGps] = useState({ lat: null, lng: null, label: '', active: false, statusText: '' });
  const liveGpsRef = useRef(liveGps);
  const activeBoundaryRef = useRef(activeBoundary);
  const riderCityRef = useRef(rider.city);
  useEffect(() => { liveGpsRef.current = liveGps; }, [liveGps]);
  useEffect(() => { activeBoundaryRef.current = activeBoundary; }, [activeBoundary]);
  useEffect(() => { riderCityRef.current = rider.city; }, [rider.city]);
  const riderCommRateRef = useRef(0.1);

  const normalizeAvailableJob = (raw, commRateOverride = null) => {
    const jobType = raw.jobType || raw.job_type || 'ride';
    const fare = Number(raw.fare ?? raw.delivery_fee ?? raw.total ?? 95);
    const activeCommRate = commRateOverride ?? riderCommRateRef.current ?? 0.1;
    return {
      id: raw.id,
      jobType,
      status: raw.status || raw.raw?.status || 'accepted',
      orderCode: raw.orderCode || String(raw.id || '').slice(-6).toUpperCase(),
      pickupTitle: raw.pickupTitle || raw.pickup_location || raw.pickup_address || raw.restaurant_name || 'Pickup Point',
      pickupAddress: raw.pickupAddress || raw.pickup_location || raw.pickup_address || raw.restaurant_name || 'Hyderabad',
      dropTitle: raw.dropTitle || raw.drop_location || raw.drop_address || raw.user_name || raw.receiver_name || 'Drop Point',
      dropAddress: raw.dropAddress || raw.drop_location || raw.drop_address || raw.delivery_address || 'Hyderabad',
      pickupCoords:
        (Array.isArray(raw.pickupCoords) && raw.pickupCoords) ||
        (Array.isArray(raw.pickup_coords) && raw.pickup_coords) ||
        (Array.isArray(raw.raw?.pickup_coords) && raw.raw.pickup_coords) ||
        null,
      dropCoords:
        (Array.isArray(raw.dropCoords) && raw.dropCoords) ||
        (Array.isArray(raw.drop_coords) && raw.drop_coords) ||
        (Array.isArray(raw.raw?.drop_coords) && raw.raw.drop_coords) ||
        null,
      customerName: raw.customerName || raw.user_name || raw.sender_name || 'Customer',
      customerPhone: raw.customerPhone || raw.user_phone || raw.sender_phone || '+919876543210',
      fare,
      platformFee: Number(raw.platformFee ?? (jobType === 'food' ? 0 : Math.round(fare * activeCommRate))),
      tips: Number(raw.tips || 0),
      codAmount: String(raw.payment_method || raw.payment_mode || '').toLowerCase() === 'cash' ? Number(raw.total || raw.fare || 0) : Number(raw.codAmount || 0),
      paymentMethod: raw.payment_method || raw.payment_mode || raw.paymentMethod || (jobType === 'ride' ? 'PENDING' : 'UPI'),
      distance: raw.distance || (raw.distance_km ? `${raw.distance_km} km` : '4.0 km'),
      estTime: raw.estTime || (raw.estimated_mins ? `${raw.estimated_mins} min` : '15 min'),
      otp: String(raw.otp || (jobType === 'food' ? '8375' : '7492'))
    };
  };

  // Sync with backend on mount + poll every 15s
  useEffect(() => {
    const syncRider = async () => {
      const [dashRes, ridesRes, foodRes] = await Promise.all([
        apiRequest(`/rider/${resolvedRiderId}/dashboard`),
        apiRequest('/rides'),
        apiRequest('/food/orders')
      ]);

      if (dashRes?.success && dashRes.data) {
        const d = dashRes.data;
        const liveCommRate = d.riderCommissionPct !== undefined ? Number(d.riderCommissionPct) / 100 : riderCommRateRef.current;
        riderCommRateRef.current = liveCommRate;
        if (d.rider) {
          const name = d.rider.name || authUser?.name || 'Raju Kumar';
          const b = d.rider.bankDetails || {};
          const rawAccounts = Array.isArray(b.accounts) && b.accounts.length > 0
            ? b.accounts
            : (b.accountNumber || b.bankName || b.upiId)
              ? [{
                id: 'bank_1',
                accountHolder: b.accountHolder || name,
                bankName: b.bankName || 'Bank',
                accountNumber: b.accountNumber || '',
                ifsc: b.ifscCode || b.ifsc || '',
                upiId: b.upiId || '',
                preferredMethod: b.preferredMethod || 'Bank Transfer',
                isPrimary: true
              }]
              : [];
          setSavedBanks(rawAccounts);
          const primaryAcc = rawAccounts.find((x) => x.isPrimary) || rawAccounts[0] || {};
          const accTail = primaryAcc.accountNumber ? String(primaryAcc.accountNumber).slice(-4) : '';
          const computedBankLabel = primaryAcc.bankName || accTail
            ? `${primaryAcc.bankName || 'Bank'}${accTail ? ` · •••• ${accTail}` : ''}${primaryAcc.upiId ? ' (UPI Enabled)' : ''}`
            : null;
          setRider((prev) => ({
            ...prev,
            ...d.rider,
            id: resolvedRiderId,
            shortName: name.split(' ')[0],
            bankLabel: computedBankLabel || prev.bankLabel
          }));
          if (d.rider.cashCollected !== undefined) {
            setCashCollected(Number(d.rider.cashCollected || 0));
          }
        }
        setTodayStats((prev) => ({
          ...prev,
          earnings: d.todayEarnings !== undefined ? Number(d.todayEarnings) : prev.earnings,
          compare: d.yesterdayCompare || prev.compare,
          trips: d.completedTripsToday !== undefined ? Number(d.completedTripsToday) : prev.trips,
          onlineTime: d.onlineTime || prev.onlineTime,
          incentiveCurrent: d.incentive?.current !== undefined ? Number(d.incentive.current) : prev.incentiveCurrent,
          incentiveTarget: d.incentive?.target !== undefined ? Number(d.incentive.target) : prev.incentiveTarget,
          incentivePercent: d.incentive?.percent !== undefined ? Number(d.incentive.percent) : prev.incentivePercent
        }));
        if (Array.isArray(d.highDemandAreas) && d.highDemandAreas.length > 0) {
          setHighDemandAreas(d.highDemandAreas);
        }
        if (Array.isArray(d.availableJobs)) {
          setAvailableJobs(
            d.availableJobs
              .map(normalizeAvailableJob)
              .filter((j) => !rejectedJobIds.includes(j.id))
          );
        }
        if (d.paymentQrUrl !== undefined) {
          setPaymentQrUrl(d.paymentQrUrl || '');
        }
        if (d.assignedJob) {
          const normAssigned = normalizeAvailableJob(d.assignedJob);
          const targetMode = normAssigned.jobType === 'food' ? 'food_delivery' : 'ride_progress';
          setActiveJob((prev) =>
            prev && prev.id === normAssigned.id
              ? { ...prev, ...normAssigned }
              : prev || normAssigned
          );
          setWorkflowMode((prev) => prev || targetMode);
        }
        if (Array.isArray(d.transactions)) {
          setTransactions(d.transactions);
        }
        if (Array.isArray(d.supportTickets)) {
          setSupportTickets(d.supportTickets);
        }
        if (Array.isArray(d.notifications)) {
          setNotifications((prev) => {
            const readIds = new Set(prev.filter((n) => n.read).map((n) => n.id));
            return d.notifications.map((n) => ({
              id: n.id,
              title: n.title,
              message: n.message,
              desc: n.message,
              time: n.created_at
                ? new Date(n.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                : 'Just now',
              read: Boolean(n.is_read) || readIds.has(n.id)
            }));
          });
        }
      }

      const mappedHistory = [];
      if (ridesRes?.success && Array.isArray(ridesRes.rides)) {
        ridesRes.rides
          .filter((r) => r.partner_id === resolvedRiderId || r.assigned_rider_id === resolvedRiderId)
          .forEach((r) => {
            const statusText = String(r.status || 'completed');
            const normStatus =
              statusText === 'completed' ? 'Completed' : statusText === 'cancelled' ? 'Cancelled' : 'Missed';
            const createdMs = r.created_at ? new Date(r.created_at).getTime() : Date.now();
            const grossFare = Number(r.fare ?? r.earnings ?? 0);
            const comm = Math.round(grossFare * riderCommRateRef.current);
            const netAmt = r.earnings !== undefined && r.earnings !== null ? Number(r.earnings) : Math.max(0, grossFare - comm);
            mappedHistory.push({
              id: r.id,
              type: 'rides',
              route: `${r.pickup_location || 'Pickup'} → ${r.drop_location || 'Drop'}`,
              date: r.created_at ? new Date(r.created_at).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Recent',
              createdAtMs: createdMs,
              fare: grossFare,
              amount: netAmt,
              status: normStatus,
              payment: r.payment_mode || r.payment_method || 'UPI',
              commission: comm,
              rating: r.user_rating ? Number(r.user_rating) : null
            });
          });
      }
      if (foodRes?.success && Array.isArray(foodRes.orders)) {
        foodRes.orders
          .filter((f) => f.partner_id === resolvedRiderId || f.assigned_rider_id === resolvedRiderId)
          .forEach((f) => {
            const statusText = String(f.status || 'completed');
            const normStatus =
              statusText === 'completed' || statusText === 'delivered'
                ? 'Completed'
                : statusText === 'rejected' || statusText === 'cancelled'
                  ? 'Cancelled'
                  : 'Missed';
            const createdMs = f.created_at ? new Date(f.created_at).getTime() : Date.now();
            mappedHistory.push({
              id: f.id,
              type: 'food',
              route: `${f.restaurant_name || 'Restaurant'} → ${f.delivery_address || 'Customer'}`,
              date: f.created_at ? new Date(f.created_at).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Recent',
              createdAtMs: createdMs,
              amount: Number(f.delivery_fee || f.total || 0),
              status: normStatus,
              payment: f.payment_method || 'Online',
              commission: 0,
              rating: null
            });
          });
      }
      if (mappedHistory.length > 0) {
        mappedHistory.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setHistoryRecords(mappedHistory);
      } else if (Array.isArray(dashRes?.data?.history)) {
        setHistoryRecords(dashRes.data.history);
      }
    };
    syncRider();
    const timer = setInterval(syncRider, 15000);
    return () => clearInterval(timer);
  }, [resolvedRiderId, rejectedJobIds]);

  // Real-time Socket.io listener for incoming rides, food, and parcel jobs
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;
    joinSocketRoom({ role: 'rider', riderId: rider.id });

    const onNewJob = (job) => {
      if (!rider.isOnline || !job) return;
      const jobTypeNorm = String(job.jobType || job.job_type || 'ride').toLowerCase();
      if (jobTypeNorm === 'ride') {
        const normVeh = (v) => {
          const t = String(v || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
          if (['bike', 'scooter', 'two_wheeler', '2w', 'motorcycle'].includes(t)) return 'bike';
          if (['auto', 'shared_auto', 'auto_rickshaw', 'rickshaw'].includes(t)) return 'auto';
          if (['car', 'cab', 'cab_economy', 'cab_premium', 'sedan', 'suv', 'hatchback'].includes(t)) return 'car';
          return t;
        };
        const reqVeh = normVeh(job.vehicleType || job.vehicle_type || job.raw?.vehicle_type);
        const myVeh = normVeh(rider.vehicleType);
        if (reqVeh && myVeh && reqVeh !== myVeh) return;
      }
      const gps = liveGpsRef.current;
      const boundary = activeBoundaryRef.current;
      if (gps?.active && Number.isFinite(gps.lat) && Number.isFinite(gps.lng)) {
        const gpsCheck = validateLocationAgainstBoundary(gps.label || '', [gps.lat, gps.lng], boundary);
        if (!gpsCheck.allowed) return;
        const pickupText = job.pickupAddress || job.pickup_location || job.pickup_address || job.pickupTitle || '';
        const matchesLive = doesRestaurantMatchSelectedLocation(
          pickupText,
          gps.label || riderCityRef.current || '',
          gps.label || '',
          [gps.lat, gps.lng]
        );
        if (!matchesLive) return;
      }
      const normalized = normalizeAvailableJob(job);
      setAvailableJobs((prev) => (prev.some((j) => j.id === normalized.id) ? prev : [normalized, ...prev]));
      setActiveJob((prev) => prev || normalized);
      setWorkflowMode((prev) => prev || 'incoming');
      showToast(`New ${normalized.jobType} request received!`);
    };

    const onAssignedJob = (payload) => {
      if (!payload || payload.riderId !== rider.id || !payload.job) return;
      const normalized = normalizeAvailableJob(payload.job);
      setAvailableJobs((prev) => prev.filter((j) => j.id !== normalized.id));
      setActiveJob(normalized);
      setIsRideMinimized(false);
      setWorkflowMode(normalized.jobType === 'food' ? 'food_delivery' : 'ride_progress');
      showToast(`Assigned new ${normalized.jobType} job (#${normalized.id})!`);
    };

    const onJobStatusUpdate = (payload) => {
      if (!payload?.jobId) return;
      const st = String(payload.status || '').toLowerCase();
      const takenByOther = payload.riderId && payload.riderId !== rider.id && ['accepted', 'accepted_by_rider', 'in_progress', 'in_transit'].includes(st);
      const closed = ['cancelled', 'completed', 'delivered'].includes(st);
      if (takenByOther || closed) {
        setAvailableJobs((prev) => prev.filter((j) => j.id !== payload.jobId));
        setActiveJob((prev) => {
          if (prev?.id === payload.jobId) {
            setWorkflowMode(null);
            showToast(takenByOther ? 'Job was accepted by another rider.' : `Job #${payload.jobId} was ${st}.`);
            return null;
          }
          return prev;
        });
      } else if (payload.ride) {
        const nextMethod = payload.ride.payment_method || payload.ride.payment_mode || 'PENDING';
        setActiveJob((prev) => {
          if (prev?.id !== payload.jobId) return prev;
          if (prev.paymentMethod !== nextMethod && nextMethod !== 'PENDING') {
            showToast(
              nextMethod === 'Cash'
                ? `Customer selected Cash (₹${prev.fare})`
                : `Customer paid ₹${prev.fare} via ${nextMethod}!`
            );
          }
          return {
            ...prev,
            paymentMethod: nextMethod,
            codAmount: String(nextMethod).toLowerCase() === 'cash' ? Number(prev.fare || 0) : 0
          };
        });
      }
    };

    const onRideChat = (msg) => {
      if (!msg?.jobId) return;
      setActiveJob((cur) => {
        if (cur?.id === msg.jobId) {
          setChatMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
          if (msg.senderRole === 'customer' || msg.senderRole === 'vendor') {
            setUnreadChatCount((c) => c + 1);
            showToast(`💬 ${msg.senderName || 'Message'}: ${msg.text}`);
          }
        }
        return cur;
      });
    };

    const onCallAlert = (alert) => {
      if (!alert?.jobId || (alert.callerRole !== 'customer' && alert.callerRole !== 'vendor')) return;
      setActiveJob((cur) => {
        if (cur?.id === alert.jobId) {
          setIncomingCallAlert(alert);
          showToast(`📞 ${alert.callerName || 'Customer'} is calling you!`);
        }
        return cur;
      });
    };

    const onRiderNotification = (ntf) => {
      if (!ntf?.title) return;
      const item = {
        id: ntf.id || `ntf_${Date.now()}`,
        title: ntf.title,
        message: ntf.message || '',
        desc: ntf.message || '',
        time: ntf.created_at
          ? new Date(ntf.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          : 'Just now',
        read: false
      };
      setNotifications((prev) => (prev.some((x) => x.id === item.id) ? prev : [item, ...prev]));
      if (ntf.cashCollected !== undefined) {
        setCashCollected(Number(ntf.cashCollected));
      }
      showToast(`🔔 ${ntf.title}: ${ntf.message || ''}`);
    };

    socket.on('job:new', onNewJob);
    socket.on('job:assigned', onAssignedJob);
    socket.on('job:status_update', onJobStatusUpdate);
    socket.on('ride:chat', onRideChat);
    socket.on('ride:call_alert', onCallAlert);
    socket.on('rider:notification', onRiderNotification);
    return () => {
      socket.off('job:new', onNewJob);
      socket.off('job:assigned', onAssignedJob);
      socket.off('job:status_update', onJobStatusUpdate);
      socket.off('ride:chat', onRideChat);
      socket.off('ride:call_alert', onCallAlert);
      socket.off('rider:notification', onRiderNotification);
    };
  }, [rider.id, rider.isOnline]);

  useEffect(() => {
    setChatMessages([]);
    setUnreadChatCount(0);
    setIncomingCallAlert(null);
  }, [activeJob?.id]);

  // Live Rider GPS Tracking when ON DUTY
  useEffect(() => {
    if (!rider.isOnline || typeof navigator === 'undefined' || !navigator.geolocation) {
      setLiveGps({ lat: null, lng: null, label: '', active: false, statusText: '' });
      return;
    }
    let active = true;
    let lastGeocodedKey = '';
    let hasSyncedAfterGps = false;

    const handleGpsPosition = async (pos) => {
      if (!active) return;
      const lat = Number(pos.coords.latitude.toFixed(5));
      const lng = Number(pos.coords.longitude.toFixed(5));
      const geoKey = `${lat.toFixed(2)},${lng.toFixed(2)}`;
      let address = '';
      if (geoKey !== lastGeocodedKey) {
        lastGeocodedKey = geoKey;
        const geo = await reverseGeocodeCoords(lat, lng).catch(() => null);
        address = geo?.shortLabel || geo?.address || '';
      }
      if (!active) return;
      setLiveGps((p) => ({
        lat,
        lng,
        label: address || p.label || '',
        active: true,
        statusText: ''
      }));
      await apiRequest(`/rider/${rider.id}/location`, {
        method: 'PUT',
        body: JSON.stringify({
          lat,
          lng,
          address: address || undefined,
          orderId: activeJob?.id || null
        })
      });
      // Immediately refresh availableJobs once real GPS is sent to backend
      if (!hasSyncedAfterGps && active) {
        hasSyncedAfterGps = true;
        const dashRes = await apiRequest(`/rider/${resolvedRiderId}/dashboard`);
        if (dashRes?.success && dashRes.data && Array.isArray(dashRes.data.availableJobs) && active) {
          setAvailableJobs(
            dashRes.data.availableJobs
              .map(normalizeAvailableJob)
              .filter((j) => !rejectedJobIds.includes(j.id))
          );
        }
      }
    };

    const handleGpsError = (err) => {
      if (!active) return;
      if (err?.code === 1) {
        setLiveGps({ lat: null, lng: null, label: '', active: false, statusText: 'Location permission denied' });
      } else {
        setLiveGps((p) => ({ ...p, active: false, statusText: 'Detecting GPS location...' }));
      }
    };

    // Fast initial fix (works reliably on desktop/Wi-Fi without high-accuracy timeout)
    navigator.geolocation.getCurrentPosition(handleGpsPosition, handleGpsError, {
      enableHighAccuracy: false,
      maximumAge: 60000,
      timeout: 10000
    });

    const watchId = navigator.geolocation.watchPosition(handleGpsPosition, handleGpsError, {
      enableHighAccuracy: false,
      maximumAge: 15000,
      timeout: 15000
    });
    return () => {
      active = false;
      navigator.geolocation.clearWatch(watchId);
    };
  }, [rider.isOnline, resolvedRiderId]);

  const handleToggleDuty = async () => {
    const nextOnline = !rider.isOnline;
    const res = await apiRequest(`/rider/${rider.id}/duty`, {
      method: 'PUT',
      body: JSON.stringify({ isOnline: nextOnline })
    });
    if (res && !res.success) {
      showToast(res.message || 'Cannot change duty status');
      return;
    }
    setRider((prev) => ({ ...prev, isOnline: nextOnline }));
    showToast(nextOnline ? 'You are now ON DUTY — receiving live jobs' : 'You are OFF DUTY');
  };

  const triggerIncomingJob = (jobType) => {
    if (!rider.isOnline) {
      showToast('Switch ON DUTY first to receive jobs!');
      return;
    }
    const sample =
      jobType === 'food'
        ? {
          id: 'job_fd_' + Date.now(),
          jobType: 'food',
          orderCode: 'FD28491',
          pickupTitle: 'Paradise Biryani',
          pickupAddress: 'Miyapur, Hyderabad',
          dropTitle: 'Anil Kumar',
          dropAddress: 'Kukatpally, Hyderabad',
          customerName: 'Anil Kumar',
          fare: 95,
          platformFee: 0,
          tips: 20,
          codAmount: 0,
          distance: '4.1 km',
          estTime: '16 min',
          otp: '8375'
        }
        : jobType === 'parcel'
          ? {
            id: 'job_prc_' + Date.now(),
            jobType: 'parcel',
            pickupTitle: 'Miyapur, Hyderabad',
            pickupAddress: 'Miyapur, Hyderabad',
            dropTitle: 'Gachibowli, Hyderabad',
            dropAddress: 'Gachibowli, Hyderabad',
            customerName: 'Anil Kumar',
            fare: 85,
            platformFee: 9,
            tips: 0,
            distance: '6.0 km',
            estTime: '20 min',
            otp: '6192'
          }
          : {
            id: 'job_rd_' + Date.now(),
            jobType: 'ride',
            pickupTitle: 'Miyapur Metro Station',
            pickupAddress: 'Miyapur, Hyderabad',
            dropTitle: 'Kukatpally Bus Stop',
            dropAddress: 'Kukatpally, Hyderabad',
            customerName: 'Sri Latha',
            fare: 156,
            platformFee: 15,
            tips: 0,
            distance: '5.4 km',
            estTime: '18 min',
            otp: '7492'
          };
    setActiveJob(sample);
    setWorkflowMode('incoming');
  };

  const handleAcceptJob = async () => {
    if (!activeJob) return;
    const res = await apiRequest(`/rider/jobs/${activeJob.id}/accept`, {
      method: 'POST',
      body: JSON.stringify({ jobType: activeJob.jobType, riderId: rider.id })
    });
    if (res && !res.success) {
      showToast(res.message || 'Could not accept job');
      setAvailableJobs((prev) => prev.filter((j) => j.id !== activeJob.id));
      setWorkflowMode(null);
      setActiveJob(null);
      return;
    }
    setAvailableJobs((prev) => prev.filter((j) => j.id !== activeJob.id));
    setIsRideMinimized(false);
    setWorkflowMode(activeJob.jobType === 'food' ? 'food_delivery' : 'ride_progress');
  };

  const handleRejectJob = async (reason) => {
    const job = activeJob;
    setWorkflowMode(null);
    setActiveJob(null);
    if (job?.id) {
      setRejectedJobIds((prev) => (prev.includes(job.id) ? prev : [...prev, job.id]));
      setAvailableJobs((prev) => prev.filter((j) => j.id !== job.id));
      await apiRequest(`/rider/jobs/${job.id}/reject`, {
        method: 'POST',
        body: JSON.stringify({
          jobType: job.jobType,
          riderId: rider.id,
          reason: reason === 'timeout' ? 'Timed out' : 'Rejected by rider'
        })
      });
    }
    showToast(reason === 'timeout' ? 'Request timed out — reassigned' : 'Request rejected');
  };

  const handleCancelActiveJob = async (cancelReason) => {
    const job = activeJob;
    setWorkflowMode(null);
    setActiveJob(null);
    if (job?.id) {
      if (job.jobType === 'ride') {
        await apiRequest(`/rides/${job.id}/status`, {
          method: 'PUT',
          body: JSON.stringify({ status: 'cancelled', reason: cancelReason })
        });
      }
      await apiRequest(`/rider/jobs/${job.id}/stage`, {
        method: 'PUT',
        body: JSON.stringify({ jobType: job.jobType, stage: 'cancelled', reason: cancelReason })
      });
      setHistoryRecords((prev) => [
        {
          id: job.id,
          type: job.jobType === 'food' ? 'food' : 'rides',
          route: `${job.pickupTitle} → ${job.dropTitle}`,
          date: 'Just now',
          createdAtMs: Date.now(),
          amount: 0,
          status: 'Cancelled',
          payment: '-',
          commission: 0,
          rating: null
        },
        ...prev
      ]);
    }
    showToast(`Trip cancelled: ${cancelReason || 'Cancelled'}`);
  };

  const handleCompleteWorkflow = async (cashConfirmed = false) => {
    if (!activeJob) return;
    const rawMethod = String(activeJob.paymentMethod || 'PENDING').toUpperCase();
    const paymentMode = cashConfirmed || activeJob.codAmount > 0 || rawMethod === 'CASH' ? 'Cash' : rawMethod;
    const res = await apiRequest(`/rider/jobs/${activeJob.id}/complete`, {
      method: 'POST',
      body: JSON.stringify({
        jobType: activeJob.jobType,
        riderId: rider.id,
        fare: activeJob.fare,
        platformFee: activeJob.platformFee ?? (activeJob.jobType === 'food' ? 0 : 15),
        tips: activeJob.tips || 0,
        paymentMode,
        cashConfirmed,
        pickup: activeJob.pickupTitle,
        drop: activeJob.dropTitle
      })
    });
    if (res && !res.success) {
      showToast(res.message || 'Failed to complete trip');
      return;
    }

    if (res?.walletBalance !== undefined) {
      setRider((prev) => ({ ...prev, walletBalance: Number(res.walletBalance) }));
    }
    if (res?.cashCollected !== undefined) {
      setCashCollected(Number(res.cashCollected));
    } else if (paymentMode === 'Cash') {
      const fee = res?.platformFee ?? activeJob.platformFee ?? Math.round((activeJob.fare || 0) * riderCommRateRef.current);
      setCashCollected((c) => c + Number(fee));
    }
    const fee = res?.platformFee ?? activeJob.platformFee ?? (activeJob.jobType === 'food' ? 0 : Math.round((activeJob.fare || 0) * riderCommRateRef.current));
    const net = (res?.fare ?? activeJob.fare ?? 0) - fee + (activeJob.tips || 0);
    setCompletedSummary({
      jobType: activeJob.jobType,
      fare: res?.fare ?? activeJob.fare,
      platformFee: fee,
      tips: activeJob.tips || 0,
      netEarnings: res?.netEarnings ?? net,
      paymentMode: res?.paymentMode || paymentMode,
      walletAlreadySynced: res?.walletBalance !== undefined
    });
    setWorkflowMode('completed');
  };

  const handleFinishCompleted = () => {
    if (completedSummary) {
      const isCash = String(completedSummary.paymentMode || '').toUpperCase() === 'CASH';
      setRider((prev) => ({
        ...prev,
        walletBalance: completedSummary.walletAlreadySynced || isCash
          ? prev.walletBalance
          : prev.walletBalance + completedSummary.netEarnings,
        totalTrips: prev.totalTrips + 1
      }));
      setTodayStats((prev) => ({
        ...prev,
        earnings: prev.earnings + completedSummary.netEarnings,
        trips: prev.trips + 1,
        incentiveCurrent: Math.min(prev.incentiveTarget, prev.incentiveCurrent + 50)
      }));
      setTransactions((prev) => [
        {
          id: 'tx_' + Date.now(),
          type: isCash ? 'debit' : 'credit',
          category: completedSummary.jobType === 'food'
            ? 'Food Delivery Earnings'
            : isCash
              ? 'Cash Ride Commission Due'
              : 'Trip Earnings',
          title: completedSummary.jobType === 'food'
            ? 'Food Delivery Earnings'
            : isCash
              ? 'Cash Trip Fee (Due to V RIDE)'
              : 'Trip Earnings',
          date: 'Just now',
          amount: isCash ? completedSummary.platformFee : completedSummary.netEarnings
        },
        ...prev
      ]);
      setHistoryRecords((prev) => [
        {
          id: activeJob?.id || 'h_' + Date.now(),
          type: completedSummary.jobType === 'food' ? 'food' : 'rides',
          route: `${activeJob?.pickupTitle || 'Pickup'} → ${activeJob?.dropTitle || 'Drop'}`,
          date: 'Just now',
          createdAtMs: Date.now(),
          amount: completedSummary.netEarnings,
          status: 'Completed',
          payment: completedSummary.paymentMode || 'UPI',
          commission: completedSummary.platformFee,
          rating: 5.0
        },
        ...prev
      ]);
    }
    setWorkflowMode(null);
    setActiveJob(null);
    setCompletedSummary(null);
    showToast('Earnings & Wallet updated!');
  };

  const [cashCollected, setCashCollected] = useState(0);
  const [riderLanguage, setRiderLanguage] = useState(savedSettings.language);
  const [notifEnabled, setNotifEnabled] = useState(savedSettings.notifEnabled);
  const [batterySaver, setBatterySaver] = useState(savedSettings.batterySaver);

  const openWithdrawModal = (mode = 'bank') => {
    const avail = Math.max(0, Number(rider.walletBalance || 0));
    const hasRegBank = Boolean(rider.bankDetails?.accountNumberMasked || rider.bankDetails?.accountNumber);
    setWithdrawMode(mode);
    setUseRegisteredBank(hasRegBank);
    setWithdrawAmount(avail >= 100 ? String(Math.min(avail, 500)) : String(avail || 100));
    setWithdrawError('');
    setShowWithdrawModal(true);
  };

  const handleWithdraw = async () => {
    const amt = Number(withdrawAmount);
    const avail = Number(rider.walletBalance || 0);
    if (!Number.isFinite(amt) || amt < 100) {
      setWithdrawError('Minimum withdrawal amount is ₹100.');
      return;
    }
    if (amt > avail) {
      setWithdrawError(`Insufficient balance. You can withdraw up to ₹${avail}.`);
      return;
    }

    let destination = '';
    let bankAccPayload = '';
    let ifscPayload = '';
    const regBank = rider.bankDetails;
    const hasRegBank = Boolean(regBank?.accountNumberMasked || regBank?.accountNumber);

    if (withdrawMode === 'upi') {
      const cleanUpi = withdrawUpi.trim();
      if (!cleanUpi || !cleanUpi.includes('@')) {
        setWithdrawError('Please enter a valid UPI ID (e.g. name@okaxis).');
        return;
      }
      destination = `UPI (${cleanUpi})`;
      bankAccPayload = cleanUpi;
      ifscPayload = 'UPI';
    } else if (useRegisteredBank && hasRegBank) {
      const masked = regBank.accountNumberMasked || `····${String(regBank.accountNumber || '').slice(-4)}`;
      destination = `${regBank.bankName || 'Registered Bank'} (${masked})`;
      bankAccPayload = regBank.accountNumber || masked;
      ifscPayload = regBank.ifscCode || '';
    } else {
      const cleanAcc = withdrawBankAccount.trim();
      const cleanIfsc = withdrawIfsc.trim().toUpperCase();
      if (!cleanAcc || cleanAcc.length < 6 || !cleanIfsc || cleanIfsc.length < 6) {
        setWithdrawError('Please enter valid Bank Account Number and IFSC Code.');
        return;
      }
      destination = `${withdrawBankName.trim() ? `${withdrawBankName.trim()} ` : 'Bank '}(···· ${cleanAcc.slice(-4)})`;
      bankAccPayload = cleanAcc;
      ifscPayload = cleanIfsc;
    }

    setWithdrawError('');
    setWithdrawSubmitting(true);
    const res = await apiRequest(`/rider/${rider.id}/withdraw`, {
      method: 'POST',
      body: JSON.stringify({
        amount: amt,
        destination,
        bankAccount: bankAccPayload,
        ifsc: ifscPayload
      })
    });
    setWithdrawSubmitting(false);
    if (res && !res.success) {
      setWithdrawError(res.message || 'Withdrawal failed.');
      return;
    }

    setRider((prev) => ({
      ...prev,
      walletBalance: res?.walletBalance ?? (prev.walletBalance - amt),
      bankLabel: destination
    }));
    if (res?.payout) {
      setPayoutsList((prev) => [res.payout, ...prev]);
    }
    if (res?.transaction) {
      setTransactions((prev) => [res.transaction, ...prev]);
    } else {
      setTransactions((prev) => [
        { id: 'tx_w_' + Date.now(), type: 'debit', category: 'Withdrawal', title: `Withdrawal to ${destination}`, date: 'Just now', amount: amt, status: 'pending' },
        ...prev
      ]);
    }
    setShowWithdrawModal(false);
    showToast(`₹${amt} withdrawal request submitted (Pending Admin Approval)!`);
  };

  const handleSettleCash = async () => {
    if (cashCollected <= 0) return showToast('No pending platform commission to settle');
    const applySettlement = async (method) => {
      const res = await apiRequest(`/rider/${rider.id}/settle-cash`, {
        method: 'POST',
        body: JSON.stringify({ amount: cashCollected, method })
      });
      if (!res?.success) {
        return showToast(res?.message || 'Failed to settle cash commission');
      }
      setCashCollected(Number(res.cashCollected ?? 0));
      if (res.walletBalance !== undefined) {
        setRider((prev) => ({ ...prev, walletBalance: Number(res.walletBalance) }));
      }
      if (res.transaction) {
        setTransactions((prev) => [res.transaction, ...prev]);
      }
      showToast(`₹${cashCollected} platform commission settled to V RIDE!`);
    };

    if (rider.walletBalance >= cashCollected) {
      await applySettlement('wallet');
    } else {
      openRazorpayCheckout({
        amount: cashCollected,
        name: 'V RIDE Platform Settlement',
        description: `Settle ₹${cashCollected} Cash Ride Commission to V RIDE`,
        purpose: 'service_payment',
        user: { id: rider.id, name: rider.name, phone: rider.phone },
        onSuccess: () => applySettlement('razorpay'),
        onFailure: (errMsg) => showToast(errMsg || 'Settlement payment cancelled')
      });
    }
  };

  const handleTriggerSos = async () => {
    setSosConfirming(true);
    const sendSos = async (lat, lng) => {
      const res = await apiRequest('/rider/sos', {
        method: 'POST',
        body: JSON.stringify({ riderId: rider.id, lat, lng, note: 'Rider triggered Emergency SOS' })
      });
      setSosConfirming(false);
      if (res?.success || res === null) {
        showToast('Emergency SOS recorded & live GPS shared with V RIDE Support!');
      }
    };

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => sendSos(pos.coords.latitude, pos.coords.longitude),
        () => sendSos(17.4948, 78.3578),
        { timeout: 3000 }
      );
    } else {
      sendSos(17.4948, 78.3578);
    }
  };

  const navTabs = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'wallet', label: 'Wallet', icon: Wallet },
    { id: 'history', label: 'History', icon: Clock },
    { id: 'profile', label: 'Profile', icon: User }
  ];

  const filteredHistory = historyRecords.filter((h) => {
    if (historyTab !== 'all' && h.type !== historyTab) return false;
    if (historyStatusFilter !== 'All Status' && h.status !== historyStatusFilter) return false;
    if (h.createdAtMs) {
      const now = Date.now();
      if (historyDateFilter === 'Last 7 Days' && now - h.createdAtMs > 7 * 86400000) return false;
      if (historyDateFilter === 'Last 30 Days' && now - h.createdAtMs > 30 * 86400000) return false;
      if (historyDateFilter === 'Custom Date' && customHistoryDate) {
        const dStr = new Date(h.createdAtMs).toISOString().slice(0, 10);
        if (dStr !== customHistoryDate) return false;
      }
    }
    return true;
  });

  const riderInitials = (rider.name || 'RK')
    .split(' ')
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const weekEarnings = transactions
    .filter((t) => t.type === 'credit')
    .filter((t) => !t.created_at || Date.now() - new Date(t.created_at).getTime() <= 7 * 86400000)
    .reduce((s, t) => s + Number(t.amount || 0), 0);
  const monthEarnings = transactions
    .filter((t) => t.type === 'credit')
    .filter((t) => !t.created_at || Date.now() - new Date(t.created_at).getTime() <= 30 * 86400000)
    .reduce((s, t) => s + Number(t.amount || 0), 0);

  const handleSaveVehicle = async () => {
    if (!rider.vehicleModel.trim() || !rider.vehicleNumber.trim()) {
      showToast('Enter both vehicle model and registration number');
      return;
    }
    const res = await apiRequest(`/rider/${rider.id}/profile`, {
      method: 'PUT',
      body: JSON.stringify({ vehicleModel: rider.vehicleModel.trim(), vehicleNumber: rider.vehicleNumber.trim() })
    });
    if (res && !res.success) {
      showToast(res.message || 'Failed to save vehicle details');
      return;
    }
    setShowVehicleForm(false);
    showToast('Vehicle details saved!');
  };

  const handleSaveBank = async () => {
    const cleanAcc = withdrawBankAccount.trim();
    const cleanIfsc = withdrawIfsc.trim().toUpperCase();
    const cleanBank = withdrawBankName.trim() || 'Bank';
    if (!cleanAcc && !withdrawUpi.trim() && !rider.bankLabel.trim()) {
      showToast('Enter valid Bank / UPI details');
      return;
    }
    const nextBankDetails = cleanAcc
      ? {
        bankName: cleanBank,
        accountHolder: rider.name || 'Rider',
        accountNumber: cleanAcc,
        accountNumberMasked: `••••${cleanAcc.slice(-4)}`,
        ifscCode: cleanIfsc
      }
      : rider.bankDetails;
    if (nextBankDetails) {
      setRider((p) => ({ ...p, bankDetails: nextBankDetails }));
    }
    try { localStorage.setItem(bankStorageKey, rider.bankLabel.trim()); } catch { }
    await apiRequest(`/rider/${rider.id}/profile`, {
      method: 'PUT',
      body: JSON.stringify({ name: rider.name, phone: rider.phone, bankDetails: nextBankDetails })
    });
    setProfileModal(null);
    showToast('Bank / UPI updated!');
  };

  const handleSaveSettings = (nextLang, nextNotif, nextBattery) => {
    setRiderLanguage(nextLang);
    setNotifEnabled(nextNotif);
    setBatterySaver(nextBattery);
    try {
      localStorage.setItem(settingsStorageKey, JSON.stringify({ language: nextLang, notifEnabled: nextNotif, batterySaver: nextBattery }));
    } catch { }
    showToast('Rider settings saved!');
  };

  const handleSubmitRiderTicket = async (e) => {
    e.preventDefault();
    if (!supportSubject.trim() || !supportMessage.trim()) return;
    setSupportSubmitting(true);
    const res = await apiRequest('/support/ticket', {
      method: 'POST',
      body: JSON.stringify({
        userId: rider.id,
        userName: rider.name,
        role: 'rider',
        category: supportCategory,
        subject: supportSubject.trim(),
        message: supportMessage.trim()
      })
    });
    setSupportSubmitting(false);
    if (res && !res.success) {
      showToast(res.message || 'Failed to submit ticket');
      return;
    }
    const created = res?.ticket || res?.data || {
      id: 'tkt_' + Date.now(),
      category: supportCategory,
      subject: supportSubject.trim(),
      status: 'open'
    };
    setSupportTickets((prev) => [created, ...prev]);
    setSupportSubject('');
    setSupportMessage('');
    showToast('Support ticket submitted!');
  };

  return (
    <div className="min-h-screen bg-[#F5F6F8] text-gray-900 flex flex-col select-none">
      {toast && (
        <div className="fixed top-16 right-4 z-50 bg-[#10151F] text-[#FFD000] px-4 py-2.5 rounded-2xl shadow-xl text-xs font-black border border-[#FFD000]/40">
          {toast}
        </div>
      )}

      {/* FIXED COMMON HEADER */}
      <PartnerHeader
        roleLabel="RIDER PARTNER"
        userName={`${rider.name} · ${rider.vehicleType}`}
        notifications={notifications}
        onMarkAllRead={() => setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))}
        onToggleMenu={() => setMenuOpen((prev) => !prev)}
        onLogout={onLogout}
        rightSlot={
          <span className={`hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black ${rider.isOnline ? 'bg-emerald-500 text-black' : 'bg-gray-700 text-gray-300'
            }`}>
            ● {rider.isOnline ? 'ON DUTY' : 'OFF DUTY'}
          </span>
        }
      />

      <div className="flex-1 flex flex-col md:flex-row">
        {/* Mobile Slide-Out Menu Drawer */}
        {menuOpen && (
          <div className="fixed inset-0 z-50 flex md:hidden" onClick={() => setMenuOpen(false)}>
            <div className="fixed inset-0 bg-black/50 backdrop-blur-[1px]" />
            <aside
              className="relative z-10 w-64 max-w-[80vw] bg-[#10151F] text-white flex flex-col p-4 space-y-2 shadow-2xl h-full"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between pb-3 border-b border-white/10">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-[#FFD000] text-[#10151F] flex items-center justify-center font-black text-base">
                    V
                  </div>
                  <div>
                    <span className="font-black text-sm tracking-wider block leading-none">V RIDE</span>
                    <span className="text-[10px] text-gray-400 font-semibold">{rider.name}</span>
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
              <div className="space-y-1 flex-1 pt-1">
                {navTabs.map((t) => {
                  const Icon = t.icon;
                  const active = activeTab === t.id && !workflowMode;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        switchTab(t.id);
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
              </div>
              <div className="pt-3 border-t border-white/10 space-y-2">
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black ${rider.isOnline ? 'bg-emerald-500/20 text-emerald-400' : 'bg-gray-700 text-gray-300'}`}>
                  ● {rider.isOnline ? 'ON DUTY' : 'OFF DUTY'}
                </span>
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
              </div>
            </aside>
          </div>
        )}

        {/* Desktop/Tablet Sidebar */}
        <aside className="hidden md:flex md:w-60 bg-[#10151F] text-white flex-col p-4 space-y-1.5 shrink-0">
          {navTabs.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id && !workflowMode;
            return (
              <button
                key={t.id}
                onClick={() => switchTab(t.id)}
                className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-3 transition ${active ? 'bg-[#FFD000] text-black font-black' : 'text-gray-300 hover:bg-white/10'
                  }`}
              >
                <Icon className="w-4 h-4" />
                <span>{t.label}</span>
              </button>
            );
          })}
          <div className="pt-4 mt-4 border-t border-white/10">
            <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-gray-400">
              {rider.isOnline ? 'Listening for live jobs...' : 'Go On Duty to receive jobs'}
            </p>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 max-w-4xl w-full mx-auto pb-24 md:pb-8">
          {/* Compact Ongoing Ride Banner when minimized to Home / other tabs */}
          {isRideMinimized && activeJob && (workflowMode === 'ride_progress' || workflowMode === 'food_delivery') && (
            <div className="px-4 pt-3">
              <button
                type="button"
                onClick={() => setIsRideMinimized(false)}
                className="w-full p-3 rounded-2xl bg-[#10151F] text-white border border-[#FFD000]/60 shadow-md flex items-center justify-between gap-3 cursor-pointer hover:bg-gray-900 transition"
              >
                <div className="flex items-center gap-2.5 min-w-0 text-left">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                  <div className="min-w-0">
                    <span className="text-[10px] font-black uppercase tracking-wider text-[#FFD000] block">
                      Ongoing {activeJob.jobType === 'food' ? 'Food Delivery' : activeJob.jobType === 'parcel' ? 'Parcel' : 'Ride'} · ₹{activeJob.fare}
                    </span>
                    <span className="text-xs font-bold text-gray-200 truncate block">
                      {activeJob.pickupTitle} → {activeJob.dropTitle}
                    </span>
                  </div>
                </div>
                <span className="px-3 py-1.5 rounded-xl bg-[#FFD000] text-black font-black text-[11px] shrink-0">
                  Resume →
                </span>
              </button>
            </div>
          )}

          {/* WORKFLOW SCREENS (Pages 5, 6, 7, 8) */}
          {!isRideMinimized && workflowMode === 'incoming' && activeJob && (
            <div className="p-4">
              <IncomingRequestScreen
                job={activeJob}
                onAccept={handleAcceptJob}
                onReject={handleRejectJob}
              />
            </div>
          )}

          {!isRideMinimized && workflowMode === 'ride_progress' && activeJob && (
            <div className="p-4">
              <RideInProgressScreen
                job={activeJob}
                riderCoords={liveGps?.active && Number.isFinite(liveGps.lat) ? [liveGps.lat, liveGps.lng] : null}
                paymentQrUrl={paymentQrUrl}
                onMinimize={() => setIsRideMinimized(true)}
                onComplete={handleCompleteWorkflow}
                onCancel={handleCancelActiveJob}
                chatMessages={chatMessages.filter((m) => m.jobId === activeJob?.id)}
                unreadChatCount={unreadChatCount}
                incomingCallAlert={incomingCallAlert}
                onClearUnread={() => setUnreadChatCount(0)}
                onDismissCallAlert={() => setIncomingCallAlert(null)}
                onSendChat={(text) => {
                  const clean = String(text || '').trim();
                  if (!clean || !activeJob?.id) return;
                  const socket = getSocket();
                  const msg = {
                    id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                    jobId: activeJob.id,
                    jobType: activeJob.jobType || 'ride',
                    senderRole: 'rider',
                    senderName: rider.name || 'Driver',
                    text: clean,
                    timestamp: new Date().toISOString()
                  };
                  socket?.emit('ride:chat', msg);
                  setChatMessages((prev) => [...prev, msg]);
                }}
                onSendCallAlert={() => {
                  if (!activeJob?.id) return;
                  getSocket()?.emit('ride:call_alert', {
                    jobId: activeJob.id,
                    callerRole: 'rider',
                    callerName: rider.name || 'Driver',
                    callerPhone: rider.phone || ''
                  });
                }}
              />
            </div>
          )}

          {workflowMode === 'food_delivery' && activeJob && (
            <div className="p-4">
              <FoodDeliveryScreen
                job={activeJob}
                onComplete={handleCompleteWorkflow}
                chatMessages={chatMessages.filter((m) => m.jobId === activeJob?.id)}
                unreadChatCount={unreadChatCount}
                incomingCallAlert={incomingCallAlert}
                onClearUnread={() => setUnreadChatCount(0)}
                onDismissCallAlert={() => setIncomingCallAlert(null)}
                onSendChat={(text) => {
                  const clean = String(text || '').trim();
                  if (!clean || !activeJob?.id) return;
                  const msg = {
                    id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                    jobId: activeJob.id,
                    jobType: 'food',
                    senderRole: 'rider',
                    senderName: rider.name || 'Rider',
                    text: clean,
                    timestamp: new Date().toISOString()
                  };
                  getSocket()?.emit('ride:chat', msg);
                  setChatMessages((prev) => [...prev, msg]);
                }}
                onSendCallAlert={() => {
                  if (!activeJob?.id) return;
                  getSocket()?.emit('ride:call_alert', {
                    jobId: activeJob.id,
                    callerRole: 'rider',
                    callerName: rider.name || 'Rider',
                    callerPhone: rider.phone || ''
                  });
                }}
              />
            </div>
          )}

          {workflowMode === 'completed' && completedSummary && (
            <div className="p-4">
              <TripCompletedScreen
                summary={completedSummary}
                onDone={handleFinishCompleted}
              />
            </div>
          )}

          {/* DEDICATED SUB-PAGES (Documents, Vehicle, Bank, Ratings, Settings, Support, Demand, Earnings, Job Details) */}
          {(!workflowMode || isRideMinimized) && selectedHistoryItem && (
            <div className="p-4 space-y-4">
              <button
                type="button"
                onClick={() => setSelectedHistoryItem(null)}
                className="flex items-center gap-1.5 text-xs font-black text-gray-700"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to History</span>
              </button>
              <div className="bg-white rounded-3xl border border-gray-200 p-5 space-y-4 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-black text-base text-gray-900">Job Details</h2>
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                    selectedHistoryItem.status === 'Completed'
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-red-100 text-red-700'
                  }`}>
                    {selectedHistoryItem.status}
                  </span>
                </div>

                {(() => {
                  const parts = String(selectedHistoryItem.route || '').split('→').map((s) => s.trim());
                  const pickupText = parts[0] || selectedHistoryItem.route;
                  const dropText = parts[1] || '';
                  return (
                    <div className="bg-gray-50 rounded-2xl p-3.5 border border-gray-100 space-y-2.5 text-xs">
                      <div className="flex items-start gap-2.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 mt-1 shrink-0" />
                        <div className="min-w-0">
                          <span className="text-[10px] font-bold uppercase text-gray-400 block">Pickup</span>
                          <p className="font-bold text-gray-900 leading-snug">{pickupText}</p>
                        </div>
                      </div>
                      {dropText && (
                        <div className="flex items-start gap-2.5">
                          <span className="w-2.5 h-2.5 rounded-full bg-red-500 mt-1 shrink-0" />
                          <div className="min-w-0">
                            <span className="text-[10px] font-bold uppercase text-gray-400 block">Drop</span>
                            <p className="font-bold text-gray-900 leading-snug">{dropText}</p>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}

                <div className="space-y-2.5 text-xs">
                  <div className="flex justify-between gap-3 py-1.5 border-b border-gray-100">
                    <span className="text-gray-500 shrink-0">Date &amp; Time</span>
                    <span className="font-bold text-gray-900 text-right">{selectedHistoryItem.date}</span>
                  </div>
                  <div className="flex justify-between gap-3 py-1.5 border-b border-gray-100">
                    <span className="text-gray-500 shrink-0">Payment Mode</span>
                    <span className="font-bold text-gray-900 text-right">{selectedHistoryItem.payment}</span>
                  </div>
                  <div className="flex justify-between gap-3 py-1.5 border-b border-gray-100">
                    <span className="text-gray-500 shrink-0">Trip Fare</span>
                    <span className="font-bold text-gray-900 text-right">₹{selectedHistoryItem.fare ?? selectedHistoryItem.amount}</span>
                  </div>
                  <div className="flex justify-between gap-3 py-1.5 border-b border-gray-100">
                    <span className="text-gray-500 shrink-0">Platform Commission</span>
                    <span className="font-bold text-red-600 text-right">-₹{selectedHistoryItem.commission}</span>
                  </div>
                  <div className="flex justify-between items-center gap-3 py-2.5 bg-yellow-50 border border-yellow-200 px-3.5 rounded-xl">
                    <span className="font-black text-gray-900">Net Earnings</span>
                    <span className="font-black text-base text-gray-900">₹{selectedHistoryItem.amount}</span>
                  </div>
                  {selectedHistoryItem.rating && (
                    <div className="flex justify-between gap-3 py-1.5">
                      <span className="text-gray-500">Customer Rating</span>
                      <span className="font-black text-amber-600">★ {selectedHistoryItem.rating}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {(!workflowMode || isRideMinimized) && !selectedHistoryItem && profileModal && (
            <div className="p-4 space-y-4">
              <button
                type="button"
                onClick={() => setProfileModal(null)}
                className="flex items-center gap-1.5 text-xs font-black text-gray-700"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </button>

              <div className="bg-white rounded-3xl border border-gray-200 p-5 space-y-3 shadow-xs">
                <h2 className="font-black text-base uppercase text-gray-900">{profileModal}</h2>

                {profileModal === 'documents' && (() => {
                  const docsObj = rider.documents && typeof rider.documents === 'object' ? rider.documents : {};
                  const docLabels = {
                    drivingLicense: { title: 'Driving License', sub: 'Valid 2W/3W/4W Commercial & Personal DL' },
                    license: { title: 'Driving License', sub: 'Valid Driving Licence' },
                    rc: { title: 'Vehicle RC', sub: 'Registration Certificate' },
                    vehicleRc: { title: 'Vehicle RC', sub: 'Registration Certificate' },
                    idProof: { title: 'Aadhaar / ID Proof', sub: 'Government Identity Verification' },
                    aadhaar: { title: 'Aadhaar Card', sub: 'Government Identity Verification' },
                    pan: { title: 'PAN Card', sub: 'Tax & Payout KYC' },
                    insurance: { title: 'Vehicle Insurance', sub: 'Active Third-Party / Comprehensive Policy' },
                    selfie: { title: 'Partner Photo / Selfie', sub: 'Profile Identity Verification' },
                    photo: { title: 'Partner Photo', sub: 'Profile Identity Verification' }
                  };
                  const rawEntries = Object.entries(docsObj).filter(([, val]) => Boolean(val));
                  const docList = rawEntries.length > 0
                    ? rawEntries.map(([key, val]) => {
                        const meta = docLabels[key] || {
                          title: key.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()).trim(),
                          sub: 'Submitted Partner Document'
                        };
                        const url = typeof val === 'string' ? val : (val?.url || val?.fileUrl || val?.dataUrl || '');
                        return {
                          key,
                          title: meta.title,
                          sub: meta.sub,
                          url,
                          status: rider.status === 'approved' ? 'Verified' : 'Submitted'
                        };
                      })
                    : [
                        { key: 'dl', title: 'Driving License', sub: 'Valid Driving Licence', url: '', status: 'Verified' },
                        { key: 'rc', title: 'Vehicle RC', sub: `Registration: ${rider.vehicleNumber || 'On file'}`, url: '', status: 'Verified' },
                        { key: 'id', title: 'Aadhaar / ID Proof', sub: 'Government Identity Verification', url: '', status: 'Verified' },
                        { key: 'ins', title: 'Vehicle Insurance', sub: 'Active Vehicle Insurance Policy', url: '', status: 'Verified' }
                      ];

                  return (
                    <div className="space-y-3 text-xs">
                      <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                        <div>
                          <h3 className="font-black text-sm text-gray-900">Documents &amp; KYC</h3>
                          <p className="text-[11px] text-gray-500">Compliance &amp; vehicle records for {rider.name}</p>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-black shrink-0">
                          ✓ Verified Partner
                        </span>
                      </div>

                      <div className="space-y-2">
                        {docList.map((doc) => (
                          <div key={doc.key} className="p-3 rounded-xl bg-gray-50 border border-gray-200 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                                <ShieldCheck className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <p className="font-black text-gray-900 truncate">{doc.title}</p>
                                <p className="text-[10px] text-gray-500 truncate">{doc.sub}</p>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {doc.url && /^https?:|^data:|^\/uploads\//i.test(String(doc.url)) && (
                                <a
                                  href={doc.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="px-2 py-0.5 rounded-lg bg-white border border-gray-200 text-gray-700 text-[10px] font-bold hover:border-[#FFD000]"
                                >
                                  View
                                </a>
                              )}
                              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-black">
                                ✓ {doc.status}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>

                      <label className="flex items-center justify-center gap-2 p-3.5 rounded-xl border border-dashed border-gray-300 cursor-pointer font-bold bg-gray-50 hover:border-[#FFD000]">
                        <Upload className="w-4 h-4" />
                        <span>Upload / Renew Document</span>
                        <input
                          type="file"
                          className="hidden"
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            const uploaded = await uploadMediaToS3(f, 'rider-docs');
                            const docUrl = uploaded?.url || uploaded?.fileUrl || '';
                            const nextDocs = { ...(rider.documents || {}), [f.name.replace(/\.[^.]+$/, '')]: docUrl || f.name };
                            setRider((p) => ({ ...p, documents: nextDocs }));
                            showToast('Document uploaded and submitted for verification!');
                          }}
                        />
                      </label>
                    </div>
                  );
                })()}

                {profileModal === 'vehicle' && (
                  <div className="space-y-4 text-xs">
                    {/* Dark Vehicle Overview Card */}
                    <div className="bg-gradient-to-br from-[#10151F] via-[#1B2232] to-[#10151F] text-white rounded-3xl p-5 shadow-lg space-y-4 border border-white/10">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-10 h-10 rounded-2xl bg-[#FFD000] text-black flex items-center justify-center shrink-0">
                            <Bike className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block truncate">Registered Vehicle</span>
                            <h3 className="font-black text-sm text-white truncate">{rider.vehicleModel || 'Partner Vehicle'}</h3>
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-black whitespace-nowrap shrink-0 bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                          ✓ RC Verified
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-3 pt-1">
                        <div>
                          <span className="text-[10px] text-gray-400 block">Registration Number</span>
                          <span className="font-black text-sm tracking-wider text-[#FFD000] uppercase">{rider.vehicleNumber || '—'}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-gray-400 block">Vehicle Type</span>
                          <span className="font-black text-sm text-white capitalize">{String(rider.vehicleType || 'bike').replace(/_/g, ' ')}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-gray-400 block">Registered Partner</span>
                          <span className="font-bold text-white truncate block">{rider.name}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-gray-400 block">Service City</span>
                          <span className="font-bold text-white truncate block">{rider.city || 'Hyderabad'}</span>
                        </div>
                      </div>
                    </div>

                    {/* Edit Toggle or Clean Edit Form */}
                    {!showVehicleForm ? (
                      <button
                        type="button"
                        onClick={() => setShowVehicleForm(true)}
                        className="w-full py-3 rounded-2xl bg-white border border-gray-200 hover:border-[#FFD000] text-gray-900 font-black flex items-center justify-center gap-2 cursor-pointer transition"
                      >
                        <Edit3 className="w-4 h-4 text-blue-600" />
                        <span>Edit Vehicle Details</span>
                      </button>
                    ) : (
                      <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <h3 className="font-black text-sm text-gray-900">Update Vehicle Information</h3>
                            <p className="text-[11px] text-gray-500">Keep your vehicle model &amp; plate number up to date.</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setShowVehicleForm(false)}
                            className="px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-[11px] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                        <div>
                          <label className="text-[10px] font-bold text-gray-500 uppercase block mb-1">Vehicle Type</label>
                          <select
                            value={rider.vehicleType || 'bike'}
                            onChange={(e) => setRider((p) => ({ ...p, vehicleType: e.target.value }))}
                            className="w-full p-2.5 rounded-xl border text-xs font-bold bg-white"
                          >
                            <option value="bike">Bike / Scooter</option>
                            <option value="auto">Auto Rickshaw</option>
                            <option value="cab">Cab / Car</option>
                          </select>
                        </div>
                        <div>
                          <label className="text-[10px] font-bold text-gray-500 uppercase block mb-1">Vehicle Model *</label>
                          <input
                            value={rider.vehicleModel}
                            onChange={(e) => setRider((p) => ({ ...p, vehicleModel: e.target.value }))}
                            className="w-full p-2.5 rounded-xl border text-xs font-bold"
                            placeholder="e.g. Honda Activa 6G"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-bold text-gray-500 uppercase block mb-1">Registration Number *</label>
                          <input
                            value={rider.vehicleNumber}
                            onChange={(e) => setRider((p) => ({ ...p, vehicleNumber: e.target.value.toUpperCase() }))}
                            className="w-full p-2.5 rounded-xl border text-xs font-bold uppercase"
                            placeholder="e.g. TS09AB1234"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={handleSaveVehicle}
                          className="w-full py-3 rounded-xl bg-[#FFD000] hover:bg-[#f2c600] text-black font-black cursor-pointer transition"
                        >
                          Save Vehicle Details
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {profileModal === 'bank' && (() => {
                  const primaryBank = savedBanks.find((b) => b.isPrimary) || savedBanks[0] || null;
                  const accStr = String(primaryBank?.accountNumber || '').replace(/\s+/g, '');
                  const maskedAcc = accStr ? `•••• •••• ${accStr.slice(-4)}` : 'Not Linked';
                  const isAddingOrEditing = showBankForm || savedBanks.length === 0;

                  const persistRiderBanks = async (nextList, toastMsg) => {
                    setSavingBank(true);
                    const nextPrimary = nextList.find((x) => x.isPrimary) || nextList[0] || {};
                    const nextBankDetails = nextList.length > 0
                      ? {
                        bankName: nextPrimary.bankName || 'Bank',
                        accountHolder: nextPrimary.accountHolder || rider.name || 'Rider',
                        accountNumber: nextPrimary.accountNumber || '',
                        accountNumberMasked: nextPrimary.accountNumber ? `••••${String(nextPrimary.accountNumber).slice(-4)}` : '',
                        ifscCode: nextPrimary.ifsc || '',
                        upiId: nextPrimary.upiId || '',
                        preferredMethod: nextPrimary.preferredMethod || 'Bank Transfer',
                        accounts: nextList
                      }
                      : { accounts: [] };

                    const res = await apiRequest(`/rider/${rider.id}/profile`, {
                      method: 'PUT',
                      body: JSON.stringify({ name: rider.name, phone: rider.phone, bankDetails: nextBankDetails })
                    });
                    setSavingBank(false);
                    if (res && !res.success) {
                      showToast(res.message || 'Failed to update bank details');
                      return false;
                    }
                    setSavedBanks(nextList);
                    const tail = nextPrimary.accountNumber ? String(nextPrimary.accountNumber).slice(-4) : '';
                    const nextLabel = nextList.length > 0
                      ? `${nextPrimary.bankName || 'Bank'}${tail ? ` · •••• ${tail}` : ''}${nextPrimary.upiId ? ' (UPI Enabled)' : ''}`
                      : 'Add your bank account';
                    setRider((p) => ({ ...p, bankDetails: nextBankDetails, bankLabel: nextLabel }));
                    try { localStorage.setItem(bankStorageKey, nextLabel); } catch { }
                    showToast(toastMsg);
                    return true;
                  };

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
                            <span className="font-bold text-white truncate block">{primaryBank?.accountHolder || rider.name}</span>
                          </div>
                          <div>
                            <span className="text-[10px] text-gray-400 block">UPI / Mode</span>
                            <span className="font-bold text-white truncate block">{primaryBank?.upiId || primaryBank?.preferredMethod || 'Bank Transfer'}</span>
                          </div>
                        </div>
                      </div>

                      {/* Available for Payout Banner */}
                      <div className="bg-yellow-50 border border-[#FFD000] rounded-2xl p-4 flex items-center justify-between gap-3">
                        <div>
                          <span className="text-[10px] font-bold uppercase text-gray-600 block">Available for Payout</span>
                          <span className="text-xl font-black text-gray-900">₹{Number(rider.walletBalance || 0).toLocaleString('en-IN')}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setProfileModal(null);
                            setActiveTab('wallet');
                            setShowWithdrawModal(true);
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
                              <p className="text-[11px] text-gray-500">Your verified payout accounts.</p>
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
                                className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${acc.isPrimary ? 'bg-emerald-50/50 border-emerald-200' : 'bg-gray-50 border-gray-200'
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
                                        persistRiderBanks(next, 'Primary payout bank updated!');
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
                                      if (!window.confirm(`Delete "${acc.bankName || 'this bank account'}"?`)) return;
                                      const remaining = savedBanks.filter((_, i) => i !== idx);
                                      const next = remaining.length > 0 && !remaining.some((x) => x.isPrimary)
                                        ? remaining.map((x, i) => ({ ...x, isPrimary: i === 0 }))
                                        : remaining;
                                      const ok = await persistRiderBanks(next, 'Bank account deleted');
                                      if (ok && next.length === 0) {
                                        setBankForm({ accountHolder: '', bankName: '', accountNumber: '', ifsc: '', upiId: '', preferredMethod: 'Bank Transfer' });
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

                      {/* Add / Edit Bank Form */}
                      {isAddingOrEditing && (
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            if (!bankForm.accountHolder.trim() || !bankForm.bankName.trim() || !bankForm.accountNumber.trim() || !bankForm.ifsc.trim()) {
                              showToast('Please fill Account Holder, Bank Name, Account Number, and IFSC Code');
                              return;
                            }
                            const cleanAcc = {
                              id: editingBankIdx !== null && savedBanks[editingBankIdx]?.id ? savedBanks[editingBankIdx].id : `bank_${Date.now()}`,
                              accountHolder: bankForm.accountHolder.trim(),
                              bankName: bankForm.bankName.trim(),
                              accountNumber: bankForm.accountNumber.trim(),
                              ifsc: bankForm.ifsc.trim().toUpperCase(),
                              upiId: bankForm.upiId.trim(),
                              preferredMethod: bankForm.preferredMethod || 'Bank Transfer',
                              isPrimary: editingBankIdx !== null ? Boolean(savedBanks[editingBankIdx]?.isPrimary) : savedBanks.length === 0
                            };
                            const nextList = editingBankIdx !== null
                              ? savedBanks.map((x, i) => (i === editingBankIdx ? cleanAcc : x))
                              : [...savedBanks, cleanAcc];
                            const ok = await persistRiderBanks(nextList, editingBankIdx !== null ? 'Bank account updated!' : 'New bank account saved!');
                            if (ok) {
                              setEditingBankIdx(null);
                              setShowBankForm(false);
                            }
                          }}
                          className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="font-black text-sm text-gray-900">
                              {editingBankIdx !== null ? 'Edit Bank Account' : 'Add New Bank Account'}
                            </h3>
                            {savedBanks.length > 0 && (
                              <button
                                type="button"
                                onClick={() => { setShowBankForm(false); setEditingBankIdx(null); }}
                                className="px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-[11px] cursor-pointer"
                              >
                                Cancel
                              </button>
                            )}
                          </div>
                          <div>
                            <label className="text-[10px] font-bold text-gray-500 uppercase block mb-1">Account Holder Name *</label>
                            <input
                              value={bankForm.accountHolder}
                              onChange={(e) => setBankForm((p) => ({ ...p, accountHolder: e.target.value }))}
                              className="w-full p-2.5 rounded-xl border text-xs font-bold"
                              placeholder="e.g. Ashwin Kumar"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] font-bold text-gray-500 uppercase block mb-1">Bank Name *</label>
                            <input
                              value={bankForm.bankName}
                              onChange={(e) => setBankForm((p) => ({ ...p, bankName: e.target.value }))}
                              className="w-full p-2.5 rounded-xl border text-xs font-bold"
                              placeholder="e.g. HDFC Bank / SBI"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] font-bold text-gray-500 uppercase block mb-1">Account Number *</label>
                            <input
                              value={bankForm.accountNumber}
                              onChange={(e) => setBankForm((p) => ({ ...p, accountNumber: e.target.value }))}
                              className="w-full p-2.5 rounded-xl border text-xs font-bold"
                              placeholder="Enter Bank Account Number"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] font-bold text-gray-500 uppercase block mb-1">IFSC Code *</label>
                            <input
                              value={bankForm.ifsc}
                              onChange={(e) => setBankForm((p) => ({ ...p, ifsc: e.target.value.toUpperCase() }))}
                              className="w-full p-2.5 rounded-xl border text-xs font-bold uppercase"
                              placeholder="e.g. HDFC0001234"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] font-bold text-gray-500 uppercase block mb-1">UPI ID (Optional)</label>
                            <input
                              value={bankForm.upiId}
                              onChange={(e) => setBankForm((p) => ({ ...p, upiId: e.target.value }))}
                              className="w-full p-2.5 rounded-xl border text-xs font-bold"
                              placeholder="e.g. name@okaxis"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] font-bold text-gray-500 uppercase block mb-1">Preferred Payout Mode</label>
                            <select
                              value={bankForm.preferredMethod}
                              onChange={(e) => setBankForm((p) => ({ ...p, preferredMethod: e.target.value }))}
                              className="w-full p-2.5 rounded-xl border text-xs font-bold bg-white"
                            >
                              <option value="Bank Transfer">Bank Transfer (IMPS / NEFT)</option>
                              <option value="UPI">UPI Instant Payout</option>
                            </select>
                          </div>
                          <button
                            type="submit"
                            disabled={savingBank}
                            className="w-full py-3 rounded-xl bg-[#FFD000] hover:bg-[#f2c600] text-black font-black cursor-pointer disabled:opacity-60"
                          >
                            {savingBank ? 'Saving...' : editingBankIdx !== null ? 'Update Bank Account' : 'Save New Bank Account'}
                          </button>
                        </form>
                      )}
                    </div>
                  );
                })()}

                {profileModal === 'ratings' && (
                  <div className="space-y-3 text-xs">
                    <div className="p-3.5 rounded-2xl bg-yellow-50 border border-yellow-200 flex items-center justify-between">
                      <div>
                        <span className="text-[11px] text-gray-600 font-bold block">Overall Rating</span>
                        <span className="text-2xl font-black text-gray-900">{rider.rating} ★</span>
                      </div>
                      <div className="text-right">
                        <span className="text-[11px] text-gray-600 font-bold block">Completed Trips</span>
                        <span className="text-lg font-black text-gray-900">{rider.totalTrips.toLocaleString()}</span>
                      </div>
                    </div>
                    {historyRecords.filter((h) => h.rating).length === 0 ? (
                      <p className="text-gray-500 text-center py-2">No individual trip ratings recorded yet.</p>
                    ) : (
                      <div className="space-y-2">
                        {historyRecords.filter((h) => h.rating).slice(0, 5).map((h) => (
                          <div key={h.id} className="p-2.5 rounded-xl bg-gray-50 border flex justify-between items-center">
                            <div>
                              <span className="font-bold text-gray-900 block">{h.route}</span>
                              <span className="text-[10px] text-gray-400">{h.date}</span>
                            </div>
                            <span className="font-black text-amber-600">★ {h.rating}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    <button type="button" onClick={() => setProfileModal(null)} className="w-full py-3 rounded-xl bg-[#FFD000] text-black font-black">
                      Done
                    </button>
                  </div>
                )}

                {profileModal === 'settings' && (
                  <div className="space-y-3 text-xs">
                    <div>
                      <label className="text-[11px] font-bold text-gray-500 block mb-1.5">App Language</label>
                      <div className="grid grid-cols-3 gap-2">
                        {['English', 'Telugu', 'Hindi'].map((lang) => (
                          <button
                            key={lang}
                            type="button"
                            onClick={() => handleSaveSettings(lang, notifEnabled, batterySaver)}
                            className={`py-2.5 px-2 rounded-xl border text-xs font-black transition cursor-pointer ${
                              riderLanguage === lang
                                ? 'bg-[#FFD000] border-[#FFD000] text-black shadow-xs'
                                : 'bg-gray-50 border-gray-200 text-gray-700 hover:bg-gray-100'
                            }`}
                          >
                            {lang}
                          </button>
                        ))}
                      </div>
                    </div>
                    <label className="flex items-center justify-between p-3 rounded-xl bg-gray-50 border border-gray-200 font-bold cursor-pointer">
                      <span>Job Sound & Push Alerts</span>
                      <input
                        type="checkbox"
                        checked={notifEnabled}
                        onChange={(e) => handleSaveSettings(riderLanguage, e.target.checked, batterySaver)}
                        className="w-4 h-4 accent-black"
                      />
                    </label>
                    <label className="flex items-center justify-between p-3 rounded-xl bg-gray-50 border border-gray-200 font-bold cursor-pointer">
                      <span>Battery Saver GPS Mode</span>
                      <input
                        type="checkbox"
                        checked={batterySaver}
                        onChange={(e) => handleSaveSettings(riderLanguage, notifEnabled, e.target.checked)}
                        className="w-4 h-4 accent-black"
                      />
                    </label>
                    <button type="button" onClick={() => setProfileModal(null)} className="w-full py-3 rounded-xl bg-[#FFD000] text-black font-black">
                      Done
                    </button>
                  </div>
                )}

                {profileModal === 'support' && (
                  <div className="space-y-4 text-xs">
                    {selectedSupportTicket ? (() => {
                      const t = selectedSupportTicket;
                      const st = String(t.status || 'open').toLowerCase();
                      const isResolved = st === 'resolved' || st === 'closed';
                      const isInProgress = st === 'in_progress' || st === 'in progress';
                      const adminReply = t.admin_reply || t.adminReply || t.reply || '';
                      return (
                        <div className="space-y-3">
                          <button
                            type="button"
                            onClick={() => setSelectedSupportTicket(null)}
                            className="inline-flex items-center gap-1.5 text-[11px] font-black text-gray-600 hover:text-gray-900 cursor-pointer"
                          >
                            <ArrowLeft className="w-3.5 h-3.5" />
                            <span>Back to Support</span>
                          </button>

                          <div className="p-3.5 rounded-2xl bg-[#10151F] text-white space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] font-mono text-gray-400">{t.id}</span>
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                                isResolved
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : isInProgress
                                    ? 'bg-blue-500/20 text-blue-300'
                                    : 'bg-amber-400/20 text-amber-300'
                              }`}>
                                {t.status || 'open'}
                              </span>
                            </div>
                            <h4 className="font-black text-sm text-white">{t.subject}</h4>
                            <p className="text-[11px] text-gray-300">
                              {t.category || 'General'}
                              {t.created_at ? ` · ${new Date(t.created_at).toLocaleString('en-IN')}` : ''}
                            </p>
                          </div>

                          <div className="p-3.5 rounded-2xl bg-gray-50 border border-gray-200 space-y-1">
                            <span className="text-[10px] font-black uppercase text-gray-400 block">Your Message</span>
                            <p className="text-xs text-gray-800 leading-relaxed whitespace-pre-line">
                              {t.message || 'No description provided.'}
                            </p>
                          </div>

                          <div className={`p-3.5 rounded-2xl border space-y-1 ${
                            adminReply
                              ? 'bg-emerald-50 border-emerald-200'
                              : 'bg-amber-50/70 border-amber-200'
                          }`}>
                            <span className={`text-[10px] font-black uppercase block ${
                              adminReply ? 'text-emerald-800' : 'text-amber-800'
                            }`}>
                              Support Team Reply
                            </span>
                            <p className={`text-xs leading-relaxed whitespace-pre-line ${
                              adminReply ? 'text-emerald-950 font-semibold' : 'text-amber-900'
                            }`}>
                              {adminReply || (isResolved
                                ? 'This ticket has been marked as resolved by V RIDE Support.'
                                : 'Our support team has received your ticket and will respond shortly.')}
                            </p>
                          </div>
                        </div>
                      );
                    })() : (
                      <>
                        <form onSubmit={handleSubmitRiderTicket} className="space-y-2.5">
                          <div>
                            <label className="text-[10px] font-black uppercase text-gray-500 block mb-1.5">Issue Category</label>
                            <div className="grid grid-cols-2 gap-1.5">
                              {['Trip / Fare Issue', 'Payout Issue', 'Customer / SOS', 'App Technical Issue'].map((cat) => (
                                <button
                                  key={cat}
                                  type="button"
                                  onClick={() => setSupportCategory(cat)}
                                  className={`py-2 px-2.5 rounded-xl border text-[11px] font-black text-left transition cursor-pointer ${
                                    supportCategory === cat
                                      ? 'bg-[#FFD000] border-[#FFD000] text-black shadow-xs'
                                      : 'bg-gray-50 border-gray-200 text-gray-700 hover:bg-gray-100'
                                  }`}
                                >
                                  {cat}
                                </button>
                              ))}
                            </div>
                          </div>
                          <input
                            type="text"
                            required
                            value={supportSubject}
                            onChange={(e) => setSupportSubject(e.target.value)}
                            placeholder="Subject *"
                            className="w-full p-2.5 rounded-xl border border-gray-200 font-semibold bg-white"
                          />
                          <textarea
                            rows={3}
                            required
                            value={supportMessage}
                            onChange={(e) => setSupportMessage(e.target.value)}
                            placeholder="Describe your issue..."
                            className="w-full p-2.5 rounded-xl border border-gray-200 font-semibold bg-white"
                          />
                          <button
                            type="submit"
                            disabled={supportSubmitting}
                            className="w-full py-3 rounded-xl bg-[#FFD000] hover:bg-yellow-400 text-black font-black cursor-pointer"
                          >
                            {supportSubmitting ? 'Submitting...' : 'Submit Ticket'}
                          </button>
                        </form>

                        {supportTickets.length > 0 && (
                          <div className="space-y-2 pt-3 border-t border-gray-100">
                            <div className="flex items-center justify-between">
                              <span className="font-black text-gray-800">Your Recent Tickets ({supportTickets.length})</span>
                              <span className="text-[10px] text-gray-400 font-semibold">Tap to view details</span>
                            </div>
                            {supportTickets.slice(0, 8).map((t) => {
                              const st = String(t.status || 'open').toLowerCase();
                              const isResolved = st === 'resolved' || st === 'closed';
                              const isInProgress = st === 'in_progress' || st === 'in progress';
                              return (
                                <button
                                  key={t.id}
                                  type="button"
                                  onClick={() => setSelectedSupportTicket(t)}
                                  className="w-full text-left p-3 rounded-2xl bg-gray-50 hover:bg-gray-100/80 border border-gray-200 flex items-center justify-between gap-2.5 transition cursor-pointer"
                                >
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-2">
                                      <span className="font-black text-gray-900 truncate">{t.subject}</span>
                                      <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase shrink-0 ${
                                        isResolved
                                          ? 'bg-emerald-100 text-emerald-700'
                                          : isInProgress
                                            ? 'bg-blue-100 text-blue-700'
                                            : 'bg-amber-100 text-amber-800'
                                      }`}>
                                        {t.status || 'open'}
                                      </span>
                                    </div>
                                    <span className="text-[10px] text-gray-500 block mt-0.5">
                                      {t.category}{t.created_at ? ` · ${new Date(t.created_at).toLocaleDateString('en-IN')}` : ''}
                                    </span>
                                    {t.message && (
                                      <p className="text-[11px] text-gray-600 truncate mt-1">{t.message}</p>
                                    )}
                                  </div>
                                  <ChevronRight className="w-4 h-4 text-gray-400 shrink-0" />
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}

                {['earnings', 'demand'].includes(profileModal) && (
                  <div className="text-xs text-gray-600 space-y-3">
                    {profileModal === 'earnings' && (
                      <div className="p-3 rounded-xl bg-yellow-50 border border-yellow-200 space-y-1.5">
                        <div className="flex justify-between">
                          <span>Base + Distance Fare</span>
                          <span className="font-black">₹{todayStats.earnings > 120 ? todayStats.earnings - 120 : todayStats.earnings}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Peak Surge & Tips</span>
                          <span className="font-black text-emerald-700">+ ₹{todayStats.earnings > 120 ? 120 : 0}</span>
                        </div>
                        <div className="flex justify-between pt-1 border-t border-yellow-200 font-black">
                          <span>Total Today</span><span>₹{todayStats.earnings}</span>
                        </div>
                      </div>
                    )}
                    {profileModal === 'demand' && (
                      <div className="space-y-2">
                        {highDemandAreas.map((a) => (
                          <div key={a.name} className="p-2.5 rounded-xl bg-gray-50 border font-bold flex justify-between">
                            <span>{a.name}</span>
                            <span className={a.demand === 'High' ? 'text-red-600' : 'text-amber-600'}>{a.demand}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => setProfileModal(null)}
                      className="w-full py-3 rounded-xl bg-[#FFD000] text-black font-black"
                    >
                      Done
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* PAGE 1 – HOME DASHBOARD */}
          {(!workflowMode || isRideMinimized) && !selectedHistoryItem && !profileModal && activeTab === 'home' && (
            <div className="p-4 space-y-4">
              {/* Rider Hero + 4 KPI Tiles */}
              <div className="bg-[#10151F] text-white p-4 sm:p-5 rounded-3xl shadow-lg space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h1 className="text-xl font-black">Hi {rider.shortName || 'Rider'} 👋</h1>
                      <span className="px-2 py-0.5 rounded-full bg-white/10 text-[10px] font-bold uppercase text-[#FFD000]">
                        {rider.vehicleType}
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-300 mt-0.5 flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-[#FFD000] shrink-0" />
                      <span className="truncate max-w-[240px]">
                        {rider.isOnline
                          ? liveGps.active && Number.isFinite(liveGps.lat)
                            ? (liveGps.label ? `${liveGps.label}` : `GPS ${liveGps.lat}, ${liveGps.lng}`)
                            : (liveGps.statusText || 'Detecting Live GPS...')
                          : 'GPS Paused (Switch On Duty to go live)'}
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleDuty}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-black transition cursor-pointer ${rider.isOnline ? 'bg-emerald-500 text-black shadow-md' : 'bg-gray-700 text-gray-200 hover:bg-gray-600'
                      }`}
                  >
                    <span className={`w-2.5 h-2.5 rounded-full ${rider.isOnline ? 'bg-black animate-pulse' : 'bg-gray-400'}`}></span>
                    <span>{rider.isOnline ? 'ON DUTY' : 'OFF DUTY'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setProfileModal('earnings')}
                    className="bg-white/10 hover:bg-white/15 p-3 rounded-2xl text-left transition cursor-pointer"
                  >
                    <span className="text-[10px] text-gray-400 font-bold uppercase block">Today&apos;s Earnings</span>
                    <span className="text-lg font-black text-[#FFD000] mt-0.5 block">₹{todayStats.earnings.toLocaleString('en-IN')}</span>
                  </button>
                  <div className="bg-white/10 p-3 rounded-2xl">
                    <span className="text-[10px] text-gray-400 font-bold uppercase block">Trips Today</span>
                    <span className="text-lg font-black text-white mt-0.5 block">{todayStats.trips}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('wallet')}
                    className="bg-white/10 hover:bg-white/15 p-3 rounded-2xl text-left transition cursor-pointer"
                  >
                    <span className="text-[10px] text-gray-400 font-bold uppercase block">Wallet Balance</span>
                    <span className="text-lg font-black text-emerald-400 mt-0.5 block">₹{rider.walletBalance.toLocaleString('en-IN')}</span>
                  </button>
                  <div className="bg-white/10 p-3 rounded-2xl">
                    <span className="text-[10px] text-gray-400 font-bold uppercase block">Rating</span>
                    <span className="text-lg font-black text-white mt-0.5 block">★ {Number(rider.rating || 4.8).toFixed(1)}</span>
                  </div>
                </div>
              </div>

              {/* Pending Cash Commission Alert */}
              {cashCollected > 0 && (
                <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-3">
                  <div>
                    <span className="text-xs font-black text-amber-900 block">Platform Commission Due: ₹{cashCollected}</span>
                    <span className="text-[11px] text-amber-800">Collected from Cash trips — settle to V RIDE anytime.</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('wallet')}
                    className="px-3.5 py-2 rounded-xl bg-[#10151F] text-[#FFD000] font-black text-xs shrink-0 cursor-pointer"
                  >
                    Pay Now
                  </button>
                </div>
              )}

              {/* Boundary Restriction Notice if Rider is outside Admin's active area */}
              {(() => {
                const riderLocText = `${rider.city || ''} ${rider.state || ''}`.trim();
                const riderCoords = liveGps?.active && Number.isFinite(liveGps.lat) ? [liveGps.lat, liveGps.lng] : null;
                const bndCheck = validateLocationAgainstBoundary(riderLocText, riderCoords, activeBoundary);
                if (bndCheck.allowed) return null;
                return (
                  <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-xs text-amber-900">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-black">Service Not Active in Your Current Area</p>
                      <p className="text-[11px] text-amber-800 mt-0.5">
                        Ride requests are paused here. Active service area: <strong>{formatBoundarySummary(activeBoundary)}</strong>.
                      </p>
                    </div>
                  </div>
                );
              })()}

              {/* Live Available Requests Queue */}
              {(() => {
                const filteredQueue = availableJobs.filter((j) => jobTypeFilter === 'all' || j.jobType === jobTypeFilter);
                return (
                  <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-black text-sm text-gray-900">
                        Live Requests ({filteredQueue.length})
                      </h3>
                      <div className="flex gap-1">
                        {[
                          { id: 'all', label: 'All' },
                          { id: 'ride', label: 'Rides' },
                          { id: 'parcel', label: 'Parcels' },
                          { id: 'food', label: 'Food' }
                        ].map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setJobTypeFilter(f.id)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-black cursor-pointer ${jobTypeFilter === f.id ? 'bg-[#FFD000] text-black' : 'bg-gray-100 text-gray-600'
                              }`}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {filteredQueue.length === 0 ? (
                      <div className="py-6 text-center space-y-1">
                        <p className="text-xs font-bold text-gray-500">
                          {rider.isOnline ? 'No pending requests right now — listening live...' : 'You are Off Duty. Switch ON DUTY to receive requests.'}
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {filteredQueue.slice(0, 6).map((job) => (
                          <div
                            key={job.id}
                            className="p-3.5 rounded-2xl bg-gray-50 border border-gray-200 flex items-center justify-between gap-3 hover:border-[#FFD000] transition"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${job.jobType === 'food'
                                  ? 'bg-orange-100 text-orange-700'
                                  : job.jobType === 'parcel'
                                    ? 'bg-blue-100 text-blue-700'
                                    : 'bg-yellow-100 text-yellow-900'
                                  }`}>
                                  {job.jobType}
                                </span>
                                <span className="text-xs font-black text-emerald-700">₹{job.fare}</span>
                                <span className="text-[10px] font-semibold text-gray-500">{job.distance} · {job.estTime}</span>
                              </div>
                              <p className="text-xs font-bold text-gray-900 truncate">
                                {job.pickupTitle} → {job.dropTitle}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                if (!rider.isOnline) {
                                  showToast('Switch ON DUTY first to accept jobs!');
                                  return;
                                }
                                setActiveJob(job);
                                setWorkflowMode('incoming');
                              }}
                              className="px-3.5 py-2 rounded-xl bg-[#FFD000] hover:bg-yellow-400 text-black font-black text-xs shrink-0 cursor-pointer"
                            >
                              View &amp; Accept
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Daily Incentive + High-Demand Hotspots */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-black text-gray-900">🎁 Daily Bonus Target</span>
                    <span className="font-black text-gray-900">
                      ₹{todayStats.incentiveCurrent} / ₹{todayStats.incentiveTarget}
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#FFD000] rounded-full transition-all"
                      style={{ width: `${Math.min(100, Math.round((todayStats.incentiveCurrent / todayStats.incentiveTarget) * 100))}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-bold text-gray-500 block">
                    {Math.min(100, Math.round((todayStats.incentiveCurrent / todayStats.incentiveTarget) * 100))}% completed today
                  </span>
                </div>

                <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="font-black text-xs text-gray-900">📍 High-Demand Hotspots</h3>
                    <button
                      type="button"
                      onClick={() => setProfileModal('demand')}
                      className="text-xs font-bold text-blue-600 hover:underline cursor-pointer"
                    >
                      View All →
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {highDemandAreas.slice(0, 3).map((area) => {
                      const level = area.demand || area.level || 'Medium';
                      const cls = level === 'High' ? 'bg-red-50 text-red-700 border-red-200' : 'bg-amber-50 text-amber-700 border-amber-200';
                      return (
                        <div key={area.name} className={`p-2 rounded-xl border text-center ${cls}`}>
                          <span className="font-black text-[11px] text-gray-900 block truncate">{area.name}</span>
                          <span className="text-[10px] font-black">{level}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* PAGE 2 – WALLET */}
          {(!workflowMode || isRideMinimized) && !selectedHistoryItem && !profileModal && activeTab === 'wallet' && (
            <div className="p-4 space-y-4">
              <h1 className="text-lg font-black text-gray-900">Wallet</h1>

              {/* Dark Balance Card */}
              <div className="bg-[#10151F] text-white p-5 rounded-3xl shadow-lg space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs text-gray-400 font-semibold block">Available Balance</span>
                    <p className="text-3xl font-black text-white mt-1">
                      ₹{rider.walletBalance.toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-[#FFD000] text-black flex items-center justify-center text-2xl">
                    💳
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => openWithdrawModal('bank')}
                  className="w-full py-2.5 rounded-xl bg-[#FFD000] hover:bg-yellow-400 text-black font-black text-xs transition cursor-pointer"
                >
                  Withdraw →
                </button>
              </div>

              {/* Quick Actions */}
              <div className="grid grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => openWithdrawModal('bank')}
                  className="bg-white p-3 rounded-2xl border border-gray-200 text-center space-y-1 hover:border-[#FFD000] cursor-pointer"
                >
                  <Building2 className="w-5 h-5 mx-auto text-gray-800" />
                  <span className="text-xs font-bold block">To Bank</span>
                </button>
                <button
                  type="button"
                  onClick={() => openWithdrawModal('upi')}
                  className="bg-white p-3 rounded-2xl border border-gray-200 text-center space-y-1 hover:border-[#FFD000] cursor-pointer"
                >
                  <Smartphone className="w-5 h-5 mx-auto text-gray-800" />
                  <span className="text-xs font-bold block">UPI</span>
                </button>
                <button
                  type="button"
                  onClick={() => setProfileModal('bank')}
                  className="bg-white p-3 rounded-2xl border border-gray-200 text-center space-y-1 hover:border-[#FFD000] cursor-pointer"
                >
                  <Plus className="w-5 h-5 mx-auto text-gray-800" />
                  <span className="text-xs font-bold block">Bank / UPI</span>
                </button>
              </div>

              {/* This Week / This Month */}
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-white p-3.5 rounded-2xl border border-gray-200">
                  <span className="text-[11px] font-bold text-gray-500 block">This Week</span>
                  <span className="text-lg font-black text-gray-900">₹{weekEarnings.toLocaleString('en-IN')}</span>
                </div>
                <div className="bg-white p-3.5 rounded-2xl border border-gray-200">
                  <span className="text-[11px] font-bold text-gray-500 block">This Month</span>
                  <span className="text-lg font-black text-gray-900">₹{monthEarnings.toLocaleString('en-IN')}</span>
                </div>
              </div>

              {/* Platform Commission Due (Cash Rides) */}
              <div className="bg-white rounded-2xl border border-gray-200 p-4 flex items-center justify-between gap-3">
                <div>
                  <span className="text-[11px] font-bold text-gray-500 block">Platform Commission Due (Cash Rides)</span>
                  <span className="text-lg font-black text-gray-900">₹{cashCollected}</span>
                  <span className={`text-[10px] font-bold block ${cashCollected > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
                    {cashCollected > 0
                      ? rider.walletBalance >= cashCollected
                        ? 'Deducts from Wallet to V RIDE'
                        : 'Pay via Razorpay to V RIDE'
                      : 'All Settled ✓'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleSettleCash}
                  disabled={cashCollected <= 0}
                  className="px-4 py-2 rounded-xl bg-[#10151F] text-[#FFD000] font-black text-xs disabled:opacity-40 cursor-pointer shrink-0"
                >
                  {cashCollected > 0 ? `Pay ₹${cashCollected} to V RIDE` : 'Settled ✓'}
                </button>
              </div>

              {/* Transaction History */}
              <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-black text-xs text-gray-900">Transaction History</h3>
                  <select
                    value={txFilter}
                    onChange={(e) => setTxFilter(e.target.value)}
                    className="text-[11px] font-bold border border-gray-200 rounded-lg px-2 py-1 bg-gray-50"
                  >
                    <option value="All">All Categories</option>
                    <option value="Trip Earnings">Trip Earnings</option>
                    <option value="Food Delivery Earnings">Food Delivery</option>
                    <option value="Cash Ride Commission Due">Cash Commission Due</option>
                    <option value="Platform Settlement">Platform Settlement</option>
                    <option value="Withdrawals">Withdrawals</option>
                  </select>
                </div>

                <div className="divide-y divide-gray-100">
                  {transactions
                    .filter((t) => txFilter === 'All' || t.category === txFilter || (txFilter === 'Withdrawals' && t.category === 'Withdrawal'))
                    .length === 0 ? (
                    <p className="text-xs text-gray-500 py-4 text-center">No transactions found.</p>
                  ) : (
                    transactions
                      .filter((t) => txFilter === 'All' || t.category === txFilter || (txFilter === 'Withdrawals' && t.category === 'Withdrawal'))
                      .map((tx) => (
                        <div key={tx.id} className="py-2.5 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <span className="font-bold text-xs text-gray-900 block truncate">{tx.title}</span>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <span className="text-[10px] text-gray-400">{tx.date}</span>
                              {tx.category && (
                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-gray-100 text-gray-600">
                                  {tx.category}
                                </span>
                              )}
                            </div>
                          </div>
                          <span className={`font-black text-xs shrink-0 whitespace-nowrap ${tx.type === 'credit' ? 'text-emerald-600' : 'text-red-600'}`}>
                            {tx.type === 'credit' ? `+₹${tx.amount}` : `-₹${tx.amount}`}
                          </span>
                        </div>
                      ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* PAGE 3 – HISTORY */}
          {(!workflowMode || isRideMinimized) && !selectedHistoryItem && !profileModal && activeTab === 'history' && (
            <div className="p-4 space-y-4">
              <h1 className="text-lg font-black text-gray-900">History</h1>

              {/* All / Rides / Food / Parcels Tabs */}
              <div className="grid grid-cols-4 gap-1.5 bg-white p-1.5 rounded-2xl border border-gray-200">
                {[
                  { id: 'all', label: 'All' },
                  { id: 'rides', label: '🛵 Rides' },
                  { id: 'food', label: '🍴 Food' },
                  { id: 'parcels', label: '📦 Parcels' }
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setHistoryTab(t.id)}
                    className={`py-2 rounded-xl text-xs font-black transition ${historyTab === t.id ? 'bg-[#FFD000] text-black shadow-xs' : 'text-gray-600'
                      }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {/* In-Frame Pill Filters (No Native Overflow) */}
              <div className="space-y-2">
                <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  {['Last 7 Days', 'Last 30 Days', 'All Time', 'Custom Date'].map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setHistoryDateFilter(opt)}
                      className={`px-3 py-1.5 rounded-full text-[11px] font-bold whitespace-nowrap border transition cursor-pointer ${
                        historyDateFilter === opt
                          ? 'bg-gray-900 text-white border-gray-900'
                          : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
                <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  {['All Status', 'Completed', 'Cancelled', 'Missed'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setHistoryStatusFilter(st)}
                      className={`px-3 py-1.5 rounded-full text-[11px] font-bold whitespace-nowrap border transition cursor-pointer ${
                        historyStatusFilter === st
                          ? 'bg-[#FFD000] text-black border-[#FFD000]'
                          : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
              {historyDateFilter === 'Custom Date' && (
                <input
                  type="date"
                  value={customHistoryDate}
                  onChange={(e) => setCustomHistoryDate(e.target.value)}
                  className="w-full p-2 rounded-xl border border-gray-200 bg-white text-xs font-bold"
                />
              )}

              {/* History List */}
              <div className="space-y-2.5">
                {filteredHistory.length === 0 ? (
                  <div className="bg-white p-5 rounded-2xl border border-gray-200 text-center text-xs text-gray-500">
                    No {historyTab} records match the selected filters.
                  </div>
                ) : (
                  filteredHistory.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => setSelectedHistoryItem(item)}
                      className="bg-white p-3.5 rounded-2xl border border-gray-200 shadow-xs flex items-center justify-between cursor-pointer hover:border-[#FFD000]"
                    >
                      <div className="min-w-0 pr-2">
                        <h4 className="font-black text-xs text-gray-900 truncate">{item.route}</h4>
                        <span className="text-[11px] text-gray-400 block">{item.date}</span>
                        {item.status === 'Completed' && Number(item.commission || 0) > 0 && (
                          <span className="text-[10px] font-bold text-gray-500">
                            Fare ₹{item.fare ?? item.amount} · Fee -₹{item.commission} · Net ₹{item.amount}
                          </span>
                        )}
                      </div>
                      <div className="text-right shrink-0">
                        <span className="font-black text-xs text-gray-900 block">
                          ₹{item.amount}
                        </span>
                        <span className={`text-[10px] font-black ${item.status === 'Completed' ? 'text-emerald-600' : 'text-red-600'
                          }`}>
                          {item.status}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* PAGE 4 – PROFILE */}
          {(!workflowMode || isRideMinimized) && !selectedHistoryItem && !profileModal && activeTab === 'profile' && (() => {
            const primaryBank = savedBanks.find((b) => b.isPrimary) || savedBanks[0] || null;
            const bankSub = primaryBank?.bankName
              ? `${primaryBank.bankName}${primaryBank.accountNumber ? ` · •••• ${String(primaryBank.accountNumber).slice(-4)}` : ''}`
              : (rider.bankLabel || 'Link your bank account for payouts');

            const profileGroups = [
              {
                heading: 'Vehicle, Documents & Banking',
                items: [
                  {
                    id: 'documents',
                    title: 'Documents & KYC',
                    sub: 'Driving License, RC, ID Proof & Insurance',
                    badge: '✓ Verified',
                    badgeClass: 'bg-emerald-100 text-emerald-700',
                    iconBg: 'bg-emerald-50 text-emerald-700',
                    icon: FileText
                  },
                  {
                    id: 'vehicle',
                    title: 'Vehicle Details',
                    sub: `${rider.vehicleModel || 'Bike'} · ${rider.vehicleNumber || 'Update vehicle'}`,
                    iconBg: 'bg-yellow-50 text-amber-700',
                    icon: Bike
                  },
                  {
                    id: 'bank',
                    title: 'Bank & Payout Details',
                    sub: bankSub,
                    badge: primaryBank?.accountNumber ? '✓ Linked' : 'Add Bank',
                    badgeClass: primaryBank?.accountNumber ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800',
                    iconBg: 'bg-blue-50 text-blue-700',
                    icon: Building2
                  }
                ]
              },
              {
                heading: 'Performance, Settings & Support',
                items: [
                  {
                    id: 'ratings',
                    title: 'Ratings & Reviews',
                    sub: `${rider.rating} ★ (${Number(rider.totalTrips || 0).toLocaleString()} trips)`,
                    iconBg: 'bg-amber-50 text-amber-700',
                    icon: Star
                  },
                  {
                    id: 'settings',
                    title: 'App Settings',
                    sub: 'Language, Notifications & Battery Saver',
                    iconBg: 'bg-gray-100 text-gray-700',
                    icon: Settings
                  },
                  {
                    id: 'support',
                    title: 'Help & Support',
                    sub: 'Raise a ticket or contact rider support',
                    iconBg: 'bg-purple-50 text-purple-700',
                    icon: HelpCircle
                  }
                ]
              }
            ];

            return (
              <div className="p-4 space-y-4">
                {/* Vendor-Style Profile Header Card */}
                <div className="bg-gradient-to-br from-[#10151F] via-[#1B2232] to-[#10151F] text-white p-5 rounded-3xl shadow-lg border border-white/10 space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-14 h-14 rounded-2xl bg-[#FFD000] text-black flex items-center justify-center font-black text-xl shrink-0">
                        {riderInitials}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h2 className="font-black text-base text-white truncate">{rider.name}</h2>
                          <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-[10px] font-black">
                            ✓ Verified Rider
                          </span>
                        </div>
                        <p className="text-xs text-gray-300 mt-0.5">{rider.phone} · ID: {rider.id}</p>
                        <p className="text-[11px] font-semibold text-gray-400 mt-0.5">
                          📍 {rider.city || 'Hyderabad'}{rider.state ? `, ${rider.state}` : ''}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Quick 3-Stat Strip */}
                  <div className="grid grid-cols-3 gap-2 pt-3 border-t border-white/10 text-center">
                    <div className="bg-white/5 rounded-xl py-2 px-1">
                      <span className="text-[10px] text-gray-400 block">Rating</span>
                      <span className="font-black text-sm text-[#FFD000]">{rider.rating} ★</span>
                    </div>
                    <div className="bg-white/5 rounded-xl py-2 px-1">
                      <span className="text-[10px] text-gray-400 block">Wallet</span>
                      <span className="font-black text-sm text-white">₹{Number(rider.walletBalance || 0).toLocaleString('en-IN')}</span>
                    </div>
                    <div className="bg-white/5 rounded-xl py-2 px-1">
                      <span className="text-[10px] text-gray-400 block">Total Trips</span>
                      <span className="font-black text-sm text-white">{Number(rider.totalTrips || 0).toLocaleString()}</span>
                    </div>
                  </div>
                </div>

                {/* Grouped Menu Sections */}
                {profileGroups.map((group) => (
                  <div key={group.heading} className="space-y-2">
                    <h3 className="text-[11px] font-black uppercase tracking-wider text-gray-500 px-1">{group.heading}</h3>
                    <div className="bg-white rounded-2xl border border-gray-200 divide-y divide-gray-100 overflow-hidden shadow-xs">
                      {group.items.map((row) => {
                        const Icon = row.icon;
                        return (
                          <button
                            key={row.id}
                            type="button"
                            onClick={() => setProfileModal(row.id)}
                            className="w-full p-3.5 flex items-center justify-between hover:bg-gray-50 text-left transition cursor-pointer"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${row.iconBg}`}>
                                <Icon className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <span className="font-black text-xs text-gray-900 block">{row.title}</span>
                                <span className="text-[11px] text-gray-500 truncate block">{row.sub}</span>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {row.badge && (
                                <span className={`text-[10px] font-black px-2.5 py-0.5 rounded-full whitespace-nowrap ${row.badgeClass}`}>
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

                {/* Emergency SOS Quick Button */}
                <button
                  type="button"
                  onClick={handleTriggerSos}
                  disabled={sosConfirming}
                  className="w-full py-3.5 rounded-2xl bg-red-600 hover:bg-red-700 text-white font-black text-xs flex items-center justify-center gap-2 shadow-md cursor-pointer"
                >
                  <AlertTriangle className="w-4 h-4" />
                  <span>{sosConfirming ? 'Sending Live GPS SOS...' : 'EMERGENCY SOS (Share Live GPS)'}</span>
                </button>
              </div>
            );
          })()}
        </main>
      </div>

      {/* MOBILE BOTTOM NAVIGATION (FIXED) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-[#10151F] border-t border-white/10 px-3 py-1.5 flex items-center justify-around z-40">
        {navTabs.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id && !workflowMode;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => switchTab(t.id)}
              className={`flex flex-col items-center px-3.5 py-1.5 rounded-2xl transition ${active ? 'bg-[#FFD000] text-black font-black' : 'text-gray-400'
                }`}
            >
              <Icon className="w-4 h-4" />
              <span className="text-[10px] mt-0.5">{t.label}</span>
            </button>
          );
        })}
      </nav>

      {/* WITHDRAW MODAL */}
      {showWithdrawModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={() => setShowWithdrawModal(false)}>
          <div className="bg-white rounded-t-3xl sm:rounded-3xl max-w-sm w-full p-5 space-y-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center pb-2.5 border-b border-gray-100">
              <div>
                <h3 className="font-black text-base text-gray-900">Withdraw Earnings</h3>
                <p className="text-[11px] text-gray-500">Available: <strong className="text-gray-900">₹{rider.walletBalance}</strong> · Min ₹100</p>
              </div>
              <button
                type="button"
                onClick={() => setShowWithdrawModal(false)}
                className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-gray-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Payout Method Switcher */}
            <div className="grid grid-cols-2 gap-2 bg-gray-100 p-1 rounded-xl text-xs">
              <button
                type="button"
                onClick={() => { setWithdrawMode('bank'); setWithdrawError(''); }}
                className={`py-2 rounded-lg font-black cursor-pointer transition ${withdrawMode === 'bank' ? 'bg-white text-black shadow-xs' : 'text-gray-500'}`}
              >
                🏦 Bank Transfer
              </button>
              <button
                type="button"
                onClick={() => { setWithdrawMode('upi'); setWithdrawError(''); }}
                className={`py-2 rounded-lg font-black cursor-pointer transition ${withdrawMode === 'upi' ? 'bg-white text-black shadow-xs' : 'text-gray-500'}`}
              >
                📱 UPI Transfer
              </button>
            </div>

            {/* Amount + Quick Chips */}
            <div className="space-y-2">
              <label className="text-[10px] font-bold text-gray-500 uppercase block">Withdrawal Amount (₹)</label>
              <input
                type="number"
                min="100"
                max={rider.walletBalance}
                value={withdrawAmount}
                onChange={(e) => { setWithdrawAmount(e.target.value); setWithdrawError(''); }}
                placeholder="Enter amount (min ₹100)"
                className="w-full p-3 rounded-xl border border-gray-200 text-xl font-black text-gray-900 focus:outline-none focus:border-black"
              />
              <div className="flex gap-1.5">
                {[100, 200, 500].filter((n) => n <= Math.max(100, rider.walletBalance)).map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => { setWithdrawAmount(String(amt)); setWithdrawError(''); }}
                    className="flex-1 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-xs font-bold text-gray-800 cursor-pointer"
                  >
                    ₹{amt}
                  </button>
                ))}
                {rider.walletBalance >= 100 && (
                  <button
                    type="button"
                    onClick={() => { setWithdrawAmount(String(rider.walletBalance)); setWithdrawError(''); }}
                    className="flex-1 py-1.5 rounded-lg bg-yellow-50 border border-yellow-300 text-xs font-black text-gray-900 cursor-pointer"
                  >
                    Max (₹{rider.walletBalance})
                  </button>
                )}
              </div>
            </div>

            {/* Destination Inputs */}
            {withdrawMode === 'bank' ? (() => {
              const regBank = rider.bankDetails;
              const hasRegBank = Boolean(regBank?.accountNumberMasked || regBank?.accountNumber);
              return (
                <div className="space-y-2.5 text-xs">
                  {hasRegBank && (
                    <button
                      type="button"
                      onClick={() => { setUseRegisteredBank(true); setWithdrawError(''); }}
                      className={`w-full text-left p-3 rounded-xl border-2 transition cursor-pointer flex items-center justify-between ${useRegisteredBank ? 'border-[#FFD000] bg-yellow-50/70' : 'border-gray-200 bg-gray-50'
                        }`}
                    >
                      <div>
                        <span className="text-[10px] font-black uppercase text-emerald-700 block">Registered Bank Account</span>
                        <span className="font-black text-gray-900 block mt-0.5">
                          {regBank.bankName || 'Bank'} · {regBank.accountNumberMasked || `••••${String(regBank.accountNumber || '').slice(-4)}`}
                        </span>
                        <span className="text-[10px] text-gray-500 font-semibold">
                          {regBank.accountHolder ? `${regBank.accountHolder} · ` : ''}IFSC: {regBank.ifscCode || '-'}
                        </span>
                      </div>
                      <span className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${useRegisteredBank ? 'border-black bg-[#FFD000]' : 'border-gray-300'}`}>
                        {useRegisteredBank && <span className="w-1.5 h-1.5 rounded-full bg-black" />}
                      </span>
                    </button>
                  )}

                  {hasRegBank && (
                    <button
                      type="button"
                      onClick={() => { setUseRegisteredBank(false); setWithdrawError(''); }}
                      className={`w-full text-left px-3 py-2 rounded-xl border text-[11px] font-black cursor-pointer flex items-center justify-between ${!useRegisteredBank ? 'border-black bg-gray-100 text-black' : 'border-dashed border-gray-300 text-gray-600 hover:border-gray-400'
                        }`}
                    >
                      <span>+ Add / Use Another Bank Account</span>
                      <span>{!useRegisteredBank ? 'Selected' : '→'}</span>
                    </button>
                  )}

                  {(!hasRegBank || !useRegisteredBank) && (
                    <div className="space-y-2 pt-1">
                      <input
                        type="text"
                        value={withdrawBankName}
                        onChange={(e) => { setWithdrawBankName(e.target.value); setWithdrawError(''); }}
                        placeholder="Bank Name (Optional, e.g. SBI / HDFC)"
                        className="w-full p-2.5 rounded-xl border border-gray-200 font-semibold"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={withdrawBankAccount}
                          onChange={(e) => { setWithdrawBankAccount(e.target.value); setWithdrawError(''); }}
                          placeholder="Account Number *"
                          className="w-full p-2.5 rounded-xl border border-gray-200 font-bold"
                        />
                        <input
                          type="text"
                          value={withdrawIfsc}
                          onChange={(e) => { setWithdrawIfsc(e.target.value.toUpperCase()); setWithdrawError(''); }}
                          placeholder="IFSC Code *"
                          className="w-full p-2.5 rounded-xl border border-gray-200 font-bold uppercase"
                        />
                      </div>
                    </div>
                  )}
                </div>
              );
            })() : (
              <div className="space-y-1 text-xs">
                <label className="text-[10px] font-bold text-gray-500 uppercase block">UPI ID *</label>
                <input
                  type="text"
                  value={withdrawUpi}
                  onChange={(e) => { setWithdrawUpi(e.target.value); setWithdrawError(''); }}
                  placeholder="e.g. yourname@okaxis"
                  className="w-full p-2.5 rounded-xl border border-gray-200 font-bold"
                />
              </div>
            )}

            {withdrawError && (
              <p className="text-xs font-bold text-red-600 bg-red-50 border border-red-200 px-3 py-2 rounded-xl">
                {withdrawError}
              </p>
            )}

            <button
              type="button"
              disabled={withdrawSubmitting || rider.walletBalance < 100}
              onClick={handleWithdraw}
              className="w-full py-3 rounded-2xl bg-[#FFD000] hover:bg-yellow-400 disabled:opacity-50 text-black font-black text-xs cursor-pointer"
            >
              {rider.walletBalance < 100
                ? 'Minimum ₹100 Balance Required'
                : withdrawSubmitting
                  ? 'Submitting Request...'
                  : `Request Withdrawal · ₹${withdrawAmount || 0}`}
            </button>
          </div>
        </div>
      )}

    </div>
  );
};

export default RiderPanel;
