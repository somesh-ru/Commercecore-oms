import React, { createContext, useContext, useState, useCallback, useRef } from 'react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [announcement, setAnnouncement] = useState('');
  const timersRef = useRef(new Map());

  const dismiss = useCallback((id) => {
    const t = timersRef.current.get(id);
    if (t) {
      clearTimeout(t);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const scheduleDismiss = useCallback(
    (id, duration = 4500) => {
      if (timersRef.current.has(id)) clearTimeout(timersRef.current.get(id));
      const timer = setTimeout(() => dismiss(id), duration);
      timersRef.current.set(id, timer);
    },
    [dismiss]
  );

  const pauseDismiss = useCallback((id) => {
    const t = timersRef.current.get(id);
    if (t) {
      clearTimeout(t);
      timersRef.current.delete(id);
    }
  }, []);

  const pushToast = useCallback(
    (message, type = 'info', title = '') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const entry = { id, message, type, title };
      setToasts((prev) => [...prev.slice(-3), entry]);
      setAnnouncement(`${title ? `${title}: ` : ''}${message}`);
      scheduleDismiss(id, type === 'error' ? 6500 : 4200);
      return id;
    },
    [scheduleDismiss]
  );

  const toast = {
    success: (msg, title = 'Success') => pushToast(msg, 'success', title),
    error: (msg, title = 'Error') => pushToast(msg, 'error', title),
    warning: (msg, title = 'Attention') => pushToast(msg, 'warning', title),
    info: (msg, title = 'Notice') => pushToast(msg, 'info', title),
  };

  return (
    <ToastContext.Provider value={{ toasts, announcement, dismiss, pauseDismiss, scheduleDismiss, toast }}>
      {children}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
