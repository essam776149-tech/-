import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Cloud,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  FormInput,
  HardDrive,
  Info,
  Loader2,
  LogOut,
  Mail,
  Plus,
  Presentation,
  RefreshCw,
  Send,
  StickyNote,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  createCalendarLessonEvent,
  createGoogleContact,
  createGoogleDocWithContent,
  createGoogleFormQuiz,
  createGoogleSheetWithRows,
  createGoogleSlidesDeck,
  deleteDriveFile,
  getGoogleFormResponsesCount,
  getSpreadsheetMetadata,
  getWorkspaceAccessToken,
  initWorkspaceAuth,
  listDriveFiles,
  listGoogleContacts,
  listKeepNotesIfEnterprise,
  listRecentGmailMessages,
  listUpcomingCalendarEvents,
  logoutWorkspace,
  openGooglePicker,
  readSheetValues,
  sendGmailMessage,
  signInWorkspaceWithGoogle,
  uploadTextFileToDrive,
  WorkspaceUnauthorizedError,
  type CalendarEventItem,
  type ContactEntry,
  type DriveFileItem,
  type GmailMessageSummary,
  type SheetTabSummary,
} from '../services/googleWorkspace';

type WorkspaceTab =
  | 'drive'
  | 'docs'
  | 'sheets'
  | 'slides'
  | 'forms'
  | 'gmail'
  | 'calendar'
  | 'contacts'
  | 'keep';

interface PendingConfirmAction {
  title: string;
  description: string;
  danger?: boolean;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
}

