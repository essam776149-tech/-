import React, { useEffect, useState } from 'react';
import { FileDown, ImageDown, Presentation, Plus, Printer, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { EducationalPoster, PosterBlock } from '../types';
import { exportPosterToDocx, exportPosterToPng, triggerPrintDocument } from '../utils/exportUtils';

const BLOCK_LABELS: Record<PosterBlock['kind'], string> = {
  definition: 'تعريف',
  concept: 'مفهوم',
  law: 'قانون / قاعدة',
  example: 'مثال تطبيقي',
  diagram: 'رسم توضيحي / مخطط',
  table: 'جدول مقارن',
  summary: 'ملخص',
  takeaway: 'الخلاصة التعليمية',
};

export const PostersScreen: React.FC = () => {
  const {
    lessonPreps,
    lessons,
    posters,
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
  const [activePosterId, setActivePosterId] = useState<string | null>(posters[0]?.id ?? null);
  const [paperSize, setPaperSize] = useState<'A4' | 'A3'>('A4');
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');

  useEffect(() => {
    if (activeLessonContext?.prepId) {
      setSourceMode('prep');
      setSelectedPrepId(activeLessonContext.prepId);
    } else if (activeLessonContext?.lessonId) {
      setSourceMode('lesson');
      setSelectedLessonId(activeLessonContext.lessonId);
    }
  }, [activeLessonContext]);

  const activePoster = posters.find((p) => p.id === activePosterId) ?? posters[0] ?? null;

  const handleGeneratePoster = async () => {
    const prep = sourceMode === 'prep' ? lessonPreps.find((p) => p.id === selectedPrepId) : undefined;
    const lesson =
      sourceMode === 'lesson'
        ? lessons.find((l) => l.id === selectedLessonId)
        : prep?.sourceLessonId
          ? lessons.find((l) => l.id === prep.sourceLessonId)
          : undefined;

    const now = new Date().toISOString();
    const lessonTitle = prep?.lessonTitle || lesson?.title;
    const title = lessonTitle ? `ملصق تعليمي: ${lessonTitle}` : 'ملصق تعليمي جديد';

    const blocks: PosterBlock[] = [
      {
        id: `blk_${Date.now()}_1`,
        kind: 'concept',
        title: 'الفكرة المحورية للدرس',
        body:
          prep?.lessonContent?.slice(0, 240) ||
          lesson?.content?.slice(0, 240) ||
          'عرض المفاهيم الرئيسية للدرس بصورة واضحة ومنظمة.',
      },
      {
        id: `blk_${Date.now()}_2`,
        kind: 'definition',
        title: 'أهم التعريفات والمفاهيم',
        body:
          prep?.keyConcepts ||
          prep?.acquiredSkills ||
          lesson?.concepts.join(' • ') ||
          'المصطلحات والقوانين الأساسية المرتبطة بالوحدة.',
      },
      {
        id: `blk_${Date.now()}_3`,
        kind: 'example',
        title: 'مثال وتطبيق صفي',
        body:
          prep?.classroomActivities ||
          lesson?.activities[0] ||
          'تطبيق عملي يعزز فهم الطالب للدرس.',
      },
      {
        id: `blk_${Date.now()}_4`,
        kind: 'table',
        title: 'جدول ملخص الأهداف',
        body: '',
        tableRows: [
          ['الهدف السلوكي', 'المجال', 'المستوى'],
          ...(prep?.behavioralObjectives.slice(0, 4).map((o) => [o.text, o.domain, o.level]) ??
            lesson?.objectives.slice(0, 4).map((o) => [o, 'معرفي', 'فهم']) ?? [
              ['فهم المفهوم الأساسي', 'معرفي', 'فهم'],
            ]),
        ],
      },
      {
        id: `blk_${Date.now()}_5`,
        kind: 'takeaway',
        title: 'الخلاصة التعليمية',
        body: prep?.closureText || prep?.learningOutcomes || 'الخلاصة المركزة التي يخرج بها الطالب من الحصة.',
      },
    ];

    const poster: EducationalPoster = {
      id: `poster_${Date.now()}`,
      prepId: prep?.id,
      lessonId: lesson?.id,
      title,
      subject: prep?.subject || lesson?.subjectName || settings.primarySubject || 'المادة',
      grade: prep?.grade || lesson?.gradeName || settings.gradeName || 'الصف',
      paperSize,
      orientation,
      accentColor: settings.printHeaderColor || '#0F4C5C',
      schoolName: prep?.schoolName || settings.schoolName || 'المدرسة',
      schoolLogoDataUrl: prep?.schoolLogoDataUrl || settings.schoolLogoDataUrl,
      teacherName: prep?.ownerName || settings.teacherName || 'المعلم',
      blocks,
      createdAt: now,
      updatedAt: now,
    };

    await saveVersionedRecord('posters', poster, `توليد بوستر (${paperSize})`);
    setActivePosterId(poster.id);
    notify('success', 'تم توليد البوستر التعليمي بنص عربي واضح وقابل للتعديل والتصدير.');
  };

  const handleUpdateBlock = async (poster: EducationalPoster, blockId: string, patch: Partial<PosterBlock>) => {
    await saveVersionedRecord(
      'posters',
      {
        ...poster,
        blocks: poster.blocks.map((b) => (b.id === blockId ? { ...b, ...patch } : b)),
        updatedAt: new Date().toISOString(),
      },
      'تعديل بطاقة بوستر'
    );
  };

  const handleAddBlock = async (poster: EducationalPoster, kind: PosterBlock['kind']) => {
    const newBlock: PosterBlock = {
      id: `blk_${Date.now()}`,
      kind,
      title: BLOCK_LABELS[kind],
      body: kind === 'table' ? '' : 'أدخل المحتوى هنا...',
      tableRows: kind === 'table' ? [['العنصر', 'التوضيح'], ['عنصر 1', 'شرح 1']] : undefined,
    };
    await saveVersionedRecord(
      'posters',
      {
        ...poster,
        blocks: [...poster.blocks, newBlock],
        updatedAt: new Date().toISOString(),
      },
      `إضافة قسم: ${BLOCK_LABELS[kind]}`
    );
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-4 no-print">
        <div>
          <h2 className="font-heading text-xl font-bold">مركز البوسترات التعليمية</h2>
          <p className="text-xs opacity-70 mt-1">
            تصميم بوسترات ولوحات تعليمية لكل درس مع التصدير إلى PNG وWord وطباعة A4/A3 (رأسي وأفقي).
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setSourceMode('prep')}
            className={`px-3 py-1.5 rounded-lg cursor-pointer ${
              sourceMode === 'prep' ? 'bg-[#0F4C5C] text-white font-semibold' : 'bg-[#EEF3F2] dark:bg-[#1A2F35]'
            }`}
          >
            من تحضير
          </button>
          <button
            type="button"
            onClick={() => setSourceMode('lesson')}
            className={`px-3 py-1.5 rounded-lg cursor-pointer ${
              sourceMode === 'lesson' ? 'bg-[#0F4C5C] text-white font-semibold' : 'bg-[#EEF3F2] dark:bg-[#1A2F35]'
            }`}
          >
            من درس بالمنهج
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          {sourceMode === 'prep' ? (
            <select
              value={selectedPrepId}
              onChange={(e) => setSelectedPrepId(e.target.value)}
              className="sm:col-span-2 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
            >
              <option value="">إنشاء من درس محضر (أو فارغ)...</option>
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
              className="sm:col-span-2 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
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
            value={paperSize}
            onChange={(e) => setPaperSize(e.target.value as 'A4' | 'A3')}
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
          >
            <option value="A4">مقاس A4</option>
            <option value="A3">مقاس A3</option>
          </select>
          <select
            value={orientation}
            onChange={(e) => setOrientation(e.target.value as 'portrait' | 'landscape')}
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
          >
            <option value="portrait">رأسي (عمودي)</option>
            <option value="landscape">أفقي</option>
          </select>
        </div>

        <button
          type="button"
          onClick={handleGeneratePoster}
          className="inline-flex items-center gap-2 rounded-lg bg-[#0F4C5C] text-white px-5 py-2.5 text-sm font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>توليد بوستر تعليمي</span>
        </button>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-3 rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-4 space-y-2 no-print">
          <h3 className="font-heading font-bold text-sm mb-2">البوسترات ({posters.length})</h3>
          {posters.length === 0 ? (
            <div className="py-8 text-center opacity-60 text-xs">
              <Presentation className="w-7 h-7 mx-auto mb-2" />
              لا توجد بوسترات بعد.
            </div>
          ) : (
            posters.map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-1">
                <button
                  type="button"
                  onClick={() => setActivePosterId(p.id)}
                  className={`flex-1 text-right p-2 rounded text-xs cursor-pointer truncate ${
                    activePoster?.id === p.id ? 'bg-[#EEF3F2] dark:bg-[#1A2F35] font-bold' : ''
                  }`}
                >
                  {p.title} ({p.paperSize})
                </button>
                <button
                  type="button"
                  onClick={() => deleteRecord('posters', p.id)}
                  className="p-1 text-red-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>

        <div className="lg:col-span-9 print-only-container space-y-4">
          {activePoster && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-3 no-print">
                <div className="flex flex-wrap gap-1.5">
                  {(Object.keys(BLOCK_LABELS) as PosterBlock['kind'][]).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => handleAddBlock(activePoster, k)}
                      className="px-2.5 py-1 rounded border border-[#CAD7D6] dark:border-[#2D4850] text-xs cursor-pointer hover:bg-[#EEF3F2] dark:hover:bg-[#1A2F35]"
                    >
                      + {BLOCK_LABELS[k]}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => exportPosterToPng(activePoster)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] text-xs cursor-pointer"
                  >
                    <ImageDown className="w-3.5 h-3.5" />
                    <span>تصدير PNG</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => exportPosterToDocx(activePoster)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] text-xs cursor-pointer"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    <span>تصدير Word</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerPrintDocument(activePoster.paperSize, settings.printBwMode)}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#B87F1B] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>طباعة / PDF ({activePoster.paperSize})</span>
                  </button>
                </div>
              </div>

              <div
                className={`bg-white text-[#122328] rounded-xl border-2 p-8 space-y-6 mx-auto ${
                  activePoster.orientation === 'landscape' ? 'max-w-5xl' : 'max-w-3xl'
                }`}
                style={{ borderColor: activePoster.accentColor }}
              >
                <div
                  className="rounded-lg p-5 text-white flex flex-wrap items-center justify-between gap-4"
                  style={{ backgroundColor: activePoster.accentColor }}
                >
                  <div className="flex-1">
                    <p className="text-xs opacity-90">{activePoster.schoolName} · {activePoster.subject} · {activePoster.grade}</p>
                    <input
                      type="text"
                      value={activePoster.title}
                      onChange={(e) =>
                        saveVersionedRecord(
                          'posters',
                          { ...activePoster, title: e.target.value, updatedAt: new Date().toISOString() },
                          'تعديل عنوان البوستر'
                        )
                      }
                      className="font-heading text-2xl font-extrabold bg-transparent border-b border-white/30 outline-none w-full mt-1"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium opacity-90">إعداد: {activePoster.teacherName}</span>
                    {activePoster.schoolLogoDataUrl && (
                      <img src={activePoster.schoolLogoDataUrl} alt="الشعار" className="w-11 h-11 object-contain bg-white rounded p-1" />
                    )}
                  </div>
                </div>

                <div
                  className={`grid gap-4 ${
                    activePoster.orientation === 'landscape' ? 'grid-cols-1 md:grid-cols-3' : 'grid-cols-1 md:grid-cols-2'
                  }`}
                >
                  {activePoster.blocks.map((blk) => (
                    <div key={blk.id} className="rounded-lg border border-[#CAD7D6] bg-[#F4F7F6] p-4 space-y-2 print-avoid-break">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-[#B87F1B]">{BLOCK_LABELS[blk.kind]}</span>
                        <button
                          type="button"
                          onClick={() =>
                            saveVersionedRecord(
                              'posters',
                              {
                                ...activePoster,
                                blocks: activePoster.blocks.filter((x) => x.id !== blk.id),
                                updatedAt: new Date().toISOString(),
                              },
                              'حذف بطاقة'
                            )
                          }
                          className="text-xs text-red-600 no-print cursor-pointer"
                        >
                          حذف
                        </button>
                      </div>
                      <input
                        type="text"
                        value={blk.title}
                        onChange={(e) => handleUpdateBlock(activePoster, blk.id, { title: e.target.value })}
                        className="font-heading font-bold text-base bg-transparent w-full outline-none border-b border-transparent focus:border-[#0F4C5C]"
                      />
                      {blk.kind === 'table' && blk.tableRows ? (
                        <table className="w-full text-xs border-collapse border border-[#CAD7D6] bg-white">
                          <tbody>
                            {blk.tableRows.map((row, rIdx) => (
                              <tr key={rIdx} className={rIdx === 0 ? 'bg-[#EEF3F2] font-bold' : ''}>
                                {row.map((cell, cIdx) => (
                                  <td key={cIdx} className="border border-[#CAD7D6] p-1.5">
                                    {cell}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      ) : blk.kind === 'diagram' ? (
                        <div className="bg-white rounded border border-[#CAD7D6] p-3 text-center">
                          <svg viewBox="0 0 320 110" className="w-full h-24">
                            <rect x="10" y="35" width="85" height="40" rx="6" fill="#0F4C5C" />
                            <text x="52" y="59" textAnchor="middle" fill="#fff" fontSize="11">المدخلات</text>
                            <line x1="95" y1="55" x2="120" y2="55" stroke="#B87F1B" strokeWidth="2" />
                            <rect x="120" y="35" width="85" height="40" rx="6" fill="#B87F1B" />
                            <text x="162" y="59" textAnchor="middle" fill="#fff" fontSize="11">المعالجة</text>
                            <line x1="205" y1="55" x2="230" y2="55" stroke="#1E7E5F" strokeWidth="2" />
                            <rect x="230" y="35" width="80" height="40" rx="6" fill="#1E7E5F" />
                            <text x="270" y="59" textAnchor="middle" fill="#fff" fontSize="11">المخرجات</text>
                          </svg>
                          <textarea
                            rows={2}
                            value={blk.body}
                            onChange={(e) => handleUpdateBlock(activePoster, blk.id, { body: e.target.value })}
                            className="w-full text-xs bg-transparent mt-2 outline-none"
                          />
                        </div>
                      ) : (
                        <textarea
                          rows={3}
                          value={blk.body}
                          onChange={(e) => handleUpdateBlock(activePoster, blk.id, { body: e.target.value })}
                          className="w-full text-sm leading-relaxed bg-transparent outline-none"
                        />
                      )}
                    </div>
                  ))}
                </div>

                <div className="pt-3 border-t border-[#CAD7D6] flex items-center justify-between text-[11px] opacity-70">
                  <span>دفتر التحضير الذكي — بوستر تعليمي ({activePoster.paperSize})</span>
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
