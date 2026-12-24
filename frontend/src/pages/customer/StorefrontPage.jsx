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
} from 'lucide-react';
import { apiFetch, formatCurrency } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useToast } from '../../context/ToastContext';
import { ProductImage } from '../../components/ProductImage';
import { StatusBadge } from '../../components/StatusBadge';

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
    setAddingId(product._id);
    try {
      const res = await addItem(product._id, 1);
      toast.success(res.message);
    } catch (err) {
      toast.error(err.message);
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
      {/* Compact Professional Hero Banner */}
      <section className="rounded-2xl bg-gradient-to-r from-[#0f1f3d] via-[#172e59] to-[#1e3a8a] text-white px-6 sm:px-9 py-8 sm:py-10 shadow-sm relative overflow-hidden">
        <div className="max-w-2xl relative z-10">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 text-[11px] font-semibold uppercase tracking-wider mb-3">
            Live Inventory Sync Enabled
          </span>
          <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight">
            Enterprise Quality Essentials, Ready to Ship.
          </h1>
          <p className="text-sm sm:text-base text-slate-200 mt-2.5 max-w-xl">
            Browse real-time stock availability across electronics, workspace gear, kitchen appliances, apparel, and fitness essentials.
          </p>
          <div className="mt-5 flex flex-wrap gap-5 text-xs font-medium text-slate-200">
            <span className="flex items-center gap-1.5"><Truck className="w-4 h-4 text-amber-300" /> Free shipping over $150</span>
            <span className="flex items-center gap-1.5"><ShieldCheck className="w-4 h-4 text-emerald-300" /> Instant payment verification</span>
            <span className="flex items-center gap-1.5"><RefreshCw className="w-4 h-4 text-sky-300" /> Real-time stock reservation</span>
          </div>
        </div>
        <div
          aria-hidden="true"
          className="absolute -right-16 -top-16 w-72 h-72 rounded-full bg-blue-400/15 blur-3xl pointer-events-none"
        />
      </section>

      {/* Category Pills */}
      <div className="flex flex-wrap items-center gap-2 pb-1">
        <button
          type="button"
          onClick={() => setSelectedCategory('all')}
          className={`px-4 py-2 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap transition cursor-pointer border ${
            selectedCategory === 'all'
              ? 'bg-[#0f1f3d] text-white border-[#0f1f3d]'
              : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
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
                ? 'bg-[#0f1f3d] text-white border-[#0f1f3d]'
                : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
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
            <option value="75">Under $75</option>
            <option value="150">Under $150</option>
            <option value="300">Under $300</option>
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
              className="px-2.5 py-1.5 text-xs font-semibold text-[#1e3a8a] hover:bg-blue-50 rounded-lg cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Results count */}
      <div className="flex items-center justify-between text-xs text-slate-500">
        <p>
          Showing <span className="font-semibold text-[#0f1f3d]">{products.length}</span> product(s)
        </p>
      </div>

      {/* Product Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="bg-white rounded-xl border border-slate-200 overflow-hidden animate-pulse">
              <div className="h-48 bg-slate-200" />
              <div className="p-4 space-y-2.5">
                <div className="h-3 bg-slate-200 rounded w-1/3" />
                <div className="h-4 bg-slate-200 rounded w-4/5" />
                <div className="h-5 bg-slate-200 rounded w-1/3 mt-3" />
                <div className="h-9 bg-slate-200 rounded mt-3" />
              </div>
            </div>
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 py-16 px-4 text-center">
          <PackageX className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h2 className="text-lg font-bold text-[#0f1f3d]">No products match your filters</h2>
          <p className="text-sm text-slate-500 mt-1">Try adjusting your search keywords or resetting filters.</p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-4 px-4 py-2 rounded-lg bg-[#1e3a8a] text-white text-sm font-semibold hover:bg-[#172e59] cursor-pointer"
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
                    className="font-semibold text-sm text-[#0f1f3d] leading-snug line-clamp-2 hover:text-[#1e3a8a] transition"
                  >
                    {product.name}
                  </Link>

                  <p className="text-[11px] text-slate-400 mt-1 font-mono">SKU: {product.sku}</p>

                  <div className="mt-auto pt-3">
                    <div className="flex items-baseline gap-2 mb-1.5">
                      <span className="text-lg font-extrabold text-[#0f1f3d]">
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
                      className={`w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-semibold transition ${
                        isOutOfStock
                          ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                          : 'bg-[#0f1f3d] hover:bg-[#1e3a8a] text-white cursor-pointer'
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
    </div>
  );
}
