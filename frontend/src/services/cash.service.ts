import { apiClient } from './apiClient';

export type CashSession = {
  cashSessionId: string;
  siteId: string;
  openedBy: string;
  openedByName: string | null;
  closedBy: string | null;
  closedByName: string | null;
  openingAmount: number;
  closingAmount: number | null;
  expectedAmount: number | null;
  differenceAmount: number | null;
  status: 'OPEN' | 'CLOSED';
  notes: string | null;
  openedAt: string;
  closedAt: string | null;
};

export type CashMovement = {
  cashMovementId: string;
  cashSessionId: string | null;
  saleId: string | null;
  saleNumber: string | null;
  movementType: string;
  amount: number;
  reason: string | null;
  category: string | null;
  createdByName: string | null;
  createdAt: string;
};

export const cashService = {
  currentSession: () => apiClient.get<CashSession | null>('/cash/current-session'),
  open: (payload: { openingAmount: number; notes?: string }) => apiClient.post<CashSession>('/cash/open', payload),
  close: (payload: { countedAmount: number; notes?: string }) => apiClient.post<CashSession>('/cash/close', payload),
  sessions: () => apiClient.get<CashSession[]>('/cash/sessions'),
  movements: () => apiClient.get<CashMovement[]>('/cash/movements'),
  expense: (payload: { amount: number; reason: string; category?: string }) => apiClient.post<CashMovement>('/cash/expense', payload),
};
