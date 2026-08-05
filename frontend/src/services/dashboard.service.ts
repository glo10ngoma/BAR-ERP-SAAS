import { apiClient } from './apiClient';

export type DashboardTopProduct = {
  productId: string;
  productName: string;
  quantitySold: number;
  totalAmount: number;
};

export type DashboardLowStock = {
  productId: string;
  productName: string;
  sku: string | null;
  quantity: number;
  minStock: number;
  unit: string;
};

export type DashboardToday = {
  totalSales: number;
  totalProfit: number;
  ticketCount: number;
  cashBalanceExpected: number;
  totalExpenses: number;
  topProducts: DashboardTopProduct[];
  lowStockCount: number;
};

export const dashboardService = {
  today: () => apiClient.get<DashboardToday>('/dashboard/today'),
  summary: (params: { from?: string; to?: string }) => apiClient.get<Omit<DashboardToday, 'topProducts' | 'lowStockCount'>>('/dashboard/summary', { params }),
  topProducts: (params: { from?: string; to?: string }) => apiClient.get<DashboardTopProduct[]>('/dashboard/top-products', { params }),
  lowStock: () => apiClient.get<DashboardLowStock[]>('/dashboard/low-stock'),
};
