import express from 'express';
import multer from 'multer';
import {
  authController,
  rideController,
  parcelController,
  foodController,
  partnerController,
  adminController,
  walletController,
  cmsController
} from '../controllers/apiControllers.js';
import {
  mediaController,
  paymentController,
  usersCrud,
  partnersCrud,
  restaurantsCrud,
  menuItemsCrud,
  bannersCrud,
  couponsCrud,
  pricingCrud,
  payoutsCrud,
  ticketsCrud,
  ordersManagementController
} from '../controllers/awsPaymentAdminController.js';
import {
  unifiedAuthController,
  riderPanelController,
  vendorPanelController,
  adminGovernanceController,
  globalCategoriesAdminController,
  adminPromoApprovalController
} from '../controllers/unifiedPartnerController.js';
import { notificationController } from '../services/notificationService.js';
import {
  authSystemController,
  requireAuth,
  requireActiveAccount,
  requireRole,
  requireSelfOrAdmin,
  requireVendorAccess
} from '../controllers/authSystemController.js';
import { onboardingController } from '../controllers/onboardingController.js';
import { boundaryController } from '../controllers/boundaryController.js';
import { documentUploadController } from '../controllers/documentUploadController.js';

const router = express.Router();

// Ensure every async route handler & middleware forwards rejections to Express error middleware
const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

for (const method of ['get', 'post', 'put', 'delete', 'patch']) {
  const original = router[method].bind(router);
  router[method] = (path, ...handlers) =>
    original(
      path,
      ...handlers.map((h) => (typeof h === 'function' && h.length < 4 ? asyncHandler(h) : h))
    );
}
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 } // 15MB max upload
});

// --- Auth Routes ---
router.post('/auth/login', authSystemController.login);
router.post('/auth/register', authSystemController.register);
router.post('/auth/google', authSystemController.googleLogin);
router.post('/auth/send-otp', authSystemController.sendOtp);
router.post('/auth/verify-otp', authSystemController.verifyOtp);
router.post('/auth/forgot-password', authSystemController.forgotPassword);
router.post('/auth/reset-password', authSystemController.resetPassword);
router.get('/auth/me', requireAuth, authSystemController.me);
router.post('/auth/logout', authSystemController.logout);
router.put('/auth/profile', requireAuth, authController.updateProfile);

// --- Media & Document Management Routes ---
router.post('/media/upload', requireAuth, upload.single('file'), mediaController.upload);
router.get('/media/file/:id', mediaController.serveFile);
router.get('/media/list', requireAuth, requireRole('admin', 'super_admin'), mediaController.list);
router.delete('/media', requireAuth, requireRole('admin', 'super_admin'), mediaController.remove);
router.post('/media/presign', requireAuth, mediaController.presign);

// --- Razorpay Payment Gateway Routes ---
router.get('/payments/config', paymentController.getConfig);
router.post('/payments/create-order', requireAuth, paymentController.createOrder);
router.post('/payments/verify', requireAuth, paymentController.verifyPayment);
router.get('/payments/transactions', requireAuth, paymentController.listTransactions);

// --- Ride Booking Routes ---
router.post('/rides/estimate', rideController.estimateFare);
router.post('/rides/book', requireAuth, rideController.bookRide);
router.get('/rides', requireAuth, rideController.getRides);
router.get('/rides/:id', requireAuth, rideController.getRideById);
router.put('/rides/:id/status', requireAuth, rideController.updateRideStatus);
router.post('/rides/:id/pay', requireAuth, rideController.payRide);
router.post('/rides/:id/rate', requireAuth, rideController.rateRide);

// --- Parcel & Pick-Drop Routes ---
router.post('/parcels/estimate', parcelController.estimateFare);
router.post('/parcels/book', requireAuth, parcelController.bookParcel);
router.get('/parcels', requireAuth, parcelController.getParcels);
router.put('/parcels/:id/status', requireAuth, parcelController.updateParcelStatus);
router.post('/pickdrop/book', requireAuth, parcelController.bookPickDrop);
router.get('/pickdrop', requireAuth, parcelController.getPickDrops);

