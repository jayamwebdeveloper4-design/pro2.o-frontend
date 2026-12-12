import Icon from '../components/Icon';
import React, { createContext, useContext, useState, useCallback } from 'react';

import { createPortal } from 'react-dom';


const ConfirmationContext = createContext(null);

export function ConfirmationProvider({ children }) {
  const [dialogState, setDialogState] = useState({
    isOpen: false,
    title: '',
    message: '',
    confirmText: 'Delete',
    cancelText: 'Cancel',
    type: 'danger', // 'danger' | 'warning' | 'info'
    onConfirm: null,
    onCancel: null,
  });

  const showConfirm = useCallback((options) => {
    return new Promise((resolve) => {
      setDialogState({
        isOpen: true,
        title: options.title || 'Are you sure?',
        message: options.message || 'This action cannot be undone.',
        confirmText: options.confirmText || 'Confirm',
        cancelText: options.cancelText || 'Cancel',
        type: options.type || 'danger',
        onConfirm: () => {
          setDialogState((prev) => ({ ...prev, isOpen: false }));
          if (options.onConfirm) options.onConfirm();
          resolve(true);
        },
        onCancel: () => {
          setDialogState((prev) => ({ ...prev, isOpen: false }));
          if (options.onCancel) options.onCancel();
          resolve(false);
        },
      });
    });
  }, []);
  const closeConfirm = useCallback(() => {
    setDialogState((prev) => ({ ...prev, isOpen: false }));
    if (dialogState.onCancel) dialogState.onCancel();
  }, [dialogState]);
  // Icon selector based on type
  const getIcon = (type) => {
    switch (type) {
      case 'danger': return 'delete_forever';
      case 'warning': return 'warning';
      case 'info':
      default: return 'info';
    }
  };
  // Color selector based on type
  const getColorClasses = (type) => {
    switch (type) {
      case 'danger':
        return {
          iconBg: 'bg-rose-50 text-error border border-rose-100',
          confirmBtn: 'bg-error text-white hover:bg-error/90 shadow-md shadow-error/10',
        };
      case 'warning':
        return {
          iconBg: 'bg-amber-50 text-warning border border-amber-100',
          confirmBtn: 'bg-warning text-white hover:bg-warning/90 shadow-md shadow-warning/10',
        };
      case 'info':
      default:
        return {
          iconBg: 'bg-primary/5 text-primary border border-primary/10',
          confirmBtn: 'bg-primary text-white hover:bg-primary/90 shadow-md shadow-primary/10',
        };
    }
  };

  const colors = getColorClasses(dialogState.type);

  return (
    <ConfirmationContext.Provider value={showConfirm}>
      {children}

      {dialogState.isOpen && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
          {/* Backdrop with blur and fade */}
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-sm transition-opacity duration-300"
            onClick={closeConfirm}
          />

          {/* Dialog Card with scale-in animation */}
          <div className="bg-white rounded-2xl shadow-2xl max-w-[360px] w-full overflow-hidden border border-outline-variant/20 relative z-10 p-6 flex flex-col gap-4 animate-scale-in max-h-[90vh]">
            <div className="flex gap-4">
              {/* Left Side Icon Column */}
              <div className={`w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0 ${colors.iconBg}`}>
                <Icon name={getIcon(dialogState.type)} size={26} />
              </div>

              {/* Right Side Content Column */}
              <div className="space-y-1.5 flex-1">
                <h3 className="text-lg font-bold text-on-surface leading-snug">
                  {dialogState.title}
                </h3>
                <p className="text-sm text-on-surface-variant leading-relaxed">
                  {dialogState.message}
                </p>
              </div>
            </div>

            {/* Actions Footer */}
            <div className="flex justify-end gap-3 pt-2 border-t border-outline-variant/10">
              <button
                type="button"
                onClick={dialogState.onCancel}
                className="px-4 py-2 border border-outline-variant/30 rounded-xl font-bold text-sm text-on-surface-variant hover:bg-surface-container-low transition-colors cursor-pointer"
              >
                {dialogState.cancelText}
              </button>
              <button
                type="button"
                onClick={dialogState.onConfirm}
                className={`px-5 py-2 rounded-xl font-bold text-sm transition-all active:scale-[0.98] cursor-pointer flex items-center gap-1.5 ${colors.confirmBtn}`}
              >
                {dialogState.confirmText}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </ConfirmationContext.Provider>
  );
}

export function useConfirmation() {
  const context = useContext(ConfirmationContext);
  if (!context) {
    throw new Error('useConfirmation must be used within a ConfirmationProvider');
  }
  return context;
}
