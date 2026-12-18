import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Toaster } from './components/Toaster.jsx';
import { AppLayout } from './layouts/AppLayout.jsx';
import { AdminPage } from './pages/AdminPage.jsx';
import { DailyShoppingPage } from './pages/DailyShoppingPage.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { ProfilePage } from './pages/ProfilePage.jsx';
import { ReportsPage } from './pages/ReportsPage.jsx';
import { RequestsPage } from './pages/RequestsPage.jsx';
import { ProtectedRoute, RoleRoute } from './routes/ProtectedRoute.jsx';
import { useAuthStore } from './store/authStore.js';
import { ROLES } from './utils/constants.js';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname]);
  return null;
}

export default function App() {
  const bootstrap = useAuthStore((state) => state.bootstrap);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route path="/login" element={<LoginPage />} />

        <Route
          element={
            <ProtectedRoute>
              <AppLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="/requests" replace />} />
          <Route path="/requests" element={<RequestsPage />} />
          <Route
            path="/daily-shopping"
            element={
              <RoleRoute roles={[ROLES.COMPRAS, ROLES.ADMIN]}>
                <DailyShoppingPage />
              </RoleRoute>
            }
          />
          <Route
            path="/reports"
            element={
              <RoleRoute roles={[ROLES.COMPRAS, ROLES.ADMIN]}>
                <ReportsPage />
              </RoleRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <RoleRoute roles={[ROLES.ADMIN]}>
                <AdminPage />
              </RoleRoute>
            }
          />
          <Route path="/profile" element={<ProfilePage />} />
        </Route>

        <Route path="*" element={<Navigate to="/requests" replace />} />
      </Routes>
      <Toaster />
    </>
  );
}
