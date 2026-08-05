import { apiClient } from './apiClient';

export type ProductItem = {
  productId: string;
  tenantId: string;
  categoryId: string | null;
  categoryName: string | null;
  name: string;
  sku: string | null;
  barcode: string | null;
  description: string | null;
  imageUrl: string | null;
  purchasePrice: number;
  salePrice: number;
  marginAmount: number;
  marginRate: number;
  currentStock: number;
  minStock: number;
  unit: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type ProductPayload = {
  categoryId?: string;
  name: string;
  sku?: string;
  barcode?: string;
  description?: string;
  imageUrl?: string;
  purchasePrice?: number;
  salePrice: number;
  minStock?: number;
  unit?: string;
  isActive?: boolean;
};

export const productsService = {
  getAll: (categoryId?: string) => apiClient.get<ProductItem[]>('/products', { params: { categoryId: categoryId || undefined } }),
  create: (payload: ProductPayload) => apiClient.post<ProductItem>('/products', payload),
  update: (productId: string, payload: Partial<ProductPayload>) =>
    apiClient.patch<ProductItem>(`/products/${productId}`, payload),
  remove: (productId: string) => apiClient.delete<ProductItem>(`/products/${productId}`),
};
