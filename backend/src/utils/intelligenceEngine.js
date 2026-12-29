const { roundMoney } = require('../config/storeConfig');

async function callPythonAI(path, payload, timeoutMs = 4500) {
  const baseUrl = (process.env.AI_SERVICE_URL || '').trim().replace(/\/+$/, '');
  if (!baseUrl) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${baseUrl}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: ctrl.signal,
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function computeForecast({ days = 30, products = [], orders = [] }) {
  const horizon = [7, 15, 30].includes(Number(days)) ? Number(days) : 30;
  const py = await callPythonAI('/forecast', { days: horizon, products, orders });
  if (py) return py;

  const activeOrders = orders.filter((o) => o.status !== 'Cancelled');
  const qtyBySku = new Map();
  const revByMonth = new Map();
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  for (const o of activeOrders) {
    const dt = new Date(o.createdAt);
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
    revByMonth.set(key, roundMoney((revByMonth.get(key) || 0) + Number(o.totalAmount || 0)));
    for (const it of o.items || []) {
      qtyBySku.set(it.sku, (qtyBySku.get(it.sku) || 0) + Number(it.quantity || 0));
    }
  }

  const forecasts = products
    .filter((p) => p.isActive !== false)
    .map((p) => {
      const recentQty = qtyBySku.get(p.sku) || 0;
      const dailyVelocity = Math.max(recentQty / 180, Number(p.soldCount || 0) / 180);
      const predictedDemand = Math.max(0, Math.round(dailyVelocity * horizon));
      const daysUntilStockout = dailyVelocity > 0 ? Math.min(365, Math.floor(p.stock / dailyVelocity)) : 365;
      const recommendedReorderQty = Math.max(0, predictedDemand + Number(p.lowStockThreshold || 10) - Number(p.stock || 0));

      let stockoutRisk = 'Low';
      if (p.stock === 0) stockoutRisk = 'Critical';
      else if (daysUntilStockout <= 7) stockoutRisk = 'High';
      else if (daysUntilStockout <= horizon) stockoutRisk = 'Medium';

      return {
        productId: p._id,
        sku: p.sku,
        name: p.name,
        category: p.category?.name || 'General',
        currentStock: p.stock,
        dailyVelocity: roundMoney(dailyVelocity),
        predictedDemand,
        daysUntilStockout,
        recommendedReorderQty,
        stockoutRisk,
        model: 'velocity_regression',
      };
    })
    .sort((a, b) => a.daysUntilStockout - b.daysUntilStockout || b.recommendedReorderQty - a.recommendedReorderQty);

  const now = new Date();
  const series = [];
  const actuals = [];
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const val = revByMonth.get(k) || 0;
    if (val > 0) actuals.push(val);
    series.push({ label: `${monthNames[d.getMonth()]} ${String(d.getFullYear()).slice(-2)}`, actual: val, predicted: null });
  }
  const avg = actuals.length ? roundMoney(actuals.reduce((a, b) => a + b, 0) / actuals.length) : 0;
  for (let i = 1; i <= 2; i += 1) {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
    series.push({
      label: `${monthNames[d.getMonth()]} ${String(d.getFullYear()).slice(-2)} (Est)`,
      actual: null,
      predicted: roundMoney(avg * (1 + i * 0.03)),
    });
  }

  return {
    engine: 'node-statistical-fallback',
    horizonDays: horizon,
    series,
    forecasts,
  };
}

