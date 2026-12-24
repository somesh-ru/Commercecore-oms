import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Lock, Mail, ShieldCheck, Store, ArrowRight, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

export function LoginPage({ adminMode = false }) {
  const { login, logout } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const from = location.state?.from || (adminMode ? '/admin' : '/');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Please enter both your email address and password.');
      return;
    }

    setSubmitting(true);
    try {
      const user = await login(email.trim(), password);
      if (adminMode && user.role !== 'admin') {
        logout();
        setError('This login portal is restricted to Admin accounts. Use the customer sign-in page instead.');
        return;
      }
      toast.success(`Welcome back, ${user.name}!`);
      if (user.role === 'admin' && (adminMode || from === '/')) {
        navigate('/admin', { replace: true });
      } else {
        navigate(from, { replace: true });
      }
    } catch (err) {
      setError(err.message || 'Sign in failed. Please check your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (role) => {
    setError('');
    if (role === 'admin') {
      setEmail('admin@commercecore.com');
      setPassword('Admin@123');
    } else {
      setEmail('priya@example.com');
      setPassword('Customer@123');
    }
  };

  return (
    <div className="flex items-start sm:items-center justify-center py-6 sm:py-10 px-4">
      <div className="w-full max-w-md">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className={`px-7 py-6 text-white ${adminMode ? 'bg-[#081226]' : 'bg-[#0f1f3d]'}`}>
            <div className="flex items-center gap-3 mb-2">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${adminMode ? 'bg-amber-500/20 text-amber-300' : 'bg-[#254aa5] text-white'}`}>
                {adminMode ? <ShieldCheck className="w-5 h-5" /> : <Store className="w-5 h-5" />}
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight">
                  {adminMode ? 'Admin Console Sign In' : 'Customer Sign In'}
                </h1>
                <p className="text-xs text-slate-300">
                  {adminMode
                    ? 'Restricted access — Inventory & Order Management'
                    : 'Sign in to shop, checkout, and track your orders'}
                </p>
              </div>
            </div>
          </div>

          <form onSubmit={handleSubmit} noValidate className="p-7 space-y-4">
            {error && (
              <div role="alert" className="rounded-lg bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-sm text-rose-700 font-medium">
                {error}
              </div>
            )}

            <div>
              <label htmlFor="login-email" className="block text-sm font-semibold text-[#0f1f3d] mb-1">
                Email Address
              </label>
              <span className="cc-field-hint">Format: you@example.com</span>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={adminMode ? 'admin@commercecore.com' : 'priya@example.com'}
                  className="cc-input pl-9"
                />
              </div>
            </div>

            <div>
              <label htmlFor="login-password" className="block text-sm font-semibold text-[#0f1f3d] mb-1">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-password"
                  type={showPw ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="cc-input pl-9 pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#1e3a8a] hover:bg-[#172e59] text-white text-sm font-semibold transition cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'Signing in...' : adminMode ? 'Enter Admin Console' : 'Sign In'}
              {!submitting && <ArrowRight className="w-4 h-4" />}
            </button>

            {/* Quick Demo Credentials */}
            <div className="pt-4 border-t border-slate-100">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                Quick-Fill Sample Credentials
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => fillDemo('customer')}
                  className="text-left p-2.5 rounded-lg border border-slate-200 hover:border-[#1e3a8a] hover:bg-blue-50/40 transition cursor-pointer"
                >
                  <p className="text-xs font-bold text-[#0f1f3d]">Customer Demo</p>
                  <p className="text-[11px] text-slate-500 truncate">priya@example.com</p>
                  <p className="text-[10px] text-slate-400">Customer@123</p>
                </button>
                <button
                  type="button"
                  onClick={() => fillDemo('admin')}
                  className="text-left p-2.5 rounded-lg border border-slate-200 hover:border-[#1e3a8a] hover:bg-blue-50/40 transition cursor-pointer"
                >
                  <p className="text-xs font-bold text-[#0f1f3d]">Admin Demo</p>
                  <p className="text-[11px] text-slate-500 truncate">admin@commercecore.com</p>
                  <p className="text-[10px] text-slate-400">Admin@123</p>
                </button>
              </div>
            </div>

            <div className="pt-3 text-center text-xs text-slate-500 space-y-1.5">
              {!adminMode ? (
                <>
                  <p>
                    New customer?{' '}
                    <Link to="/register" className="font-semibold text-[#1e3a8a] hover:underline">
                      Create an account
                    </Link>
                  </p>
                  <p>
                    Store administrator?{' '}
                    <Link to="/admin/login" className="font-semibold text-[#0f1f3d] hover:underline">
                      Admin Console Login
                    </Link>
                  </p>
                </>
              ) : (
                <p>
                  Looking for the storefront?{' '}
                  <Link to="/login" className="font-semibold text-[#1e3a8a] hover:underline">
                    Customer Sign In
                  </Link>
                </p>
              )}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
