import { ModulePage } from './ModulePage';
export { CashPage } from './CashPage';
export { CategoriesPage } from './CategoriesPage';
export { PosPage } from './PosPage';
export { ProductsPage } from './ProductsPage';
export { PurchasesPage } from './PurchasesPage';
export { ReportsPage } from './ReportsPage';
export { SalesPage } from './SalesPage';
export { SettingsPage } from './SettingsPage';
export { StockPage } from './StockPage';
export { SuppliersPage } from './SuppliersPage';

export function ExpensesPage() {
  return <ModulePage title="Depenses" description="Suivi des sorties de caisse operationnelles." />;
}
