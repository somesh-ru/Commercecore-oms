import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { apiFetch } from '../api/client';
import { useAuth } from './AuthContext';

const EMPTY_CART = {
  items: [],
  itemCount: 0,
  subtotal: 0,
  shippingCost: 0,
  tax: 0,
  totalAmount: 0,
  hasStockIssue: false,
};

const CartContext = createContext(null);

export function CartProvider({ children }) {
  const { isAuthenticated, isAdmin } = useAuth();
  const [cart, setCart] = useState(EMPTY_CART);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const fetchCart = useCallback(async () => {
    if (!isAuthenticated || isAdmin) {
      setCart(EMPTY_CART);
      setError('');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const data = await apiFetch('/cart');
      setCart(data.cart || EMPTY_CART);
    } catch (err) {
      setCart(EMPTY_CART);
      if (err.status !== 401) {
        setError(err.message || 'Could not load cart.');
      }
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, isAdmin]);

  useEffect(() => {
    fetchCart();
  }, [fetchCart]);

  const addItem = async (productId, quantity = 1) => {
    if (!productId) {
      throw new Error('Unable to add item: invalid product identifier.');
    }
    const data = await apiFetch('/cart/items', {
      method: 'POST',
      body: JSON.stringify({ productId, quantity }),
    });
    setCart(data.cart || EMPTY_CART);
    return data;
  };

  const updateItemQuantity = async (productId, quantity) => {
    const data = await apiFetch(`/cart/items/${productId}`, {
      method: 'PUT',
      body: JSON.stringify({ quantity }),
    });
    setCart(data.cart);
    return data;
  };

  const removeItem = async (productId) => {
    const data = await apiFetch(`/cart/items/${productId}`, {
      method: 'DELETE',
    });
    setCart(data.cart);
    return data;
  };

  const clearCart = async () => {
    const data = await apiFetch('/cart', { method: 'DELETE' });
    setCart(data.cart || EMPTY_CART);
    return data;
  };

  return (
    <CartContext.Provider
      value={{
        cart,
        loading,
        error,
        fetchCart,
        addItem,
        updateItemQuantity,
        removeItem,
        clearCart,
        setCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
}
