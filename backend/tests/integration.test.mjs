import test from 'node:test';
import assert from 'node:assert/strict';

const API_BASE = process.env.API_BASE || 'http://localhost:5000/api';

async function api(path, { method = 'GET', token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

let adminToken = '';
let vendorToken = '';
let riderToken = '';
let customerToken = '';
let customerUser = null;

test('1. Health & Public Catalog', async () => {
  const health = await api('/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.status, 'online');

  const rests = await api('/food/restaurants');
  assert.equal(rests.status, 200);
  assert.ok(Array.isArray(rests.data.restaurants));
  assert.ok(rests.data.restaurants.length > 0);
});

test('2. Authentication for All 4 Roles & Invalid Credentials', async () => {
  const bad = await api('/auth/portal-login', {
    method: 'POST',
    body: { identifier: 'admin@vride.in', password: 'WrongPassword123' }
  });
  assert.equal(bad.status, 401);

  const adm = await api('/auth/portal-login', {
    method: 'POST',
    body: { identifier: 'admin@vride.in', password: process.env.QA_ADMIN_PW || 'VRideAdmin@2026' }
  });
  assert.equal(adm.status, 200);
  assert.ok(adm.data.token);
  assert.ok(['admin', 'super_admin'].includes(adm.data.user.role));
  adminToken = adm.data.token;

  const vnd = await api('/auth/portal-login', {
    method: 'POST',
    body: { identifier: 'vendor@vride.in', password: process.env.QA_VENDOR_PW || 'Vendor@2026' }
  });
  assert.equal(vnd.status, 200);
  assert.ok(vnd.data.token);
  assert.equal(vnd.data.user.role, 'vendor');
  vendorToken = vnd.data.token;

  const rdr = await api('/auth/portal-login', {
    method: 'POST',
    body: { identifier: 'rider@vride.in', password: process.env.QA_RIDER_PW || 'Partner@2026' }
  });
  assert.equal(rdr.status, 200);
  assert.ok(rdr.data.token);
  assert.equal(rdr.data.user.role, 'rider');
  riderToken = rdr.data.token;

  const cust = await api('/auth/send-otp', {
    method: 'POST',
    body: { phone: '9876543210' }
  });
  assert.equal(cust.status, 200);
  const verify = await api('/auth/verify-otp', {
    method: 'POST',
    body: { phone: '9876543210', otp: cust.data.devOtp || cust.data.otp || '1234' }
  });
  assert.equal(verify.status, 200);
  assert.ok(verify.data.token);
  customerToken = verify.data.token;
  customerUser = verify.data.user;
});

test('3. Role-Based Access Control (RBAC)', async () => {
  const unauthAdmin = await api('/admin/stats');
  assert.equal(unauthAdmin.status, 401);

  const unauthVendor = await api('/vendor/rest_paradise/dashboard');
  assert.equal(unauthVendor.status, 401);

  const unauthRider = await api('/rider/RDR_FA1E31/dashboard');
  assert.equal(unauthRider.status, 401);

  const custToAdmin = await api('/admin/stats', { token: customerToken });
  assert.equal(custToAdmin.status, 403);

  const vendorToAdmin = await api('/admin/stats', { token: vendorToken });
  assert.equal(vendorToAdmin.status, 403);

  const riderToAdmin = await api('/admin/stats', { token: riderToken });
  assert.equal(riderToAdmin.status, 403);

  const crossVendor = await api('/vendor/rest_dominos/dashboard', { token: vendorToken });
  assert.equal(crossVendor.status, 403);
});

test('4. Admin Settings, Auto-Surge & CRUD Lifecycle (Coupon, Banner, Menu Item)', async () => {
  const settings = await api('/admin/settings', { token: adminToken });
  assert.equal(settings.status, 200);
  assert.equal(settings.data.success, true);

  const surge = await api('/admin/auto-surge-status', { token: adminToken });
  assert.equal(surge.status, 200);
  assert.ok('weather' in surge.data.data);
  assert.ok('demand' in surge.data.data);

  // Coupon CRUD
  const cCreate = await api('/admin/coupons', {
    method: 'POST',
    token: adminToken,
    body: { code: 'AUTOTEST10', title: 'Auto Test 10%', discount_type: 'percent', discount_value: 10, min_order: 100, max_discount: 50, active: true }
  });
  assert.equal(cCreate.status, 200);
  const couponId = cCreate.data.data.id;
  const cUpdate = await api(`/admin/coupons/${couponId}`, {
    method: 'PUT',
    token: adminToken,
    body: { title: 'Auto Test Updated' }
  });
  assert.equal(cUpdate.status, 200);
  const cDel = await api(`/admin/coupons/${couponId}`, { method: 'DELETE', token: adminToken });
  assert.equal(cDel.status, 200);

  // Menu Item CRUD
  const mCreate = await api('/admin/menu-items', {
    method: 'POST',
    token: vendorToken,
    body: { restaurant_id: 'rest_paradise', name: 'Auto QA Biryani', category: 'Biriyani', price: 199, original_price: 199, is_veg: true, available: true }
  });
  assert.equal(mCreate.status, 200);
  const menuId = mCreate.data.data.id;
  const mUpdate = await api(`/admin/menu-items/${menuId}`, {
    method: 'PUT',
    token: vendorToken,
    body: { price: 219, available: false }
  });
  assert.equal(mUpdate.status, 200);
  const mDel = await api(`/admin/menu-items/${menuId}`, { method: 'DELETE', token: vendorToken });
  assert.equal(mDel.status, 200);
});

test('5. Rider & Vendor Dashboards Return Live Commission Rates & Stats', async () => {
  const rDash = await api('/rider/ptn_ramesh/dashboard', { token: riderToken });
  assert.equal(rDash.status, 200);
  assert.ok(rDash.data.data.riderCommissionPct !== undefined);
  assert.ok(rDash.data.data.todayEarnings !== undefined);

  const vDash = await api('/vendor/rest_paradise/dashboard', { token: vendorToken });
  assert.equal(vDash.status, 200);
  assert.ok(vDash.data.data.commissionRate !== undefined);
});

test('6. Ride Estimate & Boundary Validation', async () => {
  const est = await api('/rides/estimate', {
    method: 'POST',
    token: customerToken,
    body: { vehicleType: 'bike', distanceKm: 5, pickupCoords: [17.4435, 78.3772], dropCoords: [17.4401, 78.3489] }
  });
  assert.equal(est.status, 200);
  assert.ok(Number(est.data.fare) >= 25);
});
