import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { UserPlus, ArrowRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

export function RegisterPage() {
  const { register } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (form.name.trim().length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (form.password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const user = await register({
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        password: form.password,
      });
      toast.success(`Welcome to CommerceCore, ${user.name}!`);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message || 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-8rem)] flex items-center justify-center py-8 px-4">
      <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="bg-[#09090b] text-white px-7 py-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#18181b] flex items-center justify-center">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">Create Customer Account</h1>
              <p className="text-xs text-slate-300">Fast checkout, saved cart, and live order tracking</p>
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
            <label htmlFor="reg-name" className="block text-sm font-semibold text-[#09090b] mb-1">
              Full Name
            </label>
            <input
              id="reg-name"
              name="name"
              type="text"
              required
              minLength={2}
              autoComplete="name"
              value={form.name}
              onChange={handleChange}
              placeholder="Rohan Kulkarni"
              className="cc-input"
            />
          </div>

          <div>
            <label htmlFor="reg-email" className="block text-sm font-semibold text-[#09090b] mb-1">
              Email Address
            </label>
            <span className="cc-field-hint">We will send order receipts to this email</span>
            <input
              id="reg-email"
              name="email"
              type="email"
              required
              autoComplete="email"
              value={form.email}
              onChange={handleChange}
              placeholder="rohan@example.com"
              className="cc-input"
            />
          </div>

          <div>
            <label htmlFor="reg-phone" className="block text-sm font-semibold text-[#09090b] mb-1">
              Phone Number <span className="text-slate-400 font-normal">(optional)</span>
            </label>
            <input
              id="reg-phone"
              name="phone"
              type="tel"
              autoComplete="tel"
              value={form.phone}
              onChange={handleChange}
              placeholder="+91 98765 43210"
              className="cc-input"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="reg-pw" className="block text-sm font-semibold text-[#09090b] mb-1">
                Password
              </label>
              <span className="cc-field-hint">Minimum 6 characters</span>
              <input
                id="reg-pw"
                name="password"
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={form.password}
                onChange={handleChange}
                className="cc-input"
              />
            </div>
            <div>
              <label htmlFor="reg-cpw" className="block text-sm font-semibold text-[#09090b] mb-1">
                Confirm Password
              </label>
              <span className="cc-field-hint">Must match password</span>
              <input
                id="reg-cpw"
                name="confirmPassword"
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={form.confirmPassword}
                onChange={handleChange}
                className="cc-input"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#18181b] hover:bg-[#27272a] text-white text-sm font-semibold transition cursor-pointer disabled:opacity-60"
          >
            {submitting ? 'Creating account...' : 'Create Account'}
            {!submitting && <ArrowRight className="w-4 h-4" />}
          </button>

          <p className="text-center text-xs text-slate-500 pt-2">
            Already have an account?{' '}
            <Link to="/login" className="font-semibold text-[#18181b] hover:underline">
              Sign in here
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}
