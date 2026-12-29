const User = require('../models/User');
const Category = require('../models/Category');
const Product = require('../models/Product');
const Order = require('../models/Order');
const Payment = require('../models/Payment');
const InventoryTransaction = require('../models/InventoryTransaction');
const StoreSettings = require('../models/StoreSettings');
const { calculateOrderTotals } = require('../config/storeConfig');

const CATEGORIES = [
  {
    name: 'Electronics',
    description: 'Headphones, smart wearables, monitors, and everyday tech essentials.',
    icon: 'Cpu',
  },
  {
    name: 'Workspace & Office',
    description: 'Ergonomic chairs, standing desk gear, keyboards, and productivity tools.',
    icon: 'Briefcase',
  },
  {
    name: 'Home & Kitchen',
    description: 'Smart appliances, cookware, lighting, and modern living essentials.',
    icon: 'Home',
  },
  {
    name: 'Fashion & Apparel',
    description: 'Minimalist outerwear, bags, shoes, and timeless daily accessories.',
    icon: 'Shirt',
  },
  {
    name: 'Fitness & Outdoors',
    description: 'Training equipment, hydration bottles, recovery gear, and travel packs.',
    icon: 'Dumbbell',
  },
  {
    name: 'Smartphones & Mobiles',
    description: '5G smartphones, flagship cameras, long-battery phones, and mobile accessories.',
    icon: 'Smartphone',
  },
];

