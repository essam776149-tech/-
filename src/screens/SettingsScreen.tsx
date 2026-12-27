import React, { useState } from 'react';
import {
  Save,
  Eye,
  EyeOff,
  Trash2,
  Upload,
  CheckCircle2,
  LogIn,
  LogOut,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { FirebaseCustomConfig, TeacherSettings, WeeklyPeriodSlot } from '../types';
import {
  deletePersonalGeminiKey,
  getSavedGeminiModel,
  getSavedPersonalGeminiKey,
  listAvailableModelsWithPersonalKey,
  maskApiKey,
  RECOMMENDED_GEMINI_MODELS,
  saveGeminiModel,
  savePersonalGeminiKey,
} from '../services/geminiService';
import { initOptionalFirebase, testFirebaseConnection } from '../services/firebaseSync';
import { ARABIC_DAYS } from '../utils/dateTime';

export const SettingsScreen: React.FC = () => {
  const {
    settings,
    updateSettings,
    firebaseUser,
    loginWithGoogle,
    logoutGoogle,
    triggerSyncNow,
    setActiveScreen,
    notify,
  } = useApp();

  const [form, setForm] = useState<TeacherSettings>(settings);
  const [geminiKeyInput, setGeminiKeyInput] = useState(() => getSavedPersonalGeminiKey());
  const [geminiModel, setGeminiModel] = useState(() => getSavedGeminiModel());
  const [availableModels, setAvailableModels] = useState<string[]>([...RECOMMENDED_GEMINI_MODELS]);
  const [showKey, setShowKey] = useState(false);
  const [fbTesting, setFbTesting] = useState(false);

  const [newSlot, setNewSlot] = useState<Omit<WeeklyPeriodSlot, 'id'>>({
    dayIndex: 0,
    periodNumber: 1,
    startTime: '07:30',
    endTime: '08:15',
    subjectName: settings.primarySubject,
    gradeName: settings.gradeName,
    sectionName: settings.sectionName,
  });

  const fbConfig: FirebaseCustomConfig = form.firebaseConfig ?? {
    enabled: false,
    apiKey: '',
    authDomain: '',
    projectId: '',
    storageBucket: '',
    messagingSenderId: '',
    appId: '',
    firestoreDatabaseId: '',
  };

  const handleSaveAll = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateSettings(form);
    notify('success', 'تم حفظ جميع الإعدادات محلياً بنجاح.');
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setForm((p) => ({ ...p, schoolLogoDataUrl: String(reader.result ?? '') }));
    reader.readAsDataURL(file);
  };

  const handleSaveGeminiKey = () => {
    savePersonalGeminiKey(geminiKeyInput);
    saveGeminiModel(geminiModel);
    notify('success', geminiKeyInput.trim() ? 'تم حفظ مفتاح Gemini الشخصي محلياً في المتصفح فقط.' : 'تم مسح مفتاح Gemini.');
  };

  const handleDeleteGeminiKey = () => {
    deletePersonalGeminiKey();
    setGeminiKeyInput('');
    notify('info', 'تم حذف مفتاح Gemini من المتصفح نهائياً.');
  };

  const handleCheckModels = async () => {
    if (!geminiKeyInput.trim()) {
      notify('error', 'أدخل مفتاح Gemini أولاً لفحص النماذج المتاحة.');
      return;
    }
    try {
      const models = await listAvailableModelsWithPersonalKey(geminiKeyInput);
      if (models.length > 0) {
        setAvailableModels(models);
        notify('success', `تم العثور على ${models.length} نموذجاً متاحاً لمفتاحك.`);
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'تعذر فحص النماذج.');
    }
  };

  const handleTestFirebase = async () => {
    setFbTesting(true);
    try {
      await updateSettings({ firebaseConfig: fbConfig });
      const init = await initOptionalFirebase(fbConfig);
      if (!init.ready || !init.db) {
        notify('error', init.error ?? 'بيانات Firebase غير مكتملة أو معطلة.');
        return;
      }
      const res = await testFirebaseConnection(init.db);
      notify(res.ok ? 'success' : 'error', res.message);
    } finally {
      setFbTesting(false);
    }
  };

  const handleAddSlot = () => {
    const slot: WeeklyPeriodSlot = { ...newSlot, id: `slot_${Date.now()}` };
    setForm((p) => ({ ...p, weeklySchedule: [...p.weeklySchedule, slot] }));
  };

  const toggleWorkDay = (dayIdx: number) => {
    setForm((p) => ({
      ...p,
      workDays: p.workDays.includes(dayIdx)
        ? p.workDays.filter((d) => d !== dayIdx)
        : [...p.workDays, dayIdx].sort(),
    }));
  };

  return (
    <form onSubmit={handleSaveAll} className="space-y-6 max-w-5xl mx-auto">
      {/* 1. Teacher & School Defaults */}
      <section className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-4">
        <h2 className="font-heading text-lg font-bold">إعدادات المعلم والمدرسة الافتراضية</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
          <input
            type="text"
            value={form.teacherName}
            onChange={(e) => setForm((p) => ({ ...p, teacherName: e.target.value }))}
            placeholder="اسم المعلم"
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
          />
          <input
            type="text"
            value={form.schoolName}
            onChange={(e) => setForm((p) => ({ ...p, schoolName: e.target.value }))}
            placeholder="اسم المدرسة"
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
          />
          <input
            type="text"
            value={form.primarySubject}
            onChange={(e) => setForm((p) => ({ ...p, primarySubject: e.target.value }))}
            placeholder="المادة الأساسية"
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
          />
          <input
            type="text"
            value={form.stageName}
            onChange={(e) => setForm((p) => ({ ...p, stageName: e.target.value }))}
            placeholder="المرحلة الدراسية"
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
          />
          <input
            type="text"
            value={form.gradeName}
            onChange={(e) => setForm((p) => ({ ...p, gradeName: e.target.value }))}
            placeholder="الصف الافتراضي"
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
          />
          <input
            type="text"
            value={form.sectionName}
            onChange={(e) => setForm((p) => ({ ...p, sectionName: e.target.value }))}
            placeholder="الشعبة الافتراضية"
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
          />
          <input
            type="text"
            value={form.academicYear}
            onChange={(e) => setForm((p) => ({ ...p, academicYear: e.target.value }))}
            placeholder="العام الدراسي"
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
          />
          <input
            type="text"
            value={form.semesterName}
            onChange={(e) => setForm((p) => ({ ...p, semesterName: e.target.value }))}
            placeholder="الفصل الدراسي"
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
          />
          <input
            type="text"
            value={form.supervisorName}
            onChange={(e) => setForm((p) => ({ ...p, supervisorName: e.target.value }))}
            placeholder="اسم المشرف التربوي"
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
          />
          <input
            type="text"
            value={form.principalName}
            onChange={(e) => setForm((p) => ({ ...p, principalName: e.target.value }))}
            placeholder="اسم مدير المدرسة"
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
          />
          <input
            type="text"
            value={form.vicePrincipalName}
            onChange={(e) => setForm((p) => ({ ...p, vicePrincipalName: e.target.value }))}
            placeholder="اسم الوكيل"
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
          />
          <input
            type="text"
            value={form.mentorName}
            onChange={(e) => setForm((p) => ({ ...p, mentorName: e.target.value }))}
            placeholder="اسم الموجه"
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
          />
          <input
            type="text"
            value={form.headOfDeptName}
            onChange={(e) => setForm((p) => ({ ...p, headOfDeptName: e.target.value }))}
            placeholder="اسم رئيس القسم"
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
          />
          <div className="flex items-center gap-2">
            <label className="text-xs shrink-0">مدة الحصة (د):</label>
            <input
              type="number"
              min={15}
              max={120}
              value={form.defaultPeriodMinutes}
              onChange={(e) => setForm((p) => ({ ...p, defaultPeriodMinutes: Number(e.target.value) }))}
              className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 font-mono-num"
            />
          </div>
          <label className="inline-flex items-center gap-2 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] px-3 py-2 text-xs cursor-pointer">
            <Upload className="w-4 h-4" />
            <span>{form.schoolLogoDataUrl ? 'تغيير شعار المدرسة' : 'رفع شعار المدرسة'}</span>
            <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
          </label>
        </div>
      </section>

      {/* 2. Appearance, Fonts, Print & Calendar */}
      <section className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-4">
        <h2 className="font-heading text-lg font-bold">المظهر والخطوط والتقويم والطباعة</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
          <div>
            <label className="block text-xs font-semibold mb-1">المظهر</label>
            <select
              value={form.themeMode}
              onChange={(e) => setForm((p) => ({ ...p, themeMode: e.target.value as TeacherSettings['themeMode'] }))}
              className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
            >
              <option value="light">فاتح</option>
              <option value="dark">داكن</option>
              <option value="auto">تلقائي (حسب النظام)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">
              حجم الخط (<span className="font-mono-num">{Math.round(form.fontScale * 100)}%</span>)
            </label>
            <input
              type="range"
              min={0.9}
              max={1.25}
              step={0.05}
              value={form.fontScale}
              onChange={(e) => setForm((p) => ({ ...p, fontScale: Number(e.target.value) }))}
              className="w-full accent-[#0F4C5C]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">إزاحة التاريخ الهجري (-2 إلى +2)</label>
            <select
              value={form.hijriOffsetDays}
              onChange={(e) => setForm((p) => ({ ...p, hijriOffsetDays: Number(e.target.value) }))}
              className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 font-mono-num"
            >
              {[-2, -1, 0, 1, 2].map((o) => (
                <option key={o} value={o}>
                  {o > 0 ? `+${o}` : o} يوم
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">لون ترويسة الطباعة</label>
            <input
              type="color"
              value={form.printHeaderColor}
              onChange={(e) => setForm((p) => ({ ...p, printHeaderColor: e.target.value }))}
              className="w-full h-10 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] cursor-pointer"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-4 text-xs pt-2">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.clock24h}
              onChange={(e) => setForm((p) => ({ ...p, clock24h: e.target.checked }))}
              className="accent-[#0F4C5C]"
            />
            <span>تفعيل نظام الساعة 24 ساعة</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.printBwMode}
              onChange={(e) => setForm((p) => ({ ...p, printBwMode: e.target.checked }))}
              className="accent-[#0F4C5C]"
            />
            <span>تفعيل الطباعة بالأبيض والأسود افتراضياً</span>
          </label>
        </div>

        {/* Workdays & Weekly Schedule */}
        <div className="pt-3 border-t border-[#CAD7D6] dark:border-[#2D4850] space-y-3">
          <p className="text-xs font-bold">أيام الدوام الأسبوعي:</p>
          <div className="flex flex-wrap gap-1.5">
            {ARABIC_DAYS.map((day, idx) => (
              <button
                key={day}
                type="button"
                onClick={() => toggleWorkDay(idx)}
                className={`px-3 py-1 rounded text-xs cursor-pointer ${
                  form.workDays.includes(idx)
                    ? 'bg-[#0F4C5C] text-white'
                    : 'border border-[#CAD7D6] dark:border-[#2D4850]'
                }`}
              >
                {day}
              </button>
            ))}
          </div>

          <p className="text-xs font-bold pt-2">الجدول الأسبوعي للحصص (لحساب الحصة الحالية والقادمة):</p>
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs">
            <select
              value={newSlot.dayIndex}
              onChange={(e) => setNewSlot((p) => ({ ...p, dayIndex: Number(e.target.value) }))}
              className="rounded border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-2 py-1.5"
            >
              {ARABIC_DAYS.map((d, idx) => (
                <option key={d} value={idx}>{d}</option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              max={10}
              value={newSlot.periodNumber}
              onChange={(e) => setNewSlot((p) => ({ ...p, periodNumber: Number(e.target.value) }))}
              placeholder="الحصة"
              className="rounded border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-2 py-1.5 font-mono-num"
            />
            <input
              type="time"
              value={newSlot.startTime}
              onChange={(e) => setNewSlot((p) => ({ ...p, startTime: e.target.value }))}
              className="rounded border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-2 py-1.5 font-mono-num"
            />
            <input
              type="time"
              value={newSlot.endTime}
              onChange={(e) => setNewSlot((p) => ({ ...p, endTime: e.target.value }))}
              className="rounded border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-2 py-1.5 font-mono-num"
            />
            <input
              type="text"
              value={newSlot.subjectName}
              onChange={(e) => setNewSlot((p) => ({ ...p, subjectName: e.target.value }))}
              placeholder="المادة"
              className="rounded border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-2 py-1.5"
            />
            <button
              type="button"
              onClick={handleAddSlot}
              className="inline-flex items-center justify-center gap-1 rounded bg-[#1E7E5F] text-white px-2 py-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>إضافة</span>
            </button>
          </div>
          {form.weeklySchedule.length > 0 && (
            <div className="space-y-1 max-h-36 overflow-y-auto text-xs">
              {form.weeklySchedule.map((sl) => (
                <div key={sl.id} className="flex items-center justify-between p-2 rounded bg-[#EEF3F2] dark:bg-[#1A2F35]">
                  <span>
                    {ARABIC_DAYS[sl.dayIndex]} · الحصة {sl.periodNumber} ({sl.startTime} - {sl.endTime}) · {sl.subjectName}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setForm((p) => ({ ...p, weeklySchedule: p.weeklySchedule.filter((x) => x.id !== sl.id) }))
                    }
                    className="text-red-600 cursor-pointer"
                  >
                    حذف
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 3. Optional Personal Gemini API Key */}
      <section className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-4">
        <h2 className="font-heading text-lg font-bold">مفتاح Gemini الشخصي الاختياري (AI)</h2>
        <p className="text-xs leading-relaxed opacity-80">
          يعمل التطبيق بالكامل في الوضع الأساسي دون أي مفتاح. في حال رغبتك بتفعيل المساعدة الذكية الاختيارية، يمكنك إدخال مفتاحك الشخصي هنا، مع ملاحظة ما يلي:
          يُحفظ المفتاح محلياً في متصفحك فقط ولا يُرسل إلى Firestore ولا يُضمَّن في النسخ الاحتياطية؛ أي مفتاح مخزن في المتصفح يمكن استخراجه من الجهاز نفسه لذا تتحمل مسؤولية حمايته، كما تخضع الحصص المجانية لحدود مزود الخدمة وليست غير محدودة.
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[240px]">
            <input
              type={showKey ? 'text' : 'password'}
              value={geminiKeyInput}
              onChange={(e) => setGeminiKeyInput(e.target.value)}
              placeholder="أدخل مفتاح Gemini API الشخصي (اختياري)..."
              className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm ltr-isolate text-right"
            />
            <button
              type="button"
              onClick={() => setShowKey((s) => !s)}
              className="absolute left-2.5 top-2.5 opacity-60 cursor-pointer"
              aria-label="إظهار أو إخفاء المفتاح"
            >
              {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          <select
            value={geminiModel}
            onChange={(e) => setGeminiModel(e.target.value)}
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-xs ltr-isolate"
          >
            {availableModels.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleSaveGeminiKey}
            className="px-3.5 py-2 rounded-lg bg-[#0F4C5C] text-white text-xs font-semibold cursor-pointer"
          >
            حفظ المفتاح محلياً
          </button>
          <button
            type="button"
            onClick={handleCheckModels}
            className="px-3 py-2 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] text-xs cursor-pointer"
          >
            فحص النماذج المتاحة
          </button>
          {geminiKeyInput && (
            <button
              type="button"
              onClick={handleDeleteGeminiKey}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-red-600 text-red-600 text-xs cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>حذف المفتاح</span>
            </button>
          )}
        </div>
        {geminiKeyInput && !showKey && (
          <p className="text-xs opacity-70 font-mono-num">المفتاح المحفوظ حالياً: {maskApiKey(geminiKeyInput)}</p>
        )}
      </section>

      {/* 4. Optional Firebase Spark & Sync */}
      <section className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-heading text-lg font-bold">إعدادات Firebase Spark والمزامنة الاختيارية</h2>
          <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={fbConfig.enabled}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  firebaseConfig: { ...fbConfig, enabled: e.target.checked },
                }))
              }
              className="accent-[#0F4C5C]"
            />
            <span>تفعيل ربط Firebase Spark</span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs ltr-isolate">
          {(
            [
              { key: 'projectId', label: 'projectId' },
              { key: 'apiKey', label: 'apiKey' },
              { key: 'authDomain', label: 'authDomain' },
              { key: 'appId', label: 'appId' },
              { key: 'messagingSenderId', label: 'messagingSenderId' },
              { key: 'firestoreDatabaseId', label: 'firestoreDatabaseId (اختياري)' },
            ] as const
          ).map((f) => (
            <input
              key={f.key}
              type={f.key === 'apiKey' ? 'password' : 'text'}
              value={fbConfig[f.key] ?? ''}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  firebaseConfig: { ...fbConfig, [f.key]: e.target.value },
                }))
              }
              placeholder={f.label}
              className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
            />
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="button"
            disabled={fbTesting}
            onClick={handleTestFirebase}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] text-xs cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{fbTesting ? 'جارٍ الفحص...' : 'فحص اتصال Firestore'}</span>
          </button>

          {!firebaseUser ? (
            <button
              type="button"
              onClick={loginWithGoogle}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F4C5C] text-white text-xs font-semibold cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>تسجيل الدخول بحساب Google</span>
            </button>
          ) : (
            <>
              <span className="text-xs text-[#1E7E5F] font-semibold">
                مسجل: {firebaseUser.email || firebaseUser.displayName}
              </span>
              <button
                type="button"
                onClick={triggerSyncNow}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1E7E5F] text-white text-xs cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>مزامنة الآن</span>
              </button>
              <button
                type="button"
                onClick={logoutGoogle}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-600 text-red-600 text-xs cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>تسجيل الخروج</span>
              </button>
            </>
          )}

          <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={form.autoSyncEnabled}
              onChange={(e) => setForm((p) => ({ ...p, autoSyncEnabled: e.target.checked }))}
              className="accent-[#0F4C5C]"
            />
            <span>مزامنة تلقائية عند عودة الاتصال</span>
          </label>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setActiveScreen('backup')}
          className="px-4 py-2.5 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] text-sm cursor-pointer"
        >
          الانتقال إلى النسخ الاحتياطي والاستعادة
        </button>

        <button
          type="submit"
          className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[#0F4C5C] hover:bg-[#08323D] text-white text-sm font-semibold cursor-pointer"
        >
          <Save className="w-4 h-4" />
          <span>حفظ جميع الإعدادات</span>
        </button>
      </div>
    </form>
  );
};
