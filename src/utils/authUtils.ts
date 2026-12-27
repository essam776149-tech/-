import type { PermissionKey, ScreenId, UserProfile, UserRole } from '../types';

export const SANDBOX_SCHOOL_ID = 'school_test_sandbox';
export const TEST_TEACHER_USER_ID = 'user_test_teacher';
export const PBKDF2_ITERATIONS = 120_000;
export const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours max lifetime
export const SESSION_INACTIVITY_MS = 120 * 60 * 1000; // 2 hours inactivity timeout
export const MAX_LOGIN_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MS = 5 * 60 * 1000; // 5 minutes cooldown

const SESSION_KEY = 'golden_prep_active_session_v2';
const ATTEMPTS_KEY = 'golden_prep_login_attempts_v1';
const DIAGNOSTICS_KEY = 'golden_prep_diagnostics_v1';

export const ROLE_LABELS: Record<UserRole, string> = {
  owner: 'المالك العام للمنصة (Owner)',
  developer: 'مطور النظام (Developer)',
  admin_tester: 'مختبر إداري (Admin Tester)',
  admin: 'إدارة المدرسة (Admin)',
  supervisor: 'مشرف تربوي (Supervisor)',
  teacher: 'معلم (Teacher)',
};

export const PERMISSION_LABELS: Record<PermissionKey, string> = {
  manage_curriculum: 'إدارة المناهج والصفوف والكتب',
  import_books: 'استيراد الكتب والمناهج وفهرستها',
  create_prep: 'إنشاء وتعديل التحضيرات والمحتوى التعليمي',
  approve_prep: 'مراجعة واعتماد التحضيرات التربوية',
  manage_question_bank: 'إدارة وبناء بنوك الأسئلة',
  create_exams: 'إنشاء الاختبارات وتوليد النماذج',
  manage_school: 'إدارة بوابة المدرسة والأعضاء',
  manage_users: 'إدارة حسابات المعلمين والصلاحيات',
  export_data: 'تصدير الملفات والنسخ الاحتياطي',
  dev_diagnostics: 'سجلات التشخيص الفني والأخطاء والتحديثات',
  manage_ownership: 'صلاحيات المالك العام وحوكمة المنصة',
};

export const ALL_PERMISSIONS: PermissionKey[] = Object.keys(PERMISSION_LABELS) as PermissionKey[];

export const DEFAULT_PERMISSIONS_BY_ROLE: Record<UserRole, PermissionKey[]> = {
  owner: [...ALL_PERMISSIONS],
  developer: ['dev_diagnostics', 'manage_curriculum', 'create_prep', 'export_data'],
  admin_tester: [
    'manage_curriculum',
    'import_books',
    'create_prep',
    'approve_prep',
    'manage_question_bank',
    'create_exams',
    'export_data',
  ],
  admin: [
    'manage_curriculum',
    'import_books',
    'create_prep',
    'approve_prep',
    'manage_question_bank',
    'create_exams',
    'manage_school',
    'manage_users',
    'export_data',
  ],
  supervisor: [
    'manage_curriculum',
    'import_books',
    'create_prep',
    'approve_prep',
    'manage_question_bank',
    'create_exams',
    'manage_school',
    'export_data',
  ],
  teacher: [
    'manage_curriculum',
    'import_books',
    'create_prep',
    'manage_question_bank',
    'create_exams',
    'export_data',
  ],
};

export function isPrivilegedRole(role: UserRole): boolean {
  return role === 'owner' || role === 'developer' || role === 'admin_tester';
}

export function isSandboxUser(user: UserProfile | null | undefined): boolean {
  if (!user) return false;
  return Boolean(
    user.isTestAccount ||
      user.role === 'admin_tester' ||
      user.sandboxSchoolId === SANDBOX_SCHOOL_ID ||
      user.schoolId === SANDBOX_SCHOOL_ID
  );
}

export function hasPermission(user: UserProfile | null | undefined, perm: PermissionKey): boolean {
  if (!user || user.isActive === false) return false;
  // Strict Owner exclusivity: only 'owner' has manage_ownership or automatic bypass
  if (user.role === 'owner') return true;
  if (perm === 'manage_ownership') return false;

  const list =
    user.permissions && user.permissions.length > 0
      ? user.permissions
      : DEFAULT_PERMISSIONS_BY_ROLE[user.role] ?? DEFAULT_PERMISSIONS_BY_ROLE.teacher;

  // Developer never holds implicit full school-admin or user-secret control unless explicitly scoped
  return list.includes(perm);
}

