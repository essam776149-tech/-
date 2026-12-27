import React, { useState } from 'react';
import { CheckCircle2, AlertCircle, Info, X, Download, RefreshCw } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, promptInstall } = useApp();
  const [showIosGuide, setShowIosGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => promptInstall()}
        className="flex items-center gap-1.5 rounded-lg bg-[#0F4C5C] hover:bg-[#08323D] text-white px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer"
      >
        <Download className="w-3.5 h-3.5" />
        <span>تثبيت التطبيق</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIosGuide(true)}
          className="flex items-center gap-1.5 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 hover:bg-[#EEF3F2] dark:hover:bg-[#1A2F35] transition-colors cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>تثبيت على iPhone</span>
        </button>
        {showIosGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 no-print">
            <div className="w-full max-w-sm rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6">
              <h3 className="text-lg font-bold mb-2">تثبيت التطبيق على iPhone / iPad</h3>
              <p className="text-sm leading-relaxed text-[#122328]/80 dark:text-[#EAF2F3]/80">
                1. اضغط على زر <strong>المشاركة (Share)</strong> في شريط متصفح Safari.
                <br />
                2. مرر للأسفل واختر <strong>إضافة إلى الشاشة الرئيسية (Add to Home Screen)</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIosGuide(false)}
                className="mt-4 w-full rounded-lg bg-[#0F4C5C] text-white py-2 text-sm font-medium cursor-pointer"
              >
                فهمت
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const FeedbackHost: React.FC = () => {
  const { toasts, dismissToast, swUpdateReady, applySwUpdate } = useApp();

  return (
    <>
      {swUpdateReady && (
        <div className="fixed top-4 left-4 z-50 flex items-center gap-3 rounded-lg bg-[#08323D] text-white px-4 py-2.5 text-xs shadow-lg border border-[#D9A441]/50 no-print">
          <RefreshCw className="w-4 h-4 text-[#D9A441]" />
          <span>يتوفر إصدار جديد من التطبيق دون حذف أي بيانات.</span>
          <button
            type="button"
            onClick={applySwUpdate}
            className="rounded bg-[#D9A441] text-[#08323D] px-2.5 py-1 font-bold cursor-pointer"
          >
            تحديث الآن
          </button>
        </div>
      )}

      {toasts.length > 0 && (
        <div className="fixed bottom-20 lg:bottom-5 left-4 z-50 flex flex-col gap-2 max-w-sm no-print">
          {toasts.map((t) => (
            <div
              key={t.id}
              role="status"
              className={`flex items-center justify-between gap-3 rounded-lg px-4 py-3 text-sm border shadow-sm ${
                t.type === 'success'
                  ? 'bg-[#FFFFFF] dark:bg-[#122227] border-[#1E7E5F] text-[#122328] dark:text-[#EAF2F3]'
                  : t.type === 'error'
                  ? 'bg-[#FFFFFF] dark:bg-[#122227] border-red-600 text-[#122328] dark:text-[#EAF2F3]'
                  : 'bg-[#FFFFFF] dark:bg-[#122227] border-[#0F4C5C] text-[#122328] dark:text-[#EAF2F3]'
              }`}
            >
              <div className="flex items-center gap-2.5">
                {t.type === 'success' && <CheckCircle2 className="w-4 h-4 text-[#1E7E5F] shrink-0" />}
                {t.type === 'error' && <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />}
                {t.type === 'info' && <Info className="w-4 h-4 text-[#0F4C5C] dark:text-[#6EC3D1] shrink-0" />}
                <span className="leading-snug">{t.text}</span>
              </div>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                aria-label="إغلاق التنبيه"
                className="p-1 opacity-60 hover:opacity-100 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
};