// --- Food Ordering Routes ---
router.get('/food/restaurants', foodController.getRestaurants);
router.get('/food/restaurants/:id', foodController.getRestaurantById);
router.post('/food/orders', requireAuth, foodController.createFoodOrder);
router.get('/food/orders', requireAuth, foodController.getOrders);
router.get('/food/orders/:id', requireAuth, foodController.getOrderById);
router.put('/food/orders/:id/status', requireAuth, foodController.updateOrderStatus);

// --- Delivery Partner Routes ---
router.get('/partner/:id/profile', requireAuth, requireRole('rider', 'admin', 'super_admin'), requireSelfOrAdmin('id'), partnerController.getProfile);
router.put('/partner/:id/toggle-online', requireAuth, requireRole('rider'), requireActiveAccount, requireSelfOrAdmin('id'), partnerController.toggleOnline);
router.get('/partner/:id/jobs', requireAuth, requireRole('rider', 'admin', 'super_admin'), requireSelfOrAdmin('id'), partnerController.getJobs);
router.post('/partner/withdrawal', requireAuth, requireRole('rider'), requireActiveAccount, partnerController.requestWithdrawal);

// --- Admin & Management Full CRUD Routes ---
router.get('/admin/stats', requireAuth, requireRole('admin', 'super_admin'), adminController.getDashboardStats);
router.get('/admin/all-data', requireAuth, requireRole('admin', 'super_admin'), adminController.getAllData);
router.put('/admin/partners/:id/verify', requireAuth, requireRole('admin', 'super_admin'), adminController.verifyPartner);
router.put('/admin/pricing', requireAuth, requireRole('admin', 'super_admin'), adminController.updatePricing);
router.put('/admin/payouts/:id', requireAuth, requireRole('admin', 'super_admin'), adminController.updatePayout);
router.post('/admin/broadcast', requireAuth, requireRole('admin', 'super_admin'), adminController.broadcastNotification);

// Users CRUD
router.get('/admin/users', requireAuth, requireRole('admin', 'super_admin'), usersCrud.list);
router.post('/admin/users', requireAuth, requireRole('admin', 'super_admin'), usersCrud.create);
router.put('/admin/users/:id', requireAuth, requireRole('admin', 'super_admin'), usersCrud.update);
router.delete('/admin/users/:id', requireAuth, requireRole('admin', 'super_admin'), usersCrud.remove);

// Partners CRUD
router.get('/admin/partners', requireAuth, requireRole('admin', 'super_admin'), partnersCrud.list);
router.post('/admin/partners', requireAuth, requireRole('admin', 'super_admin'), partnersCrud.create);
router.put('/admin/partners/:id', requireAuth, requireRole('admin', 'super_admin'), partnersCrud.update);
router.delete('/admin/partners/:id', requireAuth, requireRole('admin', 'super_admin'), partnersCrud.remove);

// Restaurants & Menu Items CRUD
router.get('/admin/restaurants', requireAuth, requireRole('admin', 'super_admin'), restaurantsCrud.list);
router.post('/admin/restaurants', requireAuth, requireRole('admin', 'super_admin'), restaurantsCrud.create);
router.put('/admin/restaurants/:id', requireAuth, requireRole('admin', 'super_admin'), restaurantsCrud.update);
router.delete('/admin/restaurants/:id', requireAuth, requireRole('admin', 'super_admin'), restaurantsCrud.remove);

