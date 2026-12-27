const DB_NAME = 'golden_lesson_prep_db';
const DB_VERSION = 3;

export const STORE_NAMES = [
  'users',
  'settings',
  'curricula',
  'books',
  'units',
  'lessons',
  'lessonPreps',
  'worksheets',
  'posters',
  'conceptMaps',
  'summaries',
  'exams',
  'questionBanks',
  'studyPlans',
  'schools',
  'notifications',
  'syncQueue',
  'auditLogs',
  'occasions',
  'artifactVersions',
  'pedagogicalTemplates',
  'achievementLogs',
] as const;

export type StoreName = (typeof STORE_NAMES)[number];

let dbPromise: Promise<IDBDatabase> | null = null;

export function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      // Non-destructive store creation: never deletes existing stores or user data on upgrade
      for (const storeName of STORE_NAMES) {
        if (!db.objectStoreNames.contains(storeName)) {
          const store = db.createObjectStore(storeName, { keyPath: 'id' });
          if (storeName === 'lessonPreps') {
            store.createIndex('lessonTitle', 'lessonTitle', { unique: false });
            store.createIndex('updatedAt', 'updatedAt', { unique: false });
          }
          if (storeName === 'lessons') {
            store.createIndex('title', 'title', { unique: false });
            store.createIndex('unitId', 'unitId', { unique: false });
          }
          if (storeName === 'auditLogs') {
            store.createIndex('entityId', 'entityId', { unique: false });
          }
          if (storeName === 'artifactVersions') {
            store.createIndex('recordId', 'recordId', { unique: false });
            store.createIndex('storeName', 'storeName', { unique: false });
          }
        }
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error('فشل فتح قاعدة البيانات المحلية IndexedDB'));
    };
  });

  return dbPromise;
}

export async function dbGetAll<T>(storeName: StoreName): Promise<T[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as T[]) ?? []);
    req.onerror = () => reject(req.error);
  });
}

export async function dbGet<T>(storeName: StoreName, id: string): Promise<T | undefined> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.get(id);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

export async function dbPut<T extends { id: string }>(storeName: StoreName, item: T): Promise<T> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.put(item);
    req.onsuccess = () => resolve(item);
    req.onerror = () => reject(req.error);
  });
}

