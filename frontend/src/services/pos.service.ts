import { apiClient } from './apiClient';

export type PosProduct = {
  productId: string;
  name: string;
  sku: string | null;
  barcode: string | null;
  categoryId: string | null;
  categoryName: string | null;
  salePrice: number;
  unit: string;
  stockQuantity: number;
};

export type SaleLine = {
  saleItemId: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
};

export type PosSale = {
  saleId: string;
  saleNumber: string;
  status: 'DRAFT' | 'VALIDATED' | 'CANCELLED';
  totalAmount: number;
  paidAmount: number;
  changeAmount: number;
  paymentMethod: string | null;
  validatedAt: string | null;
  items?: SaleLine[];
};

export type Ticket = {
  businessName: string;
  address: string | null;
  phone: string | null;
  ticketNumber: string;
  dateTime: string;
  sellerName: string | null;
  lines: SaleLine[];
  totalAmount: number;
  amountPaid: number;
  changeAmount: number;
  paymentMethod: string;
  receiptFooter: string | null;
};

export const posService = {
  products: (categoryId?: string) => apiClient.get<PosProduct[]>('/pos/products', { params: { categoryId: categoryId || undefined } }),
  createSale: () => apiClient.post<PosSale>('/pos/sales', {}),
  addItem: (saleId: string, payload: { productId: string; quantity: number }) =>
    apiClient.post<PosSale>(`/pos/sales/${saleId}/items`, payload),
  updateItem: (saleId: string, itemId: string, payload: { quantity: number }) =>
    apiClient.patch<PosSale>(`/pos/sales/${saleId}/items/${itemId}`, payload),
  removeItem: (saleId: string, itemId: string) =>
    apiClient.delete<PosSale>(`/pos/sales/${saleId}/items/${itemId}`),
  validate: (saleId: string, payload: { paymentMethod: string; amountPaid: number }) =>
    apiClient.post<PosSale>(`/pos/sales/${saleId}/validate`, payload),
  cancel: (saleId: string) => apiClient.post<PosSale>(`/pos/sales/${saleId}/cancel`),
  ticket: (saleId: string) => apiClient.get<Ticket>(`/pos/sales/${saleId}/ticket`),
};