export function enforceRolePermissionBounds(
  role: UserRole,
  permissions?: PermissionKey[]
): PermissionKey[] {
  const base = permissions && permissions.length > 0 ? permissions : DEFAULT_PERMISSIONS_BY_ROLE[role];
  if (role === 'owner') return [...ALL_PERMISSIONS];
  const disallowedForNonOwner = new Set<PermissionKey>(['manage_ownership']);
  if (role !== 'developer') {
    disallowedForNonOwner.add('dev_diagnostics');
  }
  if (role === 'teacher') {
    disallowedForNonOwner.add('manage_users');
    disallowedForNonOwner.add('manage_school');
    disallowedForNonOwner.add('approve_prep');
  }
  return Array.from(new Set(base.filter((p) => !disallowedForNonOwner.has(p))));
}

export function canAccessScreen(user: UserProfile | null | undefined, screen: ScreenId): boolean {
  if (!user || user.isActive === false) return false;
  if (user.role === 'owner') return true;

  switch (screen) {
    case 'teachers-admin':
      // Owner, School Admin (manage_users), or Developer (diagnostics view only)
      return hasPermission(user, 'manage_users') || hasPermission(user, 'dev_diagnostics');
    case 'backup':
      // Prevent sandbox test accounts from replacing real device data via backup restore
      if (isSandboxUser(user) && user.role !== 'admin_tester') return false;
      return hasPermission(user, 'export_data');
    case 'delete-account':
      // Test sandbox accounts must use sandbox reset instead of purging the real device
      if (isSandboxUser(user)) return false;
      return true;
    case 'supervision':
      return hasPermission(user, 'approve_prep') || hasPermission(user, 'create_prep');
    case 'about':
    case 'workspace':
      return true;
    default:
      return true;
  }
}

export function sanitizeUserForDisplay(user: UserProfile): Omit<UserProfile, 'passwordHash' | 'passwordSalt' | 'resetCodeHint'> {
  const { passwordHash: _h, passwordSalt: _s, resetCodeHint: _r, ...safe } = user;
  return safe;
}

export function validateEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export function validatePhone(phone: string): boolean {
  const digits = phone.replace(/[\s\-()+]/g, '');
  return digits.length >= 7 && digits.length <= 15 && /^\d+$/.test(digits);
}

export function validateUsername(username: string): boolean {
  return /^[a-zA-Z0-9._\u0621-\u064A-]{3,32}$/.test(username.trim());
}

const WEAK_DENY_LIST = new Set([
  '123',
  '1234',
  '12345',
  '123456',
  '12345678',
  '000000',
  'password',
  'admin',
  'qwerty',
  'abcdef',
]);

export function validatePasswordPolicy(
  password: string,
  options?: { isPrivileged?: boolean; allowDevSeed123?: boolean }
): { ok: boolean; message?: string } {
  const clean = password ?? '';
  if (options?.allowDevSeed123 && clean === '123') {
    return { ok: true };
  }
  if (WEAK_DENY_LIST.has(clean.toLowerCase()) || clean === '123') {
    return { ok: false, message: 'كلمة المرور ضعيفة جداً أو شائعة ومرفوضة أمنياً.' };
  }
  if (options?.isPrivileged) {
    if (clean.length < 12) {
      return { ok: false, message: 'الحسابات القيادية والتجريبية الإدارية تتطلب كلمة مرور من 12 خانة على الأقل.' };
    }
    const hasUpper = /[A-Z]/.test(clean);
    const hasLower = /[a-z]/.test(clean);
    const hasDigit = /\d/.test(clean);
    const hasSymbol = /[^A-Za-z0-9]/.test(clean);
    if (!hasUpper || !hasLower || !hasDigit || !hasSymbol) {
      return {
        ok: false,
        message: 'يجب أن تحتوي كلمة المرور القيادية على أحرف كبيرة وصغيرة وأرقام ورمز خاص.',
      };
    }
    return { ok: true };
  }

  if (clean.length < 8) {
    return { ok: false, message: 'يجب أن تتكون كلمة المرور من 8 أحرف وأرقام على الأقل.' };
  }
  const hasLetter = /[a-zA-Z\u0621-\u064A]/.test(clean);
  const hasDigit = /\d/.test(clean);
  if (!hasLetter || !hasDigit) {
    return { ok: false, message: 'يجب أن تجمع كلمة المرور بين الحروف والأرقام لرفع مستوى الحماية.' };
  }
  return { ok: true };
}

export function generateSalt(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const arr = new Uint8Array(16);
    crypto.getRandomValues(arr);
    return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  throw new Error('Secure cryptographic RNG (crypto.getRandomValues) is required.');
}

