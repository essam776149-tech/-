export type ScreenId =
  | 'dashboard'
  | 'curriculum'
  | 'library'
  | 'smart-prep'
  | 'prep-editor'
  | 'worksheets'
  | 'answer-keys'
  | 'posters'
  | 'concept-maps'
  | 'summaries'
  | 'exams'
  | 'question-bank'
  | 'study-plans'
  | 'pedagogical-tools'
  | 'archive'
  | 'school-portal'
  | 'teachers-admin'
  | 'supervision'
  | 'reports'
  | 'settings'
  | 'backup'
  | 'help'
  | 'about'
  | 'workspace'
  | 'privacy'
  | 'delete-account';

export type UserRole =
  | 'owner'
  | 'developer'
  | 'admin_tester'
  | 'admin'
  | 'supervisor'
  | 'teacher';

export type PermissionKey =
  | 'manage_curriculum'
  | 'import_books'
  | 'create_prep'
  | 'approve_prep'
  | 'manage_question_bank'
  | 'create_exams'
  | 'manage_school'
  | 'manage_users'
  | 'export_data'
  | 'dev_diagnostics'
  | 'manage_ownership';

export type ThemeMode = 'light' | 'dark' | 'auto';
export type SyncState = 'synced' | 'syncing' | 'offline' | 'conflict' | 'error' | 'local_only';
export type PrepWorkflowStatus =
  | 'draft'
  | 'pending_supervisor'
  | 'returned_for_edit'
  | 'approved_supervisor'
  | 'approved_admin';

export interface WeeklyPeriodSlot {
  id: string;
  dayIndex: number; // 0 = Sunday .. 6 = Saturday
  periodNumber: number;
  startTime: string; // "07:30"
  endTime: string;   // "08:15"
  subjectName: string;
  gradeName: string;
  sectionName: string;
}

export interface TeacherTask {
  id: string;
  title: string;
  dueTime?: string;
  completed: boolean;
  createdAt: string;
}

export interface FirebaseCustomConfig {
  enabled: boolean;
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  firestoreDatabaseId?: string;
}

export interface TeacherSettings {
  id: string; // 'default'
  teacherName: string;
  schoolName: string;
  schoolLogoDataUrl: string;
  autoApplySchoolBranding?: boolean;
  primarySubject: string;
  stageName: string;
  gradeName: string;
  sectionName: string;
  academicYear: string;
  semesterName: string;
  supervisorName: string;
  principalName: string;
  vicePrincipalName: string;
  mentorName: string;
  headOfDeptName: string;
  defaultPeriodMinutes: number;
  hijriOffsetDays: number; // -2 to +2
  clock24h: boolean;
  workDays: number[]; // e.g., [0,1,2,3,4] Sun-Thu
  weeklySchedule: WeeklyPeriodSlot[];
  dailyTasks?: TeacherTask[];
  notificationsEnabled: boolean;
  printHeaderColor: string;
  printBwMode: boolean;
  themeMode: ThemeMode;
  fontScale: number; // 0.9 to 1.25
  autoSyncEnabled: boolean;
  firebaseConfig?: FirebaseCustomConfig;
  customAboutText?: string;
  adminBootstrapFinalized?: boolean;
  adminBootstrapAt?: string;
  updatedAt: string;
}

export interface UserProfile {
  id: string;
  uid?: string;
  displayName: string;
  fullName?: string;
  username?: string;
  email?: string;
  phone?: string;
  schoolName?: string;
  specialty?: string;
  stageName?: string;
  role: UserRole;
  permissions?: PermissionKey[];
  schoolId?: string;
  sandboxSchoolId?: string;
  subjects: string[];
  grades: string[];
  passwordHash?: string;
  passwordSalt?: string;
  resetCodeHint?: string;
  passwordUpdatedAt?: string;
  lastLoginAt?: string;
  createdVia?: 'bootstrap' | 'register' | 'google' | 'admin';
  mustChangePassword?: boolean;
  isTestAccount?: boolean;
  bootstrapSlot?: 'owner' | 'developer' | 'admin_tester';
  failedLoginAttempts?: number;
  lockedUntil?: string;
  isActive?: boolean;
  isLocalOnly: boolean;
  createdAt: string;
  updatedAt: string;
}

