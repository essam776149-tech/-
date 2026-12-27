import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { LayoutShell } from './components/LayoutShell';
import { FeedbackHost } from './components/FeedbackHost';
import { LoginScreen } from './screens/LoginScreen';
import { DashboardScreen } from './screens/DashboardScreen';
import { CurriculumScreen } from './screens/CurriculumScreen';
import { LibraryScreen } from './screens/LibraryScreen';
import { SmartPrepScreen } from './screens/SmartPrepScreen';
import { PrepEditorScreen } from './screens/PrepEditorScreen';
import { WorksheetsScreen } from './screens/WorksheetsScreen';
import { AnswerKeysScreen } from './screens/AnswerKeysScreen';
import { PostersScreen } from './screens/PostersScreen';
import { ConceptMapsScreen } from './screens/ConceptMapsScreen';
import { SummariesScreen } from './screens/SummariesScreen';
import { ExamsScreen } from './screens/ExamsScreen';
import { QuestionBankScreen } from './screens/QuestionBankScreen';
import { StudyPlansScreen } from './screens/StudyPlansScreen';
import { PedagogicalToolsScreen } from './screens/PedagogicalToolsScreen';
import { ArchiveScreen } from './screens/ArchiveScreen';
import { SchoolPortalScreen } from './screens/SchoolPortalScreen';
import { TeachersAdminScreen } from './screens/TeachersAdminScreen';
import { SupervisionScreen } from './screens/SupervisionScreen';
import { ReportsScreen } from './screens/ReportsScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { BackupRestoreScreen } from './screens/BackupRestoreScreen';
import { HelpScreen } from './screens/HelpScreen';
import { AboutScreen } from './screens/AboutScreen';
import { WorkspaceHubScreen } from './screens/WorkspaceHubScreen';
import { PrivacyScreen } from './screens/PrivacyScreen';
import { DeleteAccountScreen } from './screens/DeleteAccountScreen';
import { canAccessScreen } from './utils/authUtils';

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[#F4F7F6] text-[#122328]">
          <div className="max-w-md w-full rounded-xl bg-white border border-[#CAD7D6] p-6 space-y-3 text-center">
            <h2 className="font-heading text-lg font-bold text-red-600">حدث خطأ غير متوقع</h2>
            <p className="text-xs opacity-80">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-lg bg-[#0F4C5C] text-white text-xs font-semibold cursor-pointer"
            >
              إعادة تحميل التطبيق
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const ActiveScreenView: React.FC = () => {
  const { activeScreen, refreshTick } = useApp();

  const renderScreen = () => {
    switch (activeScreen) {
      case 'dashboard':
        return <DashboardScreen />;
      case 'curriculum':
        return <CurriculumScreen />;
      case 'library':
        return <LibraryScreen />;
      case 'smart-prep':
        return <SmartPrepScreen />;
      case 'prep-editor':
        return <PrepEditorScreen />;
      case 'worksheets':
        return <WorksheetsScreen />;
      case 'answer-keys':
        return <AnswerKeysScreen />;
      case 'posters':
        return <PostersScreen />;
      case 'concept-maps':
        return <ConceptMapsScreen />;
      case 'summaries':
        return <SummariesScreen />;
      case 'exams':
        return <ExamsScreen />;
      case 'question-bank':
        return <QuestionBankScreen />;
      case 'study-plans':
        return <StudyPlansScreen />;
      case 'pedagogical-tools':
        return <PedagogicalToolsScreen />;
      case 'archive':
        return <ArchiveScreen />;
      case 'school-portal':
        return <SchoolPortalScreen />;
      case 'teachers-admin':
        return <TeachersAdminScreen />;
      case 'supervision':
        return <SupervisionScreen />;
      case 'reports':
        return <ReportsScreen />;
      case 'settings':
        return <SettingsScreen />;
      case 'backup':
        return <BackupRestoreScreen />;
      case 'help':
        return <HelpScreen />;
      case 'about':
        return <AboutScreen />;
      case 'workspace':
        return <WorkspaceHubScreen />;
      case 'privacy':
        return <PrivacyScreen />;
      case 'delete-account':
        return <DeleteAccountScreen />;
      default:
        return <DashboardScreen />;
    }
  };

  return <React.Fragment key={refreshTick}>{renderScreen()}</React.Fragment>;
};

const ForcePasswordChangeGate: React.FC = () => {
  const { currentUser, changeOwnPassword, logoutSession, notify } = useApp();
  const [oldPw, setOldPw] = React.useState('');
  const [newPw, setNewPw] = React.useState('');
  const [confirmPw, setConfirmPw] = React.useState('');
  const [err, setErr] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (newPw !== confirmPw) {
      setErr('كلمتا المرور الجديدتان غير متطابقتين.');
      return;
    }
    setBusy(true);
    try {
      const res = await changeOwnPassword(oldPw, newPw);
      if (!res.ok) {
        setErr(res.message);
      } else {
        notify('success', res.message);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div dir="rtl" className="min-h-screen bg-[#f5f3ee] dark:bg-[#0b1316] flex items-center justify-center p-4">
      <div className="max-w-md w-full rounded-3xl bg-white dark:bg-[#131d21] border-2 border-[#B87F1B] p-6 md:p-8 shadow-xl space-y-4">
        <div className="space-y-1">
          <p className="text-xs font-bold text-[#B87F1B]">إجراء أمني إلزامي</p>
          <h2 className="font-heading text-xl font-extrabold text-[#0F4C5C] dark:text-[#6EC3D1]">
            تعيين كلمة مرور قوية جديدة للمتابعة
          </h2>
          <p className="text-xs opacity-80 leading-relaxed">
            الحساب <strong>{currentUser.fullName || currentUser.displayName}</strong> ({currentUser.username}) يتطلب استبدال كلمة المرور الأولية فوراً بكلمة مرور قوية (8 خانات فأكثر تجمع الحروف والأرقام، ويُمنع استخدام كلمات المرور الضعيفة أو الشائعة).
          </p>
        </div>

        {err && (
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs font-semibold">
            {err}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3 text-sm">
          <div>
            <label className="block text-xs font-bold mb-1">كلمة المرور الحالية</label>
            <input
              type="password"
              required
              value={oldPw}
              onChange={(e) => setOldPw(e.target.value)}
              className="w-full rounded-xl border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">كلمة المرور الجديدة القوية</label>
            <input
              type="password"
              required
              minLength={8}
              value={newPw}
              onChange={(e) => setNewPw(e.target.value)}
              placeholder="8 أحرف وأرقام على الأقل"
              className="w-full rounded-xl border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">تأكيد كلمة المرور الجديدة</label>
            <input
              type="password"
              required
              minLength={8}
              value={confirmPw}
              onChange={(e) => setConfirmPw(e.target.value)}
              className="w-full rounded-xl border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
            />
          </div>
          <div className="flex items-center justify-between gap-2 pt-2">
            <button
              type="button"
              onClick={logoutSession}
              className="px-4 py-2 rounded-xl border border-[#CAD7D6] dark:border-[#2D4850] text-xs font-semibold cursor-pointer"
            >
              تسجيل الخروج
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2.5 rounded-xl bg-[#0F4C5C] hover:bg-[#08323D] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              {busy ? 'جارٍ التحديث...' : 'حفظ كلمة المرور ودخول المنصة'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const RootGate: React.FC = () => {
  const { loading, isAuthenticated, activeScreen, setActiveScreen, goBackScreen, refreshCurrentView, currentUser } = useApp();

  React.useEffect(() => {
    if (isAuthenticated && !canAccessScreen(currentUser, activeScreen)) {
      setActiveScreen('dashboard');
    }
  }, [isAuthenticated, currentUser, activeScreen, setActiveScreen]);

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-[#F4F7F6] dark:bg-[#0B1619]">
        <div className="w-10 h-10 rounded-full border-2 border-[#0F4C5C] border-t-transparent animate-spin mb-3" />
        <p className="text-sm font-medium text-[#122328] dark:text-[#EAF2F3]">
          جارٍ تهيئة دفتر التحضير الذكي...
        </p>
      </div>
    );
  }

  // Standalone routes accessible before authentication (About, Privacy, Delete Account)
  if (!isAuthenticated) {
    if (activeScreen === 'about') {
      return (
        <div className="min-h-screen bg-[#F4F7F6] dark:bg-[#0B1619] p-6">
          <AboutScreen standalone />
        </div>
      );
    }
    if (activeScreen === 'privacy') {
      return (
        <div className="min-h-screen bg-[#F4F7F6] dark:bg-[#0B1619] p-6 space-y-4">
          <div className="max-w-4xl mx-auto flex justify-between">
            <button type="button" onClick={goBackScreen} className="px-3.5 py-1.5 rounded-lg border border-[#CAD7D6] bg-white dark:bg-[#122227] text-xs font-bold cursor-pointer">
              رجوع
            </button>
            <button type="button" onClick={() => refreshCurrentView()} className="px-3.5 py-1.5 rounded-lg border border-[#CAD7D6] bg-white dark:bg-[#122227] text-xs font-bold cursor-pointer">
              تحديث
            </button>
          </div>
          <PrivacyScreen />
        </div>
      );
    }
    if (activeScreen === 'delete-account') {
      return (
        <div className="min-h-screen bg-[#F4F7F6] dark:bg-[#0B1619] p-6 space-y-4">
          <div className="max-w-4xl mx-auto flex justify-between">
            <button type="button" onClick={goBackScreen} className="px-3.5 py-1.5 rounded-lg border border-[#CAD7D6] bg-white dark:bg-[#122227] text-xs font-bold cursor-pointer">
              رجوع
            </button>
            <button type="button" onClick={() => refreshCurrentView()} className="px-3.5 py-1.5 rounded-lg border border-[#CAD7D6] bg-white dark:bg-[#122227] text-xs font-bold cursor-pointer">
              تحديث
            </button>
          </div>
          <DeleteAccountScreen />
        </div>
      );
    }
    return <LoginScreen />;
  }

  if (currentUser.mustChangePassword) {
    return <ForcePasswordChangeGate />;
  }

  return (
    <LayoutShell>
      {canAccessScreen(currentUser, activeScreen) ? <ActiveScreenView /> : <DashboardScreen />}
    </LayoutShell>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <RootGate />
        <FeedbackHost />
      </AppProvider>
    </ErrorBoundary>
  );
}