router.get('/admin/menu-items', requireAuth, requireRole('vendor', 'admin', 'super_admin'), requireActiveAccount, menuItemsCrud.list);
router.post('/admin/menu-items', requireAuth, requireRole('vendor', 'admin', 'super_admin'), requireActiveAccount, menuItemsCrud.create);
router.put('/admin/menu-items/:id', requireAuth, requireRole('vendor', 'admin', 'super_admin'), requireActiveAccount, menuItemsCrud.update);
router.delete('/admin/menu-items/:id', requireAuth, requireRole('vendor', 'admin', 'super_admin'), requireActiveAccount, menuItemsCrud.remove);

// Banners CRUD
router.get('/admin/banners', requireAuth, requireRole('admin', 'super_admin'), bannersCrud.list);
router.post('/admin/banners', requireAuth, requireRole('admin', 'super_admin'), bannersCrud.create);
router.put('/admin/banners/:id', requireAuth, requireRole('admin', 'super_admin'), bannersCrud.update);
router.delete('/admin/banners/:id', requireAuth, requireRole('admin', 'super_admin'), bannersCrud.remove);

// Coupons CRUD
router.get('/admin/coupons', requireAuth, requireRole('admin', 'super_admin'), couponsCrud.list);
router.post('/admin/coupons', requireAuth, requireRole('admin', 'super_admin'), couponsCrud.create);
router.put('/admin/coupons/:id', requireAuth, requireRole('admin', 'super_admin'), couponsCrud.update);
router.delete('/admin/coupons/:id', requireAuth, requireRole('admin', 'super_admin'), couponsCrud.remove);

// Pricing CRUD
router.get('/admin/pricing-rules', requireAuth, requireRole('admin', 'super_admin'), pricingCrud.list);
router.post('/admin/pricing-rules', requireAuth, requireRole('admin', 'super_admin'), pricingCrud.create);
router.put('/admin/pricing-rules/:id', requireAuth, requireRole('admin', 'super_admin'), pricingCrud.update);
router.delete('/admin/pricing-rules/:id', requireAuth, requireRole('admin', 'super_admin'), pricingCrud.remove);

// Payouts CRUD
router.get('/admin/payouts', requireAuth, requireRole('admin', 'super_admin'), payoutsCrud.list);
router.post('/admin/payouts', requireAuth, requireRole('admin', 'super_admin'), payoutsCrud.create);
router.delete('/admin/payouts/:id', requireAuth, requireRole('admin', 'super_admin'), payoutsCrud.remove);

// Orders Management CRUD
router.get('/admin/orders', requireAuth, requireRole('admin', 'super_admin'), ordersManagementController.listAll);
router.put('/admin/orders/:type/:id', requireAuth, requireRole('admin', 'super_admin'), ordersManagementController.updateOrder);
router.delete('/admin/orders/:type/:id', requireAuth, requireRole('admin', 'super_admin'), ordersManagementController.deleteOrder);

// --- Wallet Routes ---
router.get('/wallet', requireAuth, walletController.getBalance);
router.post('/wallet/add', requireAuth, walletController.addMoney);

// --- Unified Role Authentication ---
router.post('/auth/portal-login', unifiedAuthController.portalLogin);

