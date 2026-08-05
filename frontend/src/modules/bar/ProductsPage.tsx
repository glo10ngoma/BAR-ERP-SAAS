import { FormEvent, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Modal } from '../../components/Modal';
import { SearchBox } from '../../components/SearchBox';
import { filterRows } from '../../lib/search';
import { categoriesService } from '../../services/categories.service';
import { ProductItem, productsService } from '../../services/products.service';

export function ProductsPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [editing, setEditing] = useState<ProductItem | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [categoryId, setCategoryId] = useState('');
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [barcode, setBarcode] = useState('');
  const [description, setDescription] = useState('');
  const [purchasePrice, setPurchasePrice] = useState('0');
  const [salePrice, setSalePrice] = useState('0');
  const [minStock, setMinStock] = useState('0');
  const [unit, setUnit] = useState('bottle');

  const categories = useQuery({ queryKey: ['categories'], queryFn: async () => (await categoriesService.getAll()).data });
  const products = useQuery({
    queryKey: ['products', categoryFilter],
    queryFn: async () => (await productsService.getAll(categoryFilter)).data,
  });

  const save = useMutation({
    mutationFn: () => {
      const payload = {
        categoryId: categoryId || undefined,
        name,
        sku,
        barcode,
        description,
        purchasePrice: Number(purchasePrice || 0),
        salePrice: Number(salePrice || 0),
        minStock: Number(minStock || 0),
        unit,
      };
      return editing ? productsService.update(editing.productId, payload) : productsService.create(payload);
    },
    onSuccess: () => {
      closeModal();
      queryClient.invalidateQueries({ queryKey: ['products'] });
    },
  });
  const disable = useMutation({
    mutationFn: (productId: string) => productsService.remove(productId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['products'] }),
  });

  const rows = useMemo(
    () => filterRows(products.data ?? [], search, (product) => [product.name, product.sku, product.barcode, product.categoryName]),
    [products.data, search],
  );

  function openCreate() {
    setEditing(null);
    setCategoryId(categoryFilter);
    setName('');
    setSku('');
    setBarcode('');
    setDescription('');
    setPurchasePrice('0');
    setSalePrice('0');
    setMinStock('0');
    setUnit('bottle');
    setModalOpen(true);
  }

  function openEdit(product: ProductItem) {
    setEditing(product);
    setCategoryId(product.categoryId ?? '');
    setName(product.name);
    setSku(product.sku ?? '');
    setBarcode(product.barcode ?? '');
    setDescription(product.description ?? '');
    setPurchasePrice(String(product.purchasePrice));
    setSalePrice(String(product.salePrice));
    setMinStock(String(product.minStock));
    setUnit(product.unit);
    setModalOpen(true);
  }

  function closeModal() {
    setModalOpen(false);
    setEditing(null);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    save.mutate();
  }

  const activeCategories = (categories.data ?? []).filter((category) => category.isActive);

  return (
    <>
      <div className="page-heading reference-heading">
        <div><h1>Produits</h1><p className="muted">Boissons, snacks, prix et seuils de stock.</p></div>
        <button className="button compact-button" onClick={openCreate}>Nouveau produit</button>
      </div>
      <div className="stats-grid">
        <div className="card kpi-card"><span className="kpi-label">Produits</span><p className="metric">{products.data?.length ?? 0}</p></div>
        <div className="card kpi-card"><span className="kpi-label">Actifs</span><p className="metric">{(products.data ?? []).filter((item) => item.isActive).length}</p></div>
        <div className="card kpi-card"><span className="kpi-label">Stock bas</span><p className="metric">{(products.data ?? []).filter((item) => item.currentStock <= item.minStock).length}</p></div>
      </div>
      <div className="card reference-filters admin-filter-row">
        <SearchBox value={search} onChange={setSearch} placeholder="Nom, SKU, code-barres..." />
        <select className="input" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
          <option value="">Toutes categories</option>
          {activeCategories.map((category) => <option key={category.categoryId} value={category.categoryId}>{category.name}</option>)}
        </select>
      </div>
      <div className="card">
        {products.isLoading ? <p className="loading-state">Chargement des produits...</p> : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Produit</th><th>Categorie</th><th>SKU</th><th>Prix achat</th><th>Prix vente</th><th>Marge</th><th>Stock</th><th>Etat</th><th>Actions</th></tr></thead>
              <tbody>{rows.map((product) => (
                <tr key={product.productId}>
                  <td><strong>{product.name}</strong><br /><span className="muted">{product.barcode || '-'}</span></td>
                  <td>{product.categoryName || '-'}</td>
                  <td>{product.sku || '-'}</td>
                  <td>{formatMoney(product.purchasePrice)}</td>
                  <td>{formatMoney(product.salePrice)}</td>
                  <td>{formatMoney(product.marginAmount)} <span className="muted">({product.marginRate.toFixed(1)}%)</span></td>
                  <td>{product.currentStock} / min {product.minStock}</td>
                  <td><span className={`badge ${product.isActive ? 'badge-success' : 'badge-muted'}`}>{product.isActive ? 'Actif' : 'Inactif'}</span></td>
                  <td className="reference-actions">
                    <button className="ghost-button compact-button" onClick={() => openEdit(product)}>Modifier</button>
                    {product.isActive && <button className="ghost-button compact-button" onClick={() => disable.mutate(product.productId)}>Desactiver</button>}
                  </td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </div>
      <Modal title={editing ? 'Modifier produit' : 'Nouveau produit'} open={modalOpen} onClose={closeModal}>
        <form className="form-grid" onSubmit={submit}>
          <select className="input" value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
            <option value="">Categorie</option>
            {activeCategories.map((category) => <option key={category.categoryId} value={category.categoryId}>{category.name}</option>)}
          </select>
          <input className="input" placeholder="Nom" value={name} onChange={(event) => setName(event.target.value)} required />
          <input className="input" placeholder="SKU" value={sku} onChange={(event) => setSku(event.target.value)} />
          <input className="input" placeholder="Code-barres" value={barcode} onChange={(event) => setBarcode(event.target.value)} />
          <input className="input" placeholder="Description" value={description} onChange={(event) => setDescription(event.target.value)} />
          <input className="input" placeholder="Prix achat" type="number" min="0" value={purchasePrice} onChange={(event) => setPurchasePrice(event.target.value)} />
          <input className="input" placeholder="Prix vente" type="number" min="0" value={salePrice} onChange={(event) => setSalePrice(event.target.value)} required />
          <input className="input" placeholder="Stock minimum" type="number" min="0" value={minStock} onChange={(event) => setMinStock(event.target.value)} />
          <input className="input" placeholder="Unite" value={unit} onChange={(event) => setUnit(event.target.value)} />
          <button className="button" disabled={save.isPending}>{save.isPending ? 'Enregistrement...' : 'Enregistrer'}</button>
        </form>
      </Modal>
    </>
  );
}

function formatMoney(value: number) {
  return new Intl.NumberFormat('fr-CD', { maximumFractionDigits: 0 }).format(value);
}
