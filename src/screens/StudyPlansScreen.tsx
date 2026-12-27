import React, { useMemo, useState } from 'react';
import { CalendarRange, Plus, Download, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { StudyPlanEntry } from '../types';
import { exportRowsToCsvBom, exportRowsToXlsx } from '../utils/exportUtils';

export const StudyPlansScreen: React.FC = () => {
  const { studyPlans, settings, saveRecord, deleteRecord, notify } = useApp();

  const [planTypeFilter, setPlanTypeFilter] = useState<'all' | StudyPlanEntry['planType']>('all');
  const [form, setForm] = useState({
    planType: 'semester' as StudyPlanEntry['planType'],
    title: '',
    subject: settings.primarySubject,
    grade: settings.gradeName,
    weekOrMonthLabel: 'الأسبوع 1',
    lessonTitle: '',
    periodsCount: 2,
    objectives: '',
  });

  const visiblePlans = useMemo(
    () =>
      studyPlans.filter(
        (p) => !p.archived && (planTypeFilter === 'all' || p.planType === planTypeFilter)
      ),
    [studyPlans, planTypeFilter]
  );

  const stats = useMemo(() => {
    const total = visiblePlans.length;
    const completed = visiblePlans.filter((p) => p.status === 'completed').length;
    const delayed = visiblePlans.filter((p) => p.status === 'delayed').length;
    return { total, completed, delayed };
  }, [visiblePlans]);

  const handleAddEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.lessonTitle.trim()) {
      notify('error', 'أدخل عنوان الدرس الموزع في الخطة.');
      return;
    }
    const now = new Date().toISOString();
    const entry: StudyPlanEntry = {
      id: `plan_${Date.now()}`,
      planType: form.planType,
      title: form.title.trim() || `خطة ${form.subject || 'المادة'}`,
      subject: form.subject.trim() || 'غير محدد',
      grade: form.grade.trim() || 'غير محدد',
      academicYear: settings.academicYear,
      semesterName: settings.semesterName,
      weekOrMonthLabel: form.weekOrMonthLabel.trim(),
      lessonTitle: form.lessonTitle.trim(),
      periodsCount: Number(form.periodsCount) || 1,
      objectives: form.objectives.trim(),
      status: 'planned',
      createdAt: now,
      updatedAt: now,
    };
    await saveRecord('studyPlans', entry);
    setForm((p) => ({ ...p, lessonTitle: '', objectives: '' }));
    notify('success', 'تمت إضافة البند إلى الخطة الدراسية.');
  };

  const handleExportXlsx = () => {
    exportRowsToXlsx(
      visiblePlans.map((p, i) => ({
        '#': i + 1,
        'نوع الخطة': p.planType === 'annual' ? 'سنوية' : p.planType === 'semester' ? 'فصلية' : 'شهرية',
        'الفترة': p.weekOrMonthLabel,
        'المادة': p.subject,
        'الصف': p.grade,
        'الدرس': p.lessonTitle,
        'عدد الحصص': p.periodsCount,
        'الأهداف': p.objectives,
        'الحالة': p.status,
      })),
      'الخطط الدراسية',
      'الخطة-الدراسية.xlsx'
    );
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-heading text-xl font-bold">مركز الخطط الدراسية</h2>
            <p className="text-xs opacity-70 mt-1">
              إدارة الخطط السنوية والفصلية والشهرية وتوزيع الدروس والحصص ومتابعة الإنجاز والتأخر.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleExportXlsx}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] text-xs cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>تصدير Excel</span>
            </button>
            <button
              type="button"
              onClick={() =>
                exportRowsToCsvBom(
                  visiblePlans.map((p) => ({
                    'الفترة': p.weekOrMonthLabel,
                    'المادة': p.subject,
                    'الدرس': p.lessonTitle,
                    'الحصص': p.periodsCount,
                    'الحالة': p.status,
                  })),
                  'الخطة-الدراسية.csv'
                )
              }
              className="px-3 py-1.5 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] text-xs cursor-pointer"
            >
              CSV
            </button>
          </div>
        </div>

        {/* Summary KPI */}
        <div className="grid grid-cols-3 gap-3 text-xs">
          <div className="p-3 rounded-lg bg-[#EEF3F2] dark:bg-[#1A2F35]">
            <p className="opacity-70">إجمالي الدروس المخططة</p>
            <p className="font-mono-num text-xl font-bold mt-1">{stats.total}</p>
          </div>
          <div className="p-3 rounded-lg bg-[#EEF3F2] dark:bg-[#1A2F35]">
            <p className="opacity-70">تم الإنجاز</p>
            <p className="font-mono-num text-xl font-bold text-[#1E7E5F] mt-1">{stats.completed}</p>
          </div>
          <div className="p-3 rounded-lg bg-[#EEF3F2] dark:bg-[#1A2F35]">
            <p className="opacity-70">متأخر عن الخطة</p>
            <p className="font-mono-num text-xl font-bold text-[#B87F1B] mt-1">{stats.delayed}</p>
          </div>
        </div>

        <form onSubmit={handleAddEntry} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm pt-2">
          <select
            value={form.planType}
            onChange={(e) => setForm((p) => ({ ...p, planType: e.target.value as StudyPlanEntry['planType'] }))}
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
          >
            <option value="annual">خطة سنوية</option>
            <option value="semester">خطة فصلية</option>
            <option value="monthly">خطة شهرية</option>
          </select>
          <input
            type="text"
            value={form.weekOrMonthLabel}
            onChange={(e) => setForm((p) => ({ ...p, weekOrMonthLabel: e.target.value }))}
            placeholder="الأسبوع / الشهر"
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
          />
          <input
            type="text"
            value={form.subject}
            onChange={(e) => setForm((p) => ({ ...p, subject: e.target.value }))}
            placeholder="المادة"
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
          />
          <input
            type="text"
            value={form.grade}
            onChange={(e) => setForm((p) => ({ ...p, grade: e.target.value }))}
            placeholder="الصف"
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
          />
          <input
            type="text"
            required
            value={form.lessonTitle}
            onChange={(e) => setForm((p) => ({ ...p, lessonTitle: e.target.value }))}
            placeholder="عنوان الدرس *"
            className="sm:col-span-2 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
          />
          <input
            type="number"
            min={1}
            value={form.periodsCount}
            onChange={(e) => setForm((p) => ({ ...p, periodsCount: Number(e.target.value) }))}
            placeholder="عدد الحصص"
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 font-mono-num"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0F4C5C] text-white px-4 py-2 text-sm font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة للخطة</span>
          </button>
          <input
            type="text"
            value={form.objectives}
            onChange={(e) => setForm((p) => ({ ...p, objectives: e.target.value }))}
            placeholder="الأهداف والملاحظات..."
            className="sm:col-span-4 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
          />
        </form>
      </div>

      {/* Filter & Plan Table */}
      <div className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-4">
        <div className="flex flex-wrap gap-1.5 p-1 bg-[#EEF3F2] dark:bg-[#1A2F35] rounded-lg w-fit">
          {[
            { id: 'all', label: 'الكل' },
            { id: 'annual', label: 'سنوية' },
            { id: 'semester', label: 'فصلية' },
            { id: 'monthly', label: 'شهرية' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setPlanTypeFilter(tab.id as typeof planTypeFilter)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                planTypeFilter === tab.id ? 'bg-[#FFFFFF] dark:bg-[#122227] font-bold text-[#0F4C5C] dark:text-[#6EC3D1]' : ''
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {visiblePlans.length === 0 ? (
          <div className="py-10 text-center opacity-65 text-sm">
            <CalendarRange className="w-8 h-8 mx-auto mb-2 opacity-50" />
            لا توجد بنود في الخطة الدراسية بعد.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-[#CAD7D6] dark:border-[#2D4850] text-xs opacity-75">
                  <th className="py-2 px-3 text-right">الفترة</th>
                  <th className="py-2 px-3 text-right">المادة / الصف</th>
                  <th className="py-2 px-3 text-right">الدرس</th>
                  <th className="py-2 px-3 text-right">الحصص</th>
                  <th className="py-2 px-3 text-right">حالة الإنجاز</th>
                  <th className="py-2 px-3 text-right">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#CAD7D6]/50 dark:divide-[#2D4850]">
                {visiblePlans.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 px-3 text-xs">{p.weekOrMonthLabel}</td>
                    <td className="py-2.5 px-3 text-xs">{p.subject} · {p.grade}</td>
                    <td className="py-2.5 px-3 font-medium">{p.lessonTitle}</td>
                    <td className="py-2.5 px-3 font-mono-num">{p.periodsCount}</td>
                    <td className="py-2.5 px-3">
                      <select
                        value={p.status}
                        onChange={(e) =>
                          saveRecord('studyPlans', {
                            ...p,
                            status: e.target.value as StudyPlanEntry['status'],
                            updatedAt: new Date().toISOString(),
                          })
                        }
                        className="rounded border border-[#CAD7D6] dark:border-[#2D4850] bg-transparent px-2 py-1 text-xs"
                      >
                        <option value="planned">مخطط</option>
                        <option value="in_progress">قيد التنفيذ</option>
                        <option value="completed">منجز</option>
                        <option value="delayed">متأخر</option>
                      </select>
                    </td>
                    <td className="py-2.5 px-3">
                      <button type="button" onClick={() => deleteRecord('studyPlans', p.id)} className="p-1 text-red-600 cursor-pointer">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
