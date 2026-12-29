const { STORE_DEFAULTS, roundMoney } = require('../config/storeConfig');

function fmtINR(n) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(Number(n || 0));
}

async function callGemini({ systemPrompt, userMessage, contextData, history = [] }) {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;

  const model = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const contents = [];
  for (const h of history.slice(-6)) {
    if (!h?.content || !['user', 'assistant'].includes(h.role)) continue;
    contents.push({
      role: h.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(h.content).slice(0, 1200) }],
    });
  }
  contents.push({
    role: 'user',
    parts: [
      {
        text: `LIVE DATABASE CONTEXT (authoritative — do NOT invent any numbers, products, prices, or order IDs outside this JSON):\n${JSON.stringify(contextData)}\n\nUSER QUESTION:\n${userMessage}`,
      },
    ],
  });

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents,
        generationConfig: {
          temperature: 0.25,
          maxOutputTokens: 700,
        },
      }),
    });
    if (!res.ok) return null;
    const json = await res.json();
    const text = json?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim();
    return text || null;
  } catch {
    return null;
  }
}

/**
 * Pure analytical snapshot computation shared by both MongoDB and serverless-demo engines.
 * Never fabricates data: every stat, chart point, and recommendation derives from real records.
 */
function buildAdminSnapshot({ products = [], orders = [], customers = [] }) {
  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const activeOrders = orders.filter((o) => o.status !== 'Cancelled');
  const todayOrders = activeOrders.filter((o) => new Date(o.createdAt).toISOString().slice(0, 10) === todayStr);
  const todayRevenue = roundMoney(todayOrders.reduce((s, o) => s + Number(o.totalAmount || 0), 0));
  const totalRevenue = roundMoney(activeOrders.reduce((s, o) => s + Number(o.totalAmount || 0), 0));
  const pendingOrders = orders.filter((o) => o.status === 'Pending');

  // Monthly revenue series (last 7 months)
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const months = [];
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push({
      key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
      name: `${monthNames[d.getMonth()]} ${String(d.getFullYear()).slice(-2)}`,
      revenue: 0,
      orders: 0,
    });
  }
  const mMap = Object.fromEntries(months.map((m) => [m.key, m]));
  for (const o of activeOrders) {
    const d = new Date(o.createdAt);
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    if (mMap[k]) {
      mMap[k].revenue = roundMoney(mMap[k].revenue + Number(o.totalAmount || 0));
      mMap[k].orders += 1;
    }
  }

  // Revenue by product from actual orders
  const prodRevMap = new Map();
  for (const o of activeOrders) {
    for (const it of o.items || []) {
      const prev = prodRevMap.get(it.sku) || { name: it.name, sku: it.sku, revenue: 0, units: 0 };
      prev.revenue = roundMoney(prev.revenue + Number(it.subtotal || it.price * it.quantity || 0));
      prev.units += Number(it.quantity || 0);
      prodRevMap.set(it.sku, prev);
    }
  }
  const topProducts = [...prodRevMap.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 6);

  // Low stock & out of stock
  const lowStock = products
    .filter((p) => p.isActive !== false && p.stock <= p.lowStockThreshold)
    .sort((a, b) => a.stock - b.stock)
    .map((p) => ({ name: p.name, sku: p.sku, stock: p.stock, threshold: p.lowStockThreshold, price: p.price }));

  // Frequent customers
  const custStats = new Map();
  for (const o of activeOrders) {
    const cid = String(o.user?._id || o.userId || o.user || '');
    const cname = o.user?.name || o.shippingAddress?.fullName || 'Customer';
    if (!cid) continue;
    const prev = custStats.get(cid) || { name: cname, orders: 0, spent: 0 };
    prev.orders += 1;
    prev.spent = roundMoney(prev.spent + Number(o.totalAmount || 0));
    custStats.set(cid, prev);
  }
  const frequentCustomers = [...custStats.values()].sort((a, b) => b.spent - a.spent).slice(0, 6);

  // Simple transparent linear trend forecast for next month based on historical months with orders
  const nonZeroMonths = months.filter((m) => m.revenue > 0);
  const avgMonthly = nonZeroMonths.length
    ? roundMoney(nonZeroMonths.reduce((s, m) => s + m.revenue, 0) / nonZeroMonths.length)
    : 0;
  let trendNextMonth = avgMonthly;
  if (nonZeroMonths.length >= 2) {
    const n = nonZeroMonths.length;
    const sumX = (n * (n - 1)) / 2;
    const sumY = nonZeroMonths.reduce((s, m) => s + m.revenue, 0);
    const sumXY = nonZeroMonths.reduce((s, m, i) => s + i * m.revenue, 0);
    const sumX2 = nonZeroMonths.reduce((s, _m, i) => s + i * i, 0);
    const denom = n * sumX2 - sumX * sumX;
    const slope = denom ? (n * sumXY - sumX * sumY) / denom : 0;
    const intercept = (sumY - slope * sumX) / n;
    trendNextMonth = Math.max(0, roundMoney(intercept + slope * n));
  }

  return {
    todayStr,
    todayRevenue,
    todayOrderCount: todayOrders.length,
    totalRevenue,
    totalOrders: orders.length,
    activeOrderCount: activeOrders.length,
    cancelledOrderCount: orders.length - activeOrders.length,
    avgOrderValue: activeOrders.length ? roundMoney(totalRevenue / activeOrders.length) : 0,
    pendingOrders: pendingOrders.map((o) => ({
      orderNumber: o.orderNumber,
      customer: o.user?.name || o.shippingAddress?.fullName || 'Customer',
      totalAmount: o.totalAmount,
      createdAt: o.createdAt,
    })),
    totalProducts: products.filter((p) => p.isActive !== false).length,
    totalCustomers: customers.length,
    topProducts,
    lowStock,
    frequentCustomers,
    months,
    currentMonth: months[months.length - 1],
    previousMonth: months[months.length - 2],
    predictedNextMonth: trendNextMonth,
    avgMonthlyRevenue: avgMonthly,
  };
}

