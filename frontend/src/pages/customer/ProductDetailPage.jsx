import React, { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ShoppingCart,
  Minus,
  Plus,
  Star,
  ShieldCheck,
  Truck,
  AlertTriangle,
  CheckCircle2,
  Package,
} from 'lucide-react';
import { apiFetch, formatCurrency } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useToast } from '../../context/ToastContext';
import { ProductImage } from '../../components/ProductImage';
import { StatusBadge } from '../../components/StatusBadge';

export function ProductDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isAuthenticated, isAdmin } = useAuth();
  const { addItem } = useCart();
  const { toast } = useToast();

  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [quantity, setQuantity] = useState(1);
  const [adding, setAdding] = useState(false);
  const [recs, setRecs] = useState({ similar: [], frequentlyBoughtTogether: [] });

  useEffect(() => {
    setLoading(true);
    apiFetch(`/products/${id}`)
      .then((d) => {
        setProduct(d.product);
        setQuantity(1);
        // Track recently viewed products in localStorage
        try {
          const raw = JSON.parse(localStorage.getItem('cc_recently_viewed') || '[]');
          const next = [d.product, ...raw.filter((x) => x._id !== d.product._id)].slice(0, 6);
          localStorage.setItem('cc_recently_viewed', JSON.stringify(next));
        } catch {
          // ignore storage errors
        }
      })
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));

    apiFetch(`/intelligence/recommendations?productId=${encodeURIComponent(id)}&limit=4`)
      .then((d) => setRecs({ similar: d.similar || [], frequentlyBoughtTogether: d.frequentlyBoughtTogether || [] }))
      .catch(() => {});
  }, [id]);

  const handleAdd = async (goToCart = false) => {
    if (!isAuthenticated) {
      toast.info('Please sign in to add items to your cart.');
      navigate('/login', { state: { from: `/products/${id}` } });
      return;
    }
    if (isAdmin) {
      toast.warning('Admin accounts cannot place customer orders.');
      return;
    }
    setAdding(true);
    try {
      const productId = product?._id || product?.id || id;
      const res = await addItem(productId, quantity);
      toast.success(res.message);
      if (goToCart) navigate('/cart');
    } catch (err) {
      if (err.status === 401) {
        toast.info('Your session expired. Please sign in again.');
        navigate('/login', { state: { from: `/products/${id}` } });
      } else {
        toast.error(err.message);
      }
    } finally {
      setAdding(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 animate-pulse">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="h-96 bg-slate-200 rounded-xl" />
          <div className="space-y-4">
            <div className="h-4 bg-slate-200 rounded w-1/4" />
            <div className="h-8 bg-slate-200 rounded w-3/4" />
            <div className="h-6 bg-slate-200 rounded w-1/3" />
            <div className="h-28 bg-slate-200 rounded" />
          </div>
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
        <Package className="w-12 h-12 text-slate-300 mx-auto mb-3" />
        <h1 className="text-xl font-bold text-[#09090b]">Product not found</h1>
        <Link to="/" className="inline-flex items-center gap-1.5 mt-4 text-sm font-semibold text-[#18181b] hover:underline">
          <ArrowLeft className="w-4 h-4" /> Back to Store
        </Link>
      </div>
    );
  }

  const outOfStock = product.stock <= 0;
  const lowStock = !outOfStock && product.stock <= product.lowStockThreshold;

  return (
    <div className="space-y-6">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-[#09090b] transition"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Catalog
      </Link>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden grid grid-cols-1 lg:grid-cols-2">
        <div className="bg-slate-100 p-4 sm:p-8 flex items-center justify-center">
          <ProductImage
            src={product.imageUrl}
            alt={product.name}
            className="w-full max-h-[440px] object-cover rounded-xl shadow-sm"
            iconClass="w-20 h-20"
          />
        </div>

        <div className="p-6 sm:p-9 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#18181b]">
              {product.category?.name || 'General'} &bull; {product.brand}
            </span>
            <StatusBadge status={product.stockStatus} />
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#09090b] tracking-tight">
            {product.name}
          </h1>

          <div className="flex items-center gap-4 mt-2 text-xs text-slate-500">
            <span className="flex items-center gap-1 font-semibold text-amber-600">
              <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
              {product.rating?.toFixed(1) || '4.5'} rating
            </span>
            <span className="font-mono">SKU: {product.sku}</span>
            <span>{product.soldCount} sold</span>
          </div>

          <div className="mt-5 flex items-baseline gap-3">
            <span className="text-3xl font-extrabold text-[#09090b]">
              {formatCurrency(product.price)}
            </span>
            {product.compareAtPrice && product.compareAtPrice > product.price && (
              <span className="text-base text-slate-400 line-through">
                {formatCurrency(product.compareAtPrice)}
              </span>
            )}
          </div>

          <p className="mt-4 text-sm text-slate-600 leading-relaxed">{product.description}</p>

          {/* Live Stock Box */}
          <div
            className={`mt-5 rounded-xl border px-4 py-3 text-sm flex items-start gap-2.5 ${
              outOfStock
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : lowStock
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-900'
            }`}
          >
            {outOfStock || lowStock ? (
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
            )}
            <div>
              <p className="font-semibold">
                {outOfStock
                  ? 'Currently Out of Stock'
                  : lowStock
                    ? `Low Stock Alert — Only ${product.stock} unit(s) left`
                    : `${product.stock} unit(s) available in warehouse`}
              </p>
              <p className="text-xs opacity-85 mt-0.5">
                {outOfStock
                  ? 'Ordering is temporarily paused until inventory is replenished.'
                  : 'Stock is reserved automatically upon successful payment confirmation.'}
              </p>
            </div>
          </div>

          {/* Quantity & Actions */}
          <div className="mt-6 space-y-3">
            {!outOfStock && (
              <div className="flex items-center gap-4">
                <span className="text-sm font-semibold text-[#09090b]">Quantity</span>
                <div className="inline-flex items-center rounded-lg border border-slate-300 bg-white">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    disabled={quantity <= 1}
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="p-2 text-slate-600 hover:bg-slate-100 rounded-l-lg disabled:opacity-40 cursor-pointer"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="w-12 text-center text-sm font-bold text-[#09090b]">{quantity}</span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    disabled={quantity >= product.stock}
                    onClick={() => setQuantity((q) => Math.min(product.stock, q + 1))}
                    className="p-2 text-slate-600 hover:bg-slate-100 rounded-r-lg disabled:opacity-40 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
                <span className="text-xs text-slate-500">Max {product.stock}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                disabled={outOfStock || adding}
                onClick={() => handleAdd(false)}
                className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#09090b] hover:bg-[#27272a] text-white text-sm font-semibold transition cursor-pointer disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed"
              >
                <ShoppingCart className="w-4 h-4" />
                {outOfStock ? 'Out of Stock' : adding ? 'Adding...' : 'Add to Cart'}
              </button>
              <button
                type="button"
                disabled={outOfStock || adding}
                onClick={() => handleAdd(true)}
                className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#18181b] hover:bg-blue-800 text-white text-sm font-semibold transition cursor-pointer disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed"
              >
                Buy Now
              </button>
            </div>
          </div>

          <div className="mt-6 pt-6 border-t border-slate-100 grid grid-cols-2 gap-4 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <Truck className="w-4 h-4 text-[#18181b] shrink-0" />
              <span>Free pan-India shipping over ₹2,999</span>
            </div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>30-day return &amp; restock guarantee</span>
            </div>
          </div>
        </div>
      </div>

      {/* Frequently Bought Together */}
      {recs.frequentlyBoughtTogether.length > 0 && (
        <section className="space-y-3 pt-4">
          <h2 className="text-lg font-bold text-zinc-950 tracking-tight">Frequently Bought Together</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {recs.frequentlyBoughtTogether.map((rp) => (
              <Link
                key={rp._id}
                to={`/products/${rp._id}`}
                className="bg-white rounded-2xl border border-zinc-200/80 hover:border-zinc-400 p-3 flex items-center gap-3 transition-colors"
              >
                <ProductImage src={rp.imageUrl} alt={rp.name} className="w-16 h-16 rounded-xl object-cover shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-zinc-950 line-clamp-2">{rp.name}</p>
                  <p className="text-xs font-bold text-zinc-700 mt-1">{formatCurrency(rp.price)}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Similar Products */}
      {recs.similar.length > 0 && (
        <section className="space-y-3 pt-2">
          <h2 className="text-lg font-bold text-zinc-950 tracking-tight">Similar Products You May Like</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {recs.similar.map((rp) => (
              <Link
                key={rp._id}
                to={`/products/${rp._id}`}
                className="group bg-white rounded-2xl border border-zinc-200/80 hover:border-zinc-400 overflow-hidden transition-colors"
              >
                <ProductImage src={rp.imageUrl} alt={rp.name} className="w-full h-36 object-cover group-hover:scale-[1.03] transition-transform" />
                <div className="p-3">
                  <p className="text-xs font-semibold text-zinc-950 truncate">{rp.name}</p>
                  <div className="flex items-center justify-between mt-1">
                    <span className="text-sm font-bold text-zinc-900">{formatCurrency(rp.price)}</span>
                    <span className="text-[11px] text-zinc-500">{rp.category?.name}</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