export async function dbBulkPut<T extends { id: string }>(storeName: StoreName, items: T[]): Promise<void> {
  if (items.length === 0) return;
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    for (const item of items) {
      store.put(item);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function dbDelete(storeName: StoreName, id: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function dbClearStore(storeName: StoreName): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.clear();
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function exportFullBackupPayload(): Promise<Record<string, unknown>> {
  const stores: Record<string, unknown[]> = {};
  for (const name of STORE_NAMES) {
    if (name === 'syncQueue') continue;
    const records = await dbGetAll<Record<string, unknown>>(name);
    // Security rule: never include API keys, password hashes, salts, or lock credentials in backups
    if (name === 'settings') {
      stores[name] = records.map((rec) => {
        const clone = { ...rec };
        if (clone.firebaseConfig && typeof clone.firebaseConfig === 'object') {
          clone.firebaseConfig = {
            ...(clone.firebaseConfig as Record<string, unknown>),
            apiKey: '',
          };
        }
        return clone;
      });
    } else if (name === 'users') {
      stores[name] = records.map((rec) => {
        const clone = { ...rec };
        delete clone.passwordHash;
        delete clone.passwordSalt;
        delete clone.resetCodeHint;
        delete clone.failedLoginAttempts;
        delete clone.lockedUntil;
        return clone;
      });
    } else {
      stores[name] = records;
    }
  }
  return {
    app: 'دفتر التحضير الذكي',
    version: '2.0.0',
    schemaVersion: DB_VERSION,
    exportedAt: new Date().toISOString(),
    stores,
  };
}

export async function importFullBackupPayload(
  payload: Record<string, unknown>,
  mode: 'merge' | 'replace'
): Promise<{ importedCounts: Record<string, number> }> {
  if (!payload || typeof payload !== 'object' || !payload.stores || typeof payload.stores !== 'object') {
    throw new Error('ملف النسخة الاحتياطية غير صالح أو يفتقر إلى بنية المخازن.');
  }

  const storesObj = payload.stores as Record<string, unknown[]>;
  const importedCounts: Record<string, number> = {};
  const existingUsersBeforeImport = await dbGetAll<Record<string, unknown>>('users');
  const existingUserById = new Map(
    existingUsersBeforeImport.map((u) => [String(u.id), u])
  );

  for (const storeName of STORE_NAMES) {
    if (storeName === 'syncQueue') continue;
    const rows = storesObj[storeName];
    if (!Array.isArray(rows)) continue;

    if (mode === 'replace') {
      await dbClearStore(storeName);
    }

    const validRows = rows.filter(
      (r): r is { id: string } => typeof r === 'object' && r !== null && typeof (r as { id?: unknown }).id === 'string'
    );

    if (storeName === 'settings') {
      // Preserve local secrets & adminBootstrapFinalized lock if already finalized
      const existingDefault = await dbGet<Record<string, unknown>>('settings', 'default');
      const sanitized = validRows.map((row) => {
        const r = { ...row } as Record<string, unknown>;
        delete r.geminiApiKey;
        if (existingDefault?.adminBootstrapFinalized) {
          r.adminBootstrapFinalized = true;
          r.adminBootstrapAt = existingDefault.adminBootstrapAt ?? r.adminBootstrapAt;
        }
        return r as { id: string };
      });
      await dbBulkPut(storeName, sanitized);
      importedCounts[storeName] = sanitized.length;
    } else if (storeName === 'users') {
      // Preserve local credential hashes/salts & enforce safe defaults if restored from sanitized backup
      const sanitizedUsers = validRows.map((row) => {
        const incomingUser = { ...row } as Record<string, unknown>;
        const prevUser = existingUserById.get(String(incomingUser.id));
        if (prevUser) {
          if (!incomingUser.passwordHash && prevUser.passwordHash) {
            incomingUser.passwordHash = prevUser.passwordHash;
            incomingUser.passwordSalt = prevUser.passwordSalt;
            incomingUser.resetCodeHint = prevUser.resetCodeHint;
          }
          // Never allow backup import to downgrade or hijack an active owner role silently
          if (prevUser.role === 'owner' && incomingUser.role !== 'owner') {
            incomingUser.role = 'owner';
          }
        } else if (incomingUser.username === 'test_teacher' || incomingUser.id === 'user_test_teacher') {
          // Safe guard: imported test_teacher starts requiring password review
          incomingUser.mustChangePassword = true;
        }
        return incomingUser as { id: string };
      });
      await dbBulkPut(storeName, sanitizedUsers);
      importedCounts[storeName] = sanitizedUsers.length;
    } else {
      await dbBulkPut(storeName, validRows);
      importedCounts[storeName] = validRows.length;
    }
  }

  return { importedCounts };
}

export async function saveArtifactVersionSnapshot(
  storeName: string,
  recordId: string,
  label: string,
  snapshot: Record<string, unknown>,
  savedBy: string
): Promise<{
  id: string;
  storeName: string;
  recordId: string;
  versionNumber: number;
  label: string;
  snapshot: Record<string, unknown>;
  savedBy: string;
  createdAt: string;
}> {
  const existing = await dbGetAll<{
    id: string;
    storeName: string;
    recordId: string;
    versionNumber: number;
  }>('artifactVersions');
  const matching = existing.filter((v) => v.storeName === storeName && v.recordId === recordId);
  const nextVersion = matching.reduce((max, v) => Math.max(max, v.versionNumber || 0), 0) + 1;
  const entry = {
    id: `ver_${storeName}_${recordId}_${nextVersion}_${Date.now()}`,
    storeName,
    recordId,
    versionNumber: nextVersion,
    label,
    snapshot: JSON.parse(JSON.stringify(snapshot)) as Record<string, unknown>,
    savedBy,
    createdAt: new Date().toISOString(),
  };
  await dbPut('artifactVersions', entry);
  return entry;
}
