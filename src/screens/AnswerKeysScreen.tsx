import React, { useState } from 'react';
import { KeyRound, Printer, FileDown } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  exportExamToDocx,
  exportWorksheetToDocx,
  resolveVariantQuestions,
  triggerPrintDocument,
} from '../utils/exportUtils';

export const AnswerKeysScreen: React.FC = () => {
  const { worksheets, exams, saveRecord, settings } = useApp();
  const [sourceType, setSourceType] = useState<'worksheets' | 'exams'>('worksheets');
  const [selectedId, setSelectedId] = useState<string>('');
  const [activeVariantLabel, setActiveVariantLabel] = useState<string>('');

  const items = sourceType === 'worksheets' ? worksheets : exams;
  const activeItem = items.find((i) => i.id === selectedId) ?? items[0] ?? null;

  const activeExam = sourceType === 'exams' && activeItem ? (activeItem as (typeof exams)[number]) : null;
  const activeVariantList = activeExam?.variants ?? [];
  const chosenVariant =
    activeVariantList.find((v) => v.label === activeVariantLabel)?.label ||
    activeVariantList[0]?.label ||
    undefined;

  const displayedQuestions =
    activeExam && chosenVariant
      ? resolveVariantQuestions(activeExam, chosenVariant)
      : activeItem?.questions ?? [];

  const handleUpdateQuestionField = async (
    qId: string,
    patch: { correctAnswer?: string; modelAnswerExplanation?: string }
  ) => {
    if (!activeItem) return;
    const updatedQuestions = activeItem.questions.map((q) =>
      q.id === qId ? { ...q, ...patch } : q
    );
    if (sourceType === 'worksheets') {
      await saveRecord('worksheets', {
        ...activeItem,
        questions: updatedQuestions,
        updatedAt: new Date().toISOString(),
      });
    } else {
      await saveRecord('exams', {
        ...activeItem,
        questions: updatedQuestions,
        updatedAt: new Date().toISOString(),
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-5 flex flex-wrap items-center justify-between gap-3 no-print">
        <div>
          <h2 className="font-heading text-xl font-bold">مركز نماذج الإجابة</h2>
          <p className="text-xs opacity-70 mt-1">
            استعرض وعدّل واطبع نماذج الإجابة المنفصلة لأوراق العمل والاختبارات ولكل نموذج (أ/ب/ج).
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-[#EEF3F2] dark:bg-[#1A2F35] rounded-lg">
          <button
            type="button"
            onClick={() => {
              setSourceType('worksheets');
              setSelectedId('');
            }}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
              sourceType === 'worksheets' ? 'bg-[#FFFFFF] dark:bg-[#122227] text-[#0F4C5C] dark:text-[#6EC3D1]' : ''
            }`}
          >
            أوراق العمل ({worksheets.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setSourceType('exams');
              setSelectedId('');
            }}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
              sourceType === 'exams' ? 'bg-[#FFFFFF] dark:bg-[#122227] text-[#0F4C5C] dark:text-[#6EC3D1]' : ''
            }`}
          >
            الاختبارات ({exams.length})
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-5 space-y-2 no-print">
          <h3 className="font-heading font-bold text-sm mb-2">اختر المستند</h3>
          {items.length === 0 ? (
            <p className="text-xs opacity-65 py-8 text-center">لا توجد مستندات في هذا القسم بعد.</p>
          ) : (
            items.map((it) => (
              <button
                key={it.id}
                type="button"
                onClick={() => {
                  setSelectedId(it.id);
                  setActiveVariantLabel('');
                }}
                className={`w-full text-right p-3 rounded-lg border text-sm cursor-pointer ${
                  activeItem?.id === it.id
                    ? 'border-[#0F4C5C] bg-[#EEF3F2] dark:bg-[#1A2F35]'
                    : 'border-[#CAD7D6] dark:border-[#2D4850]'
                }`}
              >
                <p className="font-semibold truncate">{it.title}</p>
                <p className="text-xs opacity-70">{it.subject} · {it.questions.length} أسئلة</p>
              </button>
            ))
          )}
        </div>

        <div className="lg:col-span-8 print-only-container">
          {!activeItem ? (
            <div className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-12 text-center opacity-70">
              <KeyRound className="w-8 h-8 mx-auto mb-2 opacity-50" />
              <p className="text-sm">أنشئ ورقة عمل أو اختباراً ليظهر نموذج إجابته هنا.</p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 no-print">
                {activeVariantList.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {activeVariantList.map((v) => (
                      <button
                        key={v.label}
                        type="button"
                        onClick={() => setActiveVariantLabel(v.label)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                          chosenVariant === v.label
                            ? 'bg-[#1E7E5F] text-white'
                            : 'border border-[#CAD7D6] dark:border-[#2D4850]'
                        }`}
                      >
                        {v.label}
                      </button>
                    ))}
                  </div>
                ) : (
                  <span />
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      sourceType === 'worksheets'
                        ? exportWorksheetToDocx(activeItem as (typeof worksheets)[number], true)
                        : exportExamToDocx(activeItem as (typeof exams)[number], true, chosenVariant)
                    }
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
              </div>

              <div className="bg-white text-[#122328] rounded-xl border border-[#CAD7D6] p-8 space-y-5">
                <div className="border-b-2 border-[#1E7E5F] pb-3 flex items-center justify-between">
                  <div>
                    <h3 className="font-heading text-lg font-bold text-[#1E7E5F]">
                      نموذج الإجابة المعتمد {chosenVariant ? `(${chosenVariant})` : ''}
                    </h3>
                    <p className="text-sm font-semibold">{activeItem.title}</p>
                  </div>
                  <p className="text-xs opacity-75">{activeItem.schoolName} · {activeItem.subject}</p>
                </div>

                <div className="space-y-4">
                  {displayedQuestions.map((q, idx) => (
                    <div key={q.id} className="p-3 rounded border border-[#CAD7D6] print-avoid-break space-y-1.5">
                      <p className="text-sm font-semibold">
                        <span className="font-mono-num ml-1">{idx + 1}.</span> {q.prompt}
                      </p>
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-bold text-[#1E7E5F] shrink-0">الإجابة النموذجية:</span>
                        <input
                          type="text"
                          value={q.correctAnswer}
                          onChange={(e) => handleUpdateQuestionField(q.id, { correctAnswer: e.target.value })}
                          className="flex-1 border-b border-[#CAD7D6] bg-transparent py-0.5 text-[#122328] font-medium outline-none focus:border-[#1E7E5F]"
                        />
                      </div>
                      <div className="flex items-center gap-2 text-xs opacity-80">
                        <span className="font-semibold shrink-0">التعليل / التوضيح:</span>
                        <input
                          type="text"
                          value={q.modelAnswerExplanation ?? ''}
                          onChange={(e) =>
                            handleUpdateQuestionField(q.id, { modelAnswerExplanation: e.target.value })
                          }
                          placeholder="أضف توضيحاً للإجابة..."
                          className="flex-1 border-b border-[#CAD7D6]/60 bg-transparent py-0.5 text-[#122328] outline-none"
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="pt-3 border-t border-[#CAD7D6] flex items-center justify-between text-[11px] opacity-70">
                  <span>دفتر التحضير الذكي — نموذج إجابة رسمي</span>
                  <span>تصميم وتطوير بواسطة عصام جمال الدين</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
