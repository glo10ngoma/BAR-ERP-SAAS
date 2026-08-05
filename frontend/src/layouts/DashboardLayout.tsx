import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';

type NavLinkItem = [to: string, label: string, permission?: string];
type NavGroup = { title: string; icon: string; links: NavLinkItem[] };

export function DashboardLayout() {
  const navigate = useNavigate();
  const { accessToken, currentUser, permissions, loading, logout: clearAuth } = useAuth();
  const [theme, setTheme] = useState(localStorage.getItem('theme') || 'light');
  const groups = useMemo<NavGroup[]>(() => [
    {
      title: 'Pilotage',
      icon: 'TB',
      links: [
        ['/dashboard', 'Dashboard', 'dashboard.read'],
        ['/profile', 'Mon profil'],
      ],
    },
    {
      title: 'Vente',
      icon: 'VN',
      links: [
        ['/pos', 'POS', 'pos.read'],
        ['/sales', 'Ventes', 'sales.read'],
        ['/cash', 'Caisse', 'cash.read'],
        ['/expenses', 'Depenses', 'expenses.read'],
      ],
    },
    {
      title: 'Catalogue',
      icon: 'CT',
      links: [
        ['/products', 'Produits', 'products.read'],
        ['/categories', 'Categories', 'categories.read'],
        ['/suppliers', 'Fournisseurs', 'suppliers.read'],
      ],
    },
    {
      title: 'Stock',
      icon: 'ST',
      links: [
        ['/stock', 'Stock', 'stock.read'],
        ['/purchases', 'Achats', 'purchases.read'],
      ],
    },
    {
      title: 'Rapports',
      icon: 'RP',
      links: [
        ['/reports', 'Rapports', 'reports.read'],
      ],
    },
    {
      title: 'Administration',
      icon: 'AD',
      links: [
        ['/users', 'Utilisateurs', 'users.read'],
        ['/roles', 'Roles', 'roles.read'],
        ['/permissions', 'Permissions', 'permissions.read'],
        ['/sites', 'Sites', 'sites.read'],
        ['/settings', 'Parametres', 'settings.read'],
      ],
    },
  ], []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('theme', theme);
  }, [theme]);

  if (loading) return <main className="content"><p className="loading-state">Chargement du profil...</p></main>;
  if (!accessToken) return <Navigate to="/login" replace />;
  if (!currentUser) return <Navigate to="/login" replace />;

  function logout() {
    clearAuth();
    navigate('/login');
  }

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">
          <h2>BAR ERP SAAS</h2>
          <span>Gestion bar multi-site</span>
        </div>
        <button className="ghost-button theme-toggle" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
          {theme === 'dark' ? 'Theme light' : 'Theme dark'}
        </button>
        <nav>
          {groups.map((group) => {
            const visibleLinks = group.links.filter(([, , permission]) => !permission || permissions.includes(permission));
            if (visibleLinks.length === 0) return null;
            return (
              <details className="nav-group" key={group.title} open>
                <summary className="nav-group-title"><span>{group.icon}</span> {group.title}</summary>
                {visibleLinks.map(([to, label]) => (
                  <Link className="nav-link" key={to} to={to}>
                    {label}
                  </Link>
                ))}
              </details>
            );
          })}
        </nav>
        <button className="ghost-button" onClick={logout}>
          Deconnexion
        </button>
      </aside>
      <main className="content">
        <div className="app-topbar" />
        <Outlet />
      </main>
    </div>
  );
}
