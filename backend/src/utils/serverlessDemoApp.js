const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { STORE_DEFAULTS, calculateOrderTotals, getPublicStoreConfig, getJwtSecret } = require('../config/storeConfig');
const { securityHeaders, sanitizeInput, createRateLimiter } = require('../middleware/security');
const { getPaymentProviderMode, sanitizePaymentDetails } = require('./paymentProvider');
const { buildAdminSnapshot, runAdminCopilot, runCustomerAssistant } = require('./aiEngine');
const { computeForecast, computeFraudScores, computeRecommendations } = require('./intelligenceEngine');

const JWT_SECRET = getJwtSecret({ allowDemoFallback: true });
const ORDER_STATUSES = ['Pending', 'Confirmed', 'Processing', 'Shipped', 'Delivered', 'Cancelled'];
const DEMO_CART_COOKIE = 'cc_demo_cart';
const FREE_SHIPPING_THRESHOLD = STORE_DEFAULTS.freeShippingThreshold;
const SHIPPING_FEE = STORE_DEFAULTS.shippingFee;
const GST_RATE = STORE_DEFAULTS.gstRate;

function oid() {
  return crypto.randomBytes(12).toString('hex');
}

// Deterministic 24-hex ObjectId-compatible IDs so all Vercel serverless instances
// and cold starts agree on the exact same user, category, product, and order IDs.
function stableId(seed) {
  return crypto.createHash('sha256').update(String(seed)).digest('hex').slice(0, 24);
}

function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of String(header).split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    out[k] = v;
  }
  return out;
}

function readDemoCartCookie(req, userId) {
  try {
    const raw = parseCookies(req.headers.cookie)[DEMO_CART_COOKIE];
    if (!raw) return null;
    const parsed = JSON.parse(decodeURIComponent(raw));
    if (!parsed || parsed.u !== userId || !Array.isArray(parsed.i)) return null;
    return parsed.i
      .filter((entry) => Array.isArray(entry) && typeof entry[0] === 'string' && Number.isInteger(entry[1]) && entry[1] >= 1)
      .map(([product, quantity]) => ({ product, quantity }));
  } catch {
    return null;
  }
}

function writeDemoCartCookie(res, userId, items) {
  const payload = encodeURIComponent(
    JSON.stringify({
      u: userId,
      i: items.map((it) => [it.product, it.quantity]),
    })
  );
  const maxAge = items.length ? 60 * 60 * 24 * 7 : 0;
  res.setHeader(
    'Set-Cookie',
    `${DEMO_CART_COOKIE}=${items.length ? payload : ''}; Path=/; SameSite=Lax; Max-Age=${maxAge}`
  );
}

