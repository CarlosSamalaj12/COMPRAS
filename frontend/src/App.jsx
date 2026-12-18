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
import { TodayPage } from './pages/TodayPage.jsx';
import { ProtectedRoute, RoleRoute } from './routes/ProtectedRoute.jsx';
import { useAuthStore } from './store/authStore.js';
import { isPurchasingRole, ROLES } from './utils/constants.js';

function HomeRedirect() {
  const role = useAuthStore((state) => state.user?.role);
  return <Navigate to={isPurchasingRole(role) ? '/today' : '/requests'} replace />;
}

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
          <Route index element={<HomeRedirect />} />
          <Route
            path="/today"
            element={
              <RoleRoute roles={[ROLES.COMPRAS, ROLES.ADMIN, ROLES.AUTORIZADOR]}>
                <TodayPage />
              </RoleRoute>
            }
          />
          <Route path="/requests" element={<RequestsPage />} />
          <Route
            path="/daily-shopping"
            element={
              <RoleRoute roles={[ROLES.COMPRAS, ROLES.ADMIN, ROLES.AUTORIZADOR]}>
                <DailyShoppingPage />
              </RoleRoute>
            }
          />
          <Route
            path="/reports"
            element={
              <RoleRoute roles={[ROLES.COMPRAS, ROLES.ADMIN, ROLES.AUTORIZADOR]}>
                <ReportsPage />
              </RoleRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <RoleRoute roles={[ROLES.ADMIN, ROLES.AUTORIZADOR]}>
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
