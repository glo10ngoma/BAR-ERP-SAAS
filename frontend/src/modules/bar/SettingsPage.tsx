import { FormEvent, useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { barSettingsService } from '../../services/barSettings.service';

export function SettingsPage() {
  const queryClient = useQueryClient();
  const settings = useQuery({ queryKey: ['bar-settings'], queryFn: async () => (await barSettingsService.get()).data });
  const [businessName, setBusinessName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [currency, setCurrency] = useState('CDF');
  const [receiptFooter, setReceiptFooter] = useState('');
  const [taxEnabled, setTaxEnabled] = useState(false);
  const [taxRate, setTaxRate] = useState('0');
  const [logoUrl, setLogoUrl] = useState('');

  useEffect(() => {
    if (!settings.data) return;
    setBusinessName(settings.data.businessName);
    setAddress(settings.data.address ?? '');
    setPhone(settings.data.phone ?? '');
    setCurrency(settings.data.currency);
    setReceiptFooter(settings.data.receiptFooter ?? '');
    setTaxEnabled(settings.data.taxEnabled);
    setTaxRate(String(settings.data.taxRate));
    setLogoUrl(settings.data.logoUrl ?? '');
  }, [settings.data]);

  const save = useMutation({
    mutationFn: () => barSettingsService.update({
      businessName,
      address,
      phone,
      currency,
      receiptFooter,
      taxEnabled,
      taxRate: Number(taxRate || 0),
      logoUrl,
    }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['bar-settings'] }),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    save.mutate();
  }

  return (
    <>
      <div className="page-heading reference-heading">
        <div><h1>Parametres</h1><p className="muted">Configuration etablissement, devise et ticket.</p></div>
      </div>
      <div className="card">
        {settings.isLoading ? <p className="loading-state">Chargement des parametres...</p> : (
          <form className="form-grid" onSubmit={submit}>
            <label>
              Nom du bar
              <input className="input" value={businessName} onChange={(event) => setBusinessName(event.target.value)} required />
            </label>
            <label>
              Telephone
              <input className="input" value={phone} onChange={(event) => setPhone(event.target.value)} />
            </label>
            <label>
              Adresse
              <input className="input" value={address} onChange={(event) => setAddress(event.target.value)} />
            </label>
            <label>
              Devise
              <select className="input" value={currency} onChange={(event) => setCurrency(event.target.value)}>
                <option value="CDF">CDF</option>
                <option value="USD">USD</option>
              </select>
            </label>
            <label>
              Pied de ticket
              <input className="input" value={receiptFooter} onChange={(event) => setReceiptFooter(event.target.value)} />
            </label>
            <label>
              Logo URL
              <input className="input" value={logoUrl} onChange={(event) => setLogoUrl(event.target.value)} />
            </label>
            <label>
              TVA active
              <select className="input" value={taxEnabled ? 'true' : 'false'} onChange={(event) => setTaxEnabled(event.target.value === 'true')}>
                <option value="false">Non</option>
                <option value="true">Oui</option>
              </select>
            </label>
            <label>
              Taux TVA
              <input className="input" type="number" min="0" step="0.01" value={taxRate} onChange={(event) => setTaxRate(event.target.value)} />
            </label>
            <button className="button" disabled={save.isPending}>{save.isPending ? 'Enregistrement...' : 'Enregistrer'}</button>
            {save.isSuccess && <p className="loading-state">Parametres enregistres.</p>}
          </form>
        )}
      </div>
    </>
  );
}