async function computeFraudScores({ orders = [] }) {
  const py = await callPythonAI('/fraud/score', { orders });
  if (py) return py;

  const totals = orders.map((o) => Number(o.totalAmount || 0));
  const mean = totals.length ? totals.reduce((a, b) => a + b, 0) / totals.length : 0;
  const variance = totals.length ? totals.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / totals.length : 0;
  const std = Math.sqrt(variance) || 1;

  const alerts = orders
    .map((o) => {
      const total = Number(o.totalAmount || 0);
      const qty = (o.items || []).reduce((s, it) => s + Number(it.quantity || 0), 0);
      const method = o.payment?.method || 'Card';
      const hour = new Date(o.createdAt).getUTCHours();

      let score = 12;
      const reasons = [];
      const z = (total - mean) / std;

      if (z >= 1.2) {
        score += 34;
        reasons.push(`Order value (₹${total.toLocaleString('en-IN')}) is ${z.toFixed(1)}σ above store average.`);
      } else if (z >= 0.6) {
        score += 18;
        reasons.push(`Order value is moderately higher than average (₹${Math.round(mean).toLocaleString('en-IN')}).`);
      }
      if (qty >= 5) {
        score += 24;
        reasons.push(`Bulk quantity alert: ${qty} units in one order.`);
      } else if (qty >= 4) {
        score += 12;
        reasons.push(`Above-average item count (${qty} units).`);
      }
      if (method === 'COD' && total > 15000) {
        score += 22;
        reasons.push('High-value Cash on Delivery (COD) order — consider confirming delivery address.');
      }
      if (hour >= 1 && hour <= 4) {
        score += 14;
        reasons.push('Placed during off-peak late-night hours (01:00–04:00 UTC).');
      }
      if (o.status === 'Cancelled') {
        score += 15;
        reasons.push('Order was cancelled after placement.');
      }
      if (reasons.length === 0) {
        reasons.push('Order matches normal customer purchasing patterns.');
      }

      const riskScore = Math.min(96, score);
      const riskLevel = riskScore >= 65 ? 'High' : riskScore >= 38 ? 'Medium' : 'Low';
      const recommendation =
        riskLevel === 'High'
          ? 'Verify phone/address manually before dispatch.'
          : riskLevel === 'Medium'
            ? 'Standard verification recommended; no automatic block.'
            : 'Proceed with normal fulfillment.';

      return {
        orderId: o._id,
        orderNumber: o.orderNumber,
        customer: o.user?.name || o.shippingAddress?.fullName || 'Customer',
        totalAmount: total,
        paymentMethod: method,
        status: o.status,
        riskScore,
        riskLevel,
        reasons,
        recommendation,
      };
    })
    .sort((a, b) => b.riskScore - a.riskScore);

  return {
    engine: 'node-statistical-fallback',
    advisoryNotice:
      'AI risk scores are advisory decision-support only. Never automatically accuse or reject customers based solely on AI predictions.',
    alerts,
  };
}

function tokenSet(p) {
  return new Set(
    `${p.name || ''} ${p.brand || ''} ${p.category?.name || ''} ${(p.tags || []).join(' ')}`
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 3)
  );
}

async function computeRecommendations({ productId = null, purchasedIds = [], limit = 4, products = [], orders = [] }) {
  const active = products.filter((p) => p.isActive !== false);
  const py = await callPythonAI('/recommendations', {
    product_id: productId,
    purchased_ids: purchasedIds,
    limit,
    products: active,
    orders,
  });
  if (py) return py;

  const byId = new Map(active.map((p) => [String(p._id), p]));
  let similar = [];
  let frequentlyBoughtTogether = [];

  if (productId && byId.has(String(productId))) {
    const target = byId.get(String(productId));
    const tSet = tokenSet(target);

    similar = active
      .filter((p) => String(p._id) !== String(productId))
      .map((p) => {
        const pSet = tokenSet(p);
        let overlap = 0;
        for (const tok of pSet) if (tSet.has(tok)) overlap += 1;
        const catBonus = p.category?.name === target.category?.name ? 2 : 0;
        return { p, score: overlap + catBonus };
      })
      .sort((a, b) => b.score - a.score || b.p.rating - a.p.rating)
      .slice(0, limit)
      .map((x) => x.p);

    const co = new Map();
    for (const o of orders) {
      const pids = (o.items || []).map((it) => String(it.product));
      if (pids.includes(String(productId))) {
        for (const pid of pids) {
          if (pid !== String(productId) && byId.has(pid)) {
            co.set(pid, (co.get(pid) || 0) + 1);
          }
        }
      }
    }
    frequentlyBoughtTogether = [...co.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([pid]) => byId.get(pid));
  }

  const bought = new Set(purchasedIds.map(String));
  const personalized = active
    .filter((p) => !bought.has(String(p._id)) && p.stock > 0)
    .sort((a, b) => b.soldCount - a.soldCount || b.rating - a.rating)
    .slice(0, limit);

  return {
    engine: 'node-statistical-fallback',
    similar,
    frequentlyBoughtTogether,
    personalized,
  };
}

module.exports = {
  computeForecast,
  computeFraudScores,
  computeRecommendations,
};
