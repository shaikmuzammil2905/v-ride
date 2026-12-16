import React, { useState, useEffect } from 'react';
import {
  CheckCircle2, XCircle, Clock, Eye, Search, RefreshCw,
  FileText, MapPin, Building2, User, Bike, Store, ShieldAlert, Download
} from 'lucide-react';
import { strictApiRequest } from '../../services/api';
import CustomSelect from '../common/CustomSelect';

const TABS = [
  { id: 'all', label: 'All Applications' },
  { id: 'new', label: 'New Applications' },
  { id: 'pending', label: 'Pending' },
  { id: 'under_review', label: 'In Progress' },
  { id: 'approved', label: 'Completed (Approved)' },
  { id: 'declined', label: 'Declined' }
];

const STATUS_BADGE = {
  pending: 'bg-yellow-100 text-yellow-800',
  under_review: 'bg-blue-100 text-blue-800',
  approved: 'bg-emerald-100 text-emerald-700',
  verified: 'bg-emerald-100 text-emerald-700',
  declined: 'bg-red-100 text-red-700',
  rejected: 'bg-red-100 text-red-700'
};

export const AdminApprovalsModule = ({ applications = [], onRefresh, showToast }) => {
  const [activeTab, setActiveTab] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all'); // 'all' | 'restaurant' | 'rider'
  const [search, setSearch] = useState('');
  const [selectedApp, setSelectedApp] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  // Decline / Approve confirm modal state
  const [declineModalOpen, setDeclineModalOpen] = useState(false);
  const [declineReason, setDeclineReason] = useState('');
  const [declineError, setDeclineError] = useState('');
  const [approveConfirmApp, setApproveConfirmApp] = useState(null);

  // Uploaded S3 documents state for selectedApp
  const [appDocuments, setAppDocuments] = useState([]);
  const [docsLoading, setDocsLoading] = useState(false);
  const [docRejectTarget, setDocRejectTarget] = useState(null);
  const [docRejectReason, setDocRejectReason] = useState('');
  const [docRejectError, setDocRejectError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await Promise.all([
        onRefresh?.(),
        new Promise((resolve) => setTimeout(resolve, 280))
      ]);
      if (selectedApp) {
        await loadAppDocuments(selectedApp);
      }
      showToast?.('Applications refreshed');
    } finally {
      setRefreshing(false);
    }
  };

  const loadAppDocuments = async (app) => {
    if (!app) {
      setAppDocuments([]);
      return;
    }
    setDocsLoading(true);
    const res = await strictApiRequest(`/admin/applications/${app.applicationId || app.id}/documents`);
    setDocsLoading(false);
    if (res?.success && Array.isArray(res.data)) {
      setAppDocuments(res.data);
    } else {
      setAppDocuments([]);
    }
  };

  useEffect(() => {
    setDocRejectTarget(null);
    setDocRejectReason('');
    setDocRejectError('');
    loadAppDocuments(selectedApp);
  }, [selectedApp?.id]);

  useEffect(() => {
    if (!selectedApp) return;
    const stillVisible = filtered.some(
      (a) => (a.applicationId || a.id) === (selectedApp.applicationId || selectedApp.id)
    );
    if (!stillVisible) {
      setSelectedApp(null);
    }
  }, [activeTab, typeFilter, search, applications]);

  const handleVerifySingleDocument = async (doc, status, remarks = '') => {
    const res = await strictApiRequest(`/admin/documents/${doc.id}/verify`, {
      method: 'PUT',
      body: JSON.stringify({ status, remarks })
    });
    if (!res?.success) {
      showToast(res?.message || 'Unable to update document verification');
      return;
    }
    setDocRejectTarget(null);
    setDocRejectReason('');
    setDocRejectError('');
    showToast(`Document ${status}`);
    await loadAppDocuments(selectedApp);
  };

  const nowMs = Date.now();
  const filtered = applications.filter((app) => {
    if (typeFilter !== 'all' && app.type !== typeFilter) return false;
    if (activeTab === 'new') {
      const ageMs = nowMs - new Date(app.createdAt || nowMs).getTime();
      if (app.status !== 'pending' || ageMs > 48 * 3600 * 1000) return false;
    } else if (activeTab !== 'all') {
      if (activeTab === 'declined') {
        if (app.status !== 'declined' && app.status !== 'rejected') return false;
      } else if (app.status !== activeTab) {
        return false;
      }
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        app.name?.toLowerCase().includes(q) ||
        app.applicationId?.toLowerCase().includes(q) ||
        app.email?.toLowerCase().includes(q) ||
        app.phone?.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleDecision = async (app, decision, remarks = '', skipConfirm = false) => {
    if (decision === 'approved' && !skipConfirm) {
      setApproveConfirmApp(app);
      return;
    }
    setActionLoading(true);
    const res = await strictApiRequest(`/admin/onboarding/${app.type}/${app.id}/decision`, {
      method: 'PUT',
      body: JSON.stringify({ decision, remarks })
    });
    setActionLoading(false);

    if (!res?.success) {
      showToast(res?.message || 'Failed to update application status on backend');
      return;
    }

    setSelectedApp((prev) =>
      prev && prev.id === app.id
        ? { ...prev, status: res.status, remarks: res.remarks, verificationHistory: res.verificationHistory }
        : prev
    );
    setDeclineModalOpen(false);
    setDeclineReason('');
    showToast(`${app.name} marked ${res.status.replace('_', ' ').toUpperCase()}`);
    await onRefresh?.();
  };

  const docUrls = selectedApp?.documents
    ? Object.entries(selectedApp.documents).filter(([k, v]) => k.endsWith('Url') && v)
    : [];

  return (
    <div className={`space-y-4 transition-opacity duration-200 ${refreshing ? 'opacity-40 animate-pulse pointer-events-none' : 'opacity-100'}`}>
      <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-black text-sm text-gray-900">
              Registration Management · Partner &amp; Rider Approvals
            </h2>
            <p className="text-[11px] text-gray-500">
              Inspect submitted documents, approve accounts, decline with mandatory reason, or move to Under Review.
            </p>
          </div>
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="px-3 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 disabled:opacity-60 text-xs font-black flex items-center gap-1.5 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>
        </div>

        {/* 6 Status Tabs */}
        <div className="flex flex-wrap gap-1.5">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-black transition ${activeTab === t.id ? 'bg-[#FFD000] text-black shadow-xs' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Filters */}
        <div className="flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, application ID, email, or phone..."
              className="w-full pl-8 pr-3 py-2 rounded-xl border border-gray-200 text-xs font-semibold"
            />
          </div>
          <CustomSelect
            className="w-48 shrink-0"
            value={typeFilter}
            onChange={(val) => setTypeFilter(val)}
            options={[
              { value: 'all', label: 'All Types' },
              { value: 'restaurant', label: 'Restaurant / Vendor' },
              { value: 'rider', label: 'Rider Partner' }
            ]}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Applications List */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-gray-500">
              No applications found in this category.
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {filtered.map((app) => (
                <div key={app.applicationId || app.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-gray-50/60">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#10151F] text-[#FFD000] text-[10px] font-black uppercase">
                        {app.type === 'restaurant' ? <Store className="w-3 h-3" /> : <Bike className="w-3 h-3" />}
                        {app.type === 'restaurant' ? 'Restaurant' : 'Rider'}
                      </span>
                      <span className="font-black text-xs text-gray-900">{app.name}</span>
                      <span className="text-[10px] font-bold text-gray-400">{app.applicationId || app.id}</span>
                    </div>
                    <p className="text-[11px] text-gray-600 truncate">
                      {app.phone} · {app.email} · {app.area || app.city || 'Hyderabad'}
                    </p>
                    <p className="text-[10px] text-gray-400">
                      Registered: {app.appliedOn || (app.createdAt ? new Date(app.createdAt).toLocaleDateString() : 'Recent')} · Docs: {selectedApp?.id === app.id && appDocuments.length > 0 ? appDocuments.length : (app.docs?.length || 0)} submitted
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase ${STATUS_BADGE[app.status] || 'bg-gray-100 text-gray-700'}`}>
                      {(app.status || 'pending').replace('_', ' ')}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedApp(app)}
                      className="px-3 py-1.5 rounded-xl bg-[#FFD000] text-black font-black text-xs flex items-center gap-1"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>View Details</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Application Details & Approval Actions */}
        <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-xs space-y-3 text-xs">
          <h3 className="font-black text-sm text-gray-900 border-b pb-2">Application Details</h3>
          {!selectedApp ? (
            <p className="text-gray-500 py-4">Select any application and click View Details to inspect documents and approve or decline.</p>
          ) : (
            <div className="space-y-3">
              <div className="p-3 rounded-xl bg-gray-50 border border-gray-200 space-y-1">
                <div className="flex justify-between font-black">
                  <span>{selectedApp.name}</span>
                  <span className="uppercase text-amber-700">{(selectedApp.status || 'pending').replace('_', ' ')}</span>
                </div>
                <p className="text-[11px] text-gray-500">App ID: {selectedApp.applicationId || selectedApp.id}</p>
                {selectedApp.owner && <p className="text-[11px] text-gray-700"><User className="w-3 h-3 inline mr-1" />Owner: {selectedApp.owner}</p>}
                <p className="text-[11px] text-gray-700">Phone: {selectedApp.phone} · Email: {selectedApp.email}</p>
                {selectedApp.address && <p className="text-[11px] text-gray-700"><MapPin className="w-3 h-3 inline mr-1 text-red-500" />{selectedApp.address}</p>}
                {selectedApp.vehicleNo && <p className="text-[11px] text-gray-700">Vehicle: {selectedApp.vehicle} ({selectedApp.vehicleNo})</p>}
              </div>

              {selectedApp.bankDetails?.bankName && (
                <div className="p-3 rounded-xl bg-gray-50 border border-gray-200 space-y-1">
                  <span className="font-black flex items-center gap-1"><Building2 className="w-3.5 h-3.5" /> Bank Details</span>
                  <p className="text-[11px] text-gray-700">
                    {selectedApp.bankDetails.accountHolder} · {selectedApp.bankDetails.bankName} ({selectedApp.bankDetails.ifscCode}) {selectedApp.bankDetails.accountNumberMasked}
                  </p>
                </div>
              )}

              <div className="space-y-2">
                <span className="font-black flex items-center gap-1"><FileText className="w-3.5 h-3.5" /> Uploaded Documents ({appDocuments.length})</span>
                {docsLoading ? (
                  <p className="text-[11px] text-gray-500">Loading documents...</p>
                ) : appDocuments.length === 0 ? (
                  (selectedApp.docs || []).map((d, i) => (
                    <div key={i} className="p-2 rounded-lg bg-gray-50 border border-gray-100 flex justify-between">
                      <span className="text-[11px] font-semibold">{d}</span>
                      <span className="text-gray-400 font-bold">Ref</span>
                    </div>
                  ))
                ) : (
                  <div className="space-y-2">
                    {appDocuments.map((doc) => {
                      const effectiveDocStatus =
                        selectedApp?.status === 'approved' && (!doc.verificationStatus || doc.verificationStatus === 'pending')
                          ? 'verified'
                          : String(doc.verificationStatus || 'pending').toLowerCase();
                      return (
                        <div key={doc.id} className="p-2.5 rounded-xl bg-gray-50 border border-gray-200 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <span className="text-[11px] font-black uppercase text-gray-900 block">
                                {doc.category.replace(/-/g, ' ')}
                              </span>
                              <span className="text-[10px] text-gray-600 block truncate">{doc.originalFilename}</span>
                              <span className="text-[9px] text-gray-400">
                                Uploaded: {doc.createdAt ? new Date(doc.createdAt).toLocaleString() : 'Recent'}
                              </span>
                            </div>
                            <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase shrink-0 ${STATUS_BADGE[effectiveDocStatus] || 'bg-yellow-100 text-yellow-800'}`}>
                              {effectiveDocStatus}
                            </span>
                          </div>

                          {doc.viewUrl && doc.mimeType?.startsWith('image/') && (
                            <a href={doc.viewUrl} target="_blank" rel="noreferrer" className="block rounded-lg overflow-hidden border border-gray-200 bg-white">
                              <img src={doc.viewUrl} alt={doc.originalFilename} className="w-full h-28 object-cover" />
                            </a>
                          )}

                          {doc.adminRemarks && (
                            <p className={`text-[10px] font-semibold p-1.5 rounded ${effectiveDocStatus === 'rejected'
                              ? 'text-red-700 bg-red-50'
                              : 'text-emerald-700 bg-emerald-50'
                              }`}>
                              Remarks: {doc.adminRemarks}
                            </p>
                          )}

                          <div className="flex flex-wrap gap-1.5">
                            {doc.viewUrl && (
                              <a
                                href={doc.viewUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="px-2 py-1 rounded-lg bg-white border border-gray-200 text-[10px] font-bold text-gray-800 inline-flex items-center gap-1"
                              >
                                <Eye className="w-3 h-3" /> View
                              </a>
                            )}
                            {doc.downloadUrl && (
                              <a
                                href={doc.downloadUrl}
                                download={doc.originalFilename}
                                className="px-2 py-1 rounded-lg bg-white border border-gray-200 text-[10px] font-bold text-gray-800 inline-flex items-center gap-1"
                              >
                                <Download className="w-3 h-3" /> Download
                              </a>
                            )}
                            {effectiveDocStatus !== 'verified' && (
                              <button
                                type="button"
                                onClick={() => handleVerifySingleDocument(doc, 'verified', 'Verified by Admin')}
                                className="px-2 py-1 rounded-lg bg-emerald-600 text-white text-[10px] font-black cursor-pointer"
                              >
                                Verify
                              </button>
                            )}
                            {!['verified', 'rejected'].includes(effectiveDocStatus) && (
                              <button
                                type="button"
                                onClick={() => { setDocRejectTarget(doc); setDocRejectReason(''); setDocRejectError(''); }}
                                className="px-2 py-1 rounded-lg bg-red-600 text-white text-[10px] font-black cursor-pointer"
                              >
                                Reject
                              </button>
                            )}
                          </div>

                          {docRejectTarget?.id === doc.id && (
                            <div className="pt-1 space-y-1.5">
                              <input
                                type="text"
                                value={docRejectReason}
                                onChange={(e) => { setDocRejectReason(e.target.value); setDocRejectError(''); }}
                                placeholder="Mandatory rejection reason..."
                                className="w-full px-2 py-1.5 rounded-lg border border-red-300 text-[10px] bg-white"
                              />
                              {docRejectError && (
                                <p className="text-[10px] font-bold text-red-600">{docRejectError}</p>
                              )}
                              <div className="flex gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => { setDocRejectTarget(null); setDocRejectError(''); }}
                                  className="px-2 py-1 rounded bg-gray-200 text-[10px] font-bold"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (!docRejectReason.trim()) {
                                      setDocRejectError('Rejection reason is mandatory.');
                                      showToast?.('Rejection reason is mandatory.');
                                      return;
                                    }
                                    handleVerifySingleDocument(doc, 'rejected', docRejectReason.trim());
                                  }}
                                  className="px-2 py-1 rounded bg-red-600 text-white text-[10px] font-black"
                                >
                                  Confirm Reject
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {selectedApp.remarks && (
                <div className={`p-2.5 rounded-xl border font-semibold ${['declined', 'rejected'].includes(String(selectedApp.status || '').toLowerCase())
                  ? 'bg-red-50 border-red-200 text-red-700'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  }`}>
                  <ShieldAlert className="w-3.5 h-3.5 inline mr-1" />
                  Remarks: {selectedApp.remarks}
                </div>
              )}

              {/* Stage & Status Controls */}
              <div className="pt-2 border-t space-y-2">
                <span className="text-[10px] font-black uppercase text-gray-500 block">
                  Update Application Status
                </span>

                {selectedApp.status === 'approved' && (
                  <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 font-black text-center flex items-center justify-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Completed &amp; Active</span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  {selectedApp.status !== 'pending' && (
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => handleDecision(selectedApp, 'pending', 'Application set to Pending verification')}
                      className="py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-black flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Clock className="w-3.5 h-3.5" />
                      <span>Mark Pending</span>
                    </button>
                  )}
                  {selectedApp.status !== 'under_review' && (
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => handleDecision(selectedApp, 'under_review', 'Verification In Progress')}
                      className="py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 font-black flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Clock className="w-3.5 h-3.5" />
                      <span>In Progress</span>
                    </button>
                  )}
                  {selectedApp.status !== 'approved' && (
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => handleDecision(selectedApp, 'approved', 'Verification completed and approved by Admin')}
                      className="py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Completed (Approve)</span>
                    </button>
                  )}
                  {!['declined', 'rejected'].includes(String(selectedApp.status || '').toLowerCase()) && (
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => { setDeclineError(''); setDeclineReason(''); setDeclineModalOpen(true); }}
                      className="py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-black flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Decline</span>
                    </button>
                  )}
                </div>
              </div>

              {Array.isArray(selectedApp.verificationHistory) && selectedApp.verificationHistory.length > 0 && (
                <div className="pt-2 border-t space-y-1.5">
                  <span className="font-black block">Verification History</span>
                  <div className="max-h-32 overflow-y-auto space-y-1">
                    {selectedApp.verificationHistory.map((h, idx) => (
                      <div key={idx} className="text-[10px] border-l-2 border-[#FFD000] pl-2">
                        <span className="font-bold text-gray-900 block">{h.action} ({h.actor})</span>
                        {h.remarks && <span className="text-gray-600 block">{h.remarks}</span>}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Approve Confirmation Modal */}
      {approveConfirmApp && (
        <div className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-5 space-y-3 text-xs">
            <h3 className="font-black text-sm text-gray-900">Approve {approveConfirmApp.name}</h3>
            <p className="text-gray-600">
              Approve <strong>{approveConfirmApp.name}</strong> ({approveConfirmApp.applicationId}) and activate their account?
            </p>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setApproveConfirmApp(null)}
                className="py-2.5 rounded-xl bg-gray-100 font-bold text-gray-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={() => {
                  const target = approveConfirmApp;
                  setApproveConfirmApp(null);
                  handleDecision(target, 'approved', '', true);
                }}
                className="py-2.5 rounded-xl bg-emerald-600 text-white font-black"
              >
                Confirm Approve
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mandatory Decline Reason Modal */}
      {declineModalOpen && selectedApp && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-5 space-y-3 text-xs">
            <h3 className="font-black text-sm text-gray-900">Decline {selectedApp.name}</h3>
            <p className="text-gray-600">Provide a mandatory rejection reason (visible to the applicant):</p>
            <textarea
              rows={3}
              value={declineReason}
              onChange={(e) => setDeclineReason(e.target.value)}
              placeholder="e.g. Blurry Driving Licence / Invalid FSSAI number"
              className="w-full p-2.5 rounded-xl border border-gray-200 font-semibold"
            />
            {declineError && <p className="text-red-600 font-bold">{declineError}</p>}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDeclineModalOpen(false)}
                className="py-2.5 rounded-xl bg-gray-100 font-bold text-gray-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={() => {
                  if (!declineReason.trim()) {
                    setDeclineError('Rejection reason is mandatory.');
                    return;
                  }
                  handleDecision(selectedApp, 'declined', declineReason.trim());
                }}
                className="py-2.5 rounded-xl bg-red-600 text-white font-black"
              >
                Confirm Decline
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminApprovalsModule;
