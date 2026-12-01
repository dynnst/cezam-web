import { ADMIN_EMAIL, getGoogleClientId, isAdminEmail } from '../config/authConfig';
import { todayIsoDate } from '../engine/dateUtils';
import type { LocalUserRecord, PlanCode, PlanDefinition } from '../types/cezam';
import type { GoogleUserProfile } from './googleAuthService';

const USERS_KEY = 'cezam_web_users_v2';
const SESSION_KEY = 'cezam_web_session_email_v2';
const SIGNATURE_SALT = 'CEZAM-WEB-OFFLINE-2026';

export const PLAN_CATALOG: Record<PlanCode, PlanDefinition> = {
  standard: {
    code: 'standard',
    nameKey: 'standard',
    dailyLimit: 1,
    limitKey: 'per_day_1',
    descKey: 'basic_plan',
  },
  silver: {
    code: 'silver',
    nameKey: 'silver',
    dailyLimit: 3,
    limitKey: 'per_day_3',
    descKey: 'regular_plan',
  },
  gold: {
    code: 'gold',
    nameKey: 'gold',
    dailyLimit: 5,
    limitKey: 'per_day_5',
    descKey: 'heavy_plan',
  },
  admin: {
    code: 'admin',
    nameKey: 'admin',
    dailyLimit: 0,
    limitKey: 'daily_unlimited',
    descKey: 'daily_unlimited',
  },
};

function defaultExpiryIso(days = 365): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + days);
  return dt.toISOString();
}

function purgeLegacyTestStorage(): void {
  try {
    localStorage.removeItem('cezam_web_users_v1');
    localStorage.removeItem('cezam_web_session_email_v1');
  } catch {
    // ignore
  }
}

function loadAllUsers(): LocalUserRecord[] {
  purgeLegacyTestStorage();
  try {
    const raw = localStorage.getItem(USERS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LocalUserRecord[];
      if (Array.isArray(parsed)) {
        return normalizeDailyReset(
          parsed.filter((u) => !u.email.toLowerCase().endsWith('@test.local'))
        );
      }
    }
  } catch {
    // fallback
  }
  return [];
}

function saveAllUsers(users: LocalUserRecord[]): void {
  localStorage.setItem(USERS_KEY, JSON.stringify(users));
}

function normalizeDailyReset(users: LocalUserRecord[]): LocalUserRecord[] {
  const today = todayIsoDate();
  let changed = false;
  const next = users.map((u) => {
    if (u.lastUsageDate !== today) {
      changed = true;
      return { ...u, usedToday: 0, lastUsageDate: today };
    }
    return u;
  });
  if (changed) saveAllUsers(next);
  return next;
}

export function getCurrentUser(): LocalUserRecord | null {
  const email = localStorage.getItem(SESSION_KEY);
  if (!email) return null;
  const users = loadAllUsers();
  return users.find((u) => u.email.toLowerCase() === email.toLowerCase()) ?? null;
}

export function listUsersForAdmin(): LocalUserRecord[] {
  return loadAllUsers();
}

export function loginWithGoogleProfile(profile: GoogleUserProfile): LocalUserRecord {
  const cleanEmail = profile.email.trim().toLowerCase();
  const isAdmin = isAdminEmail(cleanEmail);
  const users = loadAllUsers();
  const existing = users.find((u) => u.email.toLowerCase() === cleanEmail);

  let resolvedUser: LocalUserRecord;
  if (existing) {
    resolvedUser = {
      ...existing,
      name: profile.name || existing.name,
      picture: profile.picture || existing.picture,
      authProvider: 'google',
      role: isAdmin ? 'admin' : existing.role,
      planCode: isAdmin ? 'admin' : existing.planCode,
      planName: isAdmin ? 'Admin' : existing.planName,
      dailyLimit: isAdmin ? 0 : existing.dailyLimit,
    };
  } else {
    resolvedUser = {
      email: cleanEmail,
      name: profile.name,
      picture: profile.picture,
      authProvider: 'google',
      password: '',
      role: isAdmin ? 'admin' : 'user',
      planCode: isAdmin ? 'admin' : 'standard',
      planName: isAdmin ? 'Admin' : 'Standart',
      dailyLimit: isAdmin ? 0 : PLAN_CATALOG.standard.dailyLimit,
      subscriptionExpiresAtIso: defaultExpiryIso(365),
      usedToday: 0,
      lastUsageDate: todayIsoDate(),
    };
  }

  const next = existing
    ? users.map((u) => (u.email.toLowerCase() === cleanEmail ? resolvedUser : u))
    : [...users, resolvedUser];
  saveAllUsers(next);
  localStorage.setItem(SESSION_KEY, resolvedUser.email);
  return resolvedUser;
}