export function generateStrongRandomPassword(length = 18): string {
  if (typeof crypto === 'undefined' || typeof crypto.getRandomValues !== 'function') {
    throw new Error('Secure cryptographic RNG (crypto.getRandomValues) is unavailable.');
  }
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%&*_-+=';
  const all = upper + lower + digits + symbols;

  const pick = (pool: string) => {
    const buf = new Uint32Array(1);
    const limit = Math.floor(0xffffffff / pool.length) * pool.length;
    let r = 0;
    do {
      crypto.getRandomValues(buf);
      r = buf[0];
    } while (r >= limit);
    return pool[r % pool.length];
  };

  const chars = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  while (chars.length < Math.max(14, length)) {
    chars.push(pick(all));
  }

  // Fisher-Yates shuffle with CSPRNG
  for (let i = chars.length - 1; i > 0; i--) {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    const j = buf[0] % (i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return chars.join('');
}

function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function deterministicFallbackHash(input: string): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(16, '0');
}

async function computeLegacySha256(password: string, salt: string): Promise<string> {
  const payload = `${salt}::${password}`;
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
      const data = new TextEncoder().encode(payload);
      const digest = await crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
    }
  } catch {
    // Fallback below
  }
  return `fb_${deterministicFallbackHash(payload)}`;
}

async function computePbkdf2(password: string, salt: string, iterations = PBKDF2_ITERATIONS): Promise<string> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: enc.encode(salt),
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  const hex = Array.from(new Uint8Array(derived), (b) => b.toString(16).padStart(2, '0')).join('');
  return `pbkdf2_v1$${iterations}$${hex}`;
}

export async function hashPassword(password: string, salt: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    try {
      return await computePbkdf2(password, salt, PBKDF2_ITERATIONS);
    } catch {
      // Fallback only if PBKDF2 is unavailable in environment
    }
  }
  return computeLegacySha256(password, salt);
}

export function needsPasswordRehash(expectedHash: string | undefined): boolean {
  if (!expectedHash) return true;
  return !expectedHash.startsWith('pbkdf2_v1$');
}

export async function verifyPassword(
  password: string,
  salt: string | undefined,
  expectedHash: string | undefined
): Promise<boolean> {
  if (!expectedHash) return false;
  const safeSalt = salt ?? '';
  if (expectedHash.startsWith('pbkdf2_v1$')) {
    const parts = expectedHash.split('$');
    const iterations = Number(parts[1]) || PBKDF2_ITERATIONS;
    try {
      const computed = await computePbkdf2(password, safeSalt, iterations);
      return constantTimeEquals(computed, expectedHash);
    } catch {
      return false;
    }
  }
  // Backward-compatible legacy salted SHA-256 verification
  const legacy = await computeLegacySha256(password, safeSalt);
  return constantTimeEquals(legacy, expectedHash);
}

// =========================================================
// Session Management (Token Nonce + TTL + Inactivity Guard)
// =========================================================
export interface SessionTokenRecord {
  userId: string;
  sessionNonce: string;
  issuedAt: number;
  lastActiveAt: number;
}

export function createSessionRecord(userId: string, nowMs = Date.now()): SessionTokenRecord {
  let nonce = `ses_${nowMs}`;
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const arr = new Uint8Array(12);
    crypto.getRandomValues(arr);
    nonce = Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  const rec: SessionTokenRecord = {
    userId,
    sessionNonce: nonce,
    issuedAt: nowMs,
    lastActiveAt: nowMs,
  };
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(rec));
  } catch {
    // ignore storage errors
  }
  return rec;
}

export function validateSessionToken(
  raw: string | null,
  nowMs = Date.now()
): { valid: boolean; record: SessionTokenRecord | null; reason?: 'missing' | 'expired' | 'inactive' } {
  if (!raw) return { valid: false, record: null, reason: 'missing' };
  try {
    // Backward compatibility: older bare userId format -> treat as valid once on load then upgrade
    if (!raw.startsWith('{')) {
      return {
        valid: true,
        record: { userId: raw, sessionNonce: 'legacy', issuedAt: nowMs, lastActiveAt: nowMs },
      };
    }
    const parsed = JSON.parse(raw) as Partial<SessionTokenRecord>;
    if (!parsed.userId || !parsed.issuedAt || !parsed.lastActiveAt) {
      return { valid: false, record: null, reason: 'missing' };
    }
    if (nowMs - parsed.issuedAt > SESSION_TTL_MS) {
      return { valid: false, record: null, reason: 'expired' };
    }
    if (nowMs - parsed.lastActiveAt > SESSION_INACTIVITY_MS) {
      return { valid: false, record: null, reason: 'inactive' };
    }
    return {
      valid: true,
      record: {
        userId: parsed.userId,
        sessionNonce: parsed.sessionNonce || 'active',
        issuedAt: parsed.issuedAt,
        lastActiveAt: parsed.lastActiveAt,
      },
    };
  } catch {
    return { valid: false, record: null, reason: 'missing' };
  }
}

export function readValidSessionRecord(nowMs = Date.now()): {
  valid: boolean;
  record: SessionTokenRecord | null;
  reason?: 'missing' | 'expired' | 'inactive';
} {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    const res = validateSessionToken(raw, nowMs);
    if (!res.valid && raw) {
      localStorage.removeItem(SESSION_KEY);
    }
    return res;
  } catch {
    return { valid: false, record: null, reason: 'missing' };
  }
}

