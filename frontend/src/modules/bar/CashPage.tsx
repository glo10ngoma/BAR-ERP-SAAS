import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiErrorMessage } from '../../services/apiError';
import { cashService } from '../../services/cash.service';

export function CashPage() {
  const queryClient = useQueryClient();
  const [openingAmount, setOpeningAmount] = useState('10000');
  const [countedAmount, setCountedAmount] = useState('');
  const [expenseAmount, setExpenseAmount] = useState('');
  const [expenseReason, setExpenseReason] = useState('');
  const [expenseCategory, setExpenseCategory] = useState('Operation');

  const current = useQuery({ queryKey: ['cash-current-session'], queryFn: async () => (await cashService.currentSession()).data });
  const sessions = useQuery({ queryKey: ['cash-sessions'], queryFn: async () => (await cashService.sessions()).data });
  const movements = useQuery({ queryKey: ['cash-movements'], queryFn: async () => (await cashService.movements()).data });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['cash-current-session'] });
    queryClient.invalidateQueries({ queryKey: ['cash-sessions'] });
    queryClient.invalidateQueries({ queryKey: ['cash-movements'] });
  };

  const open = useMutation({
    mutationFn: () => cashService.open({ openingAmount: Number(openingAmount || 0) }),
    onSuccess: refresh,
  });
  const close = useMutation({
    mutationFn: () => cashService.close({ countedAmount: Number(countedAmount || 0) }),
    onSuccess: refresh,
  });
  const expense = useMutation({
    mutationFn: () => cashService.expense({ amount: Number(expenseAmount || 0), reason: expenseReason, category: expenseCategory }),
    onSuccess: () => {
      setExpenseAmount('');
      setExpenseReason('');
      refresh();
    },
  });

  const openMovements = useMemo(() => {
    const sessionId = current.data?.cashSessionId;
    return (movements.data ?? []).filter((movement) => movement.cashSessionId === sessionId);
  }, [current.data?.cashSessionId, movements.data]);
  const salesTotal = openMovements.filter((movement) => movement.movementType === 'SALE_PAYMENT').reduce((sum, movement) => sum + movement.amount, 0);
  const expensesTotal = openMovements.filter((movement) => movement.movementType === 'EXPENSE_OUT').reduce((sum, movement) => sum + movement.amount, 0);
  const expected = (current.data?.openingAmount ?? 0) + salesTotal - expensesTotal;
  const difference = countedAmount === '' ? 0 : Number(countedAmount) - expected;

  return (
    <>
      <div className="page-heading reference-heading">
        <div>
          <h1>Caisse</h1>
          <p className="muted">Sessions, depenses et mouvements relies au POS.</p>
        </div>
      </div>

      <div className="stats-grid">
        <div className="card kpi-card"><span className="kpi-label">Session</span><p className="metric">{current.data ? 'OPEN' : 'CLOSED'}</p></div>
        <div className="card kpi-card"><span className="kpi-label">Fond initial</span><p className="metric">{formatMoney(current.data?.openingAmount ?? 0)}</p></div>
        <div className="card kpi-card"><span className="kpi-label">Ventes cash</span><p className="metric">{formatMoney(salesTotal)}</p></div>
        <div className="card kpi-card"><span className="kpi-label">Solde attendu</span><p className="metric">{formatMoney(expected)}</p></div>
      </div>

      <div className="grid two">
        <section className="card">
          <h2>{current.data ? 'Fermer la caisse' : 'Ouvrir la caisse'}</h2>
          {!current.data ? (
            <div className="form-grid">
              <label>Montant initial<input className="input" type="number" min="0" value={openingAmount} onChange={(event) => setOpeningAmount(event.target.value)} /></label>
              <div className="reference-actions"><button className="button" disabled={open.isPending} onClick={() => open.mutate()}>Ouvrir</button></div>
            </div>
          ) : (
            <>
              <p className="muted">Ouverte le {new Date(current.data.openedAt).toLocaleString()} par {current.data.openedByName || 'Utilisateur'}.</p>
              <div className="form-grid">
                <label>Montant compte<input className="input" type="number" min="0" value={countedAmount} onChange={(event) => setCountedAmount(event.target.value)} /></label>
                <label>Ecart<input className="input" readOnly value={formatMoney(difference)} /></label>
              </div>
              <button className="button" disabled={close.isPending || countedAmount === ''} onClick={() => close.mutate()}>Fermer caisse</button>
            </>
          )}
          {(open.isError || close.isError) && <p className="form-error">{apiErrorMessage(open.error || close.error)}</p>}
        </section>

        <section className="card">
          <h2>Depense</h2>
          <div className="form-grid">
            <label>Montant<input className="input" type="number" min="0" value={expenseAmount} onChange={(event) => setExpenseAmount(event.target.value)} /></label>
            <label>Categorie<input className="input" value={expenseCategory} onChange={(event) => setExpenseCategory(event.target.value)} /></label>
          </div>
          <label>Motif<input className="input" value={expenseReason} onChange={(event) => setExpenseReason(event.target.value)} /></label>
          <button className="button" disabled={!current.data || !expenseAmount || !expenseReason || expense.isPending} onClick={() => expense.mutate()}>Enregistrer depense</button>
          {expense.isError && <p className="form-error">{apiErrorMessage(expense.error)}</p>}
        </section>
      </div>

      <section className="card">
        <h2>Mouvements</h2>
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>Date</th><th>Type</th><th>Reference</th><th>Motif</th><th>Montant</th></tr></thead>
            <tbody>{(movements.data ?? []).map((movement) => (
              <tr key={movement.cashMovementId}>
                <td>{new Date(movement.createdAt).toLocaleString()}</td>
                <td>{movement.movementType}</td>
                <td>{movement.saleNumber || '-'}</td>
                <td>{movement.reason || movement.category || '-'}</td>
                <td>{formatMoney(movement.amount)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <h2>Sessions</h2>
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>Ouverture</th><th>Fermeture</th><th>Statut</th><th>Initial</th><th>Attendu</th><th>Compte</th><th>Ecart</th></tr></thead>
            <tbody>{(sessions.data ?? []).map((session) => (
              <tr key={session.cashSessionId}>
                <td>{new Date(session.openedAt).toLocaleString()}</td>
                <td>{session.closedAt ? new Date(session.closedAt).toLocaleString() : '-'}</td>
                <td><span className={`badge ${session.status === 'OPEN' ? 'badge-success' : 'badge-muted'}`}>{session.status}</span></td>
                <td>{formatMoney(session.openingAmount)}</td>
                <td>{formatMoney(session.expectedAmount ?? 0)}</td>
                <td>{formatMoney(session.closingAmount ?? 0)}</td>
                <td>{formatMoney(session.differenceAmount ?? 0)}</td>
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
