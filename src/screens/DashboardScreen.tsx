import React, { useEffect, useMemo, useState } from 'react';
import {
  Wand2,
  BookOpen,
  FileSpreadsheet,
  Clock,
  Calendar,
  ArrowLeft,
  ClipboardCheck,
  Network,
  HelpCircle,
  FileText,
  Presentation,
  Archive,
  Sparkles,
  CheckSquare,
  Square,
  Plus,
  Trash2,
  SlidersHorizontal,
  Award,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { TeacherTask, YemenOccasion } from '../types';
import {
  ARABIC_DAYS,
  formatDigitalClock,
  formatGregorianDate,
  formatHijriDate,
  getActiveOccasionsForDate,
  getAdenDateParts,
  getAdenTimeGreeting,
  getArabicDayName,
  getCurrentAndNextPeriod,
  getDailyPedagogicalQuote,
} from '../utils/dateTime';

export const DashboardScreen: React.FC = () => {
  const {
    settings,
    updateSettings,
    currentUser,
    lessonPreps,
    occasions,
    saveRecord,
    deleteRecord,
    setActiveScreen,
    setActivePrepId,
    notify,
  } = useApp();

  const [now, setNow] = useState(() => new Date());
  const [showOccasionsPanel, setShowOccasionsPanel] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskTime, setNewTaskTime] = useState('');
  const [occasionForm, setOccasionForm] = useState({
    title: '',
    category: 'custom' as YemenOccasion['category'],
    calendarType: 'gregorian' as YemenOccasion['calendarType'],
    monthDay: '',
    greetingMessage: '',
  });

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const periodStatus = getCurrentAndNextPeriod(settings.weeklySchedule, settings.workDays, now);
  const adenParts = useMemo(() => getAdenDateParts(now), [now]);
  const timeGreeting = useMemo(() => getAdenTimeGreeting(now), [now]);
  const activeOccasions = useMemo(
    () => getActiveOccasionsForDate(now, settings.hijriOffsetDays, occasions),
    [now, settings.hijriOffsetDays, occasions]
  );
  const dailyQuote = useMemo(() => getDailyPedagogicalQuote(now), [now]);

  const activePreps = lessonPreps.filter((p) => {
    if (p.archived) return false;
    const isSandboxRecord = p.schoolId === 'school_test_sandbox' || p.id.startsWith('sandbox_');
    const userIsSandbox =
      Boolean(currentUser.isTestAccount) ||
      currentUser.role === 'admin_tester' ||
      currentUser.schoolId === 'school_test_sandbox';
    if (userIsSandbox) return isSandboxRecord || p.ownerId === currentUser.id;
    return !isSandboxRecord;
  });
  const recentPreps = activePreps.slice(0, 5);
  const tasks = settings.dailyTasks ?? [];

  const todayPeriods = useMemo(
    () =>
      settings.weeklySchedule
        .filter((s) => s.dayIndex === adenParts.dayIndex)
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [settings.weeklySchedule, adenParts.dayIndex]
  );

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTaskTitle.trim();
    if (!title) return;
    const task: TeacherTask = {
      id: `task_${Date.now()}`,
      title,
      dueTime: newTaskTime.trim() || undefined,
      completed: false,
      createdAt: new Date().toISOString(),
    };
    await updateSettings({ dailyTasks: [task, ...tasks] });
    setNewTaskTitle('');
    setNewTaskTime('');
  };

  const handleToggleTask = async (taskId: string) => {
    await updateSettings({
      dailyTasks: tasks.map((t) => (t.id === taskId ? { ...t, completed: !t.completed } : t)),
    });
  };

  const handleDeleteTask = async (taskId: string) => {
    await updateSettings({
      dailyTasks: tasks.filter((t) => t.id !== taskId),
    });
  };

  const handleAddOccasion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!occasionForm.title.trim() || !occasionForm.greetingMessage.trim()) {
      notify('error', 'يرجى كتابة عنوان المناسبة ورسالة التهنئة.');
      return;
    }
    const nowIso = new Date().toISOString();
    const item: YemenOccasion = {
      id: `occ_${Date.now()}`,
      title: occasionForm.title.trim(),
      category: occasionForm.category,
      calendarType: occasionForm.calendarType,
      monthDay: occasionForm.monthDay.trim() || undefined,
      greetingMessage: occasionForm.greetingMessage.trim(),
      enabled: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    await saveRecord('occasions', item);
    setOccasionForm({
      title: '',
      category: 'custom',
      calendarType: 'gregorian',
      monthDay: '',
      greetingMessage: '',
    });
    notify('success', `تمت إضافة مناسبة "${item.title}".`);
  };

  const displayName = currentUser.fullName || settings.teacherName || currentUser.displayName;

  return (
    <div className="space-y-7">
      {/* 1. Smart Welcome Card (Yemen Asia/Aden + Occasions + Daily Wisdom) */}
      <section className="rounded-2xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 lg:p-7 shadow-sm">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-8 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#B87F1B] dark:text-[#D9A441]">
                  {timeGreeting.periodLabel}
                </p>
                {settings.schoolName && (
                  <span className="text-xs font-semibold text-[#0F4C5C] dark:text-[#6EC3D1]">
                    {settings.schoolName}
                  </span>
                )}
              </div>

              <h2 className="font-heading text-2xl lg:text-3xl font-extrabold text-[#122328] dark:text-[#EAF2F3] [text-wrap:balance]">
                {timeGreeting.greeting}
                {displayName && displayName !== 'مستخدم محلي' ? `، أ. ${displayName}` : ''}
              </h2>

              {activeOccasions.length > 0 && (
                <div className="space-y-2 pt-1">
                  {activeOccasions.map((occ) => (
                    <div
                      key={occ.id}
                      className="rounded-xl bg-[#EEF3F2] dark:bg-[#1A2F35] border-r-4 border-[#B87F1B] px-4 py-2.5 text-xs md:text-sm"
                    >
                      <p className="font-bold text-[#0F4C5C] dark:text-[#6EC3D1]">{occ.title}</p>
                      <p className="text-[#122328]/85 dark:text-[#EAF2F3]/85 mt-0.5">{occ.greetingMessage}</p>
                    </div>
                  ))}
                </div>
              )}

              <div className="rounded-xl bg-[#F4F7F6] dark:bg-[#0B1619] border border-[#CAD7D6]/80 dark:border-[#2D4850] px-4 py-3 text-xs md:text-sm text-[#122328]/85 dark:text-[#EAF2F3]/85 flex items-start gap-2.5">
                <Award className="w-4 h-4 text-[#B87F1B] shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-[#0F4C5C] dark:text-[#6EC3D1]">إضاءة تربوية اليوم: </span>
                  <span>{dailyQuote}</span>
                </div>
              </div>
            </div>

            {/* Primary Home Actions */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => setActiveScreen('smart-prep')}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0F4C5C] hover:bg-[#08323D] text-white px-5 py-2.5 text-sm font-bold cursor-pointer transition-colors shadow-sm"
              >
                <Wand2 className="w-4 h-4" />
                <span>تحضير جديد</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveScreen('library')}
                className="inline-flex items-center gap-2 rounded-xl bg-[#B87F1B] hover:bg-[#9c6912] text-white px-4 py-2.5 text-sm font-bold cursor-pointer transition-colors shadow-sm"
              >
                <BookOpen className="w-4 h-4" />
                <span>استيراد المناهج والكتب</span>
              </button>
              <button
                type="button"
                onClick={() => setShowOccasionsPanel((p) => !p)}
                className="inline-flex items-center gap-2 rounded-xl border border-[#CAD7D6] dark:border-[#2D4850] hover:bg-[#EEF3F2] dark:hover:bg-[#1A2F35] px-4 py-2.5 text-xs md:text-sm font-semibold cursor-pointer transition-colors"
              >
                <SlidersHorizontal className="w-4 h-4 text-[#0F4C5C] dark:text-[#6EC3D1]" />
                <span>إدارة المناسبات والتاريخ الهجري</span>
              </button>
            </div>
          </div>

          {/* Live Yemen Clock & Official Hijri Card */}
          <div className="lg:col-span-4 rounded-xl bg-[#EEF3F2] dark:bg-[#1A2F35] border border-[#CAD7D6] dark:border-[#2D4850] p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#0F4C5C] dark:text-[#6EC3D1] flex items-center gap-1.5">
                <Clock className="w-4 h-4" />
                توقيت اليمن الآن
              </span>
              <span className="text-xs font-semibold text-[#122328]/75 dark:text-[#EAF2F3]/75">
                {getArabicDayName(now)}
              </span>
            </div>

            <div className="font-mono-num text-3xl font-bold tracking-tight text-[#08323D] dark:text-[#EAF2F3] ltr-isolate text-right">
              {formatDigitalClock(now, settings.clock24h)}
            </div>

            <div className="space-y-1.5 text-xs text-[#122328]/85 dark:text-[#EAF2F3]/85 border-t border-[#CAD7D6] dark:border-[#2D4850] pt-3">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" /> الهجري (اليمن):
                </span>
                <span className="font-bold">{formatHijriDate(now, settings.hijriOffsetDays)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>الميلادي:</span>
                <span className="font-mono-num">{formatGregorianDate(now)}</span>
              </div>
            </div>

            <div className="text-xs pt-2 border-t border-[#CAD7D6] dark:border-[#2D4850]">
              {!periodStatus.isWorkDay ? (
                <p className="text-[#122328]/75 dark:text-[#EAF2F3]/75">اليوم عطلة أسبوعية وفق جدول المدرسة.</p>
              ) : periodStatus.current ? (
                <p className="text-[#1E7E5F] font-bold">
                  الحصة الجارية: الحصة {periodStatus.current.periodNumber} · {periodStatus.current.subjectName} ({periodStatus.current.gradeName})
                </p>
              ) : periodStatus.next ? (
                <p className="text-[#B87F1B] dark:text-[#D9A441] font-semibold">
                  الحصة القادمة: {periodStatus.next.subjectName} الساعة{' '}
                  <span className="font-mono-num">{periodStatus.next.startTime}</span>
                </p>
              ) : (
                <p className="text-[#122328]/70 dark:text-[#EAF2F3]/70">
                  يمكنك إضافة جدول الحصص الأسبوعي من شاشة الإعدادات.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Interactive Yemen Occasions & Hijri Offset Panel */}
        {showOccasionsPanel && (
          <div className="mt-6 pt-5 border-t border-[#CAD7D6] dark:border-[#2D4850] space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="font-heading text-base font-bold">ضبط التاريخ الهجري والمناسبات اليمنية</h3>
                <p className="text-xs opacity-75">
                  اضبط فرق التقويم الهجري وفق إعلان رؤية الهلال الرسمي في اليمن (-2 إلى +2 يوم) وأدر رسائل المناسبات.
                </p>
              </div>
              <div className="flex items-center gap-2 bg-[#EEF3F2] dark:bg-[#1A2F35] px-3 py-2 rounded-xl">
                <span className="text-xs font-bold">فرق الهجري باليمن:</span>
                {[-2, -1, 0, 1, 2].map((offset) => (
                  <button
                    key={offset}
                    type="button"
                    onClick={() => updateSettings({ hijriOffsetDays: offset })}
                    className={`px-2.5 py-1 rounded-lg text-xs font-mono-num font-bold cursor-pointer ${
                      settings.hijriOffsetDays === offset
                        ? 'bg-[#0F4C5C] text-white'
                        : 'bg-white dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850]'
                    }`}
                  >
                    {offset > 0 ? `+${offset}` : offset}
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={handleAddOccasion} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <input
                type="text"
                value={occasionForm.title}
                onChange={(e) => setOccasionForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="اسم المناسبة..."
                className="sm:col-span-3 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-xs"
              />
              <select
                value={occasionForm.calendarType}
                onChange={(e) =>
                  setOccasionForm((p) => ({
                    ...p,
                    calendarType: e.target.value as YemenOccasion['calendarType'],
                  }))
                }
                className="sm:col-span-2 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-2.5 py-2 text-xs"
              >
                <option value="gregorian">ميلادي (MM-DD)</option>
                <option value="hijri">هجري (MM-DD)</option>
                <option value="weekly">أسبوعي (5 للجمعة)</option>
              </select>
              <input
                type="text"
                value={occasionForm.monthDay}
                onChange={(e) => setOccasionForm((p) => ({ ...p, monthDay: e.target.value }))}
                placeholder="مثال: 09-26 أو 12-10"
                className="sm:col-span-2 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-xs font-mono-num"
              />
              <input
                type="text"
                value={occasionForm.greetingMessage}
                onChange={(e) => setOccasionForm((p) => ({ ...p, greetingMessage: e.target.value }))}
                placeholder="نص التهنئة أو الترحيب..."
                className="sm:col-span-3 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="sm:col-span-2 rounded-lg bg-[#1E7E5F] text-white px-3 py-2 text-xs font-bold cursor-pointer"
              >
                إضافة مناسبة
              </button>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-56 overflow-y-auto">
              {occasions.map((occ) => (
                <div
                  key={occ.id}
                  className="p-3 rounded-xl bg-[#F4F7F6] dark:bg-[#0B1619] border border-[#CAD7D6] dark:border-[#2D4850] flex items-start justify-between gap-2 text-xs"
                >
                  <div>
                    <p className="font-bold">{occ.title}</p>
                    <p className="opacity-70 text-[11px] mt-0.5">
                      {occ.calendarType === 'hijri'
                        ? `هجري ${occ.monthDay}`
                        : occ.calendarType === 'weekly'
                          ? 'كل جمعة'
                          : `ميلادي ${occ.monthDay}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        saveRecord('occasions', {
                          ...occ,
                          enabled: !occ.enabled,
                          updatedAt: new Date().toISOString(),
                        })
                      }
                      className={`px-2 py-1 rounded text-[11px] cursor-pointer ${
                        occ.enabled ? 'bg-[#1E7E5F] text-white' : 'border border-[#CAD7D6]'
                      }`}
                    >
                      {occ.enabled ? 'مفعل' : 'معطل'}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteRecord('occasions', occ.id)}
                      className="p-1 text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 2. All Core Educational Modules Grid */}
      <section className="space-y-3">
        <h3 className="font-heading text-lg font-bold">الأقسام والخدمات التعليمية</h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
          {[
            { id: 'smart-prep' as const, title: 'تحضير جديد', desc: 'إعداد خطة الدرس المتكاملة', icon: Wand2, accent: 'text-[#0F4C5C] dark:text-[#6EC3D1]' },
            { id: 'library' as const, title: 'استيراد المناهج', desc: 'الكتب الوزارية والمصاحبة', icon: BookOpen, accent: 'text-[#B87F1B]' },
            { id: 'worksheets' as const, title: 'أوراق العمل', desc: 'أنشطة وتدريبات للطباعة', icon: FileSpreadsheet, accent: 'text-[#1E7E5F]' },
            { id: 'concept-maps' as const, title: 'خرائط المفاهيم', desc: 'مخططات هرمية وشبكية', icon: Network, accent: 'text-[#0F4C5C] dark:text-[#6EC3D1]' },
            { id: 'question-bank' as const, title: 'بنوك الأسئلة', desc: 'أسئلة مصنفة حسب المستوى', icon: HelpCircle, accent: 'text-[#B87F1B]' },
            { id: 'exams' as const, title: 'الاختبارات', desc: 'نماذج متعددة ومفاتيح إجابة', icon: ClipboardCheck, accent: 'text-[#1E7E5F]' },
            { id: 'summaries' as const, title: 'الملخصات', desc: 'ملخصات مركزة للدروس', icon: FileText, accent: 'text-[#0F4C5C] dark:text-[#6EC3D1]' },
            { id: 'posters' as const, title: 'البوسترات', desc: 'ملصقات ولوحات صفية', icon: Presentation, accent: 'text-[#B87F1B]' },
            { id: 'archive' as const, title: 'الأرشيف والإصدارات', desc: 'حفظ وتاريخ النسخ السابقة', icon: Archive, accent: 'text-[#1E7E5F]' },
            { id: 'pedagogical-tools' as const, title: 'الأدوات التربوية', desc: 'الأهداف والاستراتيجيات والزمن', icon: Sparkles, accent: 'text-[#0F4C5C] dark:text-[#6EC3D1]' },
          ].map((tile) => {
            const Icon = tile.icon;
            return (
              <button
                key={tile.id}
                type="button"
                onClick={() => setActiveScreen(tile.id)}
                className="text-right rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-4 hover:border-[#0F4C5C] dark:hover:border-[#6EC3D1] transition-all cursor-pointer shadow-xs"
              >
                <Icon className={`w-5 h-5 mb-2 ${tile.accent}`} />
                <p className="font-bold text-sm">{tile.title}</p>
                <p className="text-xs opacity-70 mt-0.5">{tile.desc}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Recent Preps + Today's Periods & Daily Tasks */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Recent Preps */}
        <div className="lg:col-span-6 rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-heading text-lg font-bold">التحضيرات الأخيرة</h3>
            <button
              type="button"
              onClick={() => setActiveScreen('archive')}
              className="text-xs font-semibold text-[#0F4C5C] dark:text-[#6EC3D1] hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>كل الأرشيف</span>
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentPreps.length === 0 ? (
            <div className="py-10 text-center space-y-3 border border-dashed border-[#CAD7D6] dark:border-[#2D4850] rounded-lg">
              <p className="text-sm opacity-75">
                لا توجد تحاضير محفوظة بعد. ابدأ بإنشاء أول تحضير لدرسك القادم.
              </p>
              <button
                type="button"
                onClick={() => setActiveScreen('smart-prep')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F4C5C] text-white px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>تحضير جديد</span>
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#CAD7D6]/60 dark:divide-[#2D4850]">
              {recentPreps.map((prep) => (
                <div key={prep.id} className="py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => {
                        setActivePrepId(prep.id);
                        setActiveScreen('prep-editor');
                      }}
                      className="font-bold text-sm hover:text-[#0F4C5C] dark:hover:text-[#6EC3D1] truncate block text-right cursor-pointer"
                    >
                      {prep.lessonTitle || 'تحضير بدون عنوان'}
                    </button>
                    <p className="text-xs opacity-70 mt-0.5">
                      {prep.subject || 'غير محدد'} · {prep.grade || 'غير محدد'} ·{' '}
                      <span className="font-mono-num">{prep.gregorianDate}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActivePrepId(prep.id);
                      setActiveScreen('prep-editor');
                    }}
                    className="px-3 py-1.5 text-xs rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] hover:bg-[#EEF3F2] dark:hover:bg-[#1A2F35] cursor-pointer shrink-0"
                  >
                    فتح
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Today's Class Schedule + Teacher Tasks */}
        <div className="lg:col-span-6 rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-5">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-heading text-lg font-bold">
                جدول حصص اليوم ({ARABIC_DAYS[adenParts.dayIndex]})
              </h3>
              <button
                type="button"
                onClick={() => setActiveScreen('settings')}
                className="text-xs font-semibold text-[#0F4C5C] dark:text-[#6EC3D1] hover:underline cursor-pointer"
              >
                تعديل الجدول
              </button>
            </div>

            {todayPeriods.length === 0 ? (
              <p className="text-xs opacity-70 py-3 px-4 rounded-lg bg-[#F4F7F6] dark:bg-[#0B1619]">
                لم تُضف حصص ليوم {ARABIC_DAYS[adenParts.dayIndex]} بعد. يمكنك ضبط جدول الأسبوع من شاشة الإعدادات.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {todayPeriods.map((slot) => (
                  <div
                    key={slot.id}
                    className="p-2.5 rounded-lg bg-[#EEF3F2] dark:bg-[#1A2F35] border border-[#CAD7D6] dark:border-[#2D4850] text-xs"
                  >
                    <div className="flex items-center justify-between font-bold text-[#0F4C5C] dark:text-[#6EC3D1]">
                      <span>الحصة {slot.periodNumber}</span>
                      <span className="font-mono-num">
                        {slot.startTime} - {slot.endTime}
                      </span>
                    </div>
                    <p className="mt-1 font-semibold">
                      {slot.subjectName} · {slot.gradeName} {slot.sectionName ? `(${slot.sectionName})` : ''}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-[#CAD7D6] dark:border-[#2D4850] space-y-3">
            <h4 className="font-heading text-sm font-bold">مهام المعلم اليومية ({tasks.filter((t) => !t.completed).length} متبقية)</h4>
            <form onSubmit={handleAddTask} className="flex gap-2">
              <input
                type="text"
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                placeholder="أضف مهمة (مثال: تصحيح دفاتر الخامس)..."
                className="flex-1 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-1.5 text-xs"
              />
              <input
                type="time"
                value={newTaskTime}
                onChange={(e) => setNewTaskTime(e.target.value)}
                className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-2 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-[#0F4C5C] text-white text-xs font-bold cursor-pointer flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة</span>
              </button>
            </form>

            {tasks.length > 0 && (
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {tasks.map((task) => (
                  <div
                    key={task.id}
                    className="flex items-center justify-between gap-2 py-1.5 px-2.5 rounded-lg bg-[#F4F7F6] dark:bg-[#0B1619] text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleTask(task.id)}
                      className="flex items-center gap-2 text-right flex-1 cursor-pointer"
                    >
                      {task.completed ? (
                        <CheckSquare className="w-4 h-4 text-[#1E7E5F] shrink-0" />
                      ) : (
                        <Square className="w-4 h-4 opacity-50 shrink-0" />
                      )}
                      <span className={task.completed ? 'line-through opacity-55' : 'font-medium'}>
                        {task.title}
                      </span>
                      {task.dueTime && <span className="font-mono-num opacity-60">({task.dueTime})</span>}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteTask(task.id)}
                      className="p-1 text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
