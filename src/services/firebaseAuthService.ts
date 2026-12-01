import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { isAdminEmail } from '../config/authConfig';
import { firebaseAuth, firestoreDb, googleAuthProvider } from '../config/firebase';
import type { InviteRecord, LocalUserRecord, PlanCode } from '../types/cezam';
import { PLAN_CATALOG } from './quotaAuthService';

function utcDateStr(d: Date = new Date()): string {
  return d.toISOString().slice(0, 10);
}

function isSameUtcDate(a: Date, b: Date): boolean {
  return (
    a.getUTCFullYear() === b.getUTCFullYear() &&
    a.getUTCMonth() === b.getUTCMonth() &&
    a.getUTCDate() === b.getUTCDate()
  );
}

export function planNameForCode(code: PlanCode): string {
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

export function dailyLimitForPlan(code: PlanCode): number {
  return PLAN_CATALOG[code]?.dailyLimit ?? 1;
}

function mapFirestoreUser(id: string, raw: Record<string, unknown>): LocalUserRecord {
  const planCode = (raw.planCode as PlanCode) || 'standard';
  const lastUsageTs = raw.lastUsageAt instanceof Timestamp ? raw.lastUsageAt.toDate() : new Date();
  const isToday = isSameUtcDate(lastUsageTs, new Date());
  const expTs =
    raw.subscriptionExpiresAt instanceof Timestamp
      ? raw.subscriptionExpiresAt.toDate()
      : new Date(Date.now() + 365 * 86400 * 1000);

  return {
    uid: String(raw.uid ?? id),
    email: String(raw.email ?? '').toLowerCase(),
    name: raw.name ? String(raw.name) : '',
    picture: raw.picture ? String(raw.picture) : undefined,
    authProvider: raw.authProvider === 'password' ? 'password' : 'google',
    role: raw.role === 'admin' ? 'admin' : 'user',
    planCode,
    planName: String(raw.planName ?? planNameForCode(planCode)),
    dailyLimit: typeof raw.dailyLimit === 'number' ? raw.dailyLimit : dailyLimitForPlan(planCode),
    usedToday: isToday && typeof raw.usedToday === 'number' ? raw.usedToday : 0,
    lastUsageDate: isToday ? String(raw.lastUsageDate ?? utcDateStr()) : utcDateStr(),
    subscriptionExpiresAtIso: expTs.toISOString(),
  };
}

export async function ensureFirestoreUserDoc(fbUser: FirebaseUser): Promise<LocalUserRecord> {
  const emailLower = (fbUser.email ?? '').trim().toLowerCase();
  const userRef = doc(firestoreDb, 'users', fbUser.uid);
  const snap = await getDoc(userRef);

  const authProvider: 'google' | 'password' = fbUser.providerData.some(
    (p) => p.providerId === 'google.com'
  )
    ? 'google'
    : 'password';
  const displayName = (fbUser.displayName ?? emailLower.split('@')[0] ?? 'Kullanıcı').slice(0, 120);
  const picture = fbUser.photoURL ?? null;

  if (snap.exists()) {
    const existing = snap.data() as Record<string, unknown>;
    const needsProfileSync =
      String(existing.name ?? '') !== displayName ||
      (existing.picture ?? null) !== picture ||
      existing.authProvider !== authProvider;

    if (needsProfileSync) {
      await updateDoc(userRef, {
        name: displayName,
        picture,
        authProvider,
        updatedAt: serverTimestamp(),
      });
    }
    return mapFirestoreUser(fbUser.uid, {
      ...existing,
      name: displayName,
      picture,
      authProvider,
    });
  }

  // First-time user creation
  let planCode: PlanCode = 'standard';
  let days = 365;
  let expiresTs = Timestamp.fromMillis(Date.now() + days * 86400 * 1000);

  if (isAdminEmail(emailLower) && fbUser.emailVerified) {
    planCode = 'admin';
    days = 3650;
    expiresTs = Timestamp.fromMillis(Date.now() + days * 86400 * 1000);
  } else if (fbUser.emailVerified && emailLower) {
    try {
      const inviteSnap = await getDoc(doc(firestoreDb, 'invites', emailLower));
      if (inviteSnap.exists()) {
        const inv = inviteSnap.data() as Record<string, unknown>;
        const invPlan = (inv.planCode as PlanCode) || 'standard';
        if (PLAN_CATALOG[invPlan]) {
          planCode = invPlan;
        }
        if (inv.subscriptionExpiresAt instanceof Timestamp) {
          expiresTs = inv.subscriptionExpiresAt;
        } else if (typeof inv.days === 'number' && inv.days >= 1) {
          expiresTs = Timestamp.fromMillis(Date.now() + inv.days * 86400 * 1000);
        }
      }
    } catch {
      // Fall back to standard plan
    }
  }

  const role: 'admin' | 'user' = planCode === 'admin' ? 'admin' : 'user';
  const dailyLimit = dailyLimitForPlan(planCode);
  const planName = planNameForCode(planCode);
  const todayStr = utcDateStr();

  await setDoc(userRef, {
    uid: fbUser.uid,
    email: emailLower,
    name: displayName,
    picture,
    authProvider,
    role,
    planCode,
    planName,
    dailyLimit,
    usedToday: 0,
    lastUsageAt: serverTimestamp(),
    lastUsageDate: todayStr,
    subscriptionExpiresAt: expiresTs,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return {
    uid: fbUser.uid,
    email: emailLower,
    name: displayName,
    picture: picture ?? undefined,
    authProvider,
    role,
    planCode,
    planName,
    dailyLimit,
    usedToday: 0,
    lastUsageDate: todayStr,
    subscriptionExpiresAtIso: expiresTs.toDate().toISOString(),
  };
}

export function subscribeFirebaseUser(
  onUser: (user: LocalUserRecord | null) => void,
  onError?: (err: string) => void
): Unsubscribe {
  let docUnsub: Unsubscribe | null = null;

  const authUnsub = onAuthStateChanged(firebaseAuth, async (fbUser) => {
    if (docUnsub) {
      docUnsub();
      docUnsub = null;
    }

    if (!fbUser) {
      onUser(null);
      return;
    }

    try {
      const initial = await ensureFirestoreUserDoc(fbUser);
      onUser(initial);

      const userRef = doc(firestoreDb, 'users', fbUser.uid);
      docUnsub = onSnapshot(
        userRef,
        (snap) => {
          if (snap.exists()) {
            onUser(mapFirestoreUser(snap.id, snap.data() as Record<string, unknown>));
          }
        },
        (err) => {
          console.error('User snapshot error:', err);
        }
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      onError?.(msg);
    }
  });

  return () => {
    if (docUnsub) docUnsub();
    authUnsub();
  };
}

export async function loginFirebaseWithGoogle(): Promise<LocalUserRecord> {
  const cred = await signInWithPopup(firebaseAuth, googleAuthProvider);
  return ensureFirestoreUserDoc(cred.user);
}

export async function loginFirebaseWithEmail(
  email: string,
  password: string
): Promise<LocalUserRecord> {
  const cred = await signInWithEmailAndPassword(firebaseAuth, email.trim(), password);
  return ensureFirestoreUserDoc(cred.user);
}

export async function registerFirebaseWithEmail(
  email: string,
  password: string
): Promise<LocalUserRecord> {
  const cleanEmail = email.trim().toLowerCase();
  if (isAdminEmail(cleanEmail)) {
    throw new Error(`Admin hesabı (${cleanEmail}) yalnızca Google ile Giriş üzerinden açılabilir.`);
  }
  const cred = await createUserWithEmailAndPassword(firebaseAuth, cleanEmail, password);
  return ensureFirestoreUserDoc(cred.user);
}

export async function logoutFirebase(): Promise<void> {
  await signOut(firebaseAuth);
}

export async function consumeFirestoreQuota(
  uid: string
): Promise<{ allowed: true; user: LocalUserRecord } | { allowed: false; reasonKey: string }> {
  const userRef = doc(firestoreDb, 'users', uid);

  try {
    const updatedUser = await runTransaction(firestoreDb, async (tx) => {
      const snap = await tx.get(userRef);
      if (!snap.exists()) {
        throw new Error('msg_login_required');
      }
      const data = snap.data() as Record<string, unknown>;
      const dailyLimit = typeof data.dailyLimit === 'number' ? data.dailyLimit : 1;
      const role = data.role === 'admin' ? 'admin' : 'user';

      if (role === 'admin' || dailyLimit === 0) {
        return mapFirestoreUser(snap.id, data);
      }

      const expTs =
        data.subscriptionExpiresAt instanceof Timestamp
          ? data.subscriptionExpiresAt.toDate()
          : new Date(0);
      if (expTs.getTime() <= Date.now()) {
        throw new Error('msg_subscription_expired');
      }

      const prevUsageAt =
        data.lastUsageAt instanceof Timestamp ? data.lastUsageAt.toDate() : new Date(0);
      const now = new Date();
      const sameDay = isSameUtcDate(prevUsageAt, now);
      const prevUsed = typeof data.usedToday === 'number' ? data.usedToday : 0;
      const nextUsed = sameDay ? prevUsed + 1 : 1;

      if (nextUsed > dailyLimit) {
        throw new Error('msg_quota_exceeded');
      }

      const todayStr = utcDateStr(now);
      tx.update(userRef, {
        usedToday: nextUsed,
        lastUsageAt: serverTimestamp(),
        lastUsageDate: todayStr,
        updatedAt: serverTimestamp(),
      });

      return mapFirestoreUser(snap.id, {
        ...data,
        usedToday: nextUsed,
        lastUsageAt: Timestamp.fromDate(now),
        lastUsageDate: todayStr,
      });
    });

    return { allowed: true, user: updatedUser };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg === 'msg_quota_exceeded' || msg === 'msg_subscription_expired' || msg === 'msg_login_required') {
      return { allowed: false, reasonKey: msg };
    }
    // Firestore rule rejection on quota/expiry maps cleanly to quota/expiry message
    if (msg.toLowerCase().includes('permission')) {
      return { allowed: false, reasonKey: 'msg_quota_exceeded' };
    }
    throw err;
  }
}

export function subscribeAdminDirectory(
  onUsers: (users: LocalUserRecord[]) => void,
  onInvites: (invites: InviteRecord[]) => void,
  onError?: (err: string) => void
): Unsubscribe {
  const usersQuery = query(collection(firestoreDb, 'users'), orderBy('createdAt', 'desc'));
  const unsubUsers = onSnapshot(
    usersQuery,
    (snap) => {
      const list = snap.docs.map((d) => mapFirestoreUser(d.id, d.data() as Record<string, unknown>));
      onUsers(list);
    },
    (err) => onError?.(err.message)
  );

  const unsubInvites = onSnapshot(
    collection(firestoreDb, 'invites'),
    (snap) => {
      const list: InviteRecord[] = snap.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        const planCode = (raw.planCode as PlanCode) || 'standard';
        const expTs =
          raw.subscriptionExpiresAt instanceof Timestamp
            ? raw.subscriptionExpiresAt.toDate()
            : new Date(Date.now() + 30 * 86400 * 1000);
        return {
          email: d.id,
          planCode,
          planName: String(raw.planName ?? planNameForCode(planCode)),
          role: planCode === 'admin' ? 'admin' : 'user',
          dailyLimit: dailyLimitForPlan(planCode),
          days: typeof raw.days === 'number' ? raw.days : 30,
          subscriptionExpiresAtIso: expTs.toISOString(),
        };
      });
      onInvites(list);
    },
    (err) => onError?.(err.message)
  );

  return () => {
    unsubUsers();
    unsubInvites();
  };
}

export async function adminAssignPlanInFirestore(
  email: string,
  planCode: PlanCode,
  days: number,
  existingUid?: string
): Promise<void> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Geçerli bir kullanıcı e-postası giriniz.');
  }

  const resolvedPlan: PlanCode = isAdminEmail(cleanEmail) ? 'admin' : planCode;
  const validDays = Math.max(1, Math.min(3650, Math.trunc(days || 30)));
  const role: 'admin' | 'user' = resolvedPlan === 'admin' ? 'admin' : 'user';
  const dailyLimit = dailyLimitForPlan(resolvedPlan);
  const planName = planNameForCode(resolvedPlan);
  const expiresTs = Timestamp.fromMillis(Date.now() + validDays * 86400 * 1000);
  const adminUid = firebaseAuth.currentUser?.uid ?? 'admin';

  // Save/update invite record (applied automatically if user signs in later)
  await setDoc(doc(firestoreDb, 'invites', cleanEmail), {
    email: cleanEmail,
    planCode: resolvedPlan,
    planName,
    role,
    dailyLimit,
    days: validDays,
    subscriptionExpiresAt: expiresTs,
    createdBy: adminUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // If user already exists in users collection, update immediately
  if (existingUid) {
    await updateDoc(doc(firestoreDb, 'users', existingUid), {
      role,
      planCode: resolvedPlan,
      planName,
      dailyLimit,
      usedToday: 0,
      subscriptionExpiresAt: expiresTs,
      updatedAt: serverTimestamp(),
    });
  }
}

export async function adminDeleteInviteInFirestore(email: string): Promise<void> {
  await deleteDoc(doc(firestoreDb, 'invites', email.trim().toLowerCase()));
}
