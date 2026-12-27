import React, { useState } from 'react';
import { HardDriveDownload, Upload, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { exportFullBackupPayload, importFullBackupPayload } from '../db/indexedDb';
import { exportJsonDownload } from '../utils/exportUtils';

export const BackupRestoreScreen: React.FC = () => {
  const { reloadAllData, notify } = useApp();

  const [previewData, setPreviewData] = useState<Record<string, unknown> | null>(null);
  const [previewCounts, setPreviewCounts] = useState<{ store: string; count: number }[]>([]);
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge');
  const [confirmOverwrite, setConfirmOverwrite] = useState(false);

  const handleExportBackup = async () => {
    const payload = await exportFullBackupPayload();
    exportJsonDownload(payload, `نسخة-احتياطية-التحضير-الذهبي-${new Date().toISOString().slice(0, 10)}.json`);
    notify('success', 'تم تصدير النسخة الاحتياطية الكاملة بنجاح (دون أي مفاتيح API أو كلمات مرور).');
  };

  const handleSelectBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as Record<string, unknown>;
      if (!parsed || typeof parsed.stores !== 'object' || !parsed.version) {
        throw new Error('ملف النسخة الاحتياطية غير مكتمل أو غير متوافق.');
      }
      const storesObj = parsed.stores as Record<string, unknown[]>;
      const counts = Object.entries(storesObj).map(([store, arr]) => ({
        store,
        count: Array.isArray(arr) ? arr.length : 0,
      }));
      setPreviewData(parsed);
      setPreviewCounts(counts);
      setConfirmOverwrite(false);
      notify('info', `تم فحص ملف النسخة الاحتياطية (الإصدار ${String(parsed.version)}). راجع المعاينة قبل الاستعادة.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'ملف JSON غير صالح.');
    } finally {
      e.target.value = '';
    }
  };

  const handleExecuteRestore = async () => {
    if (!previewData) return;
    if (restoreMode === 'replace' && !confirmOverwrite) {
      notify('error', 'يرجى تأكيد الموافقة على الكتابة فوق البيانات الحالية.');
      return;
    }
    // Safety snapshot before structural replacement
    const safetySnapshot = await exportFullBackupPayload();
    try {
      localStorage.setItem('golden_prep_last_safety_snapshot', JSON.stringify(safetySnapshot));
    } catch {
      // Ignore if snapshot exceeds localStorage quota
    }

    const res = await importFullBackupPayload(previewData, restoreMode);
    await reloadAllData();
    setPreviewData(null);
    setPreviewCounts([]);
    notify(
      'success',
      `تمت استعادة البيانات بنجاح (${Object.values(res.importedCounts).reduce((a, b) => a + b, 0)} سجل).`
    );
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <section className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-4">
        <div className="flex items-center gap-2">
          <HardDriveDownload className="w-5 h-5 text-[#0F4C5C] dark:text-[#6EC3D1]" />
          <h2 className="font-heading text-xl font-bold">النسخ الاحتياطي والاستعادة الآمنة</h2>
        </div>
        <p className="text-xs opacity-75 leading-relaxed">
          احفظ نسخة احتياطية كاملة من مناهجك وكتبك وتحاضيرك وأوراق العمل والاختبارات في ملف JSON. لا تتضمن النسخة الاحتياطية أي مفاتيح API أو كلمات مرور.
        </p>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleExportBackup}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F4C5C] text-white text-sm font-semibold cursor-pointer"
          >
            <HardDriveDownload className="w-4 h-4" />
            <span>تصدير نسخة احتياطية شاملة (JSON)</span>
          </button>
          <label className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] text-sm font-medium cursor-pointer hover:bg-[#EEF3F2] dark:hover:bg-[#1A2F35]">
            <Upload className="w-4 h-4" />
            <span>اختيار ملف نسخة احتياطية للاستعادة</span>
            <input type="file" accept=".json" onChange={handleSelectBackupFile} className="hidden" />
          </label>
        </div>
      </section>

      {previewData && (
        <section className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#0F4C5C] p-6 space-y-4">
          <div className="flex items-center gap-2 text-[#1E7E5F]">
            <CheckCircle2 className="w-5 h-5" />
            <h3 className="font-heading text-lg font-bold">معاينة ما سيتم استعادته</h3>
          </div>
          <p className="text-xs opacity-75">
            التطبيق: {String(previewData.app ?? 'غير معروف')} · الإصدار: {String(previewData.version ?? '—')} · تاريخ التصدير:{' '}
            <span className="font-mono-num">{String(previewData.exportedAt ?? '').slice(0, 10)}</span>
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
            {previewCounts.map((c) => (
              <div key={c.store} className="p-2.5 rounded bg-[#EEF3F2] dark:bg-[#1A2F35] flex justify-between">
                <span>{c.store}</span>
                <strong className="font-mono-num">{c.count}</strong>
              </div>
            ))}
          </div>

          <div className="space-y-2 pt-2 text-xs">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="restoreMode"
                checked={restoreMode === 'merge'}
                onChange={() => setRestoreMode('merge')}
                className="accent-[#0F4C5C]"
              />
              <span>دمج البيانات مع السجلات الحالية (آمن — لا يحذف بياناتك الحالية)</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="restoreMode"
                checked={restoreMode === 'replace'}
                onChange={() => setRestoreMode('replace')}
                className="accent-[#0F4C5C]"
              />
              <span>استعادة كاملة (استبدال البيانات الحالية بمحتوى الملف)</span>
            </label>

            {restoreMode === 'replace' && (
              <label className="flex items-center gap-2 text-[#B87F1B] font-semibold pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmOverwrite}
                  onChange={(e) => setConfirmOverwrite(e.target.checked)}
                />
                <AlertTriangle className="w-4 h-4" />
                <span>أوافق على الكتابة فوق البيانات الحالية بعد حفظ لقطة أمان تلقائية</span>
              </label>
            )}
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleExecuteRestore}
              className="px-5 py-2 rounded-lg bg-[#1E7E5F] text-white text-sm font-semibold cursor-pointer"
            >
              تنفيذ الاستعادة الآن
            </button>
            <button
              type="button"
              onClick={() => setPreviewData(null)}
              className="px-4 py-2 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] text-sm cursor-pointer"
            >
              إلغاء
            </button>
          </div>
        </section>
      )}
    </div>
  );
};
