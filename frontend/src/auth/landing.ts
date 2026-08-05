import { AuthUser } from '../services/auth.service';

export function landingPathForUser(user: AuthUser | null | undefined) {
  const role = String(user?.role ?? '').toUpperCase();
  const permissions = user?.permissions ?? [];

  if ((role === 'ADMIN' || role === 'MANAGER') && permissions.includes('dashboard.read')) return '/dashboard';

  if (['VENDEUR', 'CAISSIER', 'CASHIER', 'SELLER'].includes(role) && permissions.includes('pos.read')) {
    return '/pos';
  }

  if (permissions.includes('dashboard.read')) return '/dashboard';
  if (permissions.includes('pos.read')) return '/pos';
  if (permissions.includes('products.read')) return '/products';
  return '/dashboard';
}