function slugify(str) {
  return String(str || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function stockStatusOf(p) {
  if (p.stock <= 0) return 'Out of Stock';
  if (p.stock <= p.lowStockThreshold) return 'Low Stock';
  return 'In Stock';
}

function sanitizeProduct(p, catMap) {
  const cat = catMap.get(p.categoryId) || null;
  return {
    ...p,
    category: cat ? { _id: cat._id, name: cat.name, slug: cat.slug, icon: cat.icon } : null,
    stockStatus: stockStatusOf(p),
  };
}

function sanitizeUser(u) {
  const { passwordHash, ...rest } = u;
  return rest;
}

function signToken(u) {
  return jwt.sign(
    {
      id: u._id,
      role: u.role,
      email: u.email,
      name: u.name,
      phone: u.phone || '',
    },
    JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

function createInitialState() {
  const adminHash = bcrypt.hashSync('Admin@123', 8);
  const custHash = bcrypt.hashSync('Customer@123', 8);
  const now = Date.now();
  const day = 1000 * 60 * 60 * 24;

  const admin = {
    _id: stableId('user:admin@commercecore.com'),
    name: 'Meera Nair',
    email: 'admin@commercecore.com',
    passwordHash: adminHash,
    role: 'admin',
    phone: '+91 98201 44000',
    address: { street: '450 MG Road, Indiranagar', city: 'Bengaluru', state: 'Karnataka', postalCode: '560038', country: 'India' },
    isActive: true,
    createdAt: new Date(now - 180 * day).toISOString(),
  };

  const c1 = {
    _id: stableId('user:priya@example.com'),
    name: 'Priya Sharma',
    email: 'priya@example.com',
    passwordHash: custHash,
    role: 'customer',
    phone: '+91 98450 39288',
    address: { street: '12 Park Street, Banjara Hills', city: 'Hyderabad', state: 'Telangana', postalCode: '500034', country: 'India' },
    isActive: true,
    createdAt: new Date(now - 175 * day).toISOString(),
  };
  const c2 = {
    _id: stableId('user:rahul@example.com'),
    name: 'Rahul Verma',
    email: 'rahul@example.com',
    passwordHash: custHash,
    role: 'customer',
    phone: '+91 98112 61429',
    address: { street: '18B Connaught Place', city: 'New Delhi', state: 'Delhi', postalCode: '110001', country: 'India' },
    isActive: true,
    createdAt: new Date(now - 150 * day).toISOString(),
  };
  const c3 = {
    _id: stableId('user:ananya@example.com'),
    name: 'Ananya Patel',
    email: 'ananya@example.com',
    passwordHash: custHash,
    role: 'customer',
    phone: '+91 98250 84510',
    address: { street: '92 CG Road, Navrangpura', city: 'Ahmedabad', state: 'Gujarat', postalCode: '380009', country: 'India' },
    isActive: true,
    createdAt: new Date(now - 120 * day).toISOString(),
  };
  const c4 = {
    _id: stableId('user:arjun@example.com'),
    name: 'Arjun Menon',
    email: 'arjun@example.com',
    passwordHash: custHash,
    role: 'customer',
    phone: '+91 98950 47299',
    address: { street: '310 Bandra West, Linking Road', city: 'Mumbai', state: 'Maharashtra', postalCode: '400050', country: 'India' },
    isActive: true,
    createdAt: new Date(now - 95 * day).toISOString(),
  };

  const users = [admin, c1, c2, c3, c4];

  const categories = [
    { name: 'Electronics', description: 'Headphones, smart wearables, monitors, and everyday tech essentials.', icon: 'Cpu' },
    { name: 'Workspace & Office', description: 'Ergonomic chairs, standing desk gear, keyboards, and productivity tools.', icon: 'Briefcase' },
    { name: 'Home & Kitchen', description: 'Smart appliances, cookware, lighting, and modern living essentials.', icon: 'Home' },
    { name: 'Fashion & Apparel', description: 'Minimalist outerwear, bags, shoes, and timeless daily accessories.', icon: 'Shirt' },
    { name: 'Fitness & Outdoors', description: 'Training equipment, hydration bottles, recovery gear, and travel packs.', icon: 'Dumbbell' },
    { name: 'Smartphones & Mobiles', description: '5G smartphones, flagship cameras, long-battery phones, and mobile accessories.', icon: 'Smartphone' },
  ].map((c) => {
    const slug = slugify(c.name);
    return { _id: stableId(`cat:${slug}`), ...c, slug, isActive: true, createdAt: new Date(now - 180 * day).toISOString() };
  });

  const catIdByName = Object.fromEntries(categories.map((c) => [c.name, c._id]));

  const rawProducts = [
    { name: 'AeroSound Pro Wireless Headphones', sku: 'EL-1001', cat: 'Electronics', brand: 'AeroSound', price: 16499, compareAtPrice: 20999, costPrice: 9200, stock: 42, lowStockThreshold: 10, soldCount: 128, rating: 4.8, description: 'Active noise-canceling over-ear headphones with 40-hour battery life, multipoint Bluetooth 5.3 connectivity, spatial audio tuning, and plush memory foam ear cushions.', imageUrl: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=800&q=80', tags: ['wireless', 'audio', 'bestseller'] },
    { name: 'PulseTrack Series 5 Smartwatch', sku: 'EL-1002', cat: 'Electronics', brand: 'PulseTrack', price: 22999, compareAtPrice: 26999, costPrice: 12900, stock: 6, lowStockThreshold: 10, soldCount: 94, rating: 4.7, description: 'AMOLED health and productivity smartwatch with built-in GPS, continuous heart-rate monitoring, sleep insights, 5ATM water resistance, and 7-day battery performance.', imageUrl: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=800&q=80', tags: ['smartwatch', 'gps'] },
    { name: 'UltraView 27" 4K IPS Monitor', sku: 'EL-1003', cat: 'Electronics', brand: 'UltraView', price: 34999, compareAtPrice: 41999, costPrice: 21500, stock: 19, lowStockThreshold: 6, soldCount: 62, rating: 4.9, description: 'Factory-calibrated 27-inch 4K UHD monitor with 99% sRGB coverage, USB-C 65W power delivery, ergonomic tilt-swivel stand, and ultra-thin bezel design.', imageUrl: 'https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?auto=format&fit=crop&w=800&q=80', tags: ['monitor', '4k'] },
    { name: 'TactileKey 75% Mechanical Keyboard', sku: 'WO-2001', cat: 'Workspace & Office', brand: 'KeyCraft', price: 11499, compareAtPrice: 13999, costPrice: 5600, stock: 8, lowStockThreshold: 12, soldCount: 112, rating: 4.8, description: 'Hot-swappable wireless mechanical keyboard with CNC aluminum frame, PBT keycaps, gasket mount dampening, and seamless switching across three devices.', imageUrl: 'https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=800&q=80', tags: ['keyboard', 'workspace'] },
    { name: 'ErgoLift Mesh Office Chair', sku: 'WO-2002', cat: 'Workspace & Office', brand: 'ErgoLift', price: 28999, compareAtPrice: 34999, costPrice: 16900, stock: 14, lowStockThreshold: 5, soldCount: 48, rating: 4.6, description: 'Breathable full-mesh executive task chair with dynamic lumbar support, 4D adjustable armrests, synchronous tilt lock, and heavy-duty silent casters.', imageUrl: 'https://images.unsplash.com/photo-1580480055273-228ff5388ef8?auto=format&fit=crop&w=800&q=80', tags: ['chair', 'ergonomic'] },
    { name: 'LumenDesk Architect LED Lamp', sku: 'WO-2003', cat: 'Workspace & Office', brand: 'LumenDesk', price: 5999, compareAtPrice: 7499, costPrice: 2800, stock: 54, lowStockThreshold: 10, soldCount: 83, rating: 4.5, description: 'Stepless dimming and color temperature control desk lamp featuring anti-glare optics, brushed aluminum articulated arm, and integrated memory settings.', imageUrl: 'https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=800&q=80', tags: ['lighting', 'desk'] },
    { name: 'BaristaFlow Espresso Maker', sku: 'HK-3001', cat: 'Home & Kitchen', brand: 'BaristaFlow', price: 24999, compareAtPrice: 29999, costPrice: 14500, stock: 5, lowStockThreshold: 8, soldCount: 76, rating: 4.8, description: '15-bar compact stainless steel espresso machine with PID thermal precision, commercial steam wand for microfoam, and rapid 30-second heat-up.', imageUrl: 'https://images.unsplash.com/photo-1517668808822-9ebb02f2a0e6?auto=format&fit=crop&w=800&q=80', tags: ['coffee', 'espresso'] },
    { name: 'PureAir HEPA Smart Purifier', sku: 'HK-3002', cat: 'Home & Kitchen', brand: 'PureAir', price: 13999, compareAtPrice: 16999, costPrice: 7600, stock: 27, lowStockThreshold: 8, soldCount: 55, rating: 4.7, description: 'True HEPA H13 air purifier covering up to 500 sq ft with real-time air quality sensor, whisper-quiet night mode, and activated carbon odor filtration.', imageUrl: 'https://images.unsplash.com/photo-1585771724684-38269d6639fd?auto=format&fit=crop&w=800&q=80', tags: ['air', 'hepa'] },
    { name: 'NordicCast Dutch Oven 5.5L', sku: 'HK-3003', cat: 'Home & Kitchen', brand: 'NordicCast', price: 9999, compareAtPrice: 12499, costPrice: 4900, stock: 0, lowStockThreshold: 6, soldCount: 91, rating: 4.9, description: 'Heavy-gauge enameled cast iron Dutch oven engineered for even heat retention, oven safe up to 260°C, and self-basting lid condensation ridges.', imageUrl: 'https://images.unsplash.com/photo-1556910103-1c02745aae4d?auto=format&fit=crop&w=800&q=80', tags: ['cookware', 'kitchen'] },
    { name: 'CommuterPro Weatherproof Backpack', sku: 'FA-4001', cat: 'Fashion & Apparel', brand: 'NorthPack', price: 8999, compareAtPrice: 10999, costPrice: 4000, stock: 36, lowStockThreshold: 10, soldCount: 142, rating: 4.8, description: 'Minimalist 22L daily laptop backpack crafted from recycled water-resistant ballistic nylon with padded 16" laptop vault and luggage pass-through.', imageUrl: 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=800&q=80', tags: ['bag', 'backpack'] },
    { name: 'StrideLite Knit Running Sneakers', sku: 'FA-4002', cat: 'Fashion & Apparel', brand: 'StrideLite', price: 9499, compareAtPrice: 11999, costPrice: 4400, stock: 7, lowStockThreshold: 10, soldCount: 108, rating: 4.6, description: 'Ultra-responsive everyday trainers with engineered breathable mesh upper, dual-density cushioning midsole, and high-traction rubber outsole.', imageUrl: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=800&q=80', tags: ['shoes', 'running'] },
    { name: 'Classic Aviator Polarized Sunglasses', sku: 'FA-4003', cat: 'Fashion & Apparel', brand: 'VeroLens', price: 6999, compareAtPrice: 8999, costPrice: 2600, stock: 48, lowStockThreshold: 10, soldCount: 67, rating: 4.5, description: 'Titanium-frame polarized sunglasses providing full UV400 protection, scratch-resistant oleophobic lenses, and spring-hinged all-day comfort.', imageUrl: 'https://images.unsplash.com/photo-1572635196237-14b3f281503f?auto=format&fit=crop&w=800&q=80', tags: ['eyewear', 'polarized'] },
    { name: 'HydroSteel Insulated Flask 950ml', sku: 'FO-5001', cat: 'Fitness & Outdoors', brand: 'HydroSteel', price: 2999, compareAtPrice: 3699, costPrice: 1150, stock: 92, lowStockThreshold: 15, soldCount: 215, rating: 4.9, description: 'Double-wall vacuum-insulated 18/8 stainless steel water bottle keeping drinks ice-cold for 24 hours or piping hot for 12 hours. Leak-proof spout cap.', imageUrl: 'https://images.unsplash.com/photo-1602143407151-7111542de6e8?auto=format&fit=crop&w=800&q=80', tags: ['hydration', 'bottle'] },
    { name: 'CoreFlex Adjustable Kettlebell', sku: 'FO-5002', cat: 'Fitness & Outdoors', brand: 'CoreFlex', price: 12499, compareAtPrice: 14999, costPrice: 6600, stock: 4, lowStockThreshold: 8, soldCount: 39, rating: 4.7, description: 'Space-saving dial-adjustable kettlebell replacing 6 weights (3.5 to 18 kg) with a quick-lock steel core and powder-coated ergonomic grip handle.', imageUrl: 'https://images.unsplash.com/photo-1517836357463-d25dfeac3438?auto=format&fit=crop&w=800&q=80', tags: ['fitness', 'weights'] },
    { name: 'StudioAlign Cork Yoga Mat', sku: 'FO-5003', cat: 'Fitness & Outdoors', brand: 'StudioAlign', price: 5499, compareAtPrice: 6499, costPrice: 2200, stock: 31, lowStockThreshold: 10, soldCount: 71, rating: 4.8, description: 'Antimicrobial natural cork surface bonded to high-density recycled TPE cushioning with laser-etched alignment lines for stable, slip-free practice.', imageUrl: 'https://images.unsplash.com/photo-1601925260368-ae2f83cf8b7f?auto=format&fit=crop&w=800&q=80', tags: ['yoga', 'wellness'] },
    { name: 'AuraFlow Floral Cotton Midi Dress', sku: 'FA-4004', cat: 'Fashion & Apparel', brand: 'AuraFlow', price: 2499, compareAtPrice: 3499, costPrice: 1050, stock: 28, lowStockThreshold: 8, soldCount: 164, rating: 4.8, description: 'Breathable 100% cotton A-line midi dress with botanical print, side pockets, flared sleeves, and tailored waist tie. Sizes S, M, L, XL.', imageUrl: 'https://images.unsplash.com/photo-1595777457583-95e059d581b8?auto=format&fit=crop&w=800&q=80', tags: ['fashion', 'dress', 'midi', 'women', 'cotton'] },
    { name: 'RoyalWeave Embroidered Anarkali Kurta Dress', sku: 'FA-4005', cat: 'Fashion & Apparel', brand: 'RoyalWeave', price: 3899, compareAtPrice: 5499, costPrice: 1750, stock: 16, lowStockThreshold: 6, soldCount: 132, rating: 4.9, description: 'Festive georgette Anarkali ethnic dress with delicate zari neckline embroidery, soft lining, and matching dupatta. Sizes XS to XXL.', imageUrl: 'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=800&q=80', tags: ['fashion', 'dress', 'kurta', 'anarkali', 'ethnic', 'indian'] },
    { name: 'UrbanLine Linen Wrap Evening Dress', sku: 'FA-4006', cat: 'Fashion & Apparel', brand: 'UrbanLine', price: 3299, compareAtPrice: 4299, costPrice: 1400, stock: 22, lowStockThreshold: 7, soldCount: 89, rating: 4.7, description: 'Minimalist tailored wrap dress crafted from breathable linen blend with clean drape, concealed fastening, and day-to-evening silhouette. Sizes S to XL.', imageUrl: 'https://images.unsplash.com/photo-1515372039744-b8f02a3ae446?auto=format&fit=crop&w=800&q=80', tags: ['fashion', 'dress', 'evening', 'linen', 'women'] },
    { name: 'MonarchCraft Slim Fit Oxford Shirt', sku: 'FA-4007', cat: 'Fashion & Apparel', brand: 'MonarchCraft', price: 1899, compareAtPrice: 2699, costPrice: 780, stock: 34, lowStockThreshold: 10, soldCount: 118, rating: 4.6, description: 'Crisp long-staple cotton button-down Oxford shirt with spread collar, tailored slim fit, and wrinkle-resistant finish. Sizes M to XXL.', imageUrl: 'https://images.unsplash.com/photo-1602810318383-e386cc2a3ccf?auto=format&fit=crop&w=800&q=80', tags: ['fashion', 'shirt', 'men', 'formal', 'cotton'] },
    { name: 'NovaPhone 15 Pro 5G (256GB)', sku: 'MB-6001', cat: 'Smartphones & Mobiles', brand: 'NovaPhone', price: 69999, compareAtPrice: 79999, costPrice: 51000, stock: 18, lowStockThreshold: 5, soldCount: 146, rating: 4.9, description: 'Flagship 6.3" LTPO 120Hz OLED smartphone with pro triple-lens 50MP OIS camera system, titanium frame, 4nm chipset, 256GB storage, and all-day 5G battery.', imageUrl: 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=800&q=80', tags: ['phone', 'smartphone', 'mobile', '5g', 'flagship'] },
    { name: 'PixelLite 9a 5G Smartphone (128GB)', sku: 'MB-6002', cat: 'Smartphones & Mobiles', brand: 'PixelLite', price: 29999, compareAtPrice: 34999, costPrice: 21500, stock: 25, lowStockThreshold: 8, soldCount: 198, rating: 4.8, description: 'Clean Android 5G smartphone featuring 6.4" AMOLED display, night-mode 64MP camera, 8GB RAM, 128GB storage, IP67 water resistance, and 5000mAh battery.', imageUrl: 'https://images.unsplash.com/photo-1598327105666-5b89351aff97?auto=format&fit=crop&w=800&q=80', tags: ['phone', 'smartphone', 'mobile', '5g', 'android'] },
    { name: 'VoltMax Neo 5G Phone (128GB)', sku: 'MB-6003', cat: 'Smartphones & Mobiles', brand: 'VoltMax', price: 18999, compareAtPrice: 22999, costPrice: 13200, stock: 41, lowStockThreshold: 10, soldCount: 234, rating: 4.7, description: 'Value powerhouse 5G mobile with 6.67" 120Hz AMOLED display, 80W fast charging, 5500mAh battery, 8GB RAM, stereo speakers, and 50MP dual AI camera.', imageUrl: 'https://images.unsplash.com/photo-1565849904461-04a58ad377e0?auto=format&fit=crop&w=800&q=80', tags: ['phone', 'smartphone', 'mobile', '5g', 'value'] },
    { name: 'AeroTab Air 11" 5G Tablet / Phone Companion', sku: 'MB-6004', cat: 'Smartphones & Mobiles', brand: 'AeroTech', price: 24999, compareAtPrice: 28999, costPrice: 17400, stock: 9, lowStockThreshold: 10, soldCount: 74, rating: 4.6, description: 'Slim 11-inch 2K display cellular tablet with voice/SIM support, quad speakers, 8000mAh battery, and stylus compatibility for work and entertainment.', imageUrl: 'https://images.unsplash.com/photo-1580910051074-3eb694886505?auto=format&fit=crop&w=800&q=80', tags: ['phone', 'mobile', 'tablet', '5g', 'work'] },
  ];

  const products = rawProducts.map((p) => ({
    _id: stableId(`prod:${p.sku}`),
    name: p.name,
    sku: p.sku,
    slug: `${slugify(p.name)}-${p.sku.toLowerCase()}`,
    categoryId: catIdByName[p.cat],
    brand: p.brand,
    price: p.price,
    compareAtPrice: p.compareAtPrice,
    costPrice: p.costPrice,
    stock: p.stock,
    lowStockThreshold: p.lowStockThreshold,
    soldCount: p.soldCount,
    rating: p.rating,
    description: p.description,
    imageUrl: p.imageUrl,
    tags: p.tags,
    isActive: true,
    createdAt: new Date(now - 140 * day).toISOString(),
  }));

  const prodBySku = Object.fromEntries(products.map((p) => [p.sku, p]));

  const transactions = products.map((p) => ({
    _id: stableId(`txn:init:${p.sku}`),
    product: p._id,
    productName: p.name,
    sku: p.sku,
    type: 'initial_stock',
    quantityChange: p.stock + Math.min(p.soldCount, 20),
    previousStock: 0,
    newStock: p.stock + Math.min(p.soldCount, 20),
    referenceOrderNumber: '',
    reason: 'Initial warehouse inventory import',
    performedBy: { _id: admin._id, name: admin.name, email: admin.email, role: 'admin' },
    createdAt: new Date(now - 120 * day).toISOString(),
  }));

  const orderSpecs = [
    { orderNumber: 'ORD-2026-1001', user: c1, daysAgo: 170, status: 'Delivered', method: 'Card', cardLast4: '4242', items: [{ sku: 'EL-1001', quantity: 2 }, { sku: 'FO-5001', quantity: 2 }] },
    { orderNumber: 'ORD-2026-1002', user: c2, daysAgo: 142, status: 'Delivered', method: 'UPI', upiId: 'rahul@upi', items: [{ sku: 'EL-1003', quantity: 1 }, { sku: 'WO-2001', quantity: 1 }] },
    { orderNumber: 'ORD-2026-1003', user: c3, daysAgo: 118, status: 'Delivered', method: 'Card', cardLast4: '8819', items: [{ sku: 'WO-2002', quantity: 2 }, { sku: 'WO-2003', quantity: 2 }] },
    { orderNumber: 'ORD-2026-1004', user: c4, daysAgo: 88, status: 'Delivered', method: 'NetBanking', items: [{ sku: 'HK-3001', quantity: 2 }, { sku: 'HK-3002', quantity: 1 }] },
    { orderNumber: 'ORD-2026-1005', user: c1, daysAgo: 64, status: 'Delivered', method: 'Card', cardLast4: '4242', items: [{ sku: 'FA-4001', quantity: 3 }, { sku: 'FA-4002', quantity: 2 }] },
    { orderNumber: 'ORD-2026-1006', user: c2, daysAgo: 41, status: 'Delivered', method: 'Card', cardLast4: '1290', items: [{ sku: 'EL-1002', quantity: 2 }, { sku: 'FO-5003', quantity: 2 }] },
    { orderNumber: 'ORD-2026-1007', user: c3, daysAgo: 28, status: 'Shipped', method: 'UPI', upiId: 'ananya@okaxis', trackingNumber: 'CC-TRK-882410', items: [{ sku: 'EL-1003', quantity: 2 }, { sku: 'WO-2003', quantity: 1 }] },
    { orderNumber: 'ORD-2026-1008', user: c4, daysAgo: 15, status: 'Processing', method: 'Card', cardLast4: '7741', items: [{ sku: 'HK-3001', quantity: 1 }, { sku: 'FO-5002', quantity: 1 }] },
    { orderNumber: 'ORD-2026-1009', user: c1, daysAgo: 5, status: 'Confirmed', method: 'Card', cardLast4: '4242', items: [{ sku: 'EL-1001', quantity: 1 }, { sku: 'FA-4001', quantity: 1 }] },
    { orderNumber: 'ORD-2026-1010', user: c2, daysAgo: 2, status: 'Pending', method: 'UPI', upiId: 'rahul@upi', items: [{ sku: 'WO-2001', quantity: 1 }, { sku: 'FO-5001', quantity: 3 }] },
    { orderNumber: 'ORD-2026-1011', user: c3, daysAgo: 1, status: 'Pending', method: 'Card', cardLast4: '8819', items: [{ sku: 'FA-4003', quantity: 2 }, { sku: 'HK-3002', quantity: 1 }] },
    { orderNumber: 'ORD-2026-1012', user: c4, daysAgo: 9, status: 'Cancelled', method: 'Card', cardLast4: '7741', items: [{ sku: 'EL-1002', quantity: 1 }] },
  ];

  const flow = ['Pending', 'Confirmed', 'Processing', 'Shipped', 'Delivered'];
  const orders = orderSpecs.map((spec, i) => {
    const dt = new Date(now - spec.daysAgo * day);
    const items = spec.items.map((it) => {
      const pr = prodBySku[it.sku];
      return {
        product: pr._id,
        name: pr.name,
        sku: pr.sku,
        imageUrl: pr.imageUrl,
        price: pr.price,
        quantity: it.quantity,
        subtotal: Number((pr.price * it.quantity).toFixed(2)),
      };
    });
    const subtotal = Number(items.reduce((s, it) => s + it.subtotal, 0).toFixed(2));
    const shippingCost = subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE;
    const tax = Number((subtotal * GST_RATE).toFixed(2));
    const totalAmount = Number((subtotal + shippingCost + tax).toFixed(2));
    const paymentStatus = spec.status === 'Cancelled' ? 'Refunded' : 'Completed';
    const orderId = stableId(`order:${spec.orderNumber}`);
    const payment = {
      _id: stableId(`payment:${spec.orderNumber}`),
      order: orderId,
      user: spec.user._id,
      transactionId: `TXN-${20260001 + i}`,
      method: spec.method,
      amount: totalAmount,
      currency: 'INR',
      status: paymentStatus,
      cardLast4: spec.cardLast4 || '',
      upiId: spec.upiId || '',
      paidAt: dt.toISOString(),
    };

    const statusHistory = [];
    if (spec.status === 'Cancelled') {
      statusHistory.push(
        { status: 'Pending', note: 'Order placed and payment authorized.', updatedBy: { name: spec.user.name, role: 'customer' }, timestamp: dt.toISOString() },
        { status: 'Cancelled', note: 'Cancelled at customer request. Stock restored and payment refunded.', updatedBy: { name: admin.name, role: 'admin' }, timestamp: new Date(dt.getTime() + 5 * 3600e3).toISOString() }
      );
    } else {
      const idx = flow.indexOf(spec.status);
      for (let s = 0; s <= idx; s++) {
        statusHistory.push({
          status: flow[s],
          note: s === 0 ? 'Order received and verified.' : `Order moved to ${flow[s]} stage.`,
          updatedBy: s === 0 ? { name: spec.user.name, role: 'customer' } : { name: admin.name, role: 'admin' },
          timestamp: new Date(dt.getTime() + s * 14 * 3600e3).toISOString(),
        });
      }
    }

    return {
      _id: orderId,
      orderNumber: spec.orderNumber,
      user: { _id: spec.user._id, name: spec.user.name, email: spec.user.email, phone: spec.user.phone },
      userId: spec.user._id,
      items,
      subtotal,
      tax,
      shippingCost,
      totalAmount,
      status: spec.status,
      paymentStatus,
      payment,
      shippingAddress: { fullName: spec.user.name, phone: spec.user.phone, ...spec.user.address },
      trackingNumber: spec.trackingNumber || (['Shipped', 'Delivered'].includes(spec.status) ? `CC-TRK-${510000 + i * 317}` : ''),
      stockDeducted: true,
      stockRestored: spec.status === 'Cancelled',
      statusHistory,
      createdAt: dt.toISOString(),
      updatedAt: dt.toISOString(),
    };
  });

  // Record sample order deduction transactions
  orders.forEach((o) => {
    o.items.forEach((it) => {
      const pr = prodBySku[it.sku];
      transactions.push({
        _id: stableId(`txn:ord:${o.orderNumber}:${it.sku}`),
        product: pr._id,
        productName: pr.name,
        sku: pr.sku,
        type: 'order_deduction',
        quantityChange: -it.quantity,
        previousStock: pr.stock + it.quantity,
        newStock: pr.stock,
        referenceOrderNumber: o.orderNumber,
        reason: `Stock deducted for order ${o.orderNumber}`,
        performedBy: { _id: o.user._id, name: o.user.name, email: o.user.email, role: 'customer' },
        createdAt: o.createdAt,
      });
    });
  });

  return { users, categories, products, carts: new Map(), orders, transactions };
}

function getState() {
  if (!globalThis.__commerceCoreDemoState) {
    globalThis.__commerceCoreDemoState = createInitialState();
  }
  return globalThis.__commerceCoreDemoState;
}

function createServerlessDemoApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(securityHeaders);
  app.use(cors({ origin: true, credentials: true }));
  app.use(express.json({ limit: '2mb' }));
  app.use(sanitizeInput);
  const authLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 60, message: 'Too many authentication attempts. Please wait and try again.' });
  app.use('/api/auth', authLimiter);

  const auth = (req, res, next) => {
    const hdr = req.headers.authorization || '';
    if (!hdr.startsWith('Bearer ')) return res.status(401).json({ message: 'Authentication required. Please sign in.' });
    try {
      const decoded = jwt.verify(hdr.slice(7).trim(), JWT_SECRET);
      const state = getState();
      let user =
        state.users.find((u) => u._id === decoded.id) ||
        (decoded.email ? state.users.find((u) => u.email === String(decoded.email).toLowerCase()) : null);
      if (!user && decoded.id && decoded.email) {
        // Hydrate freshly registered customer across serverless instances/cold starts
        user = {
          _id: decoded.id,
          name: decoded.name || String(decoded.email).split('@')[0],
          email: String(decoded.email).toLowerCase(),
          passwordHash: '',
          role: decoded.role === 'admin' ? 'admin' : 'customer',
          phone: decoded.phone || '',
          address: {},
          isActive: true,
          createdAt: new Date().toISOString(),
        };
        state.users.push(user);
      }
      if (!user) return res.status(401).json({ message: 'User account no longer exists.' });
      if (!user.isActive) return res.status(403).json({ message: 'Account deactivated.' });
      req.user = user;
      return next();
    } catch {
      return res.status(401).json({ message: 'Invalid or expired session token.' });
    }
  };

  const adminOnly = (req, res, next) => {
    if (!req.user || req.user.role !== 'admin') return res.status(403).json({ message: 'Access denied. Admin role required.' });
    return next();
  };

  function getUserCartItems(req, userId) {
    const fromCookie = readDemoCartCookie(req, userId);
    if (fromCookie !== null) {
      getState().carts.set(userId, fromCookie);
      return fromCookie;
    }
    return getState().carts.get(userId) || [];
  }

  function saveUserCartItems(res, userId, items) {
    getState().carts.set(userId, items);
    writeDemoCartCookie(res, userId, items);
  }

  function getPopulatedCart(userId, overrideItems = null) {
    const state = getState();
    const catMap = new Map(state.categories.map((c) => [c._id, c]));
    const raw = overrideItems !== null ? overrideItems : (state.carts.get(userId) || []);
    const items = [];
    for (const it of raw) {
      const prod = state.products.find((p) => p._id === it.product && p.isActive);
      if (!prod) continue;
      items.push({
        product: sanitizeProduct(prod, catMap),
        quantity: it.quantity,
        subtotal: Number((prod.price * it.quantity).toFixed(2)),
        inStock: prod.stock >= it.quantity,
        maxStock: prod.stock,
      });
    }
    const itemCount = items.reduce((s, x) => s + x.quantity, 0);
    const subtotal = Number(items.reduce((s, x) => s + x.subtotal, 0).toFixed(2));
    const shippingCost = subtotal === 0 || subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE;
    const tax = Number((subtotal * GST_RATE).toFixed(2));
    return {
      items,
      itemCount,
      subtotal,
      shippingCost,
      tax,
      totalAmount: Number((subtotal + shippingCost + tax).toFixed(2)),
      hasStockIssue: items.some((x) => !x.inStock || x.maxStock === 0),
    };
  }

  // Health
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'CommerceCore E-Commerce OMS API',
      databaseMode: 'serverless-demo',
      note: 'Add MONGODB_URI in Vercel Environment Variables to connect persistent MongoDB Atlas.',
      timestamp: new Date().toISOString(),
    });
  });

  // Auth
  app.post('/api/auth/register', (req, res) => {
    const state = getState();
    const { name = '', email = '', password = '', phone = '' } = req.body;
    const cleanEmail = email.trim().toLowerCase();
    if (name.trim().length < 2) return res.status(400).json({ message: 'Name must be at least 2 characters.' });
    if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) return res.status(400).json({ message: 'Please enter a valid email address.' });
    if (password.length < 6) return res.status(400).json({ message: 'Password must be at least 6 characters.' });
    if (state.users.some((u) => u.email === cleanEmail)) return res.status(409).json({ message: 'An account with this email already exists.' });
    const user = { _id: oid(), name: name.trim(), email: cleanEmail, passwordHash: bcrypt.hashSync(password, 8), role: 'customer', phone: phone.trim(), address: {}, isActive: true, createdAt: new Date().toISOString() };
    state.users.push(user);
    return res.status(201).json({ message: 'Account created successfully.', token: signToken(user), user: sanitizeUser(user) });
  });

  app.post('/api/auth/login', (req, res) => {
    const cleanEmail = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const user = getState().users.find((u) => u.email === cleanEmail);
    if (!user || !bcrypt.compareSync(password, user.passwordHash)) return res.status(401).json({ message: 'Invalid email or password.' });
    if (!user.isActive) return res.status(403).json({ message: 'This account has been deactivated.' });
    return res.json({ message: 'Signed in successfully.', token: signToken(user), user: sanitizeUser(user) });
  });

  app.get('/api/auth/me', auth, (req, res) => res.json({ user: sanitizeUser(req.user) }));

  // Settings (single source of truth for GST, INR, shipping threshold)
  app.get('/api/settings/public', (_req, res) => {
    const state = getState();
    res.json({ config: getPublicStoreConfig(state.settings || {}) });
  });
  app.get('/api/settings', auth, adminOnly, (_req, res) => {
    const state = getState();
    const s = { ...STORE_DEFAULTS, ...(state.settings || {}) };
    res.json({ settings: s, config: getPublicStoreConfig(s) });
  });
  app.put('/api/settings', auth, adminOnly, (req, res) => {
    const state = getState();
    state.settings = { ...STORE_DEFAULTS, ...(state.settings || {}) };
    const allowed = ['storeName', 'gstRate', 'freeShippingThreshold', 'shippingFee', 'returnWindowDays', 'codEnabled'];
    for (const k of allowed) {
      if (req.body?.[k] !== undefined) state.settings[k] = req.body[k];
    }
    res.json({ message: 'Store settings updated successfully.', settings: state.settings, config: getPublicStoreConfig(state.settings) });
  });

  // Categories
  app.get('/api/categories', (req, res) => {
    const state = getState();
    const inc = req.query.includeInactive === 'true';
    const cats = state.categories.filter((c) => inc || c.isActive).map((c) => {
      const linked = state.products.filter((p) => p.categoryId === c._id);
      return { ...c, productCount: linked.length, totalStock: linked.reduce((s, p) => s + p.stock, 0) };
    });
    res.json({ categories: cats.sort((a, b) => a.name.localeCompare(b.name)) });
  });

  app.post('/api/categories', auth, adminOnly, (req, res) => {
    const state = getState();
    const name = String(req.body.name || '').trim();
    if (name.length < 2) return res.status(400).json({ message: 'Category name must be at least 2 characters.' });
    if (state.categories.some((c) => c.name.toLowerCase() === name.toLowerCase())) return res.status(409).json({ message: 'Category already exists.' });
    const cat = { _id: oid(), name, slug: slugify(name), description: req.body.description || '', icon: req.body.icon || 'Package', isActive: req.body.isActive !== false, createdAt: new Date().toISOString() };
    state.categories.push(cat);
    res.status(201).json({ message: 'Category created successfully.', category: cat });
  });

  app.put('/api/categories/:id', auth, adminOnly, (req, res) => {
    const cat = getState().categories.find((c) => c._id === req.params.id);
    if (!cat) return res.status(404).json({ message: 'Category not found.' });
    if (req.body.name !== undefined) { cat.name = req.body.name; cat.slug = slugify(req.body.name); }
    if (req.body.description !== undefined) cat.description = req.body.description;
    if (req.body.isActive !== undefined) cat.isActive = Boolean(req.body.isActive);
    res.json({ message: 'Category updated successfully.', category: cat });
  });

  app.delete('/api/categories/:id', auth, adminOnly, (req, res) => {
    const state = getState();
    const linked = state.products.filter((p) => p.categoryId === req.params.id).length;
    if (linked > 0) return res.status(400).json({ message: `Cannot delete category because ${linked} product(s) are assigned to it.` });
    const idx = state.categories.findIndex((c) => c._id === req.params.id);
    if (idx < 0) return res.status(404).json({ message: 'Category not found.' });
    state.categories.splice(idx, 1);
    res.json({ message: 'Category deleted successfully.' });
  });

  // Products
  app.get('/api/products', (req, res) => {
    const state = getState();
    const catMap = new Map(state.categories.map((c) => [c._id, c]));
    const { search, category, stockStatus, maxPrice, sort = 'newest', includeInactive = 'false' } = req.query;
    let list = state.products.filter((p) => includeInactive === 'true' || p.isActive);
    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter((p) => [p.name, p.sku, p.brand, p.description, ...(p.tags || [])].some((f) => String(f || '').toLowerCase().includes(q)));
      list.sort((a, b) => {
        const score = (p) => {
          const n = String(p.name || '').toLowerCase();
          const s = String(p.sku || '').toLowerCase();
          const br = String(p.brand || '').toLowerCase();
          if (s === q || n === q) return 0;
          if (n.includes(q)) return 1;
          if (s.includes(q) || br.includes(q)) return 2;
          if ((p.tags || []).some((t) => String(t).toLowerCase().includes(q))) return 3;
          return 4;
        };
        return score(a) - score(b);
      });
    }
    if (category && category !== 'all') {
      list = list.filter((p) => p.categoryId === category || catMap.get(p.categoryId)?.slug === category);
    }
    if (maxPrice) list = list.filter((p) => p.price <= Number(maxPrice));
    if (stockStatus === 'out_of_stock') list = list.filter((p) => p.stock <= 0);
    else if (stockStatus === 'low_stock') list = list.filter((p) => p.stock > 0 && p.stock <= p.lowStockThreshold);
    else if (stockStatus === 'in_stock') list = list.filter((p) => p.stock > p.lowStockThreshold);
    else if (stockStatus === 'available') list = list.filter((p) => p.stock > 0);
    if (sort === 'price_asc') list.sort((a, b) => a.price - b.price);
    else if (sort === 'price_desc') list.sort((a, b) => b.price - a.price);
    else if (sort === 'bestselling') list.sort((a, b) => b.soldCount - a.soldCount);
    else if (sort === 'name_asc') list.sort((a, b) => a.name.localeCompare(b.name));
    res.json({ products: list.map((p) => sanitizeProduct(p, catMap)), total: list.length, page: 1, pages: 1 });
  });

  app.get('/api/products/:id', (req, res) => {
    const state = getState();
    const catMap = new Map(state.categories.map((c) => [c._id, c]));
    const prod = state.products.find((p) => p._id === req.params.id);
    if (!prod) return res.status(404).json({ message: 'Product not found.' });
    res.json({ product: sanitizeProduct(prod, catMap) });
  });

  app.post('/api/products', auth, adminOnly, (req, res) => {
    const state = getState();
    const catMap = new Map(state.categories.map((c) => [c._id, c]));
    const sku = String(req.body.sku || '').toUpperCase().trim();
    if (!req.body.name || !sku || !req.body.category || !req.body.price) return res.status(400).json({ message: 'Name, SKU, category, and price are required.' });
    if (state.products.some((p) => p.sku === sku)) return res.status(409).json({ message: 'SKU already exists.' });
    const stock = Math.max(0, parseInt(req.body.stock || 0, 10));
    const prod = {
      _id: oid(),
      name: req.body.name.trim(),
      sku,
      slug: `${slugify(req.body.name)}-${sku.toLowerCase()}`,
      categoryId: req.body.category,
      brand: req.body.brand || 'CommerceCore',
      price: Number(req.body.price),
      compareAtPrice: req.body.compareAtPrice ? Number(req.body.compareAtPrice) : null,
      costPrice: Number(req.body.costPrice || 0),
      stock,
      lowStockThreshold: parseInt(req.body.lowStockThreshold ?? 10, 10),
      soldCount: 0,
      rating: 4.5,
      description: req.body.description || '',
      imageUrl: req.body.imageUrl || '',
      tags: [],
      isActive: req.body.isActive !== false,
      createdAt: new Date().toISOString(),
    };
    state.products.unshift(prod);
    state.transactions.unshift({ _id: oid(), product: prod._id, productName: prod.name, sku: prod.sku, type: 'initial_stock', quantityChange: stock, previousStock: 0, newStock: stock, referenceOrderNumber: '', reason: 'Initial stock on product creation', performedBy: sanitizeUser(req.user), createdAt: new Date().toISOString() });
    res.status(201).json({ message: 'Product added successfully.', product: sanitizeProduct(prod, catMap) });
  });

  app.put('/api/products/:id', auth, adminOnly, (req, res) => {
    const state = getState();
    const catMap = new Map(state.categories.map((c) => [c._id, c]));
    const prod = state.products.find((p) => p._id === req.params.id);
    if (!prod) return res.status(404).json({ message: 'Product not found.' });
    const prevStock = prod.stock;
    ['name', 'sku', 'description', 'brand', 'imageUrl', 'isActive'].forEach((k) => {
      if (req.body[k] !== undefined) prod[k] = k === 'sku' ? String(req.body[k]).toUpperCase() : req.body[k];
    });
    if (req.body.category) prod.categoryId = req.body.category;
    if (req.body.price !== undefined) prod.price = Number(req.body.price);
    if (req.body.compareAtPrice !== undefined) prod.compareAtPrice = req.body.compareAtPrice ? Number(req.body.compareAtPrice) : null;
    if (req.body.costPrice !== undefined) prod.costPrice = Number(req.body.costPrice);
    if (req.body.lowStockThreshold !== undefined) prod.lowStockThreshold = parseInt(req.body.lowStockThreshold, 10);
    if (req.body.stock !== undefined) {
      const next = parseInt(req.body.stock, 10);
      if (next !== prevStock) {
        prod.stock = Math.max(0, next);
        state.transactions.unshift({ _id: oid(), product: prod._id, productName: prod.name, sku: prod.sku, type: 'manual_adjustment', quantityChange: prod.stock - prevStock, previousStock: prevStock, newStock: prod.stock, referenceOrderNumber: '', reason: 'Stock updated from product editor', performedBy: sanitizeUser(req.user), createdAt: new Date().toISOString() });
      }
    }
    res.json({ message: 'Product updated successfully.', product: sanitizeProduct(prod, catMap) });
  });

  app.delete('/api/products/:id', auth, adminOnly, (req, res) => {
    const state = getState();
    const prod = state.products.find((p) => p._id === req.params.id);
    if (!prod) return res.status(404).json({ message: 'Product not found.' });
    prod.isActive = false;
    res.json({ message: `${prod.name} archived from storefront (order history preserved).`, archived: true, product: prod });
  });

  // Cart
  app.get('/api/cart', auth, (req, res) => {
    const items = getUserCartItems(req, req.user._id);
    res.json({ cart: getPopulatedCart(req.user._id, items) });
  });

  app.post('/api/cart/items', auth, (req, res) => {
    const state = getState();
    const body = req.body || {};
    const productId = String(body.productId || '').trim();
    const qty = parseInt(body.quantity ?? 1, 10);
    if (!productId) return res.status(400).json({ message: 'Product ID is required.' });
    if (!Number.isInteger(qty) || qty < 1) return res.status(400).json({ message: 'Quantity must be at least 1.' });

    const prod = state.products.find(
      (p) => (p._id === productId || p.sku === productId.toUpperCase()) && p.isActive
    );
    if (!prod) return res.status(404).json({ message: 'Product is not available.' });
    if (prod.stock <= 0) return res.status(400).json({ message: `${prod.name} is currently out of stock.` });

    const items = getUserCartItems(req, req.user._id).map((i) => ({ ...i }));
    const existing = items.find((i) => i.product === prod._id);
    const nextQty = (existing ? existing.quantity : 0) + qty;
    if (nextQty > prod.stock) return res.status(400).json({ message: `Only ${prod.stock} unit(s) of ${prod.name} available.` });
    if (existing) existing.quantity = nextQty;
    else items.push({ product: prod._id, quantity: nextQty });
    saveUserCartItems(res, req.user._id, items);
    res.json({ message: `${prod.name} added to cart.`, cart: getPopulatedCart(req.user._id, items) });
  });

  app.put('/api/cart/items/:productId', auth, (req, res) => {
    const state = getState();
    const qty = parseInt((req.body || {}).quantity, 10);
    if (!Number.isInteger(qty) || qty < 0) return res.status(400).json({ message: 'Quantity must be 0 or greater.' });
    const items = getUserCartItems(req, req.user._id).map((i) => ({ ...i }));
    if (qty === 0) {
      const next = items.filter((i) => i.product !== req.params.productId);
      saveUserCartItems(res, req.user._id, next);
      return res.json({ message: 'Item removed from cart.', cart: getPopulatedCart(req.user._id, next) });
    }
    const prod = state.products.find((p) => p._id === req.params.productId);
    if (!prod) return res.status(404).json({ message: 'Product not found.' });
    if (qty > prod.stock) return res.status(400).json({ message: `Only ${prod.stock} left in stock.` });
    const ex = items.find((i) => i.product === req.params.productId);
    if (!ex) return res.status(404).json({ message: 'Item not found in cart.' });
    ex.quantity = qty;
    saveUserCartItems(res, req.user._id, items);
    res.json({ message: 'Cart quantity updated.', cart: getPopulatedCart(req.user._id, items) });
  });

  app.delete('/api/cart/items/:productId', auth, (req, res) => {
    const items = getUserCartItems(req, req.user._id).filter((i) => i.product !== req.params.productId);
    saveUserCartItems(res, req.user._id, items);
    res.json({ message: 'Item removed from cart.', cart: getPopulatedCart(req.user._id, items) });
  });

  app.delete('/api/cart', auth, (req, res) => {
    saveUserCartItems(res, req.user._id, []);
    res.json({ message: 'Cart cleared.', cart: getPopulatedCart(req.user._id, []) });
  });

  // Payment config (Razorpay / Direct UPI / Simulation)
  app.get('/api/orders/payment-config', (_req, res) => {
    res.json({
      mode: getPaymentProviderMode(),
      razorpayKeyId: process.env.RAZORPAY_KEY_ID || '',
      merchantUpiId: (process.env.MERCHANT_UPI_ID || '').trim(),
      merchantName: (process.env.MERCHANT_NAME || 'CommerceCore India').trim(),
      supportedMethods: ['UPI', 'Card', 'NetBanking', 'COD'],
    });
  });

  app.post('/api/orders/razorpay/create', auth, (_req, res) => {
    if (getPaymentProviderMode() !== 'razorpay') {
      return res.status(400).json({
        message: 'Razorpay is not configured yet. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Vercel Environment Variables.',
      });
    }
    return res.status(400).json({ message: 'Connect MONGODB_URI in Vercel to finalize live Razorpay orders.' });
  });

  // Orders
  app.post('/api/orders', auth, (req, res) => {
    const state = getState();
    const {
      shippingAddress = {},
      paymentMethod = 'Card',
      paymentDetails = {},
      simulateFailure = false,
      idempotencyKey = '',
    } = req.body || {};

    const cleanIdempotencyKey = String(req.headers['idempotency-key'] || idempotencyKey || '').trim().slice(0, 128);
    if (cleanIdempotencyKey) {
      const existing = state.orders.find((o) => o.userId === req.user._id && o.idempotencyKey === cleanIdempotencyKey);
      if (existing) {
        return res.status(200).json({ message: `Order ${existing.orderNumber} already placed.`, order: existing, duplicatePrevented: true });
      }
    }

    const raw = getUserCartItems(req, req.user._id);
    if (!raw.length) return res.status(400).json({ message: 'Your shopping cart is empty.' });

    if (paymentMethod === 'Card') {
      const rawCard = String(paymentDetails.cardNumber || '').replace(/\D+/g, '');
      if (rawCard.length < 13 || rawCard.length > 19) {
        return res.status(400).json({ message: 'Please enter a valid 13–16 digit card number.' });
      }
    } else if (paymentMethod === 'UPI') {
      const cleanUpi = String(paymentDetails.upiId || '').trim();
      if (!/^[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}$/.test(cleanUpi)) {
        return res.status(400).json({ message: 'Please enter a valid UPI ID (e.g. name@okaxis or name@ybl).' });
      }
    }

    if (simulateFailure && STORE_DEFAULTS.allowSimulatedPaymentFailure) return res.status(402).json({ message: 'Payment authorization failed. Inventory was not reduced.', paymentStatus: 'Failed' });

    const orderItems = [];
    for (const ci of raw) {
      const pr = state.products.find((p) => p._id === ci.product && p.isActive);
      if (!pr || pr.stock < ci.quantity) return res.status(409).json({ message: `Insufficient stock for ${pr ? pr.name : 'requested item'}.` });
      orderItems.push({ product: pr._id, name: pr.name, sku: pr.sku, imageUrl: pr.imageUrl, price: pr.price, quantity: ci.quantity, subtotal: Number((pr.price * ci.quantity).toFixed(2)) });
    }

    const subtotal = Number(orderItems.reduce((s, it) => s + it.subtotal, 0).toFixed(2));
    const shippingCost = subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE;
    const tax = Number((subtotal * GST_RATE).toFixed(2));
    const totalAmount = Number((subtotal + shippingCost + tax).toFixed(2));
    const isCOD = paymentMethod === 'COD';
    const isDirectUpiPending = paymentMethod === 'UPI' && getPaymentProviderMode() === 'direct-upi';
    const cleanUtr = String(paymentDetails.utrNumber || '').trim().replace(/[^a-zA-Z0-9]/g, '').slice(0, 24);
    if (isDirectUpiPending && cleanUtr.length < 8) {
      return res.status(400).json({ message: 'Please enter the UPI Transaction / UTR Reference Number after paying.' });
    }
    const orderNumber = `ORD-${new Date().getFullYear()}-${crypto.randomInt(2000, 9999)}`;
    const nowIso = new Date().toISOString();
    const orderId = oid();

    orderItems.forEach((it) => {
      const pr = state.products.find((p) => p._id === it.product);
      const prev = pr.stock;
      pr.stock -= it.quantity;
      pr.soldCount += it.quantity;
      state.transactions.unshift({ _id: oid(), product: pr._id, productName: pr.name, sku: pr.sku, type: 'order_deduction', quantityChange: -it.quantity, previousStock: prev, newStock: pr.stock, referenceOrderNumber: orderNumber, reason: `Automatic stock deduction for order ${orderNumber}`, performedBy: sanitizeUser(req.user), createdAt: nowIso });
    });

    const { cardLast4, upiId } = sanitizePaymentDetails(paymentMethod, paymentDetails);
    const payment = {
      _id: oid(),
      order: orderId,
      user: req.user._id,
      transactionId: isDirectUpiPending && cleanUtr ? `UTR-${cleanUtr}` : `TXN-${Date.now().toString().slice(-8)}`,
      method: paymentMethod,
      amount: totalAmount,
      currency: 'INR',
      status: isCOD || isDirectUpiPending ? 'Pending' : 'Completed',
      cardLast4,
      upiId,
      paidAt: isCOD || isDirectUpiPending ? null : nowIso,
    };

    const order = {
      _id: orderId,
      orderNumber,
      ...(cleanIdempotencyKey ? { idempotencyKey: cleanIdempotencyKey } : {}),
      user: { _id: req.user._id, name: req.user.name, email: req.user.email, phone: req.user.phone },
      userId: req.user._id,
      items: orderItems,
      subtotal,
      tax,
      shippingCost,
      totalAmount,
      status: isCOD || isDirectUpiPending ? 'Pending' : 'Confirmed',
      paymentStatus: isCOD || isDirectUpiPending ? 'Pending' : 'Completed',
      payment,
      shippingAddress: { ...shippingAddress, country: shippingAddress.country || 'India' },
      trackingNumber: '',
      stockDeducted: true,
      stockRestored: false,
      statusHistory: [
        { status: 'Pending', note: 'Order created from customer checkout.', updatedBy: { name: req.user.name, role: 'customer' }, timestamp: nowIso },
        ...(isCOD || isDirectUpiPending ? [] : [{ status: 'Confirmed', note: `Payment confirmed via ${paymentMethod}. Inventory automatically deducted.`, updatedBy: { name: req.user.name, role: 'customer' }, timestamp: nowIso }]),
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    state.orders.unshift(order);
    saveUserCartItems(res, req.user._id, []);
    res.status(201).json({ message: `Order ${orderNumber} placed successfully!`, order });
  });

  app.get('/api/orders/my', auth, (req, res) => {
    res.json({ orders: getState().orders.filter((o) => o.userId === req.user._id) });
  });

  app.get('/api/orders/track/:orderNumber', auth, (req, res) => {
    const num = req.params.orderNumber.trim().toUpperCase();
    const order = getState().orders.find((o) => o.orderNumber === num);
    if (!order) return res.status(404).json({ message: `No order found matching "${num}".` });
    if (req.user.role !== 'admin' && order.userId !== req.user._id) return res.status(403).json({ message: 'Access denied.' });
    res.json({ order });
  });

  app.get('/api/orders', auth, adminOnly, (req, res) => {
    let list = [...getState().orders];
    if (req.query.status && req.query.status !== 'all') list = list.filter((o) => o.status === req.query.status);
    if (req.query.search && req.query.search.trim()) {
      const q = req.query.search.trim().toLowerCase();
      list = list.filter((o) => [o.orderNumber, o.trackingNumber, o.shippingAddress?.fullName].some((f) => String(f || '').toLowerCase().includes(q)));
    }
    res.json({ orders: list });
  });

  function restoreOrderStock(order, actor) {
    if (!order.stockDeducted || order.stockRestored) return;
    const state = getState();
    order.items.forEach((it) => {
      const pr = state.products.find((p) => p._id === it.product);
      if (pr) {
        const prev = pr.stock;
        pr.stock += it.quantity;
        pr.soldCount = Math.max(0, pr.soldCount - it.quantity);
        state.transactions.unshift({ _id: oid(), product: pr._id, productName: pr.name, sku: pr.sku, type: 'order_cancellation_restore', quantityChange: it.quantity, previousStock: prev, newStock: pr.stock, referenceOrderNumber: order.orderNumber, reason: `Stock restored after cancellation of ${order.orderNumber}`, performedBy: sanitizeUser(actor), createdAt: new Date().toISOString() });
      }
    });
    order.stockRestored = true;
    if (order.paymentStatus === 'Completed') {
      order.paymentStatus = 'Refunded';
      order.payment.status = 'Refunded';
    }
  }

  app.patch('/api/orders/:id/status', auth, adminOnly, (req, res) => {
    const order = getState().orders.find((o) => o._id === req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found.' });
    const { status, trackingNumber, note } = req.body;
    if (!ORDER_STATUSES.includes(status)) return res.status(400).json({ message: 'Invalid order status.' });
    if (order.status === 'Cancelled' && status !== 'Cancelled') return res.status(400).json({ message: 'Cancelled orders cannot be reopened.' });
    const prev = order.status;
    order.status = status;
    if (trackingNumber && trackingNumber.trim()) order.trackingNumber = trackingNumber.trim();
    else if (status === 'Shipped' && !order.trackingNumber) order.trackingNumber = `CC-TRK-${crypto.randomInt(100000, 999999)}`;
    if (status === 'Cancelled' && prev !== 'Cancelled') restoreOrderStock(order, req.user);
    order.statusHistory.push({ status, note: note || `Order status updated from ${prev} to ${status}.`, updatedBy: { name: req.user.name, role: 'admin' }, timestamp: new Date().toISOString() });
    res.json({ message: `Order ${order.orderNumber} updated to ${status}.`, order });
  });

  app.post('/api/orders/:id/cancel', auth, (req, res) => {
    const order = getState().orders.find((o) => o._id === req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found.' });
    if (req.user.role !== 'admin' && order.userId !== req.user._id) return res.status(403).json({ message: 'Access denied.' });
    if (!['Pending', 'Confirmed'].includes(order.status)) return res.status(400).json({ message: `Orders in "${order.status}" status cannot be cancelled online.` });
    order.status = 'Cancelled';
    restoreOrderStock(order, req.user);
    order.statusHistory.push({ status: 'Cancelled', note: req.body.reason || 'Cancelled by customer. Inventory restored.', updatedBy: { name: req.user.name, role: req.user.role }, timestamp: new Date().toISOString() });
    res.json({ message: `Order ${order.orderNumber} cancelled and stock restored.`, order });
  });

  // Inventory
  app.get('/api/inventory/summary', auth, adminOnly, (_req, res) => {
    const state = getState();
    const catMap = new Map(state.categories.map((c) => [c._id, c]));
    const products = [...state.products].sort((a, b) => a.stock - b.stock).map((p) => sanitizeProduct(p, catMap));
    const lowStockProducts = products.filter((p) => p.stock > 0 && p.stock <= p.lowStockThreshold);
    const outOfStockProducts = products.filter((p) => p.stock === 0);
    res.json({
      summary: {
        totalProducts: products.length,
        totalUnits: products.reduce((s, p) => s + p.stock, 0),
        totalInventoryValue: Number(products.reduce((s, p) => s + p.stock * (p.costPrice || p.price * 0.6), 0).toFixed(2)),
        retailValue: Number(products.reduce((s, p) => s + p.stock * p.price, 0).toFixed(2)),
        lowStockCount: lowStockProducts.length,
        outOfStockCount: outOfStockProducts.length,
        totalTransactions: state.transactions.length,
      },
      lowStockProducts,
      outOfStockProducts,
      products,
    });
  });

  app.post('/api/inventory/adjust', auth, adminOnly, (req, res) => {
    const state = getState();
    const catMap = new Map(state.categories.map((c) => [c._id, c]));
    const { productId, type, reason } = req.body;
    const change = parseInt(req.body.quantityChange, 10);
    const pr = state.products.find((p) => p._id === productId);
    if (!pr) return res.status(404).json({ message: 'Product not found.' });
    if (!change || pr.stock + change < 0) return res.status(400).json({ message: `Invalid adjustment. Current available stock is ${pr.stock}.` });
    const prev = pr.stock;
    pr.stock += change;
    const txn = { _id: oid(), product: pr._id, productName: pr.name, sku: pr.sku, type, quantityChange: change, previousStock: prev, newStock: pr.stock, referenceOrderNumber: '', reason: reason || 'Manual adjustment', performedBy: sanitizeUser(req.user), createdAt: new Date().toISOString() };
    state.transactions.unshift(txn);
    res.json({ message: `Inventory updated for ${pr.name} (${prev} → ${pr.stock}).`, product: sanitizeProduct(pr, catMap), transaction: txn });
  });

  app.get('/api/inventory/transactions', auth, adminOnly, (req, res) => {
    let list = [...getState().transactions];
    if (req.query.type && req.query.type !== 'all') list = list.filter((t) => t.type === req.query.type);
    res.json({ transactions: list.slice(0, 150) });
  });

  // Customers
  app.get('/api/customers', auth, adminOnly, (req, res) => {
    const state = getState();
    let list = state.users.filter((u) => u.role === 'customer');
    if (req.query.search && req.query.search.trim()) {
      const q = req.query.search.trim().toLowerCase();
      list = list.filter((u) => [u.name, u.email, u.phone].some((f) => String(f || '').toLowerCase().includes(q)));
    }
    const enriched = list.map((u) => {
      const ords = state.orders.filter((o) => o.userId === u._id);
      return {
        ...sanitizeUser(u),
        orderCount: ords.length,
        totalSpent: Number(ords.filter((o) => o.status !== 'Cancelled').reduce((s, o) => s + o.totalAmount, 0).toFixed(2)),
        lastOrderDate: ords[0]?.createdAt || null,
      };
    });
    res.json({ customers: enriched });
  });

  app.get('/api/customers/:id', auth, adminOnly, (req, res) => {
    const state = getState();
    const cust = state.users.find((u) => u._id === req.params.id && u.role === 'customer');
    if (!cust) return res.status(404).json({ message: 'Customer not found.' });
    res.json({ customer: sanitizeUser(cust), orders: state.orders.filter((o) => o.userId === cust._id) });
  });

  app.patch('/api/customers/:id/status', auth, adminOnly, (req, res) => {
    const cust = getState().users.find((u) => u._id === req.params.id && u.role === 'customer');
    if (!cust) return res.status(404).json({ message: 'Customer not found.' });
    cust.isActive = Boolean(req.body.isActive);
    res.json({ message: `Customer ${cust.name} ${cust.isActive ? 'activated' : 'deactivated'}.`, customer: sanitizeUser(cust) });
  });

  // Analytics
  app.get('/api/analytics/dashboard', auth, adminOnly, (_req, res) => {
    const state = getState();
    const catMap = new Map(state.categories.map((c) => [c._id, c]));
    const activeOrders = state.orders.filter((o) => o.status !== 'Cancelled');
    const totalRevenue = Number(activeOrders.reduce((s, o) => s + o.totalAmount, 0).toFixed(2));
    const products = state.products.map((p) => sanitizeProduct(p, catMap));

    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const now = new Date();
    const buckets = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      buckets.push({ key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, month: `${monthNames[d.getMonth()]} ${String(d.getFullYear()).slice(-2)}`, revenue: 0, orders: 0 });
    }
    const bMap = Object.fromEntries(buckets.map((b) => [b.key, b]));
    activeOrders.forEach((o) => {
      const dt = new Date(o.createdAt);
      const k = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      if (bMap[k]) { bMap[k].revenue = Number((bMap[k].revenue + o.totalAmount).toFixed(2)); bMap[k].orders += 1; }
    });

    const catRev = {};
    state.categories.forEach((c) => { catRev[c.name] = 0; });
    activeOrders.forEach((o) => o.items.forEach((it) => {
      const pr = state.products.find((p) => p._id === it.product);
      const cn = catMap.get(pr?.categoryId)?.name || 'Other';
      catRev[cn] = Number(((catRev[cn] || 0) + it.subtotal).toFixed(2));
    }));

    res.json({
      kpis: {
        totalRevenue,
        avgOrderValue: activeOrders.length ? Number((totalRevenue / activeOrders.length).toFixed(2)) : 0,
        totalOrders: state.orders.length,
        pendingOrders: state.orders.filter((o) => o.status === 'Pending').length,
        totalProducts: products.length,
        totalCustomers: state.users.filter((u) => u.role === 'customer').length,
        lowStockCount: products.filter((p) => p.stock > 0 && p.stock <= p.lowStockThreshold).length,
        outOfStockCount: products.filter((p) => p.stock === 0).length,
      },
      monthlySales: buckets,
      categorySales: Object.entries(catRev).map(([name, revenue]) => ({ name, revenue })).sort((a, b) => b.revenue - a.revenue),
      bestSellingProducts: [...products].sort((a, b) => b.soldCount - a.soldCount).slice(0, 6).map((p) => ({
        _id: p._id, name: p.name, sku: p.sku, category: p.category?.name || 'General', price: p.price, stock: p.stock, soldCount: p.soldCount, revenue: Number((p.price * p.soldCount).toFixed(2)), imageUrl: p.imageUrl, stockStatus: p.stockStatus,
      })),
      lowStockProducts: products.filter((p) => p.stock <= p.lowStockThreshold).sort((a, b) => a.stock - b.stock).slice(0, 10),
      recentOrders: state.orders.slice(0, 8),
    });
  });

  // Reports
  app.get('/api/reports/sales', auth, adminOnly, (req, res) => {
    let orders = [...getState().orders];
    if (req.query.startDate) orders = orders.filter((o) => new Date(o.createdAt) >= new Date(req.query.startDate));
    if (req.query.endDate) {
      const end = new Date(req.query.endDate); end.setHours(23, 59, 59, 999);
      orders = orders.filter((o) => new Date(o.createdAt) <= end);
    }
    const active = orders.filter((o) => o.status !== 'Cancelled');
    const grossSales = Number(active.reduce((s, o) => s + o.totalAmount, 0).toFixed(2));
    res.json({
      summary: {
        totalOrders: orders.length,
        completedOrders: active.length,
        cancelledOrders: orders.length - active.length,
        grossSales,
        avgOrderValue: active.length ? Number((grossSales / active.length).toFixed(2)) : 0,
        unitsSold: active.reduce((s, o) => s + o.items.reduce((a, b) => a + b.quantity, 0), 0),
      },
      rows: orders.map((o) => ({
        _id: o._id, orderNumber: o.orderNumber, date: o.createdAt, customerName: o.user?.name || '', customerEmail: o.user?.email || '',
        itemCount: o.items.reduce((a, b) => a + b.quantity, 0), subtotal: o.subtotal, tax: o.tax, shippingCost: o.shippingCost, totalAmount: o.totalAmount, status: o.status, paymentMethod: o.payment?.method || 'Card', paymentStatus: o.paymentStatus,
      })),
    });
  });

  app.get('/api/reports/inventory', auth, adminOnly, (req, res) => {
    const state = getState();
    const catMap = new Map(state.categories.map((c) => [c._id, c]));
    let rows = state.products.map((p) => {
      const unitCost = p.costPrice || Number((p.price * 0.55).toFixed(2));
      return {
        _id: p._id, sku: p.sku, name: p.name, category: catMap.get(p.categoryId)?.name || 'General', price: p.price, costPrice: unitCost, stock: p.stock, lowStockThreshold: p.lowStockThreshold, soldCount: p.soldCount, stockStatus: stockStatusOf(p), costValue: Number((p.stock * unitCost).toFixed(2)), retailValue: Number((p.stock * p.price).toFixed(2)),
      };
    }).sort((a, b) => a.stock - b.stock);
    if (req.query.status === 'low') rows = rows.filter((r) => r.stockStatus === 'Low Stock');
    else if (req.query.status === 'out') rows = rows.filter((r) => r.stockStatus === 'Out of Stock');
    else if (req.query.status === 'in') rows = rows.filter((r) => r.stockStatus === 'In Stock');
    res.json({
      summary: {
        totalSkus: rows.length,
        totalUnits: rows.reduce((s, r) => s + r.stock, 0),
        totalCostValue: Number(rows.reduce((s, r) => s + r.costValue, 0).toFixed(2)),
        totalRetailValue: Number(rows.reduce((s, r) => s + r.retailValue, 0).toFixed(2)),
      },
      rows,
    });
  });

  // CommerceCore Intelligence AI endpoints
  app.post('/api/ai/admin/copilot', auth, adminOnly, async (req, res) => {
    try {
      const query = String(req.body?.query || '').trim();
      const history = Array.isArray(req.body?.history) ? req.body.history : [];
      if (!query) return res.status(400).json({ message: 'Please enter a question for the AI Copilot.' });
      const state = getState();
      const catMap = new Map(state.categories.map((c) => [c._id, c]));
      const products = state.products.map((p) => sanitizeProduct(p, catMap));
      const customers = state.users.filter((u) => u.role === 'customer');
      const snapshot = buildAdminSnapshot({ products, orders: state.orders, customers });
      const result = await runAdminCopilot({ query, history, snapshot });
      return res.json(result);
    } catch (err) {
      return res.status(500).json({ message: err.message || 'AI Copilot failed.' });
    }
  });

  app.post('/api/ai/assistant', async (req, res) => {
    try {
      const query = String(req.body?.query || '').trim();
      const history = Array.isArray(req.body?.history) ? req.body.history : [];
      if (!query) return res.status(400).json({ message: 'Please ask a question about products, budgets, shipping, or orders.' });
      const state = getState();
      const catMap = new Map(state.categories.map((c) => [c._id, c]));
      const products = state.products.filter((p) => p.isActive).map((p) => sanitizeProduct(p, catMap));

      let customerOrders = null;
      const hdr = req.headers.authorization || '';
      if (hdr.startsWith('Bearer ')) {
        try {
          const decoded = jwt.verify(hdr.slice(7).trim(), JWT_SECRET);
          customerOrders = state.orders.filter((o) => o.userId === decoded.id);
        } catch {
          customerOrders = null;
        }
      }
      const result = await runCustomerAssistant({
        query,
        history,
        products,
        customerOrders,
        settings: { ...STORE_DEFAULTS, ...(state.settings || {}) },
      });
      return res.json(result);
    } catch (err) {
      return res.status(500).json({ message: err.message || 'Shopping assistant failed.' });
    }
  });

  // Intelligence ML endpoints (Forecasting, Fraud Detection, Smart Recommendations)
  app.get('/api/intelligence/forecast', auth, adminOnly, async (req, res) => {
    const state = getState();
    const catMap = new Map(state.categories.map((c) => [c._id, c]));
    const products = state.products.map((p) => sanitizeProduct(p, catMap));
    const result = await computeForecast({ days: req.query.days || 30, products, orders: state.orders });
    res.json(result);
  });

  app.get('/api/intelligence/fraud', auth, adminOnly, async (_req, res) => {
    const result = await computeFraudScores({ orders: getState().orders });
    res.json(result);
  });

  app.get('/api/intelligence/recommendations', async (req, res) => {
    const state = getState();
    const catMap = new Map(state.categories.map((c) => [c._id, c]));
    const products = state.products.filter((p) => p.isActive).map((p) => sanitizeProduct(p, catMap));
    const productId = req.query.productId ? String(req.query.productId) : null;
    const limit = Math.min(8, Math.max(1, parseInt(req.query.limit || '4', 10)));
    let purchasedIds = [];
    const hdr = req.headers.authorization || '';
    if (hdr.startsWith('Bearer ')) {
      try {
        const decoded = jwt.verify(hdr.slice(7).trim(), JWT_SECRET);
        purchasedIds = state.orders
          .filter((o) => o.userId === decoded.id && o.status !== 'Cancelled')
          .flatMap((o) => (o.items || []).map((it) => String(it.product)));
      } catch {
        purchasedIds = [];
      }
    }
    const result = await computeRecommendations({
      productId,
      purchasedIds,
      limit,
      products,
      orders: state.orders.filter((o) => o.status !== 'Cancelled'),
    });
    res.json(result);
  });

  app.use('/api', (req, res) => res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` }));
  return app;
}

module.exports = { createServerlessDemoApp };