// --- Rider Panel Routes (Protected: Approved Riders Only, Owner-Scoped) ---
router.get('/rider/:id/dashboard', requireAuth, requireRole('rider', 'admin', 'super_admin'), requireActiveAccount, requireSelfOrAdmin('id'), riderPanelController.getDashboard);
router.put('/rider/:id/duty', requireAuth, requireRole('rider'), requireActiveAccount, requireSelfOrAdmin('id'), riderPanelController.toggleDuty);
router.put('/rider/:id/location', requireAuth, requireRole('rider'), requireActiveAccount, requireSelfOrAdmin('id'), riderPanelController.updateLocation);
router.put('/rider/:id/profile', requireAuth, requireRole('rider'), requireActiveAccount, requireSelfOrAdmin('id'), riderPanelController.updateProfile);
router.post('/rider/:id/withdraw', requireAuth, requireRole('rider'), requireActiveAccount, requireSelfOrAdmin('id'), riderPanelController.withdrawWallet);
router.post('/rider/:id/settle-cash', requireAuth, requireRole('rider'), requireActiveAccount, requireSelfOrAdmin('id'), riderPanelController.settleCash);
router.post('/rider/jobs/:jobId/accept', requireAuth, requireRole('rider'), requireActiveAccount, riderPanelController.acceptJob);
router.post('/rider/jobs/:jobId/reject', requireAuth, requireRole('rider'), requireActiveAccount, riderPanelController.rejectJob);
router.put('/rider/jobs/:jobId/stage', requireAuth, requireRole('rider'), requireActiveAccount, riderPanelController.updateJobStage);
router.post('/rider/jobs/:jobId/verify-otp', requireAuth, requireRole('rider'), requireActiveAccount, riderPanelController.verifyJobOtp);
router.post('/rider/jobs/:jobId/complete', requireAuth, requireRole('rider'), requireActiveAccount, riderPanelController.completeJob);
router.post('/rider/sos', requireAuth, requireRole('rider'), requireActiveAccount, riderPanelController.recordSos);
router.get('/tracking/active', requireAuth, requireRole('admin', 'super_admin'), riderPanelController.getActiveTracking);

