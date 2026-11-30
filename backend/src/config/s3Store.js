import { GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import bcrypt from 'bcryptjs';
import { getS3Client } from './aws.js';

const STORE_KEY = 'v-ride/_system/onboarding_store.json';

const getSeedAccounts = () => [
  {
    id: 'auth_customer_srilatha',
    profile_id: 'usr_srilatha',
    restaurant_id: null,
    name: 'Sri Latha',
    username: 'srilatha',
    email: 'srilatha@example.com',
    alt_emails: [],
    phone: '+91 98765 43210',
    alt_phones: [],
    role: 'customer',
    city: 'Hyderabad',
    password_hash: bcrypt.hashSync('Customer@2026', 10),
    active: true,
    status: 'approved'
  },
  {
    id: 'auth_admin_super',
    profile_id: 'adm_super',
    restaurant_id: null,
    name: 'Operations Lead',
    username: 'admin',
    email: 'admin@vride.in',
    alt_emails: [],
    phone: '+91 90000 00001',
    alt_phones: [],
    role: 'admin',
    city: 'All Cities',
    password_hash: bcrypt.hashSync('VRideAdmin@2026', 10),
    active: true,
    status: 'approved'
  },
  {
    id: 'auth_rider_raju',
    profile_id: 'ptn_ramesh',
    restaurant_id: null,
    name: 'Raju Kumar',
    username: 'rider',
    email: 'rider@vride.in',
    alt_emails: ['partner@vride.in', 'ramesh.k@vride.in'],
    phone: '+91 97034 56789',
    alt_phones: ['+91 98480 12345'],
    role: 'rider',
    city: 'Hyderabad',
    vehicle_type: 'bike',
    password_hash: bcrypt.hashSync('Partner@2026', 10),
    active: true,
    status: 'approved'
  },
  {
    id: 'auth_vendor_paradise',
    profile_id: 'rest_paradise',
    restaurant_id: 'rest_paradise',
    name: 'Paradise Biryani',
    username: 'paradise',
    email: 'vendor@vride.in',
    alt_emails: ['paradise@vride.in'],
    phone: '+91 90001 11222',
    alt_phones: [],
    role: 'vendor',
    city: 'Hyderabad',
    password_hash: bcrypt.hashSync('Vendor@2026', 10),
    active: true,
    status: 'approved'
  }
];

const emptyStore = () => ({
  onboardingApplications: [],
  applicationDocuments: [],
  authAccounts: getSeedAccounts(),
  auditLogs: [],
  notifications: []
});

export async function readS3Store() {
  const bucket = process.env.AWS_S3_BUCKET || 'aitacademy';
  const client = getS3Client();
  try {
    const resp = await client.send(new GetObjectCommand({ Bucket: bucket, Key: STORE_KEY }));
    const text = await resp.Body.transformToString('utf-8');
    const parsed = JSON.parse(text);
    return {
      onboardingApplications: parsed.onboardingApplications || [],
      applicationDocuments: parsed.applicationDocuments || [],
      authAccounts: parsed.authAccounts?.length ? parsed.authAccounts : getSeedAccounts(),
      auditLogs: parsed.auditLogs || [],
      notifications: parsed.notifications || []
    };
  } catch (err) {
    if (err.name === 'NoSuchKey' || err.$metadata?.httpStatusCode === 404) {
      const initial = emptyStore();
      await writeS3Store(initial);
      return initial;
    }
    throw err;
  }
}

export async function writeS3Store(data) {
  const bucket = process.env.AWS_S3_BUCKET || 'aitacademy';
  const client = getS3Client();
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: STORE_KEY,
      Body: JSON.stringify(data, null, 2),
      ContentType: 'application/json'
    })
  );
  return data;
}
