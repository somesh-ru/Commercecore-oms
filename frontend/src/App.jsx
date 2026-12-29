import React, { Suspense, lazy } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { CustomerLayout } from './components/CustomerLayout';
import { AdminLayout } from './components/AdminLayout';
import { ScrollToTop, PageTransition } from './components/MotionPrimitives';

import { StorefrontPage } from './pages/customer/StorefrontPage';

// Code-split secondary routes to keep initial bundle lean
const LoginPage = lazy(() => import('./pages/auth/LoginPage').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import('./pages/auth/RegisterPage').then((m) => ({ default: m.RegisterPage })));
const ProductDetailPage = lazy(() => import('./pages/customer/ProductDetailPage').then((m) => ({ default: m.ProductDetailPage })));
const CartPage = lazy(() => import('./pages/customer/CartPage').then((m) => ({ default: m.CartPage })));
const CheckoutPage = lazy(() => import('./pages/customer/CheckoutPage').then((m) => ({ default: m.CheckoutPage })));
const OrdersPage = lazy(() => import('./pages/customer/OrdersPage').then((m) => ({ default: m.OrdersPage })));
const OrderTrackingPage = lazy(() => import('./pages/customer/OrderTrackingPage').then((m) => ({ default: m.OrderTrackingPage })));

const AdminDashboardPage = lazy(() => import('./pages/admin/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage })));
const AdminProductsPage = lazy(() => import('./pages/admin/AdminProductsPage').then((m) => ({ default: m.AdminProductsPage })));
const AdminCategoriesPage = lazy(() => import('./pages/admin/AdminCategoriesPage').then((m) => ({ default: m.AdminCategoriesPage })));
const AdminOrdersPage = lazy(() => import('./pages/admin/AdminOrdersPage').then((m) => ({ default: m.AdminOrdersPage })));
const AdminInventoryPage = lazy(() => import('./pages/admin/AdminInventoryPage').then((m) => ({ default: m.AdminInventoryPage })));
const AdminCustomersPage = lazy(() => import('./pages/admin/AdminCustomersPage').then((m) => ({ default: m.AdminCustomersPage })));
const AdminReportsPage = lazy(() => import('./pages/admin/AdminReportsPage').then((m) => ({ default: m.AdminReportsPage })));
const AdminIntelligencePage = lazy(() => import('./pages/admin/AdminIntelligencePage').then((m) => ({ default: m.AdminIntelligencePage })));
const AdminForecastPage = lazy(() => import('./pages/admin/AdminForecastPage').then((m) => ({ default: m.AdminForecastPage })));
const AdminFraudPage = lazy(() => import('./pages/admin/AdminFraudPage').then((m) => ({ default: m.AdminFraudPage })));

function LoadingScreen() {
  return (
    <div className="min-h-[50vh] flex items-center justify-center">
      <div className="text-center space-y-2.5">
        <div className="w-6 h-6 border-2 border-zinc-900 border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-xs font-medium text-zinc-500">Loading...</p>
      </div>
    </div>
  );
}

function RequireAuth({ children }) {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();
  if (loading) return <LoadingScreen />;
  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }
  return children;
}

function RequireAdmin({ children }) {
  const { isAuthenticated, isAdmin, loading } = useAuth();
  const location = useLocation();
  if (loading) return <LoadingScreen />;
  if (!isAuthenticated || !isAdmin) {
    return <Navigate to="/admin/login" state={{ from: location.pathname }} replace />;
  }
  return children;
}

function wrap(el) {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <PageTransition>{el}</PageTransition>
    </Suspense>
  );
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        {/* Customer Storefront & Account Routes */}
        <Route element={<CustomerLayout />}>
          <Route path="/" element={<PageTransition><StorefrontPage /></PageTransition>} />
          <Route path="/products/:id" element={wrap(<ProductDetailPage />)} />
          <Route path="/login" element={wrap(<LoginPage adminMode={false} />)} />
          <Route path="/register" element={wrap(<RegisterPage />)} />
          <Route path="/admin/login" element={wrap(<LoginPage adminMode={true} />)} />
          <Route path="/cart" element={<RequireAuth>{wrap(<CartPage />)}</RequireAuth>} />
          <Route path="/checkout" element={<RequireAuth>{wrap(<CheckoutPage />)}</RequireAuth>} />
          <Route path="/orders" element={<RequireAuth>{wrap(<OrdersPage />)}</RequireAuth>} />
          <Route path="/track" element={<RequireAuth>{wrap(<OrderTrackingPage />)}</RequireAuth>} />
          <Route path="/track/:orderNumber" element={<RequireAuth>{wrap(<OrderTrackingPage />)}</RequireAuth>} />
        </Route>

        {/* Separate Admin Console Routes */}
        <Route
          path="/admin"
          element={
            <RequireAdmin>
              <AdminLayout />
            </RequireAdmin>
          }
        >
          <Route index element={wrap(<AdminDashboardPage />)} />
          <Route path="orders" element={wrap(<AdminOrdersPage />)} />
          <Route path="products" element={wrap(<AdminProductsPage />)} />
          <Route path="categories" element={wrap(<AdminCategoriesPage />)} />
          <Route path="inventory" element={wrap(<AdminInventoryPage />)} />
          <Route path="customers" element={wrap(<AdminCustomersPage />)} />
          <Route path="reports" element={wrap(<AdminReportsPage />)} />
          <Route path="intelligence" element={wrap(<AdminIntelligencePage />)} />
          <Route path="forecast" element={wrap(<AdminForecastPage />)} />
          <Route path="fraud" element={wrap(<AdminFraudPage />)} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}