// Dynamic Curriculum Hierarchy
export interface CurriculumNode {
  id: string;
  type: 'academicYear' | 'semester' | 'stage' | 'grade' | 'section' | 'subject' | 'specialty';
  name: string;
  parentId?: string;
  stageName?: string;
  gradeName?: string;
  semesterName?: string;
  specialtyName?: string;
  order: number;
  archived?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CurriculumUnit {
  id: string;
  subjectId: string;
  subjectName?: string;
  stageName?: string;
  gradeId?: string;
  gradeName?: string;
  semesterName?: string;
  bookId?: string;
  title: string;
  order: number;
  archived?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CurriculumLesson {
  id: string;
  unitId: string;
  subjectId: string;
  subjectName: string;
  stageName: string;
  gradeName: string;
  semesterName?: string;
  unitTitle: string;
  title: string;
  bookId?: string;
  bookTitle?: string;
  pageRange?: string;
  content: string;
  concepts: string[];
  objectives: string[];
  activities: string[];
  assessmentQuestions: string[];
  order: number;
  archived?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type BookReviewStatus = 'pending_review' | 'approved' | 'rejected';

export interface BookIndexedItem {
  id: string;
  kind:
    | 'chapter'
    | 'unit'
    | 'lesson'
    | 'subheading'
    | 'definition'
    | 'law'
    | 'equation'
    | 'table'
    | 'example'
    | 'activity'
    | 'question'
    | 'figure';
  title: string;
  content: string;
  tableRows?: string[][];
  pageNumber?: number;
  approved: boolean;
}

export interface BookResource {
  id: string;
  title: string;
  author: string;
  publisher: string;
  bookCategory?: 'ministerial' | 'companion' | 'reference';
  specialtyName?: string;
  subjectName: string;
  stageName: string;
  gradeName: string;
  semesterName?: string;
  academicYear: string;
  scopeType: 'full_book' | 'chapter' | 'unit' | 'lesson';
  fileName: string;
  fileType: 'pdf' | 'docx' | 'txt' | 'md' | 'image';
  fileSize: number;
  contentHash?: string;
  totalPages: number;
  pages: { pageNumber: number; text: string }[];
  rawText: string;
  imageDataUrl?: string;
  indexedItems: BookIndexedItem[];
  reviewStatus: BookReviewStatus;
  rejectionReason?: string;
  createdAt: string;
  updatedAt: string;
}

// Lesson Preparation (19+ Complete Educational Fields)
export interface BehavioralObjective {
  id: string;
  text: string;
  domain: 'معرفي' | 'مهاري' | 'وجداني';
  level: string; // Bloom level
  minutes: number;
}

export interface StrategyMediaItem {
  id: string;
  kind: 'strategy' | 'media';
  name: string;
  isCustom?: boolean;
}

export interface ExecutionTimeStep {
  id: string;
  phase: string;
  teacherAction: string;
  studentAction: string;
  minutes: number;
}

export interface LessonPrep {
  id: string;
  ownerId: string;
  ownerName: string;
  schoolId?: string;
  schoolName: string;
  schoolLogoDataUrl?: string;
  sourceLessonId?: string;
  sourceBookId?: string;
  sourcePageRange?: string;
  stageName?: string;
  semesterName?: string;
  // 19+ Fields
  subject: string;               // 1. المادة
  grade: string;                 // 2. الصف
  section: string;               // 3. الشعبة
  unit: string;                  // 4. الوحدة الدراسية
  lessonTitle: string;           // 5. عنوان الدرس
  gregorianDate: string;         // 6a. التاريخ الميلادي
  hijriDate: string;             // 6b. التاريخ الهجري
  dayName: string;               // 7. اليوم
  periodNumber: string;          // 8. الحصة
  periodDuration: number;        // 9. زمن الحصة
  workflowStatus: PrepWorkflowStatus; // 10. حالة التحضير
  introType: string;             // 11. نوع التمهيد
  introText: string;             // 12. نص التمهيد
  behavioralValue: string;       // 13. القيمة السلوكية
  acquiredSkills: string;        // 14. المهارات المكتسبة
  learningOutcomes?: string;     // نواتج التعلم
  keyConcepts?: string;          // المفاهيم الأساسية
  behavioralObjectives: BehavioralObjective[]; // 15. الأهداف السلوكية
  lessonContent: string;         // 16. محتوى الدرس وعناصره
  strategiesAndMedia: StrategyMediaItem[]; // 17. استراتيجيات التدريس والوسائل
  executionSteps?: ExecutionTimeStep[]; // خطوات التنفيذ وتوزيع الزمن
  classroomActivities: string;   // 18a. الأنشطة الصفية
  teacherRole: string;           // 18b. دور المعلم
  studentRole: string;           // 18c. دور الطالب
  closureText: string;           // 18d. الغلق
  reinforcementText: string;     // 18e. التعزيز
  assessmentText: string;        // 18f. التقويم
  homeworkText: string;          // 18g. الواجب
  planAlignment: string;         // 19a. التوافق مع الخطة
  notes: string;                 // 19b. الملاحظات والمراجع
  // Governance & Audit
  supervisorNotes?: string;
  returnReason?: string;
  adminNotes?: string;
  archived?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type QuestionType =
  | 'mcq'
  | 'true_false'
  | 'fill_blank'
  | 'matching'
  | 'explain'
  | 'compare'
  | 'list'
  | 'interpret'
  | 'order'
  | 'essay'
  | 'problem'
  | 'comprehension';

export interface QuestionItem {
  id: string;
  stage?: string;
  semester?: string;
  subject: string;
  grade: string;
  unit: string;
  lessonId?: string;
  lessonTitle: string;
  topic: string;
  type: QuestionType;
  cognitiveLevel: 'تذكر' | 'فهم' | 'تطبيق' | 'تحليل' | 'تركيب' | 'تقويم';
  difficulty: 'سهل' | 'متوسط' | 'صعب';
  objectiveLink?: string;
  skillTag?: string;
  sourceLabel: string;
  reviewStatus: 'pending' | 'approved' | 'rejected';
  prompt: string;
  options?: string[];
  correctAnswer: string;
  modelAnswerExplanation?: string;
  fingerprint?: string;
  marks: number;
  answerSpaceLines: number;
  createdAt: string;
  updatedAt: string;
}

export interface Worksheet {
  id: string;
  prepId?: string;
  lessonId?: string;
  title: string;
  lessonTitle?: string;
  subject: string;
  stage: string;
  grade: string;
  teacherName: string;
  schoolName: string;
  schoolLogoDataUrl?: string;
  questions: QuestionItem[];
  archived?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PosterBlock {
  id: string;
  kind: 'definition' | 'concept' | 'law' | 'example' | 'diagram' | 'table' | 'summary' | 'takeaway';
  title: string;
  body: string;
  tableRows?: string[][];
}

export interface EducationalPoster {
  id: string;
  prepId?: string;
  lessonId?: string;
  title: string;
  subject: string;
  grade: string;
  paperSize: 'A4' | 'A3';
  orientation: 'portrait' | 'landscape';
  accentColor: string;
  schoolName: string;
  schoolLogoDataUrl?: string;
  teacherName: string;
  blocks: PosterBlock[];
  archived?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ConceptMapLayout =
  | 'hierarchical'
  | 'radial'
  | 'sequential'
  | 'comparison'
  | 'cause_effect'
  | 'network';

export interface ConceptNode {
  id: string;
  label: string;
  description?: string;
  x: number;
  y: number;
  level: number;
  color?: string;
}

export interface ConceptEdge {
  id: string;
  fromId: string;
  toId: string;
  relationLabel: string;
}

export interface ConceptMap {
  id: string;
  prepId?: string;
  lessonId?: string;
  title: string;
  subject: string;
  grade: string;
  layout: ConceptMapLayout;
  nodes: ConceptNode[];
  edges: ConceptEdge[];
  archived?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface EducationalSummary {
  id: string;
  prepId?: string;
  lessonId?: string;
  title: string;
  subject: string;
  grade: string;
  schoolName?: string;
  teacherName?: string;
  mode: 'comprehensive' | 'focused';
  definitions: string[];
  laws: string[];
  keyPoints: string[];
  solvedExamples: string[];
  reviewQuestions: string[];
  archived?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ExamVariant {
  label: string; // نموذج أ، ب، ج...
  questionOrderIds: string[];
}

export interface ExamDocument {
  id: string;
  prepId?: string;
  title: string;
  examType: 'quiz' | 'unit' | 'semester' | 'comprehensive';
  subject: string;
  grade: string;
  totalMarks: number;
  durationMinutes: number;
  schoolName: string;
  teacherName: string;
  schoolLogoDataUrl?: string;
  variantsCount: number;
  variants?: ExamVariant[];
  questions: QuestionItem[];
  archived?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StudyPlanEntry {
  id: string;
  planType: 'annual' | 'semester' | 'monthly';
  title: string;
  subject: string;
  grade: string;
  academicYear: string;
  semesterName: string;
  weekOrMonthLabel: string;
  lessonTitle: string;
  periodsCount: number;
  objectives: string;
  status: 'planned' | 'in_progress' | 'completed' | 'delayed';
  archived?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SchoolMember {
  id: string;
  userId: string;
  name: string;
  email?: string;
  phone?: string;
  specialty?: string;
  stageName?: string;
  role: UserRole;
  permissions?: PermissionKey[];
  subjects: string[];
  grades: string[];
  status: 'pending' | 'active' | 'rejected';
  joinedAt: string;
}

export interface SchoolWorkspace {
  id: string;
  name: string;
  joinCode: string;
  ownerId: string;
  members: SchoolMember[];
  createdAt: string;
  updatedAt: string;
}

export interface SchoolNotification {
  id: string;
  schoolId: string;
  targetUserId?: string;
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  entityType: 'lessonPrep' | 'school' | 'book' | 'curriculum' | 'user' | 'archive';
  entityId: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  details: string;
  previousStatus?: string;
  newStatus?: string;
  createdAt: string;
}

export interface SyncQueueItem {
  id: string; // unique operation ID to prevent duplicates
  storeName: string;
  recordId: string;
  operation: 'upsert' | 'delete';
  payload?: unknown;
  forceOverwrite?: boolean;
  remoteUpdatedAt?: string;
  remoteSnapshot?: Record<string, unknown>;
  attempts: number;
  status: 'pending' | 'syncing' | 'failed' | 'conflict';
  lastError?: string;
  createdAt: string;
  updatedAt: string;
}

// New stores for Yemen Occasions, Artifact Version History, Pedagogical Templates & Achievement Logs
export interface YemenOccasion {
  id: string;
  title: string;
  category: 'national' | 'religious' | 'educational' | 'custom';
  calendarType: 'gregorian' | 'hijri' | 'weekly';
  monthDay?: string; // e.g. "09-26" or "12-10" (hijri MM-DD) or "5" (Friday)
  greetingMessage: string;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ArtifactVersion {
  id: string;
  storeName: string;
  recordId: string;
  versionNumber: number;
  label: string;
  snapshot: Record<string, unknown>;
  savedBy: string;
  createdAt: string;
}

export interface PedagogicalTemplate {
  id: string;
  title: string;
  introType: string;
  behavioralValue: string;
  strategies: string[];
  media: string[];
  teacherRole: string;
  studentRole: string;
  closureText: string;
  reinforcementText: string;
  createdAt: string;
  updatedAt: string;
}

export interface AchievementLog {
  id: string;
  teacherId: string;
  teacherName: string;
  category: 'prep' | 'remedial' | 'enrichment' | 'exam' | 'supervision';
  title: string;
  details: string;
  dateISO: string;
  createdAt: string;
}
