import React, { useEffect, useState, useCallback } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import {
  Search,
  ShoppingCart,
  SlidersHorizontal,
  Star,
  Truck,
  ShieldCheck,
  RefreshCw,
  AlertTriangle,
  PackageX,
  Shirt,
  Smartphone,
  ArrowUpRight,
} from 'lucide-react';
import { apiFetch, formatCurrency } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useToast } from '../../context/ToastContext';
import { ProductImage } from '../../components/ProductImage';
import { StatusBadge } from '../../components/StatusBadge';
import { SkeletonGrid } from '../../components/MotionPrimitives';

export function StorefrontPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { isAuthenticated, isAdmin } = useAuth();
  const { addItem } = useCart();
  const { toast } = useToast();

  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [addingId, setAddingId] = useState('');
  const [recentlyViewed, setRecentlyViewed] = useState([]);
  const [recommended, setRecommended] = useState([]);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('cc_recently_viewed') || '[]');
      if (Array.isArray(saved)) setRecentlyViewed(saved.slice(0, 4));
    } catch {
      // ignore storage errors
    }
    apiFetch('/intelligence/recommendations?limit=4')
      .then((d) => setRecommended(d.personalized || []))
      .catch(() => {});
  }, [isAuthenticated]);

  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [selectedCategory, setSelectedCategory] = useState(searchParams.get('category') || 'all');
  const [stockFilter, setStockFilter] = useState('all');
  const [maxPrice, setMaxPrice] = useState('');
  const [sort, setSort] = useState('newest');

  useEffect(() => {
    const q = searchParams.get('search') || '';
    setSearch(q);
  }, [searchParams]);

  useEffect(() => {
    apiFetch('/categories')
      .then((d) => setCategories(d.categories || []))
      .catch(() => {});
  }, []);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (selectedCategory !== 'all') qs.set('category', selectedCategory);
      if (stockFilter !== 'all') qs.set('stockStatus', stockFilter);
      if (maxPrice) qs.set('maxPrice', maxPrice);
      if (sort) qs.set('sort', sort);
      const data = await apiFetch(`/products?${qs.toString()}`);
      setProducts(data.products || []);
    } catch (err) {
      toast.error(err.message || 'Could not load products.');
    } finally {
      setLoading(false);
    }
  }, [search, selectedCategory, stockFilter, maxPrice, sort]);

  useEffect(() => {
    const t = setTimeout(loadProducts, 200);
    return () => clearTimeout(t);
  }, [loadProducts]);

  const handleAddToCart = async (product) => {
    if (!isAuthenticated) {
      toast.info('Please sign in to add items to your cart.');
      navigate('/login', { state: { from: '/' } });
      return;
    }
    if (isAdmin) {
      toast.warning('Switch to a customer account to place orders.');
      return;
    }
    const productId = product?._id || product?.id;
    setAddingId(productId);
    try {
      const res = await addItem(productId, 1);
      toast.success(res.message);
    } catch (err) {
      if (err.status === 401) {
        toast.info('Your session expired. Please sign in again.');
        navigate('/login', { state: { from: '/' } });
      } else {
        toast.error(err.message);
      }
    } finally {
      setAddingId('');
    }
  };

  const resetFilters = () => {
    setSearch('');
    setSelectedCategory('all');
    setStockFilter('all');
    setMaxPrice('');
    setSort('newest');
    setSearchParams({});
  };

  return (
    <div className="space-y-6">
      {/* Minimal Editorial White Hero */}
      <section className="rounded-3xl bg-white border border-zinc-200/80 px-6 sm:px-10 py-9 sm:py-12 shadow-[0_1px_3px_rgba(9,9,11,0.03)] relative overflow-hidden">
        <div className="max-w-2xl relative z-10">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-zinc-100 border border-zinc-200/80 text-zinc-700 text-[11px] font-semibold uppercase tracking-wider mb-4">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            Pan-India Live Inventory Sync
          </span>
          <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-zinc-950 leading-[1.08]">
            Curated essentials,
            <span className="text-zinc-400"> ready to ship.</span>
          </h1>
          <p className="text-sm sm:text-base text-zinc-500 mt-3 max-w-xl leading-relaxed">
            Real-time stock availability across electronics, workspace gear, kitchen appliances, apparel, and fitness essentials.
          </p>
          <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2.5 text-xs font-medium text-zinc-600">
            <span className="flex items-center gap-1.5"><Truck className="w-4 h-4 text-zinc-900" /> Free shipping over ₹2,999</span>
            <span className="flex items-center gap-1.5"><ShieldCheck className="w-4 h-4 text-zinc-900" /> UPI, Cards, NetBanking &amp; COD</span>
            <span className="flex items-center gap-1.5"><RefreshCw className="w-4 h-4 text-zinc-900" /> Atomic stock reservation</span>
          </div>
        </div>
        <div
          aria-hidden="true"
          className="absolute -right-24 -top-24 w-80 h-80 rounded-full bg-zinc-100 blur-3xl pointer-events-none"
        />
      </section>

      {/* Featured Collections: Fashion & Dresses + Smartphones */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => {
            const fashionCat = categories.find((c) => c.slug === 'fashion-apparel');
            if (fashionCat) setSelectedCategory(fashionCat._id);
            else setSearch('dress');
          }}
          className="group text-left rounded-2xl bg-white border border-zinc-200/80 hover:border-zinc-400 p-5 sm:p-6 flex items-center justify-between gap-4 transition-all shadow-[0_1px_2px_rgba(9,9,11,0.03)] cursor-pointer"
        >
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              <Shirt className="w-3.5 h-3.5 text-zinc-900" />
              Fashion Store
            </span>
            <h2 className="text-lg font-bold text-zinc-950 tracking-tight">
              Dresses, Ethnic &amp; Apparel
            </h2>
            <p className="text-xs text-zinc-500">
              Cotton midi dresses, Anarkali kurtas, wrap dresses, shirts &amp; more from ₹1,899
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-zinc-100 group-hover:bg-zinc-950 group-hover:text-white text-zinc-700 flex items-center justify-center shrink-0 transition-colors">
            <ArrowUpRight className="w-5 h-5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            const phoneCat = categories.find((c) => c.slug === 'smartphones-mobiles');
            if (phoneCat) setSelectedCategory(phoneCat._id);
            else setSearch('phone');
          }}
          className="group text-left rounded-2xl bg-white border border-zinc-200/80 hover:border-zinc-400 p-5 sm:p-6 flex items-center justify-between gap-4 transition-all shadow-[0_1px_2px_rgba(9,9,11,0.03)] cursor-pointer"
        >
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              <Smartphone className="w-3.5 h-3.5 text-zinc-900" />
              Mobiles &amp; Tech
            </span>
            <h2 className="text-lg font-bold text-zinc-950 tracking-tight">
              5G Smartphones &amp; Phones
            </h2>
            <p className="text-xs text-zinc-500">
              Flagship OLED, camera &amp; value 5G mobiles starting from ₹18,999
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-zinc-100 group-hover:bg-zinc-950 group-hover:text-white text-zinc-700 flex items-center justify-center shrink-0 transition-colors">
            <ArrowUpRight className="w-5 h-5" />
          </div>
        </button>
      </section>

      {/* Category Pills */}
      <div className="flex flex-wrap items-center gap-2 pb-1">
        <button
          type="button"
          onClick={() => setSelectedCategory('all')}
          className={`px-4 py-2 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap transition cursor-pointer border ${
            selectedCategory === 'all'
              ? 'bg-zinc-950 text-white border-zinc-950'
              : 'bg-white text-zinc-700 border-zinc-200 hover:border-zinc-400'
          }`}
        >
          All Categories
        </button>
        {categories.map((cat) => (
          <button
            key={cat._id}
            type="button"
            onClick={() => setSelectedCategory(cat._id)}
            className={`px-4 py-2 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap transition cursor-pointer border ${
              selectedCategory === cat._id
                ? 'bg-zinc-950 text-white border-zinc-950'
                : 'bg-white text-zinc-700 border-zinc-200 hover:border-zinc-400'
            }`}
          >
            {cat.name}
            <span className={`ml-1.5 text-[11px] ${selectedCategory === cat._id ? 'text-slate-300' : 'text-slate-400'}`}>
              ({cat.productCount})
            </span>
          </button>
        ))}
      </div>

      {/* Filter & Search Toolbar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by product name, brand, or SKU..."
            aria-label="Filter products"
            className="cc-input pl-9"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Filters:
          </div>
          <select
            value={stockFilter}
            onChange={(e) => setStockFilter(e.target.value)}
            aria-label="Filter by stock availability"
            className="cc-input w-auto py-1.5 text-xs font-medium"
          >
            <option value="all">All Stock Levels</option>
            <option value="available">In Stock Only</option>
            <option value="low_stock">Low Stock Alerts</option>
          </select>

          <select
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            aria-label="Filter by max price"
            className="cc-input w-auto py-1.5 text-xs font-medium"
          >
            <option value="">Any Price</option>
            <option value="5000">Under ₹5,000</option>
            <option value="15000">Under ₹15,000</option>
            <option value="35000">Under ₹35,000</option>
            <option value="75000">Under ₹75,000</option>
          </select>

          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            aria-label="Sort products"
            className="cc-input w-auto py-1.5 text-xs font-medium"
          >
            <option value="newest">Sort: Featured</option>
            <option value="bestselling">Sort: Best Selling</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="name_asc">Name: A–Z</option>
          </select>

          {(search || selectedCategory !== 'all' || stockFilter !== 'all' || maxPrice) && (
            <button
              type="button"
              onClick={resetFilters}
              className="px-2.5 py-1.5 text-xs font-semibold text-[#18181b] hover:bg-blue-50 rounded-lg cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Results count */}
      <div className="flex items-center justify-between text-xs text-slate-500">
        <p>
          Showing <span className="font-semibold text-[#09090b]">{products.length}</span> product(s)
        </p>
      </div>

      {/* Product Grid */}
      {loading ? (
        <SkeletonGrid count={8} />
      ) : products.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 py-16 px-4 text-center">
          <PackageX className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h2 className="text-lg font-bold text-[#09090b]">No products match your filters</h2>
          <p className="text-sm text-slate-500 mt-1">Try adjusting your search keywords or resetting filters.</p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-4 px-4 py-2 rounded-lg bg-[#18181b] text-white text-sm font-semibold hover:bg-[#27272a] cursor-pointer"
          >
            Show All Products
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {products.map((product) => {
            const isOutOfStock = product.stock <= 0;
            const isLowStock = product.stock > 0 && product.stock <= product.lowStockThreshold;
            const discount =
              product.compareAtPrice && product.compareAtPrice > product.price
                ? Math.round(((product.compareAtPrice - product.price) / product.compareAtPrice) * 100)
                : 0;

            return (
              <article
                key={product._id}
                className="group bg-white rounded-xl border border-slate-200 overflow-hidden flex flex-col hover:shadow-md hover:border-slate-300 transition"
              >
                <Link to={`/products/${product._id}`} className="relative block bg-slate-100 overflow-hidden">
                  <ProductImage
                    src={product.imageUrl}
                    alt={product.name}
                    className={`w-full h-48 object-cover group-hover:scale-[1.03] transition-transform duration-300 ${
                      isOutOfStock ? 'opacity-65 grayscale-[30%]' : ''
                    }`}
                  />
                  {discount > 0 && !isOutOfStock && (
                    <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-rose-600 text-white text-[11px] font-bold">
                      -{discount}%
                    </span>
                  )}
                  <div className="absolute top-2.5 right-2.5">
                    <StatusBadge status={product.stockStatus} />
                  </div>
                </Link>

                <div className="p-4 flex-1 flex flex-col">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 mb-1">
                    <span className="font-medium truncate">{product.category?.name || 'General'}</span>
                    <span className="flex items-center gap-0.5 font-semibold text-amber-600 shrink-0">
                      <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                      {product.rating?.toFixed(1) || '4.5'}
                    </span>
                  </div>

                  <Link
                    to={`/products/${product._id}`}
                    className="font-semibold text-sm text-[#09090b] leading-snug line-clamp-2 hover:text-[#18181b] transition"
                  >
                    {product.name}
                  </Link>

                  <p className="text-[11px] text-slate-400 mt-1 font-mono">SKU: {product.sku}</p>

                  <div className="mt-auto pt-3">
                    <div className="flex items-baseline gap-2 mb-1.5">
                      <span className="text-lg font-extrabold text-[#09090b]">
                        {formatCurrency(product.price)}
                      </span>
                      {product.compareAtPrice && product.compareAtPrice > product.price && (
                        <span className="text-xs text-slate-400 line-through">
                          {formatCurrency(product.compareAtPrice)}
                        </span>
                      )}
                    </div>

                    <p className="text-xs mb-3 flex items-center gap-1">
                      {isOutOfStock ? (
                        <span className="text-rose-600 font-semibold">Unavailable — Restocking soon</span>
                      ) : isLowStock ? (
                        <span className="text-amber-700 font-semibold flex items-center gap-1">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          Only {product.stock} left in stock
                        </span>
                      ) : (
                        <span className="text-emerald-700 font-medium">{product.stock} units available</span>
                      )}
                    </p>

                    <button
                      type="button"
                      disabled={isOutOfStock || addingId === product._id}
                      onClick={() => handleAddToCart(product)}
                      className={`w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-semibold transition-colors ${
                        isOutOfStock
                          ? 'bg-zinc-100 text-zinc-400 cursor-not-allowed'
                          : 'bg-zinc-950 hover:bg-zinc-800 text-white cursor-pointer'
                      }`}
                    >
                      <ShoppingCart className="w-3.5 h-3.5" />
                      {isOutOfStock
                        ? 'Out of Stock'
                        : addingId === product._id
                          ? 'Adding...'
                          : 'Add to Cart'}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Recommended for You */}
      {recommended.length > 0 && !search && selectedCategory === 'all' && (
        <section className="pt-6 space-y-3 border-t border-zinc-200/80">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-zinc-950 tracking-tight">Recommended for You</h2>
            <span className="text-[11px] font-medium text-zinc-500 uppercase tracking-wider">Smart Picks</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {recommended.map((rp) => (
              <Link
                key={rp._id}
                to={`/products/${rp._id}`}
                className="flex items-center gap-3 bg-white rounded-2xl border border-zinc-200/80 hover:border-zinc-400 p-3 transition-colors"
              >
                <ProductImage src={rp.imageUrl} alt={rp.name} className="w-14 h-14 rounded-xl object-cover shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-zinc-950 truncate">{rp.name}</p>
                  <p className="text-xs font-bold text-zinc-700 mt-0.5">{formatCurrency(rp.price)}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Recently Viewed */}
      {recentlyViewed.length > 0 && (
        <section className="pt-4 space-y-3">
          <h2 className="text-lg font-bold text-zinc-950 tracking-tight">Recently Viewed</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {recentlyViewed.map((rp) => (
              <Link
                key={rp._id}
                to={`/products/${rp._id}`}
                className="flex items-center gap-3 bg-white rounded-2xl border border-zinc-200/80 hover:border-zinc-400 p-3 transition-colors"
              >
                <ProductImage src={rp.imageUrl} alt={rp.name} className="w-14 h-14 rounded-xl object-cover shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-zinc-950 truncate">{rp.name}</p>
                  <p className="text-xs font-bold text-zinc-700 mt-0.5">{formatCurrency(rp.price)}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