const PRODUCTS = [
  {
    name: 'AeroSound Pro Wireless Headphones',
    sku: 'EL-1001',
    category: 'Electronics',
    brand: 'AeroSound',
    price: 16499,
    compareAtPrice: 20999,
    costPrice: 9200,
    stock: 42,
    lowStockThreshold: 10,
    soldCount: 128,
    rating: 4.8,
    description:
      'Active noise-canceling over-ear headphones with 40-hour battery life, multipoint Bluetooth 5.3 connectivity, spatial audio tuning, and plush memory foam ear cushions.',
    imageUrl: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=800&q=80',
    tags: ['wireless', 'audio', 'noise-canceling', 'bestseller'],
  },
  {
    name: 'PulseTrack Series 5 Smartwatch',
    sku: 'EL-1002',
    category: 'Electronics',
    brand: 'PulseTrack',
    price: 22999,
    compareAtPrice: 26999,
    costPrice: 12900,
    stock: 6,
    lowStockThreshold: 10,
    soldCount: 94,
    rating: 4.7,
    description:
      'AMOLED health and productivity smartwatch with built-in GPS, continuous heart-rate monitoring, sleep insights, 5ATM water resistance, and 7-day battery performance.',
    imageUrl: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=800&q=80',
    tags: ['smartwatch', 'wearable', 'gps'],
  },
  {
    name: 'UltraView 27" 4K IPS Monitor',
    sku: 'EL-1003',
    category: 'Electronics',
    brand: 'UltraView',
    price: 34999,
    compareAtPrice: 41999,
    costPrice: 21500,
    stock: 19,
    lowStockThreshold: 6,
    soldCount: 62,
    rating: 4.9,
    description:
      'Factory-calibrated 27-inch 4K UHD monitor with 99% sRGB coverage, USB-C 65W power delivery, ergonomic tilt-swivel stand, and ultra-thin bezel design.',
    imageUrl: 'https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?auto=format&fit=crop&w=800&q=80',
    tags: ['monitor', '4k', 'usb-c'],
  },
  {
    name: 'TactileKey 75% Mechanical Keyboard',
    sku: 'WO-2001',
    category: 'Workspace & Office',
    brand: 'KeyCraft',
    price: 11499,
    compareAtPrice: 13999,
    costPrice: 5600,
    stock: 8,
    lowStockThreshold: 12,
    soldCount: 112,
    rating: 4.8,
    description:
      'Hot-swappable wireless mechanical keyboard with CNC aluminum frame, PBT keycaps, gasket mount dampening, and seamless switching across three devices.',
    imageUrl: 'https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=800&q=80',
    tags: ['keyboard', 'mechanical', 'workspace'],
  },
  {
    name: 'ErgoLift Mesh Office Chair',
    sku: 'WO-2002',
    category: 'Workspace & Office',
    brand: 'ErgoLift',
    price: 28999,
    compareAtPrice: 34999,
    costPrice: 16900,
    stock: 14,
    lowStockThreshold: 5,
    soldCount: 48,
    rating: 4.6,
    description:
      'Breathable full-mesh executive task chair with dynamic lumbar support, 4D adjustable armrests, synchronous tilt lock, and heavy-duty silent casters.',
    imageUrl: 'https://images.unsplash.com/photo-1580480055273-228ff5388ef8?auto=format&fit=crop&w=800&q=80',
    tags: ['chair', 'ergonomic', 'furniture'],
  },
  {
    name: 'LumenDesk Architect LED Lamp',
    sku: 'WO-2003',
    category: 'Workspace & Office',
    brand: 'LumenDesk',
    price: 5999,
    compareAtPrice: 7499,
    costPrice: 2800,
    stock: 54,
    lowStockThreshold: 10,
    soldCount: 83,
    rating: 4.5,
    description:
      'Stepless dimming and color temperature control desk lamp featuring anti-glare optics, brushed aluminum articulated arm, and integrated memory settings.',
    imageUrl: 'https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=800&q=80',
    tags: ['lighting', 'desk', 'led'],
  },
  {
    name: 'BaristaFlow Espresso Maker',
    sku: 'HK-3001',
    category: 'Home & Kitchen',
    brand: 'BaristaFlow',
    price: 24999,
    compareAtPrice: 29999,
    costPrice: 14500,
    stock: 5,
    lowStockThreshold: 8,
    soldCount: 76,
    rating: 4.8,
    description:
      '15-bar compact stainless steel espresso machine with PID thermal precision, commercial steam wand for microfoam, and rapid 30-second heat-up.',
    imageUrl: 'https://images.unsplash.com/photo-1517668808822-9ebb02f2a0e6?auto=format&fit=crop&w=800&q=80',
    tags: ['coffee', 'espresso', 'appliance'],
  },
  {
    name: 'PureAir HEPA Smart Purifier',
    sku: 'HK-3002',
    category: 'Home & Kitchen',
    brand: 'PureAir',
    price: 13999,
    compareAtPrice: 16999,
    costPrice: 7600,
    stock: 27,
    lowStockThreshold: 8,
    soldCount: 55,
    rating: 4.7,
    description:
      'True HEPA H13 air purifier covering up to 500 sq ft with real-time air quality sensor, whisper-quiet night mode, and activated carbon odor filtration.',
    imageUrl: 'https://images.unsplash.com/photo-1585771724684-38269d6639fd?auto=format&fit=crop&w=800&q=80',
    tags: ['air', 'hepa', 'smart-home'],
  },
  {
    name: 'NordicCast Dutch Oven 5.5L',
    sku: 'HK-3003',
    category: 'Home & Kitchen',
    brand: 'NordicCast',
    price: 9999,
    compareAtPrice: 12499,
    costPrice: 4900,
    stock: 0,
    lowStockThreshold: 6,
    soldCount: 91,
    rating: 4.9,
    description:
      'Heavy-gauge enameled cast iron Dutch oven engineered for even heat retention, oven safe up to 260°C, and self-basting lid condensation ridges.',
    imageUrl: 'https://images.unsplash.com/photo-1556910103-1c02745aae4d?auto=format&fit=crop&w=800&q=80',
    tags: ['cookware', 'kitchen', 'cast-iron'],
  },
  {
    name: 'CommuterPro Weatherproof Backpack',
    sku: 'FA-4001',
    category: 'Fashion & Apparel',
    brand: 'NorthPack',
    price: 8999,
    compareAtPrice: 10999,
    costPrice: 4000,
    stock: 36,
    lowStockThreshold: 10,
    soldCount: 142,
    rating: 4.8,
    description:
      'Minimalist 22L daily laptop backpack crafted from recycled water-resistant ballistic nylon with padded 16" laptop vault and luggage pass-through.',
    imageUrl: 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=800&q=80',
    tags: ['bag', 'backpack', 'travel', 'bestseller'],
  },
  {
    name: 'StrideLite Knit Running Sneakers',
    sku: 'FA-4002',
    category: 'Fashion & Apparel',
    brand: 'StrideLite',
    price: 9499,
    compareAtPrice: 11999,
    costPrice: 4400,
    stock: 7,
    lowStockThreshold: 10,
    soldCount: 108,
    rating: 4.6,
    description:
      'Ultra-responsive everyday trainers with engineered breathable mesh upper, dual-density cushioning midsole, and high-traction rubber outsole.',
    imageUrl: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=800&q=80',
    tags: ['shoes', 'sneakers', 'running'],
  },
  {
    name: 'Classic Aviator Polarized Sunglasses',
    sku: 'FA-4003',
    category: 'Fashion & Apparel',
    brand: 'VeroLens',
    price: 6999,
    compareAtPrice: 8999,
    costPrice: 2600,
    stock: 48,
    lowStockThreshold: 10,
    soldCount: 67,
    rating: 4.5,
    description:
      'Titanium-frame polarized sunglasses providing full UV400 protection, scratch-resistant oleophobic lenses, and spring-hinged all-day comfort.',
    imageUrl: 'https://images.unsplash.com/photo-1572635196237-14b3f281503f?auto=format&fit=crop&w=800&q=80',
    tags: ['eyewear', 'accessories', 'polarized'],
  },
  {
    name: 'HydroSteel Insulated Flask 950ml',
    sku: 'FO-5001',
    category: 'Fitness & Outdoors',
    brand: 'HydroSteel',
    price: 2999,
    compareAtPrice: 3699,
    costPrice: 1150,
    stock: 92,
    lowStockThreshold: 15,
    soldCount: 215,
    rating: 4.9,
    description:
      'Double-wall vacuum-insulated 18/8 stainless steel water bottle keeping drinks ice-cold for 24 hours or piping hot for 12 hours. Leak-proof spout cap.',
    imageUrl: 'https://images.unsplash.com/photo-1602143407151-7111542de6e8?auto=format&fit=crop&w=800&q=80',
    tags: ['hydration', 'bottle', 'outdoor', 'bestseller'],
  },
  {
    name: 'CoreFlex Adjustable Kettlebell',
    sku: 'FO-5002',
    category: 'Fitness & Outdoors',
    brand: 'CoreFlex',
    price: 12499,
    compareAtPrice: 14999,
    costPrice: 6600,
    stock: 4,
    lowStockThreshold: 8,
    soldCount: 39,
    rating: 4.7,
    description:
      'Space-saving dial-adjustable kettlebell replacing 6 weights (3.5 to 18 kg) with a quick-lock steel core and powder-coated ergonomic grip handle.',
    imageUrl: 'https://images.unsplash.com/photo-1517836357463-d25dfeac3438?auto=format&fit=crop&w=800&q=80',
    tags: ['fitness', 'weights', 'home-gym'],
  },
  {
    name: 'StudioAlign Cork Yoga Mat',
    sku: 'FO-5003',
    category: 'Fitness & Outdoors',
    brand: 'StudioAlign',
    price: 5499,
    compareAtPrice: 6499,
    costPrice: 2200,
    stock: 31,
    lowStockThreshold: 10,
    soldCount: 71,
    rating: 4.8,
    description:
      'Antimicrobial natural cork surface bonded to high-density recycled TPE cushioning with laser-etched alignment lines for stable, slip-free practice.',
    imageUrl: 'https://images.unsplash.com/photo-1601925260368-ae2f83cf8b7f?auto=format&fit=crop&w=800&q=80',
    tags: ['yoga', 'mat', 'wellness'],
  },
  // Fashion & Apparel — Dresses & Ethnic Wear
  {
    name: 'AuraFlow Floral Cotton Midi Dress',
    sku: 'FA-4004',
    category: 'Fashion & Apparel',
    brand: 'AuraFlow',
    price: 2499,
    compareAtPrice: 3499,
    costPrice: 1050,
    stock: 28,
    lowStockThreshold: 8,
    soldCount: 164,
    rating: 4.8,
    description:
      'Breathable 100% cotton A-line midi dress with botanical print, side pockets, flared sleeves, and tailored waist tie. Available in sizes S, M, L, and XL.',
    imageUrl: 'https://images.unsplash.com/photo-1595777457583-95e059d581b8?auto=format&fit=crop&w=800&q=80',
    tags: ['fashion', 'dress', 'midi', 'women', 'cotton', 'summer'],
  },
  {
    name: 'RoyalWeave Embroidered Anarkali Kurta Dress',
    sku: 'FA-4005',
    category: 'Fashion & Apparel',
    brand: 'RoyalWeave',
    price: 3899,
    compareAtPrice: 5499,
    costPrice: 1750,
    stock: 16,
    lowStockThreshold: 6,
    soldCount: 132,
    rating: 4.9,
    description:
      'Festive georgette Anarkali ethnic dress with delicate zari neckline embroidery, soft lining, and matching dupatta. Sizes XS to XXL.',
    imageUrl: 'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=800&q=80',
    tags: ['fashion', 'dress', 'kurta', 'anarkali', 'ethnic', 'festive', 'indian'],
  },
  {
    name: 'UrbanLine Linen Wrap Evening Dress',
    sku: 'FA-4006',
    category: 'Fashion & Apparel',
    brand: 'UrbanLine',
    price: 3299,
    compareAtPrice: 4299,
    costPrice: 1400,
    stock: 22,
    lowStockThreshold: 7,
    soldCount: 89,
    rating: 4.7,
    description:
      'Minimalist tailored wrap dress crafted from breathable linen blend with clean drape, concealed fastening, and versatile day-to-evening silhouette. Sizes S to XL.',
    imageUrl: 'https://images.unsplash.com/photo-1515372039744-b8f02a3ae446?auto=format&fit=crop&w=800&q=80',
    tags: ['fashion', 'dress', 'evening', 'wrap', 'linen', 'women'],
  },
  {
    name: 'MonarchCraft Slim Fit Oxford Shirt',
    sku: 'FA-4007',
    category: 'Fashion & Apparel',
    brand: 'MonarchCraft',
    price: 1899,
    compareAtPrice: 2699,
    costPrice: 780,
    stock: 34,
    lowStockThreshold: 10,
    soldCount: 118,
    rating: 4.6,
    description:
      'Crisp long-staple cotton button-down Oxford shirt with spread collar, tailored slim fit, and wrinkle-resistant finish. Sizes M, L, XL, and XXL.',
    imageUrl: 'https://images.unsplash.com/photo-1602810318383-e386cc2a3ccf?auto=format&fit=crop&w=800&q=80',
    tags: ['fashion', 'shirt', 'men', 'formal', 'casual', 'cotton'],
  },
  // Smartphones & Mobiles
  {
    name: 'NovaPhone 15 Pro 5G (256GB)',
    sku: 'MB-6001',
    category: 'Smartphones & Mobiles',
    brand: 'NovaPhone',
    price: 69999,
    compareAtPrice: 79999,
    costPrice: 51000,
    stock: 18,
    lowStockThreshold: 5,
    soldCount: 146,
    rating: 4.9,
    description:
      'Flagship 6.3" LTPO 120Hz OLED smartphone with pro triple-lens 50MP OIS camera system, titanium frame, flagship 4nm chipset, 256GB storage, and all-day 5G battery.',
    imageUrl: 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=800&q=80',
    tags: ['phone', 'smartphone', 'mobile', '5g', 'flagship', 'camera'],
  },
  {
    name: 'PixelLite 9a 5G Smartphone (128GB)',
    sku: 'MB-6002',
    category: 'Smartphones & Mobiles',
    brand: 'PixelLite',
    price: 29999,
    compareAtPrice: 34999,
    costPrice: 21500,
    stock: 25,
    lowStockThreshold: 8,
    soldCount: 198,
    rating: 4.8,
    description:
      'Clean Android 5G smartphone featuring 6.4" AMOLED display, computational night-mode 64MP camera, 8GB RAM, 128GB storage, IP67 water resistance, and 5000mAh battery.',
    imageUrl: 'https://images.unsplash.com/photo-1598327105666-5b89351aff97?auto=format&fit=crop&w=800&q=80',
    tags: ['phone', 'smartphone', 'mobile', '5g', 'android', 'budget'],
  },
  {
    name: 'VoltMax Neo 5G Phone (128GB)',
    sku: 'MB-6003',
    category: 'Smartphones & Mobiles',
    brand: 'VoltMax',
    price: 18999,
    compareAtPrice: 22999,
    costPrice: 13200,
    stock: 41,
    lowStockThreshold: 10,
    soldCount: 234,
    rating: 4.7,
    description:
      'Value powerhouse 5G mobile with 6.67" 120Hz AMOLED display, 80W fast charging, 5500mAh battery, 8GB RAM, stereo speakers, and 50MP dual AI camera.',
    imageUrl: 'https://images.unsplash.com/photo-1565849904461-04a58ad377e0?auto=format&fit=crop&w=800&q=80',
    tags: ['phone', 'smartphone', 'mobile', '5g', 'value', 'gaming'],
  },
  {
    name: 'AeroTab Air 11" 5G Tablet / Phone Companion',
    sku: 'MB-6004',
    category: 'Smartphones & Mobiles',
    brand: 'AeroTech',
    price: 24999,
    compareAtPrice: 28999,
    costPrice: 17400,
    stock: 9,
    lowStockThreshold: 10,
    soldCount: 74,
    rating: 4.6,
    description:
      'Slim 11-inch 2K display cellular tablet with voice/SIM support, quad speakers, 8000mAh battery, and stylus compatibility for work and entertainment.',
    imageUrl: 'https://images.unsplash.com/photo-1580910051074-3eb694886505?auto=format&fit=crop&w=800&q=80',
    tags: ['phone', 'mobile', 'tablet', '5g', 'work'],
  },
];

