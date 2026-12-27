import React from 'react';
import { BarChart3, Download, Printer } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { exportRowsToCsvBom, exportRowsToXlsx, triggerPrintDocument } from '../utils/exportUtils';

export const ReportsScreen: React.FC = () => {
  const {
    lessonPreps,
    worksheets,
    posters,
    conceptMaps,
    summaries,
    exams,
    questionBanks,
    studyPlans,
    books,
    settings,
  } = useApp();

  const prepStatuses = [
    { label: 'مسودة', count: lessonPreps.filter((p) => p.workflowStatus === 'draft').length },
    { label: 'بانتظار المشرف', count: lessonPreps.filter((p) => p.workflowStatus === 'pending_supervisor').length },
    { label: 'معاد للتعديل', count: lessonPreps.filter((p) => p.workflowStatus === 'returned_for_edit').length },
    { label: 'معتمد من المشرف', count: lessonPreps.filter((p) => p.workflowStatus === 'approved_supervisor').length },
    { label: 'معتمد من الإدارة', count: lessonPreps.filter((p) => p.workflowStatus === 'approved_admin').length },
  ];

  const reportRows = [
    { 'القسم': 'التحاضير التربوية', 'العدد': lessonPreps.length },
    { 'القسم': 'الكتب والمراجع', 'العدد': books.length },
    { 'القسم': 'أوراق العمل', 'العدد': worksheets.length },
    { 'القسم': 'البوسترات التعليمية', 'العدد': posters.length },
    { 'القسم': 'خرائط المفاهيم', 'العدد': conceptMaps.length },
    { 'القسم': 'الملخصات التعليمية', 'العدد': summaries.length },
    { 'القسم': 'الاختبارات', 'العدد': exams.length },
    { 'القسم': 'بنك الأسئلة', 'العدد': questionBanks.length },
    { 'القسم': 'بنود الخطط الدراسية', 'العدد': studyPlans.length },
  ];

  const completedPlans = studyPlans.filter((p) => p.status === 'completed').length;
  const planRate = studyPlans.length > 0 ? Math.round((completedPlans / studyPlans.length) * 100) : 0;

  return (
    <div className="space-y-6 print-only-container">
      <div className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-[#0F4C5C] dark:text-[#6EC3D1]" />
          <div>
            <h2 className="font-heading text-xl font-bold">التقارير والإحصائيات</h2>
            <p className="text-xs opacity-70">إحصائيات حقيقية محسوبة مباشرة من قاعدة بياناتك المحلية دون أرقام وهمية.</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 no-print">
          <button
            type="button"
            onClick={() => exportRowsToXlsx(reportRows, 'التقرير الشامل', 'تقرير-التحضير-الذهبي.xlsx')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] text-xs cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>تصدير Excel</span>
          </button>
          <button
            type="button"
            onClick={() => exportRowsToCsvBom(reportRows, 'تقرير-التحضير-الذهبي.csv')}
            className="px-3 py-1.5 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] text-xs cursor-pointer"
          >
            CSV
          </button>
          <button
            type="button"
            onClick={() => triggerPrintDocument('A4', settings.printBwMode)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0F4C5C] text-white text-xs font-semibold cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>طباعة / PDF</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-4">
          <h3 className="font-heading text-base font-bold">توزيع حالات التحاضير</h3>
          <div className="space-y-3">
            {prepStatuses.map((st) => {
              const pct = lessonPreps.length > 0 ? Math.round((st.count / lessonPreps.length) * 100) : 0;
              return (
                <div key={st.label} className="space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span>{st.label}</span>
                    <span className="font-mono-num">{st.count} ({pct}%)</span>
                  </div>
                  <div className="h-2 rounded-full bg-[#EEF3F2] dark:bg-[#1A2F35] overflow-hidden">
                    <div className="h-full bg-[#0F4C5C] dark:bg-[#6EC3D1]" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="pt-3 border-t border-[#CAD7D6] dark:border-[#2D4850] text-xs flex justify-between">
            <span>نسبة إنجاز الخطط الدراسية</span>
            <strong className="font-mono-num text-[#1E7E5F]">{planRate}% ({completedPlans} / {studyPlans.length})</strong>
          </div>
        </section>

        <section className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-3">
          <h3 className="font-heading text-base font-bold">جرد المخرجات التعليمية</h3>
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-[#CAD7D6] dark:border-[#2D4850] text-xs opacity-70">
                <th className="py-2 text-right">القسم</th>
                <th className="py-2 text-left">الإجمالي</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#CAD7D6]/50 dark:divide-[#2D4850]">
              {reportRows.map((row) => (
                <tr key={row['القسم']}>
                  <td className="py-2">{row['القسم']}</td>
                  <td className="py-2 text-left font-mono-num font-bold">{row['العدد']}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  );
};
