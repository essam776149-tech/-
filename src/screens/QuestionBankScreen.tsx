import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Upload,
  Download,
  CopyPlus,
  Trash2,
  Edit3,
  Search,
  ClipboardCheck,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { ExamDocument, QuestionItem, QuestionType } from '../types';
import { exportJsonDownload, exportQuestionsToXlsx, exportRowsToCsvBom } from '../utils/exportUtils';
import { dbBulkPut } from '../db/indexedDb';
import {
  CascadingCurriculumSelector,
  type CascadingSelectionValue,
} from '../components/CascadingCurriculumSelector';
import { QUESTION_TYPE_LABELS } from './WorksheetsScreen';

const TYPES: { id: QuestionType; label: string }[] = (
  Object.keys(QUESTION_TYPE_LABELS) as QuestionType[]
).map((id) => ({ id, label: QUESTION_TYPE_LABELS[id] }));

function normalizePromptFingerprint(prompt: string): string {
  return prompt
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[^\u0621-\u064Aa-z0-9]/g, '');
}

type BankLevelTab = 'comprehensive' | 'سهل' | 'متوسط' | 'صعب';

export const QuestionBankScreen: React.FC = () => {
  const {
    questionBanks,
    curricula,
    books,
    units,
    lessons,
    lessonPreps,
    activeLessonContext,
    settings,
    saveRecord,
    deleteRecord,
    reloadAllData,
    setActiveScreen,
    notify,
  } = useApp();

  const [cascade, setCascade] = useState<CascadingSelectionValue>({
    stage: activeLessonContext?.stage || settings.stageName || '',
    grade: activeLessonContext?.grade || settings.gradeName || '',
    semester: settings.semesterName || '',
    subject: activeLessonContext?.subject || settings.primarySubject || '',
    bookId: '',
    unitId: '',
    lessonId: activeLessonContext?.lessonId || '',
  });

  const [levelTab, setLevelTab] = useState<BankLevelTab>('comprehensive');
  const [filters, setFilters] = useState({
    query: '',
    subject: '',
    grade: '',
    type: '',
    cognitiveLevel: '',
    reviewStatus: '',
  });

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [form, setForm] = useState<Partial<QuestionItem>>({
    stage: settings.stageName,
    semester: settings.semesterName,
    subject: settings.primarySubject,
    grade: settings.gradeName,
    unit: '',
    lessonTitle: '',
    topic: '',
    type: 'mcq',
    cognitiveLevel: 'فهم',
    difficulty: 'متوسط',
    objectiveLink: '',
    skillTag: '',
    sourceLabel: '',
    reviewStatus: 'approved',
    prompt: '',
    options: ['', '', '', ''],
    correctAnswer: '',
    modelAnswerExplanation: '',
    marks: 2,
    answerSpaceLines: 2,
  });

  useEffect(() => {
    if (!activeLessonContext) return;
    setCascade((prev) => ({
      ...prev,
      stage: activeLessonContext.stage || prev.stage,
      grade: activeLessonContext.grade || prev.grade,
      subject: activeLessonContext.subject || prev.subject,
      lessonId: activeLessonContext.lessonId || prev.lessonId,
    }));
    setForm((prev) => ({
      ...prev,
      stage: activeLessonContext.stage || prev.stage,
      subject: activeLessonContext.subject || prev.subject,
      grade: activeLessonContext.grade || prev.grade,
      unit: activeLessonContext.unit || prev.unit,
      lessonId: activeLessonContext.lessonId || prev.lessonId,
      lessonTitle: activeLessonContext.lessonTitle || prev.lessonTitle,
      topic: activeLessonContext.lessonTitle || prev.topic,
    }));
  }, [activeLessonContext]);

  const selectedLesson = lessons.find((l) => l.id === cascade.lessonId);

  const filtered = useMemo(() => {
    const q = filters.query.trim().toLowerCase();
    return questionBanks.filter((item) => {
      if (cascade.stage && item.stage && item.stage !== cascade.stage) return false;
      if (cascade.grade && item.grade !== cascade.grade) return false;
      if (cascade.subject && item.subject !== cascade.subject) return false;
      if (selectedLesson && item.lessonTitle && item.lessonTitle !== selectedLesson.title) return false;
      if (levelTab !== 'comprehensive' && item.difficulty !== levelTab) return false;
      if (filters.subject && item.subject !== filters.subject) return false;
      if (filters.grade && item.grade !== filters.grade) return false;
      if (filters.type && item.type !== filters.type) return false;
      if (filters.cognitiveLevel && item.cognitiveLevel !== filters.cognitiveLevel) return false;
      if (filters.reviewStatus && item.reviewStatus !== filters.reviewStatus) return false;
      if (
        q &&
        !item.prompt.toLowerCase().includes(q) &&
        !item.lessonTitle.toLowerCase().includes(q) &&
        !item.unit.toLowerCase().includes(q) &&
        !item.topic.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [questionBanks, cascade, selectedLesson, levelTab, filters]);

  const levelCounts = useMemo(
    () => ({
      all: questionBanks.length,
      easy: questionBanks.filter((q) => q.difficulty === 'سهل').length,
      medium: questionBanks.filter((q) => q.difficulty === 'متوسط').length,
      hard: questionBanks.filter((q) => q.difficulty === 'صعب').length,
    }),
    [questionBanks]
  );

  const checkScientificConsistency = (candidate: Partial<QuestionItem>): string | null => {
    if (!candidate.prompt?.trim() || candidate.prompt.trim().length < 6) {
      return 'نص السؤال قصير جداً؛ يرجى صياغته بوضوح.';
    }
    if (!candidate.correctAnswer?.trim()) {
      return 'يرجى تحديد الإجابة النموذجية بدقة.';
    }
    if (candidate.type === 'mcq') {
      const opts = (candidate.options ?? []).map((s) => s.trim()).filter(Boolean);
      if (opts.length < 2) {
        return 'أسئلة الاختيار من متعدد تتطلب خيارين على الأقل.';
      }
      if (!opts.includes(candidate.correctAnswer.trim())) {
        return 'يجب أن تطابق الإجابة النموذجية أحد خيارات الاختيار من متعدد لضمان الاتساق العلمي.';
      }
    }
    return null;
  };

  const handleSaveQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    const issue = checkScientificConsistency(form);
    if (issue) {
      notify('error', issue);
      return;
    }

    const fingerprint = normalizePromptFingerprint(form.prompt!);
    const duplicate = questionBanks.find(
      (existing) =>
        existing.id !== form.id &&
        (existing.fingerprint === fingerprint ||
          normalizePromptFingerprint(existing.prompt) === fingerprint)
    );
    if (duplicate) {
      notify('error', 'هذا السؤال موجود مسبقاً في بنك الأسئلة (تم منع التكرار تلقائياً).');
      return;
    }

    const sourceText = form.sourceLabel?.trim() || selectedLesson?.bookTitle || 'إدخال يدوي من المعلم';
    const now = new Date().toISOString();
    const item: QuestionItem = {
      id: form.id || `qb_${Date.now()}`,
      stage: form.stage?.trim() || cascade.stage || undefined,
      semester: form.semester?.trim() || cascade.semester || undefined,
      subject: form.subject?.trim() || selectedLesson?.subjectName || cascade.subject || 'غير محدد',
      grade: form.grade?.trim() || selectedLesson?.gradeName || cascade.grade || 'غير محدد',
      unit: form.unit?.trim() || selectedLesson?.unitTitle || '',
      lessonId: form.lessonId || selectedLesson?.id,
      lessonTitle: form.lessonTitle?.trim() || selectedLesson?.title || '',
      topic: form.topic?.trim() || selectedLesson?.title || '',
      type: (form.type as QuestionType) || 'mcq',
      cognitiveLevel: (form.cognitiveLevel as QuestionItem['cognitiveLevel']) || 'فهم',
      difficulty: (form.difficulty as QuestionItem['difficulty']) || 'متوسط',
      objectiveLink: form.objectiveLink?.trim() || undefined,
      skillTag: form.skillTag?.trim() || undefined,
      sourceLabel: sourceText,
      reviewStatus: (form.reviewStatus as QuestionItem['reviewStatus']) || 'approved',
      prompt: form.prompt!.trim(),
      options:
        form.type === 'mcq'
          ? (form.options ?? []).map((s) => s.trim()).filter(Boolean)
          : form.type === 'true_false'
            ? ['صح', 'خطأ']
            : undefined,
      correctAnswer: form.correctAnswer!.trim(),
      modelAnswerExplanation: form.modelAnswerExplanation?.trim() || undefined,
      fingerprint,
      marks: Number(form.marks) || 2,
      answerSpaceLines: Number(form.answerSpaceLines) || 2,
      createdAt: form.createdAt || now,
      updatedAt: now,
    };

    await saveRecord('questionBanks', item);
    setForm((prev) => ({
      ...prev,
      id: undefined,
      prompt: '',
      options: ['', '', '', ''],
      correctAnswer: '',
      modelAnswerExplanation: '',
      createdAt: undefined,
    }));
    notify('success', 'تم حفظ السؤال والتحقق من عدم تكراره بنجاح.');
  };

  const handleGenerateBalancedPackage = async () => {
    const lesson = selectedLesson;
    const prep = lessonPreps.find(
      (p) =>
        (lesson && (p.sourceLessonId === lesson.id || p.lessonTitle === lesson.title)) ||
        (cascade.subject && p.subject === cascade.subject)
    );

    const title = lesson?.title || prep?.lessonTitle || form.lessonTitle?.trim();
    if (!title) {
      notify('error', 'اختر درساً من القوائم المترابطة أو اكتب اسم الدرس أولاً لتوليد حزمة الأسئلة.');
      return;
    }

    const subjectName = lesson?.subjectName || prep?.subject || cascade.subject || 'المادة';
    const gradeName = lesson?.gradeName || prep?.grade || cascade.grade || 'الصف';
    const unitName = lesson?.unitTitle || prep?.unit || 'الوحدة';
    const facts = (lesson?.content || prep?.lessonContent || '')
      .split(/\n+|(?<=[.!؟])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 8);
    const concepts = lesson?.concepts?.length
      ? lesson.concepts
      : prep?.keyConcepts?.split(/[،,\n]/).map((s) => s.trim()).filter(Boolean) ?? [];
    const objectives = lesson?.objectives?.length
      ? lesson.objectives
      : prep?.behavioralObjectives.map((o) => o.text) ?? [];

    const existingPrints = new Set(
      questionBanks.map((q) => q.fingerprint || normalizePromptFingerprint(q.prompt))
    );
    const now = new Date().toISOString();

    const specs: { difficulty: QuestionItem['difficulty']; type: QuestionType; cog: QuestionItem['cognitiveLevel']; fact: string }[] = [
      { difficulty: 'سهل', type: 'true_false', cog: 'تذكر', fact: facts[0] || `تُعد دراسة ${title} جزءاً أساسياً من وحدة ${unitName}.` },
      { difficulty: 'سهل', type: 'mcq', cog: 'تذكر', fact: concepts[0] || title },
      { difficulty: 'متوسط', type: 'fill_blank', cog: 'فهم', fact: facts[1] || concepts[0] || title },
      { difficulty: 'متوسط', type: 'explain', cog: 'تحليل', fact: facts[2] || `أهمية ${title} في الحياة العملية` },
      { difficulty: 'صعب', type: 'compare', cog: 'تقويم', fact: concepts[1] || title },
      { difficulty: 'صعب', type: 'problem', cog: 'تطبيق', fact: facts[3] || `تطبيق عملي على مهارات ${title}` },
    ];

    const toInsert: QuestionItem[] = [];
    specs.forEach((sp, idx) => {
      let prompt = '';
      let options: string[] | undefined;
      let correctAnswer = '';
      if (sp.type === 'true_false') {
        prompt = `ضع علامة (✓) أو (✗) حول درس "${title}": ${sp.fact.slice(0, 95)}`;
        options = ['صح', 'خطأ'];
        correctAnswer = 'صح';
      } else if (sp.type === 'mcq') {
        prompt = `اختر الإجابة الصحيحة: ما المفهوم الرئيسي المرتبط بدرس "${title}"؟`;
        options = [sp.fact, 'مفهوم غير مرتبط بالدرس', 'نتيجة ثانوية خارج الوحدة', 'جميع الخيارات خاطئة'];
        correctAnswer = sp.fact;
      } else if (sp.type === 'fill_blank') {
        prompt = `أكمل الفراغ التالي من درس "${title}": يرتبط مفهوم .................... بشكل مباشر بـ (${sp.fact.slice(0, 55)}).`;
        correctAnswer = concepts[0] || title;
      } else if (sp.type === 'explain') {
        prompt = `علل / فسّر في ضوء درس "${title}": ${sp.fact.slice(0, 85)}`;
        correctAnswer = sp.fact;
      } else if (sp.type === 'compare') {
        prompt = `قارن مع التعليل بين جانبين رئيسيين في درس "${title}" (${sp.fact}).`;
        correctAnswer = `مقارنة تحليلية بين عناصر ${title} وفق محتوى الدرس`;
      } else {
        prompt = `تطبيق وحل مشكلة من درس "${title}": كيف تطبق (${sp.fact.slice(0, 70)}) في موقف جديد؟`;
        correctAnswer = sp.fact;
      }

      const fp = normalizePromptFingerprint(prompt);
      if (existingPrints.has(fp)) return;
      existingPrints.add(fp);

      toInsert.push({
        id: `qb_gen_${Date.now()}_${idx}`,
        stage: cascade.stage || lesson?.stageName || prep?.stageName,
        semester: cascade.semester || lesson?.semesterName || prep?.semesterName,
        subject: subjectName,
        grade: gradeName,
        unit: unitName,
        lessonId: lesson?.id,
        lessonTitle: title,
        topic: title,
        type: sp.type,
        cognitiveLevel: sp.cog,
        difficulty: levelTab === 'comprehensive' ? sp.difficulty : levelTab,
        objectiveLink: objectives[idx % Math.max(1, objectives.length)],
        skillTag: concepts[idx % Math.max(1, concepts.length)] || subjectName,
        sourceLabel: lesson?.bookTitle || prep?.notes || `توليد تربوي لدرس ${title}`,
        reviewStatus: 'approved',
        prompt,
        options,
        correctAnswer,
        modelAnswerExplanation: `سؤال متوازن بمستوى (${levelTab === 'comprehensive' ? sp.difficulty : levelTab}) مرتبط بأهداف درس ${title}.`,
        fingerprint: fp,
        marks: sp.difficulty === 'صعب' ? 3 : 2,
        answerSpaceLines: sp.type === 'mcq' || sp.type === 'true_false' ? 1 : 3,
        createdAt: now,
        updatedAt: now,
      });
    });

    if (toInsert.length === 0) {
      notify('info', 'جميع أسئلة الحزمة المقترحة لهذا الدرس مضافة مسبقاً دون تكرار.');
      return;
    }

    await dbBulkPut('questionBanks', toInsert);
    await reloadAllData();
    notify('success', `تمت إضافة ${toInsert.length} أسئلة جديدة لبنك درس "${title}" بمستوى (${levelTab === 'comprehensive' ? 'شامل متوازن' : levelTab}).`);
  };

  const handleDuplicate = async (q: QuestionItem) => {
    const now = new Date().toISOString();
    const copyPrompt = `${q.prompt} (نسخة معدلة)`;
    await saveRecord('questionBanks', {
      ...q,
      id: `qb_${Date.now()}`,
      prompt: copyPrompt,
      fingerprint: normalizePromptFingerprint(copyPrompt),
      createdAt: now,
      updatedAt: now,
    });
    notify('success', 'تم تكرار السؤال.');
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as QuestionItem[];
      if (!Array.isArray(parsed)) throw new Error('Invalid');
      const existingPrints = new Set(questionBanks.map((q) => q.fingerprint || normalizePromptFingerprint(q.prompt)));
      const uniqueRows = parsed.filter((item) => {
        const fp = normalizePromptFingerprint(item.prompt || '');
        if (!fp || existingPrints.has(fp)) return false;
        existingPrints.add(fp);
        return true;
      });
      await dbBulkPut('questionBanks', uniqueRows);
      await reloadAllData();
      notify('success', `تم استيراد ${uniqueRows.length} سؤالاً جديداً (وتجاهل المكرر).`);
    } catch {
      notify('error', 'فشل استيراد الأسئلة. تأكد من أن الملف بصيغة JSON صالحة.');
    } finally {
      e.target.value = '';
    }
  };

  const handleBuildExamFromFiltered = async () => {
    if (filtered.length === 0) {
      notify('error', 'لا توجد أسئلة مطابقة لإنشاء اختبار.');
      return;
    }
    const chosen = filtered.slice(0, 20);
    const now = new Date().toISOString();
    const totalMarks = chosen.reduce((acc, q) => acc + q.marks, 0);
    const exam: ExamDocument = {
      id: `exam_${Date.now()}`,
      title: `اختبار من بنك الأسئلة (${chosen[0].subject})`,
      examType: 'unit',
      subject: chosen[0].subject,
      grade: chosen[0].grade,
      totalMarks,
      durationMinutes: 45,
      schoolName: settings.schoolName || 'المدرسة',
      teacherName: settings.teacherName || 'المعلم',
      schoolLogoDataUrl: settings.schoolLogoDataUrl,
      variantsCount: 1,
      variants: [{ label: 'نموذج أ', questionOrderIds: chosen.map((q) => q.id) }],
      questions: chosen,
      createdAt: now,
      updatedAt: now,
    };
    await saveRecord('exams', exam);
    notify('success', 'تم إنشاء الاختبار من الأسئلة المصفاة ونقلك لمركز الاختبارات.');
    setActiveScreen('exams');
  };

  const uniqueSubjects = Array.from(new Set(questionBanks.map((q) => q.subject).filter(Boolean)));
  const uniqueGrades = Array.from(new Set(questionBanks.map((q) => q.grade).filter(Boolean)));

  return (
    <div className="space-y-6">
      <div className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-heading text-xl font-bold">بنوك الأسئلة التخصصية لكل درس</h2>
            <p className="text-xs opacity-70 mt-1">
              مستويات البنك الأربعة (شامل متوازن، سهل، متوسط، صعب) مع ربط بالأهداف والمهارات ومنع التكرار والتدقيق العلمي.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => exportQuestionsToXlsx(filtered)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] text-xs cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Excel (XLSX)</span>
            </button>
            <button
              type="button"
              onClick={() =>
                exportRowsToCsvBom(
                  filtered.map((q) => ({
                    'السؤال': q.prompt,
                    'الإجابة': q.correctAnswer,
                    'المادة': q.subject,
                    'الصف': q.grade,
                    'الدرس': q.lessonTitle,
                    'الصعوبة': q.difficulty,
                    'الدرجة': q.marks,
                  })),
                  'بنك-الأسئلة.csv'
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] text-xs cursor-pointer"
            >
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={() => exportJsonDownload(filtered, 'بنك-الأسئلة.json')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] text-xs cursor-pointer"
            >
              <span>JSON</span>
            </button>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F4C5C] text-white text-xs cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>استيراد JSON</span>
              <input type="file" accept=".json" onChange={handleImportJson} className="hidden" />
            </label>
          </div>
        </div>

        {/* Cascading Selector for Lesson Bank */}
        <div className="pt-2 border-t border-[#CAD7D6]/60 dark:border-[#2D4850] space-y-3">
          <CascadingCurriculumSelector
            curricula={curricula}
            books={books}
            units={units}
            lessons={lessons}
            value={cascade}
            compact
            onChange={(next, lesson) => {
              setCascade(next);
              if (lesson) {
                setForm((prev) => ({
                  ...prev,
                  stage: lesson.stageName,
                  semester: lesson.semesterName,
                  subject: lesson.subjectName,
                  grade: lesson.gradeName,
                  unit: lesson.unitTitle,
                  lessonId: lesson.id,
                  lessonTitle: lesson.title,
                  topic: lesson.title,
                  sourceLabel: lesson.bookTitle || prev.sourceLabel,
                }));
              }
            }}
          />

          {/* 4 Bank Levels Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'comprehensive', label: `شامل (${levelCounts.all})` },
                  { id: 'سهل', label: `سهل (${levelCounts.easy})` },
                  { id: 'متوسط', label: `متوسط (${levelCounts.medium})` },
                  { id: 'صعب', label: `صعب (${levelCounts.hard})` },
                ] as { id: BankLevelTab; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setLevelTab(tab.id);
                    if (tab.id !== 'comprehensive') {
                      setForm((prev) => ({ ...prev, difficulty: tab.id as QuestionItem['difficulty'] }));
                    }
                  }}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    levelTab === tab.id
                      ? 'bg-[#0F4C5C] text-white'
                      : 'bg-[#EEF3F2] dark:bg-[#1A2F35] hover:bg-[#DDE8E6]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleGenerateBalancedPackage}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#B87F1B] text-white text-xs font-bold cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>توليد حزمة أسئلة للدرس المحدد</span>
            </button>
          </div>
        </div>
      </div>

      {/* Add / Edit Question Form */}
      <form
        onSubmit={handleSaveQuestion}
        className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-4"
      >
        <h3 className="font-heading text-base font-bold">{form.id ? 'تعديل سؤال' : 'إضافة سؤال جديد إلى البنك'}</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-3 text-sm">
          <input
            type="text"
            value={form.subject ?? ''}
            onChange={(e) => setForm((p) => ({ ...p, subject: e.target.value }))}
            placeholder="المادة"
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
          />
          <input
            type="text"
            value={form.grade ?? ''}
            onChange={(e) => setForm((p) => ({ ...p, grade: e.target.value }))}
            placeholder="الصف"
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
          />
          <input
            type="text"
            value={form.unit ?? ''}
            onChange={(e) => setForm((p) => ({ ...p, unit: e.target.value }))}
            placeholder="الوحدة"
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
          />
          <input
            type="text"
            value={form.lessonTitle ?? ''}
            onChange={(e) => setForm((p) => ({ ...p, lessonTitle: e.target.value }))}
            placeholder="الدرس"
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
          />
          <select
            value={form.type}
            onChange={(e) => setForm((p) => ({ ...p, type: e.target.value as QuestionType }))}
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
          >
            {TYPES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
          <select
            value={form.cognitiveLevel}
            onChange={(e) =>
              setForm((p) => ({ ...p, cognitiveLevel: e.target.value as QuestionItem['cognitiveLevel'] }))
            }
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
          >
            {['تذكر', 'فهم', 'تطبيق', 'تحليل', 'تركيب', 'تقويم'].map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
          <select
            value={form.difficulty}
            onChange={(e) =>
              setForm((p) => ({ ...p, difficulty: e.target.value as QuestionItem['difficulty'] }))
            }
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
          >
            <option value="سهل">سهل</option>
            <option value="متوسط">متوسط</option>
            <option value="صعب">صعب</option>
          </select>
          <input
            type="number"
            min={1}
            value={form.marks ?? 2}
            onChange={(e) => setForm((p) => ({ ...p, marks: Number(e.target.value) }))}
            placeholder="الدرجة"
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 font-mono-num"
          />
          <input
            type="text"
            value={form.objectiveLink ?? ''}
            onChange={(e) => setForm((p) => ({ ...p, objectiveLink: e.target.value }))}
            placeholder="الهدف السلوكي المرتبط"
            className="sm:col-span-2 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
          />
          <input
            type="text"
            value={form.skillTag ?? ''}
            onChange={(e) => setForm((p) => ({ ...p, skillTag: e.target.value }))}
            placeholder="المهارة المستهدفة"
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
          />
          <input
            type="text"
            value={form.sourceLabel ?? ''}
            onChange={(e) => setForm((p) => ({ ...p, sourceLabel: e.target.value }))}
            list="qb-books-sources"
            placeholder="المصدر المرجعي"
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
          />
          <datalist id="qb-books-sources">
            {books.map((b) => (
              <option key={b.id} value={b.title} />
            ))}
            <option value="إدخال يدوي من المعلم" />
          </datalist>
        </div>

        <textarea
          rows={2}
          required
          value={form.prompt ?? ''}
          onChange={(e) => setForm((p) => ({ ...p, prompt: e.target.value }))}
          placeholder="نص السؤال *"
          className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
        />

        {form.type === 'mcq' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {[0, 1, 2, 3].map((idx) => (
              <input
                key={idx}
                type="text"
                value={form.options?.[idx] ?? ''}
                onChange={(e) => {
                  const nextOpts = [...(form.options ?? ['', '', '', ''])];
                  nextOpts[idx] = e.target.value;
                  setForm((p) => ({ ...p, options: nextOpts }));
                }}
                placeholder={`الخيار ${idx + 1}`}
                className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-1.5 text-xs"
              />
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            required
            value={form.correctAnswer ?? ''}
            onChange={(e) => setForm((p) => ({ ...p, correctAnswer: e.target.value }))}
            placeholder="الإجابة النموذجية *"
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
          />
          <input
            type="text"
            value={form.modelAnswerExplanation ?? ''}
            onChange={(e) => setForm((p) => ({ ...p, modelAnswerExplanation: e.target.value }))}
            placeholder="التوضيح أو التفسير العلمي للإجابة (اختياري)"
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
          />
        </div>

        <button
          type="submit"
          className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#0F4C5C] text-white text-sm font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{form.id ? 'تحديث السؤال' : 'إضافة السؤال للبنك'}</span>
        </button>
      </form>

      {/* Filter Bar & Question List */}
      <section className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-heading text-base font-bold">الأسئلة المحفوظة ({filtered.length})</h3>
          <button
            type="button"
            onClick={handleBuildExamFromFiltered}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1E7E5F] text-white text-xs font-semibold cursor-pointer"
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            <span>إنشاء اختبار من النتائج المصفاة</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-2 text-xs">
          <div className="relative sm:col-span-2">
            <Search className="w-3.5 h-3.5 absolute right-2.5 top-2.5 opacity-50" />
            <input
              type="text"
              value={filters.query}
              onChange={(e) => setFilters((p) => ({ ...p, query: e.target.value }))}
              placeholder="بحث في نص السؤال أو الدرس..."
              className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] pr-8 pl-2 py-2"
            />
          </div>
          <select
            value={filters.subject}
            onChange={(e) => setFilters((p) => ({ ...p, subject: e.target.value }))}
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-2 py-2"
          >
            <option value="">كل المواد</option>
            {uniqueSubjects.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <select
            value={filters.grade}
            onChange={(e) => setFilters((p) => ({ ...p, grade: e.target.value }))}
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-2 py-2"
          >
            <option value="">كل الصفوف</option>
            {uniqueGrades.map((g) => (
              <option key={g} value={g}>{g}</option>
            ))}
          </select>
          <select
            value={filters.type}
            onChange={(e) => setFilters((p) => ({ ...p, type: e.target.value }))}
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-2 py-2"
          >
            <option value="">كل الأنواع</option>
            {TYPES.map((t) => (
              <option key={t.id} value={t.id}>{t.label}</option>
            ))}
          </select>
        </div>

        {filtered.length === 0 ? (
          <p className="text-sm text-center py-8 opacity-65">لا توجد أسئلة مطابقة للتصفية الحالية.</p>
        ) : (
          <div className="divide-y divide-[#CAD7D6]/60 dark:divide-[#2D4850]">
            {filtered.map((q) => {
              const consistencyWarning = checkScientificConsistency(q);
              return (
                <div key={q.id} className="py-3 flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2">
                      <p className="font-semibold text-sm">{q.prompt}</p>
                      {consistencyWarning ? (
                        <span title={consistencyWarning} className="text-amber-600 shrink-0">
                          <AlertTriangle className="w-4 h-4" />
                        </span>
                      ) : (
                        <span title="متسق علمياً" className="text-[#1E7E5F] shrink-0">
                          <CheckCircle2 className="w-4 h-4" />
                        </span>
                      )}
                    </div>
                    <p className="text-xs opacity-70">
                      {q.subject} · {q.grade} {q.lessonTitle ? `· ${q.lessonTitle}` : ''} · {QUESTION_TYPE_LABELS[q.type]} · {q.difficulty} · {q.cognitiveLevel} ·{' '}
                      <span className="font-semibold text-[#1E7E5F]">الإجابة: {q.correctAnswer}</span>
                    </p>
                    {(q.objectiveLink || q.skillTag) && (
                      <p className="text-[11px] opacity-65">
                        {q.objectiveLink ? `الهدف: ${q.objectiveLink}` : ''} {q.skillTag ? `| المهارة: ${q.skillTag}` : ''}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setForm(q)}
                      className="p-1.5 rounded hover:bg-[#EEF3F2] dark:hover:bg-[#1A2F35] cursor-pointer"
                      title="تعديل"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicate(q)}
                      className="p-1.5 rounded hover:bg-[#EEF3F2] dark:hover:bg-[#1A2F35] cursor-pointer"
                      title="تكرار"
                    >
                      <CopyPlus className="w-3.5 h-3.5" />
                    </button>
                    {confirmDeleteId === q.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            deleteRecord('questionBanks', q.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2 py-1 rounded bg-red-600 text-white text-[11px] cursor-pointer"
                        >
                          تأكيد الحذف
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1 rounded border text-[11px] cursor-pointer"
                        >
                          إلغاء
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(q.id)}
                        className="p-1.5 rounded text-red-600 cursor-pointer"
                        title="حذف مؤكد"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
