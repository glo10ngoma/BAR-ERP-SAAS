import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../../auth/AuthContext';
import { dashboardService } from '../../services/dashboard.service';

export function DashboardPage() {
  const { currentUser: user } = useAuth();
  const today = useQuery({ queryKey: ['dashboard-today'], queryFn: async () => (await dashboardService.today()).data });
  const lowStock = useQuery({ queryKey: ['dashboard-low-stock'], queryFn: async () => (await dashboardService.lowStock()).data });

  return (
    <>
      <div className="page-heading reference-heading">
        <div>
          <h1>Dashboard</h1>
          <p className="muted">{user?.fullName || 'Utilisateur'} - vue patron du jour.</p>
        </div>
      </div>

      <div className="stats-grid">
        <Kpi label="Ventes du jour" value={formatMoney(today.data?.totalSales ?? 0)} />
        <Kpi label="Profit du jour" value={formatMoney(today.data?.totalProfit ?? 0)} />
        <Kpi label="Tickets" value={String(today.data?.ticketCount ?? 0)} />
        <Kpi label="Caisse attendue" value={formatMoney(today.data?.cashBalanceExpected ?? 0)} />
        <Kpi label="Depenses" value={formatMoney(today.data?.totalExpenses ?? 0)} />
        <Kpi label="Stock faible" value={String(today.data?.lowStockCount ?? 0)} />
      </div>

      <div className="grid two">
        <section className="card">
          <h2>Top produits</h2>
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Produit</th><th>Qte</th><th>Total</th></tr></thead>
              <tbody>{(today.data?.topProducts ?? []).map((product) => (
                <tr key={product.productId}>
                  <td>{product.productName}</td>
                  <td>{product.quantitySold}</td>
                  <td>{formatMoney(product.totalAmount)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          {!today.data?.topProducts?.length && <p className="empty-state">Aucune vente validee aujourd hui.</p>}
        </section>

        <section className="card">
          <h2>Alertes stock faible</h2>
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Produit</th><th>Stock</th><th>Minimum</th></tr></thead>
              <tbody>{(lowStock.data ?? []).map((item) => (
                <tr key={item.productId}>
                  <td>{item.productName}</td>
                  <td>{item.quantity} {item.unit}</td>
                  <td>{item.minStock}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          {!lowStock.data?.length && <p className="empty-state">Aucune alerte stock faible.</p>}
        </section>
      </div>
    </>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return <div className="card kpi-card"><span className="kpi-label">{label}</span><p className="metric">{value}</p></div>;
}

function formatMoney(value: number) {
  return new Intl.NumberFormat('fr-CD', { maximumFractionDigits: 0 }).format(value);
}
