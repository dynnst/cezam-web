import { beforeEach, describe, expect, it } from 'vitest';
import {
  ADMIN_EMAIL,
  adminUpsertAndAssignPlan,
  consumeCalculationQuota,
  generateActivationCode,
  listUsersForAdmin,
  loginUser,
  loginWithGoogleProfile,
  logoutUser,
  redeemActivationCode,
  registerUser,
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

describe('quotaAuthService with real accounts and Gmail login', () => {
  beforeEach(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: createMemoryStorage(),
      configurable: true,
    });
  });

  it('contains zero @test.local accounts and rejects registering @test.local', () => {
    expect(listUsersForAdmin()).toEqual([]);
    const bad = registerUser('admin@test.local', 'Sifre1234');
    expect(bad.ok).toBe(false);
    const badLogin = loginUser('admin@test.local', '123456');
    expect(badLogin.ok).toBe(false);
  });

  it('grants Admin role and unlimited quota when dynnst@gmail.com signs in via Google', () => {
    const adminUser = loginWithGoogleProfile({
      email: ADMIN_EMAIL,
      name: 'Dynnst Admin',
    });
    expect(adminUser.role).toBe('admin');
    expect(adminUser.planCode).toBe('admin');
    expect(adminUser.dailyLimit).toBe(0);

    for (let i = 0; i < 10; i++) {
      expect(consumeCalculationQuota().allowed).toBe(true);
    }
  });

  it('grants Standard (1/day) quota to normal Gmail users and enforces daily limit', () => {
    const user = loginWithGoogleProfile({
      email: 'misafir.kullanici@gmail.com',
      name: 'Misafir Kullanıcı',
    });
    expect(user.role).toBe('user');
    expect(user.planCode).toBe('standard');
    expect(user.dailyLimit).toBe(1);

    expect(consumeCalculationQuota().allowed).toBe(true);

    const second = consumeCalculationQuota();
    expect(second.allowed).toBe(false);
    if (!second.allowed) {
      expect(second.reasonKey).toBe('msg_quota_exceeded');
    }
  });

  it('generates and redeems signed activation code for a real Gmail account across browsers', () => {
    const assigned = adminUpsertAndAssignPlan('personel@gmail.com', 'silver', 45);
    expect(assigned.ok).toBe(true);

    const token = generateActivationCode('personel@gmail.com', 'silver', 45);
    expect(token.startsWith('CEZAM1.')).toBe(true);

    Object.defineProperty(globalThis, 'localStorage', {
      value: createMemoryStorage(),
      configurable: true,
    });
    logoutUser();

    const redeemed = redeemActivationCode(token);
    expect(redeemed.ok).toBe(true);
    if (redeemed.ok) {
      expect(redeemed.user.email).toBe('personel@gmail.com');
      expect(redeemed.user.planCode).toBe('silver');
      expect(redeemed.user.dailyLimit).toBe(3);
    }

    const bad = redeemActivationCode(token.slice(0, -1) + (token.endsWith('A') ? 'B' : 'A'));
    expect(bad.ok).toBe(false);
  });

  it('blocks public password registration for ADMIN_EMAIL once Google Client ID is configured', () => {
    localStorage.setItem('cezam_web_google_client_id_v1', '12345.apps.googleusercontent.com');
    const blocked = registerUser(ADMIN_EMAIL, 'StrongPass123');
    expect(blocked.ok).toBe(false);
  });
});
