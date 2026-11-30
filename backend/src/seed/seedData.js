import bcrypt from 'bcryptjs';
import { query } from '../config/db.js';

export const initialSeed = {
  users: [
    {
      id: 'usr_srilatha',
      name: 'Sri Latha',
      phone: '+91 98765 43210',
      email: 'srilatha@example.com',
      avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80',
      role: 'customer',
      walletBalance: 850,
      savedAddresses: [
        { id: 'addr_1', type: 'Home', address: 'Flat 402, Lotus Residency, Miyapur, Hyderabad', coords: [17.4948, 78.3578] },
        { id: 'addr_2', type: 'Work', address: 'Cyber Towers, Hitec City, Hyderabad', coords: [17.4504, 78.3809] },
        { id: 'addr_3', type: 'Other', address: 'Road No. 36, Jubilee Hills, Hyderabad', coords: [17.4319, 78.4073] }
      ]
    }
  ],
  partners: [
    {
      id: 'ptn_ramesh',
      name: 'Ramesh K',
      phone: '+91 98480 12345',
      email: 'ramesh.k@vride.in',
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
      vehicleType: 'bike',
      vehicleModel: 'Bajaj Pulsar 150 (Yellow)',
      vehicleNumber: 'TS 08 EA 4521',
      rating: 4.8,
      totalTrips: 2341,
      isOnline: true,
      status: 'approved',
      walletBalance: 3420,
      cashCollected: 450,
      location: { lat: 17.4920, lng: 78.3610, address: 'Miyapur Metro Station, Hyderabad' },
      documents: { idProof: 'Aadhaar verified', drivingLicense: 'DL-TS-2021008742', vehicleRC: 'RC-TS08EA4521', selfie: 'Verified', bankAccount: 'HDFC Bank - 501004829103' }
    },
    {
      id: 'ptn_suresh',
      name: 'Suresh Reddy',
      phone: '+91 97000 54321',
      email: 'suresh.r@vride.in',
      avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
      vehicleType: 'auto',
      vehicleModel: 'Bajaj RE Auto Rickshaw',
      vehicleNumber: 'TS 07 UA 8899',
      rating: 4.7,
      totalTrips: 1820,
      isOnline: true,
      status: 'approved',
      walletBalance: 2150,
      cashCollected: 620,
      location: { lat: 17.4975, lng: 78.3540, address: 'Miyapur X Roads, Hyderabad' },
      documents: { idProof: 'Aadhaar verified', drivingLicense: 'DL-TS-2019001928', vehicleRC: 'RC-TS07UA8899', selfie: 'Verified', bankAccount: 'SBI - 20391827461' }
    },
    {
      id: 'ptn_vikram',
      name: 'Vikram Singh',
      phone: '+91 99887 76655',
      email: 'vikram.s@vride.in',
      avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80',
      vehicleType: 'car',
      vehicleModel: 'Maruti Suzuki Dzire (White)',
      vehicleNumber: 'TS 09 AB 1234',
      rating: 4.9,
      totalTrips: 3100,
      isOnline: true,
      status: 'approved',
      walletBalance: 4890,
      cashCollected: 1200,
      location: { lat: 17.4880, lng: 78.3680, address: 'Kukatpally Y Junction, Hyderabad' },
      documents: { idProof: 'Aadhaar verified', drivingLicense: 'DL-TS-2018005432', vehicleRC: 'RC-TS09AB1234', selfie: 'Verified', bankAccount: 'ICICI Bank - 002105018291' }
    },
    {
      id: 'ptn_praveen',
      name: 'Praveen Kumar',
      phone: '+91 91234 56789',
      email: 'praveen.k@vride.in',
      avatar: 'https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?w=150&auto=format&fit=crop&q=80',
      vehicleType: 'bike',
      vehicleModel: 'Hero Splendor Plus',
      vehicleNumber: 'TS 08 FC 3321',
      rating: 4.6,
      totalTrips: 940,
      isOnline: false,
      status: 'pending',
      walletBalance: 800,
      cashCollected: 0,
      location: { lat: 17.4480, lng: 78.3750, address: 'Madhapur, Hyderabad' },
      documents: { idProof: 'Aadhaar uploaded (Under Review)', drivingLicense: 'DL-TS-2023004819', vehicleRC: 'RC-TS08FC3321', selfie: 'Uploaded', bankAccount: 'Axis Bank - 912010048291' }
    }
  ],
  pricingRules: [
    { id: 'price_bike', service: 'bike', name: 'Bike Ride', baseFare: 25, perKmRate: 8, waitingRatePerMin: 1, minFare: 35, surgeMultiplier: 1.0, commissionPercent: 15 },
    { id: 'price_auto', service: 'auto', name: 'Auto Rickshaw', baseFare: 35, perKmRate: 12, waitingRatePerMin: 1.5, minFare: 50, surgeMultiplier: 1.0, commissionPercent: 15 },
    { id: 'price_car', service: 'car', name: 'Cab / Car', baseFare: 60, perKmRate: 16, waitingRatePerMin: 2, minFare: 100, surgeMultiplier: 1.0, commissionPercent: 18 },
    { id: 'price_parcel_small', service: 'parcel_small', name: 'Parcel Small (<= 1 kg)', baseFare: 40, perKmRate: 9, waitingRatePerMin: 1, minFare: 50, surgeMultiplier: 1.0, commissionPercent: 15 },
    { id: 'price_parcel_medium', service: 'parcel_medium', name: 'Parcel Medium (1 - 5 kg)', baseFare: 70, perKmRate: 12, waitingRatePerMin: 1, minFare: 80, surgeMultiplier: 1.0, commissionPercent: 15 },
    { id: 'price_parcel_large', service: 'parcel_large', name: 'Parcel Large (> 5 kg)', baseFare: 110, perKmRate: 15, waitingRatePerMin: 1, minFare: 120, surgeMultiplier: 1.0, commissionPercent: 15 },
    { id: 'price_pickdrop', service: 'pickdrop', name: 'Pick & Drop Service', baseFare: 45, perKmRate: 10, waitingRatePerMin: 1, minFare: 55, surgeMultiplier: 1.0, commissionPercent: 15 },
    { id: 'price_food_delivery', service: 'food_delivery', name: 'Food Delivery Fee', baseFare: 30, perKmRate: 6, waitingRatePerMin: 1, minFare: 40, surgeMultiplier: 1.0, commissionPercent: 20 }
  ],
  restaurants: [
    {
      id: 'rest_paradise',
      name: 'Paradise Biryani',
      rating: 4.4,
      reviewsCount: '12.5k+',
      cuisines: ['Biryani', 'Indian', 'Hyderabadi'],
      deliveryTime: '30-40 min',
      deliveryFee: 40,
      minOrder: 200,
      address: 'Miyapur Main Road, Near Metro Pillar 1120, Hyderabad',
      image: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=500&auto=format&fit=crop&q=80',
      bannerImage: 'https://images.unsplash.com/photo-1633945274405-b6c8069047b0?w=800&auto=format&fit=crop&q=80',
      isOpen: true,
      isFeatured: true,
      categories: ['Recommended', 'Biryani', 'Combos', 'Starters']
    },
    {
      id: 'rest_dominos',
      name: "Domino's Pizza",
      rating: 4.3,
      reviewsCount: '18.2k+',
      cuisines: ['Pizza', 'Italian', 'Fast Food'],
      deliveryTime: '25-35 min',
      deliveryFee: 35,
      minOrder: 150,
      address: 'Manjeera Mall, Kukatpally, Hyderabad',
      image: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=500&auto=format&fit=crop&q=80',
      bannerImage: 'https://images.unsplash.com/photo-1590947132387-155cc02f3212?w=800&auto=format&fit=crop&q=80',
      isOpen: true,
      isFeatured: true,
      categories: ['Recommended', 'Pizzas', 'Sides', 'Beverages']
    },
    {
      id: 'rest_subway',
      name: 'Subway',
      rating: 4.2,
      reviewsCount: '9.4k+',
      cuisines: ['Sandwich', 'Salads', 'Healthy'],
      deliveryTime: '20-30 min',
      deliveryFee: 30,
      minOrder: 150,
      address: 'Forum Sujana Mall, KPHB Colony, Hyderabad',
      image: 'https://images.unsplash.com/photo-1509722747041-616f39b57569?w=500&auto=format&fit=crop&q=80',
      bannerImage: 'https://images.unsplash.com/photo-1550547660-d9450f859349?w=800&auto=format&fit=crop&q=80',
      isOpen: true,
      isFeatured: false,
      categories: ['Recommended', 'Sub Sandwiches', 'Salads', 'Drinks']
    },
    {
      id: 'rest_bawarchi',
      name: 'Bawarchi Restaurant',
      rating: 4.5,
      reviewsCount: '22k+',
      cuisines: ['Biryani', 'Mughlai', 'North Indian'],
      deliveryTime: '35-45 min',
      deliveryFee: 45,
      minOrder: 250,
      address: 'RTC X Roads, Hyderabad',
      image: 'https://images.unsplash.com/photo-1589302168068-964664d93dc0?w=500&auto=format&fit=crop&q=80',
      bannerImage: null,
      isOpen: true,
      isFeatured: true,
      categories: ['Recommended', 'Biryani', 'Curries', 'Breads']
    },
    {
      id: 'rest_burgerking',
      name: 'Burger King',
      rating: 4.2,
      reviewsCount: '14k+',
      cuisines: ['Burgers', 'American', 'Beverages'],
      deliveryTime: '25-30 min',
      deliveryFee: 35,
      minOrder: 120,
      address: 'Nexus Hyderabad Mall, Kukatpally',
      image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=500&auto=format&fit=crop&q=80',
      bannerImage: null,
      isOpen: true,
      isFeatured: true,
      categories: ['Burgers', 'Whoppers', 'Sides', 'Shakes']
    }
  ],
  menuItems: [
    {
      id: 'menu_cb_paradise',
      restaurantId: 'rest_paradise',
      name: 'Chicken Biryani',
      description: 'Fragrant long grain basmati rice cooked with succulent chicken pieces in authentic Hyderabadi spices.',
      price: 299,
      originalPrice: 349,
      isVeg: false,
      category: 'Recommended',
      image: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=300&auto=format&fit=crop&q=80',
      isAvailable: true,
      addons: [
        { id: 'addon_egg', name: 'Extra Boiled Egg', price: 20 },
        { id: 'addon_raita', name: 'Extra Mirchi Ka Salan & Raita', price: 35 }
      ]
    },
    {
      id: 'menu_mb_paradise',
      restaurantId: 'rest_paradise',
      name: 'Mutton Biryani',
      description: 'Tender mutton cooked on dum with aged basmati rice, saffron, and aromatic secret royal spices.',
      price: 399,
      originalPrice: 449,
      isVeg: false,
      category: 'Recommended',
      image: 'https://images.unsplash.com/photo-1633945274405-b6c8069047b0?w=300&auto=format&fit=crop&q=80',
      isAvailable: true,
      addons: [{ id: 'addon_raita2', name: 'Double Raita', price: 30 }]
    },
    {
      id: 'menu_vb_paradise',
      restaurantId: 'rest_paradise',
      name: 'Veg Biryani',
      description: 'Loaded with freshly picked garden vegetables, paneer cubes, saffron, and minted basmati rice.',
      price: 249,
      originalPrice: 299,
      isVeg: true,
      category: 'Recommended',
      image: 'https://images.unsplash.com/photo-1589302168068-964664d93dc0?w=300&auto=format&fit=crop&q=80',
      isAvailable: true,
      addons: [{ id: 'addon_paneer', name: 'Extra Roasted Paneer', price: 50 }]
    }
  ],
  banners: [
    { id: 'ban_1', title: 'Send Parcels Fast & Safe', subtitle: 'Doorstep pickup & delivery', buttonText: 'Send Now ->', service: 'parcels', image: 'parcel-courier', active: true },
    { id: 'ban_2', title: 'Flat 20% OFF', subtitle: 'on Food Orders', code: 'VRIDE20', service: 'food', image: 'burger', active: true },
    { id: 'ban_3', title: 'Delicious Food at Your Doorstep', subtitle: 'Up to 50% OFF', code: 'FIRST50', service: 'food', image: 'biryani', active: true }
  ],
  coupons: [
    { id: 'cpn_1', code: 'VRIDE20', title: '20% OFF on Food', description: 'Up to Rs.100 off on orders above Rs.199', discountType: 'percent', discountValue: 20, minOrder: 199, maxDiscount: 100, active: true },
    { id: 'cpn_2', code: 'FIRST50', title: 'Flat Rs.50 OFF', description: 'Flat Rs.50 discount on first ride or order', discountType: 'flat', discountValue: 50, minOrder: 150, maxDiscount: 50, active: true }
  ],
  settings: {
    appName: 'V RIDE',
    tagline: 'Rides · Parcels · Pick & Drop · Food',
    brandYellow: '#FFCC00',
    brandBlack: '#111111',
    supportPhone: '+91 1800 200 8743',
    supportEmail: 'support@vride.in',
    emergencySosNumber: '112',
    appVersion: '2.4.0',
    maintenanceMode: false
  }
};

