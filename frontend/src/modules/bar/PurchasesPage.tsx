import { FormEvent, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { SearchBox } from '../../components/SearchBox';
import { filterRows } from '../../lib/search';
import { ProductItem, productsService } from '../../services/products.service';
import { Purchase, purchasesService } from '../../services/purchases.service';
import { suppliersService } from '../../services/suppliers.service';

export function PurchasesPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [supplierId, setSupplierId] = useState('');
  const [reference, setReference] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [productId, setProductId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unitCost, setUnitCost] = useState('0');

  const purchases = useQuery({ queryKey: ['purchases'], queryFn: async () => (await purchasesService.getAll()).data });
  const selected = useQuery({
    queryKey: ['purchase', selectedId],
    enabled: Boolean(selectedId),
    queryFn: async () => (await purchasesService.getOne(selectedId as string)).data,
  });
  const suppliers = useQuery({ queryKey: ['suppliers'], queryFn: async () => (await suppliersService.getAll()).data });
  const products = useQuery({ queryKey: ['products'], queryFn: async () => (await productsService.getAll()).data });

  const create = useMutation({
    mutationFn: () => purchasesService.create({ supplierId: supplierId || undefined, reference, purchaseDate, notes }),
    onSuccess: (response) => {
      setSelectedId(response.data.purchaseId);
      setReference('');
      setNotes('');
      queryClient.invalidateQueries({ queryKey: ['purchases'] });
    },
  });
  const addItem = useMutation({
    mutationFn: () => purchasesService.addItem(selectedId as string, { productId, quantity: Number(quantity), unitCost: Number(unitCost) }),
    onSuccess: () => {
      setProductId('');
      setQuantity('1');
      setUnitCost('0');
      refresh();
    },
  });
  const removeItem = useMutation({ mutationFn: (itemId: string) => purchasesService.removeItem(selectedId as string, itemId), onSuccess: refresh });
  const validate = useMutation({ mutationFn: (id: string) => purchasesService.validate(id), onSuccess: refresh });
  const cancel = useMutation({ mutationFn: (id: string) => purchasesService.cancel(id), onSuccess: refresh });

  const rows = useMemo(
    () => filterRows(purchases.data ?? [], search, (purchase) => [purchase.reference, purchase.supplierName, purchase.status]),
    [purchases.data, search],
  );

  function refresh() {
    queryClient.invalidateQueries({ queryKey: ['purchases'] });
    queryClient.invalidateQueries({ queryKey: ['purchase', selectedId] });
    queryClient.invalidateQueries({ queryKey: ['stock'] });
    queryClient.invalidateQueries({ queryKey: ['stock-movements'] });
  }

  function submitCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    create.mutate();
  }

  function submitItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    addItem.mutate();
  }

  const current = selected.data;
  const canEdit = current?.status === 'DRAFT';

  return (
    <>
      <div className="page-heading reference-heading">
        <div><h1>Achats</h1><p className="muted">Achats fournisseurs, lignes et validation en stock.</p></div>
      </div>
      <form className="card form-grid" onSubmit={submitCreate}>
        <select className="input" value={supplierId} onChange={(event) => setSupplierId(event.target.value)}>
          <option value="">Fournisseur</option>
          {(suppliers.data ?? []).filter((supplier) => supplier.isActive).map((supplier) => <option key={supplier.supplierId} value={supplier.supplierId}>{supplier.name}</option>)}
        </select>
        <input className="input" placeholder="Reference" value={reference} onChange={(event) => setReference(event.target.value)} />
        <input className="input" type="date" value={purchaseDate} onChange={(event) => setPurchaseDate(event.target.value)} />
        <input className="input" placeholder="Notes" value={notes} onChange={(event) => setNotes(event.target.value)} />
        <button className="button" disabled={create.isPending}>Creer achat DRAFT</button>
      </form>
      <div className="card reference-filters">
        <SearchBox value={search} onChange={setSearch} placeholder="Rechercher achat, fournisseur, statut..." />
      </div>
      <div className="grid two">
        <div className="card">
          {purchases.isLoading ? <p className="loading-state">Chargement des achats...</p> : (
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Reference</th><th>Fournisseur</th><th>Statut</th><th>Total</th><th></th></tr></thead>
                <tbody>{rows.map((purchase) => (
                  <tr key={purchase.purchaseId}>
                    <td>{purchase.reference || '-'}</td>
                    <td>{purchase.supplierName || '-'}</td>
                    <td><StatusBadge status={purchase.status} /></td>
                    <td>{formatMoney(purchase.totalAmount)}</td>
                    <td><button className="ghost-button compact-button" onClick={() => setSelectedId(purchase.purchaseId)}>Detail</button></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </div>
        <div className="card">
          {!current ? <p className="empty-state">Selectionnez un achat.</p> : (
            <>
              <h2>{current.reference || 'Achat sans reference'}</h2>
              <p className="muted">{current.supplierName || 'Sans fournisseur'} - <StatusBadge status={current.status} /> - Total {formatMoney(current.totalAmount)}</p>
              {canEdit && (
                <form className="form-grid" onSubmit={submitItem}>
                  <select className="input" value={productId} onChange={(event) => {
                    setProductId(event.target.value);
                    const product = (products.data ?? []).find((item: ProductItem) => item.productId === event.target.value);
                    if (product) setUnitCost(String(product.purchasePrice));
                  }} required>
                    <option value="">Produit</option>
                    {(products.data ?? []).filter((product) => product.isActive).map((product) => <option key={product.productId} value={product.productId}>{product.name}</option>)}
                  </select>
                  <input className="input" type="number" min="0.001" step="0.001" value={quantity} onChange={(event) => setQuantity(event.target.value)} />
                  <input className="input" type="number" min="0" value={unitCost} onChange={(event) => setUnitCost(event.target.value)} />
                  <button className="button" disabled={addItem.isPending}>Ajouter ligne</button>
                </form>
              )}
              <div className="table-wrap">
                <table className="data-table">
                  <thead><tr><th>Produit</th><th>Quantite</th><th>Cout</th><th>Total</th><th></th></tr></thead>
                  <tbody>{(current.items ?? []).map((item) => (
                    <tr key={item.purchaseItemId}>
                      <td>{item.productName}</td>
                      <td>{item.quantity}</td>
                      <td>{formatMoney(item.unitCost)}</td>
                      <td>{formatMoney(item.totalCost)}</td>
                      <td>{canEdit && <button className="ghost-button compact-button" onClick={() => removeItem.mutate(item.purchaseItemId)}>Retirer</button>}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
              {canEdit && (
                <div className="reference-actions">
                  <button className="button compact-button" onClick={() => validate.mutate(current.purchaseId)}>Valider achat</button>
                  <button className="ghost-button compact-button" onClick={() => cancel.mutate(current.purchaseId)}>Annuler</button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}

function StatusBadge({ status }: { status: Purchase['status'] }) {
  const className = status === 'VALIDATED' ? 'badge-success' : status === 'CANCELLED' ? 'badge-danger' : 'badge-warning';
  return <span className={`badge ${className}`}>{status}</span>;
}

function formatMoney(value: number) {
  return new Intl.NumberFormat('fr-CD', { maximumFractionDigits: 0 }).format(value);
}
