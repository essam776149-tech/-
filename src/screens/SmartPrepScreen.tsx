import React, { useEffect, useMemo, useState } from 'react';
import { Search, Wand2, BookOpen, Upload, CheckCircle2, AlertCircle, Layers } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type {
  BehavioralObjective,
  BookResource,
  CurriculumLesson,
  ExecutionTimeStep,
  LessonPrep,
} from '../types';
import { formatGregorianISO, formatHijriDate, getArabicDayName } from '../utils/dateTime';
import { getSavedPersonalGeminiKey, runOptionalGeminiAssist } from '../services/geminiService';
import {
  CascadingCurriculumSelector,
  type CascadingSelectionValue,
} from '../components/CascadingCurriculumSelector';
import { STANDARD_SEMESTERS } from '../utils/curriculumCatalog';

interface SearchCandidate {
  id: string;
  sourceKind: 'curriculum' | 'book';
  title: string;
  subject: string;
  stage: string;
  grade: string;
  semester: string;
  unit: string;
  bookTitle: string;
  pageRange: string;
  content: string;
  concepts: string[];
  objectives: string[];
  activities: string[];
  assessments: string[];
  lessonRef?: CurriculumLesson;
  bookRef?: BookResource;
}

function buildExecutionDistribution(totalMinutes: number, lessonTitle: string): ExecutionTimeStep[] {
  const safeTotal = Math.max(20, totalMinutes || 45);
  const introMin = Math.max(3, Math.round(safeTotal * 0.12));
  const teachMin = Math.max(8, Math.round(safeTotal * 0.4));
  const activityMin = Math.max(6, Math.round(safeTotal * 0.28));
  const assessMin = Math.max(3, safeTotal - introMin - teachMin - activityMin);

  return [
    {
      id: `step_1_${Date.now()}`,
      phase: 'التمهيد والتهيئة الذهنية',
      teacherAction: `طرح سؤال تمهيدي وتحفيزي حول درس "${lessonTitle}"`,
      studentAction: 'التفاعل واستدعاء الخبرات السابقة',
      minutes: introMin,
    },
    {
      id: `step_2_${Date.now()}`,
      phase: 'العرض والتوضيح وبناء المفاهيم',
      teacherAction: 'شرح المفاهيم الأساسية وربطها بأمثلة واقعية',
      studentAction: 'الاستماع الفاعل وتدوين المفاهيم والمناقشة',
      minutes: teachMin,
    },
    {
      id: `step_3_${Date.now()}`,
      phase: 'الأنشطة الصفية والتطبيق',
      teacherAction: 'توزيع المهام الصفية وتقديم التغذية الراجعة',
      studentAction: 'التعاون في المجموعات وحل التدريبات',
      minutes: activityMin,
    },
    {
      id: `step_4_${Date.now()}`,
      phase: 'التقويم الختامي والغلق',
      teacherAction: 'طرح أسئلة التقويم الختامي وتلخيص الدرس',
      studentAction: 'الإجابة على أسئلة التقويم واستخلاص الفكرة الرئيسة',
      minutes: assessMin,
    },
  ];
}