// --- Restaurant Vendor Panel Routes (Protected: Approved Vendors Only, Tenant-Scoped) ---
router.get('/vendor/:id/dashboard', requireAuth, requireRole('vendor', 'admin', 'super_admin'), requireActiveAccount, requireVendorAccess('id'), vendorPanelController.getDashboard);
router.put('/vendor/:id/settings', requireAuth, requireRole('vendor'), requireActiveAccount, requireVendorAccess('id'), vendorPanelController.updateSettings);
router.put('/vendor/:id/profile', requireAuth, requireRole('vendor'), requireActiveAccount, requireVendorAccess('id'), vendorPanelController.updateProfile);
router.put('/vendor/orders/:orderId/transition', requireAuth, requireRole('vendor'), requireActiveAccount, vendorPanelController.transitionOrder);
router.post('/vendor/:id/withdraw', requireAuth, requireRole('vendor'), requireActiveAccount, requireVendorAccess('id'), vendorPanelController.withdrawWallet);
router.get('/vendor/:id/categories', requireAuth, requireRole('vendor', 'admin'), requireActiveAccount, requireVendorAccess('id'), vendorPanelController.categoriesCrud.list);
router.post('/vendor/:id/categories', requireAuth, requireRole('vendor'), requireActiveAccount, requireVendorAccess('id'), vendorPanelController.categoriesCrud.create);
router.put('/vendor/:id/categories/:catId', requireAuth, requireRole('vendor'), requireActiveAccount, requireVendorAccess('id'), vendorPanelController.categoriesCrud.update);
router.delete('/vendor/:id/categories/:catId', requireAuth, requireRole('vendor'), requireActiveAccount, requireVendorAccess('id'), vendorPanelController.categoriesCrud.remove);
router.get('/vendor/:id/category-requests', requireAuth, requireRole('vendor', 'admin'), requireActiveAccount, requireVendorAccess('id'), vendorPanelController.categoryRequestsCrud.list);
router.post('/vendor/:id/category-requests', requireAuth, requireRole('vendor'), requireActiveAccount, requireVendorAccess('id'), vendorPanelController.categoryRequestsCrud.create);
router.get('/admin/food-categories', requireAuth, requireRole('admin', 'super_admin'), globalCategoriesAdminController.list);
router.post('/admin/food-categories', requireAuth, requireRole('admin', 'super_admin'), globalCategoriesAdminController.create);
router.put('/admin/food-categories/:id', requireAuth, requireRole('admin', 'super_admin'), globalCategoriesAdminController.update);
router.delete('/admin/food-categories/:id', requireAuth, requireRole('admin', 'super_admin'), globalCategoriesAdminController.remove);
router.get('/admin/category-requests', requireAuth, requireRole('admin', 'super_admin'), globalCategoriesAdminController.listRequests);
router.put('/admin/category-requests/:id', requireAuth, requireRole('admin', 'super_admin'), globalCategoriesAdminController.decideRequest);
router.get('/admin/vendor-promos', requireAuth, requireRole('admin', 'super_admin'), adminPromoApprovalController.listVendorPromos);
router.put('/admin/vendor-promos/:promoType/:id/decide', requireAuth, requireRole('admin', 'super_admin'), adminPromoApprovalController.decideVendorPromo);
router.get('/vendor/:id/offers', requireAuth, requireRole('vendor', 'admin'), requireActiveAccount, requireVendorAccess('id'), vendorPanelController.offersCrud.list);
router.post('/vendor/:id/offers', requireAuth, requireRole('vendor'), requireActiveAccount, requireVendorAccess('id'), vendorPanelController.offersCrud.create);
router.put('/vendor/:id/offers/:offerId', requireAuth, requireRole('vendor', 'admin'), requireActiveAccount, requireVendorAccess('id'), vendorPanelController.offersCrud.update);
router.delete('/vendor/:id/offers/:offerId', requireAuth, requireRole('vendor', 'admin'), requireActiveAccount, requireVendorAccess('id'), vendorPanelController.offersCrud.remove);
router.get('/vendor/:id/coupons', requireAuth, requireRole('vendor', 'admin'), requireActiveAccount, requireVendorAccess('id'), vendorPanelController.couponsCrud.list);
router.post('/vendor/:id/coupons', requireAuth, requireRole('vendor'), requireActiveAccount, requireVendorAccess('id'), vendorPanelController.couponsCrud.create);
router.put('/vendor/:id/coupons/:couponId', requireAuth, requireRole('vendor', 'admin'), requireActiveAccount, requireVendorAccess('id'), vendorPanelController.couponsCrud.update);
router.delete('/vendor/:id/coupons/:couponId', requireAuth, requireRole('vendor', 'admin'), requireActiveAccount, requireVendorAccess('id'), vendorPanelController.couponsCrud.remove);
router.get('/vendor/:id/reviews', requireAuth, requireRole('vendor', 'admin'), requireActiveAccount, requireVendorAccess('id'), vendorPanelController.reviewsCrud.list);
router.post('/vendor/:id/reviews/:reviewId/reply', requireAuth, requireRole('vendor'), requireActiveAccount, requireVendorAccess('id'), vendorPanelController.reviewsCrud.reply);
router.post('/vendor/:id/reviews/:reviewId/report', requireAuth, requireRole('vendor'), requireActiveAccount, requireVendorAccess('id'), vendorPanelController.reviewsCrud.report);
router.get('/vendor/:id/staff', requireAuth, requireRole('vendor'), requireActiveAccount, requireVendorAccess('id'), vendorPanelController.staffCrud.list);
router.post('/vendor/:id/staff', requireAuth, requireRole('vendor'), requireActiveAccount, requireVendorAccess('id'), vendorPanelController.staffCrud.create);
router.put('/vendor/:id/staff/:staffId', requireAuth, requireRole('vendor'), requireActiveAccount, requireVendorAccess('id'), vendorPanelController.staffCrud.update);
router.delete('/vendor/:id/staff/:staffId', requireAuth, requireRole('vendor'), requireActiveAccount, requireVendorAccess('id'), vendorPanelController.staffCrud.remove);

