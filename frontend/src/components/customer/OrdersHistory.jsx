import React, { useState, useEffect } from 'react';
import { Package, Bike, Utensils, MapPin, ChevronRight, CheckCircle2, Clock } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiRequest } from '../../services/api';

export const OrdersHistory = ({ onTrackFood, onNavigate }) => {
  const { currentUser } = useApp();
  const [filter, setFilter] = useState('all');

  const [orders, setOrders] = useState([
    {
      id: 'ord_98412',
      service: 'food',
      title: 'Paradise Biryani',
      items: 'Chicken Biryani x1, Mutton Biryani x1',
      date: 'Today, 09:00 PM',
      total: 598,
      status: 'In Transit',
      active: true
    }
  ]);

  useEffect(() => {
    const uid = currentUser?.id || 'usr_srilatha';
    Promise.all([
      apiRequest(`/food/orders?userId=${encodeURIComponent(uid)}`),
      apiRequest(`/rides?userId=${encodeURIComponent(uid)}`),
      apiRequest(`/parcels?userId=${encodeURIComponent(uid)}`)
    ]).then(([foodRes, ridesRes, parcelsRes]) => {
      const merged = [];
      (foodRes?.orders || []).forEach((o) => {
        const itemsText = Array.isArray(o.items)
          ? o.items.map((i) => `${i.name} x${i.quantity || i.qty || 1}`).join(', ')
          : 'Food Order';
        merged.push({
          id: o.id,
          service: 'food',
          title: o.restaurant_name || 'Restaurant Order',
          items: itemsText || 'Food Order',
          date: o.created_at ? new Date(o.created_at).toLocaleString('en-IN') : 'Recent',
          total: Number(o.total || 0),
          status: o.status || 'placed',
          active: !['delivered', 'completed', 'cancelled', 'rejected'].includes(o.status)
        });
      });
      (ridesRes?.rides || []).forEach((r) => {
        merged.push({
          id: r.id,
          service: 'ride',
          title: `${(r.vehicle_type || 'Bike').toUpperCase()} Ride to ${r.drop_location || 'Destination'}`,
          items: `${r.distance_km || 5} km · ${r.partner_vehicle || 'V RIDE'}`,
          date: r.created_at ? new Date(r.created_at).toLocaleString('en-IN') : 'Recent',
          total: Number(r.fare || 0),
          status: r.status || 'searching',
          active: !['completed', 'cancelled'].includes(r.status)
        });
      });
      (parcelsRes?.parcels || []).forEach((p) => {
        merged.push({
          id: p.id,
          service: 'parcel',
          title: `Parcel to ${p.drop_address || 'Destination'}`,
          items: `${p.package_type || 'Parcel'} · ${(p.package_size || 'small').toUpperCase()}`,
          date: p.created_at ? new Date(p.created_at).toLocaleString('en-IN') : 'Recent',
          total: Number(p.fare || 0),
          status: p.status || 'searching',
          active: !['delivered', 'completed', 'cancelled'].includes(p.status)
        });
      });
      if (foodRes?.success || ridesRes?.success || parcelsRes?.success) {
        setOrders(merged);
      }
    });
  }, [currentUser?.id]);

  const filtered = filter === 'all' ? orders : orders.filter(o => o.service === filter);

  return (
    <div className="flex flex-col bg-[#f8f9fa] pb-2 select-none">
      <div className="px-5 py-4 bg-white border-b border-gray-100">
        <h1 className="text-base font-bold text-gray-900">Orders & Rides History</h1>
        {/* Filters */}
        <div className="flex gap-2 mt-3 overflow-x-auto no-scrollbar">
          {['all', 'food', 'ride', 'parcel', 'pickdrop'].map(tab => (
            <button
              key={tab}
              onClick={() => setFilter(tab)}
              className={`px-3 py-1.5 rounded-full text-xs font-bold capitalize transition whitespace-nowrap ${
                filter === tab ? 'bg-black text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {tab === 'all' ? 'All Orders' : tab}
            </button>
          ))}
        </div>
      </div>

      <div className="p-4 space-y-3">
        {filtered.map(order => (
          <div
            key={order.id}
            className="p-4 rounded-2xl bg-white border border-gray-100 shadow-sm space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="p-2 rounded-xl bg-yellow-50 text-yellow-800 text-sm">
                  {order.service === 'food' ? '🍲' : order.service === 'ride' ? '🛵' : '📦'}
                </span>
                <div>
                  <h3 className="font-extrabold text-xs text-gray-900">{order.title}</h3>
                  <span className="text-[10px] text-gray-400 font-medium">{order.date}</span>
                </div>
              </div>
              <span className={`text-[10px] font-black px-2.5 py-1 rounded-full ${
                order.active ? 'bg-yellow-100 text-yellow-900 animate-pulse' : 'bg-green-100 text-green-800'
              }`}>
                {order.status}
              </span>
            </div>

            <p className="text-xs text-gray-600 font-medium">{order.items}</p>

            <div className="flex items-center justify-between pt-2 border-t border-gray-100 text-xs">
              <span className="font-black text-gray-900">Total: ₹{order.total}</span>
              {order.active ? (
                <button
                  onClick={onTrackFood}
                  className="px-3 py-1.5 rounded-xl bg-vride-yellow text-black font-extrabold text-xs shadow-xs hover:bg-yellow-400 transition"
                >
                  Track Live →
                </button>
              ) : (
                <button
                  onClick={() => alert(`Invoice #${order.id} generated! Sent to registered email.`)}
                  className="text-xs font-bold text-gray-600 hover:text-black"
                >
                  Download Invoice
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
export default OrdersHistory;