async function seedDatabase({ force = false } = {}) {
  const existingUsers = await User.countDocuments();
  if (existingUsers > 0 && !force) {
    console.log('[Seed] Database already contains data. Skipping automatic seed.');
    return false;
  }

  if (force) {
    await Promise.all([
      InventoryTransaction.deleteMany({}),
      Payment.deleteMany({}),
      Order.deleteMany({}),
      Product.deleteMany({}),
      Category.deleteMany({}),
      User.deleteMany({}),
    ]);
  }

  console.log('[Seed] Seeding CommerceCore database with realistic sample data...');
  await StoreSettings.getOrCreateDefault();

  // 1. Create Users
  const admin = await User.create({
    name: 'Meera Nair',
    email: 'admin@commercecore.com',
    password: 'Admin@123',
    role: 'admin',
    phone: '+91 98201 44000',
    address: {
      street: '450 MG Road, Indiranagar',
      city: 'Bengaluru',
      state: 'Karnataka',
      postalCode: '560038',
      country: 'India',
    },
  });

  const customer1 = await User.create({
    name: 'Priya Sharma',
    email: 'priya@example.com',
    password: 'Customer@123',
    role: 'customer',
    phone: '+91 98450 39288',
    address: {
      street: '12 Park Street, Banjara Hills',
      city: 'Hyderabad',
      state: 'Telangana',
      postalCode: '500034',
      country: 'India',
    },
  });

  const customer2 = await User.create({
    name: 'Rahul Verma',
    email: 'rahul@example.com',
    password: 'Customer@123',
    role: 'customer',
    phone: '+91 98112 61429',
    address: {
      street: '18B Connaught Place',
      city: 'New Delhi',
      state: 'Delhi',
      postalCode: '110001',
      country: 'India',
    },
  });

  const customer3 = await User.create({
    name: 'Ananya Patel',
    email: 'ananya@example.com',
    password: 'Customer@123',
    role: 'customer',
    phone: '+91 98250 84510',
    address: {
      street: '92 CG Road, Navrangpura',
      city: 'Ahmedabad',
      state: 'Gujarat',
      postalCode: '380009',
      country: 'India',
    },
  });

  const customer4 = await User.create({
    name: 'Arjun Menon',
    email: 'arjun@example.com',
    password: 'Customer@123',
    role: 'customer',
    phone: '+91 98950 47299',
    address: {
      street: '310 Bandra West, Linking Road',
      city: 'Mumbai',
      state: 'Maharashtra',
      postalCode: '400050',
      country: 'India',
    },
  });

  // 2. Create Categories
  const categoryDocs = await Category.insertMany(
    CATEGORIES.map((c) => ({
      ...c,
      slug: c.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, ''),
    }))
  );
  const categoryMap = Object.fromEntries(categoryDocs.map((c) => [c.name, c._id]));

  // 3. Create Products
  const productDocs = [];
  for (const p of PRODUCTS) {
    const doc = await Product.create({
      ...p,
      category: categoryMap[p.category],
    });
    productDocs.push(doc);
  }
  const productBySku = Object.fromEntries(productDocs.map((p) => [p.sku, p]));

  // 4. Initial inventory transactions
  const initialTxns = productDocs.map((p) => ({
    product: p._id,
    productName: p.name,
    sku: p.sku,
    type: 'initial_stock',
    quantityChange: p.stock + Math.min(p.soldCount, 20),
    previousStock: 0,
    newStock: p.stock + Math.min(p.soldCount, 20),
    reason: 'Initial warehouse inventory import',
    performedBy: admin._id,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 120),
  }));
  await InventoryTransaction.insertMany(initialTxns);

  // 5. Historical orders spanning the last 7 months for rich charts
  const sampleOrders = [
    {
      orderNumber: 'ORD-2026-1001',
      user: customer1,
      daysAgo: 170,
      status: 'Delivered',
      method: 'Card',
      cardLast4: '4242',
      items: [
        { sku: 'EL-1001', quantity: 2 },
        { sku: 'FO-5001', quantity: 2 },
      ],
    },
    {
      orderNumber: 'ORD-2026-1002',
      user: customer2,
      daysAgo: 142,
      status: 'Delivered',
      method: 'UPI',
      upiId: 'rahul@upi',
      items: [
        { sku: 'EL-1003', quantity: 1 },
        { sku: 'WO-2001', quantity: 1 },
      ],
    },
    {
      orderNumber: 'ORD-2026-1003',
      user: customer3,
      daysAgo: 118,
      status: 'Delivered',
      method: 'Card',
      cardLast4: '8819',
      items: [
        { sku: 'WO-2002', quantity: 2 },
        { sku: 'WO-2003', quantity: 2 },
      ],
    },
    {
      orderNumber: 'ORD-2026-1004',
      user: customer4,
      daysAgo: 88,
      status: 'Delivered',
      method: 'NetBanking',
      items: [
        { sku: 'HK-3001', quantity: 2 },
        { sku: 'HK-3002', quantity: 1 },
      ],
    },
    {
      orderNumber: 'ORD-2026-1005',
      user: customer1,
      daysAgo: 64,
      status: 'Delivered',
      method: 'Card',
      cardLast4: '4242',
      items: [
        { sku: 'FA-4001', quantity: 3 },
        { sku: 'FA-4002', quantity: 2 },
      ],
    },
    {
      orderNumber: 'ORD-2026-1006',
      user: customer2,
      daysAgo: 41,
      status: 'Delivered',
      method: 'Card',
      cardLast4: '1290',
      items: [
        { sku: 'EL-1002', quantity: 2 },
        { sku: 'FO-5003', quantity: 2 },
      ],
    },
    {
      orderNumber: 'ORD-2026-1007',
      user: customer3,
      daysAgo: 28,
      status: 'Shipped',
      method: 'UPI',
      upiId: 'ananya@okaxis',
      trackingNumber: 'CC-TRK-882410',
      items: [
        { sku: 'EL-1003', quantity: 2 },
        { sku: 'WO-2003', quantity: 1 },
      ],
    },
    {
      orderNumber: 'ORD-2026-1008',
      user: customer4,
      daysAgo: 15,
      status: 'Processing',
      method: 'Card',
      cardLast4: '7741',
      items: [
        { sku: 'HK-3001', quantity: 1 },
        { sku: 'FO-5002', quantity: 1 },
      ],
    },
    {
      orderNumber: 'ORD-2026-1009',
      user: customer1,
      daysAgo: 5,
      status: 'Confirmed',
      method: 'Card',
      cardLast4: '4242',
      items: [
        { sku: 'EL-1001', quantity: 1 },
        { sku: 'FA-4001', quantity: 1 },
      ],
    },
    {
      orderNumber: 'ORD-2026-1010',
      user: customer2,
      daysAgo: 2,
      status: 'Pending',
      method: 'UPI',
      upiId: 'rahul@upi',
      items: [
        { sku: 'WO-2001', quantity: 1 },
        { sku: 'FO-5001', quantity: 3 },
      ],
    },
    {
      orderNumber: 'ORD-2026-1011',
      user: customer3,
      daysAgo: 1,
      status: 'Pending',
      method: 'Card',
      cardLast4: '8819',
      items: [
        { sku: 'FA-4003', quantity: 2 },
        { sku: 'HK-3002', quantity: 1 },
      ],
    },
    {
      orderNumber: 'ORD-2026-1012',
      user: customer4,
      daysAgo: 9,
      status: 'Cancelled',
      method: 'Card',
      cardLast4: '7741',
      items: [{ sku: 'EL-1002', quantity: 1 }],
    },
  ];

  const statusFlow = ['Pending', 'Confirmed', 'Processing', 'Shipped', 'Delivered'];

  for (let i = 0; i < sampleOrders.length; i++) {
    const spec = sampleOrders[i];
    const orderDate = new Date(Date.now() - 1000 * 60 * 60 * 24 * spec.daysAgo);

    const items = spec.items.map((it) => {
      const prod = productBySku[it.sku];
      const subtotal = Number((prod.price * it.quantity).toFixed(2));
      return {
        product: prod._id,
        name: prod.name,
        sku: prod.sku,
        imageUrl: prod.imageUrl,
        price: prod.price,
        quantity: it.quantity,
        subtotal,
      };
    });

    const rawSubtotal = Number(items.reduce((sum, it) => sum + it.subtotal, 0).toFixed(2));
    const { subtotal, shippingCost, tax, totalAmount } = calculateOrderTotals(rawSubtotal);

    const history = [];
    if (spec.status === 'Cancelled') {
      history.push(
        {
          status: 'Pending',
          note: 'Order placed and payment authorized.',
          updatedBy: spec.user._id,
          timestamp: orderDate,
        },
        {
          status: 'Cancelled',
          note: 'Cancelled at customer request. Stock restored and payment refunded.',
          updatedBy: admin._id,
          timestamp: new Date(orderDate.getTime() + 1000 * 60 * 60 * 5),
        }
      );
    } else {
      const idx = statusFlow.indexOf(spec.status);
      for (let s = 0; s <= idx; s++) {
        history.push({
          status: statusFlow[s],
          note:
            s === 0
              ? 'Order received and verified.'
              : `Order moved to ${statusFlow[s]} stage.`,
          updatedBy: s === 0 ? spec.user._id : admin._id,
          timestamp: new Date(orderDate.getTime() + s * 1000 * 60 * 60 * 14),
        });
      }
    }

    const order = new Order({
      orderNumber: spec.orderNumber,
      user: spec.user._id,
      items,
      subtotal,
      tax,
      shippingCost,
      totalAmount,
      status: spec.status,
      paymentStatus: spec.status === 'Cancelled' ? 'Refunded' : 'Completed',
      shippingAddress: {
        fullName: spec.user.name,
        phone: spec.user.phone,
        ...spec.user.address,
      },
      trackingNumber: spec.trackingNumber || (['Shipped', 'Delivered'].includes(spec.status) ? `CC-TRK-${510000 + i * 317}` : ''),
      stockDeducted: true,
      stockRestored: spec.status === 'Cancelled',
      statusHistory: history,
      createdAt: orderDate,
      updatedAt: orderDate,
    });

    const payment = new Payment({
      order: order._id,
      user: spec.user._id,
      transactionId: `TXN-${20260001 + i}`,
      method: spec.method,
      amount: totalAmount,
      currency: 'INR',
      status: spec.status === 'Cancelled' ? 'Refunded' : 'Completed',
      cardLast4: spec.cardLast4 || '',
      upiId: spec.upiId || '',
      paidAt: orderDate,
      createdAt: orderDate,
      updatedAt: orderDate,
    });

    await payment.save();
    order.payment = payment._id;
    await order.save();

    // Add inventory transaction entries linked to this historical order
    for (const it of items) {
      const prod = productBySku[it.sku];
      await InventoryTransaction.create({
        product: prod._id,
        productName: prod.name,
        sku: prod.sku,
        type: 'order_deduction',
        quantityChange: -it.quantity,
        previousStock: prod.stock + it.quantity,
        newStock: prod.stock,
        referenceOrder: order._id,
        referenceOrderNumber: order.orderNumber,
        reason: `Stock deducted for order ${order.orderNumber}`,
        performedBy: spec.user._id,
        createdAt: orderDate,
        updatedAt: orderDate,
      });

      if (spec.status === 'Cancelled') {
        await InventoryTransaction.create({
          product: prod._id,
          productName: prod.name,
          sku: prod.sku,
          type: 'order_cancellation_restore',
          quantityChange: it.quantity,
          previousStock: prod.stock,
          newStock: prod.stock + it.quantity,
          referenceOrder: order._id,
          referenceOrderNumber: order.orderNumber,
          reason: `Stock restored after cancellation of ${order.orderNumber}`,
          performedBy: admin._id,
          createdAt: new Date(orderDate.getTime() + 1000 * 60 * 60 * 5),
        });
      }
    }
  }

  console.log(
    `[Seed] Done! Created ${await User.countDocuments()} users, ${await Category.countDocuments()} categories, ${await Product.countDocuments()} products, ${await Order.countDocuments()} orders.`
  );
  return true;
}

module.exports = { seedDatabase };
