import Icon from '../components/Icon';
import React, { createContext, useContext, useState, useCallback, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';

const ToastStateContext = createContext([]);
const ToastActionsContext = createContext(null);

// ─── Standalone emitter for use outside React components (e.g. api.js) ─────────
export const toastEmitter = {
  _handler: null,
  success: (msg, dur) => toastEmitter._handler?.('success', msg, dur),
  error: (msg, dur) => toastEmitter._handler?.('error', msg, dur),
  info: (msg, dur) => toastEmitter._handler?.('info', msg, dur),
  warning: (msg, dur) => toastEmitter._handler?.('warning', msg, dur),
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prevToasts) =>
      prevToasts.map((toast) =>
        toast.id === id ? { ...toast, isExiting: true } : toast
      )
    );

    // Actually remove after the animation plays
    setTimeout(() => {
      setToasts((prevToasts) => prevToasts.filter((toast) => toast.id !== id));
    }, 250);
  }, []);

  const addToast = useCallback((type, message, duration, options = {}) => {
    const id = Date.now() + Math.random().toString(36).substr(2, 9);
    let onClick = null;
    let actionText = "";
    if (typeof options === 'function') {
      onClick = options;
    } else if (options && typeof options === 'object') {
      onClick = options.onClick || null;
      actionText = options.actionText || "";
    }

    const newToast = {
      id,
      type,
      message,
      isExiting: false,
      onClick,
      actionText
    };

    setToasts((prevToasts) => [...prevToasts, newToast]);

    // Extra display time: 7000ms for errors, 5000ms for others, or custom
    const defaultDuration = type === 'error' ? 7000 : 5000;
    const finalDuration = duration !== undefined && duration !== null ? duration : defaultDuration;

    if (finalDuration > 0) {
      setTimeout(() => {
        removeToast(id);
      }, finalDuration);
    }
  }, [removeToast]);

  // Wire the standalone emitter to the real addToast on mount
  useEffect(() => {
    toastEmitter._handler = (type, msg, dur, opts) => addToast(type, msg, dur, opts);
    return () => {
      toastEmitter._handler = null;
    };
  }, [addToast]);

  const success = useCallback((msg, dur, opts) => addToast('success', msg, dur, opts), [addToast]);
  const error = useCallback((msg, dur, opts) => addToast('error', msg, dur, opts), [addToast]);
  const info = useCallback((msg, dur, opts) => addToast('info', msg, dur, opts), [addToast]);
  const warning = useCallback((msg, dur, opts) => addToast('warning', msg, dur, opts), [addToast]);

  const toastActions = useMemo(() => ({
    success,
    error,
    info,
    warning,
    show: addToast
  }), [success, error, info, warning, addToast]);

  // Icon selector based on type
  const getIcon = (type) => {
    switch (type) {
      case 'success': return 'check_circle';
      case 'error': return 'error';
      case 'warning': return 'warning';
      case 'info':
      default: return 'info';
    }
  };

  // Color selector based on type
  const getColorClasses = (type) => {
    switch (type) {
      case 'success':
        return 'bg-emerald-50 border-emerald-200 text-emerald-800';
      case 'error':
        return 'bg-rose-50 border-rose-200 text-rose-800';
      case 'warning':
        return 'bg-amber-50 border-amber-200 text-amber-800';
      case 'info':
      default:
        return 'bg-blue-50 border-blue-200 text-blue-800';
    }
  };

  return (
    <ToastActionsContext.Provider value={toastActions}>
      <ToastStateContext.Provider value={toasts}>
        {children}

        {createPortal(
          <div className="fixed top-6 right-6 left-6 md:left-auto md:w-[420px] z-[9999] flex flex-col gap-2 pointer-events-none">
            {toasts.map((t) => (
              <div
                key={t.id}
                onClick={() => {
                  if (typeof t.onClick === 'function') {
                    t.onClick();
                  }
                  removeToast(t.id);
                }}
                className={`pointer-events-auto flex items-start justify-between gap-3 px-4 py-3 rounded-xl shadow-xl border cursor-pointer select-none transition-all ${
                  t.onClick ? 'hover:shadow-2xl hover:brightness-95 active:scale-[0.99]' : ''
                } ${getColorClasses(t.type)} ${
                  t.isExiting ? 'animate-toast-out' : 'animate-toast-in'
                }`}
                title={t.onClick ? 'Click to navigate' : 'Click to dismiss'}
              >
                <div className="flex items-start gap-2.5 flex-1 min-w-0">
                  <Icon name={getIcon(t.type)} size={20} className="flex-shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-sm leading-snug break-words">{t.message}</p>
                    {t.onClick && (
                      <div className="mt-1.5 inline-flex items-center gap-1 text-xs font-bold underline cursor-pointer">
                        <span>{t.actionText || 'Click here to view & stop task'}</span>
                        <Icon name="arrow_forward" size={13} />
                      </div>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    removeToast(t.id);
                  }}
                  className="text-current opacity-60 hover:opacity-100 transition-opacity p-1 rounded-lg hover:bg-black/10 flex items-center justify-center flex-shrink-0 cursor-pointer -mt-1 -mr-1"
                  aria-label="Close Notification"
                >
                  <Icon name="close" size={16} />
                </button>
              </div>
            ))}
          </div>,
          document.body
        )}
      </ToastStateContext.Provider>
    </ToastActionsContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastActionsContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
}
