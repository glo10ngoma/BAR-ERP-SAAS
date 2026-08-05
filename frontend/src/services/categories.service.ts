import { apiClient } from './apiClient';

export type CategoryItem = {
  categoryId: string;
  tenantId: string;
  name: string;
  description: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type CategoryPayload = {
  name: string;
  description?: string;
  isActive?: boolean;
};

export const categoriesService = {
  getAll: () => apiClient.get<CategoryItem[]>('/categories'),
  create: (payload: CategoryPayload) => apiClient.post<CategoryItem>('/categories', payload),
  update: (categoryId: string, payload: Partial<CategoryPayload>) =>
    apiClient.patch<CategoryItem>(`/categories/${categoryId}`, payload),
  remove: (categoryId: string) => apiClient.delete<CategoryItem>(`/categories/${categoryId}`),
};
