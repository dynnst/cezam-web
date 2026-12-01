import { beforeEach, describe, expect, it } from 'vitest';
import {
  adminUpsertAndAssignPlan,
  consumeCalculationQuota,
  generateActivationCode,
  loginUser,
  logoutUser,
  redeemActivationCode,
} from '../quotaAuthService';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

describe('quotaAuthService', () => {
  beforeEach(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: createMemoryStorage(),
      configurable: true,
    });
  });

  it('requires login before consuming quota and enforces daily limit for standard user', () => {
    const unauth = consumeCalculationQuota();
    expect(unauth.allowed).toBe(false);

    const login = loginUser('standard@test.local', '123456');
    expect(login.ok).toBe(true);

    const first = consumeCalculationQuota();
    expect(first.allowed).toBe(true);

    const second = consumeCalculationQuota();
    expect(second.allowed).toBe(false);
    if (!second.allowed) {
      expect(second.reasonKey).toBe('msg_quota_exceeded');
    }
  });

  it('allows unlimited calculations for admin', () => {
    loginUser('admin@test.local', '123456');
    for (let i = 0; i < 10; i++) {
      expect(consumeCalculationQuota().allowed).toBe(true);
    }
  });

  it('generates and redeems signed activation code for cross-device plan assignment', () => {
    const assigned = adminUpsertAndAssignPlan('personel@ornek.tr', 'silver', 45);
    expect(assigned.ok).toBe(true);

    const token = generateActivationCode('personel@ornek.tr', 'silver', 45);
    expect(token.startsWith('CEZAM1.')).toBe(true);

    // Simulate brand new device/browser storage
    Object.defineProperty(globalThis, 'localStorage', {
      value: createMemoryStorage(),
      configurable: true,
    });
    logoutUser();

    const redeemed = redeemActivationCode(token);
    expect(redeemed.ok).toBe(true);
    if (redeemed.ok) {
      expect(redeemed.user.email).toBe('personel@ornek.tr');
      expect(redeemed.user.planCode).toBe('silver');
      expect(redeemed.user.dailyLimit).toBe(3);
    }

    // Tampered code must fail
    const bad = redeemActivationCode(token.slice(0, -1) + (token.endsWith('A') ? 'B' : 'A'));
    expect(bad.ok).toBe(false);
  });
});
