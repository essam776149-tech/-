import React, { useMemo, useState } from 'react';
import { ClipboardCheck, Plus, Printer, FileDown, KeyRound, Trash2, Sparkles } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { ExamDocument, ExamVariant, QuestionItem, QuestionType } from '../types';
import {
  exportExamToDocx,
  resolveVariantQuestions,
  triggerPrintDocument,
} from '../utils/exportUtils';
import { QUESTION_TYPE_LABELS } from './WorksheetsScreen';

const EXAM_TYPE_LABELS: Record<ExamDocument['examType'], string> = {
  quiz: 'اختبار قصير',
  unit: 'اختبار وحدة',
  semester: 'اختبار فصل دراسي',
  comprehensive: 'اختبار شامل',
};

const VARIANT_ARABIC_NAMES = ['نموذج أ', 'نموذج ب', 'نموذج ج', 'نموذج د'];

function buildExamVariants(questions: QuestionItem[], count: number): ExamVariant[] {
  const safeCount = Math.max(1, Math.min(4, count));
  const ids = questions.map((q) => q.id);
  const variants: ExamVariant[] = [];
  for (let v = 0; v < safeCount; v++) {
    let orderedIds = [...ids];
    if (v > 0 && orderedIds.length > 1) {
      // Deterministic permutation for each variant (rotation + even/odd weave)
      const shift = (v * 2 + 1) % orderedIds.length;
      const rotated = [...orderedIds.slice(shift), ...orderedIds.slice(0, shift)];
      if (v % 2 === 0) rotated.reverse();
      orderedIds = rotated;
    }
    variants.push({
      label: VARIANT_ARABIC_NAMES[v] || `نموذج ${v + 1}`,
      questionOrderIds: orderedIds,
    });
  }
  return variants;
}

