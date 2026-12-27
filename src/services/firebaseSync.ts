import { initializeApp, getApps, deleteApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  onAuthStateChanged,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  collection,
  doc,
  getDocs,
  setDoc,
  deleteDoc,
  getDocFromServer,
  serverTimestamp,
  type Firestore,
} from 'firebase/firestore';
import firebaseAppletConfig from '../../firebase-applet-config.json';
import { dbBulkPut, dbDelete, dbGetAll, dbPut, type StoreName } from '../db/indexedDb';
import type { FirebaseCustomConfig, SyncQueueItem } from '../types';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
  };
}

let activeApp: FirebaseApp | null = null;
let activeAuth: Auth | null = null;
let activeDb: Firestore | null = null;
let activeConfigKey = '';
let bootConnectionTested = false;

export function getProvisionedFirebaseConfig(): FirebaseCustomConfig | null {
  if (!firebaseAppletConfig?.apiKey || !firebaseAppletConfig?.projectId || !firebaseAppletConfig?.appId) {
    return null;
  }
  return {
    enabled: true,
    apiKey: firebaseAppletConfig.apiKey,
    authDomain: firebaseAppletConfig.authDomain || `${firebaseAppletConfig.projectId}.firebaseapp.com`,
    projectId: firebaseAppletConfig.projectId,
    storageBucket: firebaseAppletConfig.storageBucket || `${firebaseAppletConfig.projectId}.firebasestorage.app`,
    messagingSenderId: firebaseAppletConfig.messagingSenderId || '',
    appId: firebaseAppletConfig.appId,
    firestoreDatabaseId: firebaseAppletConfig.firestoreDatabaseId || '(default)',
  };
}

export function resolveEffectiveFirebaseConfig(custom?: FirebaseCustomConfig): FirebaseCustomConfig | null {
  if (custom && custom.enabled && custom.apiKey.trim() && custom.projectId.trim() && custom.appId.trim()) {
    return custom;
  }
  if (custom && custom.enabled === false && custom.projectId.trim()) {
    return null;
  }
  return getProvisionedFirebaseConfig();
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: activeAuth?.currentUser?.uid ?? null,
      email: activeAuth?.currentUser?.email ?? null,
      emailVerified: activeAuth?.currentUser?.emailVerified ?? null,
      isAnonymous: activeAuth?.currentUser?.isAnonymous ?? null,
      tenantId: activeAuth?.currentUser?.tenantId ?? null,
    },
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function isFirebaseConfigured(config?: FirebaseCustomConfig): boolean {
  return Boolean(resolveEffectiveFirebaseConfig(config));
}

export function getPrimaryFirebaseAppSync(): FirebaseApp | null {
  return activeApp;
}

export function getPrimaryFirebaseAuthSync(): Auth | null {
  return activeAuth;
}

export function getPrimaryFirestoreSync(): Firestore | null {
  return activeDb;
}

