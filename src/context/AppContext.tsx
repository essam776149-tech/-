import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import type { User as FirebaseUser } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';
import {
  dbBulkPut,
  dbDelete,
  dbGet,
  dbGetAll,
  dbPut,
  saveArtifactVersionSnapshot,
  type StoreName,
} from '../db/indexedDb';
import {
  discardSyncQueueItem,
  enqueueAllLocalForSync,
  enqueueSyncOperation,
  flushSyncQueue,
  initOptionalFirebase,
  isFirebaseConfigured,
  pullUserCloudRecords,
  registerWithEmailOptional,
  resolveQueueConflictKeepLocal,
  resolveQueueConflictUseCloud,
  retrySyncQueueItem,
  sendPasswordResetOptional,
  signInWithEmailOptional,
  signInWithGoogleOptional,
  signOutOptional,
  subscribeOptionalAuth,
} from '../services/firebaseSync';
import { clearWorkspaceAccessToken } from '../services/googleWorkspace';
import type {
  AchievementLog,
  ArtifactVersion,
  AuditLogEntry,
  BookResource,
  ConceptMap,
  CurriculumLesson,
  CurriculumNode,
  CurriculumUnit,
  EducationalPoster,
  EducationalSummary,
  ExamDocument,
  LessonPrep,
  PedagogicalTemplate,
  QuestionItem,
  SchoolNotification,
  SchoolWorkspace,
  ScreenId,
  StudyPlanEntry,
  SyncQueueItem,
  SyncState,
  TeacherSettings,
  UserProfile,
  UserRole,
  Worksheet,
  YemenOccasion,
} from '../types';
import {
  appendDiagnosticLog,
  checkBruteForceLock,
  clearFailedLoginAttempts,
  clearSessionRecord,
  createSessionRecord,
  DEFAULT_PERMISSIONS_BY_ROLE,
  enforceRolePermissionBounds,
  generateSalt,
  generateStrongRandomPassword,
  hashPassword,
  hasPermission,
  isPrivilegedRole,
  isSandboxUser,
  needsPasswordRehash,
  PBKDF2_ITERATIONS,
  readValidSessionRecord,
  recordFailedLoginAttempt,
  SANDBOX_SCHOOL_ID,
  TEST_TEACHER_USER_ID,
  touchSessionRecord,
  validateEmail,
  validatePasswordPolicy,
  validatePhone,
  validateUsername,
  verifyPassword,
} from '../utils/authUtils';
import { DEFAULT_YEMEN_OCCASIONS } from '../utils/dateTime';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

export interface RegisterAccountInput {
  fullName: string;
  username: string;
  email: string;
  phone: string;
  schoolName: string;
  specialty: string;
  stageName: string;
  grades: string[];
  role: UserRole;
  password: string;
  resetCodeHint: string;
}

export interface BootstrapCredentialItem {
  role: 'owner' | 'developer' | 'admin_tester';
  label: string;
  username: string;
  email: string;
  password: string;
}

