import { downloadCsv, downloadJson, downloadXlsx } from '../../utils/export';

type SummaryCard = {
  label: string;
  value: string | number;
};

type AdminSummaryProps = {
  cards: SummaryCard[];
};

type AdminExportActionsProps = {
  baseName: string;
  sheetName: string;
  rows: (string | number | boolean | null | undefined)[][];
  jsonData: unknown;
  disabled?: boolean;
};

export function AdminSummary({ cards }: AdminSummaryProps) {
  return (
    <div className="stats-grid">
      {cards.map((card) => (
        <div className="card kpi-card" key={card.label}>
          <span className="kpi-label">{card.label}</span>
          <p className="metric">{card.value}</p>
        </div>
      ))}
    </div>
  );
}

export function AdminExportActions({ baseName, sheetName, rows, jsonData, disabled }: AdminExportActionsProps) {
  return (
    <div className="reference-actions">
      <button className="ghost-button compact-button" disabled={disabled} onClick={() => downloadCsv(`${baseName}.csv`, rows)}>
        CSV
      </button>
      <button className="ghost-button compact-button" disabled={disabled} onClick={() => downloadXlsx(`${baseName}.xlsx`, [{ name: sheetName, rows }])}>
        XLSX
      </button>
      <button className="ghost-button compact-button" disabled={disabled} onClick={() => downloadJson(`${baseName}.json`, jsonData)}>
        JSON
      </button>
    </div>
  );
}
