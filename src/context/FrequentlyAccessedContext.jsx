import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useSelector } from 'react-redux';
import { useToast } from './ToastContext';
import { frequently } from '../layouts/layoutConfigs';

const FrequentlyAccessedContext = createContext(null);

export const FrequentlyAccessedProvider = ({ children }) => {
  const toast = useToast();
  const user = useSelector((state) => state.auth?.user);
  const isAdmin = user?.role === 'admin' || user?.role === 'subadmin';

  const getRoleKey = useCallback(() => {
    return 'admin';
  }, []);

  const getStorageKey = useCallback(() => {
    const id = user?._id || user?.id || 'admin';
    return `frequently_accessed_${id}`;
  }, [user?._id, user?.id]);

  const [frequentlyAccessedList, setFrequentlyAccessedList] = useState([]);

  // Load from localStorage or defaults (Admin only)
  useEffect(() => {
    if (!isAdmin) {
      setFrequentlyAccessedList([]);
      return;
    }

    const storageKey = getStorageKey();

    try {
      const stored = localStorage.getItem(storageKey);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          setFrequentlyAccessedList(parsed);
          return;
        }
      }
    } catch (err) {
      console.error('Error loading frequently accessed pages:', err);
    }

    // Default fallback
    const defaults = frequently.admin || [];
    setFrequentlyAccessedList(defaults);
    try {
      localStorage.setItem(storageKey, JSON.stringify(defaults));
    } catch (err) {
      console.error('Error saving default frequently accessed pages:', err);
    }
  }, [isAdmin, getStorageKey]);

  const saveList = useCallback((newList) => {
    if (!isAdmin) return;
    setFrequentlyAccessedList(newList);
    try {
      const storageKey = getStorageKey();
      localStorage.setItem(storageKey, JSON.stringify(newList));
    } catch (err) {
      console.error('Error saving frequently accessed pages:', err);
    }
  }, [isAdmin, getStorageKey]);

  const normalizePath = (path) => {
    if (!path) return '';
    return path.split('?')[0].split('#')[0].replace(/\/+$/, '');
  };

  const isFrequentlyAccessed = useCallback((path) => {
    if (!path) return false;
    const norm = normalizePath(path);
    return frequentlyAccessedList.some((item) => normalizePath(item.path) === norm);
  }, [frequentlyAccessedList]);

  const addFrequentlyAccessed = useCallback((page) => {
    if (!page || !page.path) return;
    const norm = normalizePath(page.path);
    if (frequentlyAccessedList.some((item) => normalizePath(item.path) === norm)) return;

    const itemToAdd = {
      name: page.name || page.title || 'Page',
      path: page.path,
      icon: page.icon || 'star',
    };
    const updated = [...frequentlyAccessedList, itemToAdd];
    saveList(updated);
    if (toast?.success) {
      toast.success(`"${itemToAdd.name}" added to Frequently Accessed`);
    }
  }, [frequentlyAccessedList, saveList, toast]);

  const removeFrequentlyAccessed = useCallback((path) => {
    if (!path) return;
    const norm = normalizePath(path);
    const existing = frequentlyAccessedList.find((item) => normalizePath(item.path) === norm);
    const updated = frequentlyAccessedList.filter((item) => normalizePath(item.path) !== norm);
    saveList(updated);
    if (toast?.info && existing) {
      toast.info(`"${existing.name}" removed from Frequently Accessed`);
    }
  }, [frequentlyAccessedList, saveList, toast]);

  const toggleFrequentlyAccessed = useCallback((page) => {
    if (!page || !page.path) return;
    const norm = normalizePath(page.path);
    const exists = frequentlyAccessedList.some((item) => normalizePath(item.path) === norm);
    if (exists) {
      removeFrequentlyAccessed(page.path);
    } else {
      addFrequentlyAccessed(page);
    }
  }, [frequentlyAccessedList, removeFrequentlyAccessed, addFrequentlyAccessed]);

  return (
    <FrequentlyAccessedContext.Provider
      value={{
        frequentlyAccessedList,
        isFrequentlyAccessed,
        addFrequentlyAccessed,
        removeFrequentlyAccessed,
        toggleFrequentlyAccessed,
      }}
    >
      {children}
    </FrequentlyAccessedContext.Provider>
  );
};

export const useFrequentlyAccessed = () => {
  const context = useContext(FrequentlyAccessedContext);
  if (!context) {
    throw new Error('useFrequentlyAccessed must be used within a FrequentlyAccessedProvider');
  }
  return context;
};

export default FrequentlyAccessedContext;
