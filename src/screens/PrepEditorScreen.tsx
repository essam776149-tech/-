import React, { useEffect, useRef, useState } from 'react';
import {
  Save,
  Copy,
  RefreshCw,
  CopyPlus,
  Printer,
  FileDown,
  Archive,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Eye,
  Edit3,
  FileSpreadsheet,
  GitBranch,
  Database,
  FileText,
  Image as ImageIcon,
  CheckCircle2,
  Upload,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type {
  BehavioralObjective,
  ExecutionTimeStep,
  LessonPrep,
  StrategyMediaItem,
} from '../types';
import { formatGregorianISO, formatHijriDate, getArabicDayName } from '../utils/dateTime';
import { exportLessonPrepToDocx, triggerPrintDocument } from '../utils/exportUtils';
import { getSavedPersonalGeminiKey, runOptionalGeminiAssist } from '../services/geminiService';

const PRESET_STRATEGIES = [
  'التعلم التعاوني',
  'العصف الذهني',
  'الحوار والمناقشة',
  'التعلم النشط',
  'الاستقصاء والاكتشاف',
  'حل المشكلات',
  'التعلم باللعب',
  'الصف المقلوب',
  'خرائط المفاهيم',
  'فكر - زاوج - شارك',
];

const PRESET_MEDIA = [
  'الكتاب المدرسي',
  'السبورة الذكية',
  'عرض تقديمي',
  'بطاقات تعليمية',
  'نماذج ومجسمات',
  'مختبر افتراضي',
  'أوراق عمل',
];

const BLOOM_LEVELS = ['تذكر', 'فهم', 'تطبيق', 'تحليل', 'تركيب', 'تقويم'];

function createBlankPrep(
  teacherName: string,
  schoolName: string,
  logo: string,
  ownerId: string,
  hijriOffset: number,
  periodMin: number
): LessonPrep {
  const now = new Date();
  return {
    id: `prep_${Date.now()}`,
    ownerId,
    ownerName: teacherName || 'المعلم',
    schoolName: schoolName || 'المدرسة',
    schoolLogoDataUrl: logo,
    subject: '',
    grade: '',
    section: '',
    unit: '',
    lessonTitle: '',
    gregorianDate: formatGregorianISO(now),
    hijriDate: formatHijriDate(now, hijriOffset),
    dayName: getArabicDayName(now),
    periodNumber: '1',
    periodDuration: periodMin || 45,
    workflowStatus: 'draft',
    introType: 'عصف ذهني',
    introText: '',
    behavioralValue: '',
    acquiredSkills: '',
    learningOutcomes: '',
    keyConcepts: '',
    behavioralObjectives: [],
    lessonContent: '',
    strategiesAndMedia: [],
    executionSteps: [],
    classroomActivities: '',
    teacherRole: '',
    studentRole: '',
    closureText: '',
    reinforcementText: '',
    assessmentText: '',
    homeworkText: '',
    planAlignment: 'متوافق مع الخطة',
    notes: '',
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
}

export const PrepEditorScreen: React.FC = () => {
  const {
    lessonPreps,
    activePrepId,
    setActivePrepId,
    settings,
    updateSettings,
    currentUser,
    saveVersionedRecord,
    setActiveLessonContext,
    setActiveScreen,
    notify,
  } = useApp();

  const [draft, setDraft] = useState<LessonPrep>(() => {
    const found = lessonPreps.find((p) => p.id === activePrepId) ?? lessonPreps[0];
    if (found) return found;
    try {
      const autoDraft = localStorage.getItem('golden_prep_autosave_draft');
      if (autoDraft) return JSON.parse(autoDraft) as LessonPrep;
    } catch {
      // ignore
    }
    return createBlankPrep(
      settings.teacherName,
      settings.schoolName,
      settings.schoolLogoDataUrl,
      currentUser.id,
      settings.hijriOffsetDays,
      settings.defaultPeriodMinutes
    );
  });

  const [mobileTab, setMobileTab] = useState<'editor' | 'preview'>('editor');
  const [customStrategy, setCustomStrategy] = useState('');
  const [customMedia, setCustomMedia] = useState('');
  const [bwPrint, setBwPrint] = useState(settings.printBwMode);
  const [saveBrandingDefault, setSaveBrandingDefault] = useState(false);
  const [autoSaveLabel, setAutoSaveLabel] = useState('جاهز');
  const autoSaveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (activePrepId) {
      const found = lessonPreps.find((p) => p.id === activePrepId);
      if (found) setDraft(found);
    }
  }, [activePrepId, lessonPreps]);

  // Auto-save local draft snapshot cleanly
  useEffect(() => {
    if (autoSaveTimerRef.current) window.clearTimeout(autoSaveTimerRef.current);
    setAutoSaveLabel('جارٍ حفظ المسودة...');
    autoSaveTimerRef.current = window.setTimeout(() => {
      try {
        localStorage.setItem('golden_prep_autosave_draft', JSON.stringify(draft));
        setAutoSaveLabel('تم الحفظ التلقائي للمسودة');
      } catch {
        setAutoSaveLabel('جاهز');
      }
    }, 650);
    return () => {
      if (autoSaveTimerRef.current) window.clearTimeout(autoSaveTimerRef.current);
    };
  }, [draft]);

  const updateField = <K extends keyof LessonPrep>(key: K, value: LessonPrep[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async (approveImmediately = false) => {
    if (!draft.lessonTitle.trim()) {
      notify('error', 'يرجى كتابة عنوان الدرس قبل الحفظ.');
      return;
    }

    if (saveBrandingDefault) {
      await updateSettings({
        schoolName: draft.schoolName || settings.schoolName,
        schoolLogoDataUrl: draft.schoolLogoDataUrl ?? settings.schoolLogoDataUrl,
        autoApplySchoolBranding: true,
      });
    }

    const saved: LessonPrep = {
      ...draft,
      workflowStatus: approveImmediately ? 'approved_supervisor' : draft.workflowStatus,
      updatedAt: new Date().toISOString(),
    };
    await saveVersionedRecord(
      'lessonPreps',
      saved,
      approveImmediately ? 'اعتماد وحفظ التحضير' : 'حفظ تعديلات التحضير',
      {
        entityType: 'lessonPrep',
        entityId: saved.id,
        actorId: currentUser.id,
        actorName: currentUser.fullName || settings.teacherName || currentUser.displayName,
        actorRole: currentUser.role,
        action: approveImmediately ? 'اعتماد التحضير' : 'حفظ تعديلات التحضير',
        details: `${approveImmediately ? 'اعتماد' : 'حفظ'} التحضير "${saved.lessonTitle}"`,
        newStatus: saved.workflowStatus,
      }
    );
    setDraft(saved);
    setActivePrepId(saved.id);
    notify('success', approveImmediately ? 'تم حفظ واعتماد التحضير في الأرشيف وسجل الإصدارات.' : 'تم حفظ التحضير وتسجيل نسخة في سجل الإصدارات.');
  };

  const handleDuplicate = async () => {
    const now = new Date().toISOString();
    const copy: LessonPrep = {
      ...draft,
      id: `prep_${Date.now()}`,
      lessonTitle: `${draft.lessonTitle || 'تحضير'} (نسخة)`,
      workflowStatus: 'draft',
      createdAt: now,
      updatedAt: now,
    };
    await saveVersionedRecord('lessonPreps', copy, 'نسخة مكررة');
    setActivePrepId(copy.id);
    setDraft(copy);
    notify('success', 'تم تكرار التحضير كنسخة مستقلة.');
  };

  const handleArchive = async () => {
    await saveVersionedRecord(
      'lessonPreps',
      {
        ...draft,
        archived: !draft.archived,
        updatedAt: new Date().toISOString(),
      },
      draft.archived ? 'استعادة من الأرشيف' : 'أرشفة التحضير'
    );
    notify('info', draft.archived ? 'تمت استعادة التحضير من الأرشيف.' : 'تمت أرشفة التحضير.');
  };

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => updateField('schoolLogoDataUrl', String(reader.result ?? ''));
    reader.readAsDataURL(file);
  };

  const handleCopyText = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      notify('success', `تم نسخ حقل "${label}".`);
    } catch {
      notify('error', 'تعذر النسخ إلى الحافظة.');
    }
  };

  const handleRegenerateField = async (
    field: 'introText' | 'closureText' | 'assessmentText' | 'classroomActivities' | 'homeworkText',
    label: string
  ) => {
    if (getSavedPersonalGeminiKey() && navigator.onLine) {
      const aiRes = await runOptionalGeminiAssist(
        `أعد صياغة حقل "${label}" لدرس "${draft.lessonTitle}" في مادة "${draft.subject}" للصف "${draft.grade}" بناءً على المحتوى التالي:\n${draft.lessonContent.slice(0, 800)}`,
        'أجب بنص عربي تربوي مختصر ومباشر دون مقدمات.'
      );
      if (aiRes.usedAi && aiRes.text) {
        updateField(field, aiRes.text);
        notify('success', `تمت إعادة توليد "${label}".`);
        return;
      }
    }
    const templates: Record<typeof field, string> = {
      introText: `مناقشة تمهيدية سريعة تربط درس "${draft.lessonTitle || 'اليوم'}" بواقع الطالب وتستثير التساؤل حول عناصره الرئيسية.`,
      closureText: `تلخيص النقاط المحورية في درس "${draft.lessonTitle || 'اليوم'}" ومشاركة الطلاب في استخلاص الفكرة الرئيسة.`,
      assessmentText: `طرح سؤالين تطبيقيين للتحقق من استيعاب الطلاب لأهداف درس "${draft.lessonTitle || 'اليوم'}".`,
      classroomActivities: `نشاط ثنائي/جماعي يطبق فيه الطلاب مفاهيم "${draft.lessonTitle || 'الدرس'}" مع عرض النتائج.`,
      homeworkText: `حل التدريبات المقررة على درس "${draft.lessonTitle || 'اليوم'}" ومراجعة المفاهيم الأساسية.`,
    };
    updateField(field, templates[field]);
    notify('info', `تمت إعادة صياغة "${label}" باستخدام القالب المحلي.`);
  };

  const addObjective = () => {
    if (draft.behavioralObjectives.length >= 10) {
      notify('error', 'الحد الأقصى للأهداف السلوكية هو 10 أهداف.');
      return;
    }
    const next: BehavioralObjective = {
      id: `obj_${Date.now()}`,
      text: '',
      domain: 'معرفي',
      level: 'فهم',
      minutes: 5,
    };
    updateField('behavioralObjectives', [...draft.behavioralObjectives, next]);
  };

  const updateObjective = (id: string, patch: Partial<BehavioralObjective>) => {
    updateField(
      'behavioralObjectives',
      draft.behavioralObjectives.map((o) => (o.id === id ? { ...o, ...patch } : o))
    );
  };

  const removeObjective = (id: string) => {
    updateField(
      'behavioralObjectives',
      draft.behavioralObjectives.filter((o) => o.id !== id)
    );
  };

  // Execution Steps & Time Distribution
  const executionSteps = draft.executionSteps ?? [];
  const totalStepMinutes = executionSteps.reduce((s, st) => s + (st.minutes || 0), 0);

  const addExecutionStep = () => {
    const step: ExecutionTimeStep = {
      id: `step_${Date.now()}`,
      phase: 'مرحلة تنفيذية',
      teacherAction: '',
      studentAction: '',
      minutes: 10,
    };
    updateField('executionSteps', [...executionSteps, step]);
  };

  const updateExecutionStep = (id: string, patch: Partial<ExecutionTimeStep>) => {
    updateField(
      'executionSteps',
      executionSteps.map((s) => (s.id === id ? { ...s, ...patch } : s))
    );
  };

  const removeExecutionStep = (id: string) => {
    updateField(
      'executionSteps',
      executionSteps.filter((s) => s.id !== id)
    );
  };

  const togglePresetStrategyMedia = (kind: 'strategy' | 'media', name: string) => {
    const exists = draft.strategiesAndMedia.some((s) => s.kind === kind && s.name === name);
    if (exists) {
      updateField(
        'strategiesAndMedia',
        draft.strategiesAndMedia.filter((s) => !(s.kind === kind && s.name === name))
      );
      return;
    }
    if (draft.strategiesAndMedia.length >= 20) {
      notify('error', 'الحد الأقصى للاستراتيجيات والوسائل هو 20 عنصراً.');
      return;
    }
    const item: StrategyMediaItem = {
      id: `sm_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      kind,
      name,
    };
    updateField('strategiesAndMedia', [...draft.strategiesAndMedia, item]);
  };

  const addCustomStrategyMedia = (kind: 'strategy' | 'media') => {
    const val = (kind === 'strategy' ? customStrategy : customMedia).trim();
    if (!val) return;
    if (draft.strategiesAndMedia.length >= 20) {
      notify('error', 'الحد الأقصى للاستراتيجيات والوسائل هو 20 عنصراً.');
      return;
    }
    updateField('strategiesAndMedia', [
      ...draft.strategiesAndMedia,
      { id: `sm_${Date.now()}`, kind, name: val, isCustom: true },
    ]);
    if (kind === 'strategy') setCustomStrategy('');
    else setCustomMedia('');
  };

  const moveStrategyMedia = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= draft.strategiesAndMedia.length) return;
    const copy = [...draft.strategiesAndMedia];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    updateField('strategiesAndMedia', copy);
  };

  const launchLessonTool = (
    target: 'worksheets' | 'concept-maps' | 'question-bank' | 'summaries' | 'posters'
  ) => {
    setActivePrepId(draft.id);
    setActiveLessonContext({
      lessonId: draft.sourceLessonId,
      prepId: draft.id,
      subject: draft.subject,
      stage: draft.stageName,
      grade: draft.grade,
      unit: draft.unit,
      lessonTitle: draft.lessonTitle,
    });
    setActiveScreen(target);
  };

  return (
    <div className="space-y-4">
      {/* Action Bar */}
      <div className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-4 space-y-3 no-print">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={draft.id}
              onChange={(e) => {
                const found = lessonPreps.find((p) => p.id === e.target.value);
                if (found) {
                  setActivePrepId(found.id);
                  setDraft(found);
                }
              }}
              aria-label="اختيار تحضير محفوظ"
              className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-1.5 text-xs max-w-[220px]"
            >
              {lessonPreps.length === 0 ? (
                <option value={draft.id}>تحضير جديد</option>
              ) : (
                lessonPreps.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.lessonTitle || 'بدون عنوان'} ({p.subject || '—'})
                  </option>
                ))
              )}
            </select>

            <button
              type="button"
              onClick={() => {
                const blank = createBlankPrep(
                  settings.teacherName,
                  settings.schoolName,
                  settings.schoolLogoDataUrl,
                  currentUser.id,
                  settings.hijriOffsetDays,
                  settings.defaultPeriodMinutes
                );
                setActivePrepId(null);
                setDraft(blank);
              }}
              className="px-3 py-1.5 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] text-xs font-medium cursor-pointer"
            >
              تحضير فارغ جديد
            </button>

            <span className="text-[11px] opacity-65 px-2">{autoSaveLabel}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleSave(false)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0F4C5C] text-white text-xs font-semibold cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>حفظ</span>
            </button>
            <button
              type="button"
              onClick={() => handleSave(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#1E7E5F] text-white text-xs font-semibold cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>اعتماد</span>
            </button>
            <button
              type="button"
              onClick={handleDuplicate}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] text-xs cursor-pointer"
            >
              <CopyPlus className="w-3.5 h-3.5" />
              <span>تكرار</span>
            </button>
            <button
              type="button"
              onClick={() => exportLessonPrepToDocx(draft)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] text-xs cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>تصدير Word</span>
            </button>
            <label className="inline-flex items-center gap-1 text-xs px-2 cursor-pointer">
              <input
                type="checkbox"
                checked={bwPrint}
                onChange={(e) => setBwPrint(e.target.checked)}
                className="accent-[#0F4C5C]"
              />
              <span>أبيض وأسود</span>
            </label>
            <button
              type="button"
              onClick={() => triggerPrintDocument('A4', bwPrint)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#B87F1B] text-white text-xs font-semibold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>طباعة / PDF</span>
            </button>
            <button
              type="button"
              onClick={handleArchive}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] text-xs cursor-pointer"
            >
              <Archive className="w-3.5 h-3.5" />
              <span>{draft.archived ? 'استعادة' : 'أرشفة'}</span>
            </button>
          </div>
        </div>

        {/* Direct Lesson Artifact Generators */}
        <div className="pt-2.5 border-t border-[#CAD7D6]/70 dark:border-[#2D4850] flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold opacity-75">إنتاج مرتبط بهذا الدرس:</span>
          <button
            type="button"
            onClick={() => launchLessonTool('worksheets')}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EEF3F2] dark:bg-[#1A2F35] hover:bg-[#0F4C5C] hover:text-white text-xs font-semibold cursor-pointer transition-colors"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>ورقة عمل</span>
          </button>
          <button
            type="button"
            onClick={() => launchLessonTool('concept-maps')}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EEF3F2] dark:bg-[#1A2F35] hover:bg-[#0F4C5C] hover:text-white text-xs font-semibold cursor-pointer transition-colors"
          >
            <GitBranch className="w-3.5 h-3.5" />
            <span>خريطة مفاهيم</span>
          </button>
          <button
            type="button"
            onClick={() => launchLessonTool('question-bank')}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EEF3F2] dark:bg-[#1A2F35] hover:bg-[#0F4C5C] hover:text-white text-xs font-semibold cursor-pointer transition-colors"
          >
            <Database className="w-3.5 h-3.5" />
            <span>بنك الأسئلة</span>
          </button>
          <button
            type="button"
            onClick={() => launchLessonTool('summaries')}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EEF3F2] dark:bg-[#1A2F35] hover:bg-[#0F4C5C] hover:text-white text-xs font-semibold cursor-pointer transition-colors"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>ملخص</span>
          </button>
          <button
            type="button"
            onClick={() => launchLessonTool('posters')}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EEF3F2] dark:bg-[#1A2F35] hover:bg-[#0F4C5C] hover:text-white text-xs font-semibold cursor-pointer transition-colors"
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>بوستر</span>
          </button>
        </div>
      </div>

      {/* Mobile Tab Switcher */}
      <div className="lg:hidden flex gap-1 p-1 bg-[#EEF3F2] dark:bg-[#1A2F35] rounded-lg no-print">
        <button
          type="button"
          onClick={() => setMobileTab('editor')}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-md cursor-pointer ${
            mobileTab === 'editor' ? 'bg-[#FFFFFF] dark:bg-[#122227] text-[#0F4C5C] dark:text-[#6EC3D1]' : ''
          }`}
        >
          <Edit3 className="w-3.5 h-3.5" />
          <span>المحرر التربوي</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('preview')}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-md cursor-pointer ${
            mobileTab === 'preview' ? 'bg-[#FFFFFF] dark:bg-[#122227] text-[#0F4C5C] dark:text-[#6EC3D1]' : ''
          }`}
        >
          <Eye className="w-3.5 h-3.5" />
          <span>معاينة A4</span>
        </button>
      </div>

      {/* Split View */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Editor Pane */}
        <div
          className={`lg:col-span-6 rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-5 space-y-5 no-print ${
            mobileTab === 'preview' ? 'hidden lg:block' : ''
          }`}
        >
          <h3 className="font-heading text-base font-bold border-b border-[#CAD7D6] dark:border-[#2D4850] pb-2">
            حقول التحضير التربوي المتكامل
          </h3>

          {/* Per-Prep School Branding */}
          <div className="p-3 rounded-lg bg-[#EEF3F2] dark:bg-[#1A2F35] space-y-2 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={draft.schoolName}
                onChange={(e) => updateField('schoolName', e.target.value)}
                placeholder="اسم المدرسة لهذا التحضير"
                className="rounded border border-[#CAD7D6] dark:border-[#2D4850] bg-white dark:bg-[#122227] px-2.5 py-1.5"
              />
              <label className="inline-flex items-center gap-2 rounded border border-[#CAD7D6] dark:border-[#2D4850] bg-white dark:bg-[#122227] px-2.5 py-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{draft.schoolLogoDataUrl ? 'تغيير شعار المدرسة' : 'إضافة شعار المدرسة'}</span>
                <input type="file" accept="image/*" onChange={handleLogoChange} className="hidden" />
              </label>
            </div>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={saveBrandingDefault}
                onChange={(e) => setSaveBrandingDefault(e.target.checked)}
                className="accent-[#0F4C5C]"
              />
              <span>حفظ اسم المدرسة والشعار تلقائياً للتحضيرات التالية</span>
            </label>
          </div>

          {/* Fields 1 - 11 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <div>
              <label className="block text-xs font-semibold mb-1">1. المادة</label>
              <input
                type="text"
                value={draft.subject}
                onChange={(e) => updateField('subject', e.target.value)}
                className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">2. الصف</label>
              <input
                type="text"
                value={draft.grade}
                onChange={(e) => updateField('grade', e.target.value)}
                className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">3. الشعبة</label>
              <input
                type="text"
                value={draft.section}
                onChange={(e) => updateField('section', e.target.value)}
                className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">4. الوحدة الدراسية</label>
              <input
                type="text"
                value={draft.unit}
                onChange={(e) => updateField('unit', e.target.value)}
                className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">5. عنوان الدرس</label>
              <input
                type="text"
                value={draft.lessonTitle}
                onChange={(e) => updateField('lessonTitle', e.target.value)}
                className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 font-semibold"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">6. التاريخ الميلادي</label>
              <input
                type="date"
                value={draft.gregorianDate}
                onChange={(e) => updateField('gregorianDate', e.target.value)}
                className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">6. التاريخ الهجري</label>
              <input
                type="text"
                value={draft.hijriDate}
                onChange={(e) => updateField('hijriDate', e.target.value)}
                className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">7. اليوم</label>
              <input
                type="text"
                value={draft.dayName}
                onChange={(e) => updateField('dayName', e.target.value)}
                className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold mb-1">8. الحصة</label>
                <input
                  type="text"
                  value={draft.periodNumber}
                  onChange={(e) => updateField('periodNumber', e.target.value)}
                  className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">9. الزمن (د)</label>
                <input
                  type="number"
                  min={5}
                  value={draft.periodDuration}
                  onChange={(e) => updateField('periodDuration', Number(e.target.value))}
                  className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 font-mono-num"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">10. حالة التحضير</label>
              <select
                value={draft.workflowStatus}
                onChange={(e) => updateField('workflowStatus', e.target.value as LessonPrep['workflowStatus'])}
                className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
              >
                <option value="draft">مسودة</option>
                <option value="pending_supervisor">بانتظار مراجعة المشرف</option>
                <option value="returned_for_edit">معاد للتعديل</option>
                <option value="approved_supervisor">معتمد من المشرف</option>
                <option value="approved_admin">معتمد من الإدارة</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">11. نوع التمهيد</label>
              <select
                value={draft.introType}
                onChange={(e) => updateField('introType', e.target.value)}
                className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
              >
                <option value="عصف ذهني">عصف ذهني</option>
                <option value="قصة أو موقف حياتي">قصة أو موقف حياتي</option>
                <option value="سؤال محفز">سؤال محفز</option>
                <option value="مراجعة الدرس السابق">مراجعة الدرس السابق</option>
                <option value="نشاط استهلالي">نشاط استهلالي</option>
              </select>
            </div>
          </div>

          {/* 12. Intro Text */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold">12. نص التمهيد</label>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleCopyText('نص التمهيد', draft.introText)}
                  className="p-1 text-xs opacity-70 hover:opacity-100 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleRegenerateField('introText', 'نص التمهيد')}
                  className="p-1 text-xs opacity-70 hover:opacity-100 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <textarea
              rows={2}
              value={draft.introText}
              onChange={(e) => updateField('introText', e.target.value)}
              className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
            />
          </div>

          {/* 13, 14, Learning Outcomes & Key Concepts */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">13. القيمة السلوكية</label>
              <input
                type="text"
                value={draft.behavioralValue}
                onChange={(e) => updateField('behavioralValue', e.target.value)}
                className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">14. المهارات المكتسبة</label>
              <input
                type="text"
                value={draft.acquiredSkills}
                onChange={(e) => updateField('acquiredSkills', e.target.value)}
                className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">نواتج التعلم المستهدفة</label>
              <textarea
                rows={2}
                value={draft.learningOutcomes ?? ''}
                onChange={(e) => updateField('learningOutcomes', e.target.value)}
                className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">المفاهيم والمصطلحات الأساسية</label>
              <textarea
                rows={2}
                value={draft.keyConcepts ?? ''}
                onChange={(e) => updateField('keyConcepts', e.target.value)}
                className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
              />
            </div>
          </div>

          {/* 15. Behavioral Objectives */}
          <div className="space-y-2.5 pt-2 border-t border-[#CAD7D6] dark:border-[#2D4850]">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold">
                15. الأهداف السلوكية ({draft.behavioralObjectives.length} / 10)
              </label>
              <button
                type="button"
                onClick={addObjective}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0F4C5C] text-white text-xs cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة هدف</span>
              </button>
            </div>
            {draft.behavioralObjectives.map((obj, idx) => (
              <div key={obj.id} className="p-3 rounded-lg bg-[#EEF3F2] dark:bg-[#1A2F35] space-y-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono-num text-xs font-bold">{idx + 1}.</span>
                  <input
                    type="text"
                    value={obj.text}
                    onChange={(e) => updateObjective(obj.id, { text: e.target.value })}
                    placeholder="أن + فعل سلوكي + الطالب + المحتوى..."
                    className="flex-1 rounded border border-[#CAD7D6] dark:border-[#2D4850] bg-[#FFFFFF] dark:bg-[#122227] px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => removeObjective(obj.id)}
                    className="p-1 text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <select
                    value={obj.domain}
                    onChange={(e) =>
                      updateObjective(obj.id, { domain: e.target.value as BehavioralObjective['domain'] })
                    }
                    className="rounded border border-[#CAD7D6] dark:border-[#2D4850] bg-[#FFFFFF] dark:bg-[#122227] px-2 py-1"
                  >
                    <option value="معرفي">معرفي</option>
                    <option value="مهاري">مهاري</option>
                    <option value="وجداني">وجداني</option>
                  </select>
                  <select
                    value={obj.level}
                    onChange={(e) => updateObjective(obj.id, { level: e.target.value })}
                    className="rounded border border-[#CAD7D6] dark:border-[#2D4850] bg-[#FFFFFF] dark:bg-[#122227] px-2 py-1"
                  >
                    {BLOOM_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    max={45}
                    value={obj.minutes}
                    onChange={(e) => updateObjective(obj.id, { minutes: Number(e.target.value) })}
                    className="rounded border border-[#CAD7D6] dark:border-[#2D4850] bg-[#FFFFFF] dark:bg-[#122227] px-2 py-1 font-mono-num"
                    placeholder="دقائق"
                  />
                </div>
              </div>
            ))}
          </div>

          {/* 16. Lesson Content */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold">16. محتوى الدرس وعناصره</label>
              <button
                type="button"
                onClick={() => handleCopyText('محتوى الدرس', draft.lessonContent)}
                className="p-1 text-xs opacity-70 hover:opacity-100 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
            </div>
            <textarea
              rows={4}
              value={draft.lessonContent}
              onChange={(e) => updateField('lessonContent', e.target.value)}
              className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
            />
          </div>

          {/* Execution Steps & Time Distribution */}
          <div className="space-y-2.5 pt-2 border-t border-[#CAD7D6] dark:border-[#2D4850]">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold">
                خطوات التنفيذ وتوزيع الزمن ({totalStepMinutes} / {draft.periodDuration} دقيقة)
              </label>
              <button
                type="button"
                onClick={addExecutionStep}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0F4C5C] text-white text-xs cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة خطوة</span>
              </button>
            </div>
            {executionSteps.map((step) => (
              <div key={step.id} className="p-2.5 rounded-lg bg-[#EEF3F2] dark:bg-[#1A2F35] space-y-2 text-xs">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={step.phase}
                    onChange={(e) => updateExecutionStep(step.id, { phase: e.target.value })}
                    placeholder="المرحلة التنفيذية"
                    className="flex-1 rounded border border-[#CAD7D6] dark:border-[#2D4850] bg-white dark:bg-[#122227] px-2 py-1 font-bold"
                  />
                  <input
                    type="number"
                    min={1}
                    value={step.minutes}
                    onChange={(e) => updateExecutionStep(step.id, { minutes: Number(e.target.value) || 1 })}
                    className="w-16 rounded border border-[#CAD7D6] dark:border-[#2D4850] bg-white dark:bg-[#122227] px-2 py-1 font-mono-num"
                  />
                  <button
                    type="button"
                    onClick={() => removeExecutionStep(step.id)}
                    className="p-1 text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={step.teacherAction}
                    onChange={(e) => updateExecutionStep(step.id, { teacherAction: e.target.value })}
                    placeholder="نشاط المعلم"
                    className="rounded border border-[#CAD7D6] dark:border-[#2D4850] bg-white dark:bg-[#122227] px-2 py-1"
                  />
                  <input
                    type="text"
                    value={step.studentAction}
                    onChange={(e) => updateExecutionStep(step.id, { studentAction: e.target.value })}
                    placeholder="نشاط المتعلم"
                    className="rounded border border-[#CAD7D6] dark:border-[#2D4850] bg-white dark:bg-[#122227] px-2 py-1"
                  />
                </div>
              </div>
            ))}
          </div>

          {/* 17. Strategies & Media */}
          <div className="space-y-3 pt-2 border-t border-[#CAD7D6] dark:border-[#2D4850]">
            <label className="block text-xs font-bold">
              17. استراتيجيات التدريس والوسائل التعليمية ({draft.strategiesAndMedia.length} / 20)
            </label>
            <div className="space-y-2">
              <p className="text-[11px] opacity-70">استراتيجيات التدريس:</p>
              <div className="flex flex-wrap gap-1.5">
                {PRESET_STRATEGIES.map((st) => {
                  const active = draft.strategiesAndMedia.some((s) => s.kind === 'strategy' && s.name === st);
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => togglePresetStrategyMedia('strategy', st)}
                      className={`px-2.5 py-1 rounded text-xs cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#0F4C5C] text-white'
                          : 'border border-[#CAD7D6] dark:border-[#2D4850] hover:bg-[#EEF3F2] dark:hover:bg-[#1A2F35]'
                      }`}
                    >
                      {st}
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={customStrategy}
                  onChange={(e) => setCustomStrategy(e.target.value)}
                  placeholder="إضافة استراتيجية مخصصة..."
                  className="flex-1 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => addCustomStrategyMedia('strategy')}
                  className="px-3 py-1.5 rounded-lg border border-[#0F4C5C] text-[#0F4C5C] dark:text-[#6EC3D1] text-xs cursor-pointer"
                >
                  إضافة
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-[11px] opacity-70">الوسائل التعليمية:</p>
              <div className="flex flex-wrap gap-1.5">
                {PRESET_MEDIA.map((m) => {
                  const active = draft.strategiesAndMedia.some((s) => s.kind === 'media' && s.name === m);
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => togglePresetStrategyMedia('media', m)}
                      className={`px-2.5 py-1 rounded text-xs cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#B87F1B] text-white'
                          : 'border border-[#CAD7D6] dark:border-[#2D4850] hover:bg-[#EEF3F2] dark:hover:bg-[#1A2F35]'
                      }`}
                    >
                      {m}
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={customMedia}
                  onChange={(e) => setCustomMedia(e.target.value)}
                  placeholder="إضافة وسيلة تعليمية مخصصة..."
                  className="flex-1 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => addCustomStrategyMedia('media')}
                  className="px-3 py-1.5 rounded-lg border border-[#B87F1B] text-[#B87F1B] text-xs cursor-pointer"
                >
                  إضافة
                </button>
              </div>
            </div>

            {draft.strategiesAndMedia.length > 0 && (
              <div className="divide-y divide-[#CAD7D6]/60 dark:divide-[#2D4850] rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] px-3">
                {draft.strategiesAndMedia.map((item, idx) => (
                  <div key={item.id} className="py-1.5 flex items-center justify-between text-xs">
                    <span>
                      {idx + 1}. {item.name} ({item.kind === 'strategy' ? 'استراتيجية' : 'وسيلة'})
                    </span>
                    <div className="flex items-center gap-1">
                      <button type="button" onClick={() => moveStrategyMedia(idx, -1)} className="p-1 cursor-pointer">
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button type="button" onClick={() => moveStrategyMedia(idx, 1)} className="p-1 cursor-pointer">
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateField(
                            'strategiesAndMedia',
                            draft.strategiesAndMedia.filter((x) => x.id !== item.id)
                          )
                        }
                        className="p-1 text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 18. Activities, Roles, Closure, Reinforcement, Assessment, Homework */}
          <div className="space-y-3 pt-2 border-t border-[#CAD7D6] dark:border-[#2D4850]">
            {(
              [
                { key: 'classroomActivities', label: '18أ. الأنشطة الصفية', regen: true },
                { key: 'teacherRole', label: '18ب. دور المعلم', regen: false },
                { key: 'studentRole', label: '18ج. دور الطالب', regen: false },
                { key: 'closureText', label: '18د. الغلق', regen: true },
                { key: 'reinforcementText', label: '18هـ. التعزيز', regen: false },
                { key: 'assessmentText', label: '18و. التقويم', regen: true },
                { key: 'homeworkText', label: '18ز. الواجب المنزلي', regen: true },
              ] as const
            ).map((f) => (
              <div key={f.key}>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold">{f.label}</label>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleCopyText(f.label, draft[f.key])}
                      className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    {f.regen && (
                      <button
                        type="button"
                        onClick={() => handleRegenerateField(f.key, f.label)}
                        className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <textarea
                  rows={2}
                  value={draft[f.key]}
                  onChange={(e) => updateField(f.key, e.target.value)}
                  className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-1.5 text-sm"
                />
              </div>
            ))}
          </div>

          {/* 19. Plan alignment & notes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#CAD7D6] dark:border-[#2D4850]">
            <div>
              <label className="block text-xs font-semibold mb-1">19أ. التوافق مع الخطة</label>
              <input
                type="text"
                value={draft.planAlignment}
                onChange={(e) => updateField('planAlignment', e.target.value)}
                className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">19ب. الملاحظات والمراجع</label>
              <input
                type="text"
                value={draft.notes}
                onChange={(e) => updateField('notes', e.target.value)}
                className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
              />
            </div>
          </div>
        </div>

        {/* Live A4 Preview Pane */}
        <div
          className={`lg:col-span-6 print-only-container ${
            mobileTab === 'editor' ? 'hidden lg:block' : ''
          }`}
        >
          <div
            className={`bg-white text-[#122328] rounded-xl border border-[#CAD7D6] p-6 lg:p-8 shadow-sm ${
              bwPrint ? 'print-bw' : ''
            }`}
          >
            {/* A4 Sheet Header */}
            <div
              className="flex items-center justify-between gap-4 pb-4 mb-4 border-b-2"
              style={{ borderColor: settings.printHeaderColor || '#0F4C5C' }}
            >
              <div className="space-y-0.5 text-xs">
                <p className="font-bold text-sm" style={{ color: settings.printHeaderColor || '#0F4C5C' }}>
                  {draft.schoolName || settings.schoolName || 'اسم المدرسة'}
                </p>
                <p>المعلم: {draft.ownerName || settings.teacherName || '—'}</p>
                <p>العام الدراسي: {settings.academicYear} · {draft.semesterName || settings.semesterName}</p>
              </div>
              <div className="text-center">
                <h2 className="font-heading text-lg font-extrabold" style={{ color: settings.printHeaderColor || '#0F4C5C' }}>
                  خطة تحضير الدرس
                </h2>
                <p className="text-xs font-semibold mt-0.5">{draft.lessonTitle || 'عنوان الدرس'}</p>
              </div>
              <div className="shrink-0">
                {draft.schoolLogoDataUrl ? (
                  <img
                    src={draft.schoolLogoDataUrl}
                    alt="شعار المدرسة"
                    className="w-14 h-14 object-contain"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-14 h-14 rounded border border-[#CAD7D6] flex items-center justify-center text-[10px] text-[#122328]/50">
                    الشعار
                  </div>
                )}
              </div>
            </div>

            {/* Metadata Table */}
            <table className="w-full text-xs border-collapse border border-[#CAD7D6] mb-4 print-avoid-break">
              <tbody>
                <tr>
                  <td className="border border-[#CAD7D6] bg-[#EEF3F2] p-2 font-bold w-1/6">المادة</td>
                  <td className="border border-[#CAD7D6] p-2 w-1/3">{draft.subject || '—'}</td>
                  <td className="border border-[#CAD7D6] bg-[#EEF3F2] p-2 font-bold w-1/6">الصف / الشعبة</td>
                  <td className="border border-[#CAD7D6] p-2 w-1/3">
                    {draft.grade || '—'} {draft.section ? `(${draft.section})` : ''}
                  </td>
                </tr>
                <tr>
                  <td className="border border-[#CAD7D6] bg-[#EEF3F2] p-2 font-bold">الوحدة</td>
                  <td className="border border-[#CAD7D6] p-2">{draft.unit || '—'}</td>
                  <td className="border border-[#CAD7D6] bg-[#EEF3F2] p-2 font-bold">اليوم والحصة</td>
                  <td className="border border-[#CAD7D6] p-2">
                    {draft.dayName} · الحصة <span className="font-mono-num">{draft.periodNumber}</span> ({draft.periodDuration} د)
                  </td>
                </tr>
                <tr>
                  <td className="border border-[#CAD7D6] bg-[#EEF3F2] p-2 font-bold">التاريخ</td>
                  <td className="border border-[#CAD7D6] p-2">
                    {draft.hijriDate} · <span className="font-mono-num">{draft.gregorianDate}</span>
                  </td>
                  <td className="border border-[#CAD7D6] bg-[#EEF3F2] p-2 font-bold">التمهيد</td>
                  <td className="border border-[#CAD7D6] p-2">{draft.introType}</td>
                </tr>
              </tbody>
            </table>

            {/* Intro, Outcomes, Concepts */}
            <div className="space-y-1.5 text-xs mb-4 print-avoid-break">
              <p><strong>التمهيد:</strong> {draft.introText || '—'}</p>
              {draft.learningOutcomes && (
                <p><strong>نواتج التعلم:</strong> {draft.learningOutcomes}</p>
              )}
              {draft.keyConcepts && (
                <p><strong>المفاهيم الأساسية:</strong> {draft.keyConcepts}</p>
              )}
              <p><strong>القيمة السلوكية:</strong> {draft.behavioralValue || '—'} · <strong>المهارات المكتسبة:</strong> {draft.acquiredSkills || '—'}</p>
            </div>

            {/* Behavioral Objectives Table */}
            <table className="w-full text-xs border-collapse border border-[#CAD7D6] mb-4 print-avoid-break">
              <thead>
                <tr className="bg-[#EEF3F2]">
                  <th className="border border-[#CAD7D6] p-1.5 text-right w-8">#</th>
                  <th className="border border-[#CAD7D6] p-1.5 text-right">الأهداف السلوكية</th>
                  <th className="border border-[#CAD7D6] p-1.5 text-right w-20">المجال</th>
                  <th className="border border-[#CAD7D6] p-1.5 text-right w-20">المستوى</th>
                  <th className="border border-[#CAD7D6] p-1.5 text-right w-14">الزمن</th>
                </tr>
              </thead>
              <tbody>
                {draft.behavioralObjectives.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="border border-[#CAD7D6] p-2 text-center opacity-60">
                      لم تُضف أهداف سلوكية بعد
                    </td>
                  </tr>
                ) : (
                  draft.behavioralObjectives.map((o, idx) => (
                    <tr key={o.id}>
                      <td className="border border-[#CAD7D6] p-1.5 font-mono-num">{idx + 1}</td>
                      <td className="border border-[#CAD7D6] p-1.5">{o.text || '—'}</td>
                      <td className="border border-[#CAD7D6] p-1.5">{o.domain}</td>
                      <td className="border border-[#CAD7D6] p-1.5">{o.level}</td>
                      <td className="border border-[#CAD7D6] p-1.5 font-mono-num">{o.minutes} د</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>

            {/* Execution Time Distribution Table */}
            {executionSteps.length > 0 && (
              <table className="w-full text-xs border-collapse border border-[#CAD7D6] mb-4 print-avoid-break">
                <thead>
                  <tr className="bg-[#EEF3F2]">
                    <th className="border border-[#CAD7D6] p-1.5 text-right">خطوات التنفيذ</th>
                    <th className="border border-[#CAD7D6] p-1.5 text-right">نشاط المعلم</th>
                    <th className="border border-[#CAD7D6] p-1.5 text-right">نشاط المتعلم</th>
                    <th className="border border-[#CAD7D6] p-1.5 text-right w-14">الزمن</th>
                  </tr>
                </thead>
                <tbody>
                  {executionSteps.map((s) => (
                    <tr key={s.id}>
                      <td className="border border-[#CAD7D6] p-1.5 font-bold">{s.phase}</td>
                      <td className="border border-[#CAD7D6] p-1.5">{s.teacherAction}</td>
                      <td className="border border-[#CAD7D6] p-1.5">{s.studentAction}</td>
                      <td className="border border-[#CAD7D6] p-1.5 font-mono-num">{s.minutes} د</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {/* Content & Strategies */}
            <div className="space-y-3 text-xs">
              <div className="border border-[#CAD7D6] rounded p-3 print-avoid-break">
                <p className="font-bold mb-1" style={{ color: settings.printHeaderColor || '#0F4C5C' }}>
                  محتوى الدرس وعناصره
                </p>
                <p className="whitespace-pre-wrap leading-relaxed">{draft.lessonContent || '—'}</p>
              </div>

              <div className="border border-[#CAD7D6] rounded p-3 print-avoid-break">
                <p className="font-bold mb-1" style={{ color: settings.printHeaderColor || '#0F4C5C' }}>
                  الاستراتيجيات والوسائل التعليمية
                </p>
                <p>
                  {draft.strategiesAndMedia.length > 0
                    ? draft.strategiesAndMedia.map((s) => s.name).join(' · ')
                    : '—'}
                </p>
              </div>

              <table className="w-full text-xs border-collapse border border-[#CAD7D6] print-avoid-break">
                <tbody>
                  <tr>
                    <td className="border border-[#CAD7D6] bg-[#EEF3F2] p-2 font-bold w-1/4">الأنشطة الصفية</td>
                    <td className="border border-[#CAD7D6] p-2 whitespace-pre-wrap">{draft.classroomActivities || '—'}</td>
                  </tr>
                  <tr>
                    <td className="border border-[#CAD7D6] bg-[#EEF3F2] p-2 font-bold">دور المعلم والطالب</td>
                    <td className="border border-[#CAD7D6] p-2">
                      <strong>المعلم:</strong> {draft.teacherRole || '—'} <br />
                      <strong>الطالب:</strong> {draft.studentRole || '—'}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-[#CAD7D6] bg-[#EEF3F2] p-2 font-bold">الغلق والتعزيز</td>
                    <td className="border border-[#CAD7D6] p-2">
                      {draft.closureText || '—'} {draft.reinforcementText ? `· (${draft.reinforcementText})` : ''}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-[#CAD7D6] bg-[#EEF3F2] p-2 font-bold">التقويم والواجب</td>
                    <td className="border border-[#CAD7D6] p-2">
                      <strong>التقويم:</strong> {draft.assessmentText || '—'} <br />
                      <strong>الواجب:</strong> {draft.homeworkText || '—'}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-[#CAD7D6] bg-[#EEF3F2] p-2 font-bold">التوافق والمراجع</td>
                    <td className="border border-[#CAD7D6] p-2">
                      {draft.planAlignment || '—'} {draft.notes ? `· ${draft.notes}` : ''}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Print Signatures Footer */}
            <div className="mt-6 pt-3 border-t border-[#CAD7D6] space-y-2 print-avoid-break">
              <div className="flex flex-wrap justify-between gap-4 text-[11px]">
                <span>توقيع المعلم: {draft.ownerName || '................'}</span>
                <span>المشرف التربوي: {settings.supervisorName || '................'}</span>
                <span>مدير المدرسة: {settings.principalName || '................'}</span>
              </div>
              <p className="text-[10px] text-center opacity-65 pt-1">
                تصميم وتطوير بواسطة عصام جمال الدين · دفتر التحضير الذكي
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
