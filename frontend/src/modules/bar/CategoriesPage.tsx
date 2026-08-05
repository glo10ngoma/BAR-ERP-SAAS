import { FormEvent, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Modal } from '../../components/Modal';
import { SearchBox } from '../../components/SearchBox';
import { filterRows } from '../../lib/search';
import { categoriesService, CategoryItem } from '../../services/categories.service';

export function CategoriesPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<CategoryItem | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const categories = useQuery({ queryKey: ['categories'], queryFn: async () => (await categoriesService.getAll()).data });

  const save = useMutation({
    mutationFn: () => editing
      ? categoriesService.update(editing.categoryId, { name, description })
      : categoriesService.create({ name, description }),
    onSuccess: () => {
      closeModal();
      queryClient.invalidateQueries({ queryKey: ['categories'] });
    },
  });
  const disable = useMutation({
    mutationFn: (categoryId: string) => categoriesService.remove(categoryId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['categories'] }),
  });

  const rows = useMemo(
    () => filterRows(categories.data ?? [], search, (category) => [category.name, category.description]),
    [categories.data, search],
  );

  function openCreate() {
    setEditing(null);
    setName('');
    setDescription('');
    setModalOpen(true);
  }

  function openEdit(category: CategoryItem) {
    setEditing(category);
    setName(category.name);
    setDescription(category.description ?? '');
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

  return (
    <>
      <div className="page-heading reference-heading">
        <div>
          <h1>Categories</h1>
          <p className="muted">Familles de produits utilisees par le POS et le stock.</p>
        </div>
        <button className="button compact-button" onClick={openCreate}>Nouvelle categorie</button>
      </div>
      <div className="stats-grid">
        <div className="card kpi-card"><span className="kpi-label">Total</span><p className="metric">{categories.data?.length ?? 0}</p></div>
        <div className="card kpi-card"><span className="kpi-label">Actives</span><p className="metric">{(categories.data ?? []).filter((item) => item.isActive).length}</p></div>
        <div className="card kpi-card"><span className="kpi-label">Inactives</span><p className="metric">{(categories.data ?? []).filter((item) => !item.isActive).length}</p></div>
      </div>
      <div className="card reference-filters">
        <SearchBox value={search} onChange={setSearch} placeholder="Rechercher une categorie..." />
      </div>
      <div className="card">
        {categories.isLoading ? <p className="loading-state">Chargement des categories...</p> : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Nom</th><th>Description</th><th>Etat</th><th>Actions</th></tr></thead>
              <tbody>{rows.map((category) => (
                <tr key={category.categoryId}>
                  <td>{category.name}</td>
                  <td>{category.description || '-'}</td>
                  <td><span className={`badge ${category.isActive ? 'badge-success' : 'badge-muted'}`}>{category.isActive ? 'Actif' : 'Inactif'}</span></td>
                  <td className="reference-actions">
                    <button className="ghost-button compact-button" onClick={() => openEdit(category)}>Modifier</button>
                    {category.isActive && <button className="ghost-button compact-button" onClick={() => disable.mutate(category.categoryId)}>Desactiver</button>}
                  </td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </div>
      <Modal title={editing ? 'Modifier categorie' : 'Nouvelle categorie'} open={modalOpen} onClose={closeModal}>
        <form className="form-grid" onSubmit={submit}>
          <input className="input" placeholder="Nom" value={name} onChange={(event) => setName(event.target.value)} required />
          <input className="input" placeholder="Description" value={description} onChange={(event) => setDescription(event.target.value)} />
          <button className="button" disabled={save.isPending}>{save.isPending ? 'Enregistrement...' : 'Enregistrer'}</button>
        </form>
      </Modal>
    </>
  );
}
