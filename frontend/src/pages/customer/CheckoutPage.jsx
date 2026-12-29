import React, { useState, useMemo, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CreditCard,
  Smartphone,
  Landmark,
  Banknote,
  ShieldCheck,
  ArrowLeft,
  Lock,
  CheckCircle2,
  Info,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useToast } from '../../context/ToastContext';
import { apiFetch, formatCurrency } from '../../api/client';
import { ProductImage } from '../../components/ProductImage';
import {
  INDIA_STATES_CITIES,
  INDIAN_STATE_NAMES,
  INDIAN_BANKS,
  UPI_APPS,
} from '../../data/indiaLocations';

const PAYMENT_METHODS = [
  { id: 'UPI', label: 'UPI Payment', icon: Smartphone, desc: 'GPay, PhonePe, Paytm, BHIM' },
  { id: 'Card', label: 'Credit / Debit Card', icon: CreditCard, desc: 'RuPay, Visa, Mastercard' },
  { id: 'NetBanking', label: 'Net Banking', icon: Landmark, desc: 'SBI, HDFC, ICICI, Axis & more' },
  { id: 'COD', label: 'Cash on Delivery', icon: Banknote, desc: 'Pay upon arrival' },
];

function detectCardNetwork(num) {
  const digits = String(num || '').replace(/\D/g, '');
  if (digits.startsWith('4')) return 'Visa';
  if (/^5[1-5]/.test(digits) || /^2[2-7]/.test(digits)) return 'Mastercard';
  if (/^(60|65|81|82|508)/.test(digits)) return 'RuPay';
  if (/^3[47]/.test(digits)) return 'Amex';
  return 'Card';
}

