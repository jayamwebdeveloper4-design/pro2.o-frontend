import React, { useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { Navigate, Outlet } from 'react-router-dom';
import { setUser, clearUser } from '../store/slices/authSlice';
import { getAdminMe } from '../api/adminService';
import { getEmployeeMe } from '../api/employeeService';

export default function ProtectedRoute({ allowedRole }) {
  const { user, role, isInitialized } = useSelector((state) => state.auth);
  const dispatch = useDispatch();

  useEffect(() => {
    if (!isInitialized) {
      if (allowedRole === 'admin') {
        getAdminMe()
          .then((data) => {
            if (data && data.admin) {
              dispatch(setUser({ user: data.admin, role: 'admin' }));
            } else {
              dispatch(clearUser());
            }
          })
          .catch((err) => {
            console.error("Admin session initialization failed:", err.message);
            dispatch(clearUser());
          });
      } else if (allowedRole === 'employee') {
        getEmployeeMe()
          .then((data) => {
            if (data && data.employee) {
              dispatch(setUser({ user: data.employee, role: 'employee' }));
            } else {
              dispatch(clearUser());
            }
          })
          .catch((err) => {
            console.error("Employee session initialization failed:", err.message);
            dispatch(clearUser());
          });
      }
    }
  }, [isInitialized, allowedRole, dispatch]);

  if (!isInitialized) {
    // Premium Dashboard Layout Loading Skeleton
    return (
      <div className="bg-[#f7f9fb] h-screen w-screen overflow-hidden flex animate-pulse">
        {/* Sidebar Skeleton */}
        <aside className="w-[250px] bg-white border-r border-gray-200 py-6 px-4 hidden lg:flex flex-col gap-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gray-200 rounded-md"></div>
            <div className="flex-1 space-y-2">
              <div className="h-4 bg-gray-200 rounded w-2/3"></div>
              <div className="h-3 bg-gray-200 rounded w-1/2"></div>
            </div>
          </div>
          <div className="w-full h-[1px] bg-gray-100 my-2"></div>
          <div className="space-y-4 flex-1">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-10 bg-gray-200 rounded-md w-full"></div>
            ))}
          </div>
        </aside>

        <div className="flex-1 flex flex-col h-full overflow-hidden">
          {/* Header Skeleton */}
          <header className="h-16 bg-white border-b border-gray-200 flex justify-between items-center px-6">
            <div className="w-64 h-9 bg-gray-200 rounded-lg"></div>
            <div className="flex items-center gap-4">
              <div className="w-8 h-8 bg-gray-200 rounded-full"></div>
              <div className="w-24 h-4 bg-gray-200 rounded"></div>
              <div className="w-10 h-10 bg-gray-200 rounded-full"></div>
            </div>
          </header>

          {/* Main Body Skeleton */}
          <main className="p-8 flex-1 overflow-y-auto space-y-6">
            <div className="h-8 bg-gray-200 rounded w-1/4"></div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-32 bg-white border border-gray-200 rounded-xl p-6 space-y-3">
                  <div className="h-4 bg-gray-200 rounded w-1/3"></div>
                  <div className="h-8 bg-gray-200 rounded w-1/2"></div>
                </div>
              ))}
            </div>
            <div className="h-[300px] bg-white border border-gray-200 rounded-xl p-6 animate-pulse">
              <div className="h-4 bg-gray-200 rounded w-1/6 mb-4"></div>
              <div className="space-y-3">
                <div className="h-4 bg-gray-200 rounded w-full"></div>
                <div className="h-4 bg-gray-200 rounded w-5/6"></div>
                <div className="h-4 bg-gray-200 rounded w-4/6"></div>
              </div>
            </div>
          </main>
        </div>
      </div>
    );
  }

  // Once initialized, check user and role
  if (!user || role !== allowedRole) {
    if (allowedRole === 'employee') {
      const lastEmpId = localStorage.getItem('lastEmployeeId');
      if (lastEmpId && /^[0-9a-fA-F]{24}$/.test(lastEmpId)) {
        return <Navigate to={`/employee/${lastEmpId}`} replace />;
      }
    }
    return <Navigate to="/admin/login" replace />;
  }

  return <Outlet />;
}
