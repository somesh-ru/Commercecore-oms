import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShoppingCart, Minus, Plus, Trash2, ArrowRight, AlertTriangle } from 'lucide-react';
import { useCart } from '../../context/CartContext';
import { useToast } from '../../context/ToastContext';
import { formatCurrency } from '../../api/client';
import { ProductImage } from '../../components/ProductImage';

export function CartPage() {
  const { cart, loading, updateItemQuantity, removeItem, clearCart } = useCart();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [busyId, setBusyId] = useState('');

  const handleQty = async (productId, nextQty) => {
    setBusyId(productId);
    try {
      await updateItemQuantity(productId, nextQty);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyId('');
    }
  };

  const handleRemove = async (productId) => {
    setBusyId(productId);
    try {
      await removeItem(productId);
      toast.info('Item removed from cart.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyId('');
    }
  };

  const handleClear = async () => {
    try {
      await clearCart();
      toast.info('Shopping cart cleared.');
    } catch (err) {
      toast.error(err.message);
    }
  };

  if (loading && cart.items.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-sm text-slate-500">
        Loading your shopping cart...
      </div>
    );
  }

  if (cart.items.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 py-16 px-4 text-center">
        <ShoppingCart className="w-14 h-14 text-slate-300 mx-auto mb-3" />
        <h1 className="text-xl font-bold text-[#09090b]">Your shopping cart is empty</h1>
        <p className="text-sm text-slate-500 mt-1">Explore our catalog to add in-stock products.</p>
        <Link
          to="/"
          className="inline-flex items-center gap-2 mt-5 px-5 py-2.5 rounded-lg bg-[#18181b] hover:bg-[#27272a] text-white text-sm font-semibold transition"
        >
          Browse Products
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#09090b] tracking-tight">Shopping Cart</h1>
          <p className="text-sm text-slate-500">{cart.itemCount} item(s) ready for checkout</p>
        </div>
        <button
          type="button"
          onClick={handleClear}
          className="text-xs font-semibold text-rose-600 hover:text-rose-700 hover:underline cursor-pointer"
        >
          Clear cart
        </button>
      </div>

      {cart.hasStockIssue && (
        <div role="alert" className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-900 flex items-start gap-2.5">
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
          <p>
            One or more items exceed available warehouse inventory. Please adjust quantities before proceeding to checkout.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
          {cart.items.map(({ product, quantity, subtotal, inStock, maxStock }) => (
            <div key={product._id} className="p-4 sm:p-5 flex flex-col sm:flex-row gap-4">
              <Link to={`/products/${product._id}`} className="shrink-0">
                <ProductImage
                  src={product.imageUrl}
                  alt={product.name}
                  className="w-24 h-24 rounded-xl object-cover border border-slate-100"
                />
              </Link>

              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link
                      to={`/products/${product._id}`}
                      className="font-semibold text-sm sm:text-base text-[#09090b] hover:text-[#18181b] line-clamp-2"
                    >
                      {product.name}
                    </Link>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {product.category?.name} &bull; <span className="font-mono">{product.sku}</span>
                    </p>
                  </div>
                  <p className="text-base font-extrabold text-[#09090b] shrink-0">
                    {formatCurrency(subtotal)}
                  </p>
                </div>

                {!inStock && (
                  <p className="text-xs font-semibold text-rose-600 mt-1.5">
                    {maxStock === 0
                      ? 'Out of stock — please remove to continue'
                      : `Only ${maxStock} left in stock`}
                  </p>
                )}

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="inline-flex items-center rounded-lg border border-slate-300 bg-white">
                    <button
                      type="button"
                      aria-label="Decrease quantity"
                      disabled={busyId === product._id || quantity <= 1}
                      onClick={() => handleQty(product._id, quantity - 1)}
                      className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-l-lg disabled:opacity-40 cursor-pointer"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="w-10 text-center text-sm font-bold text-[#09090b]">{quantity}</span>
                    <button
                      type="button"
                      aria-label="Increase quantity"
                      disabled={busyId === product._id || quantity >= maxStock}
                      onClick={() => handleQty(product._id, quantity + 1)}
                      className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-r-lg disabled:opacity-40 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex items-center gap-4 text-xs">
                    <span className="text-slate-500">
                      {formatCurrency(product.price)} each &bull; {maxStock} in stock
                    </span>
                    <button
                      type="button"
                      disabled={busyId === product._id}
                      onClick={() => handleRemove(product._id)}
                      className="inline-flex items-center gap-1 text-rose-600 hover:text-rose-700 font-semibold cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Order Summary */}
        <aside className="bg-white rounded-2xl border border-slate-200 p-6 sticky top-24 space-y-4">
          <h2 className="text-base font-bold text-[#09090b]">Order Summary</h2>
          <div className="space-y-2.5 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal ({cart.itemCount} {cart.itemCount === 1 ? 'item' : 'items'})</span>
              <span className="font-medium text-[#09090b]">{formatCurrency(cart.subtotal)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Shipping</span>
              <span className="font-medium text-[#09090b]">
                {cart.shippingCost === 0 ? (
                  <span className="text-emerald-700 font-semibold">FREE</span>
                ) : (
                  formatCurrency(cart.shippingCost)
                )}
              </span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Estimated GST (18%)</span>
              <span className="font-medium text-[#09090b]">{formatCurrency(cart.tax)}</span>
            </div>
            <div className="pt-3 border-t border-slate-200 flex justify-between text-base font-extrabold text-[#09090b]">
              <span>Total</span>
              <span>{formatCurrency(cart.totalAmount)}</span>
            </div>
          </div>

          {cart.subtotal > 0 && cart.subtotal < 2999 && (
            <p className="text-xs text-slate-500 bg-slate-50 rounded-lg px-3 py-2 border border-slate-100">
              Add <span className="font-semibold text-[#09090b]">{formatCurrency(2999 - cart.subtotal)}</span> more for free shipping.
            </p>
          )}

          <button
            type="button"
            disabled={cart.hasStockIssue}
            onClick={() => navigate('/checkout')}
            className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#18181b] hover:bg-[#27272a] text-white text-sm font-semibold transition cursor-pointer disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed"
          >
            Proceed to Checkout
            <ArrowRight className="w-4 h-4" />
          </button>

          <Link to="/" className="block text-center text-xs font-semibold text-slate-500 hover:text-[#09090b]">
            Continue shopping
          </Link>
        </aside>
      </div>
    </div>
  );
}