export async function initOptionalFirebase(config?: FirebaseCustomConfig): Promise<{
  ready: boolean;
  app: FirebaseApp | null;
  auth: Auth | null;
  db: Firestore | null;
  error?: string;
}> {
  const effective = resolveEffectiveFirebaseConfig(config);
  if (!effective) {
    return { ready: false, app: null, auth: null, db: null };
  }

  const nextKey = `${effective.projectId}:${effective.apiKey}:${effective.firestoreDatabaseId ?? '(default)'}`;
  if (activeApp && activeAuth && activeDb && activeConfigKey === nextKey) {
    return { ready: true, app: activeApp, auth: activeAuth, db: activeDb };
  }

  try {
    if (activeApp && activeConfigKey !== nextKey) {
      await deleteApp(activeApp).catch(() => undefined);
      activeApp = null;
      activeAuth = null;
      activeDb = null;
      bootConnectionTested = false;
    }

    const existingDefault = getApps().find((a) => a.name === '[DEFAULT]');
    let app: FirebaseApp;
    if (existingDefault && activeConfigKey === nextKey) {
      app = existingDefault;
    } else {
      if (existingDefault) {
        await deleteApp(existingDefault).catch(() => undefined);
      }
      app = initializeApp({
        apiKey: effective.apiKey.trim(),
        authDomain: effective.authDomain.trim() || `${effective.projectId.trim()}.firebaseapp.com`,
        projectId: effective.projectId.trim(),
        storageBucket: effective.storageBucket.trim() || `${effective.projectId.trim()}.firebasestorage.app`,
        messagingSenderId: effective.messagingSenderId.trim(),
        appId: effective.appId.trim(),
      });
    }

    const dbId = effective.firestoreDatabaseId?.trim();
    let firestore: Firestore;
    try {
      const fsSettings = {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      };
      firestore =
        dbId && dbId !== '(default)'
          ? initializeFirestore(app, fsSettings, dbId)
          : initializeFirestore(app, fsSettings);
    } catch {
      firestore = dbId && dbId !== '(default)' ? getFirestore(app, dbId) : getFirestore(app);
    }

    const auth = getAuth(app);
    activeApp = app;
    activeAuth = auth;
    activeDb = firestore;
    activeConfigKey = nextKey;

    if (!bootConnectionTested) {
      bootConnectionTested = true;
      void testFirebaseConnection(firestore);
    }

    return { ready: true, app, auth, db: firestore };
  } catch (err) {
    return {
      ready: false,
      app: null,
      auth: null,
      db: null,
      error: err instanceof Error ? err.message : 'فشل تهيئة Firebase',
    };
  }
}

export async function testFirebaseConnection(db: Firestore): Promise<{ ok: boolean; message: string }> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return { ok: true, message: 'تم الاتصال بقاعدة بيانات Firestore بنجاح.' };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('the client is offline')) {
      return { ok: false, message: 'فشل الاتصال: العميل غير متصل أو إعدادات المشروع غير صحيحة.' };
    }
    if (msg.includes('Missing or insufficient permissions')) {
      return { ok: true, message: 'خادم Firestore متصل وقواعد الأمان مفعلة بنجاح.' };
    }
    return { ok: false, message: `تعذر الوصول إلى Firestore: ${msg}` };
  }
}

export async function signInWithGoogleOptional(auth: Auth): Promise<User> {
  const provider = new GoogleAuthProvider();
  const result = await signInWithPopup(auth, provider);
  return result.user;
}

export async function registerWithEmailOptional(
  auth: Auth,
  email: string,
  password: string
): Promise<User> {
  const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
  return result.user;
}

export async function signInWithEmailOptional(
  auth: Auth,
  email: string,
  password: string
): Promise<User> {
  const result = await signInWithEmailAndPassword(auth, email.trim(), password);
  return result.user;
}

