import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CreditCard, Smartphone, Landmark, Banknote, ShieldCheck, ArrowLeft, Lock } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useToast } from '../../context/ToastContext';
import { apiFetch, formatCurrency } from '../../api/client';
import { ProductImage } from '../../components/ProductImage';

const PAYMENT_METHODS = [
  { id: 'Card', label: 'Credit / Debit Card', icon: CreditCard, desc: 'Instant authorization' },
  { id: 'UPI', label: 'UPI Payment', icon: Smartphone, desc: 'Fast mobile pay' },
  { id: 'NetBanking', label: 'Net Banking', icon: Landmark, desc: 'Direct bank transfer' },
  { id: 'COD', label: 'Cash on Delivery', icon: Banknote, desc: 'Pay upon arrival' },
];

export function CheckoutPage() {
  const { user } = useAuth();
  const { cart, fetchCart } = useCart();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [shipping, setShipping] = useState({
    fullName: user?.name || '',
    phone: user?.phone || '+1 (555) 392-8812',
    street: user?.address?.street || '',
    city: user?.address?.city || '',
    state: user?.address?.state || '',
    postalCode: user?.address?.postalCode || '',
    country: user?.address?.country || 'United States',
  });
  const [paymentMethod, setPaymentMethod] = useState('Card');
  const [cardNumber, setCardNumber] = useState('4532 8910 2234 4242');
  const [cardExpiry, setCardExpiry] = useState('08/29');
  const [cardCvv, setCardCvv] = useState('418');
  const [upiId, setUpiId] = useState('customer@upi');
  const [notes, setNotes] = useState('');
  const [simulateFailure, setSimulateFailure] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (cart.items.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
        <h1 className="text-xl font-bold text-[#0f1f3d]">Your cart is empty</h1>
        <p className="text-sm text-slate-500 mt-1">Add products to your cart before checking out.</p>
        <Link
          to="/"
          className="inline-flex items-center gap-2 mt-5 px-5 py-2.5 rounded-lg bg-[#1e3a8a] text-white text-sm font-semibold"
        >
          Return to Store
        </Link>
      </div>
    );
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const requiredFields = ['fullName', 'phone', 'street', 'city', 'state', 'postalCode'];
    for (const f of requiredFields) {
      if (!shipping[f].trim()) {
        setError('Please complete all required shipping address fields.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await apiFetch('/orders', {
        method: 'POST',
        body: JSON.stringify({
          shippingAddress: shipping,
          paymentMethod,
          paymentDetails: {
            cardNumber,
            cardExpiry,
            cardCvv,
            upiId,
          },
          notes,
          simulateFailure,
        }),
      });
      await fetchCart();
      toast.success(res.message);
      navigate(`/track/${res.order.orderNumber}`, { replace: true });
    } catch (err) {
      setError(err.message || 'Unable to place order.');
      toast.error(err.message || 'Checkout failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <Link to="/cart" className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-[#0f1f3d] mb-1">
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Cart
          </Link>
          <h1 className="text-2xl font-extrabold text-[#0f1f3d] tracking-tight">Checkout &amp; Payment</h1>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
          <Lock className="w-3.5 h-3.5" /> Secure Checkout
        </span>
      </div>

      {error && (
        <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 space-y-6">
          {/* Shipping Address */}
          <section className="bg-white rounded-2xl border border-slate-200 p-6">
            <h2 className="text-base font-bold text-[#0f1f3d] mb-4">1. Shipping Information</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="sh-name" className="block text-xs font-semibold text-slate-700 mb-1">Full Name *</label>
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
                <label htmlFor="sh-phone" className="block text-xs font-semibold text-slate-700 mb-1">Phone Number *</label>
                <input
                  id="sh-phone"
                  type="tel"
                  required
                  autoComplete="tel"
                  value={shipping.phone}
                  onChange={(e) => setShipping({ ...shipping, phone: e.target.value })}
                  className="cc-input"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="sh-street" className="block text-xs font-semibold text-slate-700 mb-1">Street Address *</label>
                <input
                  id="sh-street"
                  required
                  autoComplete="street-address"
                  placeholder="742 Evergreen Terrace, Apt 4B"
                  value={shipping.street}
                  onChange={(e) => setShipping({ ...shipping, street: e.target.value })}
                  className="cc-input"
                />
              </div>
              <div>
                <label htmlFor="sh-city" className="block text-xs font-semibold text-slate-700 mb-1">City *</label>
                <input
                  id="sh-city"
                  required
                  autoComplete="address-level2"
                  value={shipping.city}
                  onChange={(e) => setShipping({ ...shipping, city: e.target.value })}
                  className="cc-input"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="sh-state" className="block text-xs font-semibold text-slate-700 mb-1">State *</label>
                  <input
                    id="sh-state"
                    required
                    autoComplete="address-level1"
                    value={shipping.state}
                    onChange={(e) => setShipping({ ...shipping, state: e.target.value })}
                    className="cc-input"
                  />
                </div>
                <div>
                  <label htmlFor="sh-zip" className="block text-xs font-semibold text-slate-700 mb-1">Postal Code *</label>
                  <input
                    id="sh-zip"
                    required
                    autoComplete="postal-code"
                    value={shipping.postalCode}
                    onChange={(e) => setShipping({ ...shipping, postalCode: e.target.value })}
                    className="cc-input"
                  />
                </div>
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="sh-notes" className="block text-xs font-semibold text-slate-700 mb-1">Delivery Notes (optional)</label>
                <input
                  id="sh-notes"
                  placeholder="Leave at front desk, call upon arrival..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="cc-input"
                />
              </div>
            </div>
          </section>

          {/* Payment */}
          <section className="bg-white rounded-2xl border border-slate-200 p-6">
            <h2 className="text-base font-bold text-[#0f1f3d] mb-4">2. Payment Method</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
              {PAYMENT_METHODS.map((pm) => {
                const Icon = pm.icon;
                const active = paymentMethod === pm.id;
                return (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() => setPaymentMethod(pm.id)}
                    className={`flex items-center gap-3 p-3.5 rounded-xl border text-left transition cursor-pointer ${
                      active
                        ? 'border-[#1e3a8a] bg-blue-50/50 ring-1 ring-[#1e3a8a]'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <Icon className={`w-5 h-5 shrink-0 ${active ? 'text-[#1e3a8a]' : 'text-slate-500'}`} />
                    <div>
                      <p className="text-sm font-semibold text-[#0f1f3d]">{pm.label}</p>
                      <p className="text-xs text-slate-500">{pm.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            {paymentMethod === 'Card' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
                <div className="sm:col-span-3">
                  <label htmlFor="card-num" className="block text-xs font-semibold text-slate-700 mb-1">Card Number (Test Mode)</label>
                  <input
                    id="card-num"
                    value={cardNumber}
                    onChange={(e) => setCardNumber(e.target.value)}
                    className="cc-input font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="card-exp" className="block text-xs font-semibold text-slate-700 mb-1">Expiry (MM/YY)</label>
                  <input id="card-exp" value={cardExpiry} onChange={(e) => setCardExpiry(e.target.value)} className="cc-input font-mono" />
                </div>
                <div>
                  <label htmlFor="card-cvv" className="block text-xs font-semibold text-slate-700 mb-1">CVV</label>
                  <input id="card-cvv" value={cardCvv} onChange={(e) => setCardCvv(e.target.value)} className="cc-input font-mono" />
                </div>
              </div>
            )}

            {paymentMethod === 'UPI' && (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <label htmlFor="upi-id" className="block text-xs font-semibold text-slate-700 mb-1">UPI ID</label>
                <input
                  id="upi-id"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="yourname@okaxis"
                  className="cc-input"
                />
              </div>
            )}

            <label className="mt-4 flex items-center gap-2 text-xs text-slate-500 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={simulateFailure}
                onChange={(e) => setSimulateFailure(e.target.checked)}
                className="rounded border-slate-300"
              />
              Simulate failed payment (verifies inventory is not deducted when payment fails)
            </label>
          </section>
        </div>

        {/* Summary */}
        <aside className="bg-white rounded-2xl border border-slate-200 p-6 sticky top-24 space-y-4">
          <h2 className="text-base font-bold text-[#0f1f3d]">Review Order</h2>
          <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto pr-1">
            {cart.items.map(({ product, quantity, subtotal }) => (
              <div key={product._id} className="py-2.5 flex items-center gap-3">
                <ProductImage src={product.imageUrl} alt={product.name} className="w-12 h-12 rounded-lg object-cover shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-[#0f1f3d] truncate">{product.name}</p>
                  <p className="text-[11px] text-slate-500">Qty: {quantity} &times; {formatCurrency(product.price)}</p>
                </div>
                <p className="text-xs font-bold text-[#0f1f3d] shrink-0">{formatCurrency(subtotal)}</p>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-slate-200 space-y-2 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span>{formatCurrency(cart.subtotal)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Shipping</span>
              <span>{cart.shippingCost === 0 ? 'FREE' : formatCurrency(cart.shippingCost)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Tax (8%)</span>
              <span>{formatCurrency(cart.tax)}</span>
            </div>
            <div className="flex justify-between font-extrabold text-base text-[#0f1f3d] pt-2 border-t border-slate-200">
              <span>Total Due</span>
              <span>{formatCurrency(cart.totalAmount)}</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || cart.hasStockIssue}
            className="w-full py-3 px-4 rounded-xl bg-[#1e3a8a] hover:bg-[#172e59] text-white text-sm font-semibold transition cursor-pointer disabled:opacity-60"
          >
            {submitting
              ? 'Processing Payment...'
              : paymentMethod === 'COD'
                ? `Place Order (${formatCurrency(cart.totalAmount)})`
                : `Pay & Place Order (${formatCurrency(cart.totalAmount)})`}
          </button>

          <p className="text-[11px] text-slate-500 flex items-center justify-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            Atomic stock reservation prevents overselling
          </p>
        </aside>
      </form>
    </div>
  );
}