export function touchSessionRecord(nowMs = Date.now()): boolean {
  const res = readValidSessionRecord(nowMs);
  if (!res.valid || !res.record) return false;
  try {
    const updated: SessionTokenRecord = { ...res.record, lastActiveAt: nowMs };
    localStorage.setItem(SESSION_KEY, JSON.stringify(updated));
  } catch {
    // ignore
  }
  return true;
}

export function clearSessionRecord(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
}

// =========================================================
// Brute-Force Rate Limiting
// =========================================================
interface AttemptRecord {
  count: number;
  lockedUntil: number;
}

function readAttemptsMap(): Record<string, AttemptRecord> {
  try {
    const raw = localStorage.getItem(ATTEMPTS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, AttemptRecord>) : {};
  } catch {
    return {};
  }
}

function writeAttemptsMap(map: Record<string, AttemptRecord>): void {
  try {
    localStorage.setItem(ATTEMPTS_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function checkBruteForceLock(
  identifier: string,
  nowMs = Date.now()
): { locked: boolean; remainingSeconds: number } {
  const key = identifier.trim().toLowerCase();
  if (!key) return { locked: false, remainingSeconds: 0 };
  const map = readAttemptsMap();
  const entry = map[key];
  if (!entry || !entry.lockedUntil) return { locked: false, remainingSeconds: 0 };
  if (nowMs >= entry.lockedUntil) {
    delete map[key];
    writeAttemptsMap(map);
    return { locked: false, remainingSeconds: 0 };
  }
  return {
    locked: true,
    remainingSeconds: Math.max(1, Math.ceil((entry.lockedUntil - nowMs) / 1000)),
  };
}

export function recordFailedLoginAttempt(
  identifier: string,
  nowMs = Date.now()
): { count: number; locked: boolean; remainingSeconds: number } {
  const key = identifier.trim().toLowerCase();
  if (!key) return { count: 0, locked: false, remainingSeconds: 0 };
  const map = readAttemptsMap();
  const prev = map[key] ?? { count: 0, lockedUntil: 0 };
  const nextCount = prev.count + 1;
  const shouldLock = nextCount >= MAX_LOGIN_ATTEMPTS;
  const lockedUntil = shouldLock ? nowMs + LOCKOUT_DURATION_MS : 0;
  map[key] = { count: nextCount, lockedUntil };
  writeAttemptsMap(map);
  return {
    count: nextCount,
    locked: shouldLock,
    remainingSeconds: shouldLock ? Math.ceil(LOCKOUT_DURATION_MS / 1000) : 0,
  };
}

export function clearFailedLoginAttempts(identifier: string): void {
  const key = identifier.trim().toLowerCase();
  if (!key) return;
  const map = readAttemptsMap();
  if (map[key]) {
    delete map[key];
    writeAttemptsMap(map);
  }
}

// =========================================================
// Redacted Technical Diagnostics Logger (Owner + Developer)
// =========================================================
export interface DiagnosticLogEntry {
  id: string;
  level: 'info' | 'warn' | 'error' | 'security';
  area: string;
  message: string;
  createdAt: string;
}

export function redactSecrets(input: string): string {
  return String(input || '')
    .replace(/AIza[0-9A-Za-z_-]{15,}/g, '[REDACTED_KEY]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED_TOKEN]')
    .replace(/(password|passcode|secret|salt|hash|apiKey)["']?\s*[:=]\s*["']?[^\s"',}]+/gi, '$1=[REDACTED]')
    .replace(/pbkdf2_v1\$[0-9]+\$[0-9a-f]+/gi, '[REDACTED_HASH]');
}

export function appendDiagnosticLog(
  level: DiagnosticLogEntry['level'],
  area: string,
  message: string
): void {
  try {
    const existing = getDiagnosticLogs();
    const entry: DiagnosticLogEntry = {
      id: `diag_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      level,
      area,
      message: redactSecrets(message).slice(0, 500),
      createdAt: new Date().toISOString(),
    };
    localStorage.setItem(DIAGNOSTICS_KEY, JSON.stringify([entry, ...existing].slice(0, 80)));
  } catch {
    // ignore storage errors
  }
}

export function getDiagnosticLogs(): DiagnosticLogEntry[] {
  try {
    const raw = localStorage.getItem(DIAGNOSTICS_KEY);
    return raw ? (JSON.parse(raw) as DiagnosticLogEntry[]) : [];
  } catch {
    return [];
  }
}

export function clearDiagnosticLogs(): void {
  try {
    localStorage.removeItem(DIAGNOSTICS_KEY);
  } catch {
    // ignore
  }
}
