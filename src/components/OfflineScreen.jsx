import Icon from './Icon';
import React, { useState } from 'react';

import { useNavigate } from 'react-router-dom';

import { useSelector, useDispatch } from 'react-redux';

import { useNetworkSync } from '../hooks/useNetworkSync';

import { saveOfflineAttendance } from '../utils/offlineDb';

import { useToast } from '../context/ToastContext';

import { clearUser } from '../store/slices/authSlice';


export default function OfflineScreen() {
  const { pendingCount, refreshPending } = useNetworkSync();
  const toast = useToast();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const user = useSelector((state) => state.auth.user);
  const role = useSelector((state) => state.auth.role);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleOfflineLogout = async () => {
    setIsLoggingOut(true);
    const empId = user?._id || user?.id || user?.employeeId || localStorage.getItem('lastEmployeeId');
    const isEmployee = role === 'employee' || user?.role === 'employee';

    if (isEmployee && empId) {
      try {
        await saveOfflineAttendance({
          employeeId: empId,
          type: 'logout',
          date: new Date().toLocaleDateString('en-CA'),
          time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true }),
        });
        await refreshPending();
      } catch (err) {
        console.error('Failed to record offline logout:', err);
      }
    }

    let targetRedirect = '/admin/login';
    if (isEmployee && empId) {
      targetRedirect = `/employee/${empId}`;
    }

    dispatch(clearUser());
    toast.success('Logged out successfully');
    navigate(targetRedirect, { replace: true });
  };

  const handleRetryConnection = () => {
    if (navigator.onLine) {
      toast.success('Network connection restored!');
      window.location.reload();
    } else {
      toast.error('Device is still offline. Please check your internet connection.');
    }
  };

  return (
    <div className="w-full mx-auto my-6 bg-white border border-slate-200/90 shadow-md rounded-2xl p-6 sm:p-10 text-center flex flex-col items-center space-y-5">
      
      {/* Soft Warning Icon */}
      <div className="w-20 h-20 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 shadow-xs">
        <Icon name="wifi_off" size={42} />
      </div>

      {/* Title & Description */}
      <div className="w-full space-y-2">
        <h2 className="text-xl sm:text-2xl font-extrabold text-slate-800 tracking-tight">
          Network Connection Lost
        </h2>
      </div>

      {/* Action Buttons: Logout & Check Connection (Retry) */}
      <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
        <button
          type="button"
          onClick={handleOfflineLogout}
          disabled={isLoggingOut}
          className="w-full sm:w-auto flex-1 flex items-center justify-center gap-2 py-3 px-5 rounded-xl bg-rose-600 hover:bg-rose-700 active:scale-95 text-white text-xs font-bold transition-all shadow-sm disabled:opacity-50 cursor-pointer"
        >
          <Icon name="logout" size={18} />
          {isLoggingOut ? 'Logging out...' : 'Offline Logout'}
        </button>

        <button
          type="button"
          onClick={handleRetryConnection}
          className="w-full sm:w-auto flex-1 flex items-center justify-center gap-2 py-3 px-5 rounded-xl bg-slate-800 hover:bg-slate-900 active:scale-95 text-white text-xs font-bold transition-all shadow-sm cursor-pointer"
        >
          <Icon name="refresh" size={18} />
          Check Connection
        </button>
      </div>
    </div>
  );
}
