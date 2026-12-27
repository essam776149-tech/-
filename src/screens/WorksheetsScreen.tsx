import React, { useEffect, useState } from 'react';
import { FileSpreadsheet, Plus, Printer, FileDown, KeyRound, Trash2, Archive } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { CurriculumLesson, LessonPrep, QuestionItem, QuestionType, Worksheet } from '../types';
import { exportWorksheetToDocx, triggerPrintDocument } from '../utils/exportUtils';

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  mcq: 'اختيار من متعدد',
  true_false: 'صح وخطأ',
  fill_blank: 'أكمل الفراغ',
  matching: 'توصيل / مزاوجة',
  explain: 'علل / فسّر',
  compare: 'قارن',
  list: 'عدّد / اذكر',
  interpret: 'فسّر / استنتج',
  order: 'رتّب',
  essay: 'سؤال مقالي',
  problem: 'مسألة تطبيقية',
  comprehension: 'فهم وتحليل',
};

export function generateQuestionsFromLessonOrPrep(
  prep: LessonPrep | undefined,
  lesson: CurriculumLesson | undefined,
  count: number,
  types: QuestionType[]
): QuestionItem[] {
  const activeTypes =
    types.length > 0 ? types : (['mcq', 'true_false', 'fill_blank', 'explain'] as QuestionType[]);
  const title = prep?.lessonTitle || lesson?.title || 'الدرس';
  const subject = prep?.subject || lesson?.subjectName || 'المادة';
  const grade = prep?.grade || lesson?.gradeName || 'الصف';
  const unit = prep?.unit || lesson?.unitTitle || 'الوحدة';

  const rawText = prep?.lessonContent || lesson?.content || '';
  const baseSentences = rawText
    .split(/\n+|(?<=[.!؟])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 8);

  const objectives =
    prep?.behavioralObjectives.map((o) => o.text).filter(Boolean) ??
    lesson?.objectives ??
    [];
  const concepts =
    prep?.keyConcepts?.split(/[،,\n]/).map((s) => s.trim()).filter(Boolean) ??
    lesson?.concepts ??
    [];
  const now = new Date().toISOString();

  const out: QuestionItem[] = [];
  for (let i = 0; i < count; i++) {
    const qType = activeTypes[i % activeTypes.length];
    const sourceFact =
      baseSentences[i % Math.max(1, baseSentences.length)] ||
      concepts[i % Math.max(1, concepts.length)] ||
      objectives[i % Math.max(1, objectives.length)] ||
      `المفهوم الأساسي رقم ${i + 1} في درس ${title}`;

    let prompt = '';
    let options: string[] | undefined;
    let correctAnswer = '';
    let answerSpaceLines = 2;

    if (qType === 'mcq') {
      prompt = `اختر الإجابة الصحيحة حول (${title}): أي العبارات الآتية أدق علمياً بشأن "${sourceFact.slice(0, 68)}"؟`;
      options = ['العبارة المطابقة لمفهوم الدرس', 'خيار بديل غير دقيق', 'معلومة من درس آخر', 'لا شيء مما سبق'];
      correctAnswer = 'العبارة المطابقة لمفهوم الدرس';
      answerSpaceLines = 1;
    } else if (qType === 'true_false') {
      prompt = `ضع علامة (✓) أمام العبارة الصحيحة وعلامة (✗) أمام الخاطئة: ${sourceFact.slice(0, 100)}`;
      options = ['صح', 'خطأ'];
      correctAnswer = 'صح';
      answerSpaceLines = 1;
    } else if (qType === 'fill_blank') {
      prompt = `أكمل الفراغ بما يناسب من درس "${title}": يعد .................... عنصراً رئيسياً عند دراسة (${sourceFact.slice(0, 60)}).`;
      correctAnswer = concepts[0] || title;
      answerSpaceLines = 1;
    } else if (qType === 'matching') {
      prompt = `صِل المفاهيم في العمود (أ) بما يناسبها في العمود (ب) حول درس "${title}":`;
      const c1 = concepts[0] || 'المفهوم الأساسي';
      const c2 = concepts[1] || 'التطبيق العملي';
      options = [`(أ) ${c1}  <--->  تعريفه في الدرس`, `(ب) ${c2}  <--->  أثره أو مثاله`];
      correctAnswer = `${c1}: تعريفه في الدرس | ${c2}: أثره أو مثاله`;
      answerSpaceLines = 2;
    } else if (qType === 'list') {
      prompt = `عدّد (اذكر) أهم العناصر أو الخطوات المرتبطة بـ "${sourceFact.slice(0, 75)}" في درس "${title}":`;
      correctAnswer = concepts.length > 0 ? concepts.join('، ') : sourceFact;
      answerSpaceLines = 3;
    } else if (qType === 'interpret') {
      prompt = `فسّر واستنتج العلاقة أو الدلالة التربوية للعبارة الآتية من درس "${title}": "${sourceFact.slice(0, 90)}"`;
      correctAnswer = sourceFact;
      answerSpaceLines = 3;
    } else if (qType === 'order') {
      prompt = `رتّب الخطوات التالية ترتيباً منطقياً وفق تسلسل درس "${title}":`;
      options = ['التمهيد وفهم المفهوم', 'التحليل والاستنتاج', 'التطبيق وحل التدريبات'];
      correctAnswer = '1. التمهيد وفهم المفهوم ← 2. التحليل والاستنتاج ← 3. التطبيق وحل التدريبات';
      answerSpaceLines = 2;
    } else if (qType === 'explain') {
      prompt = `علل علمياً في ضوء درس "${title}": ${sourceFact.slice(0, 90)}`;
      correctAnswer = sourceFact;
      answerSpaceLines = 3;
    } else if (qType === 'compare') {
      prompt = `قارن بين مفهومين أساسيين وردا في درس "${title}" من حيث التعريف والوظيفة.`;
      correctAnswer = `مقارنة مستندة إلى مفاهيم درس ${title}`;
      answerSpaceLines = 4;
    } else if (qType === 'problem') {
      prompt = `مسألة تطبيقية على درس "${title}": طبّق القاعدة الواردة في (${sourceFact.slice(0, 75)}) على مثال عملي.`;
      correctAnswer = sourceFact;
      answerSpaceLines = 4;
    } else if (qType === 'comprehension') {
      prompt = `فهم وتحليل: اقرأ النص التالي من درس "${title}" ثم لخّص فكرته الرئيسة: "${sourceFact.slice(0, 110)}"`;
      correctAnswer = sourceFact;
      answerSpaceLines = 3;
    } else {
      prompt = `سؤال مقالي: اشرح بأسلوبك ما تعلمته حول "${sourceFact.slice(0, 90)}" في درس "${title}".`;
      correctAnswer = sourceFact;
      answerSpaceLines = 4;
    }

    out.push({
      id: `wq_${Date.now()}_${i}`,
      stage: prep?.stageName || lesson?.stageName,
      semester: prep?.semesterName || lesson?.semesterName,
      subject,
      grade,
      unit,
      lessonId: lesson?.id || prep?.sourceLessonId,
      lessonTitle: title,
      topic: title,
      type: qType,
      cognitiveLevel: i % 3 === 0 ? 'تذكر' : i % 3 === 1 ? 'فهم' : 'تطبيق',
      difficulty: i % 3 === 0 ? 'سهل' : i % 3 === 1 ? 'متوسط' : 'صعب',
      objectiveLink: objectives[i % Math.max(1, objectives.length)] || undefined,
      skillTag: concepts[i % Math.max(1, concepts.length)] || undefined,
      sourceLabel: prep?.notes || lesson?.bookTitle || `درس ${title}`,
      reviewStatus: 'pending',
      prompt,
      options,
      correctAnswer,
      modelAnswerExplanation: `مرتبط بأهداف ومحتوى درس ${title}`,
      marks: 2,
      answerSpaceLines,
      createdAt: now,
      updatedAt: now,
    });
  }

  return out;
}

