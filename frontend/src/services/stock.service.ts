import { apiClient } from './apiClient';

export type StockItem = {
  productId: string;
  name: string;
  sku: string | null;
  barcode: string | null;
  categoryId: string | null;
  categoryName: string | null;
  quantity: number;
  minStock: number;
  unit: string;
  status: 'OK' | 'FAIBLE' | 'RUPTURE';
  updatedAt: string | null;
};

export type StockMovement = {
  movementId: string;
  productId: string;
  productName: string;
  movementType: string;
  quantity: number;
  unitCost: number;
  referenceType: string | null;
  notes: string | null;
  createdAt: string;
};

export const stockService = {
  getAll: (categoryId?: string) => apiClient.get<StockItem[]>('/stock', { params: { categoryId: categoryId || undefined } }),
  getLow: () => apiClient.get<StockItem[]>('/stock/low'),
  movements: (productId?: string) => apiClient.get<StockMovement[]>('/stock/movements', { params: { productId: productId || undefined } }),
  manualIn: (payload: { productId: string; quantity: number; unitCost?: number; notes?: string }) =>
    apiClient.post<StockItem[]>('/stock/manual-in', payload),
  manualOut: (payload: { productId: string; quantity: number; unitCost?: number; notes?: string }) =>
    apiClient.post<StockItem[]>('/stock/manual-out', payload),
  adjust: (payload: { productId: string; finalQuantity: number; notes?: string }) =>
    apiClient.post<StockItem[]>('/stock/adjust', payload),
};
