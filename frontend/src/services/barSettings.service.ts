import { apiClient } from './apiClient';

export type BarSettings = {
  settingId: string;
  tenantId: string;
  siteId: string | null;
  businessName: string;
  address: string | null;
  phone: string | null;
  currency: string;
  receiptFooter: string | null;
  taxEnabled: boolean;
  taxRate: number;
  logoUrl: string | null;
  createdAt: string;
  updatedAt: string;
};

export type BarSettingsPayload = {
  businessName?: string;
  address?: string;
  phone?: string;
  currency?: string;
  receiptFooter?: string;
  taxEnabled?: boolean;
  taxRate?: number;
  logoUrl?: string;
};

export const barSettingsService = {
  get: () => apiClient.get<BarSettings>('/settings'),
  update: (payload: BarSettingsPayload) => apiClient.patch<BarSettings>('/settings', payload),
};