function formatCardInput(raw) {
  const digits = String(raw || '').replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

function formatExpiryInput(raw) {
  const digits = String(raw || '').replace(/\D/g, '').slice(0, 4);
  if (digits.length >= 3) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return digits;
}

export function CheckoutPage() {
  const { user } = useAuth();
  const { cart, fetchCart } = useCart();
  const { toast } = useToast();
  const navigate = useNavigate();

  const initialState = INDIA_STATES_CITIES[user?.address?.state] ? user.address.state : 'Karnataka';
  const initialCities = INDIA_STATES_CITIES[initialState] || [];
  const initialCity = initialCities.includes(user?.address?.city)
    ? user.address.city
    : initialCities[0] || '';

  const [shipping, setShipping] = useState({
    fullName: user?.name || '',
    phone: user?.phone || '+91 98450 39288',
    street: user?.address?.street || '',
    state: initialState,
    city: initialCity,
    postalCode: user?.address?.postalCode || '',
    country: 'India',
  });
  const [customCity, setCustomCity] = useState('');

  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [paymentConfig, setPaymentConfig] = useState({ mode: 'simulation', razorpayKeyId: '', merchantUpiId: '', merchantName: 'CommerceCore India' });
  const [utrNumber, setUtrNumber] = useState('');
  const [upiModalOpen, setUpiModalOpen] = useState(false);
  const [pendingFinalCity, setPendingFinalCity] = useState('');

  useEffect(() => {
    apiFetch('/orders/payment-config')
      .then((cfg) => setPaymentConfig(cfg || { mode: 'simulation', razorpayKeyId: '' }))
      .catch(() => {});
  }, []);

  const loadRazorpayScript = () =>
    new Promise((resolve) => {
      if (window.Razorpay) {
        resolve(true);
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  const [selectedUpiApp, setSelectedUpiApp] = useState('gpay');
  const [upiId, setUpiId] = useState('customer@okaxis');
  const [upiVerified, setUpiVerified] = useState(true);

  const [cardHolder, setCardHolder] = useState(user?.name || '');
  const [cardNumber, setCardNumber] = useState('4532 8910 2234 4242');
  const [cardExpiry, setCardExpiry] = useState('08/29');
  const [cardCvv, setCardCvv] = useState('418');

  const [selectedBank, setSelectedBank] = useState(INDIAN_BANKS[0]);
  const [notes, setNotes] = useState('');
  const [simulateFailure, setSimulateFailure] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [idempotencyKey] = useState(() =>
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `ord-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  );

  const availableCities = useMemo(
    () => INDIA_STATES_CITIES[shipping.state] || [],
    [shipping.state]
  );

  const handleStateChange = (nextState) => {
    const cities = INDIA_STATES_CITIES[nextState] || [];
    setShipping((prev) => ({
      ...prev,
      state: nextState,
      city: cities[0] || '',
    }));
    setCustomCity('');
  };

  const handleUpiAppSelect = (app) => {
    setSelectedUpiApp(app.id);
    const handleBase = (upiId.split('@')[0] || 'customer').replace(/[^a-zA-Z0-9._-]/g, '');
    setUpiId(`${handleBase}${app.suffix}`);
    setUpiVerified(true);
    setError('');
  };

  const handleVerifyUpi = () => {
    setError('');
    const trimmed = upiId.trim();
    if (!/^[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}$/.test(trimmed)) {
      setUpiVerified(false);
      setError('Enter a valid UPI ID format like yourname@okaxis, yourname@ybl, or yourname@paytm.');
      return;
    }
    setUpiVerified(true);
    toast.success(`UPI ID ${trimmed} verified for test payment.`);
  };

  if (cart.items.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-zinc-200 p-12 text-center">
        <h1 className="text-xl font-bold text-zinc-950">Your cart is empty</h1>
        <p className="text-sm text-zinc-500 mt-1">Add products to your cart before checking out.</p>
        <Link
          to="/"
          className="inline-flex items-center gap-2 mt-5 px-5 py-2.5 rounded-xl bg-zinc-950 text-white text-sm font-semibold"
        >
          Return to Store
        </Link>
      </div>
    );
  }

  const finalizeOrder = async (finalCity, extraPayment = {}) => {
    setSubmitting(true);
    try {
      const res = await apiFetch('/orders', {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify({
          idempotencyKey,
          shippingAddress: {
            ...shipping,
            city: finalCity,
            country: 'India',
          },
          paymentMethod,
          paymentDetails: {
            cardNumber: paymentMethod === 'Card' ? cardNumber.replace(/\D/g, '') : '',
            cardExpiry: paymentMethod === 'Card' ? cardExpiry : '',
            cardCvv: paymentMethod === 'Card' ? cardCvv : '',
            cardHolder: paymentMethod === 'Card' ? cardHolder : '',
            upiId: paymentMethod === 'UPI' ? upiId.trim() : '',
            upiApp: paymentMethod === 'UPI' ? selectedUpiApp : '',
            bankName: paymentMethod === 'NetBanking' ? selectedBank : '',
            utrNumber: paymentMethod === 'UPI' ? utrNumber.trim() : '',
            ...extraPayment,
          },
          notes,
          simulateFailure,
        }),
      });
      await fetchCart();
      setUpiModalOpen(false);
      toast.success(res.message);
      navigate(`/track/${res.order.orderNumber}`, { replace: true });
    } catch (err) {
      setUpiModalOpen(false);
      if (err.status === 401) {
        toast.info('Your session expired. Please sign in again.');
        navigate('/login', { state: { from: '/checkout' } });
      } else {
        setError(err.message || 'Unable to place order.');
        toast.error(err.message || 'Checkout failed.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const finalCity = shipping.city === '__OTHER__' ? customCity.trim() : shipping.city.trim();

    if (!shipping.fullName.trim()) {
      setError('Please enter the recipient full name.');
      return;
    }
    if (!shipping.phone.trim()) {
      setError('Please enter a valid contact phone number.');
      return;
    }
    if (!shipping.street.trim()) {
      setError('Please enter your street / house / flat address.');
      return;
    }
    if (!shipping.state) {
      setError('Please select your State.');
      return;
    }
    if (!finalCity) {
      setError('Please select or enter your City.');
      return;
    }
    if (!/^\d{6}$/.test(shipping.postalCode.trim())) {
      setError('Please enter a valid 6-digit Indian PIN Code (e.g. 560038).');
      return;
    }

    // Payment method-specific validation
    if (paymentMethod === 'UPI') {
      if (paymentConfig.mode === 'direct-upi') {
        const cleanUtr = utrNumber.trim().replace(/[^a-zA-Z0-9]/g, '');
        if (cleanUtr.length < 8) {
          setError('After completing payment in your UPI app, enter the 12-digit UTR / Transaction Reference Number.');
          return;
        }
      } else if (paymentConfig.mode !== 'razorpay') {
        const cleanUpi = upiId.trim();
        if (!/^[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}$/.test(cleanUpi)) {
          setError('Please enter a valid UPI ID (e.g. name@okaxis, name@ybl, name@paytm).');
          return;
        }
        // Open interactive UPI approval modal in test mode
        setPendingFinalCity(finalCity);
        setUpiModalOpen(true);
        return;
      }
    } else if (paymentMethod === 'Card') {
      const cardDigits = cardNumber.replace(/\D/g, '');
      if (cardDigits.length < 13 || cardDigits.length > 16) {
        setError('Please enter a valid 13–16 digit card number.');
        return;
      }
      const expMatch = cardExpiry.match(/^(\d{2})\/(\d{2})$/);
      if (!expMatch || Number(expMatch[1]) < 1 || Number(expMatch[1]) > 12) {
        setError('Please enter a valid card expiry date in MM/YY format (e.g. 08/29).');
        return;
      }
      if (!/^\d{3,4}$/.test(cardCvv.trim())) {
        setError('Please enter a valid 3 or 4-digit CVV.');
        return;
      }
    }

    setSubmitting(true);
    try {
      // Real Razorpay Checkout flow (UPI / GPay / PhonePe / Paytm / Card / NetBanking)
      if (paymentConfig.mode === 'razorpay' && paymentMethod !== 'COD') {
        const sdkOk = await loadRazorpayScript();
        if (!sdkOk) {
          setError('Unable to load Razorpay Checkout SDK. Check your internet connection.');
          setSubmitting(false);
          return;
        }
        const rzpInit = await apiFetch('/orders/razorpay/create', { method: 'POST' });
        await new Promise((resolve, reject) => {
          const rzp = new window.Razorpay({
            key: rzpInit.keyId,
            amount: rzpInit.amount,
            currency: rzpInit.currency,
            name: 'CommerceCore India',
            description: `Order payment (${cart.itemCount} item(s))`,
            order_id: rzpInit.razorpayOrderId,
            prefill: {
              name: shipping.fullName,
              email: user?.email || '',
              contact: shipping.phone,
            },
            theme: { color: '#18181b' },
            handler: async (response) => {
              try {
                const verified = await apiFetch('/orders/razorpay/verify', {
                  method: 'POST',
                  body: JSON.stringify({
                    ...response,
                    paymentMethod,
                    shippingAddress: { ...shipping, city: finalCity, country: 'India' },
                    notes,
                  }),
                });
                await fetchCart();
                toast.success(verified.message);
                navigate(`/track/${verified.order.orderNumber}`, { replace: true });
                resolve();
              } catch (verErr) {
                reject(verErr);
              }
            },
            modal: {
              ondismiss: () => reject(new Error('Payment cancelled before completion.')),
            },
          });
          rzp.open();
        });
        return;
      }

      await finalizeOrder(finalCity);
    } catch (err) {
      if (err.status === 401) {
        toast.info('Your session expired. Please sign in again.');
        navigate('/login', { state: { from: '/checkout' } });
      } else {
        setError(err.message || 'Unable to place order.');
        toast.error(err.message || 'Checkout failed.');
      }
      setSubmitting(false);
    }
  };

  const cardNetwork = detectCardNetwork(cardNumber);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/cart" className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-500 hover:text-zinc-950 mb-1">
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Cart
          </Link>
          <h1 className="text-2xl font-bold text-zinc-950 tracking-tight">Checkout &amp; Payment</h1>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
          <Lock className="w-3.5 h-3.5" /> Secure Checkout
        </span>
      </div>

      {/* Honest Payment Mode Status Notice */}
      <div className={`rounded-2xl border px-4 py-3 text-xs flex items-start gap-2.5 ${
        paymentConfig.mode === 'razorpay'
          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
          : 'bg-zinc-50 border-zinc-200 text-zinc-600'
      }`}>
        <Info className="w-4 h-4 shrink-0 mt-0.5" />
        <p>
          {paymentConfig.mode === 'razorpay' ? (
            <>
              <strong>Live Razorpay Gateway Connected:</strong> Clicking <em>Pay &amp; Place Order</em> opens the official Razorpay Checkout supporting real UPI apps (Google Pay, PhonePe, Paytm, BHIM), QR scan, Cards, and NetBanking.
            </>
          ) : (
            <>
              <strong>Test Payment Mode (No real money charged):</strong> Real bank-to-bank UPI/Card transactions require a merchant gateway account. Add your <code className="px-1 py-0.5 rounded bg-zinc-200/70 font-mono text-[11px]">RAZORPAY_KEY_ID</code> &amp; <code className="px-1 py-0.5 rounded bg-zinc-200/70 font-mono text-[11px]">RAZORPAY_KEY_SECRET</code> in <code className="px-1 py-0.5 rounded bg-zinc-200/70 font-mono text-[11px]">backend/.env</code> (or Vercel Environment Variables) to activate real UPI &amp; Card payments immediately.
            </>
          )}
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 space-y-6">
          {/* 1. Shipping Address with Indian State & City Dropdowns */}
          <section className="bg-white rounded-2xl border border-zinc-200/80 p-6">
            <h2 className="text-base font-bold text-zinc-950 mb-4">1. Shipping Information (India)</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="sh-name" className="block text-xs font-semibold text-zinc-700 mb-1">Full Name *</label>
                <input
                  id="sh-name"
                  required
                  autoComplete="name"
                  value={shipping.fullName}
                  onChange={(e) => setShipping({ ...shipping, fullName: e.target.value })}
                  className="cc-input"
                />
              </div>
              <div>
                <label htmlFor="sh-phone" className="block text-xs font-semibold text-zinc-700 mb-1">Phone Number *</label>
                <input
                  id="sh-phone"
                  type="tel"
                  required
                  autoComplete="tel"
                  placeholder="+91 98765 43210"
                  value={shipping.phone}
                  onChange={(e) => setShipping({ ...shipping, phone: e.target.value })}
                  className="cc-input"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="sh-street" className="block text-xs font-semibold text-zinc-700 mb-1">Street Address / Flat / Landmark *</label>
                <input
                  id="sh-street"
                  required
                  autoComplete="street-address"
                  placeholder="12 MG Road, Indiranagar, Flat 4B"
                  value={shipping.street}
                  onChange={(e) => setShipping({ ...shipping, street: e.target.value })}
                  className="cc-input"
                />
              </div>

              <div>
                <label htmlFor="sh-state" className="block text-xs font-semibold text-zinc-700 mb-1">State / UT *</label>
                <select
                  id="sh-state"
                  required
                  value={shipping.state}
                  onChange={(e) => handleStateChange(e.target.value)}
                  className="cc-input cursor-pointer"
                >
                  <option value="">Select State / UT</option>
                  {INDIAN_STATE_NAMES.map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="sh-city" className="block text-xs font-semibold text-zinc-700 mb-1">City *</label>
                <select
                  id="sh-city"
                  required
                  value={shipping.city}
                  onChange={(e) => setShipping({ ...shipping, city: e.target.value })}
                  disabled={!shipping.state}
                  className="cc-input cursor-pointer"
                >
                  <option value="">Select City</option>
                  {availableCities.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                  <option value="__OTHER__">Other city (type manually)</option>
                </select>
              </div>

              {shipping.city === '__OTHER__' && (
                <div className="sm:col-span-2">
                  <label htmlFor="sh-custom-city" className="block text-xs font-semibold text-zinc-700 mb-1">Enter City / Town *</label>
                  <input
                    id="sh-custom-city"
                    required
                    placeholder="Enter your city or town"
                    value={customCity}
                    onChange={(e) => setCustomCity(e.target.value)}
                    className="cc-input"
                  />
                </div>
              )}

              <div>
                <label htmlFor="sh-zip" className="block text-xs font-semibold text-zinc-700 mb-1">PIN Code (6 digits) *</label>
                <input
                  id="sh-zip"
                  required
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="560038"
                  autoComplete="postal-code"
                  value={shipping.postalCode}
                  onChange={(e) => setShipping({ ...shipping, postalCode: e.target.value.replace(/\D/g, '').slice(0, 6) })}
                  className="cc-input font-mono"
                />
              </div>

              <div>
                <label htmlFor="sh-country" className="block text-xs font-semibold text-zinc-700 mb-1">Country</label>
                <input id="sh-country" value="India" disabled className="cc-input" />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="sh-notes" className="block text-xs font-semibold text-zinc-700 mb-1">Delivery Notes (optional)</label>
                <input
                  id="sh-notes"
                  placeholder="Leave at security gate, call upon arrival..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="cc-input"
                />
              </div>
            </div>
          </section>

          {/* 2. Payment Method */}
          <section className="bg-white rounded-2xl border border-zinc-200/80 p-6">
            <h2 className="text-base font-bold text-zinc-950 mb-4">2. Payment Method</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
              {PAYMENT_METHODS.map((pm) => {
                const Icon = pm.icon;
                const active = paymentMethod === pm.id;
                return (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() => {
                      setPaymentMethod(pm.id);
                      setError('');
                    }}
                    className={`flex items-center gap-3 p-3.5 rounded-xl border text-left transition cursor-pointer ${
                      active
                        ? 'border-zinc-950 bg-zinc-50 ring-1 ring-zinc-950'
                        : 'border-zinc-200 hover:border-zinc-400'
                    }`}
                  >
                    <Icon className={`w-5 h-5 shrink-0 ${active ? 'text-zinc-950' : 'text-zinc-500'}`} />
                    <div>
                      <p className="text-sm font-semibold text-zinc-950">{pm.label}</p>
                      <p className="text-xs text-zinc-500">{pm.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            {paymentMethod === 'UPI' && (
              <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-3">
                {paymentConfig.mode === 'direct-upi' && paymentConfig.merchantUpiId ? (
                  <div className="space-y-3">
                    <div className="rounded-xl bg-white border border-zinc-200 p-3.5 text-xs space-y-1.5">
                      <p className="font-semibold text-zinc-950">Pay directly via any UPI App</p>
                      <p className="text-zinc-600">
                        Merchant UPI ID: <code className="font-mono font-bold text-zinc-950">{paymentConfig.merchantUpiId}</code>
                      </p>
                      <p className="text-zinc-600">
                        Amount: <strong className="text-zinc-950">{formatCurrency(cart.totalAmount)}</strong>
                      </p>
                      <a
                        href={`upi://pay?${new URLSearchParams({
                          pa: paymentConfig.merchantUpiId,
                          pn: paymentConfig.merchantName || 'CommerceCore India',
                          am: Number(cart.totalAmount || 0).toFixed(2),
                          cu: 'INR',
                          tn: 'CommerceCore Order',
                        }).toString()}`}
                        className="inline-flex items-center gap-2 mt-2 px-4 py-2 rounded-xl bg-zinc-950 text-white font-semibold hover:bg-zinc-800 transition"
                      >
                        <Smartphone className="w-4 h-4" />
                        Open GPay / PhonePe / Paytm
                      </a>
                    </div>
                    <div>
                      <label htmlFor="upi-utr" className="block text-xs font-semibold text-zinc-700 mb-1">
                        Enter UPI UTR / Transaction Reference ID *
                      </label>
                      <input
                        id="upi-utr"
                        value={utrNumber}
                        onChange={(e) => setUtrNumber(e.target.value)}
                        placeholder="e.g. 436512897654"
                        className="cc-input font-mono"
                      />
                      <p className="text-[11px] text-zinc-500 mt-1">
                        Order stays <strong>Pending</strong> until admin verifies the UPI reference against bank settlement.
                      </p>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap gap-2">
                      {UPI_APPS.map((app) => (
                        <button
                          key={app.id}
                          type="button"
                          onClick={() => handleUpiAppSelect(app)}
                          className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer ${
                            selectedUpiApp === app.id
                              ? 'bg-zinc-950 text-white border-zinc-950'
                              : 'bg-white text-zinc-700 border-zinc-200 hover:border-zinc-400'
                          }`}
                        >
                          {app.label}
                        </button>
                      ))}
                    </div>

                    <div>
                      <label htmlFor="upi-id" className="block text-xs font-semibold text-zinc-700 mb-1">UPI ID</label>
                      <div className="flex gap-2">
                        <input
                          id="upi-id"
                          value={upiId}
                          onChange={(e) => {
                            setUpiId(e.target.value);
                            setUpiVerified(false);
                          }}
                          placeholder="yourname@okaxis"
                          className="cc-input flex-1 font-mono"
                        />
                        <button
                          type="button"
                          onClick={handleVerifyUpi}
                          className="px-4 py-2 rounded-xl border border-zinc-300 bg-white hover:bg-zinc-100 text-xs font-semibold text-zinc-900 cursor-pointer shrink-0"
                        >
                          Verify
                        </button>
                      </div>
                      {upiVerified && (
                        <p className="text-xs text-emerald-700 font-medium mt-1.5 flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> UPI ID format verified (Test Mode)
                        </p>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

            {paymentMethod === 'Card' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-xl bg-zinc-50 border border-zinc-200">
                <div className="sm:col-span-3">
                  <label htmlFor="card-holder" className="block text-xs font-semibold text-zinc-700 mb-1">Name on Card</label>
                  <input
                    id="card-holder"
                    value={cardHolder}
                    onChange={(e) => setCardHolder(e.target.value)}
                    placeholder="Priya Sharma"
                    className="cc-input"
                  />
                </div>
                <div className="sm:col-span-3">
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="card-num" className="block text-xs font-semibold text-zinc-700">Card Number (Test Mode)</label>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-white border border-zinc-200 text-zinc-700">
                      {cardNetwork}
                    </span>
                  </div>
                  <input
                    id="card-num"
                    inputMode="numeric"
                    value={cardNumber}
                    onChange={(e) => setCardNumber(formatCardInput(e.target.value))}
                    placeholder="4532 8910 2234 4242"
                    className="cc-input font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="card-exp" className="block text-xs font-semibold text-zinc-700 mb-1">Expiry (MM/YY)</label>
                  <input
                    id="card-exp"
                    inputMode="numeric"
                    maxLength={5}
                    placeholder="08/29"
                    value={cardExpiry}
                    onChange={(e) => setCardExpiry(formatExpiryInput(e.target.value))}
                    className="cc-input font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="card-cvv" className="block text-xs font-semibold text-zinc-700 mb-1">CVV</label>
                  <input
                    id="card-cvv"
                    inputMode="numeric"
                    maxLength={4}
                    placeholder="418"
                    value={cardCvv}
                    onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    className="cc-input font-mono"
                  />
                </div>
              </div>
            )}

            {paymentMethod === 'NetBanking' && (
              <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200">
                <label htmlFor="nb-bank" className="block text-xs font-semibold text-zinc-700 mb-1">Select Bank</label>
                <select
                  id="nb-bank"
                  value={selectedBank}
                  onChange={(e) => setSelectedBank(e.target.value)}
                  className="cc-input cursor-pointer"
                >
                  {INDIAN_BANKS.map((bank) => (
                    <option key={bank} value={bank}>{bank}</option>
                  ))}
                </select>
              </div>
            )}

            <label className="mt-4 flex items-center gap-2 text-xs text-zinc-500 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={simulateFailure}
                onChange={(e) => setSimulateFailure(e.target.checked)}
                className="rounded border-zinc-300"
              />
              Simulate failed payment (developer test: verifies stock is not reduced on failure)
            </label>
          </section>
        </div>

        {/* Summary */}
        <aside className="bg-white rounded-2xl border border-zinc-200/80 p-6 sticky top-24 space-y-4">
          <h2 className="text-base font-bold text-zinc-950">Review Order</h2>
          <div className="divide-y divide-zinc-100 max-h-64 overflow-y-auto pr-1">
            {cart.items.map(({ product, quantity, subtotal }) => (
              <div key={product._id} className="py-2.5 flex items-center gap-3">
                <ProductImage src={product.imageUrl} alt={product.name} className="w-12 h-12 rounded-lg object-cover shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-zinc-950 truncate">{product.name}</p>
                  <p className="text-[11px] text-zinc-500">Qty: {quantity} &times; {formatCurrency(product.price)}</p>
                </div>
                <p className="text-xs font-bold text-zinc-950 shrink-0">{formatCurrency(subtotal)}</p>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-zinc-200 space-y-2 text-sm">
            <div className="flex justify-between text-zinc-600">
              <span>Subtotal</span>
              <span>{formatCurrency(cart.subtotal)}</span>
            </div>
            <div className="flex justify-between text-zinc-600">
              <span>Shipping</span>
              <span>{cart.shippingCost === 0 ? 'FREE' : formatCurrency(cart.shippingCost)}</span>
            </div>
            <div className="flex justify-between text-zinc-600">
              <span>GST (18%)</span>
              <span>{formatCurrency(cart.tax)}</span>
            </div>
            <div className="flex justify-between font-bold text-base text-zinc-950 pt-2 border-t border-zinc-200">
              <span>Total Due</span>
              <span>{formatCurrency(cart.totalAmount)}</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || cart.hasStockIssue}
            className="w-full py-3 px-4 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-sm font-semibold transition cursor-pointer disabled:opacity-60"
          >
            {submitting
              ? 'Processing Payment...'
              : paymentMethod === 'COD'
                ? `Place Order (${formatCurrency(cart.totalAmount)})`
                : `Pay & Place Order (${formatCurrency(cart.totalAmount)})`}
          </button>

          <p className="text-[11px] text-zinc-500 flex items-center justify-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            Atomic stock reservation prevents overselling
          </p>
        </aside>
      </form>

      {/* Interactive UPI Payment Approval Modal (Test Mode) */}
      {upiModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="UPI Payment Request"
          className="fixed inset-0 z-50 bg-zinc-950/45 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl border border-zinc-200 shadow-2xl max-w-sm w-full p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-zinc-950 text-white flex items-center justify-center">
                <Smartphone className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-zinc-950">UPI Collect Request</h2>
                <p className="text-xs text-zinc-500">
                  {UPI_APPS.find((a) => a.id === selectedUpiApp)?.label || 'UPI App'} &bull; Test Mode
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-zinc-50 border border-zinc-200 p-4 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-zinc-500">Merchant</span>
                <span className="font-semibold text-zinc-950">CommerceCore India</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">UPI ID</span>
                <span className="font-mono font-semibold text-zinc-950">{upiId}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-zinc-200 text-sm font-bold text-zinc-950">
                <span>Amount</span>
                <span>{formatCurrency(cart.totalAmount)}</span>
              </div>
            </div>

            <p className="text-[11px] text-zinc-500 leading-relaxed">
              No real money will be charged in Test Mode. Add <code className="font-mono">MERCHANT_UPI_ID</code> (direct UPI app link) or <code className="font-mono">RAZORPAY_KEY_ID</code> to accept live payments.
            </p>

            <div className="flex gap-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setUpiModalOpen(false)}
                className="flex-1 py-2.5 rounded-xl border border-zinc-200 hover:bg-zinc-50 text-xs font-semibold text-zinc-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => finalizeOrder(pendingFinalCity)}
                className="flex-1 py-2.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Confirming...' : 'Approve UPI Payment'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
