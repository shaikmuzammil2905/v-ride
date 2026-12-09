import React, { useState, useEffect, useMemo } from 'react';
import { Package, Bike, Utensils, MapPin, Download, Navigation, LayoutGrid, Repeat, X, Phone, User, Receipt, Clock, ChevronRight } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiRequest } from '../../services/api';

const formatVehicleName = (rawVehicle) => {
  const v = String(rawVehicle || 'Bike').replace(/_/g, ' ').trim().toLowerCase();
  return v.replace(/\b\w/g, (c) => c.toUpperCase());
};

const formatStatusLabel = (rawStatus) => {
  const s = String(rawStatus || 'pending').replace(/_/g, ' ').trim().toLowerCase();
  return s.replace(/\b\w/g, (c) => c.toUpperCase());
};

const getStatusBadgeClass = (rawStatus, isActive) => {
  const s = String(rawStatus || '').toLowerCase();
  if (['cancelled', 'rejected', 'failed'].includes(s)) {
    return 'bg-red-50 text-red-700 border border-red-200';
  }
  if (s === 'refunded') {
    return 'bg-purple-50 text-purple-700 border border-purple-200';
  }
  if (['delivered', 'completed'].includes(s)) {
    return 'bg-emerald-50 text-emerald-700 border border-emerald-200';
  }
  if (isActive) {
    return 'bg-amber-50 text-amber-800 border border-amber-200';
  }
  return 'bg-gray-100 text-gray-700 border border-gray-200';
};

