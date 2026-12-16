import React, { useState } from 'react';
import { ShieldCheck, Eye, X, FileText, Upload, ExternalLink } from 'lucide-react';
import { uploadMediaToS3 } from '../../services/api';

const DOC_META = {
  fssai: { title: 'FSSAI Food License', sub: 'Food Safety & Standards Registration' },
  fssaiCertificate: { title: 'FSSAI Food License', sub: 'Uploaded FSSAI Certificate' },
  gst: { title: 'GSTIN Registration', sub: 'Tax & Invoicing Compliance' },
  gstCertificate: { title: 'GSTIN Registration', sub: 'Uploaded GST Certificate' },
  pan: { title: 'PAN Card', sub: 'Tax & Payout KYC' },
  panCard: { title: 'PAN Card', sub: 'Uploaded PAN Card' },
  ownerIdProof: { title: 'Owner ID Proof', sub: 'Government Identity Verification' },
  ownerPhoto: { title: 'Owner Profile Photo', sub: 'Partner Identity Photo' },
  restaurantPhoto: { title: 'Restaurant / Store Photo', sub: 'Storefront Verification' },
  drivingLicense: { title: 'Driving License', sub: 'Valid Commercial / Personal DL' },
  license: { title: 'Driving License', sub: 'Valid Driving Licence' },
  rc: { title: 'Vehicle RC', sub: 'Registration Certificate' },
  vehicleRc: { title: 'Vehicle RC', sub: 'Registration Certificate' },
  idProof: { title: 'Aadhaar / ID Proof', sub: 'Government Identity Verification' },
  aadhaar: { title: 'Aadhaar Card', sub: 'Government Identity Verification' },
  insurance: { title: 'Vehicle Insurance', sub: 'Active Vehicle Insurance Policy' },
  selfie: { title: 'Partner Photo / Selfie', sub: 'Profile Identity Verification' },
  photo: { title: 'Partner Photo', sub: 'Profile Identity Verification' }
};

const isViewableUrl = (val) =>
  typeof val === 'string' && /^(https?:\/\/|data:|\/uploads\/|\/images\/)/i.test(val.trim());

const extractDocUrl = (val) => {
  if (!val) return '';
  if (typeof val === 'string') return isViewableUrl(val) ? val.trim() : '';
  if (typeof val === 'object') {
    const candidate = val.url || val.fileUrl || val.dataUrl || val.path || '';
    return isViewableUrl(candidate) ? candidate.trim() : '';
  }
  return '';
};

const formatKeyTitle = (key) =>
  DOC_META[key]?.title ||
  String(key || 'Document')
    .replace(/([A-Z])/g, ' $1')
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();

