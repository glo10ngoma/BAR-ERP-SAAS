import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { reportsService } from '../../services/reports.service';

const today = new Date().toISOString().slice(0, 10);

export function ReportsPage() {
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);

  const sales = useQuery({ queryKey: ['report-sales', from, to], queryFn: async () => (await reportsService.sales(from, to)).data });
  const cash = useQuery({ queryKey: ['report-cash', from, to], queryFn: async () => (await reportsService.cash(from, to)).data });
  const stock = useQuery({ queryKey: ['report-stock', from, to], queryFn: async () => (await reportsService.stockMovements(from, to)).data });
  const margins = useQuery({ queryKey: ['report-margins', from, to], queryFn: async () => (await reportsService.margins(from, to)).data });

  return (
    <>
      <div className="page-heading reference-heading">
        <div>
          <h1>Rapports</h1>
          <p className="muted">Ventes, caisse, stock et marges.</p>
        </div>
        <button className="button compact-button" onClick={() => window.print()}>Imprimer</button>
      </div>

      <section className="card report-filters">
        <label>Debut<input className="input" type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></label>
        <label>Fin<input className="input" type="date" value={to} onChange={(event) => setTo(event.target.value)} /></label>
      </section>

      <section className="card">
        <h2>Ventes</h2>
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>Date</th><th>Ticket</th><th>Vendeur</th><th>Total</th><th>Paiement</th><th>Statut</th></tr></thead>
            <tbody>{(sales.data ?? []).map((row) => (
              <tr key={row.ticketNumber}>
                <td>{row.date || '-'}</td><td>{row.ticketNumber}</td><td>{row.seller || '-'}</td>
                <td>{formatMoney(row.totalAmount)}</td><td>{row.paymentMethod || '-'}</td><td>{row.status}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <h2>Caisse</h2>
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>Date</th><th>Ouverture</th><th>Ventes cash</th><th>Depenses</th><th>Attendu</th><th>Compte</th><th>Ecart</th><th>Statut</th></tr></thead>
            <tbody>{(cash.data ?? []).map((row, index) => (
              <tr key={`${row.date}-${index}`}>
                <td>{row.date}</td><td>{formatMoney(row.openingAmount)}</td><td>{formatMoney(row.salesCashTotal)}</td>
                <td>{formatMoney(row.expensesTotal)}</td><td>{formatMoney(row.expectedAmount)}</td>
                <td>{formatMoney(row.countedAmount ?? 0)}</td><td>{formatMoney(row.differenceAmount ?? 0)}</td><td>{row.status}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <h2>Stock</h2>
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>Date</th><th>Produit</th><th>Type</th><th>Qte</th><th>Cout</th><th>Reference</th><th>Utilisateur</th></tr></thead>
            <tbody>{(stock.data ?? []).map((row, index) => (
              <tr key={`${row.createdAt}-${index}`}>
                <td>{new Date(row.createdAt).toLocaleString()}</td><td>{row.productName}</td><td>{row.movementType}</td>
                <td>{row.quantity}</td><td>{formatMoney(row.unitCost)}</td><td>{row.referenceType || '-'}</td><td>{row.createdByName || '-'}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <h2>Marges</h2>
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>Produit</th><th>Qte vendue</th><th>Achat</th><th>Vente</th><th>Marge unite</th><th>Marge totale</th></tr></thead>
            <tbody>{(margins.data ?? []).map((row, index) => (
              <tr key={`${row.productName}-${index}`}>
                <td>{row.productName}</td><td>{row.quantitySold}</td><td>{formatMoney(row.purchasePrice)}</td>
                <td>{formatMoney(row.salePrice)}</td><td>{formatMoney(row.marginAmount)}</td><td>{formatMoney(row.totalMargin)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </section>
    </>
  );
}

function formatMoney(value: number) {
  return new Intl.NumberFormat('fr-CD', { maximumFractionDigits: 0 }).format(value);
}
