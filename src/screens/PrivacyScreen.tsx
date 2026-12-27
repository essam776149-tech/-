import React from 'react';
import { Lock } from 'lucide-react';

export const PrivacyScreen: React.FC = () => {
  return (
    <div className="max-w-4xl mx-auto rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 lg:p-8 space-y-5 leading-relaxed text-sm">
      <div className="flex items-center gap-2 border-b border-[#CAD7D6] dark:border-[#2D4850] pb-3">
        <Lock className="w-5 h-5 text-[#0F4C5C] dark:text-[#6EC3D1]" />
        <h2 className="font-heading text-xl font-bold">سياسة الخصوصية — دفتر التحضير الذكي (2.0.0)</h2>
      </div>

      <section className="space-y-2">
        <h3 className="font-heading font-bold text-base">1. مبدأ التخزين المحلي أولاً</h3>
        <p>
          يعمل «دفتر التحضير الذكي» افتراضياً على جهازك مباشرة باستخدام قاعدة بيانات المتصفح المحلية (IndexedDB)، ولا يفرض عليك إنشاء حساب أو رفع مناهجك وكتبك أو تحاضيرك إلى أي خادم خارجي.
        </p>
      </section>

      <section className="space-y-2">
        <h3 className="font-heading font-bold text-base">2. المزامنة السحابية الاختيارية</h3>
        <p>
          إذا قرر المستخدم ربط مشروعه الخاص في Firebase Spark وتفعيل المزامنة السحابية وتسجيل الدخول بحساب Google، تُخزَّن بيانات التحاضير والمناهج في قاعدة بيانات مشروعه وفق قواعد أمان Firestore Rules التي تقصر الوصول على صاحب الحساب أو المدرسة المخولة.
        </p>
      </section>

      <section className="space-y-2">
        <h3 className="font-heading font-bold text-base">3. مفاتيح الذكاء الاصطناعي الشخصية</h3>
        <p>
          عند إدخال مفتاح Gemini API شخصي في الإعدادات، يُخزَّن المفتاح محلياً في المتصفح فقط ولا يُرسل إلى Firestore ولا يُضمَّن في ملفات النسخ الاحتياطي.
        </p>
      </section>

      <section className="space-y-2">
        <h3 className="font-heading font-bold text-base">4. بريد الدعم والامتثال</h3>
        <p>
          للاستفسارات المتعلقة بالخصوصية أو الدعم الفني:{' '}
          <a href="mailto:essam776149@gmail.com" className="text-[#0F4C5C] dark:text-[#6EC3D1] underline ltr-isolate">
            essam776149@gmail.com
          </a>
          {' · '}
          <a href="/privacy.html" target="_blank" rel="noreferrer" className="text-[#0F4C5C] dark:text-[#6EC3D1] underline">
            فتح النسخة المستقلة القابلة للربط الخارجي
          </a>
        </p>
      </section>
    </div>
  );
};