export const PartnerDocumentsSection = ({
  title = 'Documents & KYC',
  subtitle = 'Compliance & verification records',
  partnerStatus = 'approved',
  documents = {},
  fallbackDocs = [],
  uploadFolder = 'partner-docs',
  onSaveDocuments,
  onRequestSupport,
  showToast
}) => {
  const [viewingDoc, setViewingDoc] = useState(null);
  const [uploading, setUploading] = useState(false);

  const docsObj = documents && typeof documents === 'object' ? documents : {};
  const uploadedMap =
    docsObj.uploadedDocuments && typeof docsObj.uploadedDocuments === 'object'
      ? docsObj.uploadedDocuments
      : {};

  const combinedItems = [];
  const seenKeys = new Set();

  const normKey = (k) => String(k || '').toLowerCase().replace(/[^a-z0-9]/g, '');

  // 1. Uploaded files (from onboarding or profile uploads)
  Object.entries(uploadedMap).forEach(([key, val]) => {
    const url = extractDocUrl(val);
    const nameHint = typeof val === 'object' ? val.name || val.fileName : '';
    const nk = normKey(key);
    const matchingTopEntry = Object.entries(docsObj).find(
      ([tk, tv]) => tk !== 'uploadedDocuments' && typeof tv === 'string' && !isViewableUrl(tv) && (normKey(tk) === nk || nk.includes(normKey(tk)))
    );
    const relatedNumber = matchingTopEntry ? matchingTopEntry[1] : '';
    combinedItems.push({
      key,
      title: formatKeyTitle(key),
      sub: relatedNumber
        ? `Ref: ${relatedNumber}`
        : nameHint || DOC_META[key]?.sub || 'Uploaded Document',
      url,
      docNumber: relatedNumber,
      status: partnerStatus === 'approved' ? 'Verified' : 'Submitted'
    });
    seenKeys.add(nk);
  });

  // 2. Top-level document keys (numbers or direct URLs)
  Object.entries(docsObj).forEach(([key, val]) => {
    if (key === 'uploadedDocuments' || !val) return;
    const nk = normKey(key);
    const alreadyCovered = Array.from(seenKeys).some(
      (k) => k === nk || k.includes(nk) || nk.includes(k)
    );
    if (alreadyCovered) return;
    const url = extractDocUrl(val);
    const refText = typeof val === 'string' && !url ? val : '';
    if (refText === 'N/A') return;
    combinedItems.push({
      key,
      title: formatKeyTitle(key),
      sub: refText ? `Ref: ${refText}` : DOC_META[key]?.sub || 'Submitted Record',
      url,
      docNumber: refText,
      status: refText === 'Pending' ? 'Pending' : partnerStatus === 'approved' ? 'Verified' : 'Submitted'
    });
    seenKeys.add(nk);
  });

  const docList = combinedItems.length > 0 ? combinedItems : fallbackDocs;

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const uploadRes = await uploadMediaToS3(file, uploadFolder);
      let docUrl =
        typeof uploadRes === 'string'
          ? uploadRes
          : uploadRes?.success
            ? uploadRes.url || uploadRes.data?.url || uploadRes.fileUrl || ''
            : '';
      if (!isViewableUrl(docUrl)) {
        docUrl = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => resolve('');
          reader.readAsDataURL(file);
        });
      }
      if (!docUrl) {
        showToast?.('Failed to read selected file');
        return;
      }
      const cleanKey = file.name.replace(/\.[^.]+$/, '').slice(0, 40) || `doc_${Date.now()}`;
      const nextDocs = {
        ...docsObj,
        uploadedDocuments: {
          ...uploadedMap,
          [cleanKey]: { url: docUrl, name: file.name, uploadedAt: new Date().toISOString() }
        }
      };
      await onSaveDocuments?.(nextDocs);
      showToast?.('Document uploaded!');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const isPdfUrl = (u) => /\.pdf($|\?)/i.test(u) || /^data:application\/pdf/i.test(u);

  return (
    <div className="space-y-3 text-xs">
      <div className="flex items-center justify-between border-b border-gray-100 pb-3">
        <div>
          <h2 className="font-black text-sm text-gray-900">{title}</h2>
          <p className="text-[11px] text-gray-500">{subtitle}</p>
        </div>
        <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-black shrink-0">
          ✓ Verified Partner
        </span>
      </div>

      <div className="space-y-2">
        {docList.map((doc) => (
          <div
            key={doc.key || doc.title}
            className="p-3 rounded-xl bg-gray-50 border border-gray-200 flex items-center justify-between gap-2"
          >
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
              <button
                type="button"
                onClick={() => setViewingDoc(doc)}
                className="px-2.5 py-1 rounded-lg bg-white border border-gray-200 hover:border-[#FFD000] text-gray-800 text-[10px] font-black inline-flex items-center gap-1 cursor-pointer transition active:scale-95"
              >
                <Eye className="w-3 h-3" />
                <span>View</span>
              </button>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                  doc.status === 'Pending'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-emerald-100 text-emerald-700'
                }`}
              >
                {doc.status === 'Pending' ? doc.status : `✓ ${doc.status}`}
              </span>
            </div>
          </div>
        ))}
      </div>

      {onSaveDocuments && (
        <label className="flex items-center justify-center gap-2 p-3 rounded-xl border border-dashed border-gray-300 cursor-pointer font-bold bg-gray-50 hover:border-[#FFD000] transition">
          <Upload className="w-4 h-4 text-gray-700" />
          <span>{uploading ? 'Uploading...' : 'Upload / Update Document'}</span>
          <input
            type="file"
            accept="image/*,.pdf"
            className="hidden"
            disabled={uploading}
            onChange={handleFileUpload}
          />
        </label>
      )}

      {onRequestSupport && (
        <button
          type="button"
          onClick={onRequestSupport}
          className="w-full py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 font-black text-xs cursor-pointer"
        >
          Request Document Update via Support
        </button>
      )}

      {/* In-App Document Preview Modal */}
      {viewingDoc && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setViewingDoc(null)}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-md overflow-hidden shadow-2xl border border-gray-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-[#10151F] text-white flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-black text-sm truncate">{viewingDoc.title}</h3>
                <p className="text-[10px] text-gray-400 truncate">{viewingDoc.sub}</p>
              </div>
              <button
                type="button"
                onClick={() => setViewingDoc(null)}
                className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer shrink-0"
                aria-label="Close document preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              {viewingDoc.url ? (
                isPdfUrl(viewingDoc.url) ? (
                  <iframe
                    src={viewingDoc.url}
                    title={viewingDoc.title}
                    className="w-full h-72 rounded-xl border border-gray-200 bg-gray-50"
                  />
                ) : (
                  <div className="rounded-xl border border-gray-200 bg-gray-50 overflow-hidden flex items-center justify-center max-h-80">
                    <img
                      src={viewingDoc.url}
                      alt={viewingDoc.title}
                      className="w-full max-h-80 object-contain"
                    />
                  </div>
                )
              ) : (
                <div className="p-5 rounded-xl bg-gray-50 border border-gray-200 text-center space-y-2">
                  <FileText className="w-8 h-8 text-gray-400 mx-auto" />
                  <p className="font-black text-xs text-gray-800">
                    {viewingDoc.docNumber
                      ? `Document Reference: ${viewingDoc.docNumber}`
                      : 'Verified on Partner Record'}
                  </p>
                  <p className="text-[11px] text-gray-500">
                    No image file attached yet. You can upload a copy using &ldquo;Upload / Update Document&rdquo;.
                  </p>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-black">
                  Status: {viewingDoc.status}
                </span>
                <div className="flex items-center gap-2">
                  {viewingDoc.url && /^https?:|^\/uploads\//i.test(viewingDoc.url) && (
                    <a
                      href={viewingDoc.url}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 text-[11px] font-bold inline-flex items-center gap-1"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Open</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => setViewingDoc(null)}
                    className="px-4 py-1.5 rounded-xl bg-[#10151F] text-[#FFD000] text-[11px] font-black cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PartnerDocumentsSection;
