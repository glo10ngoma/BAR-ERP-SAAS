import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { SearchBox } from '../../components/SearchBox';
import { apiErrorMessage } from '../../services/apiError';
import { cashService } from '../../services/cash.service';
import { categoriesService } from '../../services/categories.service';
import { posService, PosProduct, PosSale, Ticket } from '../../services/pos.service';

export function PosPage() {
  const queryClient = useQueryClient();
  const [categoryId, setCategoryId] = useState('');
  const [search, setSearch] = useState('');
  const [sale, setSale] = useState<PosSale | null>(null);
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [amountPaid, setAmountPaid] = useState('0');
  const [ticket, setTicket] = useState<Ticket | null>(null);

  const categories = useQuery({ queryKey: ['categories'], queryFn: async () => (await categoriesService.getAll()).data });
  const cashSession = useQuery({ queryKey: ['cash-current-session'], queryFn: async () => (await cashService.currentSession()).data });
  const products = useQuery({ queryKey: ['pos-products', categoryId], queryFn: async () => (await posService.products(categoryId)).data });

  const visibleProducts = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (products.data ?? []).filter((product) => !term || [product.name, product.sku, product.barcode].some((value) => String(value ?? '').toLowerCase().includes(term)));
  }, [products.data, search]);

  const addProduct = useMutation({
    mutationFn: async (product: PosProduct) => {
      const current = sale ?? (await posService.createSale()).data;
      const existing = current.items?.find((item) => item.productId === product.productId);
      if (existing) {
        return (await posService.updateItem(current.saleId, existing.saleItemId, { quantity: existing.quantity + 1 })).data;
      }
      return (await posService.addItem(current.saleId, { productId: product.productId, quantity: 1 })).data;
    },
    onSuccess: (data) => setSale(data),
  });
  const updateQuantity = useMutation({
    mutationFn: ({ itemId, quantity }: { itemId: string; quantity: number }) => {
      if (quantity <= 0) return posService.removeItem(sale?.saleId as string, itemId);
      return posService.updateItem(sale?.saleId as string, itemId, { quantity });
    },
    onSuccess: (response) => setSale(response.data),
  });
  const removeItem = useMutation({
    mutationFn: (itemId: string) => posService.removeItem(sale?.saleId as string, itemId),
    onSuccess: (response) => setSale(response.data),
  });
  const validate = useMutation({
    mutationFn: async () => {
      const validated = (await posService.validate(sale?.saleId as string, { paymentMethod, amountPaid: Number(amountPaid) })).data;
      const ticketResponse = await posService.ticket(validated.saleId);
      return { sale: validated, ticket: ticketResponse.data };
    },
    onSuccess: ({ sale: validated, ticket: nextTicket }) => {
      setSale(validated);
      setTicket(nextTicket);
      queryClient.invalidateQueries({ queryKey: ['pos-products'] });
      queryClient.invalidateQueries({ queryKey: ['stock'] });
      queryClient.invalidateQueries({ queryKey: ['sales'] });
      queryClient.invalidateQueries({ queryKey: ['cash-current-session'] });
      queryClient.invalidateQueries({ queryKey: ['cash-movements'] });
    },
  });

  const total = sale?.totalAmount ?? 0;
  const change = Math.max(Number(amountPaid || 0) - total, 0);

  function printTicket() {
    window.print();
  }

  function newSale() {
    setSale(null);
    setTicket(null);
    setAmountPaid('0');
  }

  return (
    <>
      <div className="page-heading reference-heading">
        <div><h1>POS</h1><p className="muted">Vente comptoir rapide avec sortie stock transactionnelle.</p></div>
        <button className="ghost-button compact-button" onClick={newSale}>Nouvelle vente</button>
      </div>
      <div className={`session-banner ${cashSession.data ? 'session-open' : 'session-closed'}`}>
        <strong>Caisse {cashSession.data ? 'ouverte' : 'fermee'}</strong>
        <span>{cashSession.data ? `Fond initial ${formatMoney(cashSession.data.openingAmount)}` : 'Ouvrez la caisse avant de valider une vente.'}</span>
      </div>
      <div className="pos-layout">
        <section className="card">
          <div className="pos-toolbar">
            <select className="input" value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
              <option value="">Toutes categories</option>
              {(categories.data ?? []).filter((category) => category.isActive).map((category) => <option key={category.categoryId} value={category.categoryId}>{category.name}</option>)}
            </select>
            <SearchBox value={search} onChange={setSearch} placeholder="Produit, SKU, code-barres..." />
          </div>
          <div className="product-grid">
            {visibleProducts.map((product) => (
              <button className="product-tile" key={product.productId} disabled={product.stockQuantity <= 0 || sale?.status === 'VALIDATED'} onClick={() => addProduct.mutate(product)}>
                <strong>{product.name}</strong>
                <span>{formatMoney(product.salePrice)}</span>
                <small>Stock {product.stockQuantity}</small>
              </button>
            ))}
          </div>
        </section>
        <section className="card">
          <h2>Panier</h2>
          {!sale?.items?.length ? <p className="empty-state">Aucun produit.</p> : (
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Produit</th><th>Qte</th><th>Prix</th><th>Total</th><th></th></tr></thead>
                <tbody>{sale.items.map((item) => (
                  <tr key={item.saleItemId}>
                    <td>{item.productName}</td>
                    <td>
                      <div className="quantity-control">
                        <button className="icon-button" disabled={sale.status !== 'DRAFT' || updateQuantity.isPending} onClick={() => updateQuantity.mutate({ itemId: item.saleItemId, quantity: item.quantity - 1 })}>-</button>
                        <input className="input quantity-input" type="number" min="0.001" step="1" value={item.quantity} disabled={sale.status !== 'DRAFT'} onChange={(event) => updateQuantity.mutate({ itemId: item.saleItemId, quantity: Number(event.target.value || 0) })} />
                        <button className="icon-button" disabled={sale.status !== 'DRAFT' || updateQuantity.isPending} onClick={() => updateQuantity.mutate({ itemId: item.saleItemId, quantity: item.quantity + 1 })}>+</button>
                      </div>
                    </td>
                    <td>{formatMoney(item.unitPrice)}</td>
                    <td>{formatMoney(item.lineTotal)}</td>
                    <td>{sale.status === 'DRAFT' && <button className="ghost-button compact-button" onClick={() => removeItem.mutate(item.saleItemId)}>X</button>}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
          <div className="pos-total">
            <span>Total</span>
            <strong>{formatMoney(total)}</strong>
          </div>
          <div className="form-grid">
            <select className="input" value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}>
              <option value="CASH">Cash</option>
              <option value="MOBILE_MONEY">Mobile money</option>
              <option value="CARD">Carte</option>
              <option value="OTHER">Autre</option>
            </select>
            <input className="input" type="number" min="0" value={amountPaid} onChange={(event) => setAmountPaid(event.target.value)} placeholder="Montant recu" />
          </div>
          <p className="muted">Monnaie: {formatMoney(change)}</p>
          {validate.isError && <p className="form-error">{apiErrorMessage(validate.error)}</p>}
          {!cashSession.data && <p className="form-error">Caisse fermee: validation vente bloquee.</p>}
          <button className="button" disabled={!cashSession.data || !sale?.items?.length || sale.status !== 'DRAFT' || validate.isPending} onClick={() => validate.mutate()}>
            Valider vente
          </button>
          {ticket && <button className="ghost-button compact-button" onClick={printTicket}>Imprimer ticket</button>}
        </section>
      </div>
      {ticket && <TicketPreview ticket={ticket} />}
    </>
  );
}

function TicketPreview({ ticket }: { ticket: Ticket }) {
  return (
    <section className="card ticket-print">
      <h2>{ticket.businessName}</h2>
      <p>{ticket.address || ''} {ticket.phone || ''}</p>
      <p>Ticket {ticket.ticketNumber} - {new Date(ticket.dateTime).toLocaleString()}</p>
      <table className="data-table">
        <tbody>{ticket.lines.map((line) => (
          <tr key={line.saleItemId}><td>{line.productName}</td><td>{line.quantity}</td><td>{formatMoney(line.unitPrice)}</td><td>{formatMoney(line.lineTotal)}</td></tr>
        ))}</tbody>
      </table>
      <p>Total: {formatMoney(ticket.totalAmount)}</p>
      <p>Paye: {formatMoney(ticket.amountPaid)} - Monnaie: {formatMoney(ticket.changeAmount)}</p>
      <p>{ticket.paymentMethod}</p>
      <p>{ticket.receiptFooter || ''}</p>
    </section>
  );
}

function formatMoney(value: number) {
  return new Intl.NumberFormat('fr-CD', { maximumFractionDigits: 0 }).format(value);
}
