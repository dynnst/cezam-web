import { describe, expect, it } from 'vitest';
import { makeUtcDate } from '../../engine/dateUtils';
import type { PenaltyResult } from '../../types/cezam';
import { buildResultRows } from '../ResultCard';

const SAMPLE_RESULT: PenaltyResult = {
  stayDays: 120,
  allowedStayDays: 90,
  penaltyMonths: 1,
  penaltyDays: 0,
  violationDays: 30,
  ticketText: '1 Ay',
  referenceExitDate: makeUtcDate(2026, 6, 1),
  shouldExitDate: makeUtcDate(2026, 5, 2),
  hasEntryBan: true,
  schengenReEntryDate: makeUtcDate(2026, 8, 30),
  earliestReEntryDate: makeUtcDate(2026, 9, 1),
  penaltyAmount: 50,
  currency: 'USD',
  exchangeRate: 50.9143,
  penaltyTry: 2545.72,
  visaFee: 9376.4,
  defter: 964,
  administrativeFine: 0,
  total: 12886.12,
  tahditCode: 'Ç-101',
  idariTahditCode: 'V-154',
  tahditPenaltyDays: 90,
};

describe('ResultCard visibility rules', () => {
  it('shows only the 8 allowed rows for non-admin users', () => {
    const rows = buildResultRows('tr', SAMPLE_RESULT, false);
    expect(rows.map((r) => r.key)).toEqual([
      'stay_days',
      'penalty',
      'total_violation',
      'should_exit',
      'entry_ban',
      'earliest_reentry',
      'administrative_code',
      'total_try',
    ]);
  });

  it('shows all 16 detailed breakdown rows for admin users', () => {
    const rows = buildResultRows('tr', SAMPLE_RESULT, true);
    expect(rows.length).toBe(16);
    expect(rows.map((r) => r.key)).toContain('exchange_rate');
    expect(rows.map((r) => r.key)).toContain('penalty_fee');
    expect(rows.map((r) => r.key)).toContain('restriction_code');
  });
});
