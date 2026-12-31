import { Holding } from './portfolio.types';

const COLUMNS: (keyof Holding)[] = [
  'invoiceId', 'invoiceNumber', 'issuerName', 'category', 'jurisdiction', 'riskTier',
  'state', 'principal', 'discountRate', 'expectedYield', 'dueDate',
];

/**
 * Quote a value for CSV. Text that a spreadsheet would run as a formula gets a
 * leading apostrophe, because issuers choose their own names and numbers.
 */
function toCell(value: string | number): string {
  if (typeof value === 'number') return String(value);
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function holdingsToCsv(holdings: Holding[]): string {
  const rows = holdings.map((holding) => COLUMNS.map((column) => toCell(holding[column])).join(','));
  return [COLUMNS.join(','), ...rows].join('\r\n') + '\r\n';
}
