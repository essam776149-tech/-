import React, { useState } from 'react';
import { UserX, AlertTriangle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { dbClearStore, STORE_NAMES } from '../db/indexedDb';
import { deletePersonalGeminiKey } from '../services/geminiService';

export const DeleteAccountScreen: React.FC = () => {
  const { firebaseUser, logoutGoogle, reloadAllData, notify } = useApp();
  const [confirmText, setConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);

  const handlePurgeLocalData = async () => {
    if (confirmText.trim() !== 'حذف نهائي') {
      notify('error', 'اكتب عبارة "حذف نهائي" للتأكيد.');
      return;
    }
    setDeleting(true);
    try {
      for (const store of STORE_NAMES) {
        await dbClearStore(store);
      }
      deletePersonalGeminiKey();
      localStorage.removeItem('golden_prep_last_safety_snapshot');
      if (firebaseUser) {
        await logoutGoogle();
      }
      await reloadAllData();
      setConfirmText('');
      notify('success', 'تم مسح جميع البيانات المحلية ومفتاح Gemini من هذا الجهاز.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 lg:p-8 space-y-5 text-sm leading-relaxed">
      <div className="flex items-center gap-2 border-b border-[#CAD7D6] dark:border-[#2D4850] pb-3">
        <UserX className="w-5 h-5 text-red-600" />
        <h2 className="font-heading text-xl font-bold">حذف الحساب والبيانات</h2>
      </div>

      <div className="p-4 rounded-lg bg-[#EEF3F2] dark:bg-[#1A2F35] border border-[#B87F1B]/40 flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-[#B87F1B] shrink-0 mt-0.5" />
        <div className="space-y-1 text-xs">
          <p className="font-bold">بيان شفاف حول نطاق الحذف الفعلي:</p>
          <p>
            • البيانات المحلية (IndexedDB ومفاتيح المتصفح المحلية): يتم حذفها فعلياً وبشكل فوري ونهائي من هذا المتصفح عبر الزر أدناه.
          </p>
          <p>
            • البيانات السحابية (إذا سبق لك ربط مشروع Firebase Spark خاص بك): لا يملك المتصفح صلاحية حذف حساب Firebase Auth بالكامل أو مسح مجموعات المدارس المشتركة دون إعادة مصادقة حديثة أو تدخل من وحدة تحكم Firebase Console؛ لذا يُرجى مراجعة مستنداتك في مشروعك عند الرغبة في إغلاق الحساب السحابي أو مراسلة الدعم على{' '}
            <span className="ltr-isolate font-mono-num">essam776149@gmail.com</span>.
          </p>
        </div>
      </div>

      <div className="space-y-3 pt-2">
        <label className="block text-xs font-bold">
          لحذف جميع البيانات المحلية من هذا الجهاز، اكتب <span className="text-red-600">حذف نهائي</span> ثم اضغط الزر:
        </label>
        <input
          type="text"
          value={confirmText}
          onChange={(e) => setConfirmText(e.target.value)}
          placeholder="اكتب: حذف نهائي"
          className="w-full max-w-sm rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
        />
        <div>
          <button
            type="button"
            disabled={deleting}
            onClick={handlePurgeLocalData}
            className="px-5 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold cursor-pointer"
          >
            {deleting ? 'جارٍ المسح...' : 'مسح جميع البيانات المحلية من هذا الجهاز'}
          </button>
        </div>
      </div>

      <p className="text-xs opacity-75">
        <a href="/delete-account.html" target="_blank" rel="noreferrer" className="underline text-[#0F4C5C] dark:text-[#6EC3D1]">
          فتح صفحة حذف الحساب المستقلة (/delete-account.html)
        </a>
      </p>
    </div>
  );
};
