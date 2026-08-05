import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { landingPathForUser } from './auth/landing';
import { DashboardLayout } from './layouts/DashboardLayout';
import { LoginPage } from './modules/auth/LoginPage';
import {
  CashPage,
  CategoriesPage,
  ExpensesPage,
  PosPage,
  ProductsPage,
  PurchasesPage,
  ReportsPage,
  SalesPage,
  SettingsPage,
  StockPage,
  SuppliersPage,
} from './modules/bar/BarPages';
import { DashboardPage } from './modules/dashboard/DashboardPage';
import { PermissionsPage } from './modules/permissions/PermissionsPage';
import { ProfilePage } from './modules/profile/ProfilePage';
import { RolesPage } from './modules/roles/RolesPage';
import { SitesPage } from './modules/sites/SitesPage';
import { UsersPage } from './modules/users/UsersPage';

const queryClient = new QueryClient();

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route element={<DashboardLayout />}>
              <Route path="/" element={<HomeRedirect />} />
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/pos" element={<PosPage />} />
              <Route path="/products" element={<ProductsPage />} />
              <Route path="/articles" element={<ProductsPage />} />
              <Route path="/categories" element={<CategoriesPage />} />
              <Route path="/suppliers" element={<SuppliersPage />} />
              <Route path="/stock" element={<StockPage />} />
              <Route path="/purchases" element={<PurchasesPage />} />
              <Route path="/sales" element={<SalesPage />} />
              <Route path="/cash" element={<CashPage />} />
              <Route path="/expenses" element={<ExpensesPage />} />
              <Route path="/reports" element={<ReportsPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/users" element={<UsersPage />} />
              <Route path="/roles" element={<RolesPage />} />
              <Route path="/permissions" element={<PermissionsPage />} />
              <Route path="/sites" element={<SitesPage />} />
              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

function HomeRedirect() {
  const { currentUser } = useAuth();
  return <Navigate to={landingPathForUser(currentUser)} replace />;
}