export function loginUser(
  email: string,
  password: string
): { ok: true; user: LocalUserRecord } | { ok: false; error: string } {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !password) {
    return { ok: false, error: 'msg_credentials' };
  }

  const users = loadAllUsers();
  const matched = users.find((u) => u.email.toLowerCase() === cleanEmail);
  if (!matched) {
    return { ok: false, error: 'Hesap bulunamadı. Lütfen Gmail ile giriş yapın veya kayıt olun.' };
  }
  if (!matched.password) {
    return {
      ok: false,
      error: 'Bu hesap Gmail / Aktivasyon Kodu ile oluşturulmuştur. Lütfen Google ile giriş yapın.',
    };
  }
  if (matched.password !== password) {
    return { ok: false, error: 'E-posta veya şifre hatalı.' };
  }

  localStorage.setItem(SESSION_KEY, matched.email);
  return { ok: true, user: matched };
}

export function registerUser(
  email: string,
  password: string,
  planCode: PlanCode = 'standard'
): { ok: true; user: LocalUserRecord } | { ok: false; error: string } {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return { ok: false, error: 'Geçerli bir e-posta adresi giriniz.' };
  }
  if (cleanEmail.endsWith('@test.local')) {
    return { ok: false, error: 'Test e-posta adresleri kullanılamaz. Gerçek e-posta giriniz.' };
  }
  if (password.length < 6) {
    return { ok: false, error: 'Şifre en az 6 karakter olmalıdır.' };
  }

  const users = loadAllUsers();
  if (users.some((u) => u.email.toLowerCase() === cleanEmail)) {
    return { ok: false, error: 'Bu e-posta zaten kayıtlı.' };
  }

  const isAdmin = isAdminEmail(cleanEmail);
  if (isAdmin && getGoogleClientId()) {
    return {
      ok: false,
      error: `Admin hesabı (${ADMIN_EMAIL}) güvenlik nedeniyle Google (Gmail) ile giriş yapmalıdır.`,
    };
  }
  const resolvedCode: PlanCode = isAdmin ? 'admin' : planCode === 'admin' ? 'standard' : planCode;
  const def = PLAN_CATALOG[resolvedCode] ?? PLAN_CATALOG.standard;

  const newUser: LocalUserRecord = {
    email: cleanEmail,
    authProvider: 'password',
    password,
    role: isAdmin ? 'admin' : 'user',
    planCode: def.code,
    planName: planNameTurkish(def.code),
    dailyLimit: def.dailyLimit,
    subscriptionExpiresAtIso: defaultExpiryIso(isAdmin ? 3650 : 30),
    usedToday: 0,
    lastUsageDate: todayIsoDate(),
  };
  users.push(newUser);
  saveAllUsers(users);
  localStorage.setItem(SESSION_KEY, newUser.email);
  return { ok: true, user: newUser };
}

export function logoutUser(): void {
  localStorage.removeItem(SESSION_KEY);
  try {
    window.google?.accounts?.id?.disableAutoSelect?.();
  } catch {
    // ignore
  }
}

export function consumeCalculationQuota():
  | { allowed: true; user: LocalUserRecord }
  | { allowed: false; reasonKey: string } {
  const user = getCurrentUser();
  if (!user) {
    return { allowed: false, reasonKey: 'msg_login_required' };
  }

  if (user.role === 'admin' || user.planCode === 'admin' || isAdminEmail(user.email)) {
    return { allowed: true, user };
  }

  const expTime = new Date(user.subscriptionExpiresAtIso).getTime();
  if (Number.isFinite(expTime) && Date.now() > expTime) {
    return { allowed: false, reasonKey: 'msg_subscription_expired' };
  }

  if (user.dailyLimit > 0 && user.usedToday >= user.dailyLimit) {
    return { allowed: false, reasonKey: 'msg_quota_exceeded' };
  }

  const users = loadAllUsers();
  const updated = users.map((u) => {
    if (u.email.toLowerCase() === user.email.toLowerCase()) {
      return {
        ...u,
        usedToday: u.usedToday + 1,
        lastUsageDate: todayIsoDate(),
      };
    }
    return u;
  });
  saveAllUsers(updated);
  const refreshed = updated.find((u) => u.email.toLowerCase() === user.email.toLowerCase()) ?? user;
  return { allowed: true, user: refreshed };
}

