import { apiClient } from './apiClient';

export type SalesReportRow = {
  date: string | null;
  ticketNumber: string;
  seller: string | null;
  totalAmount: number;
  paymentMethod: string | null;
  status: string;
};

export type CashReportRow = {
  date: string;
  openingAmount: number;
  salesCashTotal: number;
  expensesTotal: number;
  expectedAmount: number;
  countedAmount: number | null;
  differenceAmount: number | null;
  status: string;
};

export type StockMovementReportRow = {
  createdAt: string;
  productName: string;
  movementType: string;
  quantity: number;
  unitCost: number;
  referenceType: string | null;
  notes: string | null;
  createdByName: string | null;
};

export type MarginReportRow = {
  productName: string;
  quantitySold: number;
  purchasePrice: number;
  salePrice: number;
  marginAmount: number;
  totalMargin: number;
};

const params = (from: string, to: string) => ({ from: from || undefined, to: to || undefined });

export const reportsService = {
  sales: (from: string, to: string) => apiClient.get<SalesReportRow[]>('/reports/sales', { params: params(from, to) }),
  cash: (from: string, to: string) => apiClient.get<CashReportRow[]>('/reports/cash', { params: params(from, to) }),
  stockMovements: (from: string, to: string) => apiClient.get<StockMovementReportRow[]>('/reports/stock-movements', { params: params(from, to) }),
  margins: (from: string, to: string) => apiClient.get<MarginReportRow[]>('/reports/margins', { params: params(from, to) }),
};
