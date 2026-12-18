import React, { useState, useMemo } from 'react';
import {
  Store, Bike, ArrowLeft, CheckCircle2, MapPin,
  FileText, Building2, User, ShieldCheck, Search
} from 'lucide-react';
import { strictApiRequest, detectCurrentGpsWithAddress } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { FALLBACK_INDIA_CATALOG, getOnboardingSummary, getPermittedOnboardingCatalog, validateRiderOnboardingZones } from '../../utils/boundaryHelper';
import DocumentUploadField from './DocumentUploadField';
import { GoogleSignInButton } from './AuthShared';
import CustomSelect from '../common/CustomSelect';

export const PartnerOnboarding = ({ onBackToLogin, initialType = null }) => {
  const { activeBoundary } = useApp();
  const [selectedType, setSelectedType] = useState(initialType); // null | 'restaurant' | 'rider' | 'track'
  const [submittedApp, setSubmittedApp] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const draftRestAppId = useMemo(
    () => 'APP_RST_' + Math.random().toString(36).slice(2, 8).toUpperCase(),
    []
  );
  const draftRiderAppId = useMemo(
    () => 'APP_RDR_' + Math.random().toString(36).slice(2, 8).toUpperCase(),
    []
  );

  // Uploaded document states (uploaded immediately to S3 on selection)
  const [restDocs, setRestDocs] = useState({
    ownerProfile: null,
    restaurantLogo: null,
    restaurantPhotos: [],
    gstDoc: null,
    businessDoc: null,
    identityDoc: null,
    bankProof: null
  });

  const [riderDocs, setRiderDocs] = useState({
    profilePhoto: null,
    vehiclePhoto: null,
    identityDoc: null,
    drivingLicence: null,
    vehicleRc: null,
    insurance: null,
    bankProof: null
  });

  // Track Application Status state
  const [trackQuery, setTrackQuery] = useState('');
  const [trackResult, setTrackResult] = useState(null);

  // Restaurant Form State
  const [restForm, setRestForm] = useState({
    ownerName: '',
    mobile: '',
    email: '',
    password: '',
    ownerPhotoName: '',
    restaurantName: '',
    restaurantLogoName: '',
    restaurantType: 'Both',
    cuisines: 'Biryani, North Indian',
    address: '',
    area: '',
    city: 'Hyderabad',
    gps: { lat: 17.4948, lng: 78.3578 },
    openTime: '10:00 AM',
    closeTime: '11:00 PM',
    prepTime: '20',
    fssaiNumber: '',
    panNumber: '',
    gstNumber: '',
    ownerIdProof: '',
    accountHolder: '',
    bankName: '',
    accountNumber: '',
    ifscCode: '',
    bankProofName: '',
    termsAccepted: false
  });

  // Rider Form State
  const [riderForm, setRiderForm] = useState({
    fullName: '',
    mobile: '',
    email: '',
    password: '',
    dob: '',
    address: '',
    emergencyContact: '',
    profilePhotoName: '',
    vehicleType: 'Bike',
    vehicleNumber: '',
    vehicleModel: '',
    vehiclePhotoName: '',
    idProofNumber: '',
    panNumber: '',
    drivingLicenseNumber: '',
    rcNumber: '',
    insuranceNumber: '',
    accountHolder: '',
    bankName: '',
    accountNumber: '',
    ifscCode: '',
    bankProofName: '',
    services: ['Food Delivery', 'Parcel Delivery', 'Customer Pick & Drop'],
    serviceZones: [],
    preferredLocation: '',
    city: '',
    availability: 'Full-time',
    gps: null,
    termsAccepted: false
  });
  const [zoneStateFilter, setZoneStateFilter] = useState('Telangana');

  const resolveZoneCoords = (zones = []) => {
    for (const z of zones) {
      const zLow = String(z || '').toLowerCase();
      for (const st of FALLBACK_INDIA_CATALOG) {
        const matchedCity = (st.cities || []).find((c) => c.city.toLowerCase() === zLow);
        if (matchedCity) return { lat: matchedCity.lat, lng: matchedCity.lng };
        if (st.state.toLowerCase() === zLow && st.cities?.[0]) {
          return { lat: st.cities[0].lat, lng: st.cities[0].lng };
        }
      }
    }
    return null;
  };

  const toggleServiceZone = (zone) => {
    setRiderForm((p) => {
      const exists = p.serviceZones.includes(zone);
      const next = exists ? p.serviceZones.filter((z) => z !== zone) : [...p.serviceZones, zone];
      return {
        ...p,
        serviceZones: next,
        city: next[0] || '',
        preferredLocation: next.length ? next.join(', ') : '',
        gps: resolveZoneCoords(next)
      };
    });
  };

  const [detectingGps, setDetectingGps] = useState(false);

  const detectGps = async (target) => {
    setDetectingGps(true);
    const res = await detectCurrentGpsWithAddress();
    setDetectingGps(false);
    const gps = { lat: res.lat, lng: res.lng };
    if (target === 'restaurant') {
      setRestForm((p) => ({
        ...p,
        gps,
        address: res.address || p.address,
        area: res.area || p.area,
        city: res.city || p.city
      }));
    } else {
      setRiderForm((p) => ({
        ...p,
        gps,
        preferredLocation: `${res.area}, ${res.city}`,
        city: res.city || p.city
      }));
    }
  };

  const toggleRiderService = (svc) => {
    setRiderForm((prev) => {
      const exists = prev.services.includes(svc);
      return {
        ...prev,
        services: exists ? prev.services.filter((s) => s !== svc) : [...prev.services, svc]
      };
    });
  };

  const handleRestaurantSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    setError('');
    if (!restDocs.ownerProfile || !restDocs.restaurantLogo || !restDocs.businessDoc || !restDocs.identityDoc || !restDocs.bankProof) {
      setError('Please upload all required documents (Owner Photo, Logo, Business Verification, Identity Document, and Bank Proof).');
      return;
    }
    if (!restForm.termsAccepted) {
      setError('Please accept the Terms & Conditions and commission agreement.');
      return;
    }
    setLoading(true);
    const res = await strictApiRequest('/onboarding/restaurant', {
      method: 'POST',
      body: JSON.stringify({
        ...restForm,
        draftApplicationId: draftRestAppId,
        uploadedDocuments: restDocs
      }),
      timeout: 15000
    });
    setLoading(false);

    if (!res?.success) {
      setError(
        res?.status && res.status < 500
          ? res.message
          : 'Your application could not be submitted. Your entered information has been preserved.'
      );
      return;
    }

    setSubmittedApp({
      type: 'Restaurant Owner',
      applicationId: res.applicationId,
      name: restForm.restaurantName,
      message: 'Your restaurant registration has been submitted successfully. Your application is awaiting admin approval.',
      status: 'pending'
    });
  };

  const handleRiderSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    setError('');
    if (!riderDocs.profilePhoto || !riderDocs.identityDoc || !riderDocs.drivingLicence || !riderDocs.vehicleRc || !riderDocs.insurance || !riderDocs.bankProof) {
      setError('Please upload all required rider documents (Profile Photo, Identity Document, Driving Licence, Vehicle RC, Insurance, and Bank Proof).');
      return;
    }
    if (!riderForm.termsAccepted) {
      setError('Please accept the Terms & Conditions to submit your application.');
      return;
    }
    const zoneCheck = validateRiderOnboardingZones(
      riderForm.serviceZones,
      riderForm.preferredLocation,
      riderForm.gps,
      activeBoundary
    );
    if (!zoneCheck.allowed) {
      setError(zoneCheck.message || 'Rider onboarding is restricted to active service areas.');
      return;
    }
    setLoading(true);
    const res = await strictApiRequest('/onboarding/rider', {
      method: 'POST',
      body: JSON.stringify({
        ...riderForm,
        draftApplicationId: draftRiderAppId,
        uploadedDocuments: riderDocs
      }),
      timeout: 15000
    });
    setLoading(false);

    if (!res?.success) {
      setError(
        res?.status && res.status < 500
          ? res.message
          : 'Your application could not be submitted. Your entered information has been preserved.'
      );
      return;
    }

    setSubmittedApp({
      type: 'Rider Partner',
      applicationId: res.applicationId,
      name: riderForm.fullName,
      message: 'Your rider registration has been submitted successfully. Your application is awaiting admin verification.',
      status: 'pending'
    });
  };

  const handleTrackStatus = async (e) => {
    e.preventDefault();
    setError('');
    setTrackResult(null);
    const res = await strictApiRequest(`/onboarding/status?identifier=${encodeURIComponent(trackQuery)}`);
    if (res?.success && res.data) {
      setTrackResult(res.data);
      return;
    }
    setError(res?.message || 'No onboarding application found for that ID, email, or mobile.');
  };

  // Submitted Confirmation View
  if (submittedApp) {
    return (
      <div className="text-center space-y-4 py-3">
        <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
          <CheckCircle2 className="w-8 h-8" />
        </div>
        <div>
          <span className="text-[10px] font-black uppercase px-2.5 py-1 rounded-full bg-yellow-100 text-yellow-900">
            Submitted to Admin Panel
          </span>
          <h3 className="font-black text-base text-gray-900 mt-2">Application Received!</h3>
          <p className="text-xs text-gray-600 mt-1">
            {submittedApp.message || `Your ${submittedApp.type} onboarding application for ${submittedApp.name} has been submitted.`}
          </p>
        </div>

        <div className="p-3.5 rounded-2xl bg-gray-50 border border-gray-200 text-xs space-y-1">
          <div className="flex justify-between">
            <span className="text-gray-500 font-semibold">Application ID</span>
            <span className="font-black text-gray-900">{submittedApp.applicationId}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-500 font-semibold">Status</span>
            <span className="font-black text-amber-700 uppercase">Pending Admin Approval</span>
          </div>
        </div>

        <button
          type="button"
          onClick={onBackToLogin}
          className="w-full py-3 rounded-2xl bg-[#FFD000] hover:bg-yellow-400 text-black font-black text-xs shadow-sm"
        >
          Back to Partner Sign In
        </button>
      </div>
    );
  }

  // 1. Role Selection Screen matching image copy 60.png
  if (!selectedType) {
    return (
      <div className="space-y-4">
        <div>
          <label className="text-[11px] font-black uppercase text-gray-400 tracking-wider block mb-2.5">
            SELECT YOUR ROLE
          </label>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => { setSelectedType('restaurant'); setError(''); }}
              className="p-4 rounded-2xl border border-gray-200 bg-gray-50/70 hover:bg-[#FFF9DB] hover:border-[#FFD000] transition flex flex-col items-center justify-center gap-2 text-center shadow-xs active:scale-[0.98]"
            >
              <Store className="w-6 h-6 text-gray-700 stroke-[2]" />
              <span className="text-xs font-black text-gray-800">Restaurant Owner</span>
            </button>

            <button
              type="button"
              onClick={() => { setSelectedType('rider'); setError(''); }}
              className="p-4 rounded-2xl border border-gray-200 bg-gray-50/70 hover:bg-[#FFF9DB] hover:border-[#FFD000] transition flex flex-col items-center justify-center gap-2 text-center shadow-xs active:scale-[0.98]"
            >
              <Bike className="w-6 h-6 text-gray-700 stroke-[2]" />
              <span className="text-xs font-black text-gray-800">Rider Partner</span>
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => { setSelectedType('track'); setError(''); }}
          className="w-full py-2.5 rounded-xl border border-gray-200 text-xs font-bold text-gray-700 hover:bg-gray-50 flex items-center justify-center gap-1.5"
        >
          <Search className="w-3.5 h-3.5" />
          <span>Track Existing Application Status</span>
        </button>
      </div>
    );
  }

  // 2. Track Application Status
  if (selectedType === 'track') {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => setSelectedType(null)}
          className="flex items-center gap-1 text-xs font-black text-gray-700 hover:underline"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Role Selection</span>
        </button>

        <form onSubmit={handleTrackStatus} className="space-y-3">
          <label className="text-[10px] font-bold uppercase text-gray-500 block">
            Application ID, Email or Mobile Number
          </label>
          <input
            type="text"
            value={trackQuery}
            onChange={(e) => setTrackQuery(e.target.value)}
            placeholder="APP_RST_... or email / mobile"
            required
            className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs font-semibold"
          />
          {error && <p className="text-[11px] font-bold text-red-600">{error}</p>}
          <button type="submit" className="w-full py-2.5 rounded-xl bg-[#FFD000] text-black font-black text-xs">
            Check Status
          </button>
        </form>

        {trackResult && (() => {
          const rawSt = String(trackResult.status || 'pending').toLowerCase();
          const isApproved = rawSt === 'approved' || rawSt === 'verified';
          const isInProgress = rawSt === 'under_review' || rawSt === 'in_progress' || rawSt === 'in progress';
          const isDeclined = rawSt === 'declined' || rawSt === 'rejected';
          const stageLabel = isApproved
            ? 'Completed (Verified & Approved)'
            : isInProgress
              ? 'In Progress (Under Verification)'
              : isDeclined
                ? 'Declined'
                : 'Pending Verification';
          const stageBadgeClass = isApproved
            ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
            : isInProgress
              ? 'bg-blue-100 text-blue-800 border-blue-200'
              : isDeclined
                ? 'bg-red-100 text-red-700 border-red-200'
                : 'bg-amber-100 text-amber-800 border-amber-200';
          const currentStep = isApproved || isDeclined ? 3 : isInProgress ? 2 : 1;

          return (
            <div className="p-4 rounded-2xl bg-gray-50 border border-gray-200 text-xs space-y-3.5">
              {/* Header + Status Badge */}
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-black text-sm text-gray-900 block">{trackResult.name}</span>
                  <span className="text-[11px] text-gray-500">
                    {trackResult.type === 'restaurant' ? 'Restaurant Owner' : 'Rider Partner'} · ID: {trackResult.applicationId || trackResult.id}
                  </span>
                  {trackResult.appliedOn && (
                    <span className="text-[10px] text-gray-400 block">Applied on {trackResult.appliedOn}</span>
                  )}
                </div>
                <span className={`px-2.5 py-1 rounded-full border text-[10px] font-black uppercase shrink-0 ${stageBadgeClass}`}>
                  {isApproved ? 'Completed' : isInProgress ? 'In Progress' : isDeclined ? 'Declined' : 'Pending'}
                </span>
              </div>

              {/* 3-Step Visual Progress Tracker */}
              <div className="p-3 rounded-xl bg-white border border-gray-200 space-y-2">
                <div className="flex items-center justify-between text-[10px] font-black">
                  <span className="text-gray-500 uppercase">Current Stage</span>
                  <span className={isApproved ? 'text-emerald-700' : isInProgress ? 'text-blue-700' : isDeclined ? 'text-red-600' : 'text-amber-700'}>
                    {stageLabel}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5 pt-1">
                  {[
                    { step: 1, label: 'Pending' },
                    { step: 2, label: 'In Progress' },
                    { step: 3, label: isDeclined ? 'Declined' : 'Completed' }
                  ].map((s) => {
                    const reached = currentStep >= s.step;
                    const barColor = !reached
                      ? 'bg-gray-200'
                      : isDeclined && s.step === 3
                        ? 'bg-red-500'
                        : isApproved
                          ? 'bg-emerald-500'
                          : isInProgress && s.step === 2
                            ? 'bg-blue-500'
                            : 'bg-[#FFD000]';
                    return (
                      <div key={s.step} className="space-y-1">
                        <div className={`h-2 rounded-full ${barColor}`} />
                        <span className={`text-[10px] font-bold block text-center ${reached ? 'text-gray-900' : 'text-gray-400'}`}>
                          {s.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {trackResult.remarks && (
                <div className={`p-2.5 rounded-xl border text-[11px] font-semibold ${
                  isDeclined ? 'bg-red-50 border-red-200 text-red-700' : 'bg-white border-gray-200 text-gray-700'
                }`}>
                  Admin Note: {trackResult.remarks}
                </div>
              )}

              {Array.isArray(trackResult.verificationHistory) && trackResult.verificationHistory.length > 0 && (
                <div className="space-y-1.5 pt-1 border-t border-gray-200">
                  <span className="text-[10px] font-black uppercase text-gray-500 block">Verification Updates</span>
                  <div className="space-y-1.5 max-h-36 overflow-y-auto">
                    {trackResult.verificationHistory.map((h, i) => (
                      <div key={i} className="pl-2.5 border-l-2 border-[#FFD000] text-[11px]">
                        <span className="font-bold text-gray-900 block">{h.action || h.status}</span>
                        {h.remarks && <span className="text-gray-600 block">{h.remarks}</span>}
                        {h.timestamp && (
                          <span className="text-[10px] text-gray-400">
                            {new Date(h.timestamp).toLocaleString('en-IN')}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {isApproved ? (
                <button
                  type="button"
                  onClick={onBackToLogin}
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs cursor-pointer"
                >
                  Verified &amp; Approved — Login Now →
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleTrackStatus}
                  className="w-full py-2 rounded-xl bg-gray-200 hover:bg-gray-300 text-gray-800 font-black text-xs cursor-pointer"
                >
                  Refresh Status
                </button>
              )}
            </div>
          );
        })()}
      </div>
    );
  }

  // 3. RESTAURANT ONBOARDING FORM (Scope of Work Page 1)
  if (selectedType === 'restaurant') {
    return (
      <form onSubmit={handleRestaurantSubmit} className="space-y-4 text-xs">
        <div className="flex items-center justify-between sticky top-0 bg-white pb-2 border-b z-10">
          <button
            type="button"
            onClick={() => setSelectedType(null)}
            className="flex items-center gap-1 text-xs font-black text-gray-700"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Change Role</span>
          </button>
          <span className="text-[10px] font-black uppercase bg-[#FFF9DB] border border-[#FFD000] px-2 py-0.5 rounded-full">
            Restaurant Onboarding
          </span>
        </div>

        {/* Section 1: Owner Information */}
        <div className="p-3 rounded-2xl bg-gray-50 border border-gray-200 space-y-2.5">
          <h4 className="font-black text-gray-900 flex items-center gap-1.5"><User className="w-3.5 h-3.5" /> 1. Owner Information</h4>
          <GoogleSignInButton
            showDivider={false}
            label="Continue with Google (Auto-fill Name & Email)"
            onSelectAccount={({ name, email }) =>
              setRestForm((prev) => ({
                ...prev,
                ownerName: prev.ownerName || name,
                email
              }))
            }
          />
          <input type="text" placeholder="Owner Full Name *" required value={restForm.ownerName} onChange={(e) => setRestForm({ ...restForm, ownerName: e.target.value })} className="w-full px-3 py-2 rounded-xl border bg-white font-semibold" />
          <div className="grid grid-cols-2 gap-2">
            <input type="tel" placeholder="Mobile Number *" required value={restForm.mobile} onChange={(e) => setRestForm({ ...restForm, mobile: e.target.value })} className="w-full px-3 py-2 rounded-xl border bg-white font-semibold" />
            <input type="email" placeholder="Email Address *" required value={restForm.email} onChange={(e) => setRestForm({ ...restForm, email: e.target.value })} className="w-full px-3 py-2 rounded-xl border bg-white font-semibold" />
          </div>
          <input type="password" placeholder="Create Login Password *" required minLength={6} value={restForm.password} onChange={(e) => setRestForm({ ...restForm, password: e.target.value })} className="w-full px-3 py-2 rounded-xl border bg-white font-semibold" />
          <DocumentUploadField
            label="Owner Profile Photo"
            required
            applicationType="restaurant"
            applicationId={draftRestAppId}
            category="owner-profile"
            accept="image/*"
            value={restDocs.ownerProfile}
            onChange={(val) => setRestDocs((p) => ({ ...p, ownerProfile: val }))}
          />
        </div>

        {/* Section 2: Restaurant Information */}
        <div className="p-3 rounded-2xl bg-gray-50 border border-gray-200 space-y-2.5">
          <h4 className="font-black text-gray-900 flex items-center gap-1.5"><Store className="w-3.5 h-3.5" /> 2. Restaurant Information</h4>
          <input type="text" placeholder="Restaurant Name *" required value={restForm.restaurantName} onChange={(e) => setRestForm({ ...restForm, restaurantName: e.target.value })} className="w-full px-3 py-2 rounded-xl border bg-white font-semibold" />
          <div className="grid grid-cols-2 gap-2">
            <CustomSelect
              value={restForm.restaurantType}
              onChange={(val) => setRestForm({ ...restForm, restaurantType: val })}
              options={[
                { value: 'Both', label: 'Veg & Non-Veg' },
                { value: 'Veg', label: 'Pure Veg' },
                { value: 'Non-Veg', label: 'Non-Veg' }
              ]}
            />
            <input type="text" placeholder="Cuisines (e.g. Biryani)" value={restForm.cuisines} onChange={(e) => setRestForm({ ...restForm, cuisines: e.target.value })} className="w-full px-3 py-2 rounded-xl border bg-white font-semibold" />
          </div>
          <input type="text" placeholder="Complete Restaurant Address *" required value={restForm.address} onChange={(e) => setRestForm({ ...restForm, address: e.target.value })} className="w-full px-3 py-2 rounded-xl border bg-white font-semibold" />
          <div className="grid grid-cols-2 gap-2">
            <input type="text" placeholder="Area (e.g. Miyapur)" value={restForm.area} onChange={(e) => setRestForm({ ...restForm, area: e.target.value })} className="w-full px-3 py-2 rounded-xl border bg-white font-semibold" />
            <button type="button" onClick={() => detectGps('restaurant')} disabled={detectingGps} className="px-3 py-2 rounded-xl bg-[#FFF9DB] border border-[#FFD000] font-black text-gray-900 flex items-center justify-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-red-500" />
              <span>{detectingGps ? 'Detecting GPS...' : `Auto GPS (${restForm.gps.lat}, ${restForm.gps.lng})`}</span>
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <input type="text" placeholder="Open Time" value={restForm.openTime} onChange={(e) => setRestForm({ ...restForm, openTime: e.target.value })} className="px-2.5 py-2 rounded-xl border bg-white font-semibold" />
            <input type="text" placeholder="Close Time" value={restForm.closeTime} onChange={(e) => setRestForm({ ...restForm, closeTime: e.target.value })} className="px-2.5 py-2 rounded-xl border bg-white font-semibold" />
            <input type="number" placeholder="Prep (min)" value={restForm.prepTime} onChange={(e) => setRestForm({ ...restForm, prepTime: e.target.value })} className="px-2.5 py-2 rounded-xl border bg-white font-semibold" />
          </div>
          <DocumentUploadField
            label="Restaurant Logo"
            required
            applicationType="restaurant"
            applicationId={draftRestAppId}
            category="restaurant-logo"
            accept="image/*"
            value={restDocs.restaurantLogo}
            onChange={(val) => setRestDocs((p) => ({ ...p, restaurantLogo: val }))}
          />
          <DocumentUploadField
            label="Restaurant Photos"
            applicationType="restaurant"
            applicationId={draftRestAppId}
            category="restaurant-photos"
            accept="image/*"
            multiple
            value={restDocs.restaurantPhotos}
            onChange={(val) => setRestDocs((p) => ({ ...p, restaurantPhotos: val }))}
          />
        </div>

        {/* Section 3: Documents & Business Verification */}
        <div className="p-3 rounded-2xl bg-gray-50 border border-gray-200 space-y-2.5">
          <h4 className="font-black text-gray-900 flex items-center gap-1.5"><FileText className="w-3.5 h-3.5" /> 3. Documents & Business Verification</h4>
          <div className="grid grid-cols-2 gap-2">
            <input type="text" placeholder="FSSAI Licence No. *" required value={restForm.fssaiNumber} onChange={(e) => setRestForm({ ...restForm, fssaiNumber: e.target.value })} className="px-3 py-2 rounded-xl border bg-white font-semibold" />
            <input type="text" placeholder="PAN Card No. *" required value={restForm.panNumber} onChange={(e) => setRestForm({ ...restForm, panNumber: e.target.value })} className="px-3 py-2 rounded-xl border bg-white font-semibold" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input type="text" placeholder="GST Number (if applicable)" value={restForm.gstNumber} onChange={(e) => setRestForm({ ...restForm, gstNumber: e.target.value })} className="px-3 py-2 rounded-xl border bg-white font-semibold" />
            <input type="text" placeholder="Owner ID Proof (Aadhaar/ID) *" required value={restForm.ownerIdProof} onChange={(e) => setRestForm({ ...restForm, ownerIdProof: e.target.value })} className="px-3 py-2 rounded-xl border bg-white font-semibold" />
          </div>
          <DocumentUploadField
            label="Business Verification Document (FSSAI / Licence)"
            required
            applicationType="restaurant"
            applicationId={draftRestAppId}
            category="business-verification"
            value={restDocs.businessDoc}
            onChange={(val) => setRestDocs((p) => ({ ...p, businessDoc: val }))}
          />
          <DocumentUploadField
            label="GST Document (if applicable)"
            applicationType="restaurant"
            applicationId={draftRestAppId}
            category="gst-document"
            value={restDocs.gstDoc}
            onChange={(val) => setRestDocs((p) => ({ ...p, gstDoc: val }))}
          />
          <DocumentUploadField
            label="Identity Document (PAN / Aadhaar)"
            required
            applicationType="restaurant"
            applicationId={draftRestAppId}
            category="identity-document"
            value={restDocs.identityDoc}
            onChange={(val) => setRestDocs((p) => ({ ...p, identityDoc: val }))}
          />
        </div>

        {/* Section 4: Bank Account Details */}
        <div className="p-3 rounded-2xl bg-gray-50 border border-gray-200 space-y-2.5">
          <h4 className="font-black text-gray-900 flex items-center gap-1.5"><Building2 className="w-3.5 h-3.5" /> 4. Bank Account Details</h4>
          <div className="grid grid-cols-2 gap-2">
            <input type="text" placeholder="Account Holder Name *" required value={restForm.accountHolder} onChange={(e) => setRestForm({ ...restForm, accountHolder: e.target.value })} className="px-3 py-2 rounded-xl border bg-white font-semibold" />
            <input type="text" placeholder="Bank Name *" required value={restForm.bankName} onChange={(e) => setRestForm({ ...restForm, bankName: e.target.value })} className="px-3 py-2 rounded-xl border bg-white font-semibold" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input type="text" placeholder="Account Number *" required value={restForm.accountNumber} onChange={(e) => setRestForm({ ...restForm, accountNumber: e.target.value })} className="px-3 py-2 rounded-xl border bg-white font-semibold" />
            <input type="text" placeholder="IFSC Code *" required value={restForm.ifscCode} onChange={(e) => setRestForm({ ...restForm, ifscCode: e.target.value })} className="px-3 py-2 rounded-xl border bg-white font-semibold" />
          </div>
          <DocumentUploadField
            label="Bank Proof / Cancelled Cheque"
            required
            applicationType="restaurant"
            applicationId={draftRestAppId}
            category="bank-proof"
            value={restDocs.bankProof}
            onChange={(val) => setRestDocs((p) => ({ ...p, bankProof: val }))}
          />
        </div>

        {/* Section 5: Account Activation */}
        <label className="flex items-start gap-2 text-[11px] text-gray-700 font-semibold cursor-pointer">
          <input type="checkbox" checked={restForm.termsAccepted} onChange={(e) => setRestForm({ ...restForm, termsAccepted: e.target.checked })} className="mt-0.5 accent-black" />
          <span>I accept the V RIDE Restaurant Partner Terms & Conditions and platform commission agreement.</span>
        </label>

        {error && <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 font-bold">{error}</div>}

        <button type="submit" disabled={loading} className="w-full py-3 rounded-2xl bg-[#FFD000] hover:bg-yellow-400 text-black font-black shadow-md">
          {loading ? 'Submitting Application...' : 'Submit Restaurant Application for Admin Approval'}
        </button>
      </form>
    );
  }

  // 4. RIDER ONBOARDING FORM (Scope of Work Page 2)
  return (
    <form onSubmit={handleRiderSubmit} className="space-y-4 text-xs">
      <div className="flex items-center justify-between sticky top-0 bg-white pb-2 border-b z-10">
        <button
          type="button"
          onClick={() => setSelectedType(null)}
          className="flex items-center gap-1 text-xs font-black text-gray-700"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Change Role</span>
        </button>
        <span className="text-[10px] font-black uppercase bg-[#FFF9DB] border border-[#FFD000] px-2 py-0.5 rounded-full">
          Rider Onboarding
        </span>
      </div>

      {/* Section 1: Personal Information */}
      <div className="p-3 rounded-2xl bg-gray-50 border border-gray-200 space-y-2.5">
        <h4 className="font-black text-gray-900 flex items-center gap-1.5"><User className="w-3.5 h-3.5" /> 1. Personal Information</h4>
        <GoogleSignInButton
          showDivider={false}
          label="Continue with Google (Auto-fill Name & Email)"
          onSelectAccount={({ name, email }) =>
            setRiderForm((prev) => ({
              ...prev,
              fullName: prev.fullName || name,
              email
            }))
          }
        />
        <input type="text" placeholder="Full Name *" required value={riderForm.fullName} onChange={(e) => setRiderForm({ ...riderForm, fullName: e.target.value })} className="w-full px-3 py-2 rounded-xl border bg-white font-semibold" />
        <div className="grid grid-cols-2 gap-2">
          <input type="tel" placeholder="Mobile Number *" required value={riderForm.mobile} onChange={(e) => setRiderForm({ ...riderForm, mobile: e.target.value })} className="px-3 py-2 rounded-xl border bg-white font-semibold" />
          <input type="email" placeholder="Email Address *" required value={riderForm.email} onChange={(e) => setRiderForm({ ...riderForm, email: e.target.value })} className="px-3 py-2 rounded-xl border bg-white font-semibold" />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <input type="date" placeholder="Date of Birth" value={riderForm.dob} onChange={(e) => setRiderForm({ ...riderForm, dob: e.target.value })} className="px-3 py-2 rounded-xl border bg-white font-semibold" />
          <input type="tel" placeholder="Emergency Contact *" required value={riderForm.emergencyContact} onChange={(e) => setRiderForm({ ...riderForm, emergencyContact: e.target.value })} className="px-3 py-2 rounded-xl border bg-white font-semibold" />
        </div>
        <input type="text" placeholder="Residential Address *" required value={riderForm.address} onChange={(e) => setRiderForm({ ...riderForm, address: e.target.value })} className="w-full px-3 py-2 rounded-xl border bg-white font-semibold" />
        <input type="password" placeholder="Create Login Password *" required minLength={6} value={riderForm.password} onChange={(e) => setRiderForm({ ...riderForm, password: e.target.value })} className="w-full px-3 py-2 rounded-xl border bg-white font-semibold" />
        <DocumentUploadField
          label="Rider Profile Photo"
          required
          applicationType="rider"
          applicationId={draftRiderAppId}
          category="profile-photo"
          accept="image/*"
          value={riderDocs.profilePhoto}
          onChange={(val) => setRiderDocs((p) => ({ ...p, profilePhoto: val }))}
        />
      </div>

      {/* Section 2: Vehicle Information */}
      <div className="p-3 rounded-2xl bg-gray-50 border border-gray-200 space-y-2.5">
        <h4 className="font-black text-gray-900 flex items-center gap-1.5"><Bike className="w-3.5 h-3.5" /> 2. Vehicle Information</h4>
        <div className="grid grid-cols-2 gap-2">
          <CustomSelect
            value={riderForm.vehicleType}
            onChange={(val) => setRiderForm({ ...riderForm, vehicleType: val })}
            options={[
              { value: 'Bike', label: 'Bike' },
              { value: 'Scooter', label: 'Scooter' },
              { value: 'Auto', label: 'Auto' },
              { value: 'Car', label: 'Car' }
            ]}
          />
          <input type="text" placeholder="Vehicle Reg. No. *" required value={riderForm.vehicleNumber} onChange={(e) => setRiderForm({ ...riderForm, vehicleNumber: e.target.value })} className="px-3 py-2 rounded-xl border bg-white font-semibold" />
        </div>
        <input type="text" placeholder="Vehicle Model (e.g. Honda Activa 6G) *" required value={riderForm.vehicleModel} onChange={(e) => setRiderForm({ ...riderForm, vehicleModel: e.target.value })} className="w-full px-3 py-2 rounded-xl border bg-white font-semibold" />
        <DocumentUploadField
          label="Vehicle Photograph"
          applicationType="rider"
          applicationId={draftRiderAppId}
          category="vehicle-photo"
          accept="image/*"
          value={riderDocs.vehiclePhoto}
          onChange={(val) => setRiderDocs((p) => ({ ...p, vehiclePhoto: val }))}
        />
      </div>

      {/* Section 3: Document Verification */}
      <div className="p-3 rounded-2xl bg-gray-50 border border-gray-200 space-y-2.5">
        <h4 className="font-black text-gray-900 flex items-center gap-1.5"><FileText className="w-3.5 h-3.5" /> 3. Document Verification</h4>
        <div className="grid grid-cols-2 gap-2">
          <input type="text" placeholder="Govt ID / Aadhaar No. *" required value={riderForm.idProofNumber} onChange={(e) => setRiderForm({ ...riderForm, idProofNumber: e.target.value })} className="px-3 py-2 rounded-xl border bg-white font-semibold" />
          <input type="text" placeholder="PAN Card No. *" required value={riderForm.panNumber} onChange={(e) => setRiderForm({ ...riderForm, panNumber: e.target.value })} className="px-3 py-2 rounded-xl border bg-white font-semibold" />
        </div>
        <div className="grid grid-cols-3 gap-2">
          <input type="text" placeholder="Driving Licence *" required value={riderForm.drivingLicenseNumber} onChange={(e) => setRiderForm({ ...riderForm, drivingLicenseNumber: e.target.value })} className="px-2.5 py-2 rounded-xl border bg-white font-semibold" />
          <input type="text" placeholder="Vehicle RC *" required value={riderForm.rcNumber} onChange={(e) => setRiderForm({ ...riderForm, rcNumber: e.target.value })} className="px-2.5 py-2 rounded-xl border bg-white font-semibold" />
          <input type="text" placeholder="Insurance No. *" required value={riderForm.insuranceNumber} onChange={(e) => setRiderForm({ ...riderForm, insuranceNumber: e.target.value })} className="px-2.5 py-2 rounded-xl border bg-white font-semibold" />
        </div>
        <DocumentUploadField
          label="Identity Document (Aadhaar / PAN)"
          required
          applicationType="rider"
          applicationId={draftRiderAppId}
          category="identity-document"
          value={riderDocs.identityDoc}
          onChange={(val) => setRiderDocs((p) => ({ ...p, identityDoc: val }))}
        />
        <DocumentUploadField
          label="Driving Licence"
          required
          applicationType="rider"
          applicationId={draftRiderAppId}
          category="driving-licence"
          value={riderDocs.drivingLicence}
          onChange={(val) => setRiderDocs((p) => ({ ...p, drivingLicence: val }))}
        />
        <DocumentUploadField
          label="Vehicle Registration Certificate (RC)"
          required
          applicationType="rider"
          applicationId={draftRiderAppId}
          category="vehicle-rc"
          value={riderDocs.vehicleRc}
          onChange={(val) => setRiderDocs((p) => ({ ...p, vehicleRc: val }))}
        />
        <DocumentUploadField
          label="Vehicle Insurance"
          required
          applicationType="rider"
          applicationId={draftRiderAppId}
          category="insurance"
          value={riderDocs.insurance}
          onChange={(val) => setRiderDocs((p) => ({ ...p, insurance: val }))}
        />
      </div>

      {/* Section 4: Bank Account Details */}
      <div className="p-3 rounded-2xl bg-gray-50 border border-gray-200 space-y-2.5">
        <h4 className="font-black text-gray-900 flex items-center gap-1.5"><Building2 className="w-3.5 h-3.5" /> 4. Bank Account Details</h4>
        <div className="grid grid-cols-2 gap-2">
          <input type="text" placeholder="Account Holder Name *" required value={riderForm.accountHolder} onChange={(e) => setRiderForm({ ...riderForm, accountHolder: e.target.value })} className="px-3 py-2 rounded-xl border bg-white font-semibold" />
          <input type="text" placeholder="Bank Name *" required value={riderForm.bankName} onChange={(e) => setRiderForm({ ...riderForm, bankName: e.target.value })} className="px-3 py-2 rounded-xl border bg-white font-semibold" />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <input type="text" placeholder="Account Number *" required value={riderForm.accountNumber} onChange={(e) => setRiderForm({ ...riderForm, accountNumber: e.target.value })} className="px-3 py-2 rounded-xl border bg-white font-semibold" />
          <input type="text" placeholder="IFSC Code *" required value={riderForm.ifscCode} onChange={(e) => setRiderForm({ ...riderForm, ifscCode: e.target.value })} className="px-3 py-2 rounded-xl border bg-white font-semibold" />
        </div>
        <DocumentUploadField
          label="Bank Proof / Cancelled Cheque"
          required
          applicationType="rider"
          applicationId={draftRiderAppId}
          category="bank-proof"
          value={riderDocs.bankProof}
          onChange={(val) => setRiderDocs((p) => ({ ...p, bankProof: val }))}
        />
      </div>

      {/* Section 5: Service Preferences */}
      <div className="p-3 rounded-2xl bg-gray-50 border border-gray-200 space-y-2.5">
        <h4 className="font-black text-gray-900 flex items-center gap-1.5"><ShieldCheck className="w-3.5 h-3.5" /> 5. Service Preferences</h4>
        <div className="flex flex-wrap gap-2">
          {['Food Delivery', 'Parcel Delivery', 'Customer Pick & Drop'].map((svc) => (
            <label key={svc} className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white border font-bold cursor-pointer">
              <input type="checkbox" checked={riderForm.services.includes(svc)} onChange={() => toggleRiderService(svc)} className="accent-black" />
              <span>{svc}</span>
            </label>
          ))}
        </div>
        <div>
          <label className="text-[10px] font-bold uppercase text-gray-500 block mb-1">Work Availability</label>
          <CustomSelect
            value={riderForm.availability}
            onChange={(val) => setRiderForm({ ...riderForm, availability: val })}
            options={[
              { value: 'Full-time', label: 'Full-time' },
              { value: 'Part-time', label: 'Part-time' }
            ]}
          />
        </div>

        <div className="p-2.5 rounded-xl bg-white border border-gray-200 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black text-gray-800">Operating States &amp; Cities (Select Multiple)</span>
            <span className="text-[10px] font-bold text-gray-500">{riderForm.serviceZones.length} selected</span>
          </div>

          <p className="text-[10px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-1 rounded-lg">
            Onboarding open in: <strong>{getOnboardingSummary(activeBoundary)}</strong>
          </p>

          {(() => {
            const permittedCatalog = getPermittedOnboardingCatalog(activeBoundary, FALLBACK_INDIA_CATALOG);
            if (permittedCatalog.length === 0) {
              return (
                <p className="text-[11px] font-bold text-red-600">
                  Rider onboarding is currently paused by Admin.
                </p>
              );
            }
            const activeStateEntry = permittedCatalog.find((s) => s.state === zoneStateFilter) || permittedCatalog[0];
            const allowWholeStateSelection =
              !activeBoundary?.enabled ||
              activeBoundary?.onboardingSameAsService === false ||
              ['entire_state', 'multiple_states', 'across_india'].includes(activeBoundary?.mode);
            return (
              <>
                {allowWholeStateSelection && (
                  <div className="flex flex-wrap gap-1.5">
                    {permittedCatalog.map((st) => {
                      const active = riderForm.serviceZones.includes(st.state);
                      return (
                        <button
                          key={`st-${st.state}`}
                          type="button"
                          onClick={() => toggleServiceZone(st.state)}
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition ${
                            active ? 'bg-[#FFD000] border-[#FFD000] text-black' : 'bg-gray-50 border-gray-200 text-gray-700 hover:bg-gray-100'
                          }`}
                        >
                          {active ? '✓ ' : '+ '}{st.state}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="flex items-center gap-2 pt-1 border-t border-gray-100">
                  <CustomSelect
                    size="sm"
                    align="left"
                    className="w-36 shrink-0"
                    value={activeStateEntry?.state || ''}
                    onChange={(val) => setZoneStateFilter(val)}
                    options={permittedCatalog.map((st) => ({ value: st.state, label: st.state }))}
                  />
                  <div className="flex flex-wrap gap-1 flex-1">
                    {(activeStateEntry?.cities || []).map((c) => {
                      const active = riderForm.serviceZones.includes(c.city);
                      return (
                        <button
                          key={`ct-${c.city}`}
                          type="button"
                          onClick={() => toggleServiceZone(c.city)}
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition ${
                            active ? 'bg-black border-black text-[#FFD000]' : 'bg-gray-50 border-gray-200 text-gray-700 hover:bg-gray-100'
                          }`}
                        >
                          {active ? '✓ ' : '+ '}{c.city}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            );
          })()}

          {riderForm.serviceZones.length > 0 && (
            <p className="text-[10px] font-bold text-emerald-700">
              Selected Zones: {riderForm.serviceZones.join(', ')}
            </p>
          )}
        </div>
      </div>

      {/* Section 6: Account Activation */}
      <label className="flex items-start gap-2 text-[11px] text-gray-700 font-semibold cursor-pointer">
        <input type="checkbox" checked={riderForm.termsAccepted} onChange={(e) => setRiderForm({ ...riderForm, termsAccepted: e.target.checked })} className="mt-0.5 accent-black" />
        <span>I accept the V RIDE Rider Partner Terms & Conditions and safety guidelines.</span>
      </label>

      {error && <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 font-bold">{error}</div>}

      <button type="submit" disabled={loading} className="w-full py-3 rounded-2xl bg-[#FFD000] hover:bg-yellow-400 text-black font-black shadow-md">
        {loading ? 'Submitting Application...' : 'Submit Rider Application for Admin Verification'}
      </button>
    </form>
  );
};

export default PartnerOnboarding;
