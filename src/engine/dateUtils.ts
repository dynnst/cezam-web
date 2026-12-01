const MS_PER_DAY = 86_400_000;

export function makeUtcDate(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day));
}

export function todayUtc(): Date {
  const now = new Date();
  return makeUtcDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Parses DD.MM.YYYY (or YYYY-MM-DD from native date input) into UTC midnight Date.
 */
export function parseDate(value: string): Date | null {
  const trimmed = (value ?? '').trim();
  if (!trimmed) return null;

  if (trimmed.includes('.')) {
    const parts = trimmed.split('.');
    if (parts.length !== 3) return null;
    const day = Number.parseInt(parts[0], 10);
    const month = Number.parseInt(parts[1], 10);
    const year = Number.parseInt(parts[2], 10);
    if (!Number.isFinite(day) || !Number.isFinite(month) || !Number.isFinite(year)) return null;
    if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1900 || year > 2100) return null;
    const dt = makeUtcDate(year, month, day);
    if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) {
      return null;
    }
    return dt;
  }

  if (trimmed.includes('-')) {
    const parts = trimmed.split('-');
    if (parts.length !== 3) return null;
    const year = Number.parseInt(parts[0], 10);
    const month = Number.parseInt(parts[1], 10);
    const day = Number.parseInt(parts[2], 10);
    if (!Number.isFinite(day) || !Number.isFinite(month) || !Number.isFinite(year)) return null;
    if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1900 || year > 2100) return null;
    const dt = makeUtcDate(year, month, day);
    if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) {
      return null;
    }
    return dt;
  }

  return null;
}

export function formatDate(date: Date): string {
  const day = String(date.getUTCDate()).padStart(2, '0');
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const year = date.getUTCFullYear();
  return `${day}.${month}.${year}`;
}

export function toInputDateValue(ddmmyyyy: string): string {
  const dt = parseDate(ddmmyyyy);
  if (!dt) return '';
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function fromInputDateValue(yyyymmdd: string): string {
  const dt = parseDate(yyyymmdd);
  return dt ? formatDate(dt) : '';
}

export function diffDays(later: Date, earlier: Date): number {
  return Math.round((later.getTime() - earlier.getTime()) / MS_PER_DAY);
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * MS_PER_DAY);
}

export function subtractDays(date: Date, days: number): Date {
  return addDays(date, -days);
}

export function isAfter(a: Date, b: Date): boolean {
  return a.getTime() > b.getTime();
}

export function isBefore(a: Date, b: Date): boolean {
  return a.getTime() < b.getTime();
}

export function isChildOn(birthDate: Date, referenceDate: Date): boolean {
  let age = referenceDate.getUTCFullYear() - birthDate.getUTCFullYear();
  const refMonth = referenceDate.getUTCMonth();
  const birthMonth = birthDate.getUTCMonth();
  if (refMonth < birthMonth || (refMonth === birthMonth && referenceDate.getUTCDate() < birthDate.getUTCDate())) {
    age--;
  }
  return age < 18;
}
