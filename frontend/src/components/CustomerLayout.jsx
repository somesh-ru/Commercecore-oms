import React, { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Store,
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
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';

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
    { to: '/', label: 'Shop', icon: Store, end: true },
    { to: '/orders', label: 'My Orders', icon: PackageCheck },
    { to: '/track', label: 'Track Order', icon: Truck },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#f4f6f9]">
      {/* Top Navy Header */}
      <header className="sticky top-0 z-40 bg-[#0f1f3d] text-white border-b border-white/10 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6 shrink-0">
            <Link to="/" className="flex items-center gap-2.5 group">
              <div className="w-9 h-9 rounded-lg bg-[#254aa5] flex items-center justify-center shadow-inner">
                <Store className="w-5 h-5 text-white" />
              </div>
              <div className="leading-none">
                <span className="font-bold text-base tracking-tight block">CommerceCore</span>
                <span className="text-[10px] text-slate-300 uppercase tracking-wider">Store &amp; OMS</span>
              </div>
            </Link>

            <nav aria-label="Customer navigation" className="hidden md:flex items-center gap-1">
              {navLinks.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      `flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition ${
                        isActive
                          ? 'bg-white/15 text-white'
                          : 'text-slate-300 hover:text-white hover:bg-white/10'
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
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium bg-amber-400/15 text-amber-200 hover:bg-amber-400/25 transition ml-1"
                >
                  <LayoutDashboard className="w-4 h-4" />
                  Admin Portal
                </Link>
              )}
            </nav>
          </div>

          {/* Global Search */}
          <form onSubmit={handleSearch} className="hidden lg:flex flex-1 max-w-md mx-4">
            <div className="relative w-full">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="Search products, brands, or SKU..."
                aria-label="Search products"
                className="w-full rounded-lg bg-white/10 border border-white/15 pl-9 pr-4 py-1.5 text-sm text-white placeholder:text-slate-300 focus:outline-none focus:bg-white/15 focus:border-blue-400 transition"
              />
            </div>
          </form>

          {/* Right actions */}
          <div className="flex items-center gap-2">
            {!isAdmin && (
              <Link
                to="/cart"
                aria-label={`Shopping cart with ${cart.itemCount} items`}
                className="relative flex items-center gap-2 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-sm font-medium transition"
              >
                <ShoppingCart className="w-4 h-4" />
                <span className="hidden sm:inline">Cart</span>
                {cart.itemCount > 0 && (
                  <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-amber-400 text-[#0f1f3d] text-[11px] font-bold flex items-center justify-center">
                    {cart.itemCount}
                  </span>
                )}
              </Link>
            )}

            {isAuthenticated ? (
              <div className="hidden md:flex items-center gap-2 pl-2 border-l border-white/15">
                <div className="text-right leading-tight">
                  <p className="text-xs font-semibold text-white">{user?.name}</p>
                  <p className="text-[11px] text-slate-300 capitalize">{user?.role}</p>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  title="Sign out"
                  aria-label="Sign out"
                  className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="hidden md:flex items-center gap-2">
                <Link
                  to="/login"
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium text-slate-200 hover:bg-white/10 transition"
                >
                  <LogIn className="w-4 h-4" />
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-semibold bg-[#254aa5] hover:bg-blue-600 text-white transition"
                >
                  <UserPlus className="w-4 h-4" />
                  Register
                </Link>
              </div>
            )}

            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="md:hidden p-2 rounded-lg text-slate-200 hover:bg-white/10 transition cursor-pointer"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Menu Drawer */}
        {mobileOpen && (
          <div className="md:hidden bg-[#172e59] border-t border-white/10 px-4 py-4 space-y-3">
            <form onSubmit={handleSearch} className="relative">
              <Search className="w-4 h-4 text-slate-300 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="Search products..."
                className="w-full rounded-lg bg-white/10 border border-white/15 pl-9 pr-3 py-2 text-sm text-white placeholder:text-slate-300 focus:outline-none"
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
                        isActive ? 'bg-white/15 text-white' : 'text-slate-200'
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
                  className="flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium text-amber-200 bg-amber-400/15"
                >
                  <LayoutDashboard className="w-4 h-4" />
                  Admin Portal
                </Link>
              )}
            </div>
            <div className="pt-3 border-t border-white/10">
              {isAuthenticated ? (
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold">{user?.name}</p>
                    <p className="text-xs text-slate-300">{user?.email}</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 text-sm"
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
                    className="flex-1 text-center py-2 rounded-lg bg-white/10 text-sm font-medium"
                  >
                    Sign In
                  </Link>
                  <Link
                    to="/register"
                    onClick={() => setMobileOpen(false)}
                    className="flex-1 text-center py-2 rounded-lg bg-[#254aa5] text-sm font-semibold"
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
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <Outlet />
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-slate-200 mt-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <p>&copy; {new Date().getFullYear()} CommerceCore — E-Commerce Order Processing &amp; Inventory Management System</p>
          <div className="flex items-center gap-4">
            <Link to="/track" className="hover:text-[#0f1f3d] transition">Order Tracking</Link>
            <Link to="/admin/login" className="hover:text-[#0f1f3d] transition font-medium">Admin Console</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