export const WorksheetsScreen: React.FC = () => {
  const {
    lessonPreps,
    lessons,
    activePrepId,
    activeLessonContext,
    worksheets,
    settings,
    saveVersionedRecord,
    saveRecord,
    deleteRecord,
    setActiveScreen,
    notify,
  } = useApp();

  const [sourceMode, setSourceMode] = useState<'prep' | 'lesson'>(
    activeLessonContext?.prepId || lessonPreps.length > 0 ? 'prep' : 'lesson'
  );
  const [selectedPrepId, setSelectedPrepId] = useState(
    activeLessonContext?.prepId || activePrepId || lessonPreps[0]?.id || ''
  );
  const [selectedLessonId, setSelectedLessonId] = useState(
    activeLessonContext?.lessonId || lessons[0]?.id || ''
  );
  const [stage, setStage] = useState(activeLessonContext?.stage || settings.stageName);
  const [grade, setGrade] = useState(activeLessonContext?.grade || settings.gradeName);
  const [questionCount, setQuestionCount] = useState(5);
  const [selectedTypes, setSelectedTypes] = useState<QuestionType[]>([
    'mcq',
    'true_false',
    'fill_blank',
    'matching',
    'explain',
  ]);
  const [activeWorksheetId, setActiveWorksheetId] = useState<string | null>(worksheets[0]?.id ?? null);
  const [showAnswerPreview, setShowAnswerPreview] = useState(false);

  useEffect(() => {
    if (activeLessonContext?.prepId) {
      setSourceMode('prep');
      setSelectedPrepId(activeLessonContext.prepId);
    } else if (activeLessonContext?.lessonId) {
      setSourceMode('lesson');
      setSelectedLessonId(activeLessonContext.lessonId);
    }
    if (activeLessonContext?.stage) setStage(activeLessonContext.stage);
    if (activeLessonContext?.grade) setGrade(activeLessonContext.grade);
  }, [activeLessonContext]);

  const activeWorksheet = worksheets.find((w) => w.id === activeWorksheetId) ?? worksheets[0] ?? null;

  const toggleType = (t: QuestionType) => {
    setSelectedTypes((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
  };

  const handleCreateOneClick = async () => {
    const prep = sourceMode === 'prep' ? lessonPreps.find((p) => p.id === selectedPrepId) : undefined;
    const lesson =
      sourceMode === 'lesson'
        ? lessons.find((l) => l.id === selectedLessonId)
        : prep?.sourceLessonId
          ? lessons.find((l) => l.id === prep.sourceLessonId)
          : undefined;

    if (!prep && !lesson && (lessonPreps.length > 0 || lessons.length > 0)) {
      notify('error', 'اختر درساً أو تحضيراً لإنشاء ورقة العمل.');
      return;
    }

    const questions = generateQuestionsFromLessonOrPrep(prep, lesson, questionCount, selectedTypes);
    const now = new Date().toISOString();
    const titleLabel = prep?.lessonTitle || lesson?.title;
    const ws: Worksheet = {
      id: `ws_${Date.now()}`,
      prepId: prep?.id,
      lessonId: lesson?.id,
      lessonTitle: titleLabel,
      title: titleLabel ? `ورقة عمل: ${titleLabel}` : 'ورقة عمل تعليمية',
      subject: prep?.subject || lesson?.subjectName || settings.primarySubject || 'المادة',
      stage: stage.trim() || prep?.stageName || lesson?.stageName || settings.stageName || '',
      grade: grade.trim() || prep?.grade || lesson?.gradeName || settings.gradeName || '',
      teacherName: prep?.ownerName || settings.teacherName || 'المعلم',
      schoolName: prep?.schoolName || settings.schoolName || 'المدرسة',
      schoolLogoDataUrl: prep?.schoolLogoDataUrl || settings.schoolLogoDataUrl,
      questions,
      createdAt: now,
      updatedAt: now,
    };
    await saveVersionedRecord('worksheets', ws, 'إنشاء ورقة عمل');
    setActiveWorksheetId(ws.id);
    notify('success', `تم إنشاء "${ws.title}" بجميع أنواع الأسئلة المحددة مع نموذج الإجابة.`);
  };

  const updateQuestionPrompt = async (ws: Worksheet, qId: string, prompt: string) => {
    const next: Worksheet = {
      ...ws,
      questions: ws.questions.map((q) => (q.id === qId ? { ...q, prompt } : q)),
      updatedAt: new Date().toISOString(),
    };
    await saveRecord('worksheets', next);
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-4 no-print">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-heading text-xl font-bold">مركز أوراق العمل</h2>
            <p className="text-xs opacity-70 mt-1">
              ورقة عمل اختيارية لكل درس تدعم 12 نوعاً من الأسئلة مع نموذج إجابة منفصل وتصدير Word وPDF.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveScreen('answer-keys')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] text-xs font-medium cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>فتح مركز نماذج الإجابة</span>
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setSourceMode('prep')}
            className={`px-3 py-1.5 rounded-lg cursor-pointer ${
              sourceMode === 'prep' ? 'bg-[#0F4C5C] text-white font-semibold' : 'bg-[#EEF3F2] dark:bg-[#1A2F35]'
            }`}
          >
            الربط بتحضير درس
          </button>
          <button
            type="button"
            onClick={() => setSourceMode('lesson')}
            className={`px-3 py-1.5 rounded-lg cursor-pointer ${
              sourceMode === 'lesson' ? 'bg-[#0F4C5C] text-white font-semibold' : 'bg-[#EEF3F2] dark:bg-[#1A2F35]'
            }`}
          >
            الربط بدرس من المنهج
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {sourceMode === 'prep' ? (
            <select
              value={selectedPrepId}
              onChange={(e) => setSelectedPrepId(e.target.value)}
              className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
            >
              <option value="">اختر الدرس المحضر...</option>
              {lessonPreps.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.lessonTitle} ({p.subject})
                </option>
              ))}
            </select>
          ) : (
            <select
              value={selectedLessonId}
              onChange={(e) => setSelectedLessonId(e.target.value)}
              className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
            >
              <option value="">اختر الدرس من المنهج...</option>
              {lessons.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.title} ({l.subjectName} - {l.gradeName})
                </option>
              ))}
            </select>
          )}
          <input
            type="text"
            value={stage}
            onChange={(e) => setStage(e.target.value)}
            placeholder="المرحلة الدراسية"
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
          />
          <input
            type="text"
            value={grade}
            onChange={(e) => setGrade(e.target.value)}
            placeholder="الصف الدراسي"
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
          />
          <div className="flex items-center gap-2">
            <label className="text-xs shrink-0">عدد الأسئلة:</label>
            <input
              type="number"
              min={1}
              max={30}
              value={questionCount}
              onChange={(e) => setQuestionCount(Math.max(1, Math.min(30, Number(e.target.value))))}
              className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm font-mono-num"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(QUESTION_TYPE_LABELS) as QuestionType[]).map((t) => {
            const active = selectedTypes.includes(t);
            return (
              <button
                key={t}
                type="button"
                onClick={() => toggleType(t)}
                className={`px-3 py-1.5 rounded text-xs cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#0F4C5C] text-white'
                    : 'border border-[#CAD7D6] dark:border-[#2D4850] hover:bg-[#EEF3F2] dark:hover:bg-[#1A2F35]'
                }`}
              >
                {QUESTION_TYPE_LABELS[t]}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={handleCreateOneClick}
          className="inline-flex items-center gap-2 rounded-lg bg-[#1E7E5F] hover:bg-[#166249] text-white px-5 py-2.5 text-sm font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>إنشاء ورقة العمل بنقرة واحدة</span>
        </button>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-4 rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-5 space-y-3 no-print">
          <h3 className="font-heading font-bold text-base">أوراق العمل المحفوظة ({worksheets.length})</h3>
          {worksheets.length === 0 ? (
            <div className="py-10 text-center opacity-65 text-xs">
              <FileSpreadsheet className="w-8 h-8 mx-auto mb-2 opacity-50" />
              لا توجد أوراق عمل بعد.
            </div>
          ) : (
            <div className="divide-y divide-[#CAD7D6]/60 dark:divide-[#2D4850]">
              {worksheets.map((ws) => (
                <div
                  key={ws.id}
                  className={`py-2.5 px-2 rounded flex items-center justify-between gap-2 ${
                    activeWorksheet?.id === ws.id ? 'bg-[#EEF3F2] dark:bg-[#1A2F35]' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveWorksheetId(ws.id)}
                    className="text-right flex-1 min-w-0 cursor-pointer"
                  >
                    <p className="text-sm font-semibold truncate">{ws.title}</p>
                    <p className="text-xs opacity-70">{ws.subject} · {ws.questions.length} أسئلة</p>
                  </button>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => saveRecord('worksheets', { ...ws, archived: !ws.archived, updatedAt: new Date().toISOString() })}
                      className="p-1 cursor-pointer"
                      title="أرشفة"
                    >
                      <Archive className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteRecord('worksheets', ws.id)}
                      className="p-1 text-red-600 cursor-pointer"
                      title="حذف"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-8 print-only-container">
          {!activeWorksheet ? (
            <div className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-12 text-center text-sm opacity-70">
              اختر ورقة عمل من القائمة أو أنشئ واحدة جديدة للمعاينة والطباعة.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-3 no-print">
                <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showAnswerPreview}
                    onChange={(e) => setShowAnswerPreview(e.target.checked)}
                    className="accent-[#0F4C5C]"
                  />
                  <span>عرض الإجابات النموذجية داخل المعاينة</span>
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => exportWorksheetToDocx(activeWorksheet, false)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] text-xs cursor-pointer"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    <span>Word (ورقة العمل)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => exportWorksheetToDocx(activeWorksheet, true)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] text-xs cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Word (نموذج الإجابة)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerPrintDocument('A4', settings.printBwMode)}
                    className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-[#0F4C5C] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>طباعة / PDF</span>
                  </button>
                </div>
              </div>

              <div className="bg-white text-[#122328] rounded-xl border border-[#CAD7D6] p-8 space-y-6">
                <div className="flex items-center justify-between border-b-2 border-[#0F4C5C] pb-4">
                  <div className="text-xs space-y-1">
                    <p className="font-bold text-sm text-[#0F4C5C]">{activeWorksheet.schoolName}</p>
                    <p>المادة: {activeWorksheet.subject} · {activeWorksheet.stage ? `${activeWorksheet.stage} - ` : ''}{activeWorksheet.grade}</p>
                    <p>المعلم: {activeWorksheet.teacherName}</p>
                  </div>
                  <div className="text-center">
                    <h3 className="font-heading text-lg font-extrabold">{activeWorksheet.title}</h3>
                    {showAnswerPreview && <p className="text-xs font-bold text-[#1E7E5F]">نموذج الإجابة المعتمد</p>}
                  </div>
                  {activeWorksheet.schoolLogoDataUrl && (
                    <img
                      src={activeWorksheet.schoolLogoDataUrl}
                      alt="شعار المدرسة"
                      className="w-12 h-12 object-contain"
                      referrerPolicy="no-referrer"
                    />
                  )}
                </div>

                {!showAnswerPreview && (
                  <div className="grid grid-cols-2 gap-4 text-xs border border-[#CAD7D6] rounded p-3">
                    <p>اسم الطالب: .......................................................</p>
                    <p>الشعبة: ...................... التاريخ: ....../....../......</p>
                  </div>
                )}

                <div className="space-y-5">
                  {activeWorksheet.questions.map((q, idx) => (
                    <div key={q.id} className="print-avoid-break space-y-2 border-b border-[#CAD7D6]/50 pb-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1">
                          <span className="font-bold text-sm ml-1.5 font-mono-num">{idx + 1}.</span>
                          <input
                            type="text"
                            value={q.prompt}
                            onChange={(e) => updateQuestionPrompt(activeWorksheet, q.id, e.target.value)}
                            className="w-[92%] text-sm font-medium bg-transparent border-b border-transparent focus:border-[#0F4C5C] outline-none"
                          />
                        </div>
                        <span className="text-xs font-mono-num opacity-70 shrink-0">
                          {QUESTION_TYPE_LABELS[q.type]} · ({q.marks} درجات)
                        </span>
                      </div>

                      {q.options && q.options.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pr-5 text-xs">
                          {q.options.map((opt, oIdx) => (
                            <div key={oIdx} className="flex items-center gap-1.5">
                              <span className="w-3.5 h-3.5 rounded-full border border-[#122328]/40 inline-block shrink-0" />
                              <span>{opt}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      {showAnswerPreview ? (
                        <p className="pr-5 text-xs text-[#1E7E5F] font-semibold">
                          الإجابة النموذجية: {q.correctAnswer}
                        </p>
                      ) : (
                        <div className="pr-5 space-y-2 pt-1">
                          {Array.from({ length: Math.max(1, q.answerSpaceLines) }).map((_, lineIdx) => (
                            <div key={lineIdx} className="border-b border-dotted border-[#122328]/35 h-5" />
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                <div className="pt-3 border-t border-[#CAD7D6] flex items-center justify-between text-[11px] opacity-70">
                  <span>دفتر التحضير الذكي — ورقة عمل تعليمية</span>
                  <span>تصميم وتطوير بواسطة عصام جمال الدين</span>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
