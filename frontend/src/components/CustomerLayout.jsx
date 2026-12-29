import React, { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  ShoppingBag,
  ShoppingCart,
  PackageCheck,
  Search,
  LogOut,
  LogIn,
  UserPlus,
  LayoutDashboard,
  Menu,
  X,
  Truck,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { CustomerAssistantWidget } from './CustomerAssistantWidget';

export function CustomerLayout() {
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const { cart } = useCart();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [quickSearch, setQuickSearch] = useState('');

  const handleSearch = (e) => {
    e.preventDefault();
    const q = quickSearch.trim();
    navigate(q ? `/?search=${encodeURIComponent(q)}` : '/');
    setMobileOpen(false);
  };

  const handleLogout = () => {
    logout();
    navigate('/');
    setMobileOpen(false);
  };

  const navLinks = [
    { to: '/', label: 'Shop', icon: ShoppingBag, end: true },
    { to: '/orders', label: 'Orders', icon: PackageCheck },
    { to: '/track', label: 'Track', icon: Truck },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#fafafa] text-zinc-950">
      {/* Premium Minimal Frosted White Header */}
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-zinc-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          {/* Brand + Inline Nav */}
          <div className="flex items-center gap-5 min-w-0 shrink-0">
            <Link to="/" className="flex items-center gap-2.5 shrink-0 whitespace-nowrap group">
              <div className="w-8 h-8 rounded-lg bg-zinc-950 flex items-center justify-center shadow-xs group-hover:bg-zinc-800 transition-colors">
                <Sparkles className="w-4 h-4 text-white" />
              </div>
              <div className="leading-none">
                <span className="font-bold text-sm tracking-tight text-zinc-950 block whitespace-nowrap">
                  CommerceCore
                </span>
                <span className="text-[10px] text-zinc-500 font-medium tracking-wider uppercase block whitespace-nowrap">
                  India &bull; INR
                </span>
              </div>
            </Link>

            <nav aria-label="Customer navigation" className="hidden md:flex items-center gap-1 shrink-0">
              {navLinks.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      `flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                        isActive
                          ? 'bg-zinc-100 text-zinc-950'
                          : 'text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100/70'
                      }`
                    }
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    {item.label}
                  </NavLink>
                );
              })}
              {isAdmin && (
                <Link
                  to="/admin"
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 bg-zinc-950 text-white hover:bg-zinc-800 transition-colors ml-1"
                >
                  <LayoutDashboard className="w-3.5 h-3.5 shrink-0" />
                  Admin
                </Link>
              )}
            </nav>
          </div>

          {/* Global Search (xl+ so tablet/laptop navbar never wraps or clips) */}
          <form onSubmit={handleSearch} className="hidden xl:flex flex-1 max-w-sm mx-2">
            <div className="relative w-full">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="Search products, brands, or SKU..."
                aria-label="Search products"
                className="w-full rounded-xl bg-zinc-100/80 border border-transparent focus:border-zinc-300 focus:bg-white pl-9 pr-4 py-1.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none transition"
              />
            </div>
          </form>

          {/* Right actions — all shrink-0 whitespace-nowrap */}
          <div className="flex items-center gap-2 shrink-0">
            {!isAdmin && (
              <Link
                to="/cart"
                aria-label={`Shopping cart with ${cart.itemCount} ${cart.itemCount === 1 ? 'item' : 'items'}`}
                className="relative flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-sm font-medium text-zinc-800 whitespace-nowrap shrink-0 transition-colors"
              >
                <ShoppingCart className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Cart</span>
                {cart.itemCount > 0 && (
                  <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-zinc-950 text-white text-[10px] font-bold flex items-center justify-center">
                    {cart.itemCount}
                  </span>
                )}
              </Link>
            )}

            {isAuthenticated ? (
              <div className="hidden md:flex items-center gap-2 pl-2 border-l border-zinc-200 shrink-0">
                <div className="text-right leading-tight max-w-[140px]">
                  <p className="text-xs font-semibold text-zinc-900 truncate">{user?.name}</p>
                  <p className="text-[10px] text-zinc-500 capitalize">{user?.role}</p>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  title="Sign out"
                  aria-label="Sign out"
                  className="p-2 rounded-lg text-zinc-500 hover:text-zinc-950 hover:bg-zinc-100 transition-colors cursor-pointer shrink-0"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="hidden md:flex items-center gap-1.5 shrink-0">
                <Link
                  to="/login"
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium text-zinc-700 hover:text-zinc-950 hover:bg-zinc-100 whitespace-nowrap shrink-0 transition-colors"
                >
                  <LogIn className="w-3.5 h-3.5 shrink-0" />
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-semibold bg-zinc-950 hover:bg-zinc-800 text-white whitespace-nowrap shrink-0 transition-colors"
                >
                  <UserPlus className="w-3.5 h-3.5 shrink-0" />
                  Register
                </Link>
              </div>
            )}

            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="md:hidden p-2 rounded-lg text-zinc-700 hover:bg-zinc-100 transition-colors cursor-pointer shrink-0"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Menu Drawer */}
        {mobileOpen && (
          <div className="md:hidden bg-white border-t border-zinc-200 px-4 py-4 space-y-3 shadow-lg">
            <form onSubmit={handleSearch} className="relative">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="Search products..."
                className="cc-input pl-9"
              />
            </form>
            <div className="flex flex-col gap-1">
              {navLinks.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium ${
                        isActive ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-600'
                      }`
                    }
                  >
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </NavLink>
                );
              })}
              {isAdmin && (
                <Link
                  to="/admin"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium bg-zinc-950 text-white"
                >
                  <LayoutDashboard className="w-4 h-4" />
                  Admin Portal
                </Link>
              )}
            </div>
            <div className="pt-3 border-t border-zinc-200">
              {isAuthenticated ? (
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-zinc-900">{user?.name}</p>
                    <p className="text-xs text-zinc-500">{user?.email}</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-200 text-sm text-zinc-700"
                  >
                    <LogOut className="w-4 h-4" />
                    Sign Out
                  </button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <Link
                    to="/login"
                    onClick={() => setMobileOpen(false)}
                    className="flex-1 text-center py-2 rounded-lg border border-zinc-200 text-sm font-medium text-zinc-800"
                  >
                    Sign In
                  </Link>
                  <Link
                    to="/register"
                    onClick={() => setMobileOpen(false)}
                    className="flex-1 text-center py-2 rounded-lg bg-zinc-950 text-white text-sm font-semibold"
                  >
                    Register
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        <Outlet />
      </main>

      {/* Minimal White Footer */}
      <footer className="bg-white border-t border-zinc-200/80 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-20 sm:pb-6 sm:pr-28 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
          <p>&copy; {new Date().getFullYear()} CommerceCore India &mdash; Pan-India Delivery &bull; Prices in INR (₹)</p>
          <div className="flex items-center gap-5">
            <Link to="/track" className="hover:text-zinc-950 transition-colors">Order Tracking</Link>
            <Link to="/admin/login" className="hover:text-zinc-950 transition-colors font-medium">Admin Console</Link>
          </div>
        </div>
      </footer>
      <CustomerAssistantWidget />
    </div>
  );
}