export const OrdersHistory = ({ onTrackFood, onTrackOrder, onNavigate, initialFilter = 'all' }) => {
  const { currentUser } = useApp();
  const [filter, setFilter] = useState(initialFilter || 'all');
  const [loading, setLoading] = useState(true);
  const [orders, setOrders] = useState([]);
  const [selectedOrder, setSelectedOrder] = useState(null);

  useEffect(() => {
    setFilter(initialFilter || 'all');
  }, [initialFilter]);

  useEffect(() => {
    const uid = currentUser?.id || 'usr_srilatha';
    setLoading(true);
    Promise.all([
      apiRequest(`/food/orders?userId=${encodeURIComponent(uid)}`),
      apiRequest(`/rides?userId=${encodeURIComponent(uid)}`),
      apiRequest(`/parcels?userId=${encodeURIComponent(uid)}`),
      apiRequest(`/pickdrop?userId=${encodeURIComponent(uid)}`)
    ]).then(([foodRes, ridesRes, parcelsRes, pickdropRes]) => {
      setLoading(false);
      const merged = [];

      (foodRes?.orders || []).forEach((o) => {
        const itemsText = Array.isArray(o.items)
          ? o.items.map((i) => `${i.name} × ${i.quantity || i.qty || 1}`).join(', ')
          : 'Food Order';
        const s = String(o.status || 'placed').toLowerCase();
        merged.push({
          id: o.id,
          service: 'food',
          title: o.restaurant_name || 'Restaurant Order',
          subtitle: itemsText || 'Food Order',
          pickup: o.restaurant_name || 'Restaurant',
          drop: o.delivery_address || '',
          payment: o.payment_method || o.payment || 'Online',
          date: o.created_at ? new Date(o.created_at).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Recent',
          createdAtMs: o.created_at ? new Date(o.created_at).getTime() : 0,
          total: Number(o.total || 0),
          status: s,
          cancelled: ['cancelled', 'rejected', 'refunded'].includes(s),
          active: !['delivered', 'completed', 'cancelled', 'rejected', 'refunded'].includes(s),
          raw: o
        });
      });

      (ridesRes?.rides || []).forEach((r) => {
        const s = String(r.status || 'searching').toLowerCase();
        const vehicleLabel = formatVehicleName(r.vehicle_type || 'Bike');
        merged.push({
          id: r.id,
          service: 'ride',
          title: `${vehicleLabel} Ride`,
          subtitle: `${r.distance_km || 1} km${r.partner_name ? ` · Driver: ${r.partner_name}` : ''}`,
          pickup: r.pickup_location || r.pickup || 'Pickup Point',
          drop: r.drop_location || r.drop || 'Drop Destination',
          payment: r.payment_method || r.payment || 'Cash',
          date: r.created_at ? new Date(r.created_at).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Recent',
          createdAtMs: r.created_at ? new Date(r.created_at).getTime() : 0,
          total: Number(r.fare || 0),
          status: s,
          cancelled: ['cancelled', 'rejected', 'refunded'].includes(s),
          active: !['completed', 'delivered', 'cancelled', 'rejected', 'refunded'].includes(s),
          raw: r
        });
      });

      (parcelsRes?.parcels || []).forEach((p) => {
        const s = String(p.status || 'searching').toLowerCase();
        merged.push({
          id: p.id,
          service: 'parcel',
          title: `Parcel · ${p.package_type || 'Package'}`,
          subtitle: `${formatVehicleName(p.package_size || 'small')} size${p.receiver_name ? ` · To ${p.receiver_name}` : ''}`,
          pickup: p.pickup_address || 'Pickup Address',
          drop: p.drop_address || 'Drop Address',
          payment: p.payment_method || p.payment || 'Online',
          date: p.created_at ? new Date(p.created_at).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Recent',
          createdAtMs: p.created_at ? new Date(p.created_at).getTime() : 0,
          total: Number(p.fare || 0),
          status: s,
          cancelled: ['cancelled', 'rejected', 'refunded'].includes(s),
          active: !['delivered', 'completed', 'cancelled', 'rejected', 'refunded'].includes(s),
          raw: p
        });
      });

      (pickdropRes?.pickdrops || []).forEach((pd) => {
        const s = String(pd.status || 'searching').toLowerCase();
        merged.push({
          id: pd.id,
          service: 'pickdrop',
          title: 'Pick & Drop Delivery',
          subtitle: pd.item_description || 'Pick & Drop Item',
          pickup: pd.pickup_address || 'Pickup Address',
          drop: pd.drop_address || 'Drop Address',
          payment: pd.payment_method || pd.payment || 'Online',
          date: pd.created_at ? new Date(pd.created_at).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Recent',
          createdAtMs: pd.created_at ? new Date(pd.created_at).getTime() : 0,
          total: Number(pd.fare || 0),
          status: s,
          cancelled: ['cancelled', 'rejected', 'refunded'].includes(s),
          active: !['delivered', 'completed', 'cancelled', 'rejected', 'refunded'].includes(s),
          raw: pd
        });
      });

      merged.sort((a, b) => b.createdAtMs - a.createdAtMs);
      setOrders(merged);
    });
  }, [currentUser?.id]);

  const counts = useMemo(() => ({
    all: orders.length,
    food: orders.filter((o) => o.service === 'food').length,
    ride: orders.filter((o) => o.service === 'ride').length,
    parcel: orders.filter((o) => o.service === 'parcel').length,
    pickdrop: orders.filter((o) => o.service === 'pickdrop').length
  }), [orders]);

  const tabs = useMemo(() => {
    const base = [
      { id: 'all', label: 'All', icon: LayoutGrid, count: counts.all },
      { id: 'food', label: 'Food', icon: Utensils, count: counts.food },
      { id: 'ride', label: 'Rides', icon: Bike, count: counts.ride },
      { id: 'parcel', label: 'Parcels', icon: Package, count: counts.parcel }
    ];
    if (counts.pickdrop > 0 || filter === 'pickdrop') {
      base.push({ id: 'pickdrop', label: 'Pick & Drop', icon: Repeat, count: counts.pickdrop });
    }
    return base;
  }, [counts, filter]);

  const handleDownloadInvoice = (order) => {
    const content = [
      'V RIDE TAX INVOICE',
      '==============================',
      `Order ID: ${order.id}`,
      `Service: ${order.service.toUpperCase()}`,
      `Title: ${order.title}`,
      order.pickup ? `Pickup: ${order.pickup}` : '',
      order.drop ? `Drop: ${order.drop}` : '',
      `Details: ${order.subtitle}`,
      `Date: ${order.date}`,
      `Status: ${formatStatusLabel(order.status)}`,
      `Total Paid: INR ${order.total}`,
      '=============================='
    ].filter(Boolean).join('\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vride-invoice-${order.id}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filtered = filter === 'all' ? orders : orders.filter((o) => o.service === filter);
  const completedCount = filtered.filter((o) => ['delivered', 'completed'].includes(o.status)).length;
  const activeCount = filtered.filter((o) => o.active).length;

  return (
    <div className="flex flex-col bg-[#f5f6f8] min-h-full pb-20 select-none">
      {/* Header & Category View Switcher */}
      <div className="px-4 pt-4 pb-3 bg-white border-b border-gray-100 sticky top-0 z-10">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-base font-black text-gray-900">Your Activity &amp; History</h1>
            <p className="text-[11px] text-gray-500 font-medium">
              Switch between Food, Rides, and Parcels below
            </p>
          </div>
          {!loading && (
            <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-gray-100 text-gray-700">
              {filtered.length} {filtered.length === 1 ? 'entry' : 'entries'}
            </span>
          )}
        </div>

        {/* Clear View Buttons */}
        <div className={`grid gap-2 mt-3 ${tabs.length === 5 ? 'grid-cols-5' : 'grid-cols-4'}`}>
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const selected = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`flex flex-col items-center justify-center py-2 px-1.5 rounded-xl border text-center transition cursor-pointer ${selected
                    ? 'bg-gray-900 text-white border-gray-900 shadow-sm'
                    : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                  }`}
              >
                <Icon className={`w-4 h-4 mb-1 ${selected ? 'text-[#FFD000]' : 'text-gray-500'}`} />
                <span className="text-[11px] font-extrabold leading-tight">{tab.label}</span>
                <span className={`text-[10px] font-bold mt-0.5 ${selected ? 'text-gray-300' : 'text-gray-400'}`}>
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Quick Summary Bar for Selected View */}
        {!loading && filtered.length > 0 && (
          <div className="flex items-center gap-3 mt-2.5 pt-2 border-t border-gray-100 text-[11px] font-semibold text-gray-500">
            <span className="text-emerald-700 font-bold">✓ {completedCount} Completed</span>
            {activeCount > 0 && <span className="text-amber-700 font-bold">● {activeCount} Live</span>}
            <span>·</span>
            <span>Showing {filter === 'all' ? 'all services' : tabs.find((t) => t.id === filter)?.label}</span>
          </div>
        )}
      </div>

      {/* History List */}
      <div className="p-4 space-y-3">
        {loading ? (
          <div className="p-6 text-center text-xs font-bold text-gray-500 bg-white rounded-2xl border border-gray-100">
            Loading your history...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center bg-white rounded-2xl border border-gray-100 space-y-2">
            <p className="text-sm font-extrabold text-gray-800">
              No {filter === 'all' ? 'orders or rides' : tabs.find((t) => t.id === filter)?.label?.toLowerCase()} yet
            </p>
            <p className="text-xs text-gray-500">
              When you book a {filter === 'ride' ? 'ride' : filter === 'parcel' ? 'parcel' : filter === 'food' ? 'meal' : 'service'}, it will appear here.
            </p>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate(filter === 'ride' ? 'ride' : filter === 'parcel' ? 'parcel' : filter === 'food' ? 'food' : 'home')}
                className="mt-2 px-4 py-2 rounded-xl bg-[#FFD000] text-black text-xs font-black hover:bg-yellow-400 transition cursor-pointer"
              >
                {filter === 'ride' ? 'Book a Ride' : filter === 'parcel' ? 'Send a Parcel' : filter === 'food' ? 'Order Food' : 'Explore Services'}
              </button>
            )}
          </div>
        ) : (
          filtered.map((order) => (
            <div
              key={`${order.service}_${order.id}`}
              onClick={() => setSelectedOrder(order)}
              className="p-4 rounded-2xl bg-white border border-gray-100 shadow-xs space-y-3 cursor-pointer hover:border-gray-300 transition"
            >
              {/* Top Row: Service Icon + Title + Date + Status */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${order.service === 'food'
                      ? 'bg-orange-50 text-orange-600'
                      : order.service === 'ride'
                        ? 'bg-yellow-50 text-yellow-700'
                        : 'bg-blue-50 text-blue-600'
                    }`}>
                    {order.service === 'food' ? (
                      <Utensils className="w-4 h-4" />
                    ) : order.service === 'ride' ? (
                      <Bike className="w-4 h-4" />
                    ) : (
                      <Package className="w-4 h-4" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-extrabold text-xs text-gray-900 truncate">{order.title}</h3>
                    <p className="text-[11px] text-gray-400 font-medium">{order.date}</p>
                  </div>
                </div>
                <span className={`text-[10px] font-black px-2.5 py-1 rounded-full shrink-0 ${getStatusBadgeClass(order.status, order.active)}`}>
                  {formatStatusLabel(order.status)}
                </span>
              </div>

              {/* Easy-to-read Body: Route Timeline for Rides/Parcels, Items for Food */}
              {order.service === 'food' ? (
                <div className="bg-gray-50/90 rounded-xl px-3.5 py-2.5 space-y-1.5 border border-gray-100">
                  <p className="text-xs text-gray-800 font-semibold leading-snug">{order.subtitle}</p>
                  {order.drop && (
                    <p className="text-[11px] text-gray-500 flex items-center gap-1.5 truncate">
                      <MapPin className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                      <span className="truncate">{order.drop}</span>
                    </p>
                  )}
                </div>
              ) : (
                <div className="bg-gray-50/90 rounded-xl px-3.5 py-2.5 space-y-2 border border-gray-100">
                  <div className="relative pl-4 space-y-2.5">
                    <span className="absolute left-[3px] top-2 bottom-2 w-px border-l-2 border-dashed border-gray-300" />
                    <div className="relative flex items-start gap-2 text-xs">
                      <span className="absolute -left-4 top-1.5 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-emerald-100" />
                      <div className="min-w-0">
                        <span className="text-[10px] font-bold uppercase text-gray-400 block">Pickup</span>
                        <p className="font-semibold text-gray-800 text-xs leading-snug line-clamp-1">{order.pickup}</p>
                      </div>
                    </div>
                    <div className="relative flex items-start gap-2 text-xs">
                      <span className="absolute -left-4 top-1.5 w-2 h-2 rounded-full bg-red-500 ring-2 ring-red-100" />
                      <div className="min-w-0">
                        <span className="text-[10px] font-bold uppercase text-gray-400 block">Drop</span>
                        <p className="font-semibold text-gray-800 text-xs leading-snug line-clamp-1">{order.drop}</p>
                      </div>
                    </div>
                  </div>
                  <p className="text-[11px] text-gray-500 font-medium pt-1.5 border-t border-gray-200/70">
                    {order.subtitle}
                  </p>
                </div>
              )}

              {/* Footer: Fare + Action */}
              <div className="flex items-center justify-between pt-0.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-black text-sm text-gray-900">₹{order.total}</span>
                  {!(order.cancelled && String(order.payment || '').toLowerCase() === 'pending') && (
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-md bg-gray-100 text-gray-600">
                      {order.payment}
                    </span>
                  )}
                  {Number(order.raw?.discount || 0) > 0 && !order.cancelled && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700">
                      Saved ₹{Number(order.raw.discount)}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  {order.active ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onTrackOrder ? onTrackOrder(order.service, order) : onTrackFood?.();
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#FFD000] text-black font-extrabold text-xs hover:bg-yellow-400 transition cursor-pointer"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                      Track Live
                    </button>
                  ) : !order.cancelled ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDownloadInvoice(order);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-bold text-gray-700 hover:text-black px-2.5 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 transition cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Invoice
                    </button>
                  ) : onNavigate ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onNavigate(order.service === 'pickdrop' ? 'parcel' : order.service);
                      }}
                      className="text-xs font-bold text-gray-600 hover:text-black px-2.5 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 transition cursor-pointer"
                    >
                      Book Again
                    </button>
                  ) : null}
                  <ChevronRight className="w-4 h-4 text-gray-300" />
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Full Details Modal */}
      {selectedOrder && (() => {
        const raw = selectedOrder.raw || {};
        const itemsList = Array.isArray(raw.items) ? raw.items : [];
        const driverName = raw.partner_name || raw.rider_name || '';
        const driverPhone = raw.partner_phone || raw.rider_phone || '';
        const driverVehicle = raw.partner_vehicle || raw.vehicle_number || '';
        const otpCode = raw.otp || '';
        const subtotal = raw.subtotal ?? raw.food_base ?? null;
        const deliveryFee = raw.delivery_fee ?? null;
        const taxFee = raw.tax ?? raw.gst ?? null;
        const discountAmt = raw.discount ?? raw.coupon_discount ?? 0;

        return (
          <div
            className="fixed inset-0 z-[1200] bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setSelectedOrder(null)}
          >
            <div
              className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl max-h-[88vh] overflow-y-auto shadow-2xl pb-6 sm:pb-2"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="px-5 py-4 border-b border-gray-100 flex items-start justify-between gap-3 sticky top-0 bg-white z-10">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className={`text-[10px] font-black px-2.5 py-0.5 rounded-full ${getStatusBadgeClass(selectedOrder.status, selectedOrder.active)}`}>
                      {formatStatusLabel(selectedOrder.status)}
                    </span>
                    <span className="text-[11px] font-bold text-gray-400">#{selectedOrder.id}</span>
                  </div>
                  <h2 className="text-base font-black text-gray-900 mt-1">{selectedOrder.title}</h2>
                  <p className="text-[11px] text-gray-500 flex items-center gap-1 mt-0.5">
                    <Clock className="w-3 h-3" />
                    {selectedOrder.date}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedOrder(null)}
                  className="p-2 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4 text-xs">
                {/* Route / Address Section */}
                {(selectedOrder.pickup || selectedOrder.drop) && (
                  <div className="bg-gray-50 rounded-2xl p-3.5 space-y-2.5 border border-gray-100">
                    <p className="text-[10px] font-black uppercase text-gray-400 tracking-wider">
                      {selectedOrder.service === 'food' ? 'Restaurant & Delivery Address' : 'Route Details'}
                    </p>
                    {selectedOrder.pickup && (
                      <div className="flex items-start gap-2.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 mt-1 shrink-0" />
                        <div>
                          <span className="text-[10px] font-bold uppercase text-gray-400 block">
                            {selectedOrder.service === 'food' ? 'Restaurant' : 'Pickup'}
                          </span>
                          <p className="font-semibold text-gray-800">{selectedOrder.pickup}</p>
                        </div>
                      </div>
                    )}
                    {selectedOrder.drop && (
                      <div className="flex items-start gap-2.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-red-500 mt-1 shrink-0" />
                        <div>
                          <span className="text-[10px] font-bold uppercase text-gray-400 block">
                            {selectedOrder.service === 'food' ? 'Delivered To' : 'Drop'}
                          </span>
                          <p className="font-semibold text-gray-800">{selectedOrder.drop}</p>
                        </div>
                      </div>
                    )}
                    {raw.distance_km && (
                      <p className="text-[11px] font-bold text-gray-600 pt-1 border-t border-gray-200/70">
                        Distance: {raw.distance_km} km
                      </p>
                    )}
                  </div>
                )}

                {/* Food Items Breakdown */}
                {selectedOrder.service === 'food' && itemsList.length > 0 && (
                  <div className="bg-gray-50 rounded-2xl p-3.5 space-y-2 border border-gray-100">
                    <p className="text-[10px] font-black uppercase text-gray-400 tracking-wider">Ordered Items</p>
                    <div className="divide-y divide-gray-200/70">
                      {itemsList.map((item, idx) => {
                        const qty = item.quantity || item.qty || 1;
                        const price = Number(item.price || 0);
                        return (
                          <div key={idx} className="py-1.5 flex items-center justify-between gap-2">
                            <span className="font-semibold text-gray-800">
                              {item.name} × {qty}
                            </span>
                            {price > 0 && (
                              <span className="font-bold text-gray-900">₹{price * qty}</span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Parcel / Pick & Drop Package Details */}
                {(selectedOrder.service === 'parcel' || selectedOrder.service === 'pickdrop') && (
                  <div className="bg-gray-50 rounded-2xl p-3.5 space-y-1.5 border border-gray-100">
                    <p className="text-[10px] font-black uppercase text-gray-400 tracking-wider">Package Details</p>
                    <p className="font-semibold text-gray-800">{selectedOrder.subtitle}</p>
                    {raw.receiver_name && (
                      <p className="text-gray-600">
                        Receiver: <span className="font-bold text-gray-900">{raw.receiver_name}</span>
                        {raw.receiver_phone ? ` (${raw.receiver_phone})` : ''}
                      </p>
                    )}
                    {raw.instructions && (
                      <p className="text-gray-600">Notes: {raw.instructions}</p>
                    )}
                  </div>
                )}

                {/* Driver / Rider Info */}
                {(driverName || otpCode) && (
                  <div className="bg-yellow-50/70 rounded-2xl p-3.5 space-y-1.5 border border-yellow-200/70">
                    <p className="text-[10px] font-black uppercase text-yellow-800 tracking-wider">Partner &amp; Verification</p>
                    {driverName && (
                      <p className="font-bold text-gray-900 flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-yellow-700" />
                        {driverName}
                        {driverVehicle ? ` · ${driverVehicle}` : ''}
                      </p>
                    )}
                    {driverPhone && (
                      <p className="text-gray-700 flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-yellow-700" />
                        {driverPhone}
                      </p>
                    )}
                    {otpCode && selectedOrder.active && (
                      <p className="font-black text-gray-900">
                        OTP: <span className="px-2 py-0.5 rounded bg-yellow-200 text-black">{otpCode}</span>
                      </p>
                    )}
                  </div>
                )}

                {/* Payment Summary */}
                <div className="bg-gray-50 rounded-2xl p-3.5 space-y-1.5 border border-gray-100">
                  <p className="text-[10px] font-black uppercase text-gray-400 tracking-wider flex items-center gap-1">
                    <Receipt className="w-3 h-3" />
                    Payment Summary
                  </p>
                  {subtotal !== null && (
                    <div className="flex justify-between text-gray-600">
                      <span>Item / Base Fare</span>
                      <span className="font-semibold">₹{Number(subtotal)}</span>
                    </div>
                  )}
                  {deliveryFee !== null && Number(deliveryFee) > 0 && (
                    <div className="flex justify-between text-gray-600">
                      <span>Delivery Fee</span>
                      <span className="font-semibold">₹{Number(deliveryFee)}</span>
                    </div>
                  )}
                  {taxFee !== null && Number(taxFee) > 0 && (
                    <div className="flex justify-between text-gray-600">
                      <span>Taxes &amp; Charges</span>
                      <span className="font-semibold">₹{Number(taxFee)}</span>
                    </div>
                  )}
                  {Number(discountAmt) > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Discount Applied</span>
                      <span className="font-bold">-₹{Number(discountAmt)}</span>
                    </div>
                  )}
                  <div className="flex justify-between items-center pt-1.5 border-t border-gray-200/70">
                    <span className="font-black text-gray-900">Total ({selectedOrder.payment})</span>
                    <span className="font-black text-base text-gray-900">₹{selectedOrder.total}</span>
                  </div>
                  {raw.razorpay_payment_id && (
                    <p className="text-[10px] text-gray-400">Payment Ref: {raw.razorpay_payment_id}</p>
                  )}
                </div>

                {/* Modal Actions */}
                <div className="flex items-center gap-2 pt-1">
                  {selectedOrder.active && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = selectedOrder;
                        setSelectedOrder(null);
                        onTrackOrder ? onTrackOrder(target.service, target) : onTrackFood?.();
                      }}
                      className="flex-1 py-2.5 rounded-xl bg-[#FFD000] text-black font-black text-xs hover:bg-yellow-400 transition cursor-pointer"
                    >
                      Track Live
                    </button>
                  )}
                  {!selectedOrder.cancelled && (
                    <button
                      type="button"
                      onClick={() => handleDownloadInvoice(selectedOrder)}
                      className="flex-1 py-2.5 rounded-xl bg-gray-900 text-white font-black text-xs hover:bg-black transition cursor-pointer inline-flex items-center justify-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download Invoice
                    </button>
                  )}
                  {onNavigate && (
                    <button
                      type="button"
                      onClick={() => {
                        const svc = selectedOrder.service === 'pickdrop' ? 'parcel' : selectedOrder.service;
                        setSelectedOrder(null);
                        onNavigate(svc);
                      }}
                      className="flex-1 py-2.5 rounded-xl bg-gray-100 text-gray-800 font-black text-xs hover:bg-gray-200 transition cursor-pointer"
                    >
                      {selectedOrder.service === 'food' ? 'Order Again' : 'Book Again'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

export default OrdersHistory;