export interface ActiveLessonContext {
  lessonId?: string;
  prepId?: string;
  subject?: string;
  stage?: string;
  grade?: string;
  unit?: string;
  lessonTitle?: string;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const BOOTSTRAP_LOCK_KEY = 'golden_prep_bootstrap_finalized_v1';
const INITIAL_ACCOUNTS_SEED_KEY = 'smart_prep_initial_accounts_seeded_v1';

// Pre-computed salted PBKDF2-SHA256 digests (120,000 iterations) for initial accounts.
// Must be rotated immediately upon first login via ForcePasswordChangeGate.
const INITIAL_STANDARD_ACCOUNTS: {
  id: string;
  username: string;
  email: string;
  fullName: string;
  role: UserRole;
  salt: string;
  hash: string;
}[] = [
  {
    id: 'user_owner_primary',
    username: 'owner',
    email: 'owner@smartprep.local',
    fullName: 'المالك العام للمنصة',
    role: 'owner',
    salt: '08e642eaa9b60c1b66b12d480b9d8c52',
    hash: 'pbkdf2_v1$120000$e930c26d11f3721a77e14138017fad09057819b5d17b24847039c26f1b526621',
  },
  {
    id: 'user_admin_primary',
    username: 'admin',
    email: 'admin@smartprep.local',
    fullName: 'مدير النظام والمدرسة',
    role: 'admin',
    salt: '1235444e171bddd9eade2c3642020afa',
    hash: 'pbkdf2_v1$120000$a830ff044f7d9eb27a40571f0087a6808035384d201af092554760eed941f2f6',
  },
  {
    id: 'user_teacher_primary',
    username: 'teacher',
    email: 'teacher@smartprep.local',
    fullName: 'معلم المادة',
    role: 'teacher',
    salt: 'e16df298272292abefa54a21260a852f',
    hash: 'pbkdf2_v1$120000$ab9ffce17ec31eb704fa20babbbb5e16376acd2e0b240908bccfac7e25a07fc3',
  },
];

const DEFAULT_SETTINGS: TeacherSettings = {
  id: 'default',
  teacherName: '',
  schoolName: '',
  schoolLogoDataUrl: '',
  autoApplySchoolBranding: true,
  primarySubject: '',
  stageName: '',
  gradeName: '',
  sectionName: '',
  academicYear: '1447-1448 هـ / 2026-2027 م',
  semesterName: 'الفصل الدراسي الأول',
  supervisorName: '',
  principalName: '',
  vicePrincipalName: '',
  mentorName: '',
  headOfDeptName: '',
  defaultPeriodMinutes: 45,
  hijriOffsetDays: 0,
  clock24h: false,
  workDays: [0, 1, 2, 3, 4],
  weeklySchedule: [],
  dailyTasks: [],
  notificationsEnabled: false,
  printHeaderColor: '#0F4C5C',
  printBwMode: false,
  themeMode: 'light',
  fontScale: 1,
  autoSyncEnabled: false,
  updatedAt: new Date().toISOString(),
};

const DEFAULT_LOCAL_USER: UserProfile = {
  id: 'local_user',
  displayName: 'مستخدم محلي',
  role: 'teacher',
  permissions: DEFAULT_PERMISSIONS_BY_ROLE.teacher,
  subjects: [],
  grades: [],
  isActive: true,
  isLocalOnly: true,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

interface AppContextValue {
  loading: boolean;
  isAuthenticated: boolean;
  activeScreen: ScreenId;
  setActiveScreen: (screen: ScreenId) => void;
  canGoBack: boolean;
  goBackScreen: () => void;
  refreshTick: number;
  refreshCurrentView: () => Promise<void>;
  activeLessonContext: ActiveLessonContext | null;
  setActiveLessonContext: (ctx: ActiveLessonContext | null) => void;
  isOnline: boolean;
  syncState: SyncState;
  syncQueue: SyncQueueItem[];
  triggerSyncNow: () => Promise<void>;
  pushAllLocalToCloud: () => Promise<void>;
  pullFromCloudNow: () => Promise<void>;
  resolveSyncConflictKeepLocal: (itemId: string) => Promise<void>;
  resolveSyncConflictUseCloud: (itemId: string) => Promise<void>;
  retrySyncItem: (itemId: string) => Promise<void>;
  discardSyncItem: (itemId: string) => Promise<void>;
  firebaseUser: FirebaseUser | null;
  firebaseDb: Firestore | null;
  loginWithGoogle: () => Promise<void>;
  logoutGoogle: () => Promise<void>;

  // Auth & Accounts
  users: UserProfile[];
  isAdminBootstrapFinalized: boolean;
  runAdminBootstrap: () => Promise<{
    ok: boolean;
    message: string;
    credentials?: BootstrapCredentialItem[];
  }>;
  reauthenticateCurrentUser: (password: string) => Promise<{ ok: boolean; message: string }>;
  changeOwnPassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<{ ok: boolean; message: string }>;
  ownerManageAccount: (
    targetUserId: string,
    reauthPassword: string,
    action:
      | { type: 'toggle_active'; active: boolean; newPassword?: string }
      | { type: 'update_role_permissions'; role: UserRole; permissions: UserProfile['permissions'] }
      | { type: 'rotate_password'; newPassword?: string; generateRandom?: boolean }
  ) => Promise<{ ok: boolean; message: string; generatedPassword?: string }>;
  createManagedAccount: (
    reauthPassword: string,
    input: {
      fullName: string;
      username: string;
      email: string;
      phone?: string;
      schoolName?: string;
      specialty?: string;
      role: UserRole;
      password?: string;
    }
  ) => Promise<{ ok: boolean; message: string; generatedPassword?: string }>;
  resetTestTeacherSandboxData: () => Promise<{ ok: boolean; removedCount: number; message: string }>;
  loginWithCredentials: (identifier: string, password: string) => Promise<{ ok: boolean; message: string }>;
  registerAccount: (input: RegisterAccountInput) => Promise<{ ok: boolean; message: string }>;
  resetAccountPassword: (
    identifier: string,
    verificationText: string,
    newPassword: string
  ) => Promise<{ ok: boolean; message: string }>;
  logoutSession: () => Promise<void>;
  completeLegacyProfileAuth: (input: RegisterAccountInput) => Promise<{ ok: boolean; message: string }>;

  // PWA
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  promptInstall: () => Promise<boolean>;
  swUpdateReady: boolean;
  applySwUpdate: () => void;

  // Data collections
  settings: TeacherSettings;
  updateSettings: (patch: Partial<TeacherSettings>) => Promise<void>;
  currentUser: UserProfile;
  setCurrentUserRole: (role: UserRole) => Promise<void>;
  updateCurrentUser: (patch: Partial<UserProfile>) => Promise<void>;

  curricula: CurriculumNode[];
  units: CurriculumUnit[];
  lessons: CurriculumLesson[];
  books: BookResource[];
  lessonPreps: LessonPrep[];
  worksheets: Worksheet[];
  posters: EducationalPoster[];
  conceptMaps: ConceptMap[];
  summaries: EducationalSummary[];
  exams: ExamDocument[];
  questionBanks: QuestionItem[];
  studyPlans: StudyPlanEntry[];
  schools: SchoolWorkspace[];
  notifications: SchoolNotification[];
  auditLogs: AuditLogEntry[];
  occasions: YemenOccasion[];
  artifactVersions: ArtifactVersion[];
  pedagogicalTemplates: PedagogicalTemplate[];
  achievementLogs: AchievementLog[];

  activePrepId: string | null;
  setActivePrepId: (id: string | null) => void;

  saveRecord: <T extends { id: string }>(
    store: StoreName,
    record: T,
    audit?: Omit<AuditLogEntry, 'id' | 'createdAt'>
  ) => Promise<T>;
  saveVersionedRecord: <T extends { id: string }>(
    store: StoreName,
    record: T,
    versionLabel: string,
    audit?: Omit<AuditLogEntry, 'id' | 'createdAt'>
  ) => Promise<T>;
  restoreArtifactVersion: (versionId: string) => Promise<boolean>;
  deleteRecord: (
    store: StoreName,
    id: string,
    audit?: Omit<AuditLogEntry, 'id' | 'createdAt'>
  ) => Promise<void>;
  reloadAllData: () => Promise<void>;

  toasts: ToastMessage[];
  notify: (type: ToastMessage['type'], text: string) => void;
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [loading, setLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    return readValidSessionRecord().valid;
  });
  const [activeScreen, setActiveScreenState] = useState<ScreenId>(() => {
    const param = new URLSearchParams(window.location.search).get('view') as ScreenId | null;
    return param || 'dashboard';
  });
  const [screenHistory, setScreenHistory] = useState<ScreenId[]>([]);
  const [refreshTick, setRefreshTick] = useState(0);
  const [activeLessonContext, setActiveLessonContext] = useState<ActiveLessonContext | null>(null);
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [syncState, setSyncState] = useState<SyncState>('local_only');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const setActiveScreen = useCallback((nextScreen: ScreenId) => {
    setActiveScreenState((prev) => {
      if (prev === nextScreen) return prev;
      setScreenHistory((hist) => [...hist.slice(-19), prev]);
      return nextScreen;
    });
  }, []);

  const goBackScreen = useCallback(() => {
    setScreenHistory((hist) => {
      if (hist.length === 0) {
        setActiveScreenState(isAuthenticated ? 'dashboard' : 'dashboard');
        return hist;
      }
      const prev = hist[hist.length - 1];
      setActiveScreenState(prev);
      return hist.slice(0, -1);
    });
  }, [isAuthenticated]);

  // Stores
  const [settings, setSettings] = useState<TeacherSettings>(DEFAULT_SETTINGS);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [currentUser, setCurrentUser] = useState<UserProfile>(DEFAULT_LOCAL_USER);
  const [curricula, setCurricula] = useState<CurriculumNode[]>([]);
  const [units, setUnits] = useState<CurriculumUnit[]>([]);
  const [lessons, setLessons] = useState<CurriculumLesson[]>([]);
  const [books, setBooks] = useState<BookResource[]>([]);
  const [lessonPreps, setLessonPreps] = useState<LessonPrep[]>([]);
  const [worksheets, setWorksheets] = useState<Worksheet[]>([]);
  const [posters, setPosters] = useState<EducationalPoster[]>([]);
  const [conceptMaps, setConceptMaps] = useState<ConceptMap[]>([]);
  const [summaries, setSummaries] = useState<EducationalSummary[]>([]);
  const [exams, setExams] = useState<ExamDocument[]>([]);
  const [questionBanks, setQuestionBanks] = useState<QuestionItem[]>([]);
  const [studyPlans, setStudyPlans] = useState<StudyPlanEntry[]>([]);
  const [schools, setSchools] = useState<SchoolWorkspace[]>([]);
  const [notifications, setNotifications] = useState<SchoolNotification[]>([]);
  const [syncQueue, setSyncQueue] = useState<SyncQueueItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [occasions, setOccasions] = useState<YemenOccasion[]>([]);
  const [artifactVersions, setArtifactVersions] = useState<ArtifactVersion[]>([]);
  const [pedagogicalTemplates, setPedagogicalTemplates] = useState<PedagogicalTemplate[]>([]);
  const [achievementLogs, setAchievementLogs] = useState<AchievementLog[]>([]);
  const [activePrepId, setActivePrepId] = useState<string | null>(null);

  // Firebase optional
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [firebaseDb, setFirebaseDb] = useState<Firestore | null>(null);

  // PWA
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [swUpdateReady, setSwUpdateReady] = useState(false);
  const [updateSwFn, setUpdateSwFn] = useState<((reloadPage?: boolean) => Promise<void>) | null>(null);

  const notify = useCallback((type: ToastMessage['type'], text: string) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const reloadAllData = useCallback(async () => {
    const [
      settingsRows,
      usersRows,
      curriculaRows,
      unitsRows,
      lessonsRows,
      booksRows,
      prepsRows,
      worksheetsRows,
      postersRows,
      mapsRows,
      summariesRows,
      examsRows,
      bankRows,
      plansRows,
      schoolsRows,
      notifRows,
      queueRows,
      logsRows,
      occasionsRows,
      versionsRows,
      templatesRows,
      achievementsRows,
    ] = await Promise.all([
      dbGetAll<TeacherSettings>('settings'),
      dbGetAll<UserProfile>('users'),
      dbGetAll<CurriculumNode>('curricula'),
      dbGetAll<CurriculumUnit>('units'),
      dbGetAll<CurriculumLesson>('lessons'),
      dbGetAll<BookResource>('books'),
      dbGetAll<LessonPrep>('lessonPreps'),
      dbGetAll<Worksheet>('worksheets'),
      dbGetAll<EducationalPoster>('posters'),
      dbGetAll<ConceptMap>('conceptMaps'),
      dbGetAll<EducationalSummary>('summaries'),
      dbGetAll<ExamDocument>('exams'),
      dbGetAll<QuestionItem>('questionBanks'),
      dbGetAll<StudyPlanEntry>('studyPlans'),
      dbGetAll<SchoolWorkspace>('schools'),
      dbGetAll<SchoolNotification>('notifications'),
      dbGetAll<SyncQueueItem>('syncQueue'),
      dbGetAll<AuditLogEntry>('auditLogs'),
      dbGetAll<YemenOccasion>('occasions'),
      dbGetAll<ArtifactVersion>('artifactVersions'),
      dbGetAll<PedagogicalTemplate>('pedagogicalTemplates'),
      dbGetAll<AchievementLog>('achievementLogs'),
    ]);

    const loadedSettings = settingsRows.find((s) => s.id === 'default') ?? DEFAULT_SETTINGS;
    if (settingsRows.length === 0) {
      await dbPut('settings', loadedSettings);
    }
    setSettings(loadedSettings);

    if (usersRows.length === 0) {
      await dbPut('users', DEFAULT_LOCAL_USER);
      usersRows.push(DEFAULT_LOCAL_USER);
    }

    // One-time non-overwriting initial accounts seed (owner, admin, teacher) using salted PBKDF2 digests
    let seededOnceFlag = false;
    try {
      seededOnceFlag = localStorage.getItem(INITIAL_ACCOUNTS_SEED_KEY) === 'true';
    } catch {
      seededOnceFlag = false;
    }
    if (!seededOnceFlag) {
      const nowIso = new Date().toISOString();
      let seededAny = false;
      for (const def of INITIAL_STANDARD_ACCOUNTS) {
        const exists = usersRows.some(
          (u) =>
            u.id === def.id ||
            (u.username && u.username.toLowerCase() === def.username) ||
            (def.role === 'owner' && u.role === 'owner')
        );
        if (!exists) {
          const seededProfile: UserProfile = {
            id: def.id,
            displayName: def.fullName,
            fullName: def.fullName,
            username: def.username,
            email: def.email,
            phone: '',
            schoolName: loadedSettings.schoolName || 'إدارة المنصة',
            specialty: 'التعليم والإدارة',
            stageName: 'جميع المراحل',
            role: def.role,
            permissions: DEFAULT_PERMISSIONS_BY_ROLE[def.role],
            subjects: [],
            grades: [],
            passwordHash: def.hash,
            passwordSalt: def.salt,
            passwordUpdatedAt: nowIso,
            mustChangePassword: true,
            createdVia: 'bootstrap',
            isActive: true,
            isLocalOnly: true,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          await dbPut('users', seededProfile);
          usersRows.push(seededProfile);
        }
      }
      try {
        localStorage.setItem(INITIAL_ACCOUNTS_SEED_KEY, 'true');
      } catch {
        // ignore
      }
    }

    // Seed isolated test_teacher sandbox account safely if absent (never exposes weak defaults in PROD)
    const isProd = Boolean(import.meta.env?.PROD);
    let currentSchoolsRows = schoolsRows;
    if (!currentSchoolsRows.some((s) => s.id === SANDBOX_SCHOOL_ID)) {
      const nowIso = new Date().toISOString();
      const sandboxSchool: SchoolWorkspace = {
        id: SANDBOX_SCHOOL_ID,
        name: 'مدرسة التجارب المعزولة (بيئة الاختبار)',
        joinCode: 'SANDBOX',
        ownerId: 'system_sandbox',
        members: [],
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await dbPut('schools', sandboxSchool);
      currentSchoolsRows = [...currentSchoolsRows, sandboxSchool];
    }

    if (!usersRows.some((u) => u.id === TEST_TEACHER_USER_ID || u.username === 'test_teacher')) {
      const nowIso = new Date().toISOString();
      const testSalt = generateSalt();
      const initialSecret = generateStrongRandomPassword(20);
      const testHash = await hashPassword(initialSecret, testSalt);
      const testTeacherProfile: UserProfile = {
        id: TEST_TEACHER_USER_ID,
        displayName: 'معلم تجريبي',
        fullName: 'معلم تجريبي',
        username: 'test_teacher',
        email: 'test.teacher@example.com',
        phone: '770000000',
        schoolName: 'مدرسة التجارب المعزولة (بيئة الاختبار)',
        specialty: 'التربية والتعليم العام',
        stageName: 'المرحلة الابتدائية',
        role: 'teacher',
        permissions: DEFAULT_PERMISSIONS_BY_ROLE.teacher,
        schoolId: SANDBOX_SCHOOL_ID,
        sandboxSchoolId: SANDBOX_SCHOOL_ID,
        subjects: ['العلوم'],
        grades: ['الصف الرابع الابتدائي'],
        passwordHash: testHash,
        passwordSalt: testSalt,
        passwordUpdatedAt: nowIso,
        mustChangePassword: true,
        isTestAccount: true,
        isActive: !isProd,
        isLocalOnly: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await dbPut('users', testTeacherProfile);
      usersRows.push(testTeacherProfile);
    }

    setUsers(usersRows);

    const sessionCheck = readValidSessionRecord();
    const sessionUserId = sessionCheck.valid && sessionCheck.record ? sessionCheck.record.userId : null;

    const matchedSessionUser = sessionUserId ? usersRows.find((u) => u.id === sessionUserId) : undefined;
    const activeAccount =
      matchedSessionUser ??
      usersRows.find((u) => u.id === 'local_user') ??
      usersRows[0] ??
      DEFAULT_LOCAL_USER;

    if (!sessionUserId || !matchedSessionUser || matchedSessionUser.isActive === false) {
      if (sessionUserId) {
        clearSessionRecord();
      }
      setIsAuthenticated(false);
    } else if (
      sessionCheck.record &&
      localStorage.getItem('golden_prep_active_session_v2') &&
      !localStorage.getItem('golden_prep_active_session_v2')!.startsWith('{')
    ) {
      // Upgrade legacy session token format cleanly
      createSessionRecord(matchedSessionUser.id);
    }
    setCurrentUser(activeAccount);

    if (occasionsRows.length === 0) {
      await dbBulkPut('occasions', DEFAULT_YEMEN_OCCASIONS);
      setOccasions(DEFAULT_YEMEN_OCCASIONS);
    } else {
      setOccasions(occasionsRows);
    }

    setCurricula(curriculaRows.sort((a, b) => a.order - b.order));
    setUnits(unitsRows.sort((a, b) => a.order - b.order));
    setLessons(lessonsRows.sort((a, b) => a.order - b.order));
    setBooks(booksRows);
    setLessonPreps(prepsRows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
    setWorksheets(worksheetsRows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
    setPosters(postersRows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
    setConceptMaps(mapsRows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
    setSummaries(summariesRows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
    setExams(examsRows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
    setQuestionBanks(bankRows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
    setStudyPlans(plansRows);
    setSchools(currentSchoolsRows);
    setNotifications(notifRows.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    setSyncQueue(queueRows);
    setAuditLogs(logsRows.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    setArtifactVersions(versionsRows.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    setPedagogicalTemplates(templatesRows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
    setAchievementLogs(achievementsRows.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
  }, []);

  useEffect(() => {
    reloadAllData()
      .catch((err) => {
        console.error(err);
        notify('error', 'تعذر تهيئة قاعدة البيانات المحلية.');
      })
      .finally(() => setLoading(false));
  }, [reloadAllData, notify]);

  // Apply Theme + Font scale
  useEffect(() => {
    const root = document.documentElement;
    const applyDark = (dark: boolean) => {
      root.classList.toggle('dark', dark);
    };

    if (settings.themeMode === 'dark') {
      applyDark(true);
    } else if (settings.themeMode === 'light') {
      applyDark(false);
    } else {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      applyDark(mq.matches);
      const handler = (e: MediaQueryListEvent) => applyDark(e.matches);
      mq.addEventListener('change', handler);
      return () => mq.removeEventListener('change', handler);
    }
  }, [settings.themeMode]);

  useEffect(() => {
    document.documentElement.style.setProperty('--app-font-scale', String(settings.fontScale || 1));
  }, [settings.fontScale]);

  // Online / Offline listeners + Session TTL & Inactivity timeout guard
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    const onActivity = () => {
      if (isAuthenticated) {
        touchSessionRecord();
      }
    };
    window.addEventListener('click', onActivity);
    window.addEventListener('keydown', onActivity);

    const sessionWatcher = window.setInterval(() => {
      if (!isAuthenticated) return;
      const check = readValidSessionRecord();
      if (!check.valid) {
        clearSessionRecord();
        setIsAuthenticated(false);
        appendDiagnosticLog('security', 'session', `Session ended due to ${check.reason ?? 'expiry'}`);
        notify('info', 'انتهت مدة الجلسة لعدم النشاط أو انتهاء الصلاحية، يرجى تسجيل الدخول مجدداً.');
      }
    }, 60_000);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('click', onActivity);
      window.removeEventListener('keydown', onActivity);
      window.clearInterval(sessionWatcher);
    };
  }, [isAuthenticated, notify]);

  // PWA install & Service Worker update registration
  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(standalone);
    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      notify('success', 'تم تثبيت تطبيق دفتر التحضير الذكي على جهازك بنجاح.');
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);

    try {
      const updateSW = registerSW({
        immediate: true,
        onNeedRefresh() {
          setSwUpdateReady(true);
        },
        onOfflineReady() {
          // Offline ready
        },
      });
      setUpdateSwFn(() => updateSW);
    } catch {
      // Dev fallback
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, [notify]);

  // Optional Firebase Init & Auth
  useEffect(() => {
    let unsubAuth: (() => void) | undefined;
    (async () => {
      if (!isFirebaseConfigured(settings.firebaseConfig)) {
        setFirebaseDb(null);
        setFirebaseUser(null);
        setSyncState(isOnline ? 'local_only' : 'offline');
        return;
      }
      const res = await initOptionalFirebase(settings.firebaseConfig);
      if (res.ready && res.auth && res.db) {
        setFirebaseDb(res.db);
        unsubAuth = subscribeOptionalAuth(res.auth, (user) => {
          setFirebaseUser(user);
          if (!isOnline) setSyncState('offline');
          else if (user) setSyncState('synced');
          else setSyncState('local_only');
        });
      } else {
        setFirebaseDb(null);
        setSyncState('error');
      }
    })();

    return () => {
      if (unsubAuth) unsubAuth();
    };
  }, [settings.firebaseConfig, isOnline]);

  useEffect(() => {
    if (!isOnline) {
      setSyncState('offline');
      return;
    }
    if (!isFirebaseConfigured(settings.firebaseConfig) || !firebaseUser) {
      setSyncState('local_only');
      return;
    }
    if (syncQueue.some((q) => q.status === 'conflict')) {
      setSyncState('conflict');
    } else if (syncQueue.some((q) => q.status === 'failed')) {
      setSyncState('error');
    } else if (syncQueue.some((q) => q.status === 'syncing')) {
      setSyncState('syncing');
    } else {
      setSyncState('synced');
    }
  }, [isOnline, settings.firebaseConfig, firebaseUser, syncQueue]);

  const refreshCurrentView = useCallback(async () => {
    await reloadAllData();
    setRefreshTick((t) => t + 1);
    notify('info', 'تم تحديث البيانات والصفحة الحالية.');
  }, [reloadAllData, notify]);

  const triggerSyncNow = useCallback(async () => {
    if (!isOnline) {
      notify('error', 'الجهاز غير متصل بالإنترنت حالياً. تم حفظ تغييراتك محلياً في قائمة الانتظار.');
      return;
    }
    if (!firebaseDb || !firebaseUser) {
      notify('info', 'المزامنة السحابية جاهزة بمجرد تسجيل الدخول بحساب Google.');
      return;
    }
    setSyncState('syncing');
    const result = await flushSyncQueue(firebaseDb, firebaseUser);
    const nextQueue = await dbGetAll<SyncQueueItem>('syncQueue');
    setSyncQueue(nextQueue);
    if (result.conflicts > 0) {
      setSyncState('conflict');
      notify('error', `تم اكتشاف ${result.conflicts} تعارضات بين النسخة المحلية والسحابية. راجع طابور المزامنة في «النسخ الاحتياطي».`);
    } else if (result.failed > 0) {
      setSyncState('error');
      notify('error', `تعذرت مزامنة ${result.failed} عناصر: ${result.lastError ?? 'خطأ شبكة'}`);
    } else {
      setSyncState('synced');
      notify('success', result.processed > 0 ? `تمت مزامنة ${result.processed} عمليات بنجاح.` : 'جميع البيانات متزامنة.');
    }
  }, [isOnline, firebaseDb, firebaseUser, notify]);

  const pushAllLocalToCloud = useCallback(async () => {
    if (!firebaseDb || !firebaseUser) {
      notify('info', 'سجّل الدخول بحساب Google لتفعيل الرفع السحابي إلى Firebase.');
      return;
    }
    const count = await enqueueAllLocalForSync();
    await reloadAllData();
    if (count > 0) {
      await triggerSyncNow();
    } else {
      notify('info', 'لا توجد سجلات محلية إضافية للرفع.');
    }
  }, [firebaseDb, firebaseUser, reloadAllData, triggerSyncNow, notify]);

  const pullFromCloudNow = useCallback(async () => {
    if (!isOnline || !firebaseDb || !firebaseUser) {
      notify('error', 'يتطلب الجلب من السحابة اتصالاً نشطاً وحساب Google مسجلاً.');
      return;
    }
    setSyncState('syncing');
    const res = await pullUserCloudRecords(firebaseDb, firebaseUser);
    await reloadAllData();
    setSyncState(res.conflicts > 0 ? 'conflict' : 'synced');
    notify(
      res.conflicts > 0 ? 'info' : 'success',
      `تم جلب ${res.pulled} سجل من السحابة${res.conflicts > 0 ? `، مع رصد ${res.conflicts} تعديل محلي بحاجة للمزامنة` : ''}.`
    );
  }, [isOnline, firebaseDb, firebaseUser, reloadAllData, notify]);

  const resolveSyncConflictKeepLocal = useCallback(
    async (itemId: string) => {
      await resolveQueueConflictKeepLocal(itemId);
      await reloadAllData();
      if (isOnline && firebaseDb && firebaseUser) {
        await triggerSyncNow();
      } else {
        notify('info', 'تم اعتماد النسخة المحلية وإعادتها لطابور الرفع.');
      }
    },
    [reloadAllData, isOnline, firebaseDb, firebaseUser, triggerSyncNow, notify]
  );

  const resolveSyncConflictUseCloud = useCallback(
    async (itemId: string) => {
      const ok = await resolveQueueConflictUseCloud(itemId);
      await reloadAllData();
      notify(ok ? 'success' : 'error', ok ? 'تم اعتماد نسخة السحابة وتحديث البيانات المحلية.' : 'تعذر قراءة نسخة السحابة لهذا العنصر.');
    },
    [reloadAllData, notify]
  );

  const retrySyncItem = useCallback(
    async (itemId: string) => {
      await retrySyncQueueItem(itemId);
      await reloadAllData();
      if (isOnline && firebaseDb && firebaseUser) {
        await triggerSyncNow();
      }
    },
    [reloadAllData, isOnline, firebaseDb, firebaseUser, triggerSyncNow]
  );

  const discardSyncItem = useCallback(
    async (itemId: string) => {
      await discardSyncQueueItem(itemId);
      await reloadAllData();
      notify('info', 'تمت إزالة العملية من طابور المزامنة.');
    },
    [reloadAllData, notify]
  );

  useEffect(() => {
    if (isOnline && settings.autoSyncEnabled && firebaseDb && firebaseUser && syncQueue.some((q) => q.status === 'pending')) {
      triggerSyncNow();
    }
  }, [isOnline, settings.autoSyncEnabled, firebaseDb, firebaseUser, syncQueue, triggerSyncNow]);

  const updateSettings = useCallback(
    async (patch: Partial<TeacherSettings>) => {
      const next: TeacherSettings = {
        ...settings,
        ...patch,
        id: 'default',
        updatedAt: new Date().toISOString(),
      };
      await dbPut('settings', next);
      setSettings(next);
    },
    [settings]
  );

  const updateCurrentUser = useCallback(
    async (patch: Partial<UserProfile>) => {
      const next: UserProfile = {
        ...currentUser,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      await dbPut('users', next);
      setCurrentUser(next);
      setUsers((prev) => {
        const idx = prev.findIndex((u) => u.id === next.id);
        if (idx === -1) return [...prev, next];
        const copy = [...prev];
        copy[idx] = next;
        return copy;
      });
    },
    [currentUser]
  );

  const setCurrentUserRole = useCallback(
    async (role: UserRole) => {
      // Security fix: never allow unprivileged self-promotion; only 'owner' may adjust roles
      if (currentUser.role !== 'owner') {
        appendDiagnosticLog('security', 'rbac', `Blocked role escalation attempt to ${role} by ${currentUser.id}`);
        notify('error', 'تغيير الأدوار القيادية مقيد بالمستخدم المالك العام فقط وبعد إعادة التحقق.');
        return;
      }
      await updateCurrentUser({
        role,
        permissions: DEFAULT_PERMISSIONS_BY_ROLE[role],
      });
    },
    [currentUser.id, currentUser.role, notify, updateCurrentUser]
  );

  const activateSession = useCallback(
    async (account: UserProfile) => {
      const loginTs = new Date().toISOString();
      const updatedAccount: UserProfile = {
        ...account,
        lastLoginAt: loginTs,
        updatedAt: loginTs,
      };
      await dbPut('users', updatedAccount);
      setUsers((prev) => {
        const idx = prev.findIndex((u) => u.id === updatedAccount.id);
        if (idx === -1) return [...prev, updatedAccount];
        const copy = [...prev];
        copy[idx] = updatedAccount;
        return copy;
      });
      createSessionRecord(updatedAccount.id);
      setCurrentUser(updatedAccount);
      setIsAuthenticated(true);
      await updateSettings({
        teacherName: updatedAccount.fullName || updatedAccount.displayName || settings.teacherName,
        schoolName: updatedAccount.schoolName || settings.schoolName,
        primarySubject: updatedAccount.specialty || settings.primarySubject,
        stageName: updatedAccount.stageName || settings.stageName,
        gradeName: updatedAccount.grades?.[0] || settings.gradeName,
      });
    },
    [settings.teacherName, settings.schoolName, settings.primarySubject, settings.stageName, settings.gradeName, updateSettings]
  );

  const isAdminBootstrapFinalized = useMemo(() => {
    let localFlag = false;
    try {
      localFlag = localStorage.getItem(BOOTSTRAP_LOCK_KEY) === 'true';
    } catch {
      localFlag = false;
    }
    return Boolean(settings.adminBootstrapFinalized || localFlag || users.some((u) => u.role === 'owner'));
  }, [settings.adminBootstrapFinalized, users]);

  const runAdminBootstrap = useCallback(async (): Promise<{
    ok: boolean;
    message: string;
    credentials?: BootstrapCredentialItem[];
  }> => {
    const existingUsers = await dbGetAll<UserProfile>('users');
    const currentSettings = (await dbGet<TeacherSettings>('settings', 'default')) ?? settings;
    let localFlag = false;
    try {
      localFlag = localStorage.getItem(BOOTSTRAP_LOCK_KEY) === 'true';
    } catch {
      localFlag = false;
    }

    if (currentSettings.adminBootstrapFinalized || localFlag || existingUsers.some((u) => u.role === 'owner')) {
      appendDiagnosticLog('security', 'bootstrap', 'Rejected repeat admin bootstrap attempt after finalization.');
      return {
        ok: false,
        message: 'تمت التهيئة التأسيسية للحسابات القيادية مسبقاً، هذا الإجراء مقفل لمرة واحدة فقط ولا يمكن تكراره.',
      };
    }

    const now = new Date().toISOString();
    const defs: {
      id: string;
      slot: 'owner' | 'developer' | 'admin_tester';
      role: UserRole;
      label: string;
      fullName: string;
      username: string;
      email: string;
      schoolId?: string;
      sandboxSchoolId?: string;
      isTestAccount?: boolean;
    }[] = [
      {
        id: 'user_owner_root',
        slot: 'owner',
        role: 'owner',
        label: 'المالك العام للمنصة (Owner)',
        fullName: 'المالك العام للمنصة',
        username: 'owner',
        email: 'owner@golden-prep.local',
      },
      {
        id: 'user_developer_root',
        slot: 'developer',
        role: 'developer',
        label: 'مطور النظام (Developer)',
        fullName: 'مطور النظام',
        username: 'developer',
        email: 'developer@golden-prep.local',
      },
      {
        id: 'user_admin_tester',
        slot: 'admin_tester',
        role: 'admin_tester',
        label: 'حساب الاختبار الإداري (Admin Tester)',
        fullName: 'حساب الاختبار الإداري',
        username: 'admin_tester',
        email: 'admin.tester@golden-prep.local',
        schoolId: SANDBOX_SCHOOL_ID,
        sandboxSchoolId: SANDBOX_SCHOOL_ID,
        isTestAccount: true,
      },
    ];

    const createdCreds: BootstrapCredentialItem[] = [];
    const usedPasswords = new Set<string>();

    for (const def of defs) {
      let plainPassword = generateStrongRandomPassword(18);
      while (usedPasswords.has(plainPassword)) {
        plainPassword = generateStrongRandomPassword(18);
      }
      usedPasswords.add(plainPassword);
      const salt = generateSalt();
      const passwordHash = await hashPassword(plainPassword, salt);

      const profile: UserProfile = {
        id: def.id,
        displayName: def.fullName,
        fullName: def.fullName,
        username: def.username,
        email: def.email,
        phone: '',
        schoolName: def.sandboxSchoolId ? 'مدرسة التجارب المعزولة (بيئة الاختبار)' : settings.schoolName || 'إدارة المنصة',
        specialty: 'إدارة وتشغيل المنصة',
        stageName: 'جميع المراحل',
        role: def.role,
        permissions: DEFAULT_PERMISSIONS_BY_ROLE[def.role],
        schoolId: def.schoolId,
        sandboxSchoolId: def.sandboxSchoolId,
        subjects: [],
        grades: [],
        passwordHash,
        passwordSalt: salt,
        passwordUpdatedAt: now,
        mustChangePassword: false,
        isTestAccount: def.isTestAccount,
        bootstrapSlot: def.slot,
        isActive: true,
        isLocalOnly: true,
        createdAt: now,
        updatedAt: now,
      };
      await dbPut('users', profile);

      createdCreds.push({
        role: def.slot,
        label: def.label,
        username: def.username,
        email: def.email,
        password: plainPassword,
      });
    }

    await dbPut('settings', {
      ...currentSettings,
      id: 'default',
      adminBootstrapFinalized: true,
      adminBootstrapAt: now,
      updatedAt: now,
    });
    try {
      localStorage.setItem(BOOTSTRAP_LOCK_KEY, 'true');
    } catch {
      // ignore
    }

    await dbPut('auditLogs', {
      id: `audit_${Date.now()}_bootstrap`,
      entityType: 'user',
      entityId: 'user_owner_root',
      actorId: 'system_bootstrap',
      actorName: 'نظام التهيئة التأسيسية',
      actorRole: 'owner',
      action: 'admin_bootstrap_finalized',
      details: 'تم إنشاء الحسابات القيادية الثلاثة (owner, developer, admin_tester) بكلمات مرور عشوائية مستقلة وقفل التهيئة.',
      createdAt: now,
    });

    appendDiagnosticLog('security', 'bootstrap', 'Initial 3 privileged admin accounts provisioned and locked.');
    await reloadAllData();

    return {
      ok: true,
      message: 'تم توليد الحسابات القيادية الثلاثة بنجاح وتشفيرها عبر PBKDF2-SHA256. احفظ كلمات المرور الآن فلن تظهر مرة أخرى.',
      credentials: createdCreds,
    };
  }, [reloadAllData, settings]);

  const reauthenticateCurrentUser = useCallback(
    async (password: string): Promise<{ ok: boolean; message: string }> => {
      if (!currentUser.passwordHash) {
        return { ok: false, message: 'يرجى تأمين حسابك بكلمة مرور أولاً قبل تنفيذ الإجراءات الحساسة.' };
      }
      const valid = await verifyPassword(password, currentUser.passwordSalt, currentUser.passwordHash);
      if (!valid) {
        appendDiagnosticLog('security', 'reauth', `Failed re-authentication attempt for ${currentUser.id}`);
        return { ok: false, message: 'كلمة المرور الحالية غير صحيحة، تعذر تأكيد الهوية.' };
      }
      return { ok: true, message: 'تم تأكيد الهوية بنجاح.' };
    },
    [currentUser]
  );

  const changeOwnPassword = useCallback(
    async (currentPassword: string, newPassword: string): Promise<{ ok: boolean; message: string }> => {
      const reauth = await reauthenticateCurrentUser(currentPassword);
      if (!reauth.ok) return reauth;

      if (currentPassword === newPassword) {
        return { ok: false, message: 'يجب أن تختلف كلمة المرور الجديدة عن كلمة المرور الحالية.' };
      }
      const strength = validatePasswordPolicy(newPassword, {
        isPrivileged: isPrivilegedRole(currentUser.role),
      });
      if (!strength.ok) {
        return { ok: false, message: strength.message || 'كلمة المرور الجديدة ضعيفة.' };
      }

      const now = new Date().toISOString();
      const salt = generateSalt();
      const passwordHash = await hashPassword(newPassword, salt);
      const updated: UserProfile = {
        ...currentUser,
        passwordHash,
        passwordSalt: salt,
        mustChangePassword: false,
        passwordUpdatedAt: now,
        updatedAt: now,
      };
      await dbPut('users', updated);
      await dbPut('auditLogs', {
        id: `audit_${Date.now()}_pwchange`,
        entityType: 'user',
        entityId: updated.id,
        actorId: updated.id,
        actorName: updated.fullName || updated.displayName,
        actorRole: updated.role,
        action: 'password_changed',
        details: 'قام المستخدم بتحديث كلمة مروره عبر التحقق من كلمة المرور الحالية.',
        createdAt: now,
      });
      appendDiagnosticLog('security', 'auth', `Password rotated by ${updated.username || updated.id}`);
      await reloadAllData();
      return { ok: true, message: 'تم تحديث كلمة المرور بنجاح وتأمين الحساب.' };
    },
    [currentUser, reauthenticateCurrentUser, reloadAllData]
  );

  const ownerManageAccount = useCallback(
    async (
      targetUserId: string,
      reauthPassword: string,
      action:
        | { type: 'toggle_active'; active: boolean; newPassword?: string }
        | { type: 'update_role_permissions'; role: UserRole; permissions: UserProfile['permissions'] }
        | { type: 'rotate_password'; newPassword?: string; generateRandom?: boolean }
    ): Promise<{ ok: boolean; message: string; generatedPassword?: string }> => {
      const target = await dbGet<UserProfile>('users', targetUserId);
      if (!target) {
        return { ok: false, message: 'الحساب المستهدف غير موجود.' };
      }

      const isCurrentOwner = currentUser.role === 'owner';
      const isSchoolAdmin = currentUser.role === 'admin' && hasPermission(currentUser, 'manage_users');

      if (!isCurrentOwner && !isSchoolAdmin) {
        return { ok: false, message: 'لا تملك صلاحية إدارة الحسابات.' };
      }

      // Only Owner may modify Owner, Developer, Admin Tester, or test_teacher
      if (
        !isCurrentOwner &&
        (isPrivilegedRole(target.role) || target.isTestAccount)
      ) {
        appendDiagnosticLog('security', 'rbac', `Blocked non-owner ${currentUser.id} editing privileged/test user ${target.id}`);
        return { ok: false, message: 'التحكم في الحسابات القيادية أو حسابات الاختبار مقصور على المالك العام فقط.' };
      }

      const reauth = await reauthenticateCurrentUser(reauthPassword);
      if (!reauth.ok) return reauth;

      const now = new Date().toISOString();
      const isProd = Boolean(import.meta.env?.PROD);

      if (action.type === 'toggle_active') {
        if (target.role === 'owner') {
          return { ok: false, message: 'لا يمكن تعطيل حساب المالك العام للمنصة.' };
        }
        let nextPatch: Partial<UserProfile> = { isActive: action.active };
        if (action.active && target.isTestAccount && isProd) {
          // Mandatory security rule: enabling test_teacher in Production requires a new strong password
          const strength = validatePasswordPolicy(action.newPassword ?? '', { isPrivileged: false });
          if (!strength.ok) {
            return {
              ok: false,
              message:
                'في وضع الإنتاج يُمنع تفعيل الحساب التجريبي بكلمة المرور الافتراضية؛ أدخل كلمة مرور قوية جديدة أولاً.',
            };
          }
          const salt = generateSalt();
          const hash = await hashPassword(action.newPassword!, salt);
          nextPatch = {
            ...nextPatch,
            passwordHash: hash,
            passwordSalt: salt,
            mustChangePassword: true,
            passwordUpdatedAt: now,
          };
        }
        await dbPut('users', { ...target, ...nextPatch, updatedAt: now });
        await dbPut('auditLogs', {
          id: `audit_${Date.now()}_toggle`,
          entityType: 'user',
          entityId: target.id,
          actorId: currentUser.id,
          actorName: currentUser.fullName || currentUser.displayName,
          actorRole: currentUser.role,
          action: action.active ? 'activate_user' : 'disable_user',
          details: `${action.active ? 'تفعيل' : 'تعطيل'} حساب ${target.username || target.displayName}`,
          createdAt: now,
        });
        await reloadAllData();
        return { ok: true, message: action.active ? 'تم تفعيل الحساب بنجاح.' : 'تم تعطيل الحساب وإبطال وصوله.' };
      }

      if (action.type === 'update_role_permissions') {
        if (target.role === 'owner' && action.role !== 'owner') {
          return { ok: false, message: 'لا يمكن سحب دور المالك العام.' };
        }
        if (!isCurrentOwner && isPrivilegedRole(action.role)) {
          return { ok: false, message: 'منح الأدوار القيادية مقيد بالمالك العام فقط.' };
        }
        const boundedPerms = enforceRolePermissionBounds(action.role, action.permissions);
        await dbPut('users', {
          ...target,
          role: action.role,
          permissions: boundedPerms,
          updatedAt: now,
        });
        await reloadAllData();
        return { ok: true, message: 'تم تحديث الدور والصلاحيات التفصيلية بنجاح.' };
      }

      // Rotate / Reset password
      let plainNew = action.newPassword ?? '';
      if (action.generateRandom || !plainNew) {
        plainNew = generateStrongRandomPassword(18);
      } else {
        const policy = validatePasswordPolicy(plainNew, {
          isPrivileged: isPrivilegedRole(target.role),
        });
        if (!policy.ok) {
          return { ok: false, message: policy.message || 'كلمة المرور لا تحقق سياسة القوة.' };
        }
      }
      const salt = generateSalt();
      const passwordHash = await hashPassword(plainNew, salt);
      await dbPut('users', {
        ...target,
        passwordHash,
        passwordSalt: salt,
        mustChangePassword: target.role !== 'owner',
        failedLoginAttempts: 0,
        lockedUntil: undefined,
        passwordUpdatedAt: now,
        updatedAt: now,
      });
      await dbPut('auditLogs', {
        id: `audit_${Date.now()}_rotate`,
        entityType: 'user',
        entityId: target.id,
        actorId: currentUser.id,
        actorName: currentUser.fullName || currentUser.displayName,
        actorRole: currentUser.role,
        action: 'rotate_user_secret',
        details: `تم تدوير كلمة مرور الحساب ${target.username || target.displayName}`,
        createdAt: now,
      });
      appendDiagnosticLog('security', 'rotation', `Rotated credentials for ${target.username || target.id}`);
      await reloadAllData();
      return {
        ok: true,
        message: 'تم تدوير كلمة المرور وإلغاء الجلسات القديمة لهذا الحساب.',
        generatedPassword: action.generateRandom ? plainNew : undefined,
      };
    },
    [currentUser, reauthenticateCurrentUser, reloadAllData]
  );

  const resetTestTeacherSandboxData = useCallback(async (): Promise<{
    ok: boolean;
    removedCount: number;
    message: string;
  }> => {
    if (
      currentUser.role !== 'owner' &&
      currentUser.role !== 'admin_tester' &&
      !isSandboxUser(currentUser)
    ) {
      return { ok: false, removedCount: 0, message: 'تصفير بيئة الاختبار متاح للمالك أو حسابات الاختبار فقط.' };
    }

    const sandboxOwners = new Set([TEST_TEACHER_USER_ID, 'user_admin_tester']);
    const storesToClean: StoreName[] = [
      'lessonPreps',
      'worksheets',
      'posters',
      'conceptMaps',
      'summaries',
      'exams',
      'studyPlans',
      'notifications',
      'achievementLogs',
    ];

    let removedCount = 0;
    for (const storeName of storesToClean) {
      const items = await dbGetAll<Record<string, unknown>>(storeName);
      for (const item of items) {
        const id = String(item.id ?? '');
        const ownerId = String(item.ownerId ?? item.teacherId ?? '');
        const schoolId = String(item.schoolId ?? '');
        const isSandboxRecord =
          schoolId === SANDBOX_SCHOOL_ID ||
          sandboxOwners.has(ownerId) ||
          id.startsWith('sandbox_');
        if (isSandboxRecord && id) {
          await dbDelete(storeName, id);
          removedCount += 1;
        }
      }
    }

    appendDiagnosticLog('info', 'sandbox', `Reset sandbox test records (${removedCount} removed). Real user data preserved.`);
    await reloadAllData();
    return {
      ok: true,
      removedCount,
      message: `تم مسح ${removedCount} سجل تجريبي من بيئة الاختبار مع الحفاظ التام على جميع بيانات المستخدمين الحقيقيين.`,
    };
  }, [currentUser, reloadAllData]);

  const loginWithCredentials = useCallback(
    async (identifier: string, password: string): Promise<{ ok: boolean; message: string }> => {
      const cleanId = identifier.trim().toLowerCase();
      if (!cleanId || !password) {
        return { ok: false, message: 'يرجى إدخال البريد الإلكتروني أو اسم المستخدم وكلمة المرور.' };
      }

      const lockCheck = checkBruteForceLock(cleanId);
      if (lockCheck.locked) {
        appendDiagnosticLog('security', 'bruteforce', `Blocked login during cooldown for ${cleanId}`);
        return {
          ok: false,
          message: `تم تعليق محاولات الدخول مؤقتاً لكثرة المحاولات الخاطئة. يرجى الانتظار ${lockCheck.remainingSeconds} ثانية.`,
        };
      }

      const allUsers = await dbGetAll<UserProfile>('users');
      const matched = allUsers.find(
        (u) =>
          (u.email && u.email.trim().toLowerCase() === cleanId) ||
          (u.username && u.username.trim().toLowerCase() === cleanId)
      );

      if (matched) {
        if (matched.isActive === false) {
          return {
            ok: false,
            message: matched.isTestAccount
              ? 'حساب المعلم التجريبي معطل في وضع الإنتاج ولا يمكن تفعيله إلا عبر المالك العام بكلمة مرور قوية.'
              : 'هذا الحساب معطل حالياً، يرجى مراجعة المالك العام أو إدارة المدرسة.',
          };
        }

        const ok = await verifyPassword(password, matched.passwordSalt, matched.passwordHash);
        if (!ok) {
          const attempt = recordFailedLoginAttempt(cleanId);
          appendDiagnosticLog('security', 'auth', `Failed login attempt #${attempt.count} for ${cleanId}`);
          if (attempt.locked) {
            return {
              ok: false,
              message: `تم تجاوز عدد المحاولات المسموح به. تم قفل المحاولات لمدة ${Math.ceil(attempt.remainingSeconds / 60)} دقائق.`,
            };
          }
          return { ok: false, message: 'كلمة المرور غير صحيحة.' };
        }

        clearFailedLoginAttempts(cleanId);

        // Seamless transparent upgrade from legacy SHA-256 to salted PBKDF2-SHA256 (120,000 iterations)
        let activeAccountRecord = matched;
        if (needsPasswordRehash(matched.passwordHash)) {
          const nextSalt = generateSalt();
          const nextHash = await hashPassword(password, nextSalt);
          activeAccountRecord = {
            ...matched,
            passwordSalt: nextSalt,
            passwordHash: nextHash,
            passwordUpdatedAt: matched.passwordUpdatedAt ?? new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
          await dbPut('users', activeAccountRecord);
          appendDiagnosticLog('security', 'crypto', `Upgraded password digest to PBKDF2-${PBKDF2_ITERATIONS} for ${cleanId}`);
        }

        // Optional Firebase sign-in if configured and online
        if (isOnline && isFirebaseConfigured(settings.firebaseConfig) && activeAccountRecord.email) {
          const fb = await initOptionalFirebase(settings.firebaseConfig);
          if (fb.ready && fb.auth) {
            try {
              const fbUser = await signInWithEmailOptional(fb.auth, activeAccountRecord.email, password);
              setFirebaseUser(fbUser);
            } catch {
              // Local verified account can still proceed offline/independently
            }
          }
        }

        await activateSession(activeAccountRecord);
        notify('success', `مرحباً بعودتك ${activeAccountRecord.fullName || activeAccountRecord.displayName}`);
        return { ok: true, message: 'تم تسجيل الدخول بنجاح.' };
      }

      // Optional Firebase fallback sign-in if user exists in Firebase Auth but not locally yet
      if (isOnline && isFirebaseConfigured(settings.firebaseConfig) && validateEmail(cleanId)) {
        const fb = await initOptionalFirebase(settings.firebaseConfig);
        if (fb.ready && fb.auth) {
          try {
            const fbUser = await signInWithEmailOptional(fb.auth, cleanId, password);
            setFirebaseUser(fbUser);
            clearFailedLoginAttempts(cleanId);
            const salt = generateSalt();
            const passwordHash = await hashPassword(password, salt);
            const now = new Date().toISOString();
            const newProfile: UserProfile = {
              id: `user_${Date.now()}`,
              uid: fbUser.uid,
              displayName: fbUser.displayName || cleanId.split('@')[0],
              fullName: fbUser.displayName || cleanId.split('@')[0],
              username: cleanId.split('@')[0],
              email: cleanId,
              role: 'teacher',
              permissions: DEFAULT_PERMISSIONS_BY_ROLE.teacher,
              subjects: [],
              grades: [],
              passwordHash,
              passwordSalt: salt,
              passwordUpdatedAt: now,
              isActive: true,
              isLocalOnly: false,
              createdAt: now,
              updatedAt: now,
            };
            await dbPut('users', newProfile);
            await reloadAllData();
            await activateSession(newProfile);
            return { ok: true, message: 'تم تسجيل الدخول ومزامنة الحساب بنجاح.' };
          } catch {
            // Fall through to invalid credentials message
          }
        }
      }

      recordFailedLoginAttempt(cleanId);
      return { ok: false, message: 'لم يتم العثور على حساب مطابق لهذا البريد أو اسم المستخدم أو كلمة المرور.' };
    },
    [isOnline, settings.firebaseConfig, activateSession, notify, reloadAllData]
  );

  const registerAccount = useCallback(
    async (input: RegisterAccountInput): Promise<{ ok: boolean; message: string }> => {
      if (isPrivilegedRole(input.role)) {
        appendDiagnosticLog('security', 'rbac', `Blocked privileged self-registration for role ${input.role}`);
        return { ok: false, message: 'لا يمكن إنشاء حسابات قيادية من شاشة التسجيل العامة.' };
      }
      if (!input.fullName.trim() || input.fullName.trim().length < 3) {
        return { ok: false, message: 'يرجى إدخال الاسم الكامل (3 أحرف على الأقل).' };
      }
      if (!validateUsername(input.username)) {
        return { ok: false, message: 'اسم المستخدم غير صالح (3 إلى 32 حرفاً بدون رموز خاصة).' };
      }
      if (!validateEmail(input.email)) {
        return { ok: false, message: 'يرجى إدخال بريد إلكتروني صحيح.' };
      }
      if (!validatePhone(input.phone)) {
        return { ok: false, message: 'يرجى إدخال رقم هاتف صحيح (7 إلى 15 رقماً).' };
      }
      if (!input.schoolName.trim()) {
        return { ok: false, message: 'يرجى إدخال اسم المدرسة.' };
      }
      if (!input.specialty.trim()) {
        return { ok: false, message: 'يرجى إدخال التخصص العلمي.' };
      }
      if (!input.stageName.trim() || input.grades.length === 0) {
        return { ok: false, message: 'يرجى اختيار المرحلة الدراسية وصف واحد على الأقل.' };
      }
      const pwPolicy = validatePasswordPolicy(input.password);
      if (!pwPolicy.ok) {
        return { ok: false, message: pwPolicy.message || 'كلمة المرور لا تحقق شروط الأمان.' };
      }

      const allUsers = await dbGetAll<UserProfile>('users');
      const emailLower = input.email.trim().toLowerCase();
      const usernameLower = input.username.trim().toLowerCase();

      if (allUsers.some((u) => u.email?.trim().toLowerCase() === emailLower)) {
        return { ok: false, message: 'هذا البريد الإلكتروني مسجل مسبقاً في التطبيق.' };
      }
      if (allUsers.some((u) => u.username?.trim().toLowerCase() === usernameLower)) {
        return { ok: false, message: 'اسم المستخدم مستخدم بالفعل، يرجى اختيار اسم آخر.' };
      }

      let fbUid: string | undefined;
      if (isOnline && isFirebaseConfigured(settings.firebaseConfig)) {
        const fb = await initOptionalFirebase(settings.firebaseConfig);
        if (fb.ready && fb.auth) {
          try {
            const fbUser = await registerWithEmailOptional(fb.auth, emailLower, input.password);
            fbUid = fbUser.uid;
            setFirebaseUser(fbUser);
          } catch {
            // Keep local creation intact if Firebase Auth rejects/offline
          }
        }
      }

      const salt = generateSalt();
      const passwordHash = await hashPassword(input.password, salt);
      const now = new Date().toISOString();
      const newUser: UserProfile = {
        id: `user_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        uid: fbUid,
        displayName: input.fullName.trim(),
        fullName: input.fullName.trim(),
        username: input.username.trim(),
        email: emailLower,
        phone: input.phone.trim(),
        schoolName: input.schoolName.trim(),
        specialty: input.specialty.trim(),
        stageName: input.stageName.trim(),
        role: input.role,
        permissions: DEFAULT_PERMISSIONS_BY_ROLE[input.role],
        subjects: [input.specialty.trim()],
        grades: input.grades,
        passwordHash,
        passwordSalt: salt,
        resetCodeHint: input.resetCodeHint.trim(),
        passwordUpdatedAt: now,
        mustChangePassword: false,
        isActive: true,
        isLocalOnly: !fbUid,
        createdAt: now,
        updatedAt: now,
      };

      await dbPut('users', newUser);
      await dbPut('auditLogs', {
        id: `audit_${Date.now()}`,
        entityType: 'user',
        entityId: newUser.id,
        actorId: newUser.id,
        actorName: newUser.fullName ?? newUser.displayName,
        actorRole: newUser.role,
        action: 'create_account',
        details: `إنشاء حساب جديد (${newUser.role}) للمدرسة ${newUser.schoolName}`,
        createdAt: now,
      });

      await reloadAllData();
      await activateSession(newUser);
      notify('success', `تم إنشاء الحساب وتفعيله بنجاح باسم ${newUser.fullName}`);
      return { ok: true, message: 'تم إنشاء الحساب وتسجيل الدخول بنجاح.' };
    },
    [isOnline, settings.firebaseConfig, reloadAllData, activateSession, notify]
  );

  const completeLegacyProfileAuth = useCallback(
    async (input: RegisterAccountInput): Promise<{ ok: boolean; message: string }> => {
      if (isPrivilegedRole(input.role)) {
        return { ok: false, message: 'لا يمكن ترقية الحساب المحلي لدور قيادي عبر التسجيل العام.' };
      }
      const pwPolicy = validatePasswordPolicy(input.password);
      if (!input.fullName.trim() || !validateEmail(input.email) || !pwPolicy.ok) {
        return {
          ok: false,
          message: pwPolicy.message || 'يرجى إكمال الاسم والبريد الصحيح وكلمة مرور قوية (8 أحرف وأرقام على الأقل).',
        };
      }
      const legacy = (await dbGet<UserProfile>('users', 'local_user')) ?? DEFAULT_LOCAL_USER;
      const now = new Date().toISOString();
      const salt = generateSalt();
      const passwordHash = await hashPassword(input.password, salt);
      const updatedLegacy: UserProfile = {
        ...legacy,
        displayName: input.fullName.trim(),
        fullName: input.fullName.trim(),
        username: input.username.trim() || input.email.split('@')[0],
        email: input.email.trim().toLowerCase(),
        phone: input.phone.trim(),
        schoolName: input.schoolName.trim(),
        specialty: input.specialty.trim(),
        stageName: input.stageName.trim(),
        role: input.role,
        permissions: DEFAULT_PERMISSIONS_BY_ROLE[input.role],
        subjects: input.specialty.trim() ? [input.specialty.trim()] : legacy.subjects,
        grades: input.grades.length > 0 ? input.grades : legacy.grades,
        passwordHash,
        passwordSalt: salt,
        resetCodeHint: input.resetCodeHint.trim(),
        passwordUpdatedAt: now,
        mustChangePassword: false,
        isActive: true,
        updatedAt: now,
      };
      await dbPut('users', updatedLegacy);
      await reloadAllData();
      await activateSession(updatedLegacy);
      notify('success', 'تم تأمين حسابك المحلي بكلمة مرور مع الحفاظ على كافة بياناتك السابقة.');
      return { ok: true, message: 'تم تفعيل الحساب وحفظ كافة البيانات السابقة بنجاح.' };
    },
    [reloadAllData, activateSession, notify]
  );

  const resetAccountPassword = useCallback(
    async (
      identifier: string,
      verificationText: string,
      newPassword: string
    ): Promise<{ ok: boolean; message: string }> => {
      const cleanId = identifier.trim().toLowerCase();
      if (!cleanId) {
        return { ok: false, message: 'يرجى إدخال البريد الإلكتروني أو اسم المستخدم.' };
      }

      const allUsers = await dbGetAll<UserProfile>('users');
      const matched = allUsers.find(
        (u) =>
          (u.email && u.email.trim().toLowerCase() === cleanId) ||
          (u.username && u.username.trim().toLowerCase() === cleanId)
      );

      if (!matched) {
        return { ok: false, message: 'لا يوجد حساب مسجل بهذه البيانات.' };
      }

      if (isPrivilegedRole(matched.role) && matched.role !== 'owner') {
        return { ok: false, message: 'استعادة كلمات المرور للحسابات القيادية يتم حصراً عبر المالك العام.' };
      }

      // Send Firebase email reset if configured & requested with empty local verification
      if (!verificationText.trim() && isOnline && isFirebaseConfigured(settings.firebaseConfig) && matched.email) {
        const fb = await initOptionalFirebase(settings.firebaseConfig);
        if (fb.ready && fb.auth) {
          try {
            await sendPasswordResetOptional(fb.auth, matched.email);
            return {
              ok: true,
              message: `تم إرسال رابط استعادة كلمة المرور إلى ${matched.email}.`,
            };
          } catch (err) {
            return {
              ok: false,
              message: `تعذر إرسال رابط الاستعادة: ${err instanceof Error ? err.message : String(err)}`,
            };
          }
        }
      }

      const verClean = verificationText.trim().replace(/\s+/g, '');
      const phoneMatch =
        Boolean(matched.phone) &&
        matched.phone!.replace(/\s+/g, '') === verClean;
      const hintMatch =
        Boolean(matched.resetCodeHint) &&
        matched.resetCodeHint!.trim().toLowerCase() === verificationText.trim().toLowerCase();

      if (!phoneMatch && !hintMatch) {
        appendDiagnosticLog('security', 'reset_pw', `Failed password recovery check for ${cleanId}`);
        return {
          ok: false,
          message: 'تعذر التحقق: يجب تطابق رقم الهاتف المسجل أو رمز الاستعادة السري.',
        };
      }

      const pwPolicy = validatePasswordPolicy(newPassword, { isPrivileged: isPrivilegedRole(matched.role) });
      if (!pwPolicy.ok) {
        return { ok: false, message: pwPolicy.message || 'كلمة المرور الجديدة ضعيفة.' };
      }

      const now = new Date().toISOString();
      const salt = generateSalt();
      const passwordHash = await hashPassword(newPassword, salt);
      await dbPut('users', {
        ...matched,
        passwordHash,
        passwordSalt: salt,
        mustChangePassword: false,
        failedLoginAttempts: 0,
        lockedUntil: undefined,
        passwordUpdatedAt: now,
        updatedAt: now,
      });
      await reloadAllData();
      return {
        ok: true,
        message: 'تم تحديث كلمة المرور بنجاح، يمكنك الآن تسجيل الدخول بكلمة المرور الجديدة.',
      };
    },
    [isOnline, settings.firebaseConfig, reloadAllData]
  );

  const logoutSession = useCallback(async () => {
    clearSessionRecord();
    clearWorkspaceAccessToken();
    if (firebaseUser) {
      const fb = await initOptionalFirebase(settings.firebaseConfig);
      if (fb.auth) {
        await signOutOptional(fb.auth).catch(() => undefined);
      }
      setFirebaseUser(null);
    }
    setIsAuthenticated(false);
    setScreenHistory([]);
    setActiveScreenState('dashboard');
    notify('info', 'تم تسجيل الخروج مع بقاء جميع بياناتك محفوظة بأمان.');
  }, [firebaseUser, settings.firebaseConfig, notify]);

  const saveRecord = useCallback(
    async <T extends { id: string }>(
      store: StoreName,
      record: T,
      audit?: Omit<AuditLogEntry, 'id' | 'createdAt'>
    ): Promise<T> => {
      // Enforce Sandbox & Owner Protection Boundaries
      let payloadRecord: T = record;
      if (isSandboxUser(currentUser)) {
        if (store === 'users' || store === 'schools' || store === 'settings') {
          notify('error', 'حسابات الاختبار معزولة ولا تملك صلاحية تعديل الحسابات أو المدارس أو إعدادات المنصة.');
          throw new Error('Sandbox isolation: forbidden mutation');
        }
        const recObj = record as unknown as Record<string, unknown>;
        const existing = await dbGet<Record<string, unknown>>(store, record.id);
        if (
          existing &&
          existing.schoolId !== SANDBOX_SCHOOL_ID &&
          existing.ownerId &&
          existing.ownerId !== currentUser.id
        ) {
          notify('error', 'ممنوع تعديل بيانات حقيقية من حساب اختبار.');
          throw new Error('Sandbox isolation: cannot mutate non-sandbox record');
        }
        payloadRecord = {
          ...recObj,
          schoolId: SANDBOX_SCHOOL_ID,
          ownerId: recObj.ownerId || currentUser.id,
        } as unknown as T;
      }

      if (store === 'users' && currentUser.role !== 'owner') {
        const targetRec = record as unknown as UserProfile;
        const prevRec = await dbGet<UserProfile>('users', record.id);
        if (prevRec?.role === 'owner' || isPrivilegedRole(targetRec.role)) {
          notify('error', 'تعديل بيانات أو أدوار الحسابات القيادية مقصور على المالك العام فقط.');
          throw new Error('RBAC: owner protection');
        }
      }

      await dbPut(store, payloadRecord);
      if (audit) {
        const entry: AuditLogEntry = {
          ...audit,
          id: `audit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          createdAt: new Date().toISOString(),
        };
        await dbPut('auditLogs', entry);
      }
      if (isFirebaseConfigured(settings.firebaseConfig) && !isSandboxUser(currentUser)) {
        await enqueueSyncOperation(store, payloadRecord.id, 'upsert', payloadRecord);
      }
      await reloadAllData();
      return payloadRecord;
    },
    [currentUser, notify, settings.firebaseConfig, reloadAllData]
  );

  const saveVersionedRecord = useCallback(
    async <T extends { id: string }>(
      store: StoreName,
      record: T,
      versionLabel: string,
      audit?: Omit<AuditLogEntry, 'id' | 'createdAt'>
    ): Promise<T> => {
      let payloadRecord: T = record;
      if (isSandboxUser(currentUser)) {
        const recObj = record as unknown as Record<string, unknown>;
        const existing = await dbGet<Record<string, unknown>>(store, record.id);
        if (
          existing &&
          existing.schoolId !== SANDBOX_SCHOOL_ID &&
          existing.ownerId &&
          existing.ownerId !== currentUser.id
        ) {
          notify('error', 'ممنوع تعديل سجلات حقيقية من بيئة الاختبار.');
          throw new Error('Sandbox isolation: cannot mutate non-sandbox record');
        }
        payloadRecord = {
          ...recObj,
          schoolId: SANDBOX_SCHOOL_ID,
          ownerId: recObj.ownerId || currentUser.id,
        } as unknown as T;
      }

      const previous = await dbGet<Record<string, unknown>>(store, payloadRecord.id);
      const actor = currentUser.fullName || currentUser.displayName || settings.teacherName || 'المعلم';
      if (previous) {
        await saveArtifactVersionSnapshot(
          store,
          payloadRecord.id,
          `نسخة قبل: ${versionLabel}`,
          previous,
          actor
        );
      }
      await dbPut(store, payloadRecord);
      await saveArtifactVersionSnapshot(
        store,
        payloadRecord.id,
        versionLabel,
        payloadRecord as unknown as Record<string, unknown>,
        actor
      );
      if (audit) {
        const entry: AuditLogEntry = {
          ...audit,
          id: `audit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          createdAt: new Date().toISOString(),
        };
        await dbPut('auditLogs', entry);
      }
      if (isFirebaseConfigured(settings.firebaseConfig) && !isSandboxUser(currentUser)) {
        await enqueueSyncOperation(store, payloadRecord.id, 'upsert', payloadRecord);
      }
      await reloadAllData();
      return payloadRecord;
    },
    [currentUser, notify, settings.teacherName, settings.firebaseConfig, reloadAllData]
  );

  const restoreArtifactVersion = useCallback(
    async (versionId: string): Promise<boolean> => {
      const target = await dbGet<ArtifactVersion>('artifactVersions', versionId);
      if (!target) return false;
      const storeName = target.storeName as StoreName;
      const currentExisting = await dbGet<Record<string, unknown>>(storeName, target.recordId);
      if (
        isSandboxUser(currentUser) &&
        currentExisting &&
        currentExisting.schoolId !== SANDBOX_SCHOOL_ID &&
        currentExisting.ownerId !== currentUser.id
      ) {
        notify('error', 'لا يمكن استعادة ملفات خارج بيئة الاختبار.');
        return false;
      }
      const actor = currentUser.fullName || currentUser.displayName || 'المعلم';
      if (currentExisting) {
        await saveArtifactVersionSnapshot(
          storeName,
          target.recordId,
          'نسخة محفوظة تلقائياً قبل الاستعادة',
          currentExisting,
          actor
        );
      }
      const restored = {
        ...target.snapshot,
        id: target.recordId,
        archived: false,
        updatedAt: new Date().toISOString(),
      } as { id: string };
      await dbPut(storeName, restored);
      await reloadAllData();
      notify('success', `تمت استعادة الإصدار رقم ${target.versionNumber} دون حذف السجلات السابقة.`);
      return true;
    },
    [currentUser, reloadAllData, notify]
  );

  const deleteRecord = useCallback(
    async (store: StoreName, id: string, audit?: Omit<AuditLogEntry, 'id' | 'createdAt'>) => {
      if (store === 'users') {
        const target = await dbGet<UserProfile>('users', id);
        if (target?.role === 'owner' || (isPrivilegedRole(target?.role ?? 'teacher') && currentUser.role !== 'owner')) {
          notify('error', 'لا يمكن حذف الحسابات القيادية أو المالك العام.');
          return;
        }
      }

      if (isSandboxUser(currentUser)) {
        const existing = await dbGet<Record<string, unknown>>(store, id);
        const isOwnedSandbox =
          existing &&
          (existing.schoolId === SANDBOX_SCHOOL_ID || existing.ownerId === currentUser.id || id.startsWith('sandbox_'));
        if (!isOwnedSandbox || store === 'users' || store === 'schools' || store === 'curricula') {
          notify('error', 'حساب الاختبار ممنوع من حذف بيانات المنصة أو المستخدمين الحقيقيين.');
          return;
        }
      }

      await dbDelete(store, id);
      if (audit) {
        const entry: AuditLogEntry = {
          ...audit,
          id: `audit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          createdAt: new Date().toISOString(),
        };
        await dbPut('auditLogs', entry);
      }
      if (isFirebaseConfigured(settings.firebaseConfig) && !isSandboxUser(currentUser)) {
        await enqueueSyncOperation(store, id, 'delete');
      }
      await reloadAllData();
    },
    [currentUser, notify, settings.firebaseConfig, reloadAllData]
  );

  const loginWithGoogle = useCallback(async () => {
    const res = await initOptionalFirebase(settings.firebaseConfig);
    if (!res.ready || !res.auth) {
      notify('error', 'يرجى إعداد بيانات مشروع Firebase Spark في الإعدادات أولاً.');
      return;
    }
    try {
      const user = await signInWithGoogleOptional(res.auth);
      setFirebaseUser(user);
      const allUsers = await dbGetAll<UserProfile>('users');
      let target = allUsers.find(
        (u) => u.uid === user.uid || (user.email && u.email?.toLowerCase() === user.email.toLowerCase())
      );
      if (!target) {
        const now = new Date().toISOString();
        target = {
          id: `user_google_${user.uid}`,
          uid: user.uid,
          displayName: user.displayName || user.email || 'معلم',
          fullName: user.displayName || undefined,
          email: user.email || undefined,
          role: 'teacher',
          permissions: DEFAULT_PERMISSIONS_BY_ROLE.teacher,
          subjects: [],
          grades: [],
          createdVia: 'google',
          isActive: true,
          isLocalOnly: false,
          createdAt: now,
          updatedAt: now,
        };
        await dbPut('users', target);
        await reloadAllData();
      }
      await activateSession(target);
      notify('success', `تم تسجيل الدخول بحساب ${user.email ?? user.displayName}`);
    } catch (err) {
      notify('error', `تعذر تسجيل الدخول: ${err instanceof Error ? err.message : String(err)}`);
    }
  }, [settings.firebaseConfig, reloadAllData, activateSession, notify]);

  const logoutGoogle = useCallback(async () => {
    clearWorkspaceAccessToken();
    const res = await initOptionalFirebase(settings.firebaseConfig);
    if (res.auth) {
      await signOutOptional(res.auth);
    }
    setFirebaseUser(null);
    await updateCurrentUser({ isLocalOnly: true });
    notify('info', 'تم فصل المزامنة السحابية مع بقاء حسابك المحلي فعالاً.');
  }, [settings.firebaseConfig, updateCurrentUser, notify]);

  const createManagedAccount = useCallback(
    async (
      reauthPassword: string,
      input: {
        fullName: string;
        username: string;
        email: string;
        phone?: string;
        schoolName?: string;
        specialty?: string;
        role: UserRole;
        password?: string;
      }
    ): Promise<{ ok: boolean; message: string; generatedPassword?: string }> => {
      const isCurrentOwner = currentUser.role === 'owner';
      const isSchoolAdmin = currentUser.role === 'admin' && hasPermission(currentUser, 'manage_users');
      if (!isCurrentOwner && !isSchoolAdmin) {
        return { ok: false, message: 'لا تملك صلاحية إنشاء حسابات جديدة.' };
      }
      if (!isCurrentOwner && isPrivilegedRole(input.role)) {
        return { ok: false, message: 'إنشاء الحسابات القيادية مقصور على المالك العام فقط.' };
      }
      const reauth = await reauthenticateCurrentUser(reauthPassword);
      if (!reauth.ok) return reauth;

      if (!input.fullName.trim() || input.fullName.trim().length < 3) {
        return { ok: false, message: 'يرجى إدخال الاسم الكامل (3 أحرف على الأقل).' };
      }
      if (!validateUsername(input.username)) {
        return { ok: false, message: 'اسم المستخدم غير صالح (3 إلى 32 حرفاً بدون رموز خاصة).' };
      }
      if (!validateEmail(input.email)) {
        return { ok: false, message: 'يرجى إدخال بريد إلكتروني صحيح.' };
      }

      const existingUsers = await dbGetAll<UserProfile>('users');
      const uname = input.username.trim().toLowerCase();
      const emailClean = input.email.trim().toLowerCase();
      if (existingUsers.some((u) => u.username?.trim().toLowerCase() === uname || u.email?.trim().toLowerCase() === emailClean)) {
        return { ok: false, message: 'اسم المستخدم أو البريد الإلكتروني مسجل مسبقاً.' };
      }

      const plainPassword = input.password?.trim() || generateStrongRandomPassword(16);
      if (input.password?.trim()) {
        const policy = validatePasswordPolicy(plainPassword, { isPrivileged: isPrivilegedRole(input.role) });
        if (!policy.ok) return { ok: false, message: policy.message || 'كلمة المرور ضعيفة.' };
      }

      const salt = generateSalt();
      const passwordHash = await hashPassword(plainPassword, salt);
      const now = new Date().toISOString();
      const created: UserProfile = {
        id: `user_adm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        displayName: input.fullName.trim(),
        fullName: input.fullName.trim(),
        username: input.username.trim(),
        email: emailClean,
        phone: input.phone?.trim() || '',
        schoolName: input.schoolName?.trim() || settings.schoolName || '',
        specialty: input.specialty?.trim() || '',
        stageName: settings.stageName || 'جميع المراحل',
        role: input.role,
        permissions: enforceRolePermissionBounds(input.role),
        subjects: input.specialty?.trim() ? [input.specialty.trim()] : [],
        grades: [],
        passwordHash,
        passwordSalt: salt,
        passwordUpdatedAt: now,
        mustChangePassword: true,
        createdVia: 'admin',
        isActive: true,
        isLocalOnly: true,
        createdAt: now,
        updatedAt: now,
      };
      await dbPut('users', created);
      await dbPut('auditLogs', {
        id: `audit_${Date.now()}_create_managed`,
        entityType: 'user',
        entityId: created.id,
        actorId: currentUser.id,
        actorName: currentUser.fullName || currentUser.displayName,
        actorRole: currentUser.role,
        action: 'create_managed_user',
        details: `إنشاء حساب مُدار (${created.username} / ${created.role})`,
        createdAt: now,
      });
      await reloadAllData();
      return {
        ok: true,
        message: `تم إنشاء حساب ${created.fullName} بنجاح.`,
        generatedPassword: input.password?.trim() ? undefined : plainPassword,
      };
    },
    [currentUser, reauthenticateCurrentUser, settings.schoolName, settings.stageName, reloadAllData]
  );

  const promptInstall = useCallback(async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setDeferredPrompt(null);
      setIsInstalled(true);
      return true;
    }
    return false;
  }, [deferredPrompt]);

  const applySwUpdate = useCallback(() => {
    if (updateSwFn) {
      updateSwFn(true);
    } else {
      window.location.reload();
    }
  }, [updateSwFn]);

  const value = useMemo<AppContextValue>(
    () => ({
      loading,
      isAuthenticated,
      activeScreen,
      setActiveScreen,
      canGoBack: screenHistory.length > 0,
      goBackScreen,
      refreshTick,
      refreshCurrentView,
      activeLessonContext,
      setActiveLessonContext,
      isOnline,
      syncState,
      syncQueue,
      triggerSyncNow,
      pushAllLocalToCloud,
      pullFromCloudNow,
      resolveSyncConflictKeepLocal,
      resolveSyncConflictUseCloud,
      retrySyncItem,
      discardSyncItem,
      firebaseUser,
      firebaseDb,
      loginWithGoogle,
      logoutGoogle,
      users,
      isAdminBootstrapFinalized,
      runAdminBootstrap,
      reauthenticateCurrentUser,
      changeOwnPassword,
      ownerManageAccount,
      createManagedAccount,
      resetTestTeacherSandboxData,
      loginWithCredentials,
      registerAccount,
      resetAccountPassword,
      logoutSession,
      completeLegacyProfileAuth,
      isInstallable: Boolean(deferredPrompt),
      isInstalled,
      isIOS,
      promptInstall,
      swUpdateReady,
      applySwUpdate,
      settings,
      updateSettings,
      currentUser,
      setCurrentUserRole,
      updateCurrentUser,
      curricula,
      units,
      lessons,
      books,
      lessonPreps,
      worksheets,
      posters,
      conceptMaps,
      summaries,
      exams,
      questionBanks,
      studyPlans,
      schools,
      notifications,
      auditLogs,
      occasions,
      artifactVersions,
      pedagogicalTemplates,
      achievementLogs,
      activePrepId,
      setActivePrepId,
      saveRecord,
      saveVersionedRecord,
      restoreArtifactVersion,
      deleteRecord,
      reloadAllData,
      toasts,
      notify,
      dismissToast,
    }),
    [
      loading,
      isAuthenticated,
      activeScreen,
      screenHistory.length,
      goBackScreen,
      refreshTick,
      refreshCurrentView,
      activeLessonContext,
      isOnline,
      syncState,
      syncQueue,
      triggerSyncNow,
      pushAllLocalToCloud,
      pullFromCloudNow,
      resolveSyncConflictKeepLocal,
      resolveSyncConflictUseCloud,
      retrySyncItem,
      discardSyncItem,
      firebaseUser,
      firebaseDb,
      loginWithGoogle,
      logoutGoogle,
      users,
      isAdminBootstrapFinalized,
      runAdminBootstrap,
      reauthenticateCurrentUser,
      changeOwnPassword,
      ownerManageAccount,
      createManagedAccount,
      resetTestTeacherSandboxData,
      loginWithCredentials,
      registerAccount,
      resetAccountPassword,
      logoutSession,
      completeLegacyProfileAuth,
      deferredPrompt,
      isInstalled,
      isIOS,
      promptInstall,
      swUpdateReady,
      applySwUpdate,
      settings,
      updateSettings,
      currentUser,
      setCurrentUserRole,
      updateCurrentUser,
      curricula,
      units,
      lessons,
      books,
      lessonPreps,
      worksheets,
      posters,
      conceptMaps,
      summaries,
      exams,
      questionBanks,
      studyPlans,
      schools,
      notifications,
      auditLogs,
      occasions,
      artifactVersions,
      pedagogicalTemplates,
      achievementLogs,
      activePrepId,
      saveRecord,
      saveVersionedRecord,
      restoreArtifactVersion,
      deleteRecord,
      reloadAllData,
      toasts,
      notify,
      dismissToast,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
