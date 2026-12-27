import React, { useMemo, useState } from 'react';
import {
  Sparkles,
  Copy,
  Clock,
  Layers,
  Award,
  CheckCircle2,
  Plus,
  Trash2,
  BookOpen,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { AchievementLog, PedagogicalTemplate } from '../types';
import { formatGregorianISO } from '../utils/dateTime';

const BLOOM_VERBS: Record<string, { verbs: string[]; examples: string[] }> = {
  تذكر: {
    verbs: ['يعرف', 'يذكر', 'يعدد', 'يسمي', 'يحدد', 'يسترجع'],
    examples: ['أن يعرف الطالب مفهوم الخلية بدقة.', 'أن يعدد الطالب أركان الجملة الاسمية.'],
  },
  فهم: {
    verbs: ['يفسر', 'يشرح', 'يلخص', 'يقارن', 'يميز', 'يستنتج'],
    examples: ['أن يفسر الطالب ظاهرة التبخر بأسلوبه.', 'أن يقارن الطالب بين التغير الفيزيائي والكيميائي.'],
  },
  تطبيق: {
    verbs: ['يطبق', 'يحل', 'يحسب', 'يستخدم', 'ينفذ', 'يوظف'],
    examples: ['أن يحل الطالب ثلاث معادلات خطية بمجهول واحد.', 'أن يوظف الطالب علامات الترقيم في فقرة إنشائية.'],
  },
  تحليل: {
    verbs: ['يحلل', 'يصنف', 'يربط', 'يستخرج', 'يفحص'],
    examples: ['أن يحلل الطالب أسباب قيام الحضارة اليمنية القديمة.', 'أن يصنف الطالب المثلثات وفق أضلاعها وزواياها.'],
  },
  تركيب: {
    verbs: ['يصمم', 'ينشئ', 'يركب', 'يقترح', 'يخطط'],
    examples: ['أن يصمم الطالب تجربة بسيطة لإثبات حاجة النبات للضوء.', 'أن يقترح الطالب حلولاً للحد من هدر المياه.'],
  },
  تقويم: {
    verbs: ['يقوم', 'ينقد', 'يبرر', 'يحكم', 'يدافع'],
    examples: ['أن يبرر الطالب اختيار الاستراتيجية الأنسب لحل المسألة.', 'أن يقوم الطالب دقة نتائج التجربة.'],
  },
  مهاري: {
    verbs: ['يرسم', 'يقيس', 'يشغل', 'يصمم', 'يتدرب'],
    examples: ['أن يرسم الطالب خريطة مفاهيم لعناصر الدرس بدقة.'],
  },
  وجداني: {
    verbs: ['يقدر', 'يحترم', 'يتعاون', 'يلتزم', 'يبادر'],
    examples: ['أن يلتزم الطالب بآداب الحوار والاستماع أثناء العمل الجماعي.'],
  },
};

const STRATEGIES_LIBRARY = [
  {
    name: 'التعلم التعاوني',
    when: 'مناسب للتدريبات وحل المسائل والمناقشات الجماعية.',
    steps: 'تقسيم الطلاب لمجموعات (4-5)، توزيع الأدوار، تنفيذ المهمة، عرض النتائج.',
  },
  {
    name: 'فكر - زاوج - شارك',
    when: 'مناسب للتمهيد وطرح الأسئلة المفتوحة وإشراك جميع الطلاب.',
    steps: 'تفكير فردي (دقيقة) ← مناقشة ثنائية (دقيقتان) ← مشاركة صفية.',
  },
  {
    name: 'العصف الذهني',
    when: 'استثارة الخبرات السابقة وتوليد أفكار متعددة دون حكم مسبق.',
    steps: 'طرح مشكلة أو سؤال محفز ← جمع جميع الأفكار ← تصنيفها وتنقيحها.',
  },
  {
    name: 'الاستقصاء والاكتشاف الموجه',
    when: 'استنتاج القوانين والخصائص العلمية والرياضية عبر الملاحظة.',
    steps: 'عرض أمثلة أو تجربة ← توجيه أسئلة مساعدة ← استخلاص القاعدة بواسطة الطالب.',
  },
  {
    name: 'الصف المقلوب',
    when: 'تخصيص وقت الحصة للتطبيق وحل المشكلات بعد الاطلاع المسبق.',
    steps: 'تكليف مسبق بملخص/قراءة ← مناقشة سريعة داخل الصف ← تطبيقات عميقة.',
  },
  {
    name: 'التعلم المتمايز (مراعاة الفروق الفردية)',
    when: 'تنوع مستويات الطلاب داخل الصف الواحد.',
    steps: 'أنشطة متدرجة (أساسي / تطبيقي / إثرائي) مع دعم علاجي للمتعثرين.',
  },
];

type ToolTab = 'objectives' | 'strategies' | 'time' | 'differentiation' | 'achievements' | 'templates';

export const PedagogicalToolsScreen: React.FC = () => {
  const {
    currentUser,
    settings,
    pedagogicalTemplates,
    achievementLogs,
    saveRecord,
    deleteRecord,
    notify,
  } = useApp();

  const [tab, setTab] = useState<ToolTab>('objectives');
  const [selectedBloom, setSelectedBloom] = useState<string>('فهم');
  const [objVerb, setObjVerb] = useState('يفسر');
  const [objContent, setObjContent] = useState('');
  const [objCondition, setObjCondition] = useState('بدقة ووضوح');

  // Period time distributor
  const [periodMinutes, setPeriodMinutes] = useState<number>(settings.defaultPeriodMinutes || 45);
  const [introPct, setIntroPct] = useState(12);
  const [explainPct, setExplainPct] = useState(40);
  const [activityPct, setActivityPct] = useState(30);
  const [assessPct, setAssessPct] = useState(18);

  // Achievements form
  const [achTitle, setAchTitle] = useState('');
  const [achDetails, setAchDetails] = useState('');
  const [achCategory, setAchCategory] = useState<AchievementLog['category']>('prep');

  // Template form
  const [tplTitle, setTplTitle] = useState('');
  const [tplIntro, setTplIntro] = useState('عصف ذهني');
  const [tplValue, setTplValue] = useState('التعاون والاتقان');
  const [tplStrategies, setTplStrategies] = useState('التعلم التعاوني، الحوار والمناقشة');
  const [tplTeacherRole, setTplTeacherRole] = useState('التوجيه وتيسير التعلم وتقديم التغذية الراجعة');
  const [tplStudentRole, setTplStudentRole] = useState('الاستنتاج النشط والمشاركة في الأنشطة');

  const generatedObjective = `أن ${objVerb} الطالب ${objContent.trim() || 'مفهوم الدرس'} ${objCondition.trim()}`.trim() + '.';

  const timeBreakdown = useMemo(() => {
    const sumPct = introPct + explainPct + activityPct + assessPct || 100;
    const calc = (pct: number) => Math.max(1, Math.round((periodMinutes * pct) / sumPct));
    const intro = calc(introPct);
    const explain = calc(explainPct);
    const activity = calc(activityPct);
    const assess = Math.max(1, periodMinutes - intro - explain - activity);
    return { intro, explain, activity, assess, total: intro + explain + activity + assess };
  }, [periodMinutes, introPct, explainPct, activityPct, assessPct]);

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      notify('success', `تم نسخ ${label}.`);
    } catch {
      notify('error', 'تعذر النسخ إلى الحافظة.');
    }
  };

  const handleAddAchievement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!achTitle.trim()) return;
    const now = new Date();
    const item: AchievementLog = {
      id: `ach_${Date.now()}`,
      teacherId: currentUser.id,
      teacherName: currentUser.fullName || settings.teacherName || currentUser.displayName,
      category: achCategory,
      title: achTitle.trim(),
      details: achDetails.trim(),
      dateISO: formatGregorianISO(now),
      createdAt: now.toISOString(),
    };
    await saveRecord('achievementLogs', item);
    setAchTitle('');
    setAchDetails('');
    notify('success', 'تم توثيق الإنجاز التربوي.');
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tplTitle.trim()) return;
    const now = new Date().toISOString();
    const tpl: PedagogicalTemplate = {
      id: `tpl_${Date.now()}`,
      title: tplTitle.trim(),
      introType: tplIntro,
      behavioralValue: tplValue,
      strategies: tplStrategies
        .split(/[،,]/)
        .map((s) => s.trim())
        .filter(Boolean),
      media: ['الكتاب المدرسي', 'السبورة الذكية'],
      teacherRole: tplTeacherRole,
      studentRole: tplStudentRole,
      closureText: 'مراجعة النقاط الأساسية وطرح سؤال ختامي للتحقق من تحقق الأهداف.',
      reinforcementText: 'تشجيع المشاركات الفاعلة وتقديم تغذية راجعة فورية.',
      createdAt: now,
      updatedAt: now,
    };
    await saveRecord('pedagogicalTemplates', tpl);
    setTplTitle('');
    notify('success', `تم حفظ قالب التحضير "${tpl.title}".`);
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-4">
        <div>
          <h2 className="font-heading text-xl font-bold">مركز الأدوات التربوية المساندة للمعلم</h2>
          <p className="text-xs opacity-75 mt-1">
            مساعد صياغة الأهداف السلوكية، مكتبة الاستراتيجيات، موزع زمن الحصة، مراعاة الفروق الفردية والتقويم البنائي، سجل الإنجاز، وقوالب التحضير الجاهزة.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 p-1.5 rounded-xl bg-[#EEF3F2] dark:bg-[#1A2F35]">
          {(
            [
              { id: 'objectives', label: 'مساعد الأهداف السلوكية', icon: Sparkles },
              { id: 'strategies', label: 'استراتيجيات التدريس', icon: BookOpen },
              { id: 'time', label: 'توزيع زمن الحصة', icon: Clock },
              { id: 'differentiation', label: 'الفروق الفردية والتقويم', icon: Layers },
              { id: 'achievements', label: 'سجل الإنجاز التربوي', icon: Award },
              { id: 'templates', label: 'قوالب التحضير الجاهزة', icon: CheckCircle2 },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                  tab === item.id
                    ? 'bg-[#0F4C5C] text-white shadow-sm'
                    : 'text-[#122328]/80 dark:text-[#EAF2F3]/80 hover:bg-white/60 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {tab === 'objectives' && (
        <section className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-5">
          <h3 className="font-heading text-lg font-bold">مساعد صياغة الأهداف وفق تصنيف بلوم</h3>
          <div className="flex flex-wrap gap-2">
            {Object.keys(BLOOM_VERBS).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => {
                  setSelectedBloom(lvl);
                  setObjVerb(BLOOM_VERBS[lvl].verbs[0]);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  selectedBloom === lvl
                    ? 'bg-[#0F4C5C] text-white'
                    : 'border border-[#CAD7D6] dark:border-[#2D4850]'
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {BLOOM_VERBS[selectedBloom].verbs.map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setObjVerb(v)}
                className={`px-2.5 py-1 rounded text-xs cursor-pointer ${
                  objVerb === v ? 'bg-[#B87F1B] text-white font-bold' : 'bg-[#EEF3F2] dark:bg-[#1A2F35]'
                }`}
              >
                {v}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input
              type="text"
              value={objContent}
              onChange={(e) => setObjContent(e.target.value)}
              placeholder="المحتوى العلمي المستهدف (مثال: الفرق بين المبتدأ والخبر)"
              className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
            />
            <input
              type="text"
              value={objCondition}
              onChange={(e) => setObjCondition(e.target.value)}
              placeholder="معيار الأداء (مثال: بدقة لا تقل عن 90%)"
              className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
            />
          </div>

          <div className="p-4 rounded-xl bg-[#EEF3F2] dark:bg-[#1A2F35] flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-bold text-[#0F4C5C] dark:text-[#6EC3D1]">{generatedObjective}</p>
            <button
              type="button"
              onClick={() => handleCopy(generatedObjective, 'الهدف السلوكي')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F4C5C] text-white text-xs font-bold cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>نسخ الهدف</span>
            </button>
          </div>
        </section>
      )}

      {tab === 'strategies' && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {STRATEGIES_LIBRARY.map((st) => (
            <div
              key={st.name}
              className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-5 space-y-2"
            >
              <div className="flex items-center justify-between">
                <h4 className="font-heading font-bold text-base text-[#0F4C5C] dark:text-[#6EC3D1]">{st.name}</h4>
                <button
                  type="button"
                  onClick={() => handleCopy(`${st.name}: ${st.steps}`, st.name)}
                  className="p-1.5 rounded border border-[#CAD7D6] dark:border-[#2D4850] cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-xs font-semibold text-[#B87F1B]">متى تُستخدم: {st.when}</p>
              <p className="text-xs opacity-80 leading-relaxed">خطوات التنفيذ: {st.steps}</p>
            </div>
          ))}
        </section>
      )}

      {tab === 'time' && (
        <section className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-4">
          <h3 className="font-heading text-lg font-bold">موزع زمن الحصة الدراسية</h3>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
            <div>
              <label className="block font-bold mb-1">مدة الحصة (دقيقة)</label>
              <input
                type="number"
                min={20}
                max={120}
                value={periodMinutes}
                onChange={(e) => setPeriodMinutes(Number(e.target.value) || 45)}
                className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 font-mono-num"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">التمهيد (%)</label>
              <input
                type="number"
                value={introPct}
                onChange={(e) => setIntroPct(Number(e.target.value) || 0)}
                className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 font-mono-num"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">العرض والشرح (%)</label>
              <input
                type="number"
                value={explainPct}
                onChange={(e) => setExplainPct(Number(e.target.value) || 0)}
                className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 font-mono-num"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">الأنشطة والتطبيق (%)</label>
              <input
                type="number"
                value={activityPct}
                onChange={(e) => setActivityPct(Number(e.target.value) || 0)}
                className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 font-mono-num"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">التقويم والغلق (%)</label>
              <input
                type="number"
                value={assessPct}
                onChange={(e) => setAssessPct(Number(e.target.value) || 0)}
                className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 font-mono-num"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
            {[
              { label: 'التمهيد والتهيئة', mins: timeBreakdown.intro },
              { label: 'العرض وبناء المفاهيم', mins: timeBreakdown.explain },
              { label: 'الأنشطة الصفية', mins: timeBreakdown.activity },
              { label: 'التقويم الختامي والغلق', mins: timeBreakdown.assess },
            ].map((b) => (
              <div key={b.label} className="p-4 rounded-xl bg-[#EEF3F2] dark:bg-[#1A2F35] text-center">
                <p className="text-xs opacity-75">{b.label}</p>
                <p className="font-mono-num text-2xl font-extrabold text-[#0F4C5C] dark:text-[#6EC3D1] mt-1">
                  {b.mins} د
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === 'differentiation' && (
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-5 space-y-3">
            <h4 className="font-heading font-bold text-[#1E7E5F]">الأنشطة العلاجية (للمتعثرين)</h4>
            <ul className="text-xs space-y-2 list-disc pr-4 opacity-85">
              <li>تبسيط المفهوم الأساسي في 3 خطوات مرقمة مع مثال محلول.</li>
              <li>توجيه أسئلة تذكر وفهم مباشر مع بطاقات دعم بصري.</li>
              <li>مراجعة فردية أو ثنائية خلال آخر 5 دقائق من النشاط.</li>
            </ul>
          </div>
          <div className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-5 space-y-3">
            <h4 className="font-heading font-bold text-[#0F4C5C] dark:text-[#6EC3D1]">الأنشطة الإثرائية (للمتفوقين)</h4>
            <ul className="text-xs space-y-2 list-disc pr-4 opacity-85">
              <li>طرح مسألة مفتوحة تربط الدرس بواقع الحياة أو مادة أخرى.</li>
              <li>تكليف الطالب بتلخيص الفكرة على هيئة خريطة مفاهيم مصغرة.</li>
              <li>إسناد دور قائد مجموعة أو معلم صغير لزملائه.</li>
            </ul>
          </div>
          <div className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-5 space-y-3">
            <h4 className="font-heading font-bold text-[#B87F1B]">نماذج تذاكر الخروج والتقويم البنائي</h4>
            <ul className="text-xs space-y-2 list-disc pr-4 opacity-85">
              <li>اكتب فكرة رئيسة واحدة تعلمتها اليوم وسؤالاً لا يزال يشغلك.</li>
              <li>مثال تطبيقي سريع من سطرين يتحقق منه المعلم قبل نهاية الحصة.</li>
              <li>إشارة المرور (أخضر: فاهم تماماً / أصفر: أحتاج مثالاً / أحمر: غير واضح).</li>
            </ul>
          </div>
        </section>
      )}

      {tab === 'achievements' && (
        <section className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-4">
          <h3 className="font-heading text-lg font-bold">سجل إنجازات المعلم التربوية</h3>
          <form onSubmit={handleAddAchievement} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <select
              value={achCategory}
              onChange={(e) => setAchCategory(e.target.value as AchievementLog['category'])}
              className="sm:col-span-3 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-xs"
            >
              <option value="prep">تحضير ومبادرة صفية</option>
              <option value="remedial">خطة علاجية</option>
              <option value="enrichment">نشاط إثرائي</option>
              <option value="exam">إعداد اختبار</option>
              <option value="supervision">إشراف ومراجعة</option>
            </select>
            <input
              type="text"
              required
              value={achTitle}
              onChange={(e) => setAchTitle(e.target.value)}
              placeholder="عنوان الإنجاز..."
              className="sm:col-span-4 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={achDetails}
              onChange={(e) => setAchDetails(e.target.value)}
              placeholder="تفاصيل مختصرة..."
              className="sm:col-span-3 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="sm:col-span-2 rounded-lg bg-[#0F4C5C] text-white px-3 py-2 text-xs font-bold cursor-pointer flex items-center justify-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>توثيق</span>
            </button>
          </form>

          <div className="divide-y divide-[#CAD7D6]/60 dark:divide-[#2D4850]">
            {achievementLogs.length === 0 ? (
              <p className="text-xs opacity-60 py-6 text-center">لم تُسجل إنجازات بعد.</p>
            ) : (
              achievementLogs.map((log) => (
                <div key={log.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="font-bold">{log.title}</p>
                    <p className="opacity-70">
                      {log.dateISO} · {log.details || '—'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteRecord('achievementLogs', log.id)}
                    className="p-1 text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {tab === 'templates' && (
        <section className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-4">
          <h3 className="font-heading text-lg font-bold">قوالب التحضير التربوي الجاهزة</h3>
          <form onSubmit={handleSaveTemplate} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <input
              type="text"
              required
              value={tplTitle}
              onChange={(e) => setTplTitle(e.target.value)}
              placeholder="اسم القالب (مثال: قالب حصة العلوم العملية)"
              className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
            />
            <input
              type="text"
              value={tplIntro}
              onChange={(e) => setTplIntro(e.target.value)}
              placeholder="نوع التمهيد الافتراضي"
              className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
            />
            <input
              type="text"
              value={tplValue}
              onChange={(e) => setTplValue(e.target.value)}
              placeholder="القيمة السلوكية"
              className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
            />
            <input
              type="text"
              value={tplStrategies}
              onChange={(e) => setTplStrategies(e.target.value)}
              placeholder="الاستراتيجيات مفصولة بفاصلة"
              className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
            />
            <input
              type="text"
              value={tplTeacherRole}
              onChange={(e) => setTplTeacherRole(e.target.value)}
              placeholder="دور المعلم"
              className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
            />
            <input
              type="text"
              value={tplStudentRole}
              onChange={(e) => setTplStudentRole(e.target.value)}
              placeholder="دور الطالب"
              className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
            />
            <div className="sm:col-span-2">
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#0F4C5C] text-white font-bold cursor-pointer"
              >
                حفظ القالب
              </button>
            </div>
          </form>

          <div className="divide-y divide-[#CAD7D6]/60 dark:divide-[#2D4850]">
            {pedagogicalTemplates.length === 0 ? (
              <p className="text-xs opacity-60 py-6 text-center">لم تُضف قوالب خاصة بعد.</p>
            ) : (
              pedagogicalTemplates.map((tpl) => (
                <div key={tpl.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="font-bold">{tpl.title}</p>
                    <p className="opacity-70">
                      {tpl.introType} · {tpl.strategies.join('، ')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteRecord('pedagogicalTemplates', tpl.id)}
                    className="p-1 text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
      )}
    </div>
  );
};
