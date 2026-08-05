import { FormEvent, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { SearchBox } from '../../components/SearchBox';
import { filterRows } from '../../lib/search';
import { categoriesService } from '../../services/categories.service';
import { StockItem, stockService } from '../../services/stock.service';

type Mode = 'manual-in' | 'manual-out' | 'adjust';

export function StockPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [selected, setSelected] = useState<StockItem | null>(null);
  const [mode, setMode] = useState<Mode>('manual-in');
  const [quantity, setQuantity] = useState('1');
  const [unitCost, setUnitCost] = useState('0');
  const [notes, setNotes] = useState('');

  const categories = useQuery({ queryKey: ['categories'], queryFn: async () => (await categoriesService.getAll()).data });
  const stock = useQuery({ queryKey: ['stock', categoryFilter], queryFn: async () => (await stockService.getAll(categoryFilter)).data });
  const movements = useQuery({
    queryKey: ['stock-movements', selected?.productId],
    queryFn: async () => (await stockService.movements(selected?.productId)).data,
  });

  const mutateStock = useMutation({
    mutationFn: () => {
      if (!selected) throw new Error('PRODUCT_REQUIRED');
      if (mode === 'manual-in') return stockService.manualIn({ productId: selected.productId, quantity: Number(quantity), unitCost: Number(unitCost), notes });
      if (mode === 'manual-out') return stockService.manualOut({ productId: selected.productId, quantity: Number(quantity), unitCost: Number(unitCost), notes });
      return stockService.adjust({ productId: selected.productId, finalQuantity: Number(quantity), notes });
    },
    onSuccess: () => {
      setQuantity('1');
      setNotes('');
      queryClient.invalidateQueries({ queryKey: ['stock'] });
      queryClient.invalidateQueries({ queryKey: ['stock-movements'] });
    },
  });

  const rows = useMemo(
    () => filterRows(stock.data ?? [], search, (item) => [item.name, item.sku, item.barcode, item.categoryName]),
    [stock.data, search],
  );

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    mutateStock.mutate();
  }

  return (
    <>
      <div className="page-heading reference-heading">
        <div><h1>Stock</h1><p className="muted">Quantites par produit, seuils et mouvements.</p></div>
      </div>
      <div className="stats-grid">
        <div className="card kpi-card"><span className="kpi-label">Produits</span><p className="metric">{stock.data?.length ?? 0}</p></div>
        <div className="card kpi-card"><span className="kpi-label">OK</span><p className="metric">{(stock.data ?? []).filter((item) => item.status === 'OK').length}</p></div>
        <div className="card kpi-card"><span className="kpi-label">Faible</span><p className="metric">{(stock.data ?? []).filter((item) => item.status === 'FAIBLE').length}</p></div>
        <div className="card kpi-card"><span className="kpi-label">Rupture</span><p className="metric">{(stock.data ?? []).filter((item) => item.status === 'RUPTURE').length}</p></div>
      </div>
      <div className="card reference-filters admin-filter-row">
        <SearchBox value={search} onChange={setSearch} placeholder="Rechercher produit, SKU, code-barres..." />
        <select className="input" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
          <option value="">Toutes categories</option>
          {(categories.data ?? []).filter((category) => category.isActive).map((category) => <option key={category.categoryId} value={category.categoryId}>{category.name}</option>)}
        </select>
      </div>
      <div className="grid two">
        <div className="card">
          {stock.isLoading ? <p className="loading-state">Chargement du stock...</p> : (
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Produit</th><th>Categorie</th><th>Quantite</th><th>Min</th><th>Statut</th><th></th></tr></thead>
                <tbody>{rows.map((item) => (
                  <tr key={item.productId}>
                    <td><strong>{item.name}</strong><br /><span className="muted">{item.sku || '-'}</span></td>
                    <td>{item.categoryName || '-'}</td>
                    <td>{item.quantity} {item.unit}</td>
                    <td>{item.minStock}</td>
                    <td><StockBadge status={item.status} /></td>
                    <td><button className="ghost-button compact-button" onClick={() => setSelected(item)}>Gerer</button></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </div>
        <div className="card">
          {!selected ? <p className="empty-state">Selectionnez un produit pour gerer son stock.</p> : (
            <>
              <h2>{selected.name}</h2>
              <p className="muted">Stock actuel {selected.quantity} {selected.unit} - minimum {selected.minStock}</p>
              <form className="form-grid" onSubmit={submit}>
                <select className="input" value={mode} onChange={(event) => setMode(event.target.value as Mode)}>
                  <option value="manual-in">Entree manuelle</option>
                  <option value="manual-out">Sortie manuelle</option>
                  <option value="adjust">Ajustement final</option>
                </select>
                <input className="input" type="number" min="0" step="0.001" value={quantity} onChange={(event) => setQuantity(event.target.value)} />
                {mode !== 'adjust' && <input className="input" type="number" min="0" value={unitCost} onChange={(event) => setUnitCost(event.target.value)} placeholder="Cout unitaire" />}
                <input className="input" placeholder="Notes" value={notes} onChange={(event) => setNotes(event.target.value)} />
                <button className="button" disabled={mutateStock.isPending}>Enregistrer mouvement</button>
              </form>
              {mutateStock.isError && <p className="form-error">Mouvement refuse. Verifiez le stock disponible.</p>}
              <h3>Historique mouvements</h3>
              <div className="table-wrap">
                <table className="data-table">
                  <thead><tr><th>Date</th><th>Type</th><th>Quantite</th><th>Note</th></tr></thead>
                  <tbody>{(movements.data ?? []).map((movement) => (
                    <tr key={movement.movementId}>
                      <td>{new Date(movement.createdAt).toLocaleString()}</td>
                      <td>{movement.movementType}</td>
                      <td>{movement.quantity}</td>
                      <td>{movement.notes || '-'}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}

function StockBadge({ status }: { status: StockItem['status'] }) {
  const className = status === 'OK' ? 'badge-success' : status === 'FAIBLE' ? 'badge-warning' : 'badge-danger';
  return <span className={`badge ${className}`}>{status}</span>;
}
