# دليل النشر المجاني وإعادة التحزيم عبر PWABuilder

## 1. النشر الأساسي عبر Firebase Hosting (خطة Spark المجانية)
يتوافق المشروع بالكامل مع خطة **Firebase Spark** المجانية (ملفات ثابتة في `dist/` + Firestore قواعد العميل دون Cloud Functions أو خوادم مدفوعة).

### خطوات النشر:
1. أنشئ مشروعاً في [Firebase Console](https://console.firebase.google.com/) (خطة Spark المجانية دون بطاقة بنكية).
2. ثبت أداة Firebase CLI وسجل الدخول من جهازك:
   ```bash
   npm install -g firebase-tools
   firebase login
   ```
3. اربط المشروع وابنِ حزمة الإنتاج:
   ```bash
   firebase use --add
   npm run build
   ```
4. انشر الاستضافة وقواعد الأمان والفهارس:
   ```bash
   firebase deploy --only hosting,firestore:rules,firestore:indexes
   ```
5. ستحصل على رابط HTTPS عام بصيغة `https://<project-id>.web.app`.

## 2. خطة النشر البديلة المجانية (دون بطاقة بنكية)
في حال تعذر استخدام Firebase Hosting في منطقتك، يمكن نشر مجلد `dist/` على أي استضافة ملفات ثابتة مجانية تدعم HTTPS وPWA SPA routing:
- **Cloudflare Pages** (مجاني، HTTPS تلقائي، عرض نطاق غير محدود، أضف قاعدة إعادة التوجيه للمسار `/index.html`).
- **GitHub Pages** أو **Netlify Starter** (مجاني للملفات الثابتة مع HTTPS تلقائي).

## 3. إعادة التحزيم لتطبيق Android عبر PWABuilder
- **اسم التطبيق**: دفتر التحضير الذكي
- **مشروع Firebase المربوط**: `gen-lang-client-0008805412` (قاعدة البيانات: `ai-studio-goldenlessonprep-c751d2fa-dbc9-4f75-a880-0ec2f13feb7b` — تم نشر `firestore.rules` بالفعل)
- **معرف الحزمة المعتمد**: `com.aistudio.smartlessonprep.dkmrvp`
- **المتطلبات**:
  1. افتح [PWABuilder](https://www.pwabuilder.com/) وأدخل رابط HTTPS العام المنشور للتطبيق.
  2. اختر **Package for Stores → Android (TWA)**.
  3. أدخل معرف الحزمة `com.aistudio.smartlessonprep.dkmrvp` وقم بتوليد حزمة Android (APK / AAB).
  4. استخرج بصمة الشهادة **SHA-256** من ملف التوقيع (`keytool -list -v -keystore your.keystore`).
  5. ضع البصمة الحقيقية في ملف `public/.well-known/assetlinks.json` مكان `REPLACE_WITH_REAL_RELEASE_KEYSTORE_SHA256_FINGERPRINT` وأعد النشر حتى يصبح رابط `https://<domain>/.well-known/assetlinks.json` متاحاً للتحقق من TWA.
