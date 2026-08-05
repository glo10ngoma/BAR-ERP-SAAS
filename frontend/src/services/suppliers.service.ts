import { apiClient } from './apiClient';

export type SupplierItem = {
  supplierId: string;
  tenantId: string;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  contactPerson: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type SupplierPayload = {
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  contactPerson?: string;
  isActive?: boolean;
};

export const suppliersService = {
  getAll: () => apiClient.get<SupplierItem[]>('/suppliers'),
  create: (payload: SupplierPayload) => apiClient.post<SupplierItem>('/suppliers', payload),
  update: (supplierId: string, payload: Partial<SupplierPayload>) =>
    apiClient.patch<SupplierItem>(`/suppliers/${supplierId}`, payload),
  remove: (supplierId: string) => apiClient.delete<SupplierItem>(`/suppliers/${supplierId}`),
};
