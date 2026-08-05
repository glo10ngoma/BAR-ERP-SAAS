import { existsSync, mkdirSync, writeFileSync, appendFileSync } from 'fs';
import { dirname, join } from 'path';

export type PosErrorLine = {
  timestamp: string;
  traceId: string;
  step: string;
  sqlstate?: string | null;
  message?: string | null;
  detail?: string | null;
  table?: string | null;
  column?: string | null;
  constraint?: string | null;
  sql?: string | null;
  params?: unknown[] | null;
  stack?: string | null;
};

const logPath = join(process.cwd(), 'logs', 'pos-sales-error.log');

function ensureDir() {
  const logDir = dirname(logPath);
  if (!existsSync(logDir)) mkdirSync(logDir, { recursive: true });
}

export function resetPosSalesLog(traceId: string) {
  ensureDir();
  writeFileSync(
    logPath,
    `${JSON.stringify({ timestamp: new Date().toISOString(), traceId, step: 'POS CREATE START' }, null, 2)}\n`,
    'utf8',
  );
}

export function appendPosSalesLog(line: PosErrorLine) {
  ensureDir();
  appendFileSync(logPath, `${JSON.stringify(line, null, 2)}\n`, 'utf8');
}

export function getPosSalesLogPath() {
  return logPath;
}
