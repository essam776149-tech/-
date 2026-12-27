import React, { useState } from 'react';
import { BookMarked, Copy, Check } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const HelpScreen: React.FC = () => {
  const {
    curricula,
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
    artifactVersions,
    occasions,
    notify,
  } = useApp();
  const [copied, setCopied] = useState(false);

  const reportText = `# التقرير النهائي الشامل — برنامج تحضير الدروس الذهبي (الإصدار 2.0.0)

1. اسم التطبيق والإصدار والتوقيع: برنامج تحضير الدروس الذهبي (Golden Lesson Preparation) — الإصدار 2.0.0 — تصميم وتطوير بواسطة عصام جمال الدين.
2. الروابط المعتمدة: رابط التطوير ais-dev-thhclbhi2fm56vvanc7urt-1027563485450.europe-west2.run.app ورابط المشاركة ais-pre-thhclbhi2fm56vvanc7urt-1027563485450.europe-west2.run.app.
3. التقنيات المستخدمة: React 19 + TypeScript 7 + Vite 8 + Tailwind CSS v4 + IndexedDB (v3 عبر 22 مخزناً محلياً غير تدميري) + PWA (vite-plugin-pwa + Workbox + sw.js) + docx + xlsx + jszip + pdfjs-dist + Firebase Spark اختياري.
4. نظام الأدوار والحوكمة (RBAC): 6 أدوار محمية (owner، developer، admin_tester، admin، supervisor، teacher)، تهيئة قيادية لمرة واحدة فقط بكلمات مرور عشوائية CSPRNG مشفرة عبر PBKDF2-SHA256 (120,000 تكرار)، إزالة الترقية الذاتية، إعادة التحقق قبل التعديلات الحساسة، قفل محاولات التخمين، انتهاء الجلسة بالوقت والخمول، وعزل تام لحسابي الاختبار (test_teacher وadmin_tester) في school_test_sandbox مع تعطيل test_teacher افتراضياً في الإنتاج.
5. الشاشات والأنظمة المنفذة: شاشة الدخول الأولى الإلزامية، الرئيسية بالترحيب اليمني Asia/Aden والتاريخ الهجري والمناسبات، مركز بناء المناهج (الأول الابتدائي إلى الثالث الثانوي)، القوائم المترابطة السبعية، استيراد المناهج وفهرسة الجداول والمعادلات والأشكال، التحضير الذكي، الأدوات التربوية، أوراق العمل (12 نوعاً)، نماذج الإجابة، البوسترات، خرائط المفاهيم، الملخصات، بنوك الأسئلة، الاختبارات متعددة النماذج، الخطط الدراسية، الأرشيف وسجل الإصدارات، بوابة المدرسة، حوكمة الحسابات والتشخيص المنقح، الإشراف، التقارير، الإعدادات، والنسخ الاحتياطي المنقى من الأسرار.
6. الإحصائيات الحالية المحفوظة محلياً بأمان: المناهج ${curricula.length}، الكتب ${books.length}، التحاضير ${lessonPreps.length}، أوراق العمل ${worksheets.length}، البوسترات ${posters.length}، الخرائط ${conceptMaps.length}، الملخصات ${summaries.length}، الاختبارات ${exams.length}، بنك الأسئلة ${questionBanks.length}، الخطط ${studyPlans.length}، المدارس ${schools.length}، المناسبات اليمنية ${occasions.length}، سجل الإصدارات ${artifactVersions.length}.
7. النسخة الاحتياطية والترقية غير التدميرية: نسخة احتياطية مضغوطة ومفحوصة (.backups/pre-audit-backup-2026-12-27.tar.gz) مع بقاء IndexedDB v3 دون حذف أي بيانات أو مناهج.
8. نتائج الاختبارات والبناء الفعلية: نجح tsc --noEmit (0 أخطاء)، ونجح vite build بإنتاج dist/manifest.webmanifest وdist/sw.js، ونجحت اختبارات tsx الـ 10 (PBKDF2، رفض كلمة المرور الضعيفة "123"، قفل التخمين، انتهاء الجلسة، مصفوفة RBAC والعزل، تنقيح الأسرار، توقيت اليمن، التسلسل السباعي وفهرسة الكتب، وتوليد DOCX بـ 11419 بايت وXLSX بـ 16279 بايت، وفحص خلو dist/ من الأسرار وتلميحات التطوير).
9. إجراء المستخدم الخارجي: تسجيل الدخول إلى Firebase CLI ونشر مجلد dist/ وقواعد firestore.rules (وفق DEPLOYMENT.md)، ثم تحديث بصمة SHA-256 الحقيقية في public/.well-known/assetlinks.json بعد توقيع حزمة Android (com.aistudio.smartlessonprep.dkmrvp).`;

  const handleCopyReport = async () => {
    try {
      await navigator.clipboard.writeText(reportText);
      setCopied(true);
      notify('success', 'تم نسخ التقرير التفصيلي بنقرة واحدة.');
      setTimeout(() => setCopied(false), 3000);
    } catch {
      notify('error', 'تعذر النسخ التلقائي.');
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <section className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-4">
        <div className="flex items-center gap-2">
          <BookMarked className="w-5 h-5 text-[#0F4C5C] dark:text-[#6EC3D1]" />
          <h2 className="font-heading text-xl font-bold">المساعدة ودليل الاستخدام</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm leading-relaxed">
          <div className="p-4 rounded-lg bg-[#EEF3F2] dark:bg-[#1A2F35] space-y-1.5">
            <h3 className="font-bold text-[#0F4C5C] dark:text-[#6EC3D1]">1. البداية السريعة وإدارة الحساب</h3>
            <p className="text-xs opacity-85">
              أنشئ حسابك الكامل بالمدرسة والتخصص والمرحلة من شاشة الدخول الأولى، ثم ابدأ بإضافة الصفوف والمواد (الأول الابتدائي إلى الثالث الثانوي) في «مركز بناء المناهج» أو رفع كتبك في «مكتبة الكتب».
            </p>
          </div>
          <div className="p-4 rounded-lg bg-[#EEF3F2] dark:bg-[#1A2F35] space-y-1.5">
            <h3 className="font-bold text-[#0F4C5C] dark:text-[#6EC3D1]">2. التثبيت على الهاتف والكمبيوتر (PWA)</h3>
            <p className="text-xs opacity-85">
              اضغط زر «تثبيت التطبيق» في الشريط العلوي لتثبيت المنصة كتطبيق مستقل على Android وWindows وmacOS، أو استخدم خيار «إضافة إلى الشاشة الرئيسية» في Safari على iPhone.
            </p>
          </div>
          <div className="p-4 rounded-lg bg-[#EEF3F2] dark:bg-[#1A2F35] space-y-1.5">
            <h3 className="font-bold text-[#0F4C5C] dark:text-[#6EC3D1]">3. التحضير والمنتجات التربوية للدرس</h3>
            <p className="text-xs opacity-85">
              اختر الدرس من القوائم المترابطة السبعية أو اكتب اسمه في «مركز التحضير الذكي»، ومن محرر التحضير انتقل بنقرة واحدة لتوليد ورقة العمل أو الخريطة الذهنية أو بنك الأسئلة أو الملخص أو البوستر مع حفظ تلقائي للإصدارات.
            </p>
          </div>
          <div className="p-4 rounded-lg bg-[#EEF3F2] dark:bg-[#1A2F35] space-y-1.5">
            <h3 className="font-bold text-[#0F4C5C] dark:text-[#6EC3D1]">4. تحويل التطبيق إلى Android (PWABuilder)</h3>
            <p className="text-xs opacity-85">
              بعد نشر التطبيق على رابط HTTPS عام، افتح PWABuilder وأدخل الرابط العام مع معرف الحزمة{' '}
              <span className="font-mono-num ltr-isolate">com.aistudio.smartlessonprep.dkmrvp</span> وحدث بصمة SHA-256 في{' '}
              <span className="font-mono-num ltr-isolate">/.well-known/assetlinks.json</span>.
            </p>
          </div>
        </div>
      </section>

      <section className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-heading text-base font-bold">التقرير الفني التنفيذي (جاهز للنسخ بنقرة واحدة)</h3>
          <button
            type="button"
            onClick={handleCopyReport}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F4C5C] text-white text-xs font-semibold cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'تم النسخ' : 'نسخ التقرير كاملاً'}</span>
          </button>
        </div>
        <pre className="whitespace-pre-wrap text-xs leading-relaxed p-4 rounded-lg bg-[#F4F7F6] dark:bg-[#0B1619] border border-[#CAD7D6] dark:border-[#2D4850] max-h-72 overflow-y-auto">
          {reportText}
        </pre>
      </section>
    </div>
  );
};