export async function sendPasswordResetOptional(auth: Auth, email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function signOutOptional(auth: Auth): Promise<void> {
  await signOut(auth);
}

export function subscribeOptionalAuth(auth: Auth, cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

export async function enqueueSyncOperation(
  storeName: string,
  recordId: string,
  operation: 'upsert' | 'delete',
  payload?: unknown
): Promise<void> {
  const existing = await dbGetAll<SyncQueueItem>('syncQueue');
  const duplicate = existing.find(
    (q) =>
      q.storeName === storeName &&
      q.recordId === recordId &&
      (q.status === 'pending' || q.status === 'failed' || q.status === 'conflict')
  );
  const now = new Date().toISOString();
  const item: SyncQueueItem = {
    id: duplicate?.id ?? `sync_${storeName}_${recordId}_${Date.now()}`,
    storeName,
    recordId,
    operation,
    payload,
    forceOverwrite: false,
    attempts: duplicate?.attempts ?? 0,
    status: 'pending',
    createdAt: duplicate?.createdAt ?? now,
    updatedAt: now,
  };
  await dbPut('syncQueue', item);
}

export const SYNCABLE_USER_COLLECTIONS = [
  'lessonPreps',
  'worksheets',
  'posters',
  'conceptMaps',
  'summaries',
  'exams',
  'curricula',
  'questionBanks',
  'studyPlans',
] as const;

const SYNCABLE_SET = new Set<string>(SYNCABLE_USER_COLLECTIONS);

function getCollectionDocPath(storeName: string, recordId: string, uid: string): string {
  return storeName === 'curricula' || storeName === 'questionBanks'
    ? `${storeName}/${recordId}`
    : `users/${uid}/${storeName}/${recordId}`;
}

export async function flushSyncQueue(
  db: Firestore,
  user: User
): Promise<{ processed: number; failed: number; conflicts: number; lastError?: string }> {
  const queue = await dbGetAll<SyncQueueItem>('syncQueue');
  const runnable = queue.filter((q) => q.status === 'pending' || q.status === 'failed');
  let processed = 0;
  let failed = 0;
  let conflicts = 0;
  let lastError: string | undefined;

  for (const item of runnable) {
    if (!SYNCABLE_SET.has(item.storeName)) {
      await dbDelete('syncQueue', item.id);
      continue;
    }

    const docPath = getCollectionDocPath(item.storeName, item.recordId, user.uid);
    const docRef = doc(db, docPath);

    try {
      await dbPut('syncQueue', { ...item, status: 'syncing', updatedAt: new Date().toISOString() });

      // Conflict detection: compare remote updatedAt vs local payload updatedAt unless forced
      if (item.operation === 'upsert' && !item.forceOverwrite && item.payload && typeof item.payload === 'object') {
        try {
          const remoteSnap = await getDocFromServer(docRef);
          if (remoteSnap.exists()) {
            const remoteData = remoteSnap.data() as Record<string, unknown>;
            const remoteUpdated = typeof remoteData.updatedAt === 'string' ? remoteData.updatedAt : '';
            const localUpdated = String((item.payload as Record<string, unknown>).updatedAt ?? item.updatedAt ?? '');
            if (remoteUpdated && localUpdated) {
              const remoteMs = Date.parse(remoteUpdated);
              const localMs = Date.parse(localUpdated);
              // If cloud copy is strictly newer by > 2s, flag conflict cleanly
              if (Number.isFinite(remoteMs) && Number.isFinite(localMs) && remoteMs - localMs > 2000) {
                conflicts += 1;
                await dbPut('syncQueue', {
                  ...item,
                  status: 'conflict',
                  remoteUpdatedAt: remoteUpdated,
                  remoteSnapshot: remoteData,
                  lastError: 'تعارض نسخ: توجد نسخة أحدث على السحابة من تعديلك المحلي.',
                  updatedAt: new Date().toISOString(),
                });
                continue;
              }
            }
          }
        } catch {
          // If server read skipped/not found, proceed with write
        }
      }

      if (item.operation === 'delete') {
        await deleteDoc(docRef);
      } else if (item.payload && typeof item.payload === 'object') {
        const cleanPayload = sanitizeForFirestore(item.payload as Record<string, unknown>, user.uid);
        await setDoc(docRef, cleanPayload, { merge: true });
      }
      await dbDelete('syncQueue', item.id);
      processed += 1;
    } catch (err) {
      failed += 1;
      lastError = err instanceof Error ? err.message : String(err);
      await dbPut('syncQueue', {
        ...item,
        attempts: item.attempts + 1,
        status: 'failed',
        lastError,
        updatedAt: new Date().toISOString(),
      });
    }
  }

  return { processed, failed, conflicts, lastError };
}

function sanitizeForFirestore(obj: Record<string, unknown>, uid: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined) continue;
    // Never push base64 images > 250KB or API keys to Firestore
    if (typeof v === 'string' && v.startsWith('data:') && v.length > 250_000) continue;
    if (k.toLowerCase().includes('apikey') || k.toLowerCase().includes('password')) continue;
    out[k] = v;
  }
  out.ownerUid = uid;
  out.syncedAt = serverTimestamp();
  return out;
}