async function runAdminCopilot({ query, history = [], snapshot }) {
  const q = String(query || '').toLowerCase();
  let stats = [];
  let chart = null;
  let table = null;
  let fallbackAnswer = '';

  const delta = snapshot.currentMonth.revenue - snapshot.previousMonth.revenue;
  const deltaPct = snapshot.previousMonth.revenue
    ? ((delta / snapshot.previousMonth.revenue) * 100).toFixed(1)
    : null;

  if (q.includes('today')) {
    stats = [
      { label: "Today's Sales", value: fmtINR(snapshot.todayRevenue) },
      { label: "Today's Orders", value: String(snapshot.todayOrderCount) },
      { label: 'All-Time Revenue', value: fmtINR(snapshot.totalRevenue) },
    ];
    fallbackAnswer = `As of ${snapshot.todayStr}, today's total sales are **${fmtINR(snapshot.todayRevenue)}** across **${snapshot.todayOrderCount}** active order(s). Total active revenue across the catalog is **${fmtINR(snapshot.totalRevenue)}** (${snapshot.activeOrderCount} active orders).`;
  } else if (q.includes('highest') || q.includes('top product') || q.includes('best')) {
    const top = snapshot.topProducts[0];
    stats = top
      ? [
          { label: 'Top Product', value: top.sku },
          { label: 'Revenue', value: fmtINR(top.revenue) },
          { label: 'Units Sold', value: String(top.units) },
        ]
      : [];
    chart = {
      type: 'bar',
      title: 'Top Products by Order Revenue (INR)',
      data: snapshot.topProducts.map((p) => ({ name: p.sku, label: p.name, value: p.revenue })),
    };
    fallbackAnswer = top
      ? `**${top.name}** (${top.sku}) generates the highest order revenue at **${fmtINR(top.revenue)}** across **${top.units}** unit(s) sold.`
      : 'No active order sales data is recorded yet.';
  } else if (q.includes('stock') || q.includes('inventory') || q.includes('reorder')) {
    const oos = snapshot.lowStock.filter((p) => p.stock === 0).length;
    stats = [
      { label: 'Alerts Total', value: String(snapshot.lowStock.length) },
      { label: 'Out of Stock', value: String(oos) },
      { label: 'Low Stock', value: String(snapshot.lowStock.length - oos) },
    ];
    table = {
      columns: ['SKU', 'Product', 'Stock', 'Threshold'],
      rows: snapshot.lowStock.map((p) => [p.sku, p.name, p.stock, p.threshold]),
    };
    fallbackAnswer = snapshot.lowStock.length
      ? `There are **${snapshot.lowStock.length}** SKU(s) needing attention (**${oos} out of stock**). Priority restock items: ${snapshot.lowStock.slice(0, 3).map((p) => `${p.name} (${p.stock} left)`).join(', ')}.`
      : 'All active products are currently above their reorder threshold.';
  } else if (q.includes('decrease') || q.includes('drop') || q.includes('why') || q.includes('compare') || q.includes('trend')) {
    stats = [
      { label: snapshot.currentMonth.name, value: fmtINR(snapshot.currentMonth.revenue) },
      { label: snapshot.previousMonth.name, value: fmtINR(snapshot.previousMonth.revenue) },
      { label: 'MoM Change', value: deltaPct ? `${delta >= 0 ? '+' : ''}${deltaPct}%` : fmtINR(delta) },
    ];
    chart = {
      type: 'line',
      title: 'Monthly Revenue Trend (INR)',
      data: snapshot.months.map((m) => ({ name: m.name, value: m.revenue })),
    };
    fallbackAnswer =
      delta < 0
        ? `Sales in **${snapshot.currentMonth.name}** (${fmtINR(snapshot.currentMonth.revenue)}, ${snapshot.currentMonth.orders} orders) are **${fmtINR(Math.abs(delta))} lower** than **${snapshot.previousMonth.name}** (${fmtINR(snapshot.previousMonth.revenue)}, ${snapshot.previousMonth.orders} orders). Check whether lower order volume, cancelled orders (${snapshot.cancelledOrderCount} total), or out-of-stock top SKUs (${snapshot.lowStock.filter((x) => x.stock === 0).length} OOS) contributed.`
        : `Sales in **${snapshot.currentMonth.name}** (${fmtINR(snapshot.currentMonth.revenue)}) are **up by ${fmtINR(delta)}** compared to **${snapshot.previousMonth.name}** (${fmtINR(snapshot.previousMonth.revenue)}).`;
  } else if (q.includes('pending')) {
    stats = [
      { label: 'Pending Orders', value: String(snapshot.pendingOrders.length) },
      { label: 'Pending Value', value: fmtINR(snapshot.pendingOrders.reduce((s, o) => s + Number(o.totalAmount || 0), 0)) },
    ];
    table = {
      columns: ['Order #', 'Customer', 'Total (INR)'],
      rows: snapshot.pendingOrders.map((o) => [o.orderNumber, o.customer, fmtINR(o.totalAmount)]),
    };
    fallbackAnswer = snapshot.pendingOrders.length
      ? `There are **${snapshot.pendingOrders.length}** pending order(s) awaiting confirmation/fulfillment: ${snapshot.pendingOrders.map((o) => `${o.orderNumber} (${fmtINR(o.totalAmount)})`).join(', ')}.`
      : 'Great news — there are currently no pending orders awaiting review.';
  } else if (q.includes('customer') || q.includes('frequent') || q.includes('buyer')) {
    stats = [
      { label: 'Total Customers', value: String(snapshot.totalCustomers) },
      { label: 'Top Buyer Spend', value: snapshot.frequentCustomers[0] ? fmtINR(snapshot.frequentCustomers[0].spent) : fmtINR(0) },
    ];
    table = {
      columns: ['Customer', 'Active Orders', 'Total Spent'],
      rows: snapshot.frequentCustomers.map((c) => [c.name, c.orders, fmtINR(c.spent)]),
    };
    fallbackAnswer = snapshot.frequentCustomers.length
      ? `Top repeat buyers by active spend: ${snapshot.frequentCustomers.slice(0, 3).map((c) => `**${c.name}** (${c.orders} orders, ${fmtINR(c.spent)})`).join(', ')}.`
      : 'No customer order history found yet.';
  } else if (q.includes('predict') || q.includes('forecast') || q.includes('next month')) {
    stats = [
      { label: 'Projected Next Month', value: fmtINR(snapshot.predictedNextMonth) },
      { label: 'Monthly Avg', value: fmtINR(snapshot.avgMonthlyRevenue) },
    ];
    chart = {
      type: 'line',
      title: 'Historical & Next-Month Revenue Projection (INR)',
      data: [
        ...snapshot.months.map((m) => ({ name: m.name, value: m.revenue })),
        { name: 'Next Mo (Est)', value: snapshot.predictedNextMonth },
      ],
    };
    fallbackAnswer = `Based on a linear trend over your last ${snapshot.months.length} months of active orders (monthly average **${fmtINR(snapshot.avgMonthlyRevenue)}**), projected revenue for next month is **${fmtINR(snapshot.predictedNextMonth)}**. Note: this baseline statistical projection updates live from MongoDB; connect the Python XGBoost forecasting service for SKU-level 7/15/30-day predictions.`;
  } else {
    stats = [
      { label: 'Active Revenue', value: fmtINR(snapshot.totalRevenue) },
      { label: 'Avg Order Value', value: fmtINR(snapshot.avgOrderValue) },
      { label: 'Pending Orders', value: String(snapshot.pendingOrders.length) },
      { label: 'Low/OOS Alerts', value: String(snapshot.lowStock.length) },
    ];
    chart = {
      type: 'line',
      title: 'Sales Revenue Summary (Last 7 Months)',
      data: snapshot.months.map((m) => ({ name: m.name, value: m.revenue })),
    };
    fallbackAnswer = `**Sales Summary:** Total active revenue is **${fmtINR(snapshot.totalRevenue)}** across **${snapshot.activeOrderCount}** active orders (**${snapshot.cancelledOrderCount}** cancelled), with an average order value of **${fmtINR(snapshot.avgOrderValue)}**. Currently **${snapshot.pendingOrders.length}** order(s) are pending and **${snapshot.lowStock.length}** SKU(s) need restocking.`;
  }

  const geminiText = await callGemini({
    systemPrompt:
      'You are CommerceCore Intelligence, an executive AI Business Copilot for an Indian e-commerce OMS (currency INR ₹, GST 18%). Answer concisely, accurately, and ONLY using numbers inside the provided LIVE DATABASE CONTEXT. Never fabricate statistics or products. Use ₹ formatting.',
    userMessage: query,
    contextData: snapshot,
    history,
  });

  return {
    answer: geminiText || fallbackAnswer,
    mode: geminiText ? 'gemini' : 'live-analytics',
    stats,
    chart,
    table,
    suggestions: [
      "What are today's total sales?",
      'Which product generates the highest revenue?',
      'Which products are running out of stock?',
      'Why did sales decrease this month?',
      'Show pending orders',
      'Which customers purchase frequently?',
      "Predict next month's revenue",
    ],
  };
}

