import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { query } from '../config/db.js';
import { getJwtSecret } from './authSystemController.js';
import { readS3Store, writeS3Store } from '../config/s3Store.js';
import {
  createPresignedPutUrl,
  createPresignedGetUrl,
  headS3Object,
  deleteS3Object,
  uploadBufferToS3
} from '../config/aws.js';

const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'application/pdf'
];
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_CATEGORIES = new Set([
  'owner-profile',
  'restaurant-logo',
  'restaurant-photos',
  'gst-document',
  'business-verification',
  'identity-document',
  'bank-proof',
  'profile-photo',
  'driving-licence',
  'vehicle-rc',
  'insurance',
  'vehicle-photo',
  'other-document'
]);

const sanitizeSegment = (val, fallback = 'item') =>
  String(val || fallback)
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 80) || fallback;

export const documentUploadController = {
  // POST /api/documents/presign
  presignUpload: async (req, res) => {
    const errorId = 'ERR_' + uuidv4().slice(0, 8).toUpperCase();
    try {
      const { applicationType, applicationId, category, fileName, mimeType, fileSize } = req.body || {};

      if (!['partner', 'restaurant', 'rider'].includes(applicationType)) {
        return res.status(400).json({ success: false, message: 'Invalid application type.' });
      }
      const cleanCategory = sanitizeSegment(category, '');
      if (!ALLOWED_CATEGORIES.has(cleanCategory)) {
        return res.status(400).json({ success: false, message: 'Invalid document category.' });
      }
      if (!mimeType || !ALLOWED_MIME_TYPES.includes(String(mimeType).toLowerCase())) {
        return res.status(400).json({
          success: false,
          message: 'Unsupported file format. Please upload JPG, PNG, WEBP, or PDF.'
        });
      }
      const sizeNum = Number(fileSize || 0);
      if (sizeNum <= 0 || sizeNum > MAX_FILE_SIZE_BYTES) {
        return res.status(400).json({
          success: false,
          message: 'File size must be between 1 byte and 10 MB.'
        });
      }

      const appFolder = applicationType === 'rider' ? 'rider-applications' : 'partner-applications';
      const cleanAppId = sanitizeSegment(applicationId, 'draft_' + uuidv4().slice(0, 8));
      const cleanFile = sanitizeSegment(fileName, 'document');
      const uniquePrefix = uuidv4().slice(0, 8);
      const s3Key = `v-ride/${appFolder}/${cleanAppId}/${cleanCategory}/${uniquePrefix}-${cleanFile}`;

      const presigned = await createPresignedPutUrl(s3Key, mimeType, 300);

      return res.json({
        success: true,
        uploadUrl: presigned.uploadUrl,
        s3Key: presigned.key,
        expiresIn: presigned.expiresIn
      });
    } catch (err) {
      console.error(`[${errorId}]`, {
        endpoint: '/api/documents/presign',
        operation: 'presign_upload',
        category: 'storage_presign',
        status: 500,
        detail: err.message
      });
      return res.status(500).json({
        success: false,
        errorId,
        message: 'Unable to prepare document upload. Please try again.'
      });
    }
  },

  // POST /api/documents/complete
  completeUpload: async (req, res) => {
    const errorId = 'ERR_' + uuidv4().slice(0, 8).toUpperCase();
    try {
      const {
        applicationId,
        applicationType,
        category,
        originalFilename,
        s3Key,
        mimeType,
        fileSize,
        userId = null
      } = req.body || {};

      if (!applicationId || !s3Key || !category || !originalFilename) {
        return res.status(400).json({ success: false, message: 'Missing document details.' });
      }
      if (!String(s3Key).startsWith('v-ride/')) {
        return res.status(400).json({ success: false, message: 'Invalid document reference.' });
      }

      // Verify object actually exists in S3
      const head = await headS3Object(s3Key);
      if (!head?.exists) {
        return res.status(400).json({
          success: false,
          message: 'Unable to verify uploaded document. Please try again.'
        });
      }

      const docId = 'doc_' + uuidv4().slice(0, 10);
      const cleanAppType = applicationType === 'rider' ? 'rider' : 'restaurant';
      const cleanMime = mimeType || head.contentType || 'application/octet-stream';
      const cleanSize = Number(fileSize || head.contentLength || 0);
      const history = [
        {
          status: 'pending',
          action: 'Document Uploaded',
          timestamp: new Date().toISOString()
        }
      ];

      let docRow = null;
      if (req.dbReady) {
        try {
          const { rows } = await query(
            `INSERT INTO application_documents
              (id, application_id, user_id, application_type, document_category, original_filename, s3_key, mime_type, file_size, upload_status, verification_status, verification_history)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'uploaded','pending',$10::jsonb)
             ON CONFLICT (s3_key) DO UPDATE SET
               original_filename = EXCLUDED.original_filename,
               file_size = EXCLUDED.file_size,
               updated_at = NOW()
             RETURNING *`,
            [docId, applicationId, userId, cleanAppType, category, originalFilename, s3Key, cleanMime, cleanSize, JSON.stringify(history)]
          );
          docRow = rows[0];
        } catch (dbErr) {
          console.warn(`[${errorId}] DB metadata save skipped:`, dbErr.message);
        }
      } else {
        try {
          const store = await readS3Store();
          store.applicationDocuments = store.applicationDocuments.filter((d) => d.s3Key !== s3Key);
          store.applicationDocuments.push({
            id: docId,
            applicationId,
            userId,
            applicationType: cleanAppType,
            category,
            originalFilename,
            s3Key,
            mimeType: cleanMime,
            fileSize: cleanSize,
            uploadStatus: 'uploaded',
            verificationStatus: 'pending',
            adminRemarks: '',
            verificationHistory: history,
            createdAt: new Date().toISOString()
          });
          await writeS3Store(store);
        } catch (s3Err) {
          console.warn(`[${errorId}] S3 store doc save warning:`, s3Err.message);
        }
      }

      return res.json({
        success: true,
        message: 'Document uploaded successfully.',
        document: {
          id: docRow?.id || docId,
          applicationId: docRow?.application_id || applicationId,
          applicationType: docRow?.application_type || cleanAppType,
          category: docRow?.document_category || category,
          originalFilename: docRow?.original_filename || originalFilename,
          s3Key: docRow?.s3_key || s3Key,
          mimeType: docRow?.mime_type || cleanMime,
          fileSize: docRow?.file_size || cleanSize,
          uploadStatus: 'uploaded',
          verificationStatus: docRow?.verification_status || 'pending',
          createdAt: docRow?.created_at || new Date().toISOString()
        }
      });
    } catch (err) {
      console.error(`[${errorId}]`, {
        endpoint: '/api/documents/complete',
        operation: 'complete_upload',
        category: 'upload_verification',
        status: 500,
        detail: err.message
      });
      return res.status(500).json({
        success: false,
        errorId,
        message: 'Unable to upload this document. Please try again.'
      });
    }
  },

  // POST /api/documents/upload-relay (Server-side S3 upload fallback when browser S3 CORS is blocked)
  uploadRelay: async (req, res) => {
    const errorId = 'ERR_' + uuidv4().slice(0, 8).toUpperCase();
    try {
      if (!req.file) {
        return res.status(400).json({ success: false, message: 'Please select a document to upload.' });
      }
      const { applicationType = 'restaurant', applicationId, category = 'other-document' } = req.body || {};
      const mime = String(req.file.mimetype || 'application/octet-stream').toLowerCase();
      if (!ALLOWED_MIME_TYPES.includes(mime)) {
        return res.status(400).json({ success: false, message: 'Unsupported file format. Please upload JPG, PNG, WEBP, or PDF.' });
      }
      const cleanCategory = sanitizeSegment(category, 'other-document');
      const appFolder = applicationType === 'rider' ? 'rider-applications' : 'partner-applications';
      const cleanAppId = sanitizeSegment(applicationId, 'draft_' + uuidv4().slice(0, 8));
      const folder = `v-ride/${appFolder}/${cleanAppId}/${cleanCategory}`;

      const uploaded = await uploadBufferToS3({
        buffer: req.file.buffer,
        originalName: req.file.originalname,
        mimeType: mime,
        folder
      });

      const docId = 'doc_' + uuidv4().slice(0, 10);
      const cleanAppType = applicationType === 'rider' ? 'rider' : 'restaurant';
      const history = [{ status: 'pending', action: 'Document Uploaded', timestamp: new Date().toISOString() }];

      if (req.dbReady) {
        try {
          await query(
            `INSERT INTO application_documents
              (id, application_id, application_type, document_category, original_filename, s3_key, mime_type, file_size, upload_status, verification_status, verification_history)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'uploaded','pending',$9::jsonb)
             ON CONFLICT (s3_key) DO NOTHING`,
            [docId, cleanAppId, cleanAppType, cleanCategory, req.file.originalname, uploaded.key, mime, req.file.size, JSON.stringify(history)]
          );
        } catch (dbErr) {
          console.warn(`[${errorId}] DB metadata save skipped:`, dbErr.message);
        }
      } else {
        try {
          const store = await readS3Store();
          store.applicationDocuments = store.applicationDocuments.filter((d) => d.s3Key !== uploaded.key);
          store.applicationDocuments.push({
            id: docId,
            applicationId: cleanAppId,
            applicationType: cleanAppType,
            category: cleanCategory,
            originalFilename: req.file.originalname,
            s3Key: uploaded.key,
            mimeType: mime,
            fileSize: req.file.size,
            uploadStatus: 'uploaded',
            verificationStatus: 'pending',
            adminRemarks: '',
            verificationHistory: history,
            createdAt: new Date().toISOString()
          });
          await writeS3Store(store);
        } catch (s3Err) {
          console.warn(`[${errorId}] S3 store relay doc save warning:`, s3Err.message);
        }
      }

      return res.json({
        success: true,
        message: 'Document uploaded successfully.',
        document: {
          id: docId,
          applicationId: cleanAppId,
          applicationType: cleanAppType,
          category: cleanCategory,
          originalFilename: req.file.originalname,
          s3Key: uploaded.key,
          mimeType: mime,
          fileSize: req.file.size,
          uploadStatus: 'uploaded',
          verificationStatus: 'pending',
          createdAt: new Date().toISOString()
        }
      });
    } catch (err) {
      console.error(`[${errorId}]`, {
        endpoint: '/api/documents/upload-relay',
        operation: 'relay_upload',
        category: 'storage_upload',
        status: 500,
        detail: err.message
      });
      return res.status(500).json({
        success: false,
        errorId,
        message: 'Unable to upload this document. Please try again.'
      });
    }
  },

  // DELETE /api/documents/:docId
  removeDocument: async (req, res) => {
    try {
      const { docId } = req.params;
      if (!req.dbReady) {
        const store = await readS3Store();
        const doc = store.applicationDocuments.find((d) => d.id === docId);
        if (!doc) return res.status(404).json({ success: false, message: 'Document not found.' });
        const submitted = store.onboardingApplications.some(
          (a) => a.applicationId === doc.applicationId || a.id === doc.applicationId
        );
        if (submitted && !req.headers.authorization) {
          return res.status(401).json({ success: false, message: 'Authentication required to delete submitted documents.' });
        }
        try { await deleteS3Object(doc.s3Key); } catch {}
        store.applicationDocuments = store.applicationDocuments.filter((d) => d.id !== docId);
        await writeS3Store(store);
        return res.json({ success: true, id: docId });
      }

      const { rows } = await query('SELECT * FROM application_documents WHERE id = $1 LIMIT 1', [docId]);
      const doc = rows[0];
      if (!doc) return res.status(404).json({ success: false, message: 'Document not found.' });

      const isDraft = String(doc.application_id || '').startsWith('draft_') || String(doc.application_id || '').startsWith('APP_');
      const { rows: appRows } = await query(
        'SELECT id FROM onboarding_applications WHERE id = $1 OR target_id = $1 LIMIT 1',
        [doc.application_id]
      );
      const isSubmitted = appRows.length > 0;
      if ((isSubmitted || !isDraft)) {
        const header = req.headers.authorization || '';
        const token = header.startsWith('Bearer ') ? header.slice(7).trim() : null;
        if (!token) {
          return res.status(401).json({ success: false, message: 'Authentication required to delete submitted documents.' });
        }
        try {
          const decoded = jwt.verify(token, getJwtSecret());
          if (!['admin', 'super_admin'].includes(decoded.role)) {
            return res.status(403).json({ success: false, message: 'Only administrators may delete submitted documents.' });
          }
        } catch {
          return res.status(401).json({ success: false, message: 'Invalid or expired authentication token.' });
        }
      }

      try {
        await deleteS3Object(doc.s3_key);
      } catch {
        // continue DB cleanup
      }
      await query('DELETE FROM application_documents WHERE id = $1', [docId]);
      return res.json({ success: true, id: docId });
    } catch (err) {
      return res.status(500).json({ success: false, message: 'Unable to remove document.' });
    }
  },

  // GET /api/admin/applications/:appId/documents
  listApplicationDocumentsForAdmin: async (req, res) => {
    try {
      const { appId } = req.params;
      let rawDocs = [];

      if (req.dbReady) {
        const { rows } = await query(
          `SELECT * FROM application_documents
           WHERE application_id = $1
              OR application_id IN (SELECT id FROM onboarding_applications WHERE target_id = $1)
           ORDER BY created_at ASC`,
          [appId]
        );
        rawDocs = rows.map((d) => ({
          id: d.id,
          applicationId: d.application_id,
          applicationType: d.application_type,
          category: d.document_category,
          originalFilename: d.original_filename,
          s3Key: d.s3_key,
          mimeType: d.mime_type,
          fileSize: d.file_size,
          uploadStatus: d.upload_status,
          verificationStatus: d.verification_status,
          adminRemarks: d.admin_remarks || '',
          verifiedBy: d.verified_by || '',
          verifiedAt: d.verified_at,
          verificationHistory: d.verification_history || [],
          createdAt: d.created_at
        }));
      } else {
        const store = await readS3Store();
        const linkedApp = store.onboardingApplications.find((a) => a.id === appId || a.targetId === appId || a.applicationId === appId);
        const matchIds = new Set([appId, linkedApp?.applicationId, linkedApp?.id].filter(Boolean));
        rawDocs = store.applicationDocuments.filter((d) => matchIds.has(d.applicationId));
      }

      const documents = await Promise.all(
        rawDocs.map(async (d) => {
          let viewUrl = '';
          let downloadUrl = '';
          try {
            viewUrl = await createPresignedGetUrl(d.s3Key, 300);
            downloadUrl = await createPresignedGetUrl(d.s3Key, 300, d.originalFilename);
          } catch {
            // ignore signing error per item
          }
          return { ...d, viewUrl, downloadUrl };
        })
      );

      return res.json({ success: true, data: documents });
    } catch (err) {
      console.error('Admin list documents error:', err.message);
      return res.status(500).json({ success: false, message: 'Unable to load application documents.' });
    }
  },

  // GET /api/admin/documents/:docId/url
  getAdminDocumentUrl: async (req, res) => {
    try {
      const { rows } = await query('SELECT * FROM application_documents WHERE id = $1 LIMIT 1', [req.params.docId]);
      const doc = rows[0];
      if (!doc) return res.status(404).json({ success: false, message: 'Document not found.' });

      const viewUrl = await createPresignedGetUrl(doc.s3_key, 300);
      const downloadUrl = await createPresignedGetUrl(doc.s3_key, 300, doc.original_filename);
      return res.json({ success: true, viewUrl, downloadUrl });
    } catch (err) {
      return res.status(500).json({ success: false, message: 'Unable to generate document access link.' });
    }
  },

  // PUT /api/admin/documents/:docId/verify
  verifyDocument: async (req, res) => {
    try {
      const { docId } = req.params;
      const { status, remarks = '' } = req.body || {};
      if (!['verified', 'rejected', 'pending'].includes(status)) {
        return res.status(400).json({ success: false, message: 'Invalid verification status.' });
      }
      if (status === 'rejected' && !String(remarks).trim()) {
        return res.status(400).json({ success: false, message: 'A reason is required when rejecting a document.' });
      }

      const adminName = req.authUser?.name || 'Admin';

      if (!req.dbReady) {
        const store = await readS3Store();
        const idx = store.applicationDocuments.findIndex((d) => d.id === docId);
        if (idx === -1) return res.status(404).json({ success: false, message: 'Document not found.' });
        const prevHist = Array.isArray(store.applicationDocuments[idx].verificationHistory)
          ? store.applicationDocuments[idx].verificationHistory
          : [];
        const nextHist = [
          {
            status,
            action: status === 'verified' ? 'Document Verified' : status === 'rejected' ? 'Document Rejected' : 'Reset to Pending',
            actor: adminName,
            remarks: String(remarks).trim(),
            timestamp: new Date().toISOString()
          },
          ...prevHist
        ];
        store.applicationDocuments[idx] = {
          ...store.applicationDocuments[idx],
          verificationStatus: status,
          adminRemarks: String(remarks).trim(),
          verifiedBy: adminName,
          verifiedAt: new Date().toISOString(),
          verificationHistory: nextHist
        };
        await writeS3Store(store);
        return res.json({ success: true, data: store.applicationDocuments[idx] });
      }

      const { rows: existingRows } = await query('SELECT * FROM application_documents WHERE id = $1 LIMIT 1', [docId]);
      const existing = existingRows[0];
      if (!existing) return res.status(404).json({ success: false, message: 'Document not found.' });

      const prevHist = Array.isArray(existing.verification_history) ? existing.verification_history : [];
      const nextHist = [
        {
          status,
          action: status === 'verified' ? 'Document Verified' : status === 'rejected' ? 'Document Rejected' : 'Reset to Pending',
          actor: adminName,
          remarks: String(remarks).trim(),
          timestamp: new Date().toISOString()
        },
        ...prevHist
      ];

      const { rows } = await query(
        `UPDATE application_documents
         SET verification_status = $1,
             admin_remarks = $2,
             verified_by = $3,
             verified_at = NOW(),
             verification_history = $4::jsonb,
             updated_at = NOW()
         WHERE id = $5
         RETURNING *`,
        [status, String(remarks).trim(), adminName, JSON.stringify(nextHist), docId]
      );

      await query(
        `INSERT INTO audit_logs (id, admin_name, action, module, related_record)
         VALUES ($1,$2,$3,'Document Verification',$4)`,
        ['aud_' + uuidv4().slice(0, 8), adminName, `${status.toUpperCase()} ${existing.document_category}`, existing.application_id]
      );

      return res.json({ success: true, data: rows[0] });
    } catch (err) {
      return res.status(500).json({ success: false, message: 'Failed to update document verification status.' });
    }
  }
};
