import React, { useMemo, useState } from 'react';
import {
  Archive,
  Search,
  RotateCcw,
  CopyPlus,
  Trash2,
  FolderOpen,
  Download,
  History,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { ScreenId } from '../types';
import { exportJsonDownload } from '../utils/exportUtils';
import type { StoreName } from '../db/indexedDb';

type ArchiveCategory =
  | 'all'
  | 'lessonPreps'
  | 'worksheets'
  | 'posters'
  | 'conceptMaps'
  | 'summaries'
  | 'exams'
  | 'studyPlans';

interface ArchiveRow {
  id: string;
  store: StoreName;
  categoryLabel: string;
  title: string;
  subtitle: string;
  archived: boolean;
  updatedAt: string;
  targetScreen: ScreenId;
  raw: Record<string, unknown>;
}

export const ArchiveScreen: React.FC = () => {
  const {
    lessonPreps,
    worksheets,
    posters,
    conceptMaps,
    summaries,
    exams,
    studyPlans,
    artifactVersions,
    saveRecord,
    restoreArtifactVersion,
    deleteRecord,
    setActivePrepId,
    setActiveScreen,
    notify,
  } = useApp();

  const [category, setCategory] = useState<ArchiveCategory>('all');
  const [query, setQuery] = useState('');
  const [archiveFilter, setArchiveFilter] = useState<'all' | 'active' | 'archived'>('all');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [historyRow, setHistoryRow] = useState<ArchiveRow | null>(null);

  const allRows = useMemo<ArchiveRow[]>(() => {
    const rows: ArchiveRow[] = [
      ...lessonPreps.map((p) => ({
        id: p.id,
        store: 'lessonPreps' as const,
        categoryLabel: 'تحضير درس',
        title: p.lessonTitle || 'تحضير بدون عنوان',
        subtitle: `${p.subject || '—'} · ${p.grade || '—'}`,
        archived: Boolean(p.archived),
        updatedAt: p.updatedAt,
        targetScreen: 'prep-editor' as const,
        raw: p as unknown as Record<string, unknown>,
      })),
      ...worksheets.map((w) => ({
        id: w.id,
        store: 'worksheets' as const,
        categoryLabel: 'ورقة عمل / نموذج إجابة',
        title: w.title,
        subtitle: `${w.subject} · ${w.questions.length} أسئلة`,
        archived: Boolean(w.archived),
        updatedAt: w.updatedAt,
        targetScreen: 'worksheets' as const,
        raw: w as unknown as Record<string, unknown>,
      })),
      ...posters.map((p) => ({
        id: p.id,
        store: 'posters' as const,
        categoryLabel: 'بوستر تعليمي',
        title: p.title,
        subtitle: `${p.subject} · ${p.paperSize}`,
        archived: Boolean(p.archived),
        updatedAt: p.updatedAt,
        targetScreen: 'posters' as const,
        raw: p as unknown as Record<string, unknown>,
      })),
      ...conceptMaps.map((m) => ({
        id: m.id,
        store: 'conceptMaps' as const,
        categoryLabel: 'خريطة مفاهيم',
        title: m.title,
        subtitle: `${m.subject} · ${m.nodes.length} عقد`,
        archived: Boolean(m.archived),
        updatedAt: m.updatedAt,
        targetScreen: 'concept-maps' as const,
        raw: m as unknown as Record<string, unknown>,
      })),
      ...summaries.map((s) => ({
        id: s.id,
        store: 'summaries' as const,
        categoryLabel: 'ملخص تعليمي',
        title: s.title,
        subtitle: `${s.subject} · ${s.mode === 'comprehensive' ? 'شامل' : 'مركز'}`,
        archived: Boolean(s.archived),
        updatedAt: s.updatedAt,
        targetScreen: 'summaries' as const,
        raw: s as unknown as Record<string, unknown>,
      })),
      ...exams.map((ex) => ({
        id: ex.id,
        store: 'exams' as const,
        categoryLabel: 'اختبار ومفتاح إجابة',
        title: ex.title,
        subtitle: `${ex.subject} · ${ex.totalMarks} درجة`,
        archived: Boolean(ex.archived),
        updatedAt: ex.updatedAt,
        targetScreen: 'exams' as const,
        raw: ex as unknown as Record<string, unknown>,
      })),
      ...studyPlans.map((sp) => ({
        id: sp.id,
        store: 'studyPlans' as const,
        categoryLabel: 'خطة دراسية',
        title: sp.lessonTitle,
        subtitle: `${sp.subject} · ${sp.weekOrMonthLabel}`,
        archived: Boolean(sp.archived),
        updatedAt: sp.updatedAt,
        targetScreen: 'study-plans' as const,
        raw: sp as unknown as Record<string, unknown>,
      })),
    ];

    const q = query.trim().toLowerCase();
    return rows
      .filter((r) => (category === 'all' ? true : r.store === category))
      .filter((r) =>
        archiveFilter === 'all' ? true : archiveFilter === 'archived' ? r.archived : !r.archived
      )
      .filter((r) =>
        !q ? true : r.title.toLowerCase().includes(q) || r.subtitle.toLowerCase().includes(q) || r.categoryLabel.includes(q)
      )
      .sort((a, b) =>
        sortDir === 'desc' ? b.updatedAt.localeCompare(a.updatedAt) : a.updatedAt.localeCompare(b.updatedAt)
      );
  }, [
    lessonPreps,
    worksheets,
    posters,
    conceptMaps,
    summaries,
    exams,
    studyPlans,
    category,
    query,
    archiveFilter,
    sortDir,
  ]);

  const versionsForHistory = useMemo(() => {
    if (!historyRow) return [];
    return artifactVersions
      .filter((v) => v.storeName === historyRow.store && v.recordId === historyRow.id)
      .sort((a, b) => b.versionNumber - a.versionNumber);
  }, [historyRow, artifactVersions]);

  const handleOpen = (row: ArchiveRow) => {
    if (row.store === 'lessonPreps') setActivePrepId(row.id);
    setActiveScreen(row.targetScreen);
  };

  const handleDuplicate = async (row: ArchiveRow) => {
    const now = new Date().toISOString();
    const copy = {
      ...row.raw,
      id: `${row.store}_${Date.now()}`,
      archived: false,
      createdAt: now,
      updatedAt: now,
    } as { id: string };
    await saveRecord(row.store, copy);
    notify('success', `تم تكرار "${row.title}".`);
  };

  const handleToggleArchive = async (row: ArchiveRow) => {
    await saveRecord(row.store, {
      ...row.raw,
      id: row.id,
      archived: !row.archived,
      updatedAt: new Date().toISOString(),
    });
    notify('info', row.archived ? 'تمت استعادة الملف.' : 'تم نقل الملف إلى الأرشيف.');
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-heading text-xl font-bold">أرشيف التحاضير وسجل الإصدارات الشامل</h2>
            <p className="text-xs opacity-70 mt-1">
              وصول فوري دون إنترنت إلى كافة التحاضير وأوراق العمل ونماذج الإجابة والبوسترات والخرائط والملخصات والاختبارات مع سجل الإصدارات واستعادة أي نسخة سابقة دون حذف.
            </p>
          </div>
          <span className="font-mono-num text-xs font-bold px-3 py-1 rounded bg-[#EEF3F2] dark:bg-[#1A2F35]">
            {allRows.length} عنصر
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute right-3 top-2.5 opacity-50" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="بحث فوري في كل المخرجات..."
              className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] pr-9 pl-3 py-2"
            />
          </div>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as ArchiveCategory)}
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
          >
            <option value="all">جميع الأقسام</option>
            <option value="lessonPreps">التحاضير</option>
            <option value="worksheets">أوراق العمل ونماذج الإجابة</option>
            <option value="posters">البوسترات</option>
            <option value="conceptMaps">خرائط المفاهيم</option>
            <option value="summaries">الملخصات</option>
            <option value="exams">الاختبارات</option>
            <option value="studyPlans">الخطط الدراسية</option>
          </select>
          <select
            value={archiveFilter}
            onChange={(e) => setArchiveFilter(e.target.value as typeof archiveFilter)}
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
          >
            <option value="all">الكل (النشط والمؤرشف)</option>
            <option value="active">النشط فقط</option>
            <option value="archived">المؤرشف فقط</option>
          </select>
          <select
            value={sortDir}
            onChange={(e) => setSortDir(e.target.value as 'desc' | 'asc')}
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
          >
            <option value="desc">الأحدث أولاً</option>
            <option value="asc">الأقدم أولاً</option>
          </select>
        </div>
      </div>

      <div className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6">
        {allRows.length === 0 ? (
          <div className="py-12 text-center opacity-65 text-sm">
            <Archive className="w-9 h-9 mx-auto mb-2 opacity-50" />
            لا توجد مخرجات محفوظة مطابقة حالياً.
          </div>
        ) : (
          <div className="divide-y divide-[#CAD7D6]/60 dark:divide-[#2D4850]">
            {allRows.map((row) => {
              const key = `${row.store}_${row.id}`;
              const verCount = artifactVersions.filter(
                (v) => v.storeName === row.store && v.recordId === row.id
              ).length;
              return (
                <div key={key} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-xs opacity-70">
                      <span className="font-bold text-[#0F4C5C] dark:text-[#6EC3D1]">{row.categoryLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">{row.updatedAt.slice(0, 10)}</span>
                      {verCount > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#1E7E5F] font-semibold font-mono-num">{verCount} نسخ محفوظة</span>
                        </>
                      )}
                      {row.archived && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#B87F1B]">مؤرشف</span>
                        </>
                      )}
                    </div>
                    <p className="font-semibold text-sm mt-0.5 truncate">{row.title}</p>
                    <p className="text-xs opacity-70">{row.subtitle}</p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpen(row)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#CAD7D6] dark:border-[#2D4850] text-xs cursor-pointer"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      <span>فتح</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setHistoryRow(row)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#CAD7D6] dark:border-[#2D4850] text-xs cursor-pointer"
                      title="سجل الإصدارات"
                    >
                      <History className="w-3.5 h-3.5" />
                      <span>الإصدارات ({verCount})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicate(row)}
                      className="p-1.5 rounded hover:bg-[#EEF3F2] dark:hover:bg-[#1A2F35] cursor-pointer"
                      title="تكرار"
                    >
                      <CopyPlus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => exportJsonDownload(row.raw, `${row.title}.json`)}
                      className="p-1.5 rounded hover:bg-[#EEF3F2] dark:hover:bg-[#1A2F35] cursor-pointer"
                      title="تصدير JSON"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleArchive(row)}
                      className="p-1.5 rounded hover:bg-[#EEF3F2] dark:hover:bg-[#1A2F35] cursor-pointer"
                      title={row.archived ? 'استعادة' : 'أرشفة'}
                    >
                      {row.archived ? <RotateCcw className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
                    </button>
                    {confirmDeleteKey === key ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            deleteRecord(row.store, row.id);
                            setConfirmDeleteKey(null);
                          }}
                          className="px-2 py-1 rounded bg-red-600 text-white text-[11px] cursor-pointer"
                        >
                          تأكيد
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(null)}
                          className="px-2 py-1 rounded border text-[11px] cursor-pointer"
                        >
                          إلغاء
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteKey(key)}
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
      </div>

      {/* Version History Modal */}
      {historyRow && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-[#CAD7D6] dark:border-[#2D4850] pb-3">
              <div>
                <h3 className="font-heading font-bold text-base">سجل الإصدارات: {historyRow.title}</h3>
                <p className="text-xs opacity-70">{historyRow.categoryLabel} — استعد أي إصدار دون حذف النسخة الحالية</p>
              </div>
              <button type="button" onClick={() => setHistoryRow(null)} className="p-1 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2">
              {versionsForHistory.length === 0 ? (
                <p className="text-xs opacity-70 text-center py-8">
                  لا توجد لقطات إصدارات مسجلة لهذا العنصر بعد. يتم حفظ الإصدار تلقائياً عند كل تعديل أو اعتماد.
                </p>
              ) : (
                versionsForHistory.map((ver) => (
                  <div
                    key={ver.id}
                    className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <p className="font-bold text-[#0F4C5C] dark:text-[#6EC3D1]">
                        الإصدار #{ver.versionNumber} — {ver.label}
                      </p>
                      <p className="opacity-70">
                        بواسطة: {ver.savedBy} · <span className="font-mono-num">{ver.createdAt.replace('T', ' ').slice(0, 16)}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await restoreArtifactVersion(ver.id);
                        setHistoryRow(null);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#1E7E5F] text-white font-semibold cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>استعادة هذا الإصدار</span>
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