export async function resolveQueueConflictKeepLocal(itemId: string): Promise<void> {
  const all = await dbGetAll<SyncQueueItem>('syncQueue');
  const updated = all.map((q) =>
    q.id === itemId
      ? {
          ...q,
          status: 'pending' as const,
          forceOverwrite: true,
          lastError: undefined,
          updatedAt: new Date().toISOString(),
        }
      : q
  );
  await dbBulkPut('syncQueue', updated);
}

export async function resolveQueueConflictUseCloud(itemId: string): Promise<boolean> {
  const all = await dbGetAll<SyncQueueItem>('syncQueue');
  const target = all.find((q) => q.id === itemId);
  if (!target || !target.remoteSnapshot) return false;
  if (!SYNCABLE_SET.has(target.storeName)) return false;

  const { syncedAt: _s, ownerUid: _o, ...cleanSnapshot } = target.remoteSnapshot;
  const restored = {
    ...cleanSnapshot,
    id: target.recordId,
  };
  await dbPut(target.storeName as StoreName, restored);
  await dbDelete('syncQueue', target.id);
  return true;
}

export async function retrySyncQueueItem(itemId: string): Promise<void> {
  const all = await dbGetAll<SyncQueueItem>('syncQueue');
  const updated = all.map((q) =>
    q.id === itemId
      ? { ...q, status: 'pending' as const, lastError: undefined, updatedAt: new Date().toISOString() }
      : q
  );
  await dbBulkPut('syncQueue', updated);
}

export async function discardSyncQueueItem(itemId: string): Promise<void> {
  await dbDelete('syncQueue', itemId);
}

export async function enqueueAllLocalForSync(): Promise<number> {
  let enqueued = 0;
  for (const storeName of SYNCABLE_USER_COLLECTIONS) {
    const records = await dbGetAll<{ id: string }>(storeName as StoreName);
    for (const rec of records) {
      await enqueueSyncOperation(storeName, rec.id, 'upsert', rec);
      enqueued += 1;
    }
  }
  return enqueued;
}

export async function pullUserCloudRecords(
  db: Firestore,
  user: User
): Promise<{ pulled: number; conflicts: number }> {
  let pulled = 0;
  let conflicts = 0;

  for (const storeName of SYNCABLE_USER_COLLECTIONS) {
    const colPath =
      storeName === 'curricula' || storeName === 'questionBanks'
        ? storeName
        : `users/${user.uid}/${storeName}`;

    try {
      const snap = await getDocs(collection(db, colPath));
      const localRows = await dbGetAll<Record<string, unknown>>(storeName as StoreName);
      const localMap = new Map(localRows.map((r) => [String(r.id), r]));

      for (const d of snap.docs) {
        const remoteData = d.data() as Record<string, unknown>;
        const { syncedAt: _s, ownerUid: _o, ...cleanRemote } = remoteData;
        const recordId = String(cleanRemote.id ?? d.id);
        const local = localMap.get(recordId);

        if (!local) {
          await dbPut(storeName as StoreName, { ...cleanRemote, id: recordId });
          pulled += 1;
          continue;
        }

        const remoteMs = Date.parse(String(cleanRemote.updatedAt ?? ''));
        const localMs = Date.parse(String(local.updatedAt ?? ''));
        if (Number.isFinite(remoteMs) && (!Number.isFinite(localMs) || remoteMs > localMs + 2000)) {
          await dbPut(storeName as StoreName, { ...cleanRemote, id: recordId });
          pulled += 1;
        } else if (Number.isFinite(localMs) && Number.isFinite(remoteMs) && localMs > remoteMs + 2000) {
          await enqueueSyncOperation(storeName, recordId, 'upsert', local);
          conflicts += 1;
        }
      }
    } catch {
      // Skip collections blocked by permission or uncreated yet
    }
  }
  return { pulled, conflicts };
}
