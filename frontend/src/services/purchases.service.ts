import { apiClient } from './apiClient';

export type PurchaseItem = {
  purchaseItemId: string;
  productId: string;
  productName: string;
  quantity: number;
  unitCost: number;
  totalCost: number;
};

export type Purchase = {
  purchaseId: string;
  supplierId: string | null;
  supplierName: string | null;
  reference: string | null;
  status: 'DRAFT' | 'VALIDATED' | 'CANCELLED';
  purchaseDate: string | null;
  totalAmount: number;
  notes: string | null;
  itemsCount?: number;
  items?: PurchaseItem[];
  createdAt: string;
  validatedAt: string | null;
};

export const purchasesService = {
  getAll: () => apiClient.get<Purchase[]>('/purchases'),
  getOne: (purchaseId: string) => apiClient.get<Purchase>(`/purchases/${purchaseId}`),
  create: (payload: { supplierId?: string; reference?: string; purchaseDate?: string; notes?: string }) =>
    apiClient.post<Purchase>('/purchases', payload),
  update: (purchaseId: string, payload: { supplierId?: string; reference?: string; purchaseDate?: string; notes?: string }) =>
    apiClient.patch<Purchase>(`/purchases/${purchaseId}`, payload),
  addItem: (purchaseId: string, payload: { productId: string; quantity: number; unitCost: number }) =>
    apiClient.post<Purchase>(`/purchases/${purchaseId}/items`, payload),
  removeItem: (purchaseId: string, itemId: string) =>
    apiClient.delete<Purchase>(`/purchases/${purchaseId}/items/${itemId}`),
  validate: (purchaseId: string) => apiClient.post<Purchase>(`/purchases/${purchaseId}/validate`),
  cancel: (purchaseId: string) => apiClient.post<Purchase>(`/purchases/${purchaseId}/cancel`),
};
