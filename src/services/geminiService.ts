import { GoogleGenAI } from '@google/genai';

const LOCAL_GEMINI_KEY_STORAGE = 'golden_prep_personal_gemini_key_v1';
const LOCAL_GEMINI_MODEL_STORAGE = 'golden_prep_personal_gemini_model_v1';

// Valid supported models verified in Gemini API skill
export const RECOMMENDED_GEMINI_MODELS = [
  'gemini-helium',
  'gemini-4-hydrogen',
  'gemini-3.5-flash-lite',
] as const;

export function getSavedPersonalGeminiKey(): string {
  try {
    return localStorage.getItem(LOCAL_GEMINI_KEY_STORAGE) ?? '';
  } catch {
    return '';
  }
}

export function savePersonalGeminiKey(key: string): void {
  try {
    const trimmed = key.trim();
    if (trimmed) {
      localStorage.setItem(LOCAL_GEMINI_KEY_STORAGE, trimmed);
    } else {
      localStorage.removeItem(LOCAL_GEMINI_KEY_STORAGE);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function deletePersonalGeminiKey(): void {
  try {
    localStorage.removeItem(LOCAL_GEMINI_KEY_STORAGE);
  } catch {
    // Ignore
  }
}

export function getSavedGeminiModel(): string {
  try {
    return localStorage.getItem(LOCAL_GEMINI_MODEL_STORAGE) || 'gemini-helium';
  } catch {
    return 'gemini-helium';
  }
}

export function saveGeminiModel(model: string): void {
  try {
    localStorage.setItem(LOCAL_GEMINI_MODEL_STORAGE, model.trim() || 'gemini-helium');
  } catch {
    // Ignore
  }
}

export function maskApiKey(key: string): string {
  if (!key) return '';
  if (key.length <= 8) return '••••••••';
  return `${key.slice(0, 4)}••••••••••••${key.slice(-4)}`;
}

export async function listAvailableModelsWithPersonalKey(apiKey: string): Promise<string[]> {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey.trim())}`
  );
  if (!res.ok) {
    throw new Error(`تعذر التحقق من النماذج المتاحة (${res.status})`);
  }
  const data = (await res.json()) as { models?: { name: string; supportedGenerationMethods?: string[] }[] };
  return (data.models ?? [])
    .filter((m) => (m.supportedGenerationMethods ?? []).length > 0)
    .map((m) => m.name.replace(/^models\//, ''));
}

export interface GeminiAssistResult {
  usedAi: boolean;
  text: string;
  error?: string;
}

export async function runOptionalGeminiAssist(prompt: string, systemInstruction: string): Promise<GeminiAssistResult> {
  const key = getSavedPersonalGeminiKey();
  if (!key) {
    return {
      usedAi: false,
      text: '',
      error: 'لا يوجد مفتاح Gemini شخصي محفوظ. يعمل التطبيق في الوضع الأساسي المحلي دون AI.',
    };
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      usedAi: false,
      text: '',
      error: 'الجهاز غير متصل بالإنترنت. تم استخدام الوضع المحلي دون AI.',
    };
  }

  try {
    const ai = new GoogleGenAI({ apiKey: key });
    const model = getSavedGeminiModel();
    const interaction = await ai.interactions.create({
      model,
      input: prompt,
      system_instruction: systemInstruction,
      store: false,
    });
    const text = interaction.output_text?.trim() ?? '';
    if (!text) {
      return { usedAi: false, text: '', error: 'لم يرجع النموذج نصاً، تم الإبقاء على الوضع المحلي.' };
    }
    return { usedAi: true, text };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      usedAi: false,
      text: '',
      error: `تعذر الاتصال بـ Gemini API أو نفدت الحصة (${msg}). يمكنك متابعة العمل بالوضع المحلي بالكامل.`,
    };
  }
}
