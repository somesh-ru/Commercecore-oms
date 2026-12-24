const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

const JWT_SECRET = process.env.JWT_SECRET || 'commercecore_vercel_demo_secret_2026';
const ORDER_STATUSES = ['Pending', 'Confirmed', 'Processing', 'Shipped', 'Delivered', 'Cancelled'];

function oid() {
  return crypto.randomBytes(12).toString('hex');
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
  return jwt.sign({ id: u._id, role: u.role, email: u.email }, JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
}

function createInitialState() {
  const adminHash = bcrypt.hashSync('Admin@123', 8);
  const custHash = bcrypt.hashSync('Customer@123', 8);
  const now = Date.now();
  const day = 1000 * 60 * 60 * 24;

  const admin = {
    _id: oid(),
    name: 'Sarah Mitchell',
    email: 'admin@commercecore.com',
    passwordHash: adminHash,
    role: 'admin',
    phone: '+1 (555) 201-4400',
    address: { street: '450 Commerce Plaza, Suite 900', city: 'Seattle', state: 'WA', postalCode: '98101', country: 'United States' },
    isActive: true,
    createdAt: new Date(now - 180 * day).toISOString(),
  };

  const c1 = {
    _id: oid(),
    name: 'Priya Sharma',
    email: 'priya@example.com',
    passwordHash: custHash,
    role: 'customer',
    phone: '+1 (555) 392-8812',
    address: { street: '742 Evergreen Terrace', city: 'Austin', state: 'TX', postalCode: '78701', country: 'United States' },
    isActive: true,
    createdAt: new Date(now - 175 * day).toISOString(),
  };
  const c2 = {
    _id: oid(),
    name: 'Rahul Verma',
    email: 'rahul@example.com',
    passwordHash: custHash,
    role: 'customer',
    phone: '+1 (555) 614-2930',
    address: { street: '188 Market Street, Apt 4B', city: 'San Francisco', state: 'CA', postalCode: '94105', country: 'United States' },
    isActive: true,
    createdAt: new Date(now - 150 * day).toISOString(),
  };
  const c3 = {
    _id: oid(),
    name: 'Ananya Patel',
    email: 'ananya@example.com',
    passwordHash: custHash,
    role: 'customer',
    phone: '+1 (555) 845-1029',
    address: { street: '920 Peachtree St NE', city: 'Atlanta', state: 'GA', postalCode: '30309', country: 'United States' },
    isActive: true,
    createdAt: new Date(now - 120 * day).toISOString(),
  };
  const c4 = {
    _id: oid(),
    name: 'Daniel Brooks',
    email: 'daniel@example.com',
    passwordHash: custHash,
    role: 'customer',
    phone: '+1 (555) 472-9910',
    address: { street: '310 Michigan Ave', city: 'Chicago', state: 'IL', postalCode: '60604', country: 'United States' },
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
  ].map((c) => ({ _id: oid(), ...c, slug: slugify(c.name), isActive: true, createdAt: new Date(now - 180 * day).toISOString() }));

  const catIdByName = Object.fromEntries(categories.map((c) => [c.name, c._id]));

  const rawProducts = [
    { name: 'AeroSound Pro Wireless Headphones', sku: 'EL-1001', cat: 'Electronics', brand: 'AeroSound', price: 199.99, compareAtPrice: 249.99, costPrice: 112, stock: 42, lowStockThreshold: 10, soldCount: 128, rating: 4.8, description: 'Active noise-canceling over-ear headphones with 40-hour battery life, multipoint Bluetooth 5.3 connectivity, spatial audio tuning, and plush memory foam ear cushions.', imageUrl: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=800&q=80', tags: ['wireless', 'audio', 'bestseller'] },
    { name: 'PulseTrack Series 5 Smartwatch', sku: 'EL-1002', cat: 'Electronics', brand: 'PulseTrack', price: 279.0, compareAtPrice: 329.0, costPrice: 158, stock: 6, lowStockThreshold: 10, soldCount: 94, rating: 4.7, description: 'AMOLED health and productivity smartwatch with built-in GPS, continuous heart-rate monitoring, sleep insights, 5ATM water resistance, and 7-day battery performance.', imageUrl: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=800&q=80', tags: ['smartwatch', 'gps'] },
    { name: 'UltraView 27" 4K IPS Monitor', sku: 'EL-1003', cat: 'Electronics', brand: 'UltraView', price: 429.0, compareAtPrice: 499.0, costPrice: 265, stock: 19, lowStockThreshold: 6, soldCount: 62, rating: 4.9, description: 'Factory-calibrated 27-inch 4K UHD monitor with 99% sRGB coverage, USB-C 65W power delivery, ergonomic tilt-swivel stand, and ultra-thin bezel design.', imageUrl: 'https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?auto=format&fit=crop&w=800&q=80', tags: ['monitor', '4k'] },
    { name: 'TactileKey 75% Mechanical Keyboard', sku: 'WO-2001', cat: 'Workspace & Office', brand: 'KeyCraft', price: 139.0, compareAtPrice: 169.0, costPrice: 68, stock: 8, lowStockThreshold: 12, soldCount: 112, rating: 4.8, description: 'Hot-swappable wireless mechanical keyboard with CNC aluminum frame, PBT keycaps, gasket mount dampening, and seamless switching across three devices.', imageUrl: 'https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=800&q=80', tags: ['keyboard', 'workspace'] },
    { name: 'ErgoLift Mesh Office Chair', sku: 'WO-2002', cat: 'Workspace & Office', brand: 'ErgoLift', price: 349.0, compareAtPrice: 420.0, costPrice: 205, stock: 14, lowStockThreshold: 5, soldCount: 48, rating: 4.6, description: 'Breathable full-mesh executive task chair with dynamic lumbar support, 4D adjustable armrests, synchronous tilt lock, and heavy-duty silent casters.', imageUrl: 'https://images.unsplash.com/photo-1580480055273-228ff5388ef8?auto=format&fit=crop&w=800&q=80', tags: ['chair', 'ergonomic'] },
    { name: 'LumenDesk Architect LED Lamp', sku: 'WO-2003', cat: 'Workspace & Office', brand: 'LumenDesk', price: 74.5, compareAtPrice: 89.0, costPrice: 34, stock: 54, lowStockThreshold: 10, soldCount: 83, rating: 4.5, description: 'Stepless dimming and color temperature control desk lamp featuring anti-glare optics, brushed aluminum articulated arm, and integrated memory settings.', imageUrl: 'https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=800&q=80', tags: ['lighting', 'desk'] },
    { name: 'BaristaFlow Espresso Maker', sku: 'HK-3001', cat: 'Home & Kitchen', brand: 'BaristaFlow', price: 299.0, compareAtPrice: 369.0, costPrice: 175, stock: 5, lowStockThreshold: 8, soldCount: 76, rating: 4.8, description: '15-bar compact stainless steel espresso machine with PID thermal precision, commercial steam wand for microfoam, and rapid 30-second heat-up.', imageUrl: 'https://images.unsplash.com/photo-1517668808822-9ebb02f2a0e6?auto=format&fit=crop&w=800&q=80', tags: ['coffee', 'espresso'] },
    { name: 'PureAir HEPA Smart Purifier', sku: 'HK-3002', cat: 'Home & Kitchen', brand: 'PureAir', price: 169.0, compareAtPrice: 199.0, costPrice: 92, stock: 27, lowStockThreshold: 8, soldCount: 55, rating: 4.7, description: 'True HEPA H13 air purifier covering up to 500 sq ft with real-time air quality sensor, whisper-quiet night mode, and activated carbon odor filtration.', imageUrl: 'https://images.unsplash.com/photo-1585771724684-38269d6639fd?auto=format&fit=crop&w=800&q=80', tags: ['air', 'hepa'] },
    { name: 'NordicCast Dutch Oven 5.5Qt', sku: 'HK-3003', cat: 'Home & Kitchen', brand: 'NordicCast', price: 124.0, compareAtPrice: 149.0, costPrice: 61, stock: 0, lowStockThreshold: 6, soldCount: 91, rating: 4.9, description: 'Heavy-gauge enameled cast iron Dutch oven engineered for even heat retention, oven safe up to 500°F, and self-basting lid condensation ridges.', imageUrl: 'https://images.unsplash.com/photo-1556910103-1c02745aae4d?auto=format&fit=crop&w=800&q=80', tags: ['cookware', 'kitchen'] },
    { name: 'CommuterPro Weatherproof Backpack', sku: 'FA-4001', cat: 'Fashion & Apparel', brand: 'NorthPack', price: 109.0, compareAtPrice: 129.0, costPrice: 49, stock: 36, lowStockThreshold: 10, soldCount: 142, rating: 4.8, description: 'Minimalist 22L daily laptop backpack crafted from recycled water-resistant ballistic nylon with padded 16" laptop vault and luggage pass-through.', imageUrl: 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=800&q=80', tags: ['bag', 'backpack'] },
    { name: 'StrideLite Knit Running Sneakers', sku: 'FA-4002', cat: 'Fashion & Apparel', brand: 'StrideLite', price: 119.5, compareAtPrice: 145.0, costPrice: 55, stock: 7, lowStockThreshold: 10, soldCount: 108, rating: 4.6, description: 'Ultra-responsive everyday trainers with engineered breathable mesh upper, dual-density cushioning midsole, and high-traction rubber outsole.', imageUrl: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=800&q=80', tags: ['shoes', 'running'] },
    { name: 'Classic Aviator Polarized Sunglasses', sku: 'FA-4003', cat: 'Fashion & Apparel', brand: 'VeroLens', price: 89.0, compareAtPrice: 115.0, costPrice: 32, stock: 48, lowStockThreshold: 10, soldCount: 67, rating: 4.5, description: 'Titanium-frame polarized sunglasses providing full UV400 protection, scratch-resistant oleophobic lenses, and spring-hinged all-day comfort.', imageUrl: 'https://images.unsplash.com/photo-1572635196237-14b3f281503f?auto=format&fit=crop&w=800&q=80', tags: ['eyewear', 'polarized'] },
    { name: 'HydroSteel Insulated Flask 32oz', sku: 'FO-5001', cat: 'Fitness & Outdoors', brand: 'HydroSteel', price: 38.0, compareAtPrice: 45.0, costPrice: 14, stock: 92, lowStockThreshold: 15, soldCount: 215, rating: 4.9, description: 'Double-wall vacuum-insulated 18/8 stainless steel water bottle keeping drinks ice-cold for 24 hours or piping hot for 12 hours. Leak-proof spout cap.', imageUrl: 'https://images.unsplash.com/photo-1602143407151-7111542de6e8?auto=format&fit=crop&w=800&q=80', tags: ['hydration', 'bottle'] },
    { name: 'CoreFlex Adjustable Kettlebell', sku: 'FO-5002', cat: 'Fitness & Outdoors', brand: 'CoreFlex', price: 154.0, compareAtPrice: 185.0, costPrice: 81, stock: 4, lowStockThreshold: 8, soldCount: 39, rating: 4.7, description: 'Space-saving dial-adjustable kettlebell replacing 6 weights (8 to 40 lbs) with a quick-lock steel core and powder-coated ergonomic grip handle.', imageUrl: 'https://images.unsplash.com/photo-1517836357463-d25dfeac3438?auto=format&fit=crop&w=800&q=80', tags: ['fitness', 'weights'] },
    { name: 'StudioAlign Cork Yoga Mat', sku: 'FO-5003', cat: 'Fitness & Outdoors', brand: 'StudioAlign', price: 68.0, compareAtPrice: 79.0, costPrice: 28, stock: 31, lowStockThreshold: 10, soldCount: 71, rating: 4.8, description: 'Antimicrobial natural cork surface bonded to high-density recycled TPE cushioning with laser-etched alignment lines for stable, slip-free practice.', imageUrl: 'https://images.unsplash.com/photo-1601925260368-ae2f83cf8b7f?auto=format&fit=crop&w=800&q=80', tags: ['yoga', 'wellness'] },
  ];

  const products = rawProducts.map((p) => ({
    _id: oid(),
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
    _id: oid(),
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
    const shippingCost = subtotal >= 150 ? 0 : 12.99;
    const tax = Number((subtotal * 0.08).toFixed(2));
    const totalAmount = Number((subtotal + shippingCost + tax).toFixed(2));
    const paymentStatus = spec.status === 'Cancelled' ? 'Refunded' : 'Completed';
    const orderId = oid();
    const payment = {
      _id: oid(),
      order: orderId,
      user: spec.user._id,
      transactionId: `TXN-${20260001 + i}`,
      method: spec.method,
      amount: totalAmount,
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
        _id: oid(),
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
  app.use(cors({ origin: true, credentials: true }));
  app.use(express.json({ limit: '2mb' }));

  const auth = (req, res, next) => {
    const hdr = req.headers.authorization || '';
    if (!hdr.startsWith('Bearer ')) return res.status(401).json({ message: 'Authentication required. Please sign in.' });
    try {
      const decoded = jwt.verify(hdr.slice(7).trim(), JWT_SECRET);
      const user = getState().users.find((u) => u._id === decoded.id);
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

  function getPopulatedCart(userId) {
    const state = getState();
    const catMap = new Map(state.categories.map((c) => [c._id, c]));
    const raw = state.carts.get(userId) || [];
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
    const shippingCost = subtotal === 0 || subtotal >= 150 ? 0 : 12.99;
    const tax = Number((subtotal * 0.08).toFixed(2));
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
      list = list.filter((p) => [p.name, p.sku, p.brand, p.description].some((f) => String(f || '').toLowerCase().includes(q)));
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
    const idx = state.products.findIndex((p) => p._id === req.params.id);
    if (idx < 0) return res.status(404).json({ message: 'Product not found.' });
    state.products.splice(idx, 1);
    res.json({ message: 'Product deleted successfully.' });
  });

  // Cart
  app.get('/api/cart', auth, (req, res) => res.json({ cart: getPopulatedCart(req.user._id) }));

  app.post('/api/cart/items', auth, (req, res) => {
    const state = getState();
    const { productId, quantity = 1 } = req.body;
    const qty = parseInt(quantity, 10);
    const prod = state.products.find((p) => p._id === productId && p.isActive);
    if (!prod) return res.status(404).json({ message: 'Product is not available.' });
    if (prod.stock <= 0) return res.status(400).json({ message: `${prod.name} is currently out of stock.` });
    const items = state.carts.get(req.user._id) || [];
    const existing = items.find((i) => i.product === productId);
    const nextQty = (existing ? existing.quantity : 0) + qty;
    if (nextQty > prod.stock) return res.status(400).json({ message: `Only ${prod.stock} unit(s) of ${prod.name} available.` });
    if (existing) existing.quantity = nextQty;
    else items.push({ product: productId, quantity: nextQty });
    state.carts.set(req.user._id, items);
    res.json({ message: `${prod.name} added to cart.`, cart: getPopulatedCart(req.user._id) });
  });

  app.put('/api/cart/items/:productId', auth, (req, res) => {
    const state = getState();
    const qty = parseInt(req.body.quantity, 10);
    const items = state.carts.get(req.user._id) || [];
    if (qty <= 0) {
      state.carts.set(req.user._id, items.filter((i) => i.product !== req.params.productId));
      return res.json({ message: 'Item removed from cart.', cart: getPopulatedCart(req.user._id) });
    }
    const prod = state.products.find((p) => p._id === req.params.productId);
    if (!prod) return res.status(404).json({ message: 'Product not found.' });
    if (qty > prod.stock) return res.status(400).json({ message: `Only ${prod.stock} left in stock.` });
    const ex = items.find((i) => i.product === req.params.productId);
    if (ex) ex.quantity = qty;
    state.carts.set(req.user._id, items);
    res.json({ message: 'Cart quantity updated.', cart: getPopulatedCart(req.user._id) });
  });

  app.delete('/api/cart/items/:productId', auth, (req, res) => {
    const state = getState();
    const items = (state.carts.get(req.user._id) || []).filter((i) => i.product !== req.params.productId);
    state.carts.set(req.user._id, items);
    res.json({ message: 'Item removed from cart.', cart: getPopulatedCart(req.user._id) });
  });

  app.delete('/api/cart', auth, (req, res) => {
    getState().carts.set(req.user._id, []);
    res.json({ message: 'Cart cleared.', cart: getPopulatedCart(req.user._id) });
  });

  // Orders
  app.post('/api/orders', auth, (req, res) => {
    const state = getState();
    const { shippingAddress = {}, paymentMethod = 'Card', paymentDetails = {}, simulateFailure = false } = req.body;
    const raw = state.carts.get(req.user._id) || [];
    if (!raw.length) return res.status(400).json({ message: 'Your shopping cart is empty.' });
    if (simulateFailure) return res.status(402).json({ message: 'Payment authorization failed. Inventory was not reduced.', paymentStatus: 'Failed' });

    const orderItems = [];
    for (const ci of raw) {
      const pr = state.products.find((p) => p._id === ci.product && p.isActive);
      if (!pr || pr.stock < ci.quantity) return res.status(409).json({ message: `Insufficient stock for ${pr ? pr.name : 'requested item'}.` });
      orderItems.push({ product: pr._id, name: pr.name, sku: pr.sku, imageUrl: pr.imageUrl, price: pr.price, quantity: ci.quantity, subtotal: Number((pr.price * ci.quantity).toFixed(2)) });
    }

    const subtotal = Number(orderItems.reduce((s, it) => s + it.subtotal, 0).toFixed(2));
    const shippingCost = subtotal >= 150 ? 0 : 12.99;
    const tax = Number((subtotal * 0.08).toFixed(2));
    const totalAmount = Number((subtotal + shippingCost + tax).toFixed(2));
    const isCOD = paymentMethod === 'COD';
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

    const payment = {
      _id: oid(),
      order: orderId,
      user: req.user._id,
      transactionId: `TXN-${Date.now().toString().slice(-8)}`,
      method: paymentMethod,
      amount: totalAmount,
      status: isCOD ? 'Pending' : 'Completed',
      cardLast4: paymentMethod === 'Card' ? String(paymentDetails.cardNumber || '').replace(/\s+/g, '').slice(-4) : '',
      upiId: paymentMethod === 'UPI' ? String(paymentDetails.upiId || '') : '',
      paidAt: isCOD ? null : nowIso,
    };

    const order = {
      _id: orderId,
      orderNumber,
      user: { _id: req.user._id, name: req.user.name, email: req.user.email, phone: req.user.phone },
      userId: req.user._id,
      items: orderItems,
      subtotal,
      tax,
      shippingCost,
      totalAmount,
      status: isCOD ? 'Pending' : 'Confirmed',
      paymentStatus: isCOD ? 'Pending' : 'Completed',
      payment,
      shippingAddress: { ...shippingAddress, country: shippingAddress.country || 'United States' },
      trackingNumber: '',
      stockDeducted: true,
      stockRestored: false,
      statusHistory: [
        { status: 'Pending', note: 'Order created from customer checkout.', updatedBy: { name: req.user.name, role: 'customer' }, timestamp: nowIso },
        ...(isCOD ? [] : [{ status: 'Confirmed', note: `Payment confirmed via ${paymentMethod}. Inventory automatically deducted.`, updatedBy: { name: req.user.name, role: 'customer' }, timestamp: nowIso }]),
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    state.orders.unshift(order);
    state.carts.set(req.user._id, []);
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

  app.use('/api', (req, res) => res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` }));
  return app;
}

module.exports = { createServerlessDemoApp };