function parseBudgetINR(text) {
  const cleaned = String(text || '').replace(/,/g, '').toLowerCase();
  const kMatch = cleaned.match(/(?:under|below|less than|within|budget|max|upto|up to|₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)\s*k\b/);
  if (kMatch) return Math.round(Number(kMatch[1]) * 1000);
  const numMatch = cleaned.match(/(?:under|below|less than|within|budget|max|upto|up to|₹|rs\.?|inr)\s*(\d{3,7})/);
  if (numMatch) return Number(numMatch[1]);
  return null;
}

async function runCustomerAssistant({ query, history = [], products = [], customerOrders = null, settings = STORE_DEFAULTS }) {
  const q = String(query || '').trim().toLowerCase();
  const activeProducts = products.filter((p) => p.isActive !== false);
  const budget = parseBudgetINR(q);

  // Stop-word-free keyword matching
  const stop = new Set(['suggest', 'show', 'me', 'a', 'an', 'the', 'under', 'below', 'for', 'with', 'best', 'good', 'need', 'want', 'find', 'search', 'buy', 'compare', 'between', 'and', 'or', 'is', 'my', 'order', 'status', 'track', 'return', 'policy', 'delivery', 'shipping', 'in', 'of', 'to', 'rs', 'inr', 'price', 'budget', 'products', 'product', 'items', 'item', 'what', 'how', 'can', 'i', 'less', 'than', 'within', 'up', 'upto']);
  const tokens = q.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((t) => t.length >= 3 && !stop.has(t) && !/^\d+$/.test(t));

  let matchedProducts = [];
  let fallbackAnswer = '';

  const isOrderQuery = /\b(order|track|shipment|shipped|delivered|cancel|status|ord-\d+)\b/i.test(q);
  const isPolicyQuery = /\b(return|refund|policy|shipping|delivery|gst|tax|cod|cash on delivery|warranty|free shipping)\b/i.test(q);
  const isCompare = /\b(compare|vs|versus|difference)\b/i.test(q);

  if (isOrderQuery && !isPolicyQuery) {
    const ordMatch = q.toUpperCase().match(/ORD-\d{4}-\d+/);
    if (!customerOrders) {
      fallbackAnswer = 'Please **sign in** to your CommerceCore account so I can securely look up your personal orders, tracking IDs, and cancellation eligibility.';
    } else if (ordMatch) {
      const found = customerOrders.find((o) => o.orderNumber === ordMatch[0]);
      fallbackAnswer = found
        ? `Order **${found.orderNumber}** is currently **${found.status}** (Payment: ${found.paymentStatus}, Total: **${fmtINR(found.totalAmount)}**). ${found.trackingNumber ? `Tracking ID: \`${found.trackingNumber}\`.` : 'Tracking number will be assigned when shipped.'} ${['Pending', 'Confirmed'].includes(found.status) ? 'You can cancel it online from My Orders.' : 'Online cancellation is no longer available at this stage.'}`
        : `I could not find order **${ordMatch[0]}** under your account. Check My Orders to see your exact order numbers.`;
    } else if (customerOrders.length === 0) {
      fallbackAnswer = 'You have not placed any orders yet. Explore our catalog and add items to your cart to get started!';
    } else {
      const summary = customerOrders
        .slice(0, 4)
        .map((o) => `**${o.orderNumber}** — ${o.status} (${fmtINR(o.totalAmount)})`)
        .join('\n• ');
      fallbackAnswer = `Here are your recent orders:\n• ${summary}\n\nOpen **My Orders** or **Track** for the full fulfillment timeline.`;
    }
  } else if (isPolicyQuery) {
    const freeMin = fmtINR(settings.freeShippingThreshold ?? STORE_DEFAULTS.freeShippingThreshold);
    const fee = fmtINR(settings.shippingFee ?? STORE_DEFAULTS.shippingFee);
    const gstPct = Math.round((settings.gstRate ?? STORE_DEFAULTS.gstRate) * 100);
    const days = settings.returnWindowDays ?? STORE_DEFAULTS.returnWindowDays;
    fallbackAnswer = `**CommerceCore India Policies:**\n• **Shipping:** Free pan-India shipping on orders above **${freeMin}** (flat **${fee}** below ${freeMin}).\n• **GST:** **${gstPct}% GST** is calculated clearly at checkout.\n• **Payments:** UPI (GPay, PhonePe, Paytm), Cards, NetBanking, and ${settings.codEnabled !== false ? '**Cash on Delivery (COD)**' : 'prepaid methods'}.\n• **Cancellations & Returns:** Orders in *Pending* or *Confirmed* status can be cancelled online with automatic stock restoration and refund. **${days}-day return & restock guarantee** applies after delivery.`;
  } else {
    let pool = activeProducts;
    if (budget) {
      pool = pool.filter((p) => Number(p.price) <= budget);
    }
    if (tokens.length > 0) {
      const scored = pool
        .map((p) => {
          const nameHay = `${p.name} ${p.brand || ''} ${p.category?.name || ''}`.toLowerCase();
          const tagHay = (p.tags || []).join(' ').toLowerCase();
          const descHay = String(p.description || '').toLowerCase();
          let score = 0;
          let strongHit = false;
          for (const t of tokens) {
            // Avoid matching "laptop" inside "laptop backpack" when user asked for a laptop
            const stem = t.length > 4 && t.endsWith('s') ? t.slice(0, -1) : t;
            const nameWords = nameHay.split(/[^a-z0-9]+/);
            if (nameWords.some((w) => w === t || w === stem)) {
              score += 5;
              strongHit = true;
            } else if (nameHay.includes(t) || nameHay.includes(stem)) {
              score += 3;
              strongHit = true;
            } else if (tagHay.includes(t) || tagHay.includes(stem)) {
              score += 3;
              strongHit = true;
            } else if (descHay.includes(t)) {
              score += 1;
            }
          }
          // Ignore description-only hits for single-noun product requests (e.g. "laptop" vs "laptop vault")
          if (!strongHit && tokens.length === 1) return { p, score: 0 };
          return { p, score };
        })
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score || b.p.rating - a.p.rating);
      matchedProducts = scored.map((x) => x.p).slice(0, isCompare ? 3 : 4);
    } else if (budget) {
      matchedProducts = [...pool].sort((a, b) => b.rating - a.rating || b.soldCount - a.soldCount).slice(0, 4);
    } else {
      matchedProducts = [...pool]
        .filter((p) => p.stock > 0)
        .sort((a, b) => b.soldCount - a.soldCount)
        .slice(0, 4);
    }

    if (matchedProducts.length === 0) {
      const budgetNote = budget ? ` under **${fmtINR(budget)}**` : '';
      fallbackAnswer = `Thanks for your concern! I will share your request for **"${query}"**${budgetNote} with our team so we can look into adding it soon.\n\nWe currently don't have that exact item in our live catalog, and we never list unavailable products. In the meantime, try asking for **dresses**, **smartphones**, **headphones**, **smartwatches**, **monitors**, **keyboards**, **chairs**, **backpacks**, **sneakers**, or **fitness gear**.`;
    } else if (isCompare && matchedProducts.length >= 2) {
      fallbackAnswer = `Here is a live side-by-side comparison of **${matchedProducts.length}** matching products from our catalog:`;
    } else {
      fallbackAnswer = budget
        ? `I found **${matchedProducts.length}** live catalog option(s) under **${fmtINR(budget)}**:`
        : `Here are **${matchedProducts.length}** matching product(s) from our live catalog:`;
    }
  }

  const productCards = matchedProducts.map((p) => ({
    _id: p._id,
    name: p.name,
    sku: p.sku,
    brand: p.brand,
    category: p.category?.name || 'General',
    price: p.price,
    compareAtPrice: p.compareAtPrice,
    rating: p.rating,
    stock: p.stock,
    stockStatus: p.stock <= 0 ? 'Out of Stock' : p.stock <= p.lowStockThreshold ? 'Low Stock' : 'In Stock',
    imageUrl: p.imageUrl,
    description: p.description,
  }));

  const geminiText = await callGemini({
    systemPrompt:
      'You are the CommerceCore India AI Shopping Assistant. Help shoppers discover, compare, and buy products using ONLY the LIVE DATABASE CONTEXT. Never invent products, prices, specs, stock, or order statuses. If the requested product is NOT in the catalog, reply warmly starting with: "Thanks for your concern! I will share your request with our team so we can look into adding it soon." Format all prices in INR (₹). Keep replies concise, helpful, and structured.',
    userMessage: query,
    contextData: {
      products: productCards,
      policies: {
        freeShippingThreshold: settings.freeShippingThreshold ?? STORE_DEFAULTS.freeShippingThreshold,
        shippingFee: settings.shippingFee ?? STORE_DEFAULTS.shippingFee,
        gstPercent: Math.round((settings.gstRate ?? STORE_DEFAULTS.gstRate) * 100),
        returnWindowDays: settings.returnWindowDays ?? STORE_DEFAULTS.returnWindowDays,
        codEnabled: settings.codEnabled !== false,
      },
      customerOrders: customerOrders
        ? customerOrders.slice(0, 6).map((o) => ({
            orderNumber: o.orderNumber,
            status: o.status,
            paymentStatus: o.paymentStatus,
            totalAmount: o.totalAmount,
            trackingNumber: o.trackingNumber,
          }))
        : 'not_signed_in',
    },
    history,
  });

  return {
    answer: geminiText || fallbackAnswer,
    mode: geminiText ? 'gemini' : 'live-catalog',
    products: productCards,
    compareMode: isCompare && productCards.length >= 2,
    suggestions: [
      'Suggest headphones under ₹20,000',
      'Compare keyboard and monitor',
      'Best items under ₹10,000',
      'What is your shipping and return policy?',
      'Track my orders',
    ],
  };
}

module.exports = {
  buildAdminSnapshot,
  runAdminCopilot,
  runCustomerAssistant,
  callGemini,
};
