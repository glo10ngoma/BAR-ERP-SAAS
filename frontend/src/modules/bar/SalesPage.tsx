import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { posService, Ticket } from '../../services/pos.service';
import { salesService } from '../../services/sales.service';

export function SalesPage() {
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const sales = useQuery({ queryKey: ['sales'], queryFn: async () => (await salesService.getAll()).data });
  const summary = useQuery({ queryKey: ['sales-summary'], queryFn: async () => (await salesService.dailySummary()).data });

  async function loadTicket(saleId: string) {
    setTicket((await posService.ticket(saleId)).data);
  }

  return (
    <>
      <div className="page-heading reference-heading">
        <div><h1>Ventes</h1><p className="muted">Historique ventes et resume du jour.</p></div>
      </div>
      <div className="stats-grid">
        <div className="card kpi-card"><span className="kpi-label">Ventes jour</span><p className="metric">{summary.data?.salesCount ?? 0}</p></div>
        <div className="card kpi-card"><span className="kpi-label">Total jour</span><p className="metric">{formatMoney(summary.data?.totalAmount ?? 0)}</p></div>
      </div>
      <div className="card">
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>Ticket</th><th>Date</th><th>Vendeur</th><th>Total</th><th>Paiement</th><th>Statut</th><th></th></tr></thead>
            <tbody>{(sales.data ?? []).map((sale) => (
              <tr key={sale.saleId}>
                <td>{sale.saleNumber}</td>
                <td>{sale.validatedAt ? new Date(sale.validatedAt).toLocaleString() : new Date((sale as any).createdAt).toLocaleString()}</td>
                <td>{(sale as any).sellerName || '-'}</td>
                <td>{formatMoney(sale.totalAmount)}</td>
                <td>{sale.paymentMethod || '-'}</td>
                <td><span className="badge badge-muted">{sale.status}</span></td>
                <td>{sale.status === 'VALIDATED' && <button className="ghost-button compact-button" onClick={() => loadTicket(sale.saleId)}>Ticket</button>}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </div>
      {ticket && <section className="card ticket-print"><h2>{ticket.businessName}</h2><p>{ticket.ticketNumber}</p><p>Total {formatMoney(ticket.totalAmount)}</p><button className="button" onClick={() => window.print()}>Imprimer</button></section>}
    </>
  );
}

function formatMoney(value: number) {
  return new Intl.NumberFormat('fr-CD', { maximumFractionDigits: 0 }).format(value);
}
