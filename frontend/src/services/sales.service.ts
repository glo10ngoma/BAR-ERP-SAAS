import { apiClient } from './apiClient';
import { PosSale } from './pos.service';

export type DailySummary = {
  salesCount: number;
  totalAmount: number;
  paidAmount: number;
};

export const salesService = {
  getAll: () => apiClient.get<PosSale[]>('/sales'),
  getOne: (saleId: string) => apiClient.get<PosSale>(`/sales/${saleId}`),
  dailySummary: () => apiClient.get<DailySummary>('/sales/daily-summary'),
};
