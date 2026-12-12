import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import { AdminLayout } from "./components/AdminLayout";
import { CustomerLayout } from "./components/CustomerLayout";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { TenantLayout } from "./components/TenantLayout";
import AuthPage from "./pages/AuthPage";
import DisplayPage from "./pages/DisplayPage";
import SessionPage from "./pages/SessionPage";
import { AdminCategoriesPage } from "./pages/admin/AdminCategoriesPage";
import { AdminDashboardPage } from "./pages/admin/AdminDashboardPage";
import { AdminOrdersPage } from "./pages/admin/AdminOrdersPage";
import { CustomerBuyPage } from "./pages/customer/CustomerBuyPage";
import { CustomerHistoryPage } from "./pages/customer/CustomerHistoryPage";
import { TenantFinancePage } from "./pages/tenant/TenantFinancePage";
import { TenantMenusPage } from "./pages/tenant/TenantMenusPage";
import { TenantOrdersPage } from "./pages/tenant/TenantOrdersPage";

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<AuthPage />} />
        <Route path="/display" element={<DisplayPage />} />
        <Route path="/session" element={<SessionPage />} />

        {/* Customer Routes (Default to Buy per FEATURES.md) */}
        <Route
          path="/customer"
          element={
            <ProtectedRoute allowedRoles={["USER"]}>
              {() => <Navigate to="/customer/buy" replace />}
            </ProtectedRoute>
          }
        />
        <Route
          path="/customer/buy"
          element={
            <ProtectedRoute allowedRoles={["USER"]}>
              {(user) => (
                <CustomerLayout user={user}>
                  {({ canteenOpen, openQrisOverlay, activeQrisOrder }) => (
                    <CustomerBuyPage
                      canteenOpen={canteenOpen}
                      openQrisOverlay={openQrisOverlay}
                      activeQrisOrder={activeQrisOrder}
                    />
                  )}
                </CustomerLayout>
              )}
            </ProtectedRoute>
          }
        />
        <Route
          path="/customer/history"
          element={
            <ProtectedRoute allowedRoles={["USER"]}>
              {(user) => (
                <CustomerLayout user={user}>
                  {({ openQrisOverlay, activeQrisOrder }) => (
                    <CustomerHistoryPage
                      openQrisOverlay={openQrisOverlay}
                      activeQrisOrder={activeQrisOrder}
                    />
                  )}
                </CustomerLayout>
              )}
            </ProtectedRoute>
          }
        />

        {/* Tenant Routes (Default to Orders per AGENTS.md) */}
        <Route
          path="/tenant"
          element={
            <ProtectedRoute allowedRoles={["TENANT"]}>
              {() => <Navigate to="/tenant/orders" replace />}
            </ProtectedRoute>
          }
        />
        <Route
          path="/tenant/orders"
          element={
            <ProtectedRoute allowedRoles={["TENANT"]}>
              {(user) => (
                <TenantLayout user={user}>
                  {({ tenant }) => <TenantOrdersPage tenant={tenant} />}
                </TenantLayout>
              )}
            </ProtectedRoute>
          }
        />
        <Route
          path="/tenant/menus"
          element={
            <ProtectedRoute allowedRoles={["TENANT"]}>
              {(user) => (
                <TenantLayout user={user}>
                  {() => <TenantMenusPage />}
                </TenantLayout>
              )}
            </ProtectedRoute>
          }
        />
        <Route
          path="/tenant/finance"
          element={
            <ProtectedRoute allowedRoles={["TENANT"]}>
              {(user) => (
                <TenantLayout user={user}>
                  {() => <TenantFinancePage />}
                </TenantLayout>
              )}
            </ProtectedRoute>
          }
        />

        {/* Admin Routes (Rekan B: Dashboard & Global Categories) */}
        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRoles={["ADMIN"]}>
              {() => <Navigate to="/admin/dashboard" replace />}
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/dashboard"
          element={
            <ProtectedRoute allowedRoles={["ADMIN"]}>
              {(user) => (
                <AdminLayout user={user}>
                  <AdminDashboardPage />
                </AdminLayout>
              )}
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/categories"
          element={
            <ProtectedRoute allowedRoles={["ADMIN"]}>
              {(user) => (
                <AdminLayout user={user}>
                  <AdminCategoriesPage />
                </AdminLayout>
              )}
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/orders"
          element={
            <ProtectedRoute allowedRoles={["ADMIN"]}>
              {(user) => (
                <AdminLayout user={user}>
                  <AdminOrdersPage />
                </AdminLayout>
              )}
            </ProtectedRoute>
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;