export const WorkspaceHubScreen: React.FC = () => {
  const { settings, lessonPreps, exams, questionBanks, studyPlans, posters, notify } = useApp();

  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [wsEmail, setWsEmail] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('drive');
  const [busy, setBusy] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmAction | null>(null);

  // Live Drive state
  const [driveFiles, setDriveFiles] = useState<DriveFileItem[]>([]);
  const [driveSearch, setDriveSearch] = useState('');
  const [pickedFile, setPickedFile] = useState<{ id: string; name: string; url?: string } | null>(null);
  const [selectedPrepId, setSelectedPrepId] = useState(lessonPreps[0]?.id ?? '');

  // Docs state
  const [docTitle, setDocTitle] = useState('');
  const [docBody, setDocBody] = useState('');
  const [lastCreatedDocUrl, setLastCreatedDocUrl] = useState<string | null>(null);

  // Sheets state
  const [spreadsheetIdInput, setSpreadsheetIdInput] = useState('');
  const [sheetMeta, setSheetMeta] = useState<SheetTabSummary | null>(null);
  const [selectedSheetTab, setSelectedSheetTab] = useState('');
  const [sheetRows, setSheetRows] = useState<string[][]>([]);
  const [lastSheetUrl, setLastSheetUrl] = useState<string | null>(null);

  // Slides state
  const [selectedPosterId, setSelectedPosterId] = useState(posters[0]?.id ?? '');
  const [lastSlidesUrl, setLastSlidesUrl] = useState<string | null>(null);

  // Forms state
  const [selectedExamId, setSelectedExamId] = useState(exams[0]?.id ?? '');
  const [formIdInput, setFormIdInput] = useState('');
  const [formResponsesCount, setFormResponsesCount] = useState<number | null>(null);
  const [lastFormLinks, setLastFormLinks] = useState<{ editUrl: string; responderUri: string; formId: string } | null>(null);

  // Gmail state
  const [messages, setMessages] = useState<GmailMessageSummary[]>([]);
  const [mailTo, setMailTo] = useState('');
  const [mailSubject, setMailSubject] = useState('');
  const [mailBody, setMailBody] = useState('');

  // Calendar state
  const [events, setEvents] = useState<CalendarEventItem[]>([]);
  const [evSummary, setEvSummary] = useState('');
  const [evDate, setEvDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [evStartTime, setEvStartTime] = useState('08:00');
  const [evEndTime, setEvEndTime] = useState('08:45');

  // Contacts state
  const [contacts, setContacts] = useState<ContactEntry[]>([]);
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');

  // Keep state
  const [keepResult, setKeepResult] = useState<{ supported: boolean; notes: { name: string; title?: string }[]; notice: string } | null>(null);
  const [keepDraftTitle, setKeepDraftTitle] = useState('');
  const [keepDraftBody, setKeepDraftBody] = useState('');

  useEffect(() => {
    let unsubscribe = () => undefined;
    (async () => {
      const existingToken = getWorkspaceAccessToken();
      if (existingToken) {
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      }
      unsubscribe = await initWorkspaceAuth(
        settings.firebaseConfig,
        (user) => {
          setWsEmail(user.email || user.displayName || null);
          setNeedsAuth(false);
          setIsCheckingAuth(false);
        },
        () => {
          if (!getWorkspaceAccessToken()) {
            setWsEmail(null);
            setNeedsAuth(true);
          }
          setIsCheckingAuth(false);
        }
      );
    })();
    return () => unsubscribe();
  }, [settings.firebaseConfig]);

  const handleWsError = (err: unknown) => {
    if (err instanceof WorkspaceUnauthorizedError) {
      setNeedsAuth(true);
      setAuthNotice(err.message);
      notify('error', err.message);
      return;
    }
    notify('error', err instanceof Error ? err.message : 'تعذر تنفيذ عملية Google Workspace.');
  };

  const handleGoogleLogin = async () => {
    setIsSigningIn(true);
    setAuthNotice(null);
    try {
      const res = await signInWorkspaceWithGoogle(settings.firebaseConfig);
      setWsEmail(res.user.email || res.user.displayName || 'مستخدم Google');
      setNeedsAuth(false);
      notify('success', 'تم ربط حساب Google Workspace بنجاح (جلسة آمنة بالذاكرة المؤقتة).');
      void handleLoadDrive();
    } catch (err) {
      setAuthNotice('تعذر إكمال تسجيل الدخول عبر Google. تأكد من السماح بالنوافذ المنبثقة ثم أعد المحاولة.');
      notify('error', err instanceof Error ? err.message : 'فشل تسجيل الدخول.');
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleGoogleLogout = async () => {
    await logoutWorkspace(settings.firebaseConfig);
    setWsEmail(null);
    setNeedsAuth(true);
    setDriveFiles([]);
    setMessages([]);
    setEvents([]);
    setContacts([]);
    notify('info', 'تم فصل جلسة Google Workspace ومسح رمز الوصول من الذاكرة.');
  };

  const handleLoadDrive = async () => {
    setBusy(true);
    try {
      const q = driveSearch.trim() ? `name contains '${driveSearch.trim().replace(/'/g, "\\'")}'` : undefined;
      const files = await listDriveFiles(q, 20);
      setDriveFiles(files);
    } catch (err) {
      handleWsError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleLaunchPicker = async () => {
    try {
      const picked = await openGooglePicker();
      if (picked) {
        setPickedFile(picked);
        notify('success', `تم اختيار الملف: ${picked.name}`);
      }
    } catch (err) {
      handleWsError(err);
    }
  };

  const runConfirmedAction = async () => {
    if (!pendingConfirm) return;
    setBusy(true);
    try {
      await pendingConfirm.onConfirm();
      setPendingConfirm(null);
    } catch (err) {
      handleWsError(err);
    } finally {
      setBusy(false);
    }
  };

  const loadTabDataOnDemand = async (tab: WorkspaceTab) => {
    setActiveTab(tab);
    if (needsAuth) return;
    setBusy(true);
    try {
      if (tab === 'drive' && driveFiles.length === 0) {
        setDriveFiles(await listDriveFiles(undefined, 20));
      } else if (tab === 'gmail' && messages.length === 0) {
        setMessages(await listRecentGmailMessages(8));
      } else if (tab === 'calendar' && events.length === 0) {
        setEvents(await listUpcomingCalendarEvents(10));
      } else if (tab === 'contacts' && contacts.length === 0) {
        setContacts(await listGoogleContacts(25));
      }
    } catch (err) {
      handleWsError(err);
    } finally {
      setBusy(false);
    }
  };

  if (isCheckingAuth) {
    return (
      <div className="max-w-3xl mx-auto py-16 text-center space-y-3">
        <Loader2 className="w-8 h-8 animate-spin mx-auto text-[#0F4C5C]" />
        <p className="text-sm font-semibold">جارٍ التحقق من حالة ربط Google Workspace...</p>
      </div>
    );
  }

  if (needsAuth) {
    return (
      <div className="max-w-3xl mx-auto rounded-2xl bg-white dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-7 md:p-9 space-y-6">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#0F4C5C]/10 dark:bg-[#6EC3D1]/15 flex items-center justify-center shrink-0">
            <Cloud className="w-6 h-6 text-[#0F4C5C] dark:text-[#6EC3D1]" />
          </div>
          <div className="space-y-1.5">
            <h2 className="font-heading text-xl font-bold">مركز تكامل Google Workspace</h2>
            <p className="text-xs opacity-80 leading-relaxed">
              اربط حسابك في Google للوصول المباشر إلى ملفاتك ومستنداتك وجداولك وبريدك وتقويمك وجهات اتصالك وتصدير التحاضير والاختبارات دون أي بيانات وهمية. تُحفظ صلاحية الوصول في ذاكرة الجلسة المؤقتة فقط وتُمسح تلقائياً عند الخروج.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
          {[
            'Google Drive & Picker',
            'Google Docs',
            'Google Sheets',
            'Google Slides',
            'Google Forms',
            'Gmail',
            'Google Calendar',
            'Google Contacts',
            'Google Keep (مؤسسي)',
          ].map((svc) => (
            <div key={svc} className="p-2.5 rounded-lg bg-[#EEF3F2] dark:bg-[#1A2F35] flex items-center gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#1E7E5F] shrink-0" />
              <span className="font-semibold">{svc}</span>
            </div>
          ))}
        </div>

        {authNotice && (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-[#B87F1B] text-xs text-[#B87F1B] font-semibold">
            {authNotice}
          </div>
        )}

        <div className="pt-2">
          <button
            type="button"
            disabled={isSigningIn}
            onClick={handleGoogleLogin}
            className="inline-flex items-center justify-center gap-3 px-6 py-3 rounded-xl bg-white dark:bg-[#0B1619] border-2 border-[#CAD7D6] dark:border-[#2D4850] hover:border-[#0F4C5C] text-sm font-bold shadow-sm cursor-pointer disabled:opacity-60"
          >
            <svg className="w-5 h-5" viewBox="0 0 48 48" aria-hidden="true">
              <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
              <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
              <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
              <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
            </svg>
            <span>{isSigningIn ? 'جارٍ تسجيل الدخول...' : 'Sign in with Google — ربط حساب Workspace'}</span>
          </button>
        </div>
      </div>
    );
  }

  const tabs: { id: WorkspaceTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'drive', label: 'Drive & Picker', icon: HardDrive },
    { id: 'docs', label: 'Docs', icon: FileText },
    { id: 'sheets', label: 'Sheets', icon: FileSpreadsheet },
    { id: 'slides', label: 'Slides', icon: Presentation },
    { id: 'forms', label: 'Forms', icon: FormInput },
    { id: 'gmail', label: 'Gmail', icon: Mail },
    { id: 'calendar', label: 'Calendar', icon: Calendar },
    { id: 'contacts', label: 'Contacts', icon: Users },
    { id: 'keep', label: 'Keep', icon: StickyNote },
  ];

  const selectedPrep = lessonPreps.find((p) => p.id === selectedPrepId) ?? lessonPreps[0] ?? null;

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <section className="rounded-xl bg-white dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Cloud className="w-6 h-6 text-[#0F4C5C] dark:text-[#6EC3D1]" />
          <div>
            <h2 className="font-heading text-lg font-bold">مركز خدمات Google Workspace</h2>
            <p className="text-xs opacity-75">
              الحساب المتصل: <strong className="ltr-isolate">{wsEmail || 'Google User'}</strong> · تُطلب موافقتك الصريحة قبل أي إنشاء أو إرسال أو حذف.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleGoogleLogout}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-red-600 text-red-600 text-xs font-bold cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>فصل حساب Google</span>
        </button>
      </section>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => void loadTabDataOnDemand(t.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition ${
                active
                  ? 'bg-[#0F4C5C] text-white'
                  : 'bg-white dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* DRIVE & PICKER */}
      {activeTab === 'drive' && (
        <section className="rounded-xl bg-white dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-heading text-base font-bold">ملفات Google Drive ومنتقي الملفات (Picker)</h3>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleLaunchPicker}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#B87F1B] text-white text-xs font-bold cursor-pointer"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>فتح Google Picker</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleLoadDrive()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] text-xs font-bold cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
                <span>تحديث الملفات</span>
              </button>
            </div>
          </div>

          {pickedFile && (
            <div className="p-3 rounded-lg bg-[#EEF3F2] dark:bg-[#1A2F35] text-xs flex items-center justify-between gap-2">
              <span>
                الملف المختار عبر Picker: <strong>{pickedFile.name}</strong>
              </span>
              {pickedFile.url && (
                <a href={pickedFile.url} target="_blank" rel="noreferrer" className="text-[#0F4C5C] dark:text-[#6EC3D1] underline inline-flex items-center gap-1">
                  <span>فتح</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={driveSearch}
              onChange={(e) => setDriveSearch(e.target.value)}
              placeholder="بحث في ملفات Drive..."
              className="flex-1 min-w-[200px] rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-xs"
            />
            <button
              type="button"
              onClick={() => void handleLoadDrive()}
              className="px-4 py-2 rounded-lg bg-[#0F4C5C] text-white text-xs font-bold cursor-pointer"
            >
              بحث
            </button>
            {selectedPrep && (
              <button
                type="button"
                onClick={() =>
                  setPendingConfirm({
                    title: 'رفع ملف تحضير إلى Google Drive',
                    description: `سيتم إنشاء ملف جديد في Google Drive باسم «تحضير-${selectedPrep.lessonTitle}.txt» يتضمن تفاصيل التحضير المختار.`,
                    confirmLabel: 'تأكيد الرفع إلى Drive',
                    onConfirm: async () => {
                      const text = `دفتر التحضير الذكي\nالدرس: ${selectedPrep.lessonTitle}\nالمادة: ${selectedPrep.subject} (${selectedPrep.grade})\nالتاريخ: ${selectedPrep.gregorianDate}\n\nالمحتوى:\n${selectedPrep.lessonContent}\n\nالتقويم:\n${selectedPrep.assessmentText}`;
                      await uploadTextFileToDrive(`تحضير-${selectedPrep.lessonTitle}.txt`, text);
                      notify('success', 'تم رفع ملف التحضير إلى Google Drive.');
                      await handleLoadDrive();
                    },
                  })
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1E7E5F] text-white text-xs font-bold cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>رفع تحضير «{selectedPrep.lessonTitle}» إلى Drive</span>
              </button>
            )}
          </div>

          {driveFiles.length === 0 ? (
            <p className="text-xs opacity-70 py-6 text-center">
              {busy ? 'جارٍ تحميل الملفات من Google Drive...' : 'لا توجد ملفات مطابقة في Drive أو اضغط تحديث لعرض ملفاتك.'}
            </p>
          ) : (
            <div className="divide-y divide-[#CAD7D6]/60 dark:divide-[#2D4850] text-xs">
              {driveFiles.map((f) => (
                <div key={f.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold truncate">{f.name}</p>
                    <p className="opacity-65 font-mono-num">{f.mimeType} · {f.modifiedTime?.slice(0, 10) || ''}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {f.webViewLink && (
                      <a
                        href={f.webViewLink}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#CAD7D6] dark:border-[#2D4850] text-[#0F4C5C] dark:text-[#6EC3D1]"
                      >
                        <span>فتح</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setPendingConfirm({
                          title: 'تأكيد حذف ملف من Google Drive',
                          description: `هل تريد حذف الملف «${f.name}» من Google Drive؟ لا يمكن التراجع عن الحذف.`,
                          danger: true,
                          confirmLabel: 'حذف الملف نهائياً',
                          onConfirm: async () => {
                            await deleteDriveFile(f.id);
                            notify('success', `تم حذف الملف "${f.name}" من Drive.`);
                            await handleLoadDrive();
                          },
                        })
                      }
                      className="p-1.5 rounded border border-red-300 text-red-600 cursor-pointer"
                      title="حذف من Drive"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* DOCS */}
      {activeTab === 'docs' && (
        <section className="rounded-xl bg-white dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-4">
          <h3 className="font-heading text-base font-bold">إنشاء مستند في Google Docs</h3>
          {lessonPreps.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={selectedPrepId}
                onChange={(e) => setSelectedPrepId(e.target.value)}
                className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
              >
                {lessonPreps.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.lessonTitle} ({p.subject} - {p.grade})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  if (!selectedPrep) return;
                  setDocTitle(`تحضير درس: ${selectedPrep.lessonTitle}`);
                  setDocBody(
                    `المادة: ${selectedPrep.subject} · الصف: ${selectedPrep.grade}\nالوحدة: ${selectedPrep.unit}\nالتمهيد: ${selectedPrep.introText}\n\nالأهداف السلوكية:\n${selectedPrep.behavioralObjectives.map((o, i) => `${i + 1}. ${o.text}`).join('\n')}\n\nمحتوى الدرس:\n${selectedPrep.lessonContent}\n\nالتقويم:\n${selectedPrep.assessmentText}\n\nالواجب:\n${selectedPrep.homeworkText}`
                  );
                }}
                className="px-3 py-2 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] cursor-pointer font-semibold"
              >
                تعبئة تلقائية من التحضير المختار
              </button>
            </div>
          )}
          <input
            type="text"
            value={docTitle}
            onChange={(e) => setDocTitle(e.target.value)}
            placeholder="عنوان المستند في Google Docs"
            className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
          />
          <textarea
            rows={6}
            value={docBody}
            onChange={(e) => setDocBody(e.target.value)}
            placeholder="محتوى المستند..."
            className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-xs leading-relaxed"
          />
          <button
            type="button"
            disabled={!docTitle.trim()}
            onClick={() =>
              setPendingConfirm({
                title: 'إنشاء مستند Google Docs',
                description: `سيتم إنشاء مستند جديد في Google Docs بعنوان «${docTitle}» وكتابة المحتوى المدخل بداخله.`,
                confirmLabel: 'إنشاء المستند',
                onConfirm: async () => {
                  const res = await createGoogleDocWithContent(docTitle, docBody);
                  setLastCreatedDocUrl(res.url);
                  notify('success', `تم إنشاء مستند Google Docs بنجاح: ${res.title}`);
                },
              })
            }
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F4C5C] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            <span>إنشاء في Google Docs</span>
          </button>
          {lastCreatedDocUrl && (
            <p className="text-xs">
              تم الإنشاء:{' '}
              <a href={lastCreatedDocUrl} target="_blank" rel="noreferrer" className="underline text-[#0F4C5C] dark:text-[#6EC3D1]">
                فتح المستند في Google Docs
              </a>
            </p>
          )}
        </section>
      )}

      {/* SHEETS */}
      {activeTab === 'sheets' && (
        <section className="rounded-xl bg-white dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-4">
          <h3 className="font-heading text-base font-bold">تكامل Google Sheets (تصدير وقراءة الجداول)</h3>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                setPendingConfirm({
                  title: 'تصدير بنك الأسئلة إلى Google Sheets',
                  description: `سيتم إنشاء جدول بيانات جديد في Google Sheets يحتوي على ${questionBanks.length} سؤالاً من بنك الأسئلة المحلي.`,
                  confirmLabel: 'إنشاء وتصدير الجدول',
                  onConfirm: async () => {
                    const rows: (string | number)[][] = [
                      ['المادة', 'الصف', 'الدرس', 'النوع', 'المستوى', 'الصعوبة', 'نص السؤال', 'الإجابة الصحيحة', 'الدرجة'],
                      ...questionBanks.map((q) => [
                        q.subject,
                        q.grade,
                        q.lessonTitle,
                        q.type,
                        q.cognitiveLevel,
                        q.difficulty,
                        q.prompt,
                        q.correctAnswer,
                        q.marks,
                      ]),
                    ];
                    const res = await createGoogleSheetWithRows(
                      `بنك أسئلة دفتر التحضير الذكي (${new Date().toISOString().slice(0, 10)})`,
                      'بنك_الأسئلة',
                      rows
                    );
                    setLastSheetUrl(res.spreadsheetUrl);
                    setSpreadsheetIdInput(res.spreadsheetId);
                    notify('success', 'تم تصدير بنك الأسئلة إلى Google Sheets بنجاح.');
                  },
                })
              }
              className="px-4 py-2 rounded-lg bg-[#1E7E5F] text-white text-xs font-bold cursor-pointer"
            >
              تصدير بنك الأسئلة ({questionBanks.length}) إلى Sheet جديد
            </button>
            <button
              type="button"
              onClick={() =>
                setPendingConfirm({
                  title: 'تصدير الخطة الدراسية إلى Google Sheets',
                  description: `سيتم إنشاء جدول جديد يحتوي على ${studyPlans.length} إدخالاً من الخطط الدراسية.`,
                  confirmLabel: 'إنشاء وتصدير الخطة',
                  onConfirm: async () => {
                    const rows: (string | number)[][] = [
                      ['المادة', 'الصف', 'الأسبوع/الشهر', 'الدرس', 'عدد الحصص', 'الحالة'],
                      ...studyPlans.map((s) => [s.subject, s.grade, s.weekOrMonthLabel, s.lessonTitle, s.periodsCount, s.status]),
                    ];
                    const res = await createGoogleSheetWithRows(
                      `الخطط الدراسية - دفتر التحضير الذكي`,
                      'الخطط_الدراسية',
                      rows
                    );
                    setLastSheetUrl(res.spreadsheetUrl);
                    setSpreadsheetIdInput(res.spreadsheetId);
                    notify('success', 'تم تصدير الخطط الدراسية إلى Google Sheets.');
                  },
                })
              }
              className="px-4 py-2 rounded-lg bg-[#0F4C5C] text-white text-xs font-bold cursor-pointer"
            >
              تصدير الخطط الدراسية ({studyPlans.length})
            </button>
          </div>
          {lastSheetUrl && (
            <p className="text-xs">
              <a href={lastSheetUrl} target="_blank" rel="noreferrer" className="underline text-[#0F4C5C] dark:text-[#6EC3D1]">
                فتح جدول البيانات في Google Sheets
              </a>
            </p>
          )}

          <div className="pt-3 border-t border-[#CAD7D6] dark:border-[#2D4850] space-y-2 text-xs">
            <p className="font-bold">فحص وقراءة جدول Google Sheets حالي (مع جلب أسماء الأوراق أولاً):</p>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={spreadsheetIdInput}
                onChange={(e) => setSpreadsheetIdInput(e.target.value)}
                placeholder="أدخل Spreadsheet ID"
                className="flex-1 min-w-[220px] rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 ltr-isolate"
              />
              <button
                type="button"
                disabled={!spreadsheetIdInput.trim() || busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const meta = await getSpreadsheetMetadata(spreadsheetIdInput);
                    setSheetMeta(meta);
                    const firstTab = meta.sheetNames[0] || '';
                    setSelectedSheetTab(firstTab);
                    if (firstTab) {
                      setSheetRows(await readSheetValues(meta.spreadsheetId, `${firstTab}!A1:H20`));
                    }
                  } catch (err) {
                    handleWsError(err);
                  } finally {
                    setBusy(false);
                  }
                }}
                className="px-4 py-2 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] font-bold cursor-pointer"
              >
                جلب الأوراق والبيانات
              </button>
            </div>
            {sheetMeta && (
              <div className="space-y-2 pt-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span>الأوراق في «{sheetMeta.title}»:</span>
                  <select
                    value={selectedSheetTab}
                    onChange={async (e) => {
                      const tabName = e.target.value;
                      setSelectedSheetTab(tabName);
                      setSheetRows(await readSheetValues(sheetMeta.spreadsheetId, `${tabName}!A1:H20`));
                    }}
                    className="rounded border border-[#CAD7D6] dark:border-[#2D4850] px-2 py-1"
                  >
                    {sheetMeta.sheetNames.map((n) => (
                      <option key={n} value={n}>{n}</option>
                    ))}
                  </select>
                </div>
                {sheetRows.length > 0 && (
                  <div className="overflow-x-auto max-h-56 border border-[#CAD7D6] dark:border-[#2D4850] rounded-lg">
                    <table className="w-full text-xs">
                      <tbody>
                        {sheetRows.map((r, ri) => (
                          <tr key={ri} className="border-b border-[#CAD7D6]/40">
                            {r.map((cell, ci) => (
                              <td key={ci} className="p-2">{cell}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {/* SLIDES */}
      {activeTab === 'slides' && (
        <section className="rounded-xl bg-white dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-4">
          <h3 className="font-heading text-base font-bold">إنشاء عرض تقديمي في Google Slides</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="p-4 rounded-xl bg-[#EEF3F2] dark:bg-[#1A2F35] space-y-2">
              <p className="font-bold">تصدير تحضير درس كشرائح عرض:</p>
              <select
                value={selectedPrepId}
                onChange={(e) => setSelectedPrepId(e.target.value)}
                className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-white dark:bg-[#0B1619] px-3 py-2"
              >
                {lessonPreps.map((p) => (
                  <option key={p.id} value={p.id}>{p.lessonTitle}</option>
                ))}
              </select>
              <button
                type="button"
                disabled={!selectedPrep}
                onClick={() => {
                  if (!selectedPrep) return;
                  setPendingConfirm({
                    title: 'إنشاء عرض Google Slides للدرس',
                    description: `سيتم إنشاء عرض تقديمي جديد في حسابك على Google Slides بعنوان «${selectedPrep.lessonTitle}».`,
                    confirmLabel: 'إنشاء العرض التقديمي',
                    onConfirm: async () => {
                      const res = await createGoogleSlidesDeck(`عرض درس: ${selectedPrep.lessonTitle}`, [
                        { heading: selectedPrep.lessonTitle, body: `${selectedPrep.subject} — ${selectedPrep.grade}\nالتمهيد: ${selectedPrep.introText}` },
                        { heading: 'الأهداف السلوكية', body: selectedPrep.behavioralObjectives.map((o, i) => `${i + 1}. ${o.text}`).join('\n') },
                        { heading: 'محتوى الدرس', body: selectedPrep.lessonContent },
                        { heading: 'التقويم والواجب', body: `التقويم: ${selectedPrep.assessmentText}\n\nالواجب: ${selectedPrep.homeworkText}` },
                      ]);
                      setLastSlidesUrl(res.url);
                      notify('success', 'تم إنشاء العرض التقديمي في Google Slides بنجاح.');
                    },
                  });
                }}
                className="px-4 py-2 rounded-lg bg-[#0F4C5C] text-white font-bold cursor-pointer disabled:opacity-50"
              >
                إنشاء شرائح من التحضير
              </button>
            </div>

            <div className="p-4 rounded-xl bg-[#EEF3F2] dark:bg-[#1A2F35] space-y-2">
              <p className="font-bold">تصدير بوستر تعليمي كشرائح:</p>
              <select
                value={selectedPosterId}
                onChange={(e) => setSelectedPosterId(e.target.value)}
                className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-white dark:bg-[#0B1619] px-3 py-2"
              >
                {posters.map((p) => (
                  <option key={p.id} value={p.id}>{p.title}</option>
                ))}
              </select>
              <button
                type="button"
                disabled={posters.length === 0}
                onClick={() => {
                  const poster = posters.find((p) => p.id === selectedPosterId) ?? posters[0];
                  if (!poster) return;
                  setPendingConfirm({
                    title: 'إنشاء عرض Google Slides للبوستر',
                    description: `سيتم تحويل البوستر «${poster.title}» إلى عرض شرائح في Google Slides.`,
                    confirmLabel: 'إنشاء الشرائح',
                    onConfirm: async () => {
                      const res = await createGoogleSlidesDeck(
                        poster.title,
                        poster.blocks.map((b) => ({ heading: b.title, body: b.body }))
                      );
                      setLastSlidesUrl(res.url);
                      notify('success', 'تم إنشاء شرائح البوستر في Google Slides.');
                    },
                  });
                }}
                className="px-4 py-2 rounded-lg bg-[#B87F1B] text-white font-bold cursor-pointer disabled:opacity-50"
              >
                إنشاء شرائح من البوستر
              </button>
            </div>
          </div>
          {lastSlidesUrl && (
            <p className="text-xs">
              <a href={lastSlidesUrl} target="_blank" rel="noreferrer" className="underline text-[#0F4C5C] dark:text-[#6EC3D1]">
                فتح العرض في Google Slides
              </a>
            </p>
          )}
        </section>
      )}

      {/* FORMS */}
      {activeTab === 'forms' && (
        <section className="rounded-xl bg-white dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-4 text-xs">
          <h3 className="font-heading text-base font-bold">توليد اختبار إلكتروني عبر Google Forms</h3>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedExamId}
              onChange={(e) => setSelectedExamId(e.target.value)}
              className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
            >
              {exams.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.title} ({ex.questions.length} سؤال)
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={exams.length === 0 && questionBanks.length === 0}
              onClick={() => {
                const exam = exams.find((e) => e.id === selectedExamId) ?? exams[0];
                const sourceQuestions = exam ? exam.questions : questionBanks.slice(0, 8);
                const formTitle = exam ? exam.title : `اختبار إلكتروني — ${settings.primarySubject || 'دفتر التحضير الذكي'}`;
                setPendingConfirm({
                  title: 'إنشاء نموذج Google Form للاختبار',
                  description: `سيتم إنشاء نموذج Google Forms بعنوان «${formTitle}» يتضمن ${sourceQuestions.length} سؤالاً.`,
                  confirmLabel: 'إنشاء النموذج الآن',
                  onConfirm: async () => {
                    const created = await createGoogleFormQuiz(
                      formTitle,
                      sourceQuestions.map((q) => ({ prompt: q.prompt, options: q.options }))
                    );
                    setLastFormLinks(created);
                    setFormIdInput(created.formId);
                    notify('success', 'تم إنشاء الاختبار في Google Forms بنجاح.');
                  },
                });
              }}
              className="px-4 py-2 rounded-lg bg-[#0F4C5C] text-white font-bold cursor-pointer disabled:opacity-50"
            >
              تصدير الاختبار إلى Google Forms
            </button>
          </div>
          {lastFormLinks && (
            <div className="p-3 rounded-lg bg-[#EEF3F2] dark:bg-[#1A2F35] flex flex-wrap gap-4">
              <a href={lastFormLinks.editUrl} target="_blank" rel="noreferrer" className="underline text-[#0F4C5C] dark:text-[#6EC3D1]">
                رابط تحرير النموذج
              </a>
              <a href={lastFormLinks.responderUri} target="_blank" rel="noreferrer" className="underline text-[#1E7E5F]">
                رابط إرسال الاختبار للطلاب
              </a>
            </div>
          )}

          <div className="pt-3 border-t border-[#CAD7D6] dark:border-[#2D4850] flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={formIdInput}
              onChange={(e) => setFormIdInput(e.target.value)}
              placeholder="Form ID للتحقق من عدد الاستجابات"
              className="flex-1 min-w-[200px] rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 ltr-isolate"
            />
            <button
              type="button"
              disabled={!formIdInput.trim()}
              onClick={async () => {
                try {
                  const cnt = await getGoogleFormResponsesCount(formIdInput);
                  setFormResponsesCount(cnt);
                } catch (err) {
                  handleWsError(err);
                }
              }}
              className="px-4 py-2 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] font-bold cursor-pointer"
            >
              فحص الاستجابات
            </button>
            {formResponsesCount !== null && (
              <span className="font-bold text-[#1E7E5F]">عدد الاستجابات: {formResponsesCount}</span>
            )}
          </div>
        </section>
      )}

      {/* GMAIL */}
      {activeTab === 'gmail' && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl bg-white dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-heading text-base font-bold">الرسائل الواردة (Gmail)</h3>
              <button
                type="button"
                onClick={async () => {
                  try {
                    setMessages(await listRecentGmailMessages(8));
                  } catch (err) {
                    handleWsError(err);
                  }
                }}
                className="px-3 py-1 rounded border border-[#CAD7D6] dark:border-[#2D4850] text-xs cursor-pointer"
              >
                تحديث
              </button>
            </div>
            {messages.length === 0 ? (
              <p className="text-xs opacity-65 py-4">لا توجد رسائل معروضة حالياً.</p>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto text-xs">
                {messages.map((m) => (
                  <div key={m.id} className="p-3 rounded-lg bg-[#F4F7F6] dark:bg-[#0B1619] border border-[#CAD7D6]/60 dark:border-[#2D4850]">
                    <p className="font-bold">{m.subject}</p>
                    <p className="opacity-70 truncate">{m.from}</p>
                    <p className="opacity-80 mt-1 line-clamp-2">{m.snippet}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl bg-white dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-5 space-y-3 text-xs">
            <h3 className="font-heading text-base font-bold">إرسال بريد عبر Gmail</h3>
            <input
              type="email"
              value={mailTo}
              onChange={(e) => setMailTo(e.target.value)}
              placeholder="البريد المستلم (مثلاً: supervisor@school.edu)"
              className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
            />
            <input
              type="text"
              value={mailSubject}
              onChange={(e) => setMailSubject(e.target.value)}
              placeholder="موضوع الرسالة"
              className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
            />
            <textarea
              rows={5}
              value={mailBody}
              onChange={(e) => setMailBody(e.target.value)}
              placeholder="نص الرسالة..."
              className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
            />
            <button
              type="button"
              disabled={!mailTo.trim() || !mailSubject.trim()}
              onClick={() =>
                setPendingConfirm({
                  title: 'تأكيد إرسال بريد إلكتروني عبر Gmail',
                  description: `سيتم إرسال رسالة بريدية فعلية إلى «${mailTo}» بعنوان «${mailSubject}».`,
                  confirmLabel: 'تأكيد الإرسال الآن',
                  onConfirm: async () => {
                    await sendGmailMessage(mailTo, mailSubject, mailBody);
                    setMailTo('');
                    setMailSubject('');
                    setMailBody('');
                    notify('success', 'تم إرسال الرسالة بنجاح عبر Gmail.');
                  },
                })
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F4C5C] text-white font-bold cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>إرسال عبر Gmail</span>
            </button>
          </div>
        </section>
      )}

      {/* CALENDAR */}
      {activeTab === 'calendar' && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
          <div className="rounded-xl bg-white dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-5 space-y-3">
            <h3 className="font-heading text-base font-bold">الأحداث القادمة في Google Calendar</h3>
            {events.length === 0 ? (
              <p className="opacity-65 py-4">لا توجد أحداث قادمة.</p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {events.map((ev) => (
                  <div key={ev.id} className="p-2.5 rounded-lg bg-[#EEF3F2] dark:bg-[#1A2F35] flex justify-between gap-2">
                    <div>
                      <p className="font-bold">{ev.summary}</p>
                      <p className="opacity-70 font-mono-num">{ev.start?.dateTime || ev.start?.date || ''}</p>
                    </div>
                    {ev.htmlLink && (
                      <a href={ev.htmlLink} target="_blank" rel="noreferrer" className="underline text-[#0F4C5C] dark:text-[#6EC3D1]">
                        فتح
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl bg-white dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-5 space-y-3">
            <h3 className="font-heading text-base font-bold">جدولة حصة أو اختبار في Calendar</h3>
            <input
              type="text"
              value={evSummary}
              onChange={(e) => setEvSummary(e.target.value)}
              placeholder="عنوان الحدث (مثلاً: حصة العلوم - الصف الخامس)"
              className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
            />
            <div className="grid grid-cols-3 gap-2">
              <input type="date" value={evDate} onChange={(e) => setEvDate(e.target.value)} className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-2 py-2 font-mono-num" />
              <input type="time" value={evStartTime} onChange={(e) => setEvStartTime(e.target.value)} className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-2 py-2 font-mono-num" />
              <input type="time" value={evEndTime} onChange={(e) => setEvEndTime(e.target.value)} className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-2 py-2 font-mono-num" />
            </div>
            <button
              type="button"
              disabled={!evSummary.trim()}
              onClick={() =>
                setPendingConfirm({
                  title: 'إضافة موعد إلى Google Calendar',
                  description: `سيتم إضافة الحدث «${evSummary}» بتاريخ ${evDate} (${evStartTime} - ${evEndTime}) بتوقيت عدن.`,
                  confirmLabel: 'إضافة إلى التقويم',
                  onConfirm: async () => {
                    await createCalendarLessonEvent({
                      summary: evSummary,
                      description: 'مُجدول عبر دفتر التحضير الذكي',
                      startIso: `${evDate}T${evStartTime}:00+03:00`,
                      endIso: `${evDate}T${evEndTime}:00+03:00`,
                    });
                    setEvSummary('');
                    setEvents(await listUpcomingCalendarEvents(10));
                    notify('success', 'تمت إضافة الموعد إلى Google Calendar.');
                  },
                })
              }
              className="px-4 py-2 rounded-lg bg-[#0F4C5C] text-white font-bold cursor-pointer disabled:opacity-50"
            >
              إضافة حدث إلى Google Calendar
            </button>
          </div>
        </section>
      )}

      {/* CONTACTS */}
      {activeTab === 'contacts' && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
          <div className="rounded-xl bg-white dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-5 space-y-3">
            <h3 className="font-heading text-base font-bold">جهات الاتصال (Google Contacts)</h3>
            {contacts.length === 0 ? (
              <p className="opacity-65 py-4">لا توجد جهات اتصال محملة.</p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {contacts.map((c) => (
                  <div key={c.resourceName} className="p-2.5 rounded-lg bg-[#EEF3F2] dark:bg-[#1A2F35] flex justify-between gap-2">
                    <span className="font-bold">{c.displayName}</span>
                    <span className="opacity-75 font-mono-num">{c.email || c.phone || '—'}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl bg-white dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-5 space-y-3">
            <h3 className="font-heading text-base font-bold">إضافة جهة اتصال (معلم / مشرف)</h3>
            <input type="text" value={contactName} onChange={(e) => setContactName(e.target.value)} placeholder="الاسم" className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2" />
            <input type="email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} placeholder="البريد الإلكتروني" className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2" />
            <input type="tel" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} placeholder="رقم الهاتف" className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2" />
            <button
              type="button"
              disabled={!contactName.trim()}
              onClick={() =>
                setPendingConfirm({
                  title: 'إضافة جهة اتصال إلى Google Contacts',
                  description: `سيتم حفظ جهة الاتصال «${contactName}» في حساب Google Contacts الخاص بك.`,
                  confirmLabel: 'حفظ جهة الاتصال',
                  onConfirm: async () => {
                    await createGoogleContact({ givenName: contactName, email: contactEmail, phone: contactPhone });
                    setContactName('');
                    setContactEmail('');
                    setContactPhone('');
                    setContacts(await listGoogleContacts(25));
                    notify('success', 'تمت إضافة جهة الاتصال بنجاح.');
                  },
                })
              }
              className="px-4 py-2 rounded-lg bg-[#0F4C5C] text-white font-bold cursor-pointer disabled:opacity-50"
            >
              إضافة إلى Google Contacts
            </button>
          </div>
        </section>
      )}

      {/* KEEP */}
      {activeTab === 'keep' && (
        <section className="rounded-xl bg-white dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-4 text-xs">
          <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-[#B87F1B] flex items-start gap-3">
            <Info className="w-5 h-5 text-[#B87F1B] shrink-0" />
            <div className="space-y-1">
              <p className="font-bold text-[#B87F1B]">سياسة Google Keep الرسمية:</p>
              <p className="opacity-85 leading-relaxed">
                تقصر Google واجهة Google Keep API على حسابات Google Workspace المؤسسية المفعّل فيها تفويض النطاق (Domain-Wide Delegation). يمكنك فحص التوفر لحسابك، أو حفظ ملاحظاتك السريعة مباشرة إلى Google Docs أو Google Drive أدناه.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={async () => {
              const res = await listKeepNotesIfEnterprise();
              setKeepResult(res);
            }}
            className="px-4 py-2 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] font-bold cursor-pointer"
          >
            فحص صلاحية Google Keep لحسابي
          </button>

          {keepResult && (
            <div className="p-3 rounded-lg bg-[#EEF3F2] dark:bg-[#1A2F35] space-y-1">
              <p className="font-bold">{keepResult.notice}</p>
              {keepResult.notes.map((n) => (
                <p key={n.name}>• {n.title || n.name}</p>
              ))}
            </div>
          )}

          <div className="pt-3 border-t border-[#CAD7D6] dark:border-[#2D4850] space-y-2">
            <p className="font-bold">حفظ ملاحظة سريعة مباشرة إلى Google Drive:</p>
            <input
              type="text"
              value={keepDraftTitle}
              onChange={(e) => setKeepDraftTitle(e.target.value)}
              placeholder="عنوان الملاحظة"
              className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
            />
            <textarea
              rows={3}
              value={keepDraftBody}
              onChange={(e) => setKeepDraftBody(e.target.value)}
              placeholder="نص الملاحظة التربوية..."
              className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
            />
            <button
              type="button"
              disabled={!keepDraftTitle.trim()}
              onClick={() =>
                setPendingConfirm({
                  title: 'حفظ الملاحظة في Google Drive',
                  description: `سيتم حفظ الملاحظة «${keepDraftTitle}» كملف في Google Drive الخاص بك.`,
                  confirmLabel: 'حفظ الملاحظة',
                  onConfirm: async () => {
                    await uploadTextFileToDrive(`ملاحظة-${keepDraftTitle}.txt`, keepDraftBody);
                    setKeepDraftTitle('');
                    setKeepDraftBody('');
                    notify('success', 'تم حفظ الملاحظة في Google Drive.');
                  },
                })
              }
              className="px-4 py-2 rounded-lg bg-[#0F4C5C] text-white font-bold cursor-pointer disabled:opacity-50"
            >
              حفظ الملاحظة في Google Drive
            </button>
          </div>
        </section>
      )}

      {/* EXPLICIT CONFIRMATION MODAL BEFORE ANY WORKSPACE WRITE/SEND/DELETE */}
      {pendingConfirm && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-2xl bg-white dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-2">
              <AlertTriangle className={`w-5 h-5 ${pendingConfirm.danger ? 'text-red-600' : 'text-[#B87F1B]'}`} />
              <h4 className="font-heading text-base font-bold">{pendingConfirm.title}</h4>
            </div>
            <p className="text-xs leading-relaxed opacity-85">{pendingConfirm.description}</p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setPendingConfirm(null)}
                className="px-4 py-2 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] text-xs font-semibold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void runConfirmedAction()}
                className={`px-4 py-2 rounded-lg text-white text-xs font-bold cursor-pointer disabled:opacity-60 ${
                  pendingConfirm.danger ? 'bg-red-600 hover:bg-red-700' : 'bg-[#0F4C5C] hover:bg-[#08323D]'
                }`}
              >
                {busy ? 'جارٍ التنفيذ...' : pendingConfirm.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
