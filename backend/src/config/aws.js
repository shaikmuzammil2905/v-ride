import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  DeleteObjectCommand,
  PutBucketCorsCommand
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import dotenv from 'dotenv';

dotenv.config();

const getAwsConfig = () => ({
  region: process.env.AWS_REGION || 'ap-south-2',
  bucket: process.env.AWS_S3_BUCKET || 'aitacademy',
  accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
  secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || ''
});

export function getS3Client() {
  const cfg = getAwsConfig();
  if (!cfg.accessKeyId || !cfg.secretAccessKey) {
    throw new Error('AWS S3 credentials are not configured');
  }
  return new S3Client({
    region: cfg.region,
    requestChecksumCalculation: 'WHEN_REQUIRED',
    credentials: {
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey
    }
  });
}

export const getPublicS3Url = (key) => {
  const { bucket, region } = getAwsConfig();
  return `https://${bucket}.s3.${region}.amazonaws.com/${key}`;
};

export async function uploadBufferToS3({ buffer, originalName, mimeType, folder = 'v-ride' }) {
  const { bucket, region } = getAwsConfig();
  const client = getS3Client();
  const safeName = (originalName || 'file').replace(/[^a-zA-Z0-9._-]/g, '_');
  const key = `${folder}/${Date.now()}-${safeName}`;

  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: buffer,
      ContentType: mimeType || 'application/octet-stream'
    })
  );

  return {
    bucket,
    region,
    key,
    url: getPublicS3Url(key),
    mimeType,
    size: buffer.length
  };
}

export async function createPresignedPutUrl(key, contentType = 'image/jpeg', expiresIn = 300) {
  const { bucket, region } = getAwsConfig();
  const client = getS3Client();
  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    ContentType: contentType
  });
  const uploadUrl = await getSignedUrl(client, command, { expiresIn });
  return {
    uploadUrl,
    key,
    bucket,
    region,
    expiresIn
  };
}

export async function createPresignedGetUrl(key, expiresIn = 300, downloadFileName = null) {
  const { bucket } = getAwsConfig();
  const client = getS3Client();
  const command = new GetObjectCommand({
    Bucket: bucket,
    Key: key,
    ...(downloadFileName
      ? { ResponseContentDisposition: `attachment; filename="${downloadFileName.replace(/"/g, '')}"` }
      : {})
  });
  return getSignedUrl(client, command, { expiresIn });
}

export async function headS3Object(key) {
  const { bucket } = getAwsConfig();
  const client = getS3Client();
  const head = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
  return {
    exists: true,
    contentLength: head.ContentLength || 0,
    contentType: head.ContentType || 'application/octet-stream',
    eTag: head.ETag || ''
  };
}

export async function listS3Media(prefix = '') {
  const { bucket, region } = getAwsConfig();
  const client = getS3Client();
  const response = await client.send(
    new ListObjectsV2Command({
      Bucket: bucket,
      Prefix: prefix || undefined,
      MaxKeys: 200
    })
  );
  const items = (response.Contents || []).map((obj) => ({
    key: obj.Key,
    url: getPublicS3Url(obj.Key),
    size: obj.Size,
    lastModified: obj.LastModified
  }));

  return { bucket, region, count: items.length, items };
}

export async function deleteS3Object(key) {
  const { bucket } = getAwsConfig();
  const client = getS3Client();
  await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
  return { deleted: true, key };
}

export async function ensureBucketCors() {
  const { bucket } = getAwsConfig();
  const client = getS3Client();
  await client.send(
    new PutBucketCorsCommand({
      Bucket: bucket,
      CORSConfiguration: {
        CORSRules: [
          {
            AllowedHeaders: ['*'],
            AllowedMethods: ['GET', 'PUT', 'HEAD'],
            AllowedOrigins: [
              'https://v-ride-sbo5.vercel.app',
              'http://localhost:5173',
              'http://localhost:3000',
              '*'
            ],
            ExposeHeaders: ['ETag'],
            MaxAgeSeconds: 3600
          }
        ]
      }
    })
  );
}
