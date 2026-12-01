import { describe, expect, it } from 'vitest';
import { isAdminEmail } from '../../config/authConfig';
import { dailyLimitForPlan, planNameForCode } from '../firebaseAuthService';

describe('firebaseAuthService helpers', () => {
  it('recognizes dynnst@gmail.com case-insensitively as admin', () => {
    expect(isAdminEmail('dynnst@gmail.com')).toBe(true);
    expect(isAdminEmail('  DYNNST@GMAIL.COM  ')).toBe(true);
    expect(isAdminEmail('other@gmail.com')).toBe(false);
  });

  it('maps plan codes to Turkish plan names and daily limits', () => {
    expect(planNameForCode('standard')).toBe('Standart');
    expect(dailyLimitForPlan('standard')).toBe(1);

    expect(planNameForCode('silver')).toBe('Gümüş');
    expect(dailyLimitForPlan('silver')).toBe(3);

    expect(planNameForCode('gold')).toBe('Altın');
    expect(dailyLimitForPlan('gold')).toBe(5);

    expect(planNameForCode('admin')).toBe('Admin');
    expect(dailyLimitForPlan('admin')).toBe(0);
  });
});
