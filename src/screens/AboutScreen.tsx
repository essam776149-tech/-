import React, { useState } from 'react';
import { ArrowRight, BookOpen, CheckCircle2, Edit3, RefreshCw, Save, ShieldCheck, Sparkles } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const DEFAULT_ABOUT_TEXT = `منصة «دفتر التحضير الذكي» منظومة تعليمية عربية متكاملة صُممت خصيصاً لدعم المعلمين ومديري المدارس والمشرفين التربويين في تخطيط المناهج وتحضير الدروس وإنتاج الوسائل والاختبارات بدقة واحترافية عالية.

تتيح المنصة العمل الكامل دون اتصال بالإنترنت عبر قاعدة البيانات المحلية (IndexedDB)، مع إمكانية المزامنة السحابية عبر Firebase، والربط المباشر مع خدمات Google Workspace (Drive، Docs، Sheets، Slides، Forms، Gmail، Calendar، وجهات الاتصال).`;

export const AboutScreen: React.FC<{ standalone?: boolean }> = ({ standalone = false }) => {
  const { isAuthenticated, currentUser, settings, updateSettings, goBackScreen, refreshCurrentView, notify } =
    useApp();

  const isOwner = isAuthenticated && currentUser.role === 'owner';
  const [editing, setEditing] = useState(false);
  const [draftText, setDraftText] = useState(settings.customAboutText?.trim() || DEFAULT_ABOUT_TEXT);

  const displayedText = settings.customAboutText?.trim() || DEFAULT_ABOUT_TEXT;

  const handleSaveCustomText = async () => {
    await updateSettings({ customAboutText: draftText.trim() });
    setEditing(false);
    notify('success', 'تم تحديث نص «حول التطبيق» مع الحفاظ على رقم الإصدار وتوقيع التطوير.');
  };

  return (
    <div dir="rtl" className="max-w-4xl mx-auto space-y-6">
      {standalone && (
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={goBackScreen}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] text-xs font-bold cursor-pointer hover:bg-[#EEF3F2] dark:hover:bg-[#1A2F35]"
          >
            <ArrowRight className="w-4 h-4" />
            <span>رجوع</span>
          </button>
          <button
            type="button"
            onClick={() => refreshCurrentView()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] text-xs font-bold cursor-pointer hover:bg-[#EEF3F2] dark:hover:bg-[#1A2F35]"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>تحديث</span>
          </button>
        </div>
      )}

      <section className="rounded-2xl bg-gradient-to-br from-[#0F4C5C] via-[#135D6E] to-[#09323D] text-white p-7 md:p-9 shadow-lg space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-14 h-14 rounded-2xl bg-[#B87F1B]/25 border border-[#D49B35]/60 flex items-center justify-center shrink-0">
              <BookOpen className="w-7 h-7 text-[#F5C56B]" />
            </div>
            <div>
              <h1 className="font-heading text-2xl font-extrabold">دفتر التحضير الذكي</h1>
              <p className="text-xs text-[#F5C56B] font-semibold mt-0.5">الإصدار المعتمد: 2.0.0</p>
            </div>
          </div>
          <span className="px-3 py-1.5 rounded-lg bg-white/10 border border-white/20 text-xs font-semibold">
            تصميم وتطوير بواسطة عصام جمال الدين
          </span>
        </div>

        <div className="text-sm text-white/90 leading-relaxed whitespace-pre-line pt-2">{displayedText}</div>

        {isOwner && (
          <div className="pt-2">
            {!editing ? (
              <button
                type="button"
                onClick={() => {
                  setDraftText(displayedText);
                  setEditing(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>تعديل وصف «حول التطبيق» (للمالك العام)</span>
              </button>
            ) : (
              <div className="space-y-2 bg-black/20 p-4 rounded-xl border border-white/15">
                <textarea
                  rows={4}
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  className="w-full rounded-lg bg-white text-[#122328] p-3 text-xs leading-relaxed"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleSaveCustomText}
                    className="inline-flex items-center gap-1 px-4 py-1.5 rounded-lg bg-[#B87F1B] text-white text-xs font-bold cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>حفظ النص</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="px-3 py-1.5 rounded-lg bg-white/15 text-xs cursor-pointer"
                  >
                    إلغاء
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl bg-white dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-5 space-y-2">
          <div className="flex items-center gap-2 text-[#0F4C5C] dark:text-[#6EC3D1] font-bold text-sm">
            <Sparkles className="w-4 h-4" />
            <span>منظومة تحضير وإنتاج تعليمي</span>
          </div>
          <p className="text-xs opacity-80 leading-relaxed">
            بناء المناهج من الأول الابتدائي حتى الثالث الثانوي، فهرسة الكتب الدراسية، محرر تحضير من 19 حقلاً، وأوراق عمل وملخصات وبوسترات وخرائط مفاهيم واختبارات متعددة النماذج.
          </p>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-5 space-y-2">
          <div className="flex items-center gap-2 text-[#1E7E5F] font-bold text-sm">
            <ShieldCheck className="w-4 h-4" />
            <span>أمان وموثوقية عالية</span>
          </div>
          <p className="text-xs opacity-80 leading-relaxed">
            تشفير كلمات المرور عبر PBKDF2-SHA256، فصل صارم للصلاحيات والأدوار، حفظ تلقائي في IndexedDB v3، ومزامنة سحابية آمنة مع اكتشاف وحل التعارضات.
          </p>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-5 space-y-2">
          <div className="flex items-center gap-2 text-[#B87F1B] font-bold text-sm">
            <CheckCircle2 className="w-4 h-4" />
            <span>عمل متواصل وتكامل سحابي</span>
          </div>
          <p className="text-xs opacity-80 leading-relaxed">
            يعمل دون اتصال على الهاتف والحاسوب كتطبيق PWA قابل للتثبيت، ويدعم التصدير إلى Word وExcel وPDF مع تكامل مباشر مع Google Workspace.
          </p>
        </div>
      </section>

      <footer className="rounded-xl bg-white dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 text-xs opacity-80">
        <span>دفتر التحضير الذكي · الإصدار <strong className="font-mono-num">2.0.0</strong></span>
        <span className="font-bold text-[#0F4C5C] dark:text-[#6EC3D1]">تصميم وتطوير بواسطة عصام جمال الدين</span>
      </footer>
    </div>
  );
};
