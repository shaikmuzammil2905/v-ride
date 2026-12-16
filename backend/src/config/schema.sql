-- =====================================================================
-- V RIDE PostgreSQL (AWS RDS) Schema
-- =====================================================================

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  avatar TEXT,
  role TEXT NOT NULL DEFAULT 'customer',
  wallet_balance NUMERIC(12, 2) NOT NULL DEFAULT 0,
  saved_addresses JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS partners (
  id TEXT PRIMARY KEY,
  application_id TEXT,
  name TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  avatar TEXT,
  dob TEXT,
  address TEXT,
  emergency_contact TEXT,
  city TEXT DEFAULT 'Hyderabad',
  vehicle_type TEXT DEFAULT 'bike',
  vehicle_model TEXT,
  vehicle_number TEXT,
  services JSONB NOT NULL DEFAULT '["Food Delivery","Parcel Delivery","Customer Pick & Drop"]'::jsonb,
  preferred_location TEXT,
  availability TEXT DEFAULT 'Full-time',
  rating NUMERIC(3, 2) NOT NULL DEFAULT 5.0,
  total_trips INTEGER NOT NULL DEFAULT 0,
  is_online BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'pending',
  remarks TEXT,
  wallet_balance NUMERIC(12, 2) NOT NULL DEFAULT 0,
  cash_collected NUMERIC(12, 2) NOT NULL DEFAULT 0,
  location JSONB NOT NULL DEFAULT '{}'::jsonb,
  gps JSONB NOT NULL DEFAULT '{}'::jsonb,
  documents JSONB NOT NULL DEFAULT '{}'::jsonb,
  bank_details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS restaurants (
  id TEXT PRIMARY KEY,
  application_id TEXT,
  name TEXT NOT NULL,
  owner TEXT,
  phone TEXT,
  email TEXT,
  rating NUMERIC(3, 2) NOT NULL DEFAULT 4.5,
  reviews_count TEXT DEFAULT '0',
  cuisines JSONB NOT NULL DEFAULT '[]'::jsonb,
  cuisine TEXT,
  restaurant_type TEXT DEFAULT 'Both',
  delivery_time TEXT DEFAULT '30-40 min',
  delivery_fee NUMERIC(10, 2) NOT NULL DEFAULT 40,
  min_order NUMERIC(10, 2) NOT NULL DEFAULT 150,
  address TEXT,
  area TEXT,
  city TEXT DEFAULT 'Hyderabad',
  image TEXT,
  banner_image TEXT,
  is_open BOOLEAN NOT NULL DEFAULT TRUE,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  pause_orders BOOLEAN NOT NULL DEFAULT FALSE,
  operating_hours TEXT DEFAULT '10:00 AM - 11:00 PM',
  prep_time TEXT DEFAULT '20 Minutes',
  wallet_balance NUMERIC(12, 2) NOT NULL DEFAULT 12480,
  categories JSONB NOT NULL DEFAULT '[]'::jsonb,
  gps JSONB NOT NULL DEFAULT '{}'::jsonb,
  documents JSONB NOT NULL DEFAULT '{}'::jsonb,
  docs JSONB NOT NULL DEFAULT '[]'::jsonb,
  bank_details JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'approved',
  remarks TEXT,
  applied_on TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS menu_items (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  price NUMERIC(10, 2) NOT NULL,
  original_price NUMERIC(10, 2),
  is_veg BOOLEAN NOT NULL DEFAULT TRUE,
  category TEXT DEFAULT 'Recommended',
  image TEXT,
  prep_time TEXT DEFAULT '15 min',
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  variants JSONB NOT NULL DEFAULT '[]'::jsonb,
  addons JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS auth_accounts (
  id TEXT PRIMARY KEY,
  profile_id TEXT,
  restaurant_id TEXT,
  name TEXT NOT NULL,
  username TEXT,
  email TEXT,
  alt_emails JSONB NOT NULL DEFAULT '[]'::jsonb,
  phone TEXT,
  alt_phones JSONB NOT NULL DEFAULT '[]'::jsonb,
  role TEXT NOT NULL,
  city TEXT,
  vehicle_type TEXT,
  password_hash TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  status TEXT NOT NULL DEFAULT 'approved',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS otp_records (
  id TEXT PRIMARY KEY,
  phone10 TEXT NOT NULL,
  phone TEXT NOT NULL,
  otp TEXT NOT NULL,
  login_portal TEXT DEFAULT 'customer',
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS password_resets (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  reset_code TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rides (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  user_name TEXT,
  user_phone TEXT,
  partner_id TEXT,
  assigned_rider_id TEXT,
  partner_name TEXT,
  partner_phone TEXT,
  partner_vehicle TEXT,
  partner_rating NUMERIC(3, 2),
  vehicle_type TEXT DEFAULT 'bike',
  pickup_location TEXT,
  drop_location TEXT,
  pickup_coords JSONB,
  drop_coords JSONB,
  distance_km NUMERIC(8, 2) DEFAULT 0,
  duration_mins INTEGER DEFAULT 0,
  fare NUMERIC(10, 2) NOT NULL DEFAULT 0,
  earnings NUMERIC(10, 2),
  payment_method TEXT DEFAULT 'UPI',
  payment_mode TEXT DEFAULT 'UPI',
  status TEXT NOT NULL DEFAULT 'searching',
  otp TEXT,
  rating NUMERIC(3, 2),
  review TEXT,
  last_rejected_by TEXT,
  rejection_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS parcels (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  sender_name TEXT,
  sender_phone TEXT,
  receiver_name TEXT,
  receiver_phone TEXT,
  pickup_address TEXT,
  drop_address TEXT,
  package_size TEXT DEFAULT 'small',
  package_type TEXT,
  weight_kg NUMERIC(8, 2) DEFAULT 1,
  distance_km NUMERIC(8, 2) DEFAULT 0,
  fare NUMERIC(10, 2) NOT NULL DEFAULT 0,
  payment_method TEXT DEFAULT 'UPI',
  partner_id TEXT,
  partner_name TEXT,
  partner_phone TEXT,
  status TEXT NOT NULL DEFAULT 'searching',
  otp TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pickdrops (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  user_name TEXT,
  pickup_address TEXT,
  drop_address TEXT,
  item_description TEXT,
  instructions TEXT,
  fare NUMERIC(10, 2) NOT NULL DEFAULT 0,
  payment_method TEXT DEFAULT 'UPI',
  partner_id TEXT,
  partner_name TEXT,
  status TEXT NOT NULL DEFAULT 'searching',
  otp TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS food_orders (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  user_name TEXT,
  restaurant_id TEXT,
  restaurant_name TEXT,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  subtotal NUMERIC(10, 2) NOT NULL DEFAULT 0,
  delivery_fee NUMERIC(10, 2) NOT NULL DEFAULT 0,
  tax NUMERIC(10, 2) NOT NULL DEFAULT 0,
  discount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  total NUMERIC(10, 2) NOT NULL DEFAULT 0,
  delivery_address TEXT,
  payment_method TEXT DEFAULT 'UPI',
  partner_id TEXT,
  assigned_rider_id TEXT,
  partner_name TEXT,
  partner_phone TEXT,
  status TEXT NOT NULL DEFAULT 'placed',
  otp TEXT,
  rejection_reason TEXT,
  last_rejected_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  job_id TEXT,
  type TEXT NOT NULL,
  category TEXT,
  title TEXT,
  amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  razorpay_order_id TEXT,
  razorpay_payment_id TEXT,
  status TEXT NOT NULL DEFAULT 'paid',
  date TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pricing_rules (
  id TEXT PRIMARY KEY,
  service TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  base_fare NUMERIC(10, 2) NOT NULL DEFAULT 25,
  per_km_rate NUMERIC(10, 2) NOT NULL DEFAULT 8,
  waiting_rate_per_min NUMERIC(10, 2) DEFAULT 1,
  min_fare NUMERIC(10, 2) DEFAULT 35,
  surge_multiplier NUMERIC(4, 2) DEFAULT 1.0,
  commission_percent NUMERIC(5, 2) DEFAULT 15,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS coupons (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  title TEXT,
  description TEXT,
  discount_type TEXT DEFAULT 'flat',
  discount_value NUMERIC(10, 2) DEFAULT 0,
  min_order NUMERIC(10, 2) DEFAULT 0,
  max_discount NUMERIC(10, 2) DEFAULT 0,
  restaurant_id TEXT,
  valid_until TEXT,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payouts (
  id TEXT PRIMARY KEY,
  partner_id TEXT,
  partner_name TEXT,
  type TEXT DEFAULT 'rider',
  amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  bank_account TEXT,
  ifsc TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS banners (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  subtitle TEXT,
  button_text TEXT,
  code TEXT,
  service TEXT,
  image TEXT,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS support_tickets (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  user_name TEXT,
  role TEXT DEFAULT 'customer',
  category TEXT,
  order_id TEXT,
  subject TEXT NOT NULL,
  message TEXT,
  priority TEXT DEFAULT 'Medium',
  status TEXT NOT NULL DEFAULT 'open',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  message TEXT,
  target_role TEXT DEFAULT 'all',
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS media_assets (
  id TEXT PRIMARY KEY,
  key TEXT NOT NULL,
  url TEXT NOT NULL,
  folder TEXT,
  mime_type TEXT,
  size INTEGER,
  uploaded_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS admin_accounts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'admin',
  city TEXT DEFAULT 'All Cities',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  admin_name TEXT NOT NULL,
  action TEXT NOT NULL,
  module TEXT NOT NULL,
  related_record TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS vendor_categories (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL,
  name TEXT NOT NULL,
  sort_order INTEGER DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS vendor_offers (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL,
  title TEXT NOT NULL,
  type TEXT DEFAULT 'Restaurant Offer',
  discount_percent NUMERIC(5, 2) DEFAULT 0,
  min_order NUMERIC(10, 2) DEFAULT 0,
  valid_until TEXT,
  status TEXT NOT NULL DEFAULT 'pending_approval',
  active BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS vendor_reviews (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL,
  customer TEXT NOT NULL,
  rating NUMERIC(3, 2) NOT NULL DEFAULT 5.0,
  comment TEXT,
  reply TEXT,
  replied_at TIMESTAMPTZ,
  reported BOOLEAN NOT NULL DEFAULT FALSE,
  report_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS vendor_staff (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT DEFAULT 'rest_paradise',
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'Kitchen Staff',
  phone TEXT,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sos_events (
  id TEXT PRIMARY KEY,
  rider_id TEXT NOT NULL,
  lat NUMERIC(10, 6),
  lng NUMERIC(10, 6),
  note TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS onboarding_applications (
  id TEXT PRIMARY KEY,
  target_id TEXT NOT NULL,
  type TEXT NOT NULL,
  name TEXT NOT NULL,
  owner TEXT,
  phone TEXT,
  email TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  remarks TEXT,
  admin_id TEXT,
  verification_history JSONB NOT NULL DEFAULT '[]'::jsonb,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE onboarding_applications ADD COLUMN IF NOT EXISTS admin_id TEXT;
ALTER TABLE onboarding_applications ADD COLUMN IF NOT EXISTS verification_history JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE users ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active';
ALTER TABLE support_tickets ADD COLUMN IF NOT EXISTS admin_reply TEXT;
ALTER TABLE support_tickets ADD COLUMN IF NOT EXISTS attachment_url TEXT;

CREATE TABLE IF NOT EXISTS rider_tracking_history (
  id TEXT PRIMARY KEY,
  rider_id TEXT NOT NULL,
  lat NUMERIC(10, 6) NOT NULL,
  lng NUMERIC(10, 6) NOT NULL,
  order_id TEXT,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS application_documents (
  id TEXT PRIMARY KEY,
  application_id TEXT NOT NULL,
  user_id TEXT,
  application_type TEXT NOT NULL,
  document_category TEXT NOT NULL,
  original_filename TEXT NOT NULL,
  s3_key TEXT NOT NULL UNIQUE,
  mime_type TEXT NOT NULL,
  file_size INTEGER NOT NULL DEFAULT 0,
  upload_status TEXT NOT NULL DEFAULT 'uploaded',
  verification_status TEXT NOT NULL DEFAULT 'pending',
  admin_remarks TEXT,
  verified_by TEXT,
  verified_at TIMESTAMPTZ,
  verification_history JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_app_docs_app_id ON application_documents (application_id);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ride_boundaries (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT 'Default Service Boundary',
  mode TEXT NOT NULL DEFAULT 'multiple_states',
  states JSONB NOT NULL DEFAULT '["Telangana","Andhra Pradesh"]'::jsonb,
  cities JSONB NOT NULL DEFAULT '[]'::jsonb,
  onboarding_same_as_service BOOLEAN NOT NULL DEFAULT TRUE,
  onboarding_zones JSONB NOT NULL DEFAULT '[]'::jsonb,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE ride_boundaries ADD COLUMN IF NOT EXISTS onboarding_same_as_service BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE ride_boundaries ADD COLUMN IF NOT EXISTS onboarding_zones JSONB NOT NULL DEFAULT '[]'::jsonb;

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS idx_auth_accounts_email ON auth_accounts (LOWER(email));
CREATE INDEX IF NOT EXISTS idx_auth_accounts_username ON auth_accounts (LOWER(username));
CREATE INDEX IF NOT EXISTS idx_menu_items_restaurant ON menu_items (restaurant_id);
CREATE INDEX IF NOT EXISTS idx_rides_status ON rides (status);
CREATE INDEX IF NOT EXISTS idx_food_orders_status ON food_orders (status);
CREATE INDEX IF NOT EXISTS idx_transactions_user ON transactions (user_id);
CREATE INDEX IF NOT EXISTS idx_onboarding_type_status ON onboarding_applications (type, status);
