import React, { useState, useEffect } from 'react';
import {
  Plus, Trash2, Star, MessageSquare, Flag, CheckCircle2,
  Clock, FileText, Download, ShieldCheck, Send, Users, Tag, Edit3, Ticket, X, BarChart3, AlertTriangle
} from 'lucide-react';
import { apiRequest } from '../../services/api';
import LiveAiSupportChat from '../common/LiveAiSupportChat';
import CustomSelect from '../common/CustomSelect';

export const VendorStaffView = ({ restaurantId, staffList, setStaffList, showToast }) => {
  const [name, setName] = useState('');
  const [role, setRole] = useState('Kitchen Staff');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    const res = await apiRequest(`/vendor/${restaurantId}/staff`, {
      method: 'POST',
      body: JSON.stringify({ name: name.trim(), role, phone: phone.trim() })
    });
    setSaving(false);
    const created = res?.data || { id: 'stf_' + Date.now(), name: name.trim(), role, phone: phone.trim(), active: true };
    setStaffList((p) => [created, ...p]);
    setName('');
    setPhone('');
    showToast(`${created.name} added as ${role}`);
  };

  const handleToggle = async (staff) => {
    const active = !staff.active;
    await apiRequest(`/vendor/${restaurantId}/staff/${staff.id}`, {
      method: 'PUT',
      body: JSON.stringify({ active })
    });
    setStaffList((p) => p.map((s) => (s.id === staff.id ? { ...s, active } : s)));
    showToast(`${staff.name} ${active ? 'activated' : 'deactivated'}`);
  };

  const handleRemove = async (staffId) => {
    await apiRequest(`/vendor/${restaurantId}/staff/${staffId}`, { method: 'DELETE' });
    setStaffList((p) => p.filter((x) => x.id !== staffId));
    showToast('Staff member removed');
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-[#10151F]" />
          <h3 className="font-black text-sm">Add Staff Member</h3>
        </div>
        <form onSubmit={handleAdd} className="space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Staff full name *"
              required
              className="px-3 py-2.5 rounded-xl border border-gray-200 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-[#FFD000]"
            />
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Mobile number"
              className="px-3 py-2.5 rounded-xl border border-gray-200 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-[#FFD000]"
            />
          </div>
          <div className="flex gap-2">
            <CustomSelect
              value={role}
              onChange={(val) => setRole(val)}
              className="flex-1"
              options={[
                { value: 'Owner/Admin', label: 'Owner/Admin (Full Access)' },
                { value: 'Order Staff', label: 'Order Staff (Orders Only)' },
                { value: 'Kitchen Staff', label: 'Kitchen Staff (Preparing Workflow)' },
                { value: 'Menu Staff', label: 'Menu Staff (Menu Management)' }
              ]}
            />
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2.5 rounded-xl bg-[#FFD000] text-black font-black text-xs flex items-center gap-1 shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{saving ? 'Adding...' : 'Add'}</span>
            </button>
          </div>
        </form>
      </div>

      <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-2.5">
        <h3 className="font-black text-sm">Active Team ({staffList.length})</h3>
        {staffList.length === 0 ? (
          <p className="text-xs text-gray-500 py-4 text-center">No staff members added yet.</p>
        ) : (
          staffList.map((s) => (
            <div key={s.id} className="p-3 rounded-xl bg-gray-50 border border-gray-200 flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <span className="font-black text-gray-900 block truncate">{s.name}</span>
                <span className="text-[11px] text-gray-500 font-semibold">{s.role}{s.phone ? ` · ${s.phone}` : ''}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleToggle(s)}
                  className={`px-2.5 py-1 rounded-full text-[10px] font-black ${s.active !== false ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-200 text-gray-600'
                    }`}
                >
                  {s.active !== false ? 'Active' : 'Inactive'}
                </button>
                <button
                  type="button"
                  onClick={() => handleRemove(s.id)}
                  className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                  aria-label="Remove staff"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export const VendorOffersView = ({ restaurantId, offersList, setOffersList, menuItems = [], categories = [], showToast }) => {
  const [promoTab, setPromoTab] = useState('offers'); // 'offers' | 'coupons' | 'reports'
  const [showForm, setShowForm] = useState(false);

  const todayIso = new Date().toISOString().slice(0, 10);

  // Offers state
  const [editingOfferId, setEditingOfferId] = useState(null);
  const [title, setTitle] = useState('');
  const [offerType, setOfferType] = useState('Restaurant Offer');
  const [offerDiscountType, setOfferDiscountType] = useState('percent');
  const [offerDiscountValue, setOfferDiscountValue] = useState('20');
  const [minOrder, setMinOrder] = useState('199');
  const [offerMaxDiscount, setOfferMaxDiscount] = useState('100');
  const [offerStartDate, setOfferStartDate] = useState(todayIso);
  const [validUntil, setValidUntil] = useState('2026-12-31');
  const [offerScope, setOfferScope] = useState('all'); // 'all' | 'product' | 'category'
  const [offerTargetId, setOfferTargetId] = useState('');
  const [savingOffer, setSavingOffer] = useState(false);

  // Coupons state
  const [couponsList, setCouponsList] = useState([]);
  const [loadingCoupons, setLoadingCoupons] = useState(false);
  const [editingCouponId, setEditingCouponId] = useState(null);
  const [couponCode, setCouponCode] = useState('');
  const [couponTitle, setCouponTitle] = useState('');
  const [couponDesc, setCouponDesc] = useState('');
  const [discountType, setDiscountType] = useState('percent'); // 'percent' | 'flat'
  const [discountValue, setDiscountValue] = useState('20');
  const [couponMinOrder, setCouponMinOrder] = useState('199');
  const [maxDiscount, setMaxDiscount] = useState('100');
  const [couponStartDate, setCouponStartDate] = useState(todayIso);
  const [couponValidUntil, setCouponValidUntil] = useState('2026-12-31');
  const [couponUsageLimit, setCouponUsageLimit] = useState('0');
  const [couponScope, setCouponScope] = useState('all');
  const [couponTargetId, setCouponTargetId] = useState('');
  const [savingCoupon, setSavingCoupon] = useState(false);

  useEffect(() => {
    let mounted = true;
    const loadCoupons = async () => {
      setLoadingCoupons(true);
      const res = await apiRequest(`/vendor/${restaurantId}/coupons`);
      if (mounted && res?.success && Array.isArray(res.data)) {
        setCouponsList(res.data);
      }
      if (mounted) setLoadingCoupons(false);
    };
    loadCoupons();
    return () => { mounted = false; };
  }, [restaurantId]);

  const productOptions = menuItems.map((m) => ({ value: String(m.id), label: `${m.name} (₹${m.price})` }));
  const categoryOptions = categories.map((c) => ({ value: String(c.name || c), label: String(c.name || c) }));

  const resolveTargetName = (scope, targetId) => {
    if (scope === 'product') {
      const found = menuItems.find((m) => String(m.id) === String(targetId));
      return found ? found.name : targetId;
    }
    if (scope === 'category') return targetId;
    return '';
  };

  const needsApprovalHint = (dType, dVal) => {
    const val = Number(dVal || 0);
    return dType === 'flat' ? val > 150 : val > 30;
  };

  const resetOfferForm = () => {
    setEditingOfferId(null);
    setTitle('');
    setOfferType('Restaurant Offer');
    setOfferDiscountType('percent');
    setOfferDiscountValue('20');
    setMinOrder('199');
    setOfferMaxDiscount('100');
    setOfferStartDate(todayIso);
    setValidUntil('2026-12-31');
    setOfferScope('all');
    setOfferTargetId('');
  };

  const resetCouponForm = () => {
    setEditingCouponId(null);
    setCouponCode('');
    setCouponTitle('');
    setCouponDesc('');
    setDiscountType('percent');
    setDiscountValue('20');
    setCouponMinOrder('199');
    setMaxDiscount('100');
    setCouponStartDate(todayIso);
    setCouponValidUntil('2026-12-31');
    setCouponUsageLimit('0');
    setCouponScope('all');
    setCouponTargetId('');
  };

  const startEditOffer = (o) => {
    setPromoTab('offers');
    setEditingOfferId(o.id);
    setTitle(o.title || '');
    setOfferType(o.type || 'Restaurant Offer');
    setOfferDiscountType(o.discount_type || o.discountType || 'percent');
    setOfferDiscountValue(String(o.discount_value ?? o.discountValue ?? o.discountPercent ?? o.discount_percent ?? 20));
    setMinOrder(String(o.minOrder ?? o.min_order ?? 199));
    setOfferMaxDiscount(String(o.max_discount ?? o.maxDiscount ?? 100));
    setOfferStartDate(o.start_date ?? o.startDate ?? todayIso);
    setValidUntil(o.validUntil ?? o.valid_until ?? '2026-12-31');
    const sc = o.scope || 'all';
    setOfferScope(sc);
    setOfferTargetId(sc === 'category' ? (o.target_name || o.target_id || '') : (o.target_id || ''));
    setShowForm(true);
  };

  const startEditCoupon = (c) => {
    setPromoTab('coupons');
    setEditingCouponId(c.id);
    setCouponCode(c.code || '');
    setCouponTitle(c.title || '');
    setCouponDesc(c.description || '');
    setDiscountType(c.discount_type || c.discountType || 'percent');
    setDiscountValue(String(c.discount_value ?? c.discountValue ?? 20));
    setCouponMinOrder(String(c.min_order ?? c.minOrder ?? 199));
    setMaxDiscount(String(c.max_discount ?? c.maxDiscount ?? 100));
    setCouponStartDate(c.start_date ?? c.startDate ?? todayIso);
    setCouponValidUntil(c.valid_until ?? c.validUntil ?? '2026-12-31');
    setCouponUsageLimit(String(c.usage_limit ?? c.usageLimit ?? 0));
    const sc = c.scope || 'all';
    setCouponScope(sc);
    setCouponTargetId(sc === 'category' ? (c.target_name || c.target_id || '') : (c.target_id || ''));
    setShowForm(true);
  };

  const handleSaveOffer = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    if (offerScope !== 'all' && !offerTargetId) {
      return showToast(`Select a ${offerScope === 'product' ? 'menu item' : 'category'} for this offer`);
    }
    setSavingOffer(true);
    const payload = {
      title: title.trim(),
      type: offerType,
      discountType: offerDiscountType,
      discountValue: Number(offerDiscountValue || 0),
      discountPercent: offerDiscountType === 'percent' ? Number(offerDiscountValue || 0) : 0,
      minOrder: Number(minOrder || 0),
      maxDiscount: offerDiscountType === 'percent' ? Number(offerMaxDiscount || 0) : 0,
      startDate: offerStartDate,
      validUntil,
      scope: offerScope,
      targetId: offerScope === 'all' ? '' : offerTargetId,
      targetName: resolveTargetName(offerScope, offerTargetId)
    };
    const isEdit = Boolean(editingOfferId);
    const res = await apiRequest(
      isEdit ? `/vendor/${restaurantId}/offers/${editingOfferId}` : `/vendor/${restaurantId}/offers`,
      { method: isEdit ? 'PUT' : 'POST', body: JSON.stringify(payload) }
    );
    setSavingOffer(false);
    if (res && !res.success) {
      showToast(res.message || `Failed to ${isEdit ? 'update' : 'create'} offer`);
      return;
    }
    const savedItem = res?.data || {
      id: editingOfferId || 'off_' + Date.now(),
      ...payload,
      status: 'active',
      active: true
    };
    if (isEdit) {
      setOffersList((p) => p.map((x) => (x.id === editingOfferId ? { ...x, ...savedItem } : x)));
      showToast(savedItem.approval_status === 'pending_approval' ? 'Offer updated & sent for Admin approval!' : 'Offer updated!');
    } else {
      setOffersList((p) => [savedItem, ...p]);
      showToast(savedItem.approval_status === 'pending_approval' ? 'Offer submitted for Admin approval!' : 'Offer created and enabled!');
    }
    resetOfferForm();
    setShowForm(false);
  };

  const handleToggleOffer = async (o) => {
    const isCurrentlyActive = o.active !== false && o.status !== 'paused';
    const nextActive = !isCurrentlyActive;
    const res = await apiRequest(`/vendor/${restaurantId}/offers/${o.id}`, {
      method: 'PUT',
      body: JSON.stringify({ active: nextActive, status: nextActive ? 'active' : 'paused' })
    });
    if (res && !res.success) return showToast(res.message || 'Failed to update offer');
    setOffersList((p) => p.map((x) => (x.id === o.id ? { ...x, ...(res?.data || {}), active: nextActive, status: nextActive ? 'active' : 'paused' } : x)));
    showToast(nextActive ? 'Offer enabled' : 'Offer disabled');
  };

  const handleDeleteOffer = async (o) => {
    const res = await apiRequest(`/vendor/${restaurantId}/offers/${o.id}`, { method: 'DELETE' });
    if (res && !res.success) return showToast(res.message || 'Failed to delete offer');
    setOffersList((p) => p.filter((x) => x.id !== o.id));
    if (editingOfferId === o.id) {
      resetOfferForm();
      setShowForm(false);
    }
    showToast('Offer deleted');
  };

  const handleSaveCoupon = async (e) => {
    e.preventDefault();
    const cleanCode = couponCode.trim().toUpperCase();
    if (!cleanCode) return showToast('Enter a coupon code');
    if (couponScope !== 'all' && !couponTargetId) {
      return showToast(`Select a ${couponScope === 'product' ? 'menu item' : 'category'} for this coupon`);
    }
    setSavingCoupon(true);
    const payload = {
      code: cleanCode,
      title: couponTitle.trim() || `${cleanCode} Discount`,
      description: couponDesc.trim(),
      discountType,
      discountValue: Number(discountValue || 0),
      minOrder: Number(couponMinOrder || 0),
      maxDiscount: discountType === 'percent' ? Number(maxDiscount || 0) : 0,
      startDate: couponStartDate,
      validUntil: couponValidUntil,
      usageLimit: Number(couponUsageLimit || 0),
      scope: couponScope,
      targetId: couponScope === 'all' ? '' : couponTargetId,
      targetName: resolveTargetName(couponScope, couponTargetId)
    };
    const isEdit = Boolean(editingCouponId);
    const res = await apiRequest(
      isEdit ? `/vendor/${restaurantId}/coupons/${editingCouponId}` : `/vendor/${restaurantId}/coupons`,
      { method: isEdit ? 'PUT' : 'POST', body: JSON.stringify(payload) }
    );
    setSavingCoupon(false);
    if (res && !res.success) {
      showToast(res.message || `Failed to ${isEdit ? 'update' : 'create'} coupon`);
      return;
    }
    const savedItem = res?.data || {
      id: editingCouponId || 'cpn_' + Date.now(),
      ...payload,
      discount_type: payload.discountType,
      discount_value: payload.discountValue,
      min_order: payload.minOrder,
      max_discount: payload.maxDiscount,
      start_date: payload.startDate,
      valid_until: payload.validUntil,
      usage_limit: payload.usageLimit,
      active: true
    };
    if (isEdit) {
      setCouponsList((p) => p.map((x) => (x.id === editingCouponId ? { ...x, ...savedItem } : x)));
      showToast(savedItem.approval_status === 'pending_approval' ? 'Coupon updated & sent for Admin approval!' : 'Coupon updated!');
    } else {
      setCouponsList((p) => [savedItem, ...p]);
      showToast(savedItem.approval_status === 'pending_approval' ? 'Coupon submitted for Admin approval!' : 'Coupon created and enabled!');
    }
    resetCouponForm();
    setShowForm(false);
  };

  const handleToggleCoupon = async (c) => {
    const nextActive = c.active === false;
    const res = await apiRequest(`/vendor/${restaurantId}/coupons/${c.id}`, {
      method: 'PUT',
      body: JSON.stringify({ active: nextActive })
    });
    if (res && !res.success) return showToast(res.message || 'Failed to update coupon');
    setCouponsList((p) => p.map((x) => (x.id === c.id ? { ...x, ...(res?.data || {}), active: nextActive } : x)));
    showToast(nextActive ? 'Coupon enabled' : 'Coupon disabled');
  };

  const handleDeleteCoupon = async (c) => {
    const res = await apiRequest(`/vendor/${restaurantId}/coupons/${c.id}`, { method: 'DELETE' });
    if (res && !res.success) return showToast(res.message || 'Failed to delete coupon');
    setCouponsList((p) => p.filter((x) => x.id !== c.id));
    if (editingCouponId === c.id) {
      resetCouponForm();
      setShowForm(false);
    }
    showToast('Coupon deleted');
  };

  const allPromoRows = [
    ...couponsList.map((c) => ({
      id: c.id,
      kind: 'Coupon',
      label: c.code,
      title: c.title,
      scope: c.scope || 'all',
      targetName: c.target_name || '',
      used: Number(c.used_count || 0),
      limit: Number(c.usage_limit || 0),
      discountGiven: Number(c.total_discount_given || 0),
      revenue: Number(c.revenue_generated || 0),
      active: c.active !== false,
      approval: c.approval_status || 'approved'
    })),
    ...offersList.map((o) => ({
      id: o.id,
      kind: 'Offer',
      label: o.title,
      title: o.type || 'Offer',
      scope: o.scope || 'all',
      targetName: o.target_name || '',
      used: Number(o.used_count || 0),
      limit: 0,
      discountGiven: Number(o.total_discount_given || 0),
      revenue: Number(o.revenue_generated || 0),
      active: o.active !== false && o.status !== 'paused',
      approval: o.approval_status || 'approved'
    }))
  ];
  const totalRedemptions = allPromoRows.reduce((s, r) => s + r.used, 0);
  const totalDiscountGiven = allPromoRows.reduce((s, r) => s + r.discountGiven, 0);
  const totalRevenueGen = allPromoRows.reduce((s, r) => s + r.revenue, 0);
  const activePromoCount = allPromoRows.filter((r) => r.active && r.approval === 'approved').length;

  const exportPromoReportCsv = () => {
    const headers = ['Kind', 'Name/Code', 'Title', 'Scope', 'Target', 'Status', 'Approval', 'Redemptions', 'Usage Limit', 'Discount Given (INR)', 'Revenue Generated (INR)'];
    const lines = [
      headers.join(','),
      ...allPromoRows.map((r) =>
        [
          r.kind,
          `"${String(r.label || '').replace(/"/g, '""')}"`,
          `"${String(r.title || '').replace(/"/g, '""')}"`,
          r.scope,
          `"${String(r.targetName || 'Storewide').replace(/"/g, '""')}"`,
          r.active ? 'Active' : 'Inactive',
          r.approval,
          r.used,
          r.limit || 'Unlimited',
          r.discountGiven,
          r.revenue
        ].join(',')
      )
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `promo_performance_${restaurantId || 'vendor'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Promo performance report exported!');
  };

  return (
    <div className="space-y-4">
      {/* Header & Tabs */}
      <div className="bg-white rounded-2xl border border-gray-200 p-3.5 space-y-3 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-black text-base text-gray-900">Offers & Coupons</h2>
            <p className="text-[11px] text-gray-500 font-medium">Create, target, schedule & track promotions</p>
          </div>
          {promoTab !== 'reports' && (
            <button
              type="button"
              onClick={() => {
                if (showForm) {
                  resetOfferForm();
                  resetCouponForm();
                  setShowForm(false);
                } else {
                  resetOfferForm();
                  resetCouponForm();
                  setShowForm(true);
                }
              }}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#FFD000] hover:bg-amber-400 text-[#10151F] font-black text-xs shadow-xs active:scale-95 transition cursor-pointer shrink-0"
            >
              {showForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              <span>{showForm ? 'Close' : promoTab === 'offers' ? 'New Offer' : 'New Coupon'}</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-3 gap-1.5 bg-gray-100 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => {
              setPromoTab('offers');
              setEditingCouponId(null);
            }}
            className={`py-2 rounded-lg text-[11px] font-black flex items-center justify-center gap-1 transition cursor-pointer ${promoTab === 'offers' ? 'bg-[#10151F] text-[#FFD000] shadow-xs' : 'text-gray-600 hover:text-gray-900'}`}
          >
            <Tag className="w-3.5 h-3.5" />
            <span>Offers ({offersList.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setPromoTab('coupons');
              setEditingOfferId(null);
            }}
            className={`py-2 rounded-lg text-[11px] font-black flex items-center justify-center gap-1 transition cursor-pointer ${promoTab === 'coupons' ? 'bg-[#10151F] text-[#FFD000] shadow-xs' : 'text-gray-600 hover:text-gray-900'}`}
          >
            <Ticket className="w-3.5 h-3.5" />
            <span>Coupons ({couponsList.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setPromoTab('reports');
              setShowForm(false);
            }}
            className={`py-2 rounded-lg text-[11px] font-black flex items-center justify-center gap-1 transition cursor-pointer ${promoTab === 'reports' ? 'bg-[#10151F] text-[#FFD000] shadow-xs' : 'text-gray-600 hover:text-gray-900'}`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Reports</span>
          </button>
        </div>
      </div>

      {/* Create / Edit Offer Form */}
      {showForm && promoTab === 'offers' && (
        <div className="bg-white rounded-2xl border border-amber-200 p-4 space-y-3 shadow-xs">
          <div className="flex items-center justify-between">
            <h3 className="font-black text-sm text-gray-900 flex items-center gap-2">
              <Tag className="w-4 h-4 text-amber-600" />
              <span>{editingOfferId ? 'Edit Offer' : 'Create New Offer'}</span>
            </h3>
            {editingOfferId && (
              <button
                type="button"
                onClick={() => { resetOfferForm(); setShowForm(false); }}
                className="text-[11px] font-bold text-gray-500 hover:text-gray-800 cursor-pointer"
              >
                Cancel Edit
              </button>
            )}
          </div>
          <form onSubmit={handleSaveOffer} className="space-y-3 text-xs">
            <div>
              <label className="text-[11px] font-bold text-gray-600 block mb-1">Offer Title *</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Flat ₹80 OFF on Biryani"
                required
                className="w-full px-3 py-2.5 rounded-xl border border-gray-200 font-semibold focus:outline-none focus:ring-2 focus:ring-[#FFD000]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-[11px] font-bold text-gray-600 block mb-1">Offer Type</label>
                <CustomSelect
                  value={offerType}
                  onChange={(val) => setOfferType(val)}
                  options={[
                    { value: 'Restaurant Offer', label: 'Restaurant Offer' },
                    { value: 'Product Discount', label: 'Product Discount' },
                    { value: 'Category Offer', label: 'Category Offer' },
                    { value: 'Combo', label: 'Combo Deal' }
                  ]}
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-gray-600 block mb-1">Applies To</label>
                <CustomSelect
                  value={offerScope}
                  onChange={(val) => {
                    setOfferScope(val);
                    setOfferTargetId('');
                  }}
                  options={[
                    { value: 'all', label: 'All Menu Items' },
                    { value: 'product', label: 'Specific Product' },
                    { value: 'category', label: 'Specific Category' }
                  ]}
                />
              </div>
            </div>

            {offerScope === 'product' && (
              <div>
                <label className="text-[11px] font-bold text-gray-600 block mb-1">Select Product *</label>
                <CustomSelect
                  value={offerTargetId}
                  onChange={(val) => setOfferTargetId(val)}
                  placeholder="Choose a menu item..."
                  options={productOptions}
                />
              </div>
            )}
            {offerScope === 'category' && (
              <div>
                <label className="text-[11px] font-bold text-gray-600 block mb-1">Select Category *</label>
                <CustomSelect
                  value={offerTargetId}
                  onChange={(val) => setOfferTargetId(val)}
                  placeholder="Choose a food category..."
                  options={categoryOptions}
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-[11px] font-bold text-gray-600 block mb-1">Discount Type</label>
                <CustomSelect
                  value={offerDiscountType}
                  onChange={(val) => setOfferDiscountType(val)}
                  options={[
                    { value: 'percent', label: 'Percentage (%)' },
                    { value: 'flat', label: 'Fixed Amount (₹)' }
                  ]}
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-gray-600 block mb-1">
                  {offerDiscountType === 'percent' ? 'Discount (%)' : 'Discount (₹)'}
                </label>
                <input
                  type="number"
                  value={offerDiscountValue}
                  onChange={(e) => setOfferDiscountValue(e.target.value)}
                  min="1"
                  max={offerDiscountType === 'percent' ? '90' : '2000'}
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 font-semibold focus:outline-none focus:ring-2 focus:ring-[#FFD000]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-[11px] font-bold text-gray-600 block mb-1">Min Order (₹)</label>
                <input
                  type="number"
                  value={minOrder}
                  onChange={(e) => setMinOrder(e.target.value)}
                  min="0"
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 font-semibold focus:outline-none focus:ring-2 focus:ring-[#FFD000]"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-gray-600 block mb-1">Max Discount (₹)</label>
                <input
                  type="number"
                  value={offerDiscountType === 'flat' ? offerDiscountValue : offerMaxDiscount}
                  onChange={(e) => setOfferMaxDiscount(e.target.value)}
                  disabled={offerDiscountType === 'flat'}
                  min="0"
                  placeholder="0 = No cap"
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 font-semibold focus:outline-none focus:ring-2 focus:ring-[#FFD000] disabled:bg-gray-50 disabled:text-gray-400"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-[11px] font-bold text-gray-600 block mb-1">Start Date</label>
                <input
                  type="date"
                  value={offerStartDate}
                  onChange={(e) => setOfferStartDate(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 font-semibold focus:outline-none focus:ring-2 focus:ring-[#FFD000]"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-gray-600 block mb-1">Expiry Date</label>
                <input
                  type="date"
                  value={validUntil}
                  onChange={(e) => setValidUntil(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 font-semibold focus:outline-none focus:ring-2 focus:ring-[#FFD000]"
                />
              </div>
            </div>

            {needsApprovalHint(offerDiscountType, offerDiscountValue) && (
              <div className="flex items-start gap-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                <span>High-value discounts (&gt;30% or &gt;₹150) require Admin approval before going live.</span>
              </div>
            )}

            <button
              type="submit"
              disabled={savingOffer}
              className="w-full py-2.5 rounded-xl bg-[#FFD000] hover:bg-amber-400 text-[#10151F] font-black text-xs shadow-xs cursor-pointer transition"
            >
              {savingOffer ? 'Saving...' : editingOfferId ? 'Save Offer Changes' : 'Publish Offer'}
            </button>
          </form>
        </div>
      )}

      {/* Create / Edit Coupon Form */}
      {showForm && promoTab === 'coupons' && (
        <div className="bg-white rounded-2xl border border-amber-200 p-4 space-y-3 shadow-xs">
          <div className="flex items-center justify-between">
            <h3 className="font-black text-sm text-gray-900 flex items-center gap-2">
              <Ticket className="w-4 h-4 text-amber-600" />
              <span>{editingCouponId ? 'Edit Coupon' : 'Create New Coupon'}</span>
            </h3>
            {editingCouponId && (
              <button
                type="button"
                onClick={() => { resetCouponForm(); setShowForm(false); }}
                className="text-[11px] font-bold text-gray-500 hover:text-gray-800 cursor-pointer"
              >
                Cancel Edit
              </button>
            )}
          </div>
          <form onSubmit={handleSaveCoupon} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-[11px] font-bold text-gray-600 block mb-1">Coupon Code *</label>
                <input
                  type="text"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                  placeholder="e.g. BIRYANI20"
                  required
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 font-black uppercase tracking-wider focus:outline-none focus:ring-2 focus:ring-[#FFD000]"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-gray-600 block mb-1">Coupon Title *</label>
                <input
                  type="text"
                  value={couponTitle}
                  onChange={(e) => setCouponTitle(e.target.value)}
                  placeholder="e.g. 20% Off Special"
                  required
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 font-semibold focus:outline-none focus:ring-2 focus:ring-[#FFD000]"
                />
              </div>
            </div>

            <div>
              <label className="text-[11px] font-bold text-gray-600 block mb-1">Applies To</label>
              <CustomSelect
                value={couponScope}
                onChange={(val) => {
                  setCouponScope(val);
                  setCouponTargetId('');
                }}
                options={[
                  { value: 'all', label: 'All Menu Items' },
                  { value: 'product', label: 'Specific Product' },
                  { value: 'category', label: 'Specific Category' }
                ]}
              />
            </div>

            {couponScope === 'product' && (
              <div>
                <label className="text-[11px] font-bold text-gray-600 block mb-1">Select Product *</label>
                <CustomSelect
                  value={couponTargetId}
                  onChange={(val) => setCouponTargetId(val)}
                  placeholder="Choose a menu item..."
                  options={productOptions}
                />
              </div>
            )}
            {couponScope === 'category' && (
              <div>
                <label className="text-[11px] font-bold text-gray-600 block mb-1">Select Category *</label>
                <CustomSelect
                  value={couponTargetId}
                  onChange={(val) => setCouponTargetId(val)}
                  placeholder="Choose a food category..."
                  options={categoryOptions}
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-[11px] font-bold text-gray-600 block mb-1">Discount Type</label>
                <CustomSelect
                  value={discountType}
                  onChange={(val) => setDiscountType(val)}
                  options={[
                    { value: 'percent', label: 'Percentage (%)' },
                    { value: 'flat', label: 'Flat Amount (₹)' }
                  ]}
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-gray-600 block mb-1">
                  {discountType === 'percent' ? 'Discount (%)' : 'Discount (₹)'}
                </label>
                <input
                  type="number"
                  value={discountValue}
                  onChange={(e) => setDiscountValue(e.target.value)}
                  min="1"
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 font-semibold focus:outline-none focus:ring-2 focus:ring-[#FFD000]"
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-[11px] font-bold text-gray-600 block mb-1">Min Order (₹)</label>
                <input
                  type="number"
                  value={couponMinOrder}
                  onChange={(e) => setCouponMinOrder(e.target.value)}
                  min="0"
                  className="w-full px-2.5 py-2.5 rounded-xl border border-gray-200 font-semibold focus:outline-none focus:ring-2 focus:ring-[#FFD000]"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-gray-600 block mb-1">Max Off (₹)</label>
                <input
                  type="number"
                  value={discountType === 'flat' ? discountValue : maxDiscount}
                  onChange={(e) => setMaxDiscount(e.target.value)}
                  disabled={discountType === 'flat'}
                  min="0"
                  className="w-full px-2.5 py-2.5 rounded-xl border border-gray-200 font-semibold focus:outline-none focus:ring-2 focus:ring-[#FFD000] disabled:bg-gray-50 disabled:text-gray-400"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-gray-600 block mb-1">Usage Limit</label>
                <input
                  type="number"
                  value={couponUsageLimit}
                  onChange={(e) => setCouponUsageLimit(e.target.value)}
                  min="0"
                  placeholder="0 = ∞"
                  className="w-full px-2.5 py-2.5 rounded-xl border border-gray-200 font-semibold focus:outline-none focus:ring-2 focus:ring-[#FFD000]"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-[11px] font-bold text-gray-600 block mb-1">Start Date</label>
                <input
                  type="date"
                  value={couponStartDate}
                  onChange={(e) => setCouponStartDate(e.target.value)}
                  className="w-full px-2.5 py-2.5 rounded-xl border border-gray-200 font-semibold focus:outline-none focus:ring-2 focus:ring-[#FFD000]"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-gray-600 block mb-1">Expiry Date</label>
                <input
                  type="date"
                  value={couponValidUntil}
                  onChange={(e) => setCouponValidUntil(e.target.value)}
                  className="w-full px-2.5 py-2.5 rounded-xl border border-gray-200 font-semibold focus:outline-none focus:ring-2 focus:ring-[#FFD000]"
                />
              </div>
            </div>
            <div>
              <label className="text-[11px] font-bold text-gray-600 block mb-1">Short Description (Optional)</label>
              <input
                type="text"
                value={couponDesc}
                onChange={(e) => setCouponDesc(e.target.value)}
                placeholder="e.g. Valid on all biryani & combo orders"
                className="w-full px-3 py-2 rounded-xl border border-gray-200 font-medium focus:outline-none focus:ring-2 focus:ring-[#FFD000]"
              />
            </div>

            {needsApprovalHint(discountType, discountValue) && (
              <div className="flex items-start gap-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                <span>High-value coupons (&gt;30% or &gt;₹150) require Admin approval before customers can redeem them.</span>
              </div>
            )}

            <button
              type="submit"
              disabled={savingCoupon}
              className="w-full py-2.5 rounded-xl bg-[#FFD000] hover:bg-amber-400 text-[#10151F] font-black text-xs shadow-xs cursor-pointer transition"
            >
              {savingCoupon ? 'Saving...' : editingCouponId ? 'Save Coupon Changes' : 'Create Coupon'}
            </button>
          </form>
        </div>
      )}

      {/* List: Offers */}
      {promoTab === 'offers' && (
        <div className="space-y-2.5">
          {offersList.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-200 p-6 text-center space-y-2">
              <Tag className="w-7 h-7 text-gray-300 mx-auto" />
              <p className="text-xs font-bold text-gray-500">No offers created yet</p>
              <button
                type="button"
                onClick={() => setShowForm(true)}
                className="px-4 py-2 rounded-xl bg-[#FFD000] text-[#10151F] text-xs font-black cursor-pointer"
              >
                + Create First Offer
              </button>
            </div>
          ) : (
            offersList.map((o) => {
              const isActive = o.active !== false && o.status !== 'paused';
              const dType = o.discount_type || o.discountType || 'percent';
              const disc = Number(o.discount_value ?? o.discountValue ?? o.discountPercent ?? o.discount_percent ?? 0);
              const maxDisc = Number(o.max_discount ?? o.maxDiscount ?? 0);
              const minOrd = Number(o.minOrder ?? o.min_order ?? 0);
              const start = o.start_date ?? o.startDate;
              const valid = o.validUntil ?? o.valid_until;
              const scope = o.scope || 'all';
              const approval = o.approval_status || 'approved';
              return (
                <div
                  key={o.id}
                  className={`bg-white rounded-2xl border p-3.5 space-y-2.5 transition ${isActive ? 'border-emerald-200 shadow-xs' : 'border-gray-200 opacity-85'}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-black text-sm text-gray-900">{o.title}</span>
                        {disc > 0 && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[10px] font-black">
                            {dType === 'flat' ? `Flat ₹${disc} OFF` : `${disc}% OFF`}
                          </span>
                        )}
                        {scope !== 'all' && (
                          <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 text-[10px] font-bold">
                            {scope === 'product' ? `Item: ${o.target_name || o.target_id}` : `Cat: ${o.target_name || o.target_id}`}
                          </span>
                        )}
                        {approval === 'pending_approval' && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-700 text-[10px] font-black">
                            Pending Admin Approval
                          </span>
                        )}
                        {approval === 'rejected' && (
                          <span className="px-2 py-0.5 rounded-md bg-red-50 border border-red-200 text-red-700 text-[10px] font-black">
                            Rejected by Admin
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-gray-500 font-medium mt-0.5">
                        {o.type || 'Restaurant Offer'} · Min ₹{minOrd}
                        {maxDisc > 0 && dType === 'percent' ? ` · Max ₹${maxDisc}` : ''}
                        {start ? ` · From ${start}` : ''}
                        {valid ? ` · Till ${valid}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={approval !== 'approved'}
                      onClick={() => handleToggleOffer(o)}
                      className={`shrink-0 flex items-center gap-1.5 pl-2.5 pr-1 py-1 rounded-full border text-[10px] font-black transition ${approval !== 'approved'
                        ? 'bg-gray-100 border-gray-200 text-gray-400 cursor-not-allowed'
                        : isActive
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700 cursor-pointer'
                          : 'bg-gray-100 border-gray-200 text-gray-500 cursor-pointer'
                        }`}
                      title={approval !== 'approved' ? 'Requires Admin approval first' : isActive ? 'Click to disable offer' : 'Click to enable offer'}
                    >
                      <span>{isActive ? 'Enabled' : 'Disabled'}</span>
                      <span
                        className={`w-7 h-4 rounded-full p-0.5 flex items-center transition-colors ${isActive ? 'bg-emerald-500 justify-end' : 'bg-gray-400 justify-start'}`}
                      >
                        <span className="w-3 h-3 rounded-full bg-white shadow-xs" />
                      </span>
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-gray-100">
                    <span className="text-[10px] font-bold text-gray-400">
                      {Number(o.used_count || 0)} redemptions · ₹{Number(o.total_discount_given || 0)} disc
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => startEditOffer(o)}
                        className="px-3 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteOffer(o)}
                        className="px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* List: Coupons */}
      {promoTab === 'coupons' && (
        <div className="space-y-2.5">
          {loadingCoupons ? (
            <div className="bg-white rounded-2xl border border-gray-200 p-6 text-center text-xs font-bold text-gray-500">
              Loading coupons...
            </div>
          ) : couponsList.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-200 p-6 text-center space-y-2">
              <Ticket className="w-7 h-7 text-gray-300 mx-auto" />
              <p className="text-xs font-bold text-gray-500">No coupons created yet</p>
              <button
                type="button"
                onClick={() => setShowForm(true)}
                className="px-4 py-2 rounded-xl bg-[#FFD000] text-[#10151F] text-xs font-black cursor-pointer"
              >
                + Create First Coupon
              </button>
            </div>
          ) : (
            couponsList.map((c) => {
              const isActive = c.active !== false;
              const dType = c.discount_type || c.discountType || 'percent';
              const dVal = Number(c.discount_value ?? c.discountValue ?? 0);
              const minOrd = Number(c.min_order ?? c.minOrder ?? 0);
              const maxDisc = Number(c.max_discount ?? c.maxDiscount ?? 0);
              const start = c.start_date ?? c.startDate;
              const valid = c.valid_until ?? c.validUntil;
              const used = Number(c.used_count || 0);
              const limit = Number(c.usage_limit ?? c.usageLimit ?? 0);
              const scope = c.scope || 'all';
              const approval = c.approval_status || 'approved';
              return (
                <div
                  key={c.id}
                  className={`bg-white rounded-2xl border p-3.5 space-y-2.5 transition ${isActive ? 'border-emerald-200 shadow-xs' : 'border-gray-200 opacity-85'}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="px-2.5 py-0.5 rounded-lg bg-amber-50 border border-dashed border-amber-400 text-amber-900 font-black text-xs tracking-wider">
                          {c.code}
                        </span>
                        <span className="font-black text-xs text-gray-900">{c.title}</span>
                        {scope !== 'all' && (
                          <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 text-[10px] font-bold">
                            {scope === 'product' ? `Item: ${c.target_name || c.target_id}` : `Cat: ${c.target_name || c.target_id}`}
                          </span>
                        )}
                        {approval === 'pending_approval' && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-700 text-[10px] font-black">
                            Pending Admin Approval
                          </span>
                        )}
                        {approval === 'rejected' && (
                          <span className="px-2 py-0.5 rounded-md bg-red-50 border border-red-200 text-red-700 text-[10px] font-black">
                            Rejected by Admin
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-gray-500 font-medium mt-1">
                        {dType === 'percent' ? `${dVal}% OFF` : `Flat ₹${dVal} OFF`}
                        {maxDisc > 0 && dType === 'percent' ? ` (Max ₹${maxDisc})` : ''}
                        {` · Min ₹${minOrd}`}
                        {start ? ` · From ${start}` : ''}
                        {valid ? ` · Till ${valid}` : ''}
                      </p>
                      {c.description && (
                        <p className="text-[11px] text-gray-400 mt-0.5">{c.description}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={approval !== 'approved'}
                      onClick={() => handleToggleCoupon(c)}
                      className={`shrink-0 flex items-center gap-1.5 pl-2.5 pr-1 py-1 rounded-full border text-[10px] font-black transition ${approval !== 'approved'
                        ? 'bg-gray-100 border-gray-200 text-gray-400 cursor-not-allowed'
                        : isActive
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700 cursor-pointer'
                          : 'bg-gray-100 border-gray-200 text-gray-500 cursor-pointer'
                        }`}
                      title={approval !== 'approved' ? 'Requires Admin approval first' : isActive ? 'Click to disable coupon' : 'Click to enable coupon'}
                    >
                      <span>{isActive ? 'Enabled' : 'Disabled'}</span>
                      <span
                        className={`w-7 h-4 rounded-full p-0.5 flex items-center transition-colors ${isActive ? 'bg-emerald-500 justify-end' : 'bg-gray-400 justify-start'}`}
                      >
                        <span className="w-3 h-3 rounded-full bg-white shadow-xs" />
                      </span>
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-gray-100">
                    <span className="text-[10px] font-bold text-gray-400">
                      Used: {used}{limit > 0 ? ` / ${limit}` : ' (Unlimited)'} · ₹{Number(c.total_discount_given || 0)} disc
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => startEditCoupon(c)}
                        className="px-3 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCoupon(c)}
                        className="px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Performance Reports Tab */}
      {promoTab === 'reports' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="bg-white rounded-2xl border border-gray-200 p-3 shadow-xs">
              <p className="text-[10px] font-bold text-gray-400 uppercase">Total Redemptions</p>
              <p className="text-lg font-black text-gray-900 mt-0.5">{totalRedemptions}</p>
            </div>
            <div className="bg-white rounded-2xl border border-gray-200 p-3 shadow-xs">
              <p className="text-[10px] font-bold text-gray-400 uppercase">Active Promos</p>
              <p className="text-lg font-black text-emerald-600 mt-0.5">{activePromoCount}</p>
            </div>
            <div className="bg-white rounded-2xl border border-gray-200 p-3 shadow-xs">
              <p className="text-[10px] font-bold text-gray-400 uppercase">Discount Given</p>
              <p className="text-lg font-black text-amber-600 mt-0.5">₹{totalDiscountGiven.toLocaleString('en-IN')}</p>
            </div>
            <div className="bg-white rounded-2xl border border-gray-200 p-3 shadow-xs">
              <p className="text-[10px] font-bold text-gray-400 uppercase">Revenue Generated</p>
              <p className="text-lg font-black text-gray-900 mt-0.5">₹{totalRevenueGen.toLocaleString('en-IN')}</p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-gray-200 p-3.5 space-y-2.5 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-black text-xs text-gray-900">Coupon & Offer Performance</h3>
              <button
                type="button"
                onClick={exportPromoReportCsv}
                className="px-2.5 py-1.5 rounded-lg bg-[#10151F] text-[#FFD000] text-[10px] font-black flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3 h-3" />
                <span>Export CSV</span>
              </button>
            </div>

            {allPromoRows.length === 0 ? (
              <p className="text-xs text-gray-400 text-center py-4 font-semibold">No offers or coupons to report yet.</p>
            ) : (
              <div className="space-y-2">
                {allPromoRows.map((r) => (
                  <div key={`${r.kind}-${r.id}`} className="p-2.5 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className={`px-1.5 py-0.5 rounded text-[9px] font-black ${r.kind === 'Coupon' ? 'bg-amber-100 text-amber-800' : 'bg-blue-100 text-blue-800'}`}>
                          {r.kind}
                        </span>
                        <span className="font-black text-xs text-gray-900 truncate">{r.label}</span>
                      </div>
                      <p className="text-[10px] text-gray-500 font-medium mt-0.5">
                        {r.scope === 'all' ? 'Storewide' : `${r.scope}: ${r.targetName}`} · {r.used}{r.limit > 0 ? `/${r.limit}` : ''} uses
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs font-black text-gray-900">₹{r.revenue.toLocaleString('en-IN')}</p>
                      <p className="text-[10px] font-semibold text-amber-600">-₹{r.discountGiven.toLocaleString('en-IN')} disc</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const VendorReviewsView = ({ restaurantId, reviewsList, setReviewsList, showToast }) => {
  const [replyDrafts, setReplyDrafts] = useState({});

  const handleReply = async (reviewId) => {
    const reply = (replyDrafts[reviewId] || '').trim();
    if (!reply) return;
    const res = await apiRequest(`/vendor/${restaurantId}/reviews/${reviewId}/reply`, {
      method: 'POST',
      body: JSON.stringify({ reply })
    });
    if (res && !res.success) {
      showToast(res.message || 'Failed to post reply');
      return;
    }
    setReviewsList((p) => p.map((r) => (r.id === reviewId ? { ...r, reply } : r)));
    setReplyDrafts((p) => ({ ...p, [reviewId]: '' }));
    showToast('Reply posted');
  };

  const handleReport = async (reviewId) => {
    const res = await apiRequest(`/vendor/${restaurantId}/reviews/${reviewId}/report`, {
      method: 'POST',
      body: JSON.stringify({ reason: 'Flagged by restaurant' })
    });
    if (res && !res.success) {
      showToast(res.message || 'Failed to report review');
      return;
    }
    setReviewsList((p) => p.map((r) => (r.id === reviewId ? { ...r, reported: true } : r)));
    showToast('Review reported to moderation');
  };

  const overallRating = reviewsList.length > 0
    ? (reviewsList.reduce((s, r) => s + Number(r.rating || 5), 0) / reviewsList.length).toFixed(1)
    : '0.0';

  return (
    <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="font-black text-sm">Customer Ratings & Reviews</h3>
        <span className="text-xs font-black bg-yellow-100 text-yellow-900 px-2.5 py-1 rounded-full flex items-center gap-1">
          <Star className="w-3.5 h-3.5 fill-yellow-500 text-yellow-500" /> {overallRating} Overall
        </span>
      </div>

      {reviewsList.map((r) => (
        <div key={r.id} className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 text-xs space-y-2">
          <div className="flex justify-between items-center font-black">
            <span>{r.customer}</span>
            <span className="text-amber-600">★ {r.rating}</span>
          </div>
          <p className="text-gray-700">{r.comment}</p>
          {r.reply && (
            <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-100 text-emerald-800 font-semibold">
              Your Reply: {r.reply}
            </div>
          )}
          <div className="flex gap-2 pt-1">
            <input
              type="text"
              value={replyDrafts[r.id] || ''}
              onChange={(e) => setReplyDrafts((p) => ({ ...p, [r.id]: e.target.value }))}
              placeholder="Write a reply..."
              className="flex-1 px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-[11px]"
            />
            <button
              type="button"
              onClick={() => handleReply(r.id)}
              className="px-3 py-1.5 rounded-lg bg-[#FFD000] text-black font-black text-[11px]"
            >
              Reply
            </button>
            <button
              type="button"
              onClick={() => handleReport(r.id)}
              disabled={r.reported}
              className="px-2.5 py-1.5 rounded-lg bg-red-50 text-red-600 font-bold text-[11px] flex items-center gap-1 disabled:opacity-50"
            >
              <Flag className="w-3 h-3" />
              <span>{r.reported ? 'Reported' : 'Report'}</span>
            </button>
          </div>
        </div>
      ))}
    </div>
  );
};

export const VendorSupportView = ({ restaurant, showToast, onBack }) => (
  <LiveAiSupportChat
    role="vendor"
    userId={restaurant?.id}
    userName={restaurant?.name || 'Restaurant Partner'}
    onBack={onBack}
    showToast={showToast}
  />
);
