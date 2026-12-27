import React, { useEffect, useState } from 'react';
import { FileDown, FileText, Plus, Printer, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { EducationalSummary } from '../types';
import { exportSummaryToDocx, triggerPrintDocument } from '../utils/exportUtils';

export const SummariesScreen: React.FC = () => {
  const {
    lessonPreps,
    lessons,
    summaries,
    activeLessonContext,
    settings,
    saveVersionedRecord,
    deleteRecord,
    notify,
  } = useApp();

  const [sourceMode, setSourceMode] = useState<'prep' | 'lesson'>(
    activeLessonContext?.prepId || lessonPreps.length > 0 ? 'prep' : 'lesson'
  );
  const [selectedPrepId, setSelectedPrepId] = useState(
    activeLessonContext?.prepId || lessonPreps[0]?.id || ''
  );
  const [selectedLessonId, setSelectedLessonId] = useState(
    activeLessonContext?.lessonId || lessons[0]?.id || ''
  );
  const [mode, setMode] = useState<'comprehensive' | 'focused'>('comprehensive');
  const [activeId, setActiveId] = useState<string | null>(summaries[0]?.id ?? null);

  useEffect(() => {
    if (activeLessonContext?.prepId) {
      setSourceMode('prep');
      setSelectedPrepId(activeLessonContext.prepId);
    } else if (activeLessonContext?.lessonId) {
      setSourceMode('lesson');
      setSelectedLessonId(activeLessonContext.lessonId);
    }
  }, [activeLessonContext]);

  const activeSummary = summaries.find((s) => s.id === activeId) ?? summaries[0] ?? null;

  const handleGenerate = async () => {
    const prep = sourceMode === 'prep' ? lessonPreps.find((p) => p.id === selectedPrepId) : undefined;
    const lesson =
      sourceMode === 'lesson'
        ? lessons.find((l) => l.id === selectedLessonId)
        : prep?.sourceLessonId
          ? lessons.find((l) => l.id === prep.sourceLessonId)
          : undefined;

    const lessonName = prep?.lessonTitle || lesson?.title;
    const rawContent = prep?.lessonContent || lesson?.content || '';
    const sentences = rawContent
      .split(/\n+|(?<=[.!؟])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const defsSource =
      prep?.keyConcepts ||
      prep?.acquiredSkills ||
      (lesson?.concepts && lesson.concepts.join('، '));

    const now = new Date().toISOString();
    const summary: EducationalSummary = {
      id: `sum_${Date.now()}`,
      prepId: prep?.id,
      lessonId: lesson?.id,
      title: lessonName ? `ملخص درس: ${lessonName}` : 'ملخص تعليمي جديد',
      subject: prep?.subject || lesson?.subjectName || settings.primarySubject || 'المادة',
      grade: prep?.grade || lesson?.gradeName || settings.gradeName || 'الصف',
      schoolName: prep?.schoolName || settings.schoolName || 'المدرسة',
      teacherName: prep?.ownerName || settings.teacherName || 'المعلم',
      mode,
      definitions: defsSource
        ? defsSource.split(/[،,\n]/).map((s) => s.trim()).filter(Boolean)
        : ['أضف أهم التعريفات هنا'],
      laws: sentences.filter((s) => /قانون|قاعدة|معادلة|=/.test(s)).slice(0, 6),
      keyPoints:
        sentences.length > 0
          ? sentences.slice(0, mode === 'focused' ? 4 : 8)
          : prep?.behavioralObjectives.map((o) => o.text) ??
            lesson?.objectives ?? ['النقطة الرئيسة الأولى في الدرس'],
      solvedExamples: prep?.classroomActivities
        ? [prep.classroomActivities]
        : lesson?.activities?.slice(0, 2) ?? ['مثال تطبيقي محلول'],
      reviewQuestions: prep?.assessmentText
        ? prep.assessmentText.split(/\n+/).filter(Boolean)
        : lesson?.assessmentQuestions ?? ['سؤال مراجعة للدرس'],
      createdAt: now,
      updatedAt: now,
    };

    await saveVersionedRecord(
      'summaries',
      summary,
      `إنشاء ${mode === 'comprehensive' ? 'ملخص شامل' : 'ملخص مركز'}`
    );
    setActiveId(summary.id);
    notify('success', 'تم إنشاء الملخص التعليمي المرتبط بالدرس بنجاح.');
  };

  const updateListField = async (
    key: 'definitions' | 'laws' | 'keyPoints' | 'solvedExamples' | 'reviewQuestions',
    text: string
  ) => {
    if (!activeSummary) return;
    await saveVersionedRecord(
      'summaries',
      {
        ...activeSummary,
        [key]: text.split('\n'),
        updatedAt: new Date().toISOString(),
      },
      'تحديث محتوى الملخص'
    );
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-4 no-print">
        <div>
          <h2 className="font-heading text-xl font-bold">مركز الملخصات التعليمية</h2>
          <p className="text-xs opacity-70 mt-1">
            ملخص تعليمي مستقل لكل درس (شامل أو مركز) قابل للتعديل والتصدير إلى Word وPDF.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-lg bg-[#EEF3F2] dark:bg-[#1A2F35] p-1 text-xs">
            <button
              type="button"
              onClick={() => setSourceMode('prep')}
              className={`px-3 py-1 rounded cursor-pointer ${
                sourceMode === 'prep' ? 'bg-white dark:bg-[#122227] font-bold text-[#0F4C5C]' : ''
              }`}
            >
              من تحضير
            </button>
            <button
              type="button"
              onClick={() => setSourceMode('lesson')}
              className={`px-3 py-1 rounded cursor-pointer ${
                sourceMode === 'lesson' ? 'bg-white dark:bg-[#122227] font-bold text-[#0F4C5C]' : ''
              }`}
            >
              من درس بالمنهج
            </button>
          </div>

          {sourceMode === 'prep' ? (
            <select
              value={selectedPrepId}
              onChange={(e) => setSelectedPrepId(e.target.value)}
              className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm min-w-[220px]"
            >
              <option value="">اختر درساً محضراً...</option>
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
              className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm min-w-[220px]"
            >
              <option value="">اختر درساً من المنهج...</option>
              {lessons.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.title} ({l.subjectName} - {l.gradeName})
                </option>
              ))}
            </select>
          )}

          <select
            value={mode}
            onChange={(e) => setMode(e.target.value as 'comprehensive' | 'focused')}
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
          >
            <option value="comprehensive">ملخص شامل</option>
            <option value="focused">ملخص مركز</option>
          </select>

          <button
            type="button"
            onClick={handleGenerate}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#0F4C5C] text-white text-sm font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إنشاء الملخص</span>
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-4 space-y-2 no-print">
          <h3 className="font-heading font-bold text-sm mb-2">الملخصات ({summaries.length})</h3>
          {summaries.length === 0 ? (
            <div className="py-8 text-center opacity-60 text-xs">
              <FileText className="w-7 h-7 mx-auto mb-2" />
              لا توجد ملخصات بعد.
            </div>
          ) : (
            summaries.map((s) => (
              <div key={s.id} className="flex items-center justify-between gap-1">
                <button
                  type="button"
                  onClick={() => setActiveId(s.id)}
                  className={`flex-1 text-right p-2 rounded text-xs cursor-pointer truncate ${
                    activeSummary?.id === s.id ? 'bg-[#EEF3F2] dark:bg-[#1A2F35] font-bold' : ''
                  }`}
                >
                  {s.title} ({s.mode === 'comprehensive' ? 'شامل' : 'مركز'})
                </button>
                <button
                  type="button"
                  onClick={() => deleteRecord('summaries', s.id)}
                  className="p-1 text-red-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>

        <div className="lg:col-span-8 print-only-container space-y-4">
          {activeSummary && (
            <>
              <div className="flex justify-end gap-2 no-print">
                <button
                  type="button"
                  onClick={() => exportSummaryToDocx(activeSummary)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] text-xs cursor-pointer"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>تصدير Word</span>
                </button>
                <button
                  type="button"
                  onClick={() => triggerPrintDocument('A4', settings.printBwMode)}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#0F4C5C] text-white text-xs font-semibold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>طباعة / PDF</span>
                </button>
              </div>

              <div className="bg-white text-[#122328] rounded-xl border border-[#CAD7D6] p-8 space-y-5">
                <div className="border-b-2 border-[#0F4C5C] pb-3 flex items-center justify-between">
                  <div>
                    <h3 className="font-heading text-xl font-bold text-[#0F4C5C]">{activeSummary.title}</h3>
                    <p className="text-xs opacity-75">
                      {activeSummary.schoolName || settings.schoolName || 'المدرسة'} · {activeSummary.subject} · {activeSummary.grade} · {activeSummary.mode === 'comprehensive' ? 'ملخص شامل' : 'ملخص مركز'}
                    </p>
                  </div>
                  <span className="text-xs opacity-70">المعلم: {activeSummary.teacherName || settings.teacherName || 'المعلم'}</span>
                </div>

                {(
                  [
                    { key: 'definitions', title: 'أهم التعريفات' },
                    { key: 'laws', title: 'أهم القوانين والقواعد' },
                    { key: 'keyPoints', title: 'أهم النقاط' },
                    { key: 'solvedExamples', title: 'أمثلة محلولة' },
                    { key: 'reviewQuestions', title: 'أسئلة للمراجعة' },
                  ] as const
                ).map((sec) => (
                  <div key={sec.key} className="space-y-1.5 print-avoid-break">
                    <h4 className="font-heading font-bold text-sm text-[#0F4C5C]">{sec.title}</h4>
                    <textarea
                      rows={3}
                      value={activeSummary[sec.key].join('\n')}
                      onChange={(e) => updateListField(sec.key, e.target.value)}
                      className="w-full rounded-lg border border-[#CAD7D6] bg-[#F4F7F6] p-3 text-sm leading-relaxed"
                    />
                  </div>
                ))}

                <div className="pt-3 border-t border-[#CAD7D6] flex items-center justify-between text-[11px] opacity-70">
                  <span>دفتر التحضير الذكي — ملخص تعليمي</span>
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
