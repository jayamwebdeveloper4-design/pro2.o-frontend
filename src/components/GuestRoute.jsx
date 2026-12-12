import React, { useEffect, useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { Navigate, Outlet } from 'react-router-dom';
import { getAdminMe } from '../api/adminService';
import { getEmployeeMe } from '../api/employeeService';
import { setUser, clearUser } from '../store/slices/authSlice';

export default function GuestRoute({ rolePath }) {
  const { user, role, isInitialized } = useSelector((state) => state.auth);
  const dispatch = useDispatch();
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    if (!isInitialized) {
      setChecking(true);
      if (rolePath === 'admin') {
        getAdminMe()
          .then((data) => {
            if (data && data.admin) {
              dispatch(setUser({ user: data.admin, role: 'admin' }));
            } else {
              dispatch(clearUser());
            }
          })
          .catch(() => {
            dispatch(clearUser());
          })
          .finally(() => {
            setChecking(false);
          });
      } else if (rolePath === 'employees') {
        getEmployeeMe()
          .then((data) => {
            if (data && data.employee) {
              dispatch(setUser({ user: data.employee, role: 'employee' }));
            } else {
              dispatch(clearUser());
            }
          })
          .catch(() => {
            dispatch(clearUser());
          })
          .finally(() => {
            setChecking(false);
          });
      }
    }
  }, [isInitialized, rolePath, dispatch]);

  if (!isInitialized || checking) {
    // Return an empty div while checking auth state
    return <div className="min-h-screen bg-background" />;
  }

  // If already logged in with corresponding role, redirect away from GuestRoute
  const targetRole = rolePath === 'employees' ? 'employee' : 'admin';
  if (user && role === targetRole) {
    return <Navigate to={`/${rolePath}/dashboard`} replace />;
  }

  return <Outlet />;
}