export const SmartPrepScreen: React.FC = () => {
  const {
    settings,
    updateSettings,
    currentUser,
    lessons,
    books,
    curricula,
    units,
    activeLessonContext,
    setActiveLessonContext,
    saveVersionedRecord,
    setActivePrepId,
    setActiveScreen,
    notify,
  } = useApp();

  const [mode, setMode] = useState<'cascade' | 'search'>('cascade');
  const [cascadeValue, setCascadeValue] = useState<CascadingSelectionValue>({
    stage: settings.stageName || '',
    grade: settings.gradeName || '',
    semester: settings.semesterName || STANDARD_SEMESTERS[0],
    subject: settings.primarySubject || '',
    bookId: '',
    unitId: '',
    lessonId: activeLessonContext?.lessonId || '',
  });

  const [lessonQuery, setLessonQuery] = useState(activeLessonContext?.lessonTitle || '');
  const [hasSearched, setHasSearched] = useState(false);
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null);

  // Per-prep school & teacher metadata overrides
  const [schoolName, setSchoolName] = useState(settings.schoolName);
  const [schoolLogo, setSchoolLogo] = useState(settings.schoolLogoDataUrl);
  const [saveBrandingDefault, setSaveBrandingDefault] = useState(Boolean(settings.autoApplySchoolBranding));
  const [manualSubject, setManualSubject] = useState(settings.primarySubject);
  const [manualStage, setManualStage] = useState(settings.stageName);
  const [manualGrade, setManualGrade] = useState(settings.gradeName);
  const [manualSemester, setManualSemester] = useState(settings.semesterName || STANDARD_SEMESTERS[0]);
  const [manualSection, setManualSection] = useState(settings.sectionName);
  const [manualUnit, setManualUnit] = useState('');
  const [creating, setCreating] = useState(false);
  const [useAiAssist, setUseAiAssist] = useState(false);

  useEffect(() => {
    if (activeLessonContext?.lessonId) {
      const target = lessons.find((l) => l.id === activeLessonContext.lessonId);
      if (target) {
        setCascadeValue({
          stage: target.stageName || '',
          grade: target.gradeName || '',
          semester: target.semesterName || STANDARD_SEMESTERS[0],
          subject: target.subjectName || '',
          bookId: target.bookId || '',
          unitId: target.unitId || '',
          lessonId: target.id,
        });
        setLessonQuery(target.title);
      }
    }
  }, [activeLessonContext, lessons]);

  const hasPersonalGeminiKey = Boolean(getSavedPersonalGeminiKey());
  const subjects = curricula.filter((c) => c.type === 'subject' && !c.archived);
  const grades = curricula.filter((c) => c.type === 'grade' && !c.archived);

  const selectedCascadeLesson = useMemo(
    () => (cascadeValue.lessonId ? lessons.find((l) => l.id === cascadeValue.lessonId) ?? null : null),
    [cascadeValue.lessonId, lessons]
  );

  const candidates = useMemo<SearchCandidate[]>(() => {
    const q = lessonQuery.trim().toLowerCase();
    if (!q) return [];

    const results: SearchCandidate[] = [];

    for (const l of lessons) {
      if (l.archived) continue;
      if (
        l.title.toLowerCase().includes(q) ||
        l.content.toLowerCase().includes(q) ||
        l.concepts.some((c) => c.toLowerCase().includes(q))
      ) {
        results.push({
          id: `cand_lesson_${l.id}`,
          sourceKind: 'curriculum',
          title: l.title,
          subject: l.subjectName,
          stage: l.stageName,
          grade: l.gradeName,
          semester: l.semesterName || settings.semesterName || STANDARD_SEMESTERS[0],
          unit: l.unitTitle,
          bookTitle: l.bookTitle ?? '',
          pageRange: l.pageRange ?? '',
          content: l.content,
          concepts: l.concepts,
          objectives: l.objectives,
          activities: l.activities,
          assessments: l.assessmentQuestions,
          lessonRef: l,
        });
      }
    }

    for (const b of books) {
      if (b.reviewStatus === 'rejected') continue;
      const matchingItems = b.indexedItems.filter(
        (it) => it.title.toLowerCase().includes(q) || it.content.toLowerCase().includes(q)
      );
      const matchingPages = b.pages.filter((p) => p.text.toLowerCase().includes(q));

      if (matchingItems.length > 0 || matchingPages.length > 0 || b.title.toLowerCase().includes(q)) {
        const pageNums = Array.from(
          new Set([
            ...matchingItems.map((i) => i.pageNumber).filter(Boolean),
            ...matchingPages.map((p) => p.pageNumber),
          ])
        ).slice(0, 4);

        results.push({
          id: `cand_book_${b.id}`,
          sourceKind: 'book',
          title: matchingItems[0]?.title || lessonQuery.trim(),
          subject: b.subjectName,
          stage: b.stageName,
          grade: b.gradeName,
          semester: b.semesterName || settings.semesterName || STANDARD_SEMESTERS[0],
          unit: matchingItems.find((i) => i.kind === 'unit')?.title ?? '',
          bookTitle: b.title,
          pageRange: pageNums.join(', '),
          content:
            matchingItems.map((i) => i.content).join('\n') ||
            matchingPages.map((p) => p.text.slice(0, 500)).join('\n\n'),
          concepts: b.indexedItems
            .filter((i) => i.kind === 'definition' || i.kind === 'law')
            .slice(0, 5)
            .map((i) => i.content),
          objectives: [],
          activities: b.indexedItems
            .filter((i) => i.kind === 'activity')
            .slice(0, 4)
            .map((i) => i.content),
          assessments: b.indexedItems
            .filter((i) => i.kind === 'question')
            .slice(0, 4)
            .map((i) => i.content),
          bookRef: b,
        });
      }
    }

    return results;
  }, [lessonQuery, lessons, books, settings.semesterName]);

  const selectedCandidate = useMemo(() => {
    if (mode === 'cascade' && selectedCascadeLesson) {
      return {
        id: `cand_lesson_${selectedCascadeLesson.id}`,
        sourceKind: 'curriculum' as const,
        title: selectedCascadeLesson.title,
        subject: selectedCascadeLesson.subjectName || cascadeValue.subject,
        stage: selectedCascadeLesson.stageName || cascadeValue.stage,
        grade: selectedCascadeLesson.gradeName || cascadeValue.grade,
        semester: selectedCascadeLesson.semesterName || cascadeValue.semester || STANDARD_SEMESTERS[0],
        unit: selectedCascadeLesson.unitTitle,
        bookTitle: selectedCascadeLesson.bookTitle ?? '',
        pageRange: selectedCascadeLesson.pageRange ?? '',
        content: selectedCascadeLesson.content,
        concepts: selectedCascadeLesson.concepts,
        objectives: selectedCascadeLesson.objectives,
        activities: selectedCascadeLesson.activities,
        assessments: selectedCascadeLesson.assessmentQuestions,
        lessonRef: selectedCascadeLesson,
      };
    }
    return candidates.find((c) => c.id === selectedCandidateId) ?? (candidates.length === 1 ? candidates[0] : null);
  }, [mode, selectedCascadeLesson, cascadeValue, candidates, selectedCandidateId]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!lessonQuery.trim()) {
      notify('error', 'اكتب اسم الدرس الذي تريد تحضيره أولاً.');
      return;
    }
    setHasSearched(true);
    setSelectedCandidateId(candidates.length === 1 ? candidates[0].id : null);
  };

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setSchoolLogo(String(reader.result ?? ''));
    reader.readAsDataURL(file);
  };

  const handleCreatePrep = async (allowManualFallback: boolean) => {
    const title = (selectedCandidate?.title || lessonQuery).trim();
    if (!title) {
      notify('error', 'يرجى تحديد عنوان الدرس من القوائم أو كتابة اسمه.');
      return;
    }

    const subj = selectedCandidate?.subject || cascadeValue.subject || manualSubject.trim();
    const grd = selectedCandidate?.grade || cascadeValue.grade || manualGrade.trim();
    const stg = selectedCandidate?.stage || cascadeValue.stage || manualStage.trim();
    const sem = selectedCandidate?.semester || cascadeValue.semester || manualSemester.trim();

    if (!selectedCandidate && (!subj || !grd) && !allowManualFallback) {
      notify('error', 'يرجى تحديد المادة والصف يدوياً أو اختيار الدرس من المنهج أولاً.');
      return;
    }

    if (!subj || !grd) {
      notify('error', 'يرجى تحديد المادة والصف الدراسي.');
      return;
    }

    setCreating(true);
    try {
      if (saveBrandingDefault) {
        await updateSettings({
          schoolName: schoolName.trim() || settings.schoolName,
          schoolLogoDataUrl: schoolLogo || settings.schoolLogoDataUrl,
          autoApplySchoolBranding: true,
        });
      }

      const nowDate = new Date();
      const nowIso = nowDate.toISOString();
      const periodDuration = settings.defaultPeriodMinutes || 45;

      let baseObjectives: BehavioralObjective[] = (selectedCandidate?.objectives ?? []).slice(0, 10).map((text, idx) => ({
        id: `obj_${Date.now()}_${idx}`,
        text,
        domain: 'معرفي',
        level: 'فهم',
        minutes: 8,
      }));

      let lessonContent = selectedCandidate?.content ?? '';
      const introText = `طرح سؤال تمهيدي مرتبط بدرس "${title}" لربط خبرات الطلاب السابقة بموضوع الدرس.`;
      const closureText = `تلخيص أهم مفاهيم "${title}" والتحقق من تحقق الأهداف ونواتج التعلم.`;

      if (useAiAssist && hasPersonalGeminiKey) {
        const aiRes = await runOptionalGeminiAssist(
          `أنتج مساعدة تحضير تربوي باللغة العربية لدرس عنوانه "${title}" في مادة "${subj}" للصف "${grd}". المحتوى المصدري المتاح:\n${lessonContent.slice(0, 1500)}\nقدم: 1) تمهيد قصير 2) 3 أهداف سلوكية مصاغة بعبارة (أن + فعل مضارع + الطالب) 3) ملخص غلق للدرس. لا تخترع معلومات خارج المصدر.`,
          'أنت خبير مناهج وطرق تدريس عربي ملتزم بالدقة العلمية وعدم اختلاق معلومات غير موجودة.'
        );
        if (aiRes.usedAi && aiRes.text) {
          lessonContent = lessonContent
            ? `${lessonContent}\n\n--- مساعدة التنظيم بالذكاء الاصطناعي ---\n${aiRes.text}`
            : aiRes.text;
        } else if (aiRes.error) {
          notify('info', aiRes.error);
        }
      }

      if (baseObjectives.length === 0) {
        baseObjectives = [
          {
            id: `obj_${Date.now()}_0`,
            text: `أن يتعرف الطالب على المفاهيم الأساسية في درس ${title} بدقة.`,
            domain: 'معرفي',
            level: 'معرفة',
            minutes: 10,
          },
          {
            id: `obj_${Date.now()}_1`,
            text: `أن يطبق الطالب ما تعلمه في درس ${title} على أمثلة صفية.`,
            domain: 'مهاري',
            level: 'تطبيق',
            minutes: 15,
          },
        ];
      }

      const keyConceptsList = selectedCandidate?.concepts ?? [];
      const prep: LessonPrep = {
        id: `prep_${Date.now()}`,
        ownerId: currentUser.id,
        ownerName: currentUser.fullName || settings.teacherName || currentUser.displayName,
        schoolId: currentUser.schoolId,
        schoolName: schoolName.trim() || settings.schoolName || 'المدرسة',
        schoolLogoDataUrl: schoolLogo || settings.schoolLogoDataUrl,
        sourceLessonId: selectedCandidate?.lessonRef?.id,
        sourceBookId: selectedCandidate?.bookRef?.id ?? selectedCandidate?.lessonRef?.bookId,
        sourcePageRange: selectedCandidate?.pageRange || undefined,
        stageName: stg,
        semesterName: sem,
        subject: subj,
        grade: grd,
        section: manualSection.trim() || settings.sectionName || 'أ',
        unit: selectedCandidate?.unit || manualUnit.trim() || 'الوحدة الأولى',
        lessonTitle: title,
        gregorianDate: formatGregorianISO(nowDate),
        hijriDate: formatHijriDate(nowDate, settings.hijriOffsetDays),
        dayName: getArabicDayName(nowDate),
        periodNumber: '1',
        periodDuration,
        workflowStatus: 'draft',
        introType: 'عصف ذهني / سؤال محفز',
        introText,
        behavioralValue: 'الانضباط والمثابرة والتعاون في التعلم',
        acquiredSkills: keyConceptsList.slice(0, 3).join('، ') || 'الاستنتاج والتحليل وحل المشكلات',
        learningOutcomes: baseObjectives.map((o) => o.text).join('\n'),
        keyConcepts: keyConceptsList.join('، ') || title,
        behavioralObjectives: baseObjectives,
        lessonContent,
        strategiesAndMedia: [
          { id: 'sm_1', kind: 'strategy', name: 'التعلم التعاوني' },
          { id: 'sm_2', kind: 'strategy', name: 'الحوار والمناقشة' },
          { id: 'sm_3', kind: 'media', name: 'الكتاب المدرسي والسبورة' },
        ],
        executionSteps: buildExecutionDistribution(periodDuration, title),
        classroomActivities:
          selectedCandidate?.activities.join('\n') || 'تنفيذ نشاط صفي جماعي حول عناصر الدرس.',
        teacherRole: 'التوجيه وتيسير النقاش وتقديم التغذية الراجعة الفورية.',
        studentRole: 'المشاركة الفاعلة والاستنتاج وتطبيق الأنشطة الصفية.',
        closureText,
        reinforcementText: 'تعزيز إيجابي فوري لإجابات الطلاب المتميزة.',
        assessmentText:
          selectedCandidate?.assessments.join('\n') || 'أسئلة تقويمية شفهية وتحريرية لقياس تحقق الأهداف.',
        homeworkText: 'مراجعة ملخص الدرس وحل التمرين المحدد في الكتاب.',
        planAlignment: 'متوافق مع الخطة الفصلية',
        notes: selectedCandidate?.bookTitle
          ? `المصدر: ${selectedCandidate.bookTitle}${selectedCandidate.pageRange ? ` (ص ${selectedCandidate.pageRange})` : ''}`
          : '',
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      await saveVersionedRecord('lessonPreps', prep, 'إنشاء تحضير ذكي', {
        entityType: 'lessonPrep',
        entityId: prep.id,
        actorId: currentUser.id,
        actorName: prep.ownerName,
        actorRole: currentUser.role,
        action: 'إنشاء تحضير جديد',
        details: `تم إنشاء تحضير درس "${prep.lessonTitle}"`,
        newStatus: prep.workflowStatus,
      });

      setActiveLessonContext(null);
      setActivePrepId(prep.id);
      setActiveScreen('prep-editor');
      notify('success', `تم إنشاء تحضير "${prep.lessonTitle}" وفتحه في المحرر.`);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <section className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 lg:p-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-heading text-2xl font-bold">مركز التحضير الذكي</h2>
            <p className="text-sm text-[#122328]/70 dark:text-[#EAF2F3]/70 mt-1">
              اختر الدرس من القوائم المترابطة أو اكتب اسمه للبحث في المناهج والكتب المستوردة وإعداد تحضير متكامل.
            </p>
          </div>
          <div className="flex gap-1.5 p-1 rounded-xl bg-[#EEF3F2] dark:bg-[#1A2F35]">
            <button
              type="button"
              onClick={() => setMode('cascade')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                mode === 'cascade' ? 'bg-[#0F4C5C] text-white' : ''
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>اختيار من القوائم</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('search')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                mode === 'search' ? 'bg-[#0F4C5C] text-white' : ''
              }`}
            >
              <Search className="w-3.5 h-3.5" />
              <span>كتابة اسم الدرس</span>
            </button>
          </div>
        </div>

        {/* Mode A: Strict Cascading Selection */}
        {mode === 'cascade' && (
          <div className="space-y-4">
            <CascadingCurriculumSelector
              curricula={curricula}
              books={books}
              units={units}
              lessons={lessons}
              value={cascadeValue}
              onChange={(next, pickedLesson) => {
                setCascadeValue(next);
                if (pickedLesson) {
                  setLessonQuery(pickedLesson.title);
                  setManualSubject(pickedLesson.subjectName || next.subject);
                  setManualGrade(pickedLesson.gradeName || next.grade);
                  setManualStage(pickedLesson.stageName || next.stage);
                  setManualUnit(pickedLesson.unitTitle);
                } else {
                  setManualSubject(next.subject);
                  setManualGrade(next.grade);
                  setManualStage(next.stage);
                  setManualSemester(next.semester);
                }
              }}
            />

            {selectedCascadeLesson && (
              <div className="p-4 rounded-xl bg-[#EEF3F2] dark:bg-[#1A2F35] border border-[#0F4C5C]/40 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-bold text-sm text-[#0F4C5C] dark:text-[#6EC3D1]">
                      الدرس المختار: {selectedCascadeLesson.title}
                    </p>
                    <p className="text-xs opacity-75">
                      {selectedCascadeLesson.subjectName} · {selectedCascadeLesson.gradeName} ·{' '}
                      {selectedCascadeLesson.unitTitle}
                      {selectedCascadeLesson.pageRange ? ` (ص ${selectedCascadeLesson.pageRange})` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={creating}
                    onClick={() => handleCreatePrep(true)}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#1E7E5F] hover:bg-[#166249] text-white px-5 py-2 text-xs md:text-sm font-bold cursor-pointer"
                  >
                    <Wand2 className="w-4 h-4" />
                    <span>{creating ? 'جارٍ التجهيز...' : 'إنشاء التحضير للدرس المختار'}</span>
                  </button>
                </div>
                {selectedCascadeLesson.content && (
                  <p className="text-xs opacity-80 line-clamp-2">{selectedCascadeLesson.content}</p>
                )}
              </div>
            )}
          </div>
        )}

        {/* Mode B: Free Text Lesson Search */}
        {mode === 'search' && (
          <form onSubmit={handleSearch} className="space-y-3">
            <label htmlFor="smart-lesson-input" className="block text-sm font-bold text-[#0F4C5C] dark:text-[#6EC3D1]">
              اكتب اسم الدرس الذي تريد تحضيره
            </label>
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute right-3.5 top-3.5 opacity-50" />
                <input
                  id="smart-lesson-input"
                  type="text"
                  value={lessonQuery}
                  onChange={(e) => {
                    setLessonQuery(e.target.value);
                    setHasSearched(false);
                  }}
                  placeholder="مثال: الجهاز الهضمي، المعادلات الخطية، الفاعل..."
                  className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] pr-10 pl-4 py-3 text-base"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F4C5C] hover:bg-[#08323D] text-white px-6 py-3 text-sm font-semibold cursor-pointer shrink-0"
              >
                <Search className="w-4 h-4" />
                <span>بحث في المناهج والكتب</span>
              </button>
            </div>
          </form>
        )}

        {/* Per-Prep School Branding + Default Toggle */}
        <details open className="rounded-xl bg-[#EEF3F2] dark:bg-[#1A2F35] p-4 border border-[#CAD7D6] dark:border-[#2D4850]">
          <summary className="text-sm font-bold cursor-pointer">
            بيانات المدرسة والشعار لهذا التحضير
          </summary>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-3">
            <input
              type="text"
              value={schoolName}
              onChange={(e) => setSchoolName(e.target.value)}
              placeholder="اسم المدرسة"
              className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#FFFFFF] dark:bg-[#122227] px-3 py-2 text-sm"
            />
            <input
              type="text"
              value={manualSection}
              onChange={(e) => setManualSection(e.target.value)}
              placeholder="الشعبة (مثال: أ / 1)"
              className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#FFFFFF] dark:bg-[#122227] px-3 py-2 text-sm"
            />
            <label className="inline-flex items-center gap-2 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#FFFFFF] dark:bg-[#122227] px-3 py-2 text-xs cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>{schoolLogo ? 'تغيير شعار المدرسة' : 'إضافة شعار المدرسة (اختياري)'}</span>
              <input type="file" accept="image/*" onChange={handleLogoChange} className="hidden" />
            </label>
          </div>
          <label className="mt-3 inline-flex items-center gap-2 text-xs cursor-pointer font-medium">
            <input
              type="checkbox"
              checked={saveBrandingDefault}
              onChange={(e) => setSaveBrandingDefault(e.target.checked)}
              className="accent-[#0F4C5C]"
            />
            <span>حفظ اسم المدرسة والشعار تلقائياً للتحضيرات التالية</span>
          </label>
        </details>

        {hasPersonalGeminiKey && (
          <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={useAiAssist}
              onChange={(e) => setUseAiAssist(e.target.checked)}
              className="accent-[#0F4C5C]"
            />
            <span>تفعيل الصياغة المساعدة الاختيارية بمفتاح Gemini الشخصي</span>
          </label>
        )}
      </section>

      {/* Search Results / Manual Fallback */}
      {mode === 'search' && hasSearched && (
        <section className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-5">
          {candidates.length > 0 ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-heading text-lg font-bold">
                  النتائج المستخرجة من مناهجك وكتبك ({candidates.length})
                </h3>
                {candidates.length > 1 && (
                  <span className="text-xs text-[#B87F1B] dark:text-[#D9A441] font-medium">
                    عُثر على أكثر من نتيجة؛ اختر الدرس الصحيح
                  </span>
                )}
              </div>

              <div className="space-y-3">
                {candidates.map((cand) => {
                  const selected = selectedCandidate?.id === cand.id;
                  return (
                    <button
                      key={cand.id}
                      type="button"
                      onClick={() => setSelectedCandidateId(cand.id)}
                      className={`w-full text-right p-4 rounded-xl border transition-colors cursor-pointer ${
                        selected
                          ? 'border-[#0F4C5C] bg-[#EEF3F2] dark:bg-[#1A2F35] dark:border-[#6EC3D1]'
                          : 'border-[#CAD7D6] dark:border-[#2D4850] hover:bg-[#F4F7F6] dark:hover:bg-[#0B1619]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-base">{cand.title}</span>
                        {selected && <CheckCircle2 className="w-4 h-4 text-[#1E7E5F] shrink-0" />}
                      </div>
                      <p className="text-xs opacity-75 mt-1">
                        المصدر: {cand.sourceKind === 'curriculum' ? 'منهج مضاف' : 'كتاب مرفوع'} · المادة:{' '}
                        {cand.subject || 'غير محددة'} · الصف: {cand.grade || 'غير محدد'}
                        {cand.unit ? ` · الوحدة: ${cand.unit}` : ''}
                        {cand.bookTitle ? ` · الكتاب: ${cand.bookTitle}` : ''}
                        {cand.pageRange ? ` (ص ${cand.pageRange})` : ''}
                      </p>
                      {cand.content && <p className="text-xs opacity-80 mt-2 line-clamp-2">{cand.content}</p>}
                    </button>
                  );
                })}
              </div>

              {selectedCandidate && (
                <div className="pt-2 flex justify-end">
                  <button
                    type="button"
                    disabled={creating}
                    onClick={() => handleCreatePrep(false)}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#1E7E5F] hover:bg-[#166249] text-white px-6 py-2.5 text-sm font-semibold cursor-pointer"
                  >
                    <Wand2 className="w-4 h-4" />
                    <span>{creating ? 'جارٍ التجهيز...' : 'إنشاء التحضير وفتحه في المحرر'}</span>
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-4">
              <div className="flex items-start gap-3 p-4 rounded-lg bg-[#EEF3F2] dark:bg-[#1A2F35] border border-[#B87F1B]/40">
                <AlertCircle className="w-5 h-5 text-[#B87F1B] shrink-0 mt-0.5" />
                <div className="text-sm">
                  <p className="font-bold">لم يتم العثور على درس بهذا الاسم في المناهج أو الكتب المضافة.</p>
                  <p className="text-xs opacity-80 mt-1">
                    حدد المادة والصف يدوياً أدناه لإنشاء التحضير، أو ارفع الكتاب من المكتبة.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <input
                  type="text"
                  value={manualSubject}
                  onChange={(e) => setManualSubject(e.target.value)}
                  list="smart-subjects-list"
                  placeholder="المادة الدراسية *"
                  className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
                />
                <datalist id="smart-subjects-list">
                  {subjects.map((s) => (
                    <option key={s.id} value={s.name} />
                  ))}
                </datalist>

                <input
                  type="text"
                  value={manualGrade}
                  onChange={(e) => setManualGrade(e.target.value)}
                  list="smart-grades-list"
                  placeholder="الصف الدراسي *"
                  className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
                />
                <datalist id="smart-grades-list">
                  {grades.map((g) => (
                    <option key={g.id} value={g.name} />
                  ))}
                </datalist>

                <input
                  type="text"
                  value={manualStage}
                  onChange={(e) => setManualStage(e.target.value)}
                  placeholder="المرحلة (اختياري)"
                  className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  value={manualUnit}
                  onChange={(e) => setManualUnit(e.target.value)}
                  placeholder="الوحدة الدراسية"
                  className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={creating}
                  onClick={() => handleCreatePrep(true)}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#0F4C5C] text-white px-5 py-2.5 text-sm font-semibold cursor-pointer"
                >
                  <Wand2 className="w-4 h-4" />
                  <span>فتح محرر التحضير بالمعلومات المحددة</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveScreen('library')}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] px-4 py-2.5 text-sm cursor-pointer"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>الانتقال لرفع كتاب المصدر</span>
                </button>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
