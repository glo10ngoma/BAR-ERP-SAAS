import { FormEvent, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Modal } from '../../components/Modal';
import { SearchBox } from '../../components/SearchBox';
import { filterRows } from '../../lib/search';
import { SupplierItem, suppliersService } from '../../services/suppliers.service';

export function SuppliersPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<SupplierItem | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const suppliers = useQuery({ queryKey: ['suppliers'], queryFn: async () => (await suppliersService.getAll()).data });

  const save = useMutation({
    mutationFn: () => {
      const payload = { name, phone, email, address, contactPerson };
      return editing ? suppliersService.update(editing.supplierId, payload) : suppliersService.create(payload);
    },
    onSuccess: () => {
      closeModal();
      queryClient.invalidateQueries({ queryKey: ['suppliers'] });
    },
  });
  const disable = useMutation({
    mutationFn: (supplierId: string) => suppliersService.remove(supplierId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['suppliers'] }),
  });

  const rows = useMemo(
    () => filterRows(suppliers.data ?? [], search, (supplier) => [supplier.name, supplier.phone, supplier.email, supplier.contactPerson]),
    [suppliers.data, search],
  );

  function openCreate() {
    setEditing(null);
    setName('');
    setPhone('');
    setEmail('');
    setAddress('');
    setContactPerson('');
    setModalOpen(true);
  }

  function openEdit(supplier: SupplierItem) {
    setEditing(supplier);
    setName(supplier.name);
    setPhone(supplier.phone ?? '');
    setEmail(supplier.email ?? '');
    setAddress(supplier.address ?? '');
    setContactPerson(supplier.contactPerson ?? '');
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
        <div><h1>Fournisseurs</h1><p className="muted">Contacts fournisseurs pour les achats du bar.</p></div>
        <button className="button compact-button" onClick={openCreate}>Nouveau fournisseur</button>
      </div>
      <div className="card reference-filters">
        <SearchBox value={search} onChange={setSearch} placeholder="Rechercher fournisseur, telephone, email..." />
      </div>
      <div className="card">
        {suppliers.isLoading ? <p className="loading-state">Chargement des fournisseurs...</p> : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Nom</th><th>Contact</th><th>Email</th><th>Adresse</th><th>Etat</th><th>Actions</th></tr></thead>
              <tbody>{rows.map((supplier) => (
                <tr key={supplier.supplierId}>
                  <td>{supplier.name}</td>
                  <td>{supplier.contactPerson || supplier.phone || '-'}</td>
                  <td>{supplier.email || '-'}</td>
                  <td>{supplier.address || '-'}</td>
                  <td><span className={`badge ${supplier.isActive ? 'badge-success' : 'badge-muted'}`}>{supplier.isActive ? 'Actif' : 'Inactif'}</span></td>
                  <td className="reference-actions">
                    <button className="ghost-button compact-button" onClick={() => openEdit(supplier)}>Modifier</button>
                    {supplier.isActive && <button className="ghost-button compact-button" onClick={() => disable.mutate(supplier.supplierId)}>Desactiver</button>}
                  </td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </div>
      <Modal title={editing ? 'Modifier fournisseur' : 'Nouveau fournisseur'} open={modalOpen} onClose={closeModal}>
        <form className="form-grid" onSubmit={submit}>
          <input className="input" placeholder="Nom" value={name} onChange={(event) => setName(event.target.value)} required />
          <input className="input" placeholder="Telephone" value={phone} onChange={(event) => setPhone(event.target.value)} />
          <input className="input" placeholder="Email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
          <input className="input" placeholder="Adresse" value={address} onChange={(event) => setAddress(event.target.value)} />
          <input className="input" placeholder="Personne contact" value={contactPerson} onChange={(event) => setContactPerson(event.target.value)} />
          <button className="button" disabled={save.isPending}>{save.isPending ? 'Enregistrement...' : 'Enregistrer'}</button>
        </form>
      </Modal>
    </>
  );
}