export async function seedAuthAccounts() {
  const { rows } = await query('SELECT COUNT(*)::int AS count FROM auth_accounts');
  if (rows[0].count > 0) return;

  const accounts = [
    {
      id: 'auth_customer_srilatha',
      profileId: 'usr_srilatha',
      restaurantId: null,
      name: 'Sri Latha',
      username: 'srilatha',
      email: 'srilatha@example.com',
      altEmails: [],
      phone: '+91 98765 43210',
      altPhones: [],
      role: 'customer',
      city: null,
      vehicleType: null,
      passwordHash: bcrypt.hashSync('Customer@2026', 10)
    },
    {
      id: 'auth_admin_super',
      profileId: 'adm_super',
      restaurantId: null,
      name: 'Operations Lead',
      username: 'admin',
      email: 'admin@vride.in',
      altEmails: [],
      phone: '+91 90000 00001',
      altPhones: [],
      role: 'admin',
      city: 'All Cities',
      vehicleType: null,
      passwordHash: bcrypt.hashSync('VRideAdmin@2026', 10)
    },
    {
      id: 'auth_rider_raju',
      profileId: 'ptn_ramesh',
      restaurantId: null,
      name: 'Raju Kumar',
      username: 'rider',
      email: 'rider@vride.in',
      altEmails: ['partner@vride.in', 'ramesh.k@vride.in'],
      phone: '+91 97034 56789',
      altPhones: ['+91 98480 12345'],
      role: 'rider',
      city: 'Hyderabad',
      vehicleType: 'bike',
      passwordHash: bcrypt.hashSync('Partner@2026', 10)
    },
    {
      id: 'auth_vendor_paradise',
      profileId: 'rest_paradise',
      restaurantId: 'rest_paradise',
      name: 'Paradise Biryani',
      username: 'paradise',
      email: 'vendor@vride.in',
      altEmails: ['paradise@vride.in'],
      phone: '+91 90001 11222',
      altPhones: [],
      role: 'vendor',
      city: 'Hyderabad',
      vehicleType: null,
      passwordHash: bcrypt.hashSync('Vendor@2026', 10)
    }
  ];

  for (const a of accounts) {
    await query(
      `INSERT INTO auth_accounts
        (id, profile_id, restaurant_id, name, username, email, alt_emails, phone, alt_phones, role, city, vehicle_type, password_hash, active, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9::jsonb,$10,$11,$12,$13,TRUE,'approved')
       ON CONFLICT (id) DO NOTHING`,
      [
        a.id, a.profileId, a.restaurantId, a.name, a.username, a.email,
        JSON.stringify(a.altEmails), a.phone, JSON.stringify(a.altPhones),
        a.role, a.city, a.vehicleType, a.passwordHash
      ]
    );
  }
  console.log('Seeded default auth_accounts into PostgreSQL.');
}

