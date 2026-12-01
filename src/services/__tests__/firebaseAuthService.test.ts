import { describe, expect, it } from 'vitest';
import { isAdminEmail, sha256Hex } from '../../config/authConfig';
import { dailyLimitForPlan, planNameForCode } from '../firebaseAuthService';

describe('firebaseAuthService helpers', () => {
  it('computes standard SHA-256 digests and rejects non-admin emails', () => {
    expect(sha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    );
    expect(isAdminEmail('')).toBe(false);
    expect(isAdminEmail('other@gmail.com')).toBe(false);
    expect(isAdminEmail('kullanici@example.com')).toBe(false);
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
