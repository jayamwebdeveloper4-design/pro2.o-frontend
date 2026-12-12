import React, { Suspense, lazy, useCallback } from 'react';
import { useNavigate, Routes, Route, Navigate, Outlet } from 'react-router-dom';

/* Shared components */
import Loader from '../components/Loader.jsx';
import NotFound from '../components/NotFound.jsx';
import ProtectedRoute from '../components/ProtectedRoute.jsx';
import GuestRoute from '../components/GuestRoute.jsx';

/* Layouts & configs */
const Layout = lazy(() => import('../layouts/Layout.jsx'));
import { adminConfig, employeeConfig } from '../layouts/layoutConfigs.js';

/* Login Pages */
const AdminLogin = lazy(() => import('../pages/admin/pages/Login.jsx'));
const EmployeeLogin = lazy(() => import('../pages/employees/pages/Login.jsx'));

/* Lazy load Route modules */
const AdminRoutes = lazy(() => import('./adminRoutes.jsx'));
const EmployeeRoutes = lazy(() => import('./employeeRoutes.jsx'));

function LoginLayout() {
  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center bg-background bg-dot-grid p-4 relative overflow-hidden">
      <div className="absolute top-[-20%] left-[-10%] w-[50%] h-[50%] bg-primary/5 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[-20%] right-[-10%] w-[50%] h-[50%] bg-[#545f73]/5 rounded-full blur-[120px] pointer-events-none" />
      <div className="w-full max-w-[480px] z-10">
        <Outlet />
      </div>
      <footer className="mt-12 text-xs text-[#545f73]/80 select-none">
        © {new Date().getFullYear()} Crafted with{" "}
        <span className="text-primary">❤️</span> by Jayam Web Solutions
      </footer>
    </div>
  );
}

export default function AppRouter() {
  const navigate = useNavigate();

  const handleAdminLoginSuccess = useCallback(() => navigate('/admin/dashboard'), [navigate]);
  const handleAdminSwitchPortal = useCallback(() => navigate('/admin/login'), [navigate]);
  const handleEmployeeLoginSuccess = useCallback(() => navigate('/employees/dashboard'), [navigate]);
  const handleEmployeeSwitchPortal = useCallback(() => navigate('/admin/login'), [navigate]);

  return (
    <Suspense fallback={<Loader />}>
      <Routes>
        {/* Root redirect */}
        <Route path="/" element={<Navigate to="/admin/login" replace />} />

        {/* Login pages */}
        <Route element={<LoginLayout />}>
          <Route element={<GuestRoute rolePath="admin" />}>
            <Route
              path="/admin/login"
              element={
                <AdminLogin
                  onLoginSuccess={handleAdminLoginSuccess}
                  onSwitchPortal={handleAdminSwitchPortal}
                />
              }
            />
          </Route>
          <Route element={<GuestRoute rolePath="employees" />}>
            <Route
              path="/employee/:id"
              element={
                <EmployeeLogin
                  onLoginSuccess={handleEmployeeLoginSuccess}
                  onSwitchPortal={handleEmployeeSwitchPortal}
                />
              }
            />
          </Route>
        </Route>

        {/* Redirect for /employee/credentials to /employees/credentials */}
        <Route path="/employee/credentials" element={<Navigate to="/employees/credentials" replace />} />

        {/* ✅ Admin routes — Layout with adminConfig wrapped in ProtectedRoute */}
        <Route element={<ProtectedRoute allowedRole="admin" />}>
          <Route
            path="/admin/*"
            element={<Layout config={adminConfig} />}
          >
            <Route path="*" element={<AdminRoutes />} />
          </Route>
        </Route>

        {/* ✅ Employee routes — same Layout with employeeConfig wrapped in ProtectedRoute */}
        <Route element={<ProtectedRoute allowedRole="employee" />}>
          <Route
            path="/employees/*"
            element={<Layout config={employeeConfig} />}
          >
            <Route path="*" element={<EmployeeRoutes />} />
          </Route>
        </Route>

        {/* Global Fallback for unmatched routes */}
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}
