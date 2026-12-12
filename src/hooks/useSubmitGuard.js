import { useState, useRef, useCallback, useEffect } from 'react';

/**
 * useSubmitGuard
 * Production-ready submission guard hook for preventing duplicate clicks,
 * in-flight concurrent submissions, rapid double clicks, and Enter-key bursts.
 */
export const useSubmitGuard = (defaultCooldownMs = 400) => {
  const [submittingMap, setSubmittingMap] = useState({});
  const inFlightRef = useRef(new Set());
  const lastSubmitTimeRef = useRef(new Map());
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  /**
   * Check if a specific key or default submission is currently in flight or cooling down
   */
  const isSubmittingKey = useCallback((key = 'default') => {
    return Boolean(submittingMap[key]);
  }, [submittingMap]);

  const isSubmitting = isSubmittingKey('default');

  /**
   * Guard an asynchronous submission function.
   * Prevents execution if already running or if called within the cooldown window.
   */
  const guardSubmit = useCallback(async (actionFn, options = {}) => {
    const key = typeof options === 'string' ? options : (options?.key || 'default');
    const cooldownMs = typeof options === 'object' && options?.cooldownMs !== undefined
      ? options.cooldownMs
      : defaultCooldownMs;

    const now = Date.now();
    const lastTime = lastSubmitTimeRef.current.get(key) || 0;

    // Reject if already in flight or called too soon after last submission
    if (inFlightRef.current.has(key)) {
      console.warn(`[SubmitGuard] Blocked duplicate submission in flight for key: "${key}"`);
      return false;
    }

    if (now - lastTime < cooldownMs) {
      console.warn(`[SubmitGuard] Blocked rapid repeat submission (cooldown ${cooldownMs}ms) for key: "${key}"`);
      return false;
    }

    // Mark as in-flight
    inFlightRef.current.add(key);
    lastSubmitTimeRef.current.set(key, now);

    if (isMountedRef.current) {
      setSubmittingMap((prev) => ({ ...prev, [key]: true }));
    }

    try {
      const result = await actionFn();
      return result !== undefined ? result : true;
    } finally {
      inFlightRef.current.delete(key);
      lastSubmitTimeRef.current.set(key, Date.now());

      if (isMountedRef.current) {
        setSubmittingMap((prev) => {
          const next = { ...prev };
          delete next[key];
          return next;
        });
      }
    }
  }, [defaultCooldownMs]);

  /**
   * Higher-order function to wrap standard form event handlers (onSubmit / onClick)
   */
  const wrapSubmit = useCallback((actionFn, options = {}) => {
    return async (e, ...args) => {
      if (e && typeof e.preventDefault === 'function') {
        e.preventDefault();
      }
      return guardSubmit(() => actionFn(e, ...args), options);
    };
  }, [guardSubmit]);

  return {
    isSubmitting,
    isSubmittingKey,
    guardSubmit,
    wrapSubmit,
    guard: wrapSubmit,
  };
};

export default useSubmitGuard;
