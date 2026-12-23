/** Penomoran dokumen (PRD F3.4): `TRX-YYYYMMDD-NNN`, `SRV-YYYYMMDD-NNN`. */

export type DocumentPrefix = 'TRX' | 'SRV';

/** Tanggal lokal perangkat dalam format `YYYY-MM-DD`. */
export function toLocalDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDocumentNumber(prefix: DocumentPrefix, date: Date, sequence: number): string {
  if (!Number.isInteger(sequence) || sequence < 1) {
    throw new RangeError(`Nomor urut tidak valid: ${sequence}`);
  }
  const ymd = toLocalDateString(date).replaceAll('-', '');
  return `${prefix}-${ymd}-${String(sequence).padStart(3, '0')}`;
}