export const ExamsScreen: React.FC = () => {
  const {
    exams,
    lessonPreps,
    questionBanks,
    settings,
    saveVersionedRecord,
    deleteRecord,
    setActiveScreen,
    notify,
  } = useApp();

  const [title, setTitle] = useState('');
  const [examType, setExamType] = useState<ExamDocument['examType']>('quiz');
  const [subject, setSubject] = useState(settings.primarySubject);
  const [grade, setGrade] = useState(settings.gradeName);
  const [difficultyLevel, setDifficultyLevel] = useState<'شامل' | 'سهل' | 'متوسط' | 'صعب'>('شامل');
  const [desiredCount, setDesiredCount] = useState(6);
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [variantsCount, setVariantsCount] = useState(1);
  const [allowedTypes, setAllowedTypes] = useState<QuestionType[]>([
    'mcq',
    'true_false',
    'fill_blank',
    'explain',
    'problem',
  ]);
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<string[]>([]);
  const [activeExamId, setActiveExamId] = useState<string | null>(exams[0]?.id ?? null);
  const [activeVariantLabel, setActiveVariantLabel] = useState<string>('نموذج أ');
  const [showKey, setShowKey] = useState(false);

  const activeExam = exams.find((e) => e.id === activeExamId) ?? exams[0] ?? null;

  const filteredBank = useMemo(() => {
    return questionBanks.filter((q) => {
      if (subject.trim() && q.subject && q.subject !== subject.trim()) return false;
      if (grade.trim() && q.grade && q.grade !== grade.trim()) return false;
      if (difficultyLevel !== 'شامل' && q.difficulty !== difficultyLevel) return false;
      if (allowedTypes.length > 0 && !allowedTypes.includes(q.type)) return false;
      return true;
    });
  }, [questionBanks, subject, grade, difficultyLevel, allowedTypes]);

  const toggleType = (t: QuestionType) => {
    setAllowedTypes((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
  };

  const toggleBankQuestion = (id: string) => {
    setSelectedQuestionIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleAutoSelectFromBank = () => {
    const pool = filteredBank.length > 0 ? filteredBank : questionBanks;
    if (pool.length === 0) {
      notify('error', 'بنك الأسئلة فارغ حالياً. أضف أو ولّد أسئلة من مركز بنك الأسئلة أولاً.');
      return;
    }

    let picked: QuestionItem[] = [];
    if (difficultyLevel === 'شامل') {
      const easy = pool.filter((q) => q.difficulty === 'سهل');
      const med = pool.filter((q) => q.difficulty === 'متوسط');
      const hard = pool.filter((q) => q.difficulty === 'صعب');
      const nEasy = Math.max(1, Math.round(desiredCount * 0.3));
      const nMed = Math.max(1, Math.round(desiredCount * 0.5));
      const nHard = Math.max(1, desiredCount - nEasy - nMed);
      picked = [
        ...easy.slice(0, nEasy),
        ...med.slice(0, nMed),
        ...hard.slice(0, nHard),
      ];
      for (const q of pool) {
        if (picked.length >= desiredCount) break;
        if (!picked.some((p) => p.id === q.id)) picked.push(q);
      }
    } else {
      picked = pool.slice(0, desiredCount);
    }

    setSelectedQuestionIds(picked.slice(0, desiredCount).map((q) => q.id));
    notify('success', `تم اختيار ${Math.min(picked.length, desiredCount)} أسئلة متوازنة تلقائياً من بنك الأسئلة.`);
  };

  const handleBuildExam = async (e: React.FormEvent) => {
    e.preventDefault();
    let chosenQuestions: QuestionItem[] = questionBanks.filter((q) =>
      selectedQuestionIds.includes(q.id)
    );

    if (chosenQuestions.length === 0 && filteredBank.length > 0) {
      chosenQuestions = filteredBank.slice(0, desiredCount);
    }

    if (chosenQuestions.length === 0) {
      const prep = lessonPreps.find((p) => !subject || p.subject === subject) ?? lessonPreps[0];
      const now = new Date().toISOString();
      chosenQuestions = [
        {
          id: `eq_${Date.now()}_1`,
          subject: subject || prep?.subject || 'المادة',
          grade: grade || prep?.grade || 'الصف',
          unit: prep?.unit || 'الوحدة',
          lessonTitle: prep?.lessonTitle || 'الدرس',
          topic: prep?.lessonTitle || 'الموضوع',
          type: 'mcq',
          cognitiveLevel: 'تذكر',
          difficulty: 'سهل',
          sourceLabel: prep?.lessonTitle || 'تحضير المعلم',
          reviewStatus: 'approved',
          prompt: `السؤال الأول (${prep?.lessonTitle || 'المادة'}): اختر الإجابة الصحيحة...`,
          options: ['الخيار أ', 'الخيار ب', 'الخيار ج', 'الخيار د'],
          correctAnswer: 'الخيار أ',
          marks: 5,
          answerSpaceLines: 1,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: `eq_${Date.now()}_2`,
          subject: subject || prep?.subject || 'المادة',
          grade: grade || prep?.grade || 'الصف',
          unit: prep?.unit || 'الوحدة',
          lessonTitle: prep?.lessonTitle || 'الدرس',
          topic: prep?.lessonTitle || 'الموضوع',
          type: 'essay',
          cognitiveLevel: 'فهم',
          difficulty: 'متوسط',
          sourceLabel: prep?.lessonTitle || 'تحضير المعلم',
          reviewStatus: 'approved',
          prompt: `السؤال الثاني: اشرح المفاهيم الرئيسة في ${prep?.lessonTitle || 'الوحدة'}.`,
          correctAnswer: prep?.lessonContent || 'الإجابة النموذجية حسب محتوى الكتاب.',
          marks: 5,
          answerSpaceLines: 3,
          createdAt: now,
          updatedAt: now,
        },
      ];
    }

    const totalMarks = chosenQuestions.reduce((acc, q) => acc + (q.marks || 1), 0);
    const variants = buildExamVariants(chosenQuestions, variantsCount);
    const now = new Date().toISOString();
    const doc: ExamDocument = {
      id: `exam_${Date.now()}`,
      title: title.trim() || `${EXAM_TYPE_LABELS[examType]} - ${subject || 'المادة'}`,
      examType,
      subject: subject || chosenQuestions[0]?.subject || 'المادة',
      grade: grade || chosenQuestions[0]?.grade || 'الصف',
      totalMarks,
      durationMinutes,
      schoolName: settings.schoolName || 'المدرسة',
      teacherName: settings.teacherName || 'المعلم',
      schoolLogoDataUrl: settings.schoolLogoDataUrl,
      variantsCount: variants.length,
      variants,
      questions: chosenQuestions,
      createdAt: now,
      updatedAt: now,
    };

    await saveVersionedRecord('exams', doc, `إنشاء اختبار (${variants.length} نماذج)`);
    setActiveExamId(doc.id);
    setActiveVariantLabel(variants[0]?.label || 'نموذج أ');
    setTitle('');
    notify('success', `تم إنشاء "${doc.title}" بعدد ${variants.length} نماذج ومجموع ${doc.totalMarks} درجة.`);
  };

  const examVariants = activeExam?.variants && activeExam.variants.length > 0
    ? activeExam.variants
    : activeExam
      ? buildExamVariants(activeExam.questions, activeExam.variantsCount || 1)
      : [];

  const chosenVariantLabel =
    examVariants.find((v) => v.label === activeVariantLabel)?.label || examVariants[0]?.label;
  const displayedQuestions = activeExam
    ? resolveVariantQuestions({ ...activeExam, variants: examVariants }, chosenVariantLabel)
    : [];

  return (
    <div className="space-y-6">
      <section className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-4 no-print">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-heading text-xl font-bold">مركز الاختبارات</h2>
            <p className="text-xs opacity-70 mt-1">
              إنشاء الاختبارات من بنك الأسئلة باختيار المستوى (شامل، سهل، متوسط، صعب)، النوع، العدد، وتوليد نماذج متعددة (أ/ب/ج/د) مع مفتاح إجابة منفصل لكل نموذج.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveScreen('answer-keys')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] text-xs cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>نماذج الإجابة</span>
          </button>
        </div>

        <form onSubmit={handleBuildExam} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="عنوان الاختبار"
              className="lg:col-span-2 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
            />
            <select
              value={examType}
              onChange={(e) => setExamType(e.target.value as ExamDocument['examType'])}
              className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
            >
              {(Object.keys(EXAM_TYPE_LABELS) as ExamDocument['examType'][]).map((k) => (
                <option key={k} value={k}>
                  {EXAM_TYPE_LABELS[k]}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="المادة"
              className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
            />
            <input
              type="text"
              value={grade}
              onChange={(e) => setGrade(e.target.value)}
              placeholder="الصف"
              className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
            />
            <select
              value={difficultyLevel}
              onChange={(e) => setDifficultyLevel(e.target.value as typeof difficultyLevel)}
              className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
            >
              <option value="شامل">مستوى شامل (متوازن)</option>
              <option value="سهل">سهل فقط</option>
              <option value="متوسط">متوسط فقط</option>
              <option value="صعب">صعب فقط</option>
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <label className="flex items-center justify-between gap-2 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] px-3 py-2">
              <span>عدد الأسئلة المطلوب:</span>
              <input
                type="number"
                min={1}
                max={40}
                value={desiredCount}
                onChange={(e) => setDesiredCount(Math.max(1, Number(e.target.value)))}
                className="w-20 rounded border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-2 py-1 font-mono-num"
              />
            </label>
            <label className="flex items-center justify-between gap-2 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] px-3 py-2">
              <span>الزمن (بالدقائق):</span>
              <input
                type="number"
                min={5}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Math.max(5, Number(e.target.value)))}
                className="w-20 rounded border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-2 py-1 font-mono-num"
              />
            </label>
            <label className="flex items-center justify-between gap-2 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] px-3 py-2">
              <span>عدد النماذج (أ/ب/ج/د):</span>
              <input
                type="number"
                min={1}
                max={4}
                value={variantsCount}
                onChange={(e) => setVariantsCount(Math.max(1, Math.min(4, Number(e.target.value))))}
                className="w-20 rounded border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-2 py-1 font-mono-num"
              />
            </label>
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-bold opacity-75">أنواع الأسئلة المشمولة:</p>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(QUESTION_TYPE_LABELS) as QuestionType[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => toggleType(t)}
                  className={`px-2.5 py-1 rounded text-[11px] cursor-pointer ${
                    allowedTypes.includes(t)
                      ? 'bg-[#0F4C5C] text-white'
                      : 'border border-[#CAD7D6] dark:border-[#2D4850]'
                  }`}
                >
                  {QUESTION_TYPE_LABELS[t]}
                </button>
              ))}
            </div>
          </div>

          {questionBanks.length > 0 && (
            <div className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] p-3 max-h-44 overflow-y-auto space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold">
                  الأسئلة المطابقة في البنك ({filteredBank.length}) · المحدد ({selectedQuestionIds.length}):
                </p>
                <button
                  type="button"
                  onClick={handleAutoSelectFromBank}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#B87F1B] text-white text-[11px] font-bold cursor-pointer"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>انتقاء متوازن تلقائياً</span>
                </button>
              </div>
              {(filteredBank.length > 0 ? filteredBank : questionBanks).map((q) => (
                <label key={q.id} className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedQuestionIds.includes(q.id)}
                    onChange={() => toggleBankQuestion(q.id)}
                    className="accent-[#0F4C5C]"
                  />
                  <span className="truncate">{q.prompt}</span>
                  <span className="opacity-60 font-mono-num shrink-0">
                    ({q.difficulty} · {q.cognitiveLevel} · {q.marks} د)
                  </span>
                </label>
              ))}
            </div>
          )}

          <button
            type="submit"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F4C5C] text-white text-sm font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إنشاء الاختبار والنماذج ومفتاح الإجابة</span>
          </button>
        </form>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-4 space-y-2 no-print">
          <h3 className="font-heading font-bold text-sm mb-2">الاختبارات ({exams.length})</h3>
          {exams.length === 0 ? (
            <div className="py-8 text-center opacity-60 text-xs">
              <ClipboardCheck className="w-7 h-7 mx-auto mb-2" />
              لا توجد اختبارات بعد.
            </div>
          ) : (
            exams.map((ex) => (
              <div key={ex.id} className="flex items-center justify-between gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setActiveExamId(ex.id);
                    setActiveVariantLabel(ex.variants?.[0]?.label || 'نموذج أ');
                  }}
                  className={`flex-1 text-right p-2 rounded text-xs cursor-pointer truncate ${
                    activeExam?.id === ex.id ? 'bg-[#EEF3F2] dark:bg-[#1A2F35] font-bold' : ''
                  }`}
                >
                  {ex.title} ({ex.totalMarks} درجة)
                </button>
                <button type="button" onClick={() => deleteRecord('exams', ex.id)} className="p-1 text-red-600 cursor-pointer">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>

        <div className="lg:col-span-8 print-only-container space-y-4">
          {activeExam && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-3 no-print">
                <div className="flex flex-wrap items-center gap-2">
                  {examVariants.map((v) => (
                    <button
                      key={v.label}
                      type="button"
                      onClick={() => setActiveVariantLabel(v.label)}
                      className={`px-3 py-1 rounded text-xs font-semibold cursor-pointer ${
                        chosenVariantLabel === v.label
                          ? 'bg-[#0F4C5C] text-white'
                          : 'border border-[#CAD7D6] dark:border-[#2D4850]'
                      }`}
                    >
                      {v.label}
                    </button>
                  ))}
                  <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer mr-2">
                    <input type="checkbox" checked={showKey} onChange={(e) => setShowKey(e.target.checked)} className="accent-[#0F4C5C]" />
                    <span>مفتاح الإجابة</span>
                  </label>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => exportExamToDocx(activeExam, showKey, chosenVariantLabel)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] text-xs cursor-pointer"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    <span>تصدير Word ({chosenVariantLabel})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerPrintDocument('A4', settings.printBwMode)}
                    className="inline-flex items-center gap-1 px-4 py-1.5 rounded-lg bg-[#0F4C5C] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>طباعة / PDF</span>
                  </button>
                </div>
              </div>

              <div className="bg-white text-[#122328] rounded-xl border border-[#CAD7D6] p-8 space-y-5">
                <div className="border-b-2 border-[#0F4C5C] pb-3 flex items-center justify-between text-xs">
                  <div className="space-y-0.5">
                    <p className="font-bold text-sm text-[#0F4C5C]">{activeExam.schoolName}</p>
                    <p>المادة: {activeExam.subject} · الصف: {activeExam.grade}</p>
                  </div>
                  <div className="text-center">
                    <h3 className="font-heading text-lg font-extrabold">
                      {activeExam.title} {chosenVariantLabel ? `(${chosenVariantLabel})` : ''}
                    </h3>
                    <p className="font-semibold">
                      {showKey
                        ? `مفتاح الإجابة — ${chosenVariantLabel || ''}`
                        : `الزمن: ${activeExam.durationMinutes} دقيقة · الدرجة الكلية: ${activeExam.totalMarks}`}
                    </p>
                  </div>
                  <div className="text-left flex items-center gap-2">
                    <div>
                      <p>النماذج: <span className="font-mono-num">{activeExam.variantsCount}</span></p>
                      <p>المعلم: {activeExam.teacherName}</p>
                    </div>
                    {activeExam.schoolLogoDataUrl && (
                      <img src={activeExam.schoolLogoDataUrl} alt="الشعار" className="w-10 h-10 object-contain" />
                    )}
                  </div>
                </div>

                <div className="text-xs bg-[#EEF3F2] p-2.5 rounded flex flex-wrap gap-3">
                  <span className="font-bold">توزيع المستويات المعرفية:</span>
                  {['تذكر', 'فهم', 'تطبيق', 'تحليل', 'تركيب', 'تقويم'].map((lvl) => {
                    const cnt = displayedQuestions.filter((q) => q.cognitiveLevel === lvl).length;
                    return cnt > 0 ? <span key={lvl}>{lvl}: <strong className="font-mono-num">{cnt}</strong></span> : null;
                  })}
                </div>

                <div className="space-y-4">
                  {displayedQuestions.map((q, idx) => (
                    <div key={q.id} className="border-b border-[#CAD7D6]/60 pb-3 print-avoid-break space-y-1.5">
                      <div className="flex items-start justify-between gap-2 text-sm font-semibold">
                        <span>س{idx + 1}: {q.prompt}</span>
                        <span className="font-mono-num text-xs shrink-0">[{q.marks} درجة]</span>
                      </div>
                      {q.options && q.options.length > 0 && (
                        <div className="grid grid-cols-2 gap-2 pr-4 text-xs">
                          {q.options.map((opt, i) => (
                            <span key={i}>{String.fromCharCode(1571 + i)}) {opt}</span>
                          ))}
                        </div>
                      )}
                      {showKey ? (
                        <div className="pr-4 space-y-0.5">
                          <p className="text-xs text-[#1E7E5F] font-bold">الإجابة: {q.correctAnswer}</p>
                          {q.modelAnswerExplanation && (
                            <p className="text-[11px] opacity-75">التعليل: {q.modelAnswerExplanation}</p>
                          )}
                        </div>
                      ) : (
                        <div className="pr-4 pt-2 border-b border-dotted border-[#122328]/35 h-6" />
                      )}
                    </div>
                  ))}
                </div>

                <div className="pt-3 border-t border-[#CAD7D6] flex items-center justify-between text-[11px] opacity-70">
                  <span>برنامج تحضير الدروس الذهبي — {chosenVariantLabel || 'الاختبار'}</span>
                  <span>تصميم وتطوير بواسطة عصام جمال الدين</span>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
