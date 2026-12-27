import React, { useState } from 'react';
import {
  LayoutDashboard,
  FolderTree,
  BookOpen,
  Wand2,
  FileEdit,
  FileSpreadsheet,
  KeyRound,
  Presentation,
  Network,
  FileText,
  ClipboardCheck,
  HelpCircle,
  CalendarRange,
  Archive,
  Building2,
  Users,
  ShieldCheck,
  BarChart3,
  Settings,
  HardDriveDownload,
  BookMarked,
  Lock,
  UserX,
  Menu,
  X,
  Sun,
  Moon,
  Wifi,
  WifiOff,
  RefreshCw,
  AlertTriangle,
  Sparkles,
  LogOut,
  ArrowRight,
  Cloud,
  Info,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { ScreenId } from '../types';
import { PWAInstallButton } from './FeedbackHost';
import { canAccessScreen, isSandboxUser, ROLE_LABELS } from '../utils/authUtils';

interface NavGroup {
  title: string;
  items: { id: ScreenId; label: string; icon: React.ComponentType<{ className?: string }> }[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    title: 'الرئيسية والتحضير',
    items: [
      { id: 'dashboard', label: 'لوحة التحكم الرئيسية', icon: LayoutDashboard },
      { id: 'smart-prep', label: 'مركز التحضير الذكي', icon: Wand2 },
      { id: 'prep-editor', label: 'محرر التحضير ومعاينة A4', icon: FileEdit },
      { id: 'pedagogical-tools', label: 'الأدوات التربوية المساندة', icon: Sparkles },
      { id: 'study-plans', label: 'مركز الخطط الدراسية', icon: CalendarRange },
    ],
  },
  {
    title: 'المناهج والمكتبة',
    items: [
      { id: 'curriculum', label: 'مركز بناء المناهج', icon: FolderTree },
      { id: 'library', label: 'مكتبة الكتب والمراجع', icon: BookOpen },
      { id: 'question-bank', label: 'بنك الأسئلة', icon: HelpCircle },
    ],
  },
  {
    title: 'مركز الإنتاج التعليمي',
    items: [
      { id: 'worksheets', label: 'مركز أوراق العمل', icon: FileSpreadsheet },
      { id: 'answer-keys', label: 'مركز نماذج الإجابة', icon: KeyRound },
      { id: 'posters', label: 'مركز البوسترات التعليمية', icon: Presentation },
      { id: 'concept-maps', label: 'مركز خرائط المفاهيم', icon: Network },
      { id: 'summaries', label: 'مركز الملخصات التعليمية', icon: FileText },
      { id: 'exams', label: 'مركز الاختبارات', icon: ClipboardCheck },
      { id: 'archive', label: 'الأرشيف والمخرجات', icon: Archive },
    ],
  },
  {
    title: 'المدرسة والإشراف',
    items: [
      { id: 'school-portal', label: 'بوابة المدرسة', icon: Building2 },
      { id: 'teachers-admin', label: 'إدارة الحسابات والأسرار', icon: Users },
      { id: 'supervision', label: 'مركز الإشراف والاعتماد', icon: ShieldCheck },
      { id: 'reports', label: 'التقارير والإحصائيات', icon: BarChart3 },
    ],
  },
  {
    title: 'التكامل والنظام',
    items: [
      { id: 'workspace', label: 'خدمات Google Workspace', icon: Cloud },
      { id: 'settings', label: 'الإعدادات', icon: Settings },
      { id: 'backup', label: 'المزامنة والنسخ الاحتياطي', icon: HardDriveDownload },
      { id: 'help', label: 'المساعدة ودليل الاستخدام', icon: BookMarked },
      { id: 'about', label: 'حول التطبيق', icon: Info },
      { id: 'privacy', label: 'سياسة الخصوصية', icon: Lock },
      { id: 'delete-account', label: 'حذف الحساب والبيانات', icon: UserX },
    ],
  },
];

export const LayoutShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    activeScreen,
    setActiveScreen,
    canGoBack,
    goBackScreen,
    refreshCurrentView,
    isOnline,
    syncState,
    syncQueue,
    triggerSyncNow,
    settings,
    updateSettings,
    currentUser,
    logoutSession,
  } = useApp();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const currentItem = NAV_GROUPS.flatMap((g) => g.items).find((i) => i.id === activeScreen);

  const syncLabel = (() => {
    if (!isOnline || syncState === 'offline') return 'غير متصل (وضع محلي)';
    if (syncState === 'syncing') return 'جارٍ المزامنة...';
    if (syncState === 'conflict') return 'يوجد تعارض يحتاج مراجعة';
    if (syncState === 'error') return 'فشلت المزامنة (محفوظ محلياً)';
    if (syncState === 'synced') return 'متصل ومتزامن';
    return 'وضع محلي مستقل';
  })();

  const toggleTheme = () => {
    const next = settings.themeMode === 'dark' ? 'light' : 'dark';
    updateSettings({ themeMode: next });
  };

  const roleLabel = ROLE_LABELS[currentUser.role] ?? 'معلم';
  const visibleNavGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => canAccessScreen(currentUser, item.id)),
  })).filter((group) => group.items.length > 0);
  const inSandbox = isSandboxUser(currentUser);

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#F4F7F6] dark:bg-[#0B1619] text-[#122328] dark:text-[#EAF2F3]">
      {/* Desktop Right Sidebar (RTL) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-72 lg:shrink-0 border-l border-[#CAD7D6] dark:border-[#2D4850] bg-[#FFFFFF] dark:bg-[#122227] h-screen sticky top-0 no-print">
        <div className="p-5 border-b border-[#CAD7D6] dark:border-[#2D4850] flex items-center gap-3">
          <img
            src="/icon.svg"
            alt="شعار دفتر التحضير الذكي"
            className="w-10 h-10 rounded-lg shrink-0"
            referrerPolicy="no-referrer"
          />
          <div className="min-w-0">
            <h1 className="font-heading text-base font-bold text-[#0F4C5C] dark:text-[#6EC3D1] truncate">
              دفتر التحضير الذكي
            </h1>
            <p className="text-xs text-[#122328]/65 dark:text-[#EAF2F3]/65 truncate">
              {currentUser.fullName || currentUser.displayName} · {roleLabel}
            </p>
          </div>
        </div>

        <nav aria-label="القائمة الرئيسية" className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {visibleNavGroups.map((group) => (
            <div key={group.title}>
              <h2 className="px-3 mb-1.5 text-xs font-semibold text-[#122328]/55 dark:text-[#EAF2F3]/55">
                {group.title}
              </h2>
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeScreen === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => setActiveScreen(item.id)}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors cursor-pointer text-right ${
                          active
                            ? 'bg-[#0F4C5C] text-white dark:bg-[#6EC3D1] dark:text-[#08323D] font-semibold'
                            : 'text-[#122328]/85 dark:text-[#EAF2F3]/85 hover:bg-[#EEF3F2] dark:hover:bg-[#1A2F35]'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="p-4 border-t border-[#CAD7D6] dark:border-[#2D4850] space-y-2 text-[11px] text-[#122328]/65 dark:text-[#EAF2F3]/65">
          <button
            type="button"
            onClick={logoutSession}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/30 font-semibold text-xs cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>تسجيل الخروج</span>
          </button>
          <p className="font-medium text-[#0F4C5C] dark:text-[#6EC3D1]">تصميم وتطوير بواسطة عصام جمال الدين</p>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar (Strict 3-zone contract) */}
        <header className="app-topbar sticky top-0 z-30 bg-[#FFFFFF] dark:bg-[#122227] border-b border-[#CAD7D6] dark:border-[#2D4850] px-4 lg:px-8 h-14 flex items-center justify-between gap-4 no-print">
          {/* Zone 1: Back + Refresh + Mobile Menu + Current Page Title */}
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="فتح القائمة"
              className="lg:hidden p-2 rounded-lg hover:bg-[#EEF3F2] dark:hover:bg-[#1A2F35] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              disabled={!canGoBack && activeScreen === 'dashboard'}
              onClick={goBackScreen}
              title="رجوع"
              aria-label="رجوع"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] text-xs font-semibold hover:bg-[#EEF3F2] dark:hover:bg-[#1A2F35] disabled:opacity-40 cursor-pointer shrink-0"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">رجوع</span>
            </button>
            <button
              type="button"
              onClick={() => refreshCurrentView()}
              title="تحديث"
              aria-label="تحديث"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] text-xs font-semibold hover:bg-[#EEF3F2] dark:hover:bg-[#1A2F35] cursor-pointer shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">تحديث</span>
            </button>
            <span className="font-heading text-base lg:text-lg font-bold text-[#122328] dark:text-[#EAF2F3] truncate">
              {currentItem?.label ?? 'دفتر التحضير الذكي'}
            </span>
          </div>

          {/* Zone 2: Connectivity & Sync State (Explicit text + icon) */}
          <div className="hidden sm:flex items-center gap-2 text-xs text-[#122328]/75 dark:text-[#EAF2F3]/75 whitespace-nowrap shrink-0">
            {!isOnline || syncState === 'offline' ? (
              <WifiOff className="w-3.5 h-3.5 text-[#B87F1B]" />
            ) : syncState === 'error' || syncState === 'conflict' ? (
              <AlertTriangle className="w-3.5 h-3.5 text-[#B87F1B]" />
            ) : (
              <Wifi className="w-3.5 h-3.5 text-[#1E7E5F]" />
            )}
            <span>{syncLabel}</span>
            {syncQueue.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => triggerSyncNow()}
                  className="inline-flex items-center gap-1 underline hover:text-[#0F4C5C] dark:hover:text-[#6EC3D1] cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span className="font-mono-num">{syncQueue.length}</span> بانتظار المزامنة
                </button>
              </>
            )}
          </div>

          {/* Zone 3: Theme + Install + Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="تبديل المظهر الفاتح والداكن"
              className="p-2 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] hover:bg-[#EEF3F2] dark:hover:bg-[#1A2F35] cursor-pointer"
            >
              {settings.themeMode === 'dark' ? <Sun className="w-4 h-4 text-[#D9A441]" /> : <Moon className="w-4 h-4" />}
            </button>
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => setActiveScreen('smart-prep')}
              className="hidden md:inline-flex items-center gap-1.5 rounded-lg bg-[#B87F1B] hover:bg-[#9C6A14] text-white px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <Wand2 className="w-3.5 h-3.5" />
              <span>تحضير درس جديد</span>
            </button>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 lg:p-8 pb-20 lg:pb-10 max-w-[1440px] w-full mx-auto">
          {inSandbox && (
            <div className="mb-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-[#B87F1B] px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 no-print">
              <span className="font-bold text-[#B87F1B]">
                وضع الاختبار المعزول ({roleLabel}): التعديلات محصورة في بيئة التجارب ولا تمس بيانات المستخدمين الحقيقيين.
              </span>
            </div>
          )}
          {children}
        </main>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="fixed inset-0 bg-black/45" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-80 max-w-[85vw] bg-[#FFFFFF] dark:bg-[#122227] h-full overflow-y-auto p-4 border-l border-[#CAD7D6] dark:border-[#2D4850]">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-[#CAD7D6] dark:border-[#2D4850]">
              <div className="flex items-center gap-2.5">
                <img src="/icon.svg" alt="شعار" className="w-8 h-8 rounded" referrerPolicy="no-referrer" />
                <div>
                  <p className="font-heading font-bold text-sm text-[#0F4C5C] dark:text-[#6EC3D1]">دفتر التحضير الذكي</p>
                  <p className="text-[11px] opacity-70">تصميم عصام جمال الدين · 2.0.0</p>
                </div>
              </div>
              <button type="button" onClick={() => setMobileMenuOpen(false)} className="p-2 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              {visibleNavGroups.map((group) => (
                <div key={group.title}>
                  <h3 className="text-xs font-semibold opacity-60 px-2 mb-1">{group.title}</h3>
                  <ul className="space-y-0.5">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active = activeScreen === item.id;
                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            onClick={() => {
                              setActiveScreen(item.id);
                              setMobileMenuOpen(false);
                            }}
                            className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm cursor-pointer text-right ${
                              active
                                ? 'bg-[#0F4C5C] text-white dark:bg-[#6EC3D1] dark:text-[#08323D] font-semibold'
                                : 'hover:bg-[#EEF3F2] dark:hover:bg-[#1A2F35]'
                            }`}
                          >
                            <Icon className="w-4 h-4 shrink-0" />
                            <span>{item.label}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation Bar (< 15% viewport height) */}
      <nav
        aria-label="التنقل السريع"
        className="mobile-bottom-nav lg:hidden fixed bottom-0 inset-x-0 z-30 h-14 bg-[#FFFFFF] dark:bg-[#122227] border-t border-[#CAD7D6] dark:border-[#2D4850] grid grid-cols-5 no-print"
      >
        {(
          [
            { id: 'dashboard', label: 'الرئيسية', icon: LayoutDashboard },
            { id: 'curriculum', label: 'المناهج', icon: FolderTree },
            { id: 'smart-prep', label: 'التحضير', icon: Wand2 },
            { id: 'archive', label: 'الأرشيف', icon: Archive },
            { id: 'settings', label: 'الإعدادات', icon: Settings },
          ] as { id: ScreenId; label: string; icon: React.ComponentType<{ className?: string }> }[]
        )
          .filter((item) => canAccessScreen(currentUser, item.id))
          .map((item) => {
          const Icon = item.icon;
          const active = activeScreen === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveScreen(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] cursor-pointer ${
                active ? 'text-[#0F4C5C] dark:text-[#6EC3D1] font-bold' : 'opacity-70'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