// --- Admin Governance, Roles, Settings & Audit Logs ---
router.get('/admin/accounts', requireAuth, requireRole('admin', 'super_admin'), adminGovernanceController.listAdmins);
router.post('/admin/accounts', requireAuth, requireRole('admin', 'super_admin'), adminGovernanceController.createAdmin);
router.delete('/admin/accounts/:id', requireAuth, requireRole('admin', 'super_admin'), adminGovernanceController.deleteAdmin);
router.get('/admin/audit-logs', requireAuth, requireRole('admin', 'super_admin'), adminGovernanceController.listAuditLogs);
router.post('/admin/audit-logs', requireAuth, requireRole('admin', 'super_admin'), adminGovernanceController.createAuditLog);
router.get('/admin/settings', requireAuth, requireRole('admin', 'super_admin'), adminGovernanceController.getSettings);
router.get('/admin/auto-surge-status', requireAuth, requireRole('admin', 'super_admin'), adminGovernanceController.getAutoSurgeStatus);
router.put('/admin/settings', requireAuth, requireRole('admin', 'super_admin'), adminGovernanceController.updateSettings);

// --- Dynamic Ride Boundary Management Routes ---
router.get('/boundaries/catalog', boundaryController.getCatalog);
router.get('/boundaries/active', boundaryController.getActive);
router.post('/boundaries/validate', boundaryController.validateRoute);
router.get('/admin/boundaries', requireAuth, requireRole('admin', 'super_admin'), boundaryController.listAdmin);
router.post('/admin/boundaries', requireAuth, requireRole('admin', 'super_admin'), boundaryController.createAdmin);
router.put('/admin/boundaries/:id', requireAuth, requireRole('admin', 'super_admin'), boundaryController.updateAdmin);
router.patch('/admin/boundaries/:id/toggle', requireAuth, requireRole('admin', 'super_admin'), boundaryController.toggleAdmin);
router.delete('/admin/boundaries/:id', requireAuth, requireRole('admin', 'super_admin'), boundaryController.deleteAdmin);

// --- Direct-to-S3 Document Upload & Admin Document Verification Routes ---
router.post('/documents/presign', documentUploadController.presignUpload);
router.post('/documents/complete', documentUploadController.completeUpload);
router.post('/documents/upload-relay', upload.single('file'), documentUploadController.uploadRelay);
router.delete('/documents/:docId', documentUploadController.removeDocument);
router.get('/admin/applications/:appId/documents', requireAuth, requireRole('admin', 'super_admin'), documentUploadController.listApplicationDocumentsForAdmin);
router.get('/admin/documents/:docId/url', requireAuth, requireRole('admin', 'super_admin'), documentUploadController.getAdminDocumentUrl);
router.put('/admin/documents/:docId/verify', requireAuth, requireRole('admin', 'super_admin'), documentUploadController.verifyDocument);

// --- Partner Onboarding & Admin Approval Routes ---
router.post('/onboarding/restaurant', onboardingController.submitRestaurant);
router.post('/onboarding/rider', onboardingController.submitRider);
router.get('/onboarding/status', onboardingController.trackStatus);
router.get('/admin/onboarding', requireAuth, requireRole('admin', 'super_admin'), onboardingController.listAllForAdmin);
router.put('/admin/onboarding/:type/:id/decision', requireAuth, requireRole('admin', 'super_admin'), onboardingController.decideApplication);

// --- CMS & Support Panel Routes ---
router.get('/cms/banners', cmsController.getBanners);
router.get('/cms/coupons', cmsController.getCoupons);
router.get('/cms/notifications', cmsController.getNotifications);
router.put('/notifications/mark-all-read', requireAuth, notificationController.markAllRead);
router.put('/notifications/:id/read', requireAuth, notificationController.markRead);
router.get('/notifications/preferences', requireAuth, notificationController.getPreferences);
router.put('/notifications/preferences', requireAuth, notificationController.updatePreferences);
router.get('/admin/notification-logs', requireAuth, requireRole('admin', 'super_admin'), notificationController.getDeliveryLogs);
router.post('/support/ticket', requireAuth, cmsController.submitTicket);
router.get('/support/tickets', requireAuth, ticketsCrud.list);
router.put('/support/tickets/:id', requireAuth, requireRole('admin', 'super_admin'), ticketsCrud.update);
router.delete('/support/tickets/:id', requireAuth, ticketsCrud.remove);

export default router;
