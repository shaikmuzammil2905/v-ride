import React, { useRef, useState } from 'react';
import { Upload, CheckCircle2, FileText, RefreshCw, Trash2, AlertCircle } from 'lucide-react';
import { strictApiRequest } from '../../services/api';

const ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'application/pdf'];
const MAX_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

const uploadViaPresignedUrl = (uploadUrl, file, onProgress) =>
  new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl, true);
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        const pct = Math.min(99, Math.round((event.loaded / event.total) * 100));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100);
        resolve(true);
      } else {
        reject(new Error('Upload failed'));
      }
    };

    xhr.onerror = () => reject(new Error('Network upload error'));
    xhr.ontimeout = () => reject(new Error('Upload timed out'));
    xhr.timeout = 60000;
    xhr.send(file);
  });

export const DocumentUploadField = ({
  label,
  required = false,
  applicationType,
  applicationId,
  category,
  accept = 'image/*,application/pdf',
  multiple = false,
  value,
  onChange
}) => {
  const inputRef = useRef(null);
  const [status, setStatus] = useState('idle'); // 'idle' | 'uploading' | 'error'
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [lastFailedFile, setLastFailedFile] = useState(null);

  const items = multiple ? (Array.isArray(value) ? value : []) : value ? [value] : [];

  const uploadSingleFile = async (file) => {
    if (!file) return null;
    if (!ALLOWED_TYPES.includes(file.type.toLowerCase())) {
      setStatus('error');
      setErrorMsg('Please select a JPG, PNG, WEBP image or PDF document.');
      return null;
    }
    if (file.size <= 0 || file.size > MAX_SIZE_BYTES) {
      setStatus('error');
      setErrorMsg('File size must be under 10 MB.');
      return null;
    }

    setErrorMsg('');
    setLastFailedFile(file);
    setStatus('uploading');
    setProgress(5);

    try {
      const presignRes = await strictApiRequest('/documents/presign', {
        method: 'POST',
        body: JSON.stringify({
          applicationType,
          applicationId,
          category,
          fileName: file.name,
          mimeType: file.type,
          fileSize: file.size
        })
      });

      if (!presignRes?.success || !presignRes.uploadUrl || !presignRes.s3Key) {
        throw new Error(presignRes?.message || 'Unable to upload this document.');
      }

      try {
        await uploadViaPresignedUrl(presignRes.uploadUrl, file, setProgress);

        const completeRes = await strictApiRequest('/documents/complete', {
          method: 'POST',
          body: JSON.stringify({
            applicationId,
            applicationType,
            category,
            originalFilename: file.name,
            s3Key: presignRes.s3Key,
            mimeType: file.type,
            fileSize: file.size
          })
        });

        if (!completeRes?.success || !completeRes.document) {
          throw new Error('Verification failed');
        }

        const docObj = {
          ...completeRes.document,
          localPreviewUrl: file.type.startsWith('image/') ? URL.createObjectURL(file) : ''
        };
        setStatus('idle');
        setProgress(0);
        setLastFailedFile(null);
        return docObj;
      } catch {
        // Fallback to server-side S3 relay if browser direct PUT is blocked by S3 bucket CORS
        setProgress(50);
        const fd = new FormData();
        fd.append('file', file);
        fd.append('applicationType', applicationType);
        fd.append('applicationId', applicationId);
        fd.append('category', category);
        const relayRes = await strictApiRequest('/documents/upload-relay', {
          method: 'POST',
          body: fd,
          timeout: 25000
        });
        if (!relayRes?.success || !relayRes.document) {
          throw new Error('Relay upload failed');
        }
        const docObj = {
          ...relayRes.document,
          localPreviewUrl: file.type.startsWith('image/') ? URL.createObjectURL(file) : ''
        };
        setStatus('idle');
        setProgress(0);
        setLastFailedFile(null);
        return docObj;
      }
    } catch {
      setStatus('error');
      setProgress(0);
      setErrorMsg('Unable to upload this document. Please try again.');
      return null;
    }
  };

  const handleFileChange = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    if (multiple) {
      const uploaded = [];
      for (const f of files) {
        const res = await uploadSingleFile(f);
        if (res) uploaded.push(res);
      }
      if (uploaded.length > 0) {
        onChange([...items, ...uploaded]);
      }
    } else {
      const res = await uploadSingleFile(files[0]);
      if (res) {
        onChange(res);
      }
    }
  };

  const handleRemove = async (docToRemove) => {
    if (docToRemove?.id) {
      strictApiRequest(`/documents/${docToRemove.id}`, { method: 'DELETE' }).catch(() => {});
    }
    if (multiple) {
      onChange(items.filter((x) => x.s3Key !== docToRemove.s3Key));
    } else {
      onChange(null);
    }
  };

  return (
    <div className="p-2.5 rounded-xl bg-white border border-gray-200 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold text-gray-800">
          {label} {required && <span className="text-red-500">*</span>}
        </span>

        {status === 'uploading' ? (
          <span className="text-[10px] font-black text-amber-700">Uploading {progress}%</span>
        ) : items.length > 0 ? (
          <span className="text-[10px] font-black text-emerald-700 inline-flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" /> Uploaded ✓
          </span>
        ) : (
          <span className="text-[10px] font-semibold text-gray-400">Pending</span>
        )}
      </div>

      {/* Progress Bar */}
      {status === 'uploading' && (
        <div className="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden">
          <div
            className="h-full bg-[#FFD000] transition-all duration-200"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}

      {/* Uploaded Items List */}
      {items.length > 0 && (
        <div className="space-y-1.5">
          {items.map((doc) => (
            <div
              key={doc.s3Key || doc.id}
              className="flex items-center justify-between gap-2 p-2 rounded-lg bg-emerald-50/60 border border-emerald-200"
            >
              <div className="flex items-center gap-2 min-w-0">
                {doc.localPreviewUrl ? (
                  <img
                    src={doc.localPreviewUrl}
                    alt={doc.originalFilename}
                    className="w-8 h-8 rounded object-cover border border-emerald-200 shrink-0"
                  />
                ) : (
                  <FileText className="w-5 h-5 text-emerald-700 shrink-0" />
                )}
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-gray-900 truncate">{doc.originalFilename}</p>
                  <p className="text-[9px] text-gray-500">
                    {doc.fileSize ? `${Math.max(1, Math.round(doc.fileSize / 1024))} KB` : 'Ready'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {!multiple && (
                  <button
                    type="button"
                    onClick={() => inputRef.current?.click()}
                    className="px-2 py-1 rounded-md bg-white border border-gray-200 text-[10px] font-bold text-gray-700 hover:bg-gray-50"
                  >
                    Replace
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleRemove(doc)}
                  className="p-1 rounded-md text-red-600 hover:bg-red-50"
                  title="Remove document"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Upload / Add More Button */}
      {(multiple || items.length === 0) && status !== 'uploading' && (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="w-full py-2 px-3 rounded-lg border border-dashed border-gray-300 hover:border-[#FFD000] hover:bg-yellow-50/40 text-[11px] font-semibold text-gray-600 flex items-center justify-between transition"
        >
          <span>{multiple && items.length > 0 ? 'Add another photo' : `Select ${label}`}</span>
          <Upload className="w-3.5 h-3.5 text-gray-500" />
        </button>
      )}

      {/* Error + Retry */}
      {status === 'error' && errorMsg && (
        <div className="p-2 rounded-lg bg-red-50 border border-red-200 flex items-center justify-between gap-2 text-[10px] text-red-700 font-bold">
          <span className="flex items-center gap-1">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            {errorMsg}
          </span>
          {lastFailedFile && (
            <button
              type="button"
              onClick={async () => {
                const res = await uploadSingleFile(lastFailedFile);
                if (res) onChange(multiple ? [...items, res] : res);
              }}
              className="px-2 py-1 rounded bg-red-600 text-white font-black inline-flex items-center gap-1 shrink-0"
            >
              <RefreshCw className="w-3 h-3" /> Retry
            </button>
          )}
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        className="hidden"
        onChange={handleFileChange}
      />
    </div>
  );
};

export default DocumentUploadField;