export function adminUpsertAndAssignPlan(
  email: string,
  planCode: PlanCode,
  days: number,
  password?: string
): { ok: true; user: LocalUserRecord } | { ok: false; error: string } {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return { ok: false, error: 'Geçerli bir kullanıcı e-postası giriniz.' };
  }
  if (cleanEmail.endsWith('@test.local')) {
    return { ok: false, error: 'Test hesapları kaldırılmıştır. Gerçek e-posta giriniz.' };
  }

  const validDays = Math.max(1, Math.trunc(days || 30));
  const resolvedPlan: PlanCode = isAdminEmail(cleanEmail) ? 'admin' : planCode;
  const def = PLAN_CATALOG[resolvedPlan] ?? PLAN_CATALOG.standard;
  const users = loadAllUsers();
  const existing = users.find((u) => u.email.toLowerCase() === cleanEmail);

  const cleanPwd = password && password.trim().length >= 6 ? password.trim() : '';

  if (existing) {
    const updatedUser: LocalUserRecord = {
      ...existing,
      password: cleanPwd || existing.password,
      role: resolvedPlan === 'admin' ? 'admin' : 'user',
      planCode: def.code,
      planName: planNameTurkish(def.code),
      dailyLimit: def.dailyLimit,
      subscriptionExpiresAtIso: defaultExpiryIso(validDays),
      usedToday: 0,
      lastUsageDate: todayIsoDate(),
    };
    const next = users.map((u) => (u.email.toLowerCase() === cleanEmail ? updatedUser : u));
    saveAllUsers(next);
    return { ok: true, user: updatedUser };
  }

  const createdUser: LocalUserRecord = {
    email: cleanEmail,
    authProvider: cleanPwd ? 'password' : 'activation',
    password: cleanPwd,
    role: resolvedPlan === 'admin' ? 'admin' : 'user',
    planCode: def.code,
    planName: planNameTurkish(def.code),
    dailyLimit: def.dailyLimit,
    subscriptionExpiresAtIso: defaultExpiryIso(validDays),
    usedToday: 0,
    lastUsageDate: todayIsoDate(),
  };
  users.push(createdUser);
  saveAllUsers(users);
  return { ok: true, user: createdUser };
}

function planNameTurkish(code: PlanCode): string {
  switch (code) {
    case 'silver':
      return 'Gümüş';
    case 'gold':
      return 'Altın';
    case 'admin':
      return 'Admin';
    default:
      return 'Standart';
  }
}

function computeChecksum(payload: string): string {
  let hash = 2166136261;
  const input = `${payload}|${SIGNATURE_SALT}`;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36).toUpperCase().padStart(6, '0');
}

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  bytes.forEach((b) => {
    bin += String.fromCharCode(b);
  });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64: string): string {
  const normalized = b64.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  const bin = atob(normalized + pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function generateActivationCode(email: string, planCode: PlanCode, days: number): string {
  const payloadObj = {
    e: email.trim().toLowerCase(),
    p: isAdminEmail(email) ? 'admin' : planCode,
    exp: defaultExpiryIso(Math.max(1, Math.trunc(days || 30))).slice(0, 10),
  };
  const encoded = toBase64Url(JSON.stringify(payloadObj));
  const sig = computeChecksum(encoded);
  return `CEZAM1.${encoded}.${sig}`;
}

export function redeemActivationCode(
  code: string
): { ok: true; user: LocalUserRecord } | { ok: false; error: string } {
  const trimmed = code.trim();
  const parts = trimmed.split('.');
  if (parts.length !== 3 || parts[0] !== 'CEZAM1') {
    return { ok: false, error: 'Geçersiz aktivasyon kodu biçimi.' };
  }

  const [, encoded, sig] = parts;
  if (computeChecksum(encoded) !== sig.toUpperCase()) {
    return { ok: false, error: 'Aktivasyon kodu doğrulanamadı.' };
  }

  try {
    const parsed = JSON.parse(fromBase64Url(encoded)) as {
      e?: string;
      p?: PlanCode;
      exp?: string;
    };
    const email = (parsed.e ?? '').trim().toLowerCase();
    const requestedPlan = parsed.p ?? 'standard';
    const planCode: PlanCode = isAdminEmail(email) ? 'admin' : requestedPlan;
    const expIso = parsed.exp ? `${parsed.exp}T23:59:59.000Z` : defaultExpiryIso(30);
    if (!email || !PLAN_CATALOG[planCode]) {
      return { ok: false, error: 'Aktivasyon kodu içeriği geçersiz.' };
    }

    const users = loadAllUsers();
    const existing = users.find((u) => u.email.toLowerCase() === email);
    const def = PLAN_CATALOG[planCode];
    const targetUser: LocalUserRecord = {
      email,
      name: existing?.name,
      picture: existing?.picture,
      authProvider: existing?.authProvider ?? 'activation',
      password: existing?.password ?? '',
      role: planCode === 'admin' ? 'admin' : 'user',
      planCode: def.code,
      planName: planNameTurkish(def.code),
      dailyLimit: def.dailyLimit,
      subscriptionExpiresAtIso: expIso,
      usedToday: 0,
      lastUsageDate: todayIsoDate(),
    };

    const next = existing
      ? users.map((u) => (u.email.toLowerCase() === email ? targetUser : u))
      : [...users, targetUser];
    saveAllUsers(next);
    localStorage.setItem(SESSION_KEY, targetUser.email);
    return { ok: true, user: targetUser };
  } catch {
    return { ok: false, error: 'Aktivasyon kodu okunamadı.' };
  }
}

export { ADMIN_EMAIL };