export async function seedDatabase() {
  const { rows } = await query('SELECT COUNT(*)::int AS count FROM users');
  if (rows[0].count === 0) {
    console.log('Seeding initial V RIDE PostgreSQL database...');

    for (const u of initialSeed.users) {
      await query(
        `INSERT INTO users (id, name, phone, email, avatar, role, wallet_balance, saved_addresses)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb) ON CONFLICT (id) DO NOTHING`,
        [u.id, u.name, u.phone, u.email, u.avatar, u.role, u.walletBalance, JSON.stringify(u.savedAddresses)]
      );
    }

    for (const p of initialSeed.partners) {
      await query(
        `INSERT INTO partners (id, name, phone, email, avatar, vehicle_type, vehicle_model, vehicle_number, rating, total_trips, is_online, status, wallet_balance, cash_collected, location, documents)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::jsonb,$16::jsonb) ON CONFLICT (id) DO NOTHING`,
        [
          p.id, p.name, p.phone, p.email, p.avatar, p.vehicleType, p.vehicleModel, p.vehicleNumber,
          p.rating, p.totalTrips, p.isOnline, p.status, p.walletBalance, p.cashCollected,
          JSON.stringify(p.location), JSON.stringify(p.documents)
        ]
      );
    }

    for (const r of initialSeed.pricingRules) {
      await query(
        `INSERT INTO pricing_rules (id, service, name, base_fare, per_km_rate, waiting_rate_per_min, min_fare, surge_multiplier, commission_percent)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (id) DO NOTHING`,
        [r.id, r.service, r.name, r.baseFare, r.perKmRate, r.waitingRatePerMin, r.minFare, r.surgeMultiplier, r.commissionPercent]
      );
    }

    for (const rest of initialSeed.restaurants) {
      await query(
        `INSERT INTO restaurants (id, name, rating, reviews_count, cuisines, delivery_time, delivery_fee, min_order, address, image, banner_image, is_open, is_featured, categories, status)
         VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb,'approved') ON CONFLICT (id) DO NOTHING`,
        [
          rest.id, rest.name, rest.rating, rest.reviewsCount, JSON.stringify(rest.cuisines),
          rest.deliveryTime, rest.deliveryFee, rest.minOrder, rest.address, rest.image,
          rest.bannerImage, rest.isOpen, rest.isFeatured, JSON.stringify(rest.categories)
        ]
      );
    }

    for (const m of initialSeed.menuItems) {
      await query(
        `INSERT INTO menu_items (id, restaurant_id, name, description, price, original_price, is_veg, category, image, is_available, addons)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb) ON CONFLICT (id) DO NOTHING`,
        [m.id, m.restaurantId, m.name, m.description, m.price, m.originalPrice, m.isVeg, m.category, m.image, m.isAvailable, JSON.stringify(m.addons || [])]
      );
    }

    for (const b of initialSeed.banners) {
      await query(
        `INSERT INTO banners (id, title, subtitle, button_text, code, service, image, active)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (id) DO NOTHING`,
        [b.id, b.title, b.subtitle, b.buttonText || null, b.code || null, b.service, b.image, b.active]
      );
    }

    for (const c of initialSeed.coupons) {
      await query(
        `INSERT INTO coupons (id, code, title, description, discount_type, discount_value, min_order, max_discount, active)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (id) DO NOTHING`,
        [c.id, c.code, c.title, c.description, c.discountType, c.discountValue, c.minOrder, c.maxDiscount, c.active]
      );
    }

    await query(
      `INSERT INTO app_settings (key, value) VALUES ('global', $1::jsonb) ON CONFLICT (key) DO NOTHING`,
      [JSON.stringify(initialSeed.settings)]
    );

    console.log('PostgreSQL database seeded successfully!');
  } else {
    console.log('PostgreSQL database already contains records. Preserving data.');
  }

  await seedAuthAccounts();
}
