import type { WeeklyPeriodSlot, YemenOccasion } from '../types';

export const YEMEN_TIMEZONE = 'Asia/Aden';

export const ARABIC_DAYS = [
  'الأحد',
  'الاثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة',
  'السبت',
];

export const DEFAULT_YEMEN_OCCASIONS: YemenOccasion[] = [
  {
    id: 'occ_friday',
    title: 'جمعة مباركة',
    category: 'religious',
    calendarType: 'weekly',
    monthDay: '5',
    greetingMessage: 'جمعة مباركة طيبة، نسأل الله لكم ولطلابكم التوفيق والسداد والبركة في العلم والعمل.',
    enabled: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'occ_sept26',
    title: 'ذكرى ثورة 26 سبتمبر المجيدة',
    category: 'national',
    calendarType: 'gregorian',
    monthDay: '09-26',
    greetingMessage: 'أطيب التهاني بمناسبة ذكرى ثورة 26 سبتمبر المجيدة، أدام الله على اليمن الأمن والعلم والازدهار.',
    enabled: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'occ_oct14',
    title: 'ذكرى ثورة 14 أكتوبر المجيدة',
    category: 'national',
    calendarType: 'gregorian',
    monthDay: '10-14',
    greetingMessage: 'كل عام واليمن بخير بمناسبة ذكرى ثورة 14 أكتوبر المجيدة، تحية فخر لكل معلم يبني الأجيال.',
    enabled: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'occ_nov30',
    title: 'عيد الاستقلال 30 نوفمبر',
    category: 'national',
    calendarType: 'gregorian',
    monthDay: '11-30',
    greetingMessage: 'تهانينا بمناسبة عيد الاستقلال المجيد 30 نوفمبر، متمنين لمسيرتنا التعليمية مزيداً من التقدم.',
    enabled: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'occ_teacher_day',
    title: 'اليوم العالمي للمعلم',
    category: 'educational',
    calendarType: 'gregorian',
    monthDay: '10-05',
    greetingMessage: 'كل عام وأنتم مشاعل النور والعلم في اليوم العالمي للمعلم، شكراً لعطائكم المتواصل.',
    enabled: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'occ_hijri_new_year',
    title: 'رأس السنة الهجرية',
    category: 'religious',
    calendarType: 'hijri',
    monthDay: '01-01',
    greetingMessage: 'كل عام وأنتم بخير بمناسبة حلول العام الهجري الجديد، جعله الله عام علم وخير وبركة.',
    enabled: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'occ_mawlid',
    title: 'ذكرى المولد النبوي الشريف',
    category: 'religious',
    calendarType: 'hijri',
    monthDay: '03-12',
    greetingMessage: 'تهنئة قلبية بمناسبة ذكرى المولد النبوي الشريف، على صاحبه أفضل الصلاة وأتم التسليم.',
    enabled: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'occ_ramadan',
    title: 'حلول شهر رمضان المبارك',
    category: 'religious',
    calendarType: 'hijri',
    monthDay: '09-01',
    greetingMessage: 'مبارك عليكم شهر رمضان المبارك، أعانكم الله على الصيام والقيام وأداء رسالة التعليم.',
    enabled: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'occ_eid_fitr',
    title: 'عيد الفطر المبارك',
    category: 'religious',
    calendarType: 'hijri',
    monthDay: '10-01',
    greetingMessage: 'عيد فطر مبارك، تقبل الله طاعاتكم وأعاد عليكم الأيام بالخير واليمن والبركات.',
    enabled: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'occ_arafah',
    title: 'يوم عرفة المبارك',
    category: 'religious',
    calendarType: 'hijri',
    monthDay: '12-09',
    greetingMessage: 'خير الدعاء دعاء يوم عرفة، نسأل الله أن يبارك في أوقاتكم وأعمالكم الصالحة.',
    enabled: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'occ_eid_adha',
    title: 'عيد الأضحى المبارك',
    category: 'religious',
    calendarType: 'hijri',
    monthDay: '12-10',
    greetingMessage: 'عيد أضحى مبارك، كل عام وأنتم وأسركم الكريمة وطلابكم في أتم صحة وعافية.',
    enabled: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

export const DAILY_EDUCATIONAL_QUOTES: string[] = [
  'التحضير المتقن نصف النجاح داخل الصف، وباب الثقة والوضوح أمام الطالب.',
  'المعلم الملهم لا يكتفي بنقل المعلومة، بل يوقظ شغف الفهم والتفكير السليم.',
  'تنوع استراتيجيات التدريس يفتح أبواب الفهم لجميع المتعلمين باختلاف قدراتهم.',
  'الهدف السلوكي الواضح بوصلة الحصة الدراسية ومقياس أثرها الحقيقي.',
  'أحسن السؤال تفتح ذهن الطالب على الاستنتاج؛ فالأسئلة المدروسة تصنع عقولاً مفكرة.',
  'ربط الدرس بواقع الطالب وحياته اليومية يحول المعرفة إلى خبرة باقية الأثر.',
  'التقويم البنائي المستمر يكشف الفجوات مبكراً ويجعل التعلم أكثر إنصافاً وفاعلية.',
  'تشجيع الطالب بكلمة صادقة يبني ثقته بنفسه ويضاعف دافعيته نحو الإنجاز.',
  'إدارة وقت الحصة بتوازن تمنح كل نشاط حقه وتترك مساحة للغلق التربوي الماتع.',
  'ملخص الدرس المنظم وخريطة المفاهيم يرسخان الفهم في الذاكرة طويلة المدى.',
];

export function getAdenDateParts(date: Date = new Date()): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  dayIndex: number; // 0 = Sun .. 6 = Sat
  monthDay: string;
} {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: YEMEN_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      weekday: 'short',
      hour12: false,
    }).formatToParts(date);

    const map: Record<string, string> = {};
    for (const p of parts) {
      map[p.type] = p.value;
    }
    const weekdayMap: Record<string, number> = {
      Sun: 0,
      Mon: 1,
      Tue: 2,
      Wed: 3,
      Thu: 4,
      Fri: 5,
      Sat: 6,
    };
    const year = Number(map.year || date.getFullYear());
    const month = Number(map.month || date.getMonth() + 1);
    const day = Number(map.day || date.getDate());
    const hour = Number(map.hour === '24' ? 0 : map.hour ?? date.getHours());
    const minute = Number(map.minute ?? date.getMinutes());
    const second = Number(map.second ?? date.getSeconds());
    const dayIndex = weekdayMap[map.weekday || ''] ?? date.getDay();
    return {
      year,
      month,
      day,
      hour,
      minute,
      second,
      dayIndex,
      monthDay: `${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    };
  } catch {
    const month = date.getMonth() + 1;
    const day = date.getDate();
    return {
      year: date.getFullYear(),
      month,
      day,
      hour: date.getHours(),
      minute: date.getMinutes(),
      second: date.getSeconds(),
      dayIndex: date.getDay(),
      monthDay: `${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    };
  }
}

export function formatGregorianDate(date: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('ar-SA-u-nu-latn', {
      timeZone: YEMEN_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function formatGregorianISO(date: Date = new Date()): string {
  const p = getAdenDateParts(date);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

export function formatHijriDate(date: Date = new Date(), offsetDays: number = 0): string {
  const clampedOffset = Math.max(-2, Math.min(2, Math.round(offsetDays)));
  const shifted = new Date(date.getTime() + clampedOffset * 86400000);

  try {
    return new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn', {
      timeZone: YEMEN_TIMEZONE,
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(shifted);
  } catch {
    try {
      return new Intl.DateTimeFormat('ar-SA-u-ca-islamic-nu-latn', {
        timeZone: YEMEN_TIMEZONE,
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      }).format(shifted);
    } catch {
      return kuwaitiHijriFallback(shifted);
    }
  }
}

export function getHijriMonthDay(date: Date = new Date(), offsetDays: number = 0): string {
  const clampedOffset = Math.max(-2, Math.min(2, Math.round(offsetDays)));
  const shifted = new Date(date.getTime() + clampedOffset * 86400000);
  try {
    const parts = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', {
      timeZone: YEMEN_TIMEZONE,
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(shifted);
    const month = parts.find((p) => p.type === 'month')?.value?.padStart(2, '0');
    const day = parts.find((p) => p.type === 'day')?.value?.padStart(2, '0');
    if (month && day) return `${month}-${day}`;
  } catch {
    // fallback below
  }
  return '';
}

function kuwaitiHijriFallback(date: Date): string {
  const day = date.getDate();
  const month = date.getMonth();
  const year = date.getFullYear();
  let m = month + 1;
  let y = year;
  if (m < 3) {
    y -= 1;
    m += 12;
  }
  const a = Math.floor(y / 100);
  const b = 2 - a + Math.floor(a / 4);
  const jd =
    Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + b - 1524;
  const epoch = 1948084;
  const days = jd - epoch;
  const hy = Math.floor((30 * days + 10646) / 10631);
  let hm = Math.min(12, Math.ceil((days - 29 - Math.floor((hy * 10631 - 10646) / 30)) / 29.5) + 1);
  if (hm < 1) hm = 1;
  const hd = Math.max(
    1,
    Math.min(30, Math.round(days - Math.floor((hy * 10631 - 10646) / 30) - Math.floor(29.5 * (hm - 1))))
  );
  const months = [
    'محرم',
    'صفر',
    'ربيع الأول',
    'ربيع الآخر',
    'جمادى الأولى',
    'جمادى الآخرة',
    'رجب',
    'شعبان',
    'رمضان',
    'شوال',
    'ذو القعدة',
    'ذو الحجة',
  ];
  return `${hd} ${months[hm - 1]} ${hy} هـ`;
}

export function formatDigitalClock(date: Date = new Date(), use24h: boolean = false): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: YEMEN_TIMEZONE,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: !use24h,
    }).format(date);
  } catch {
    return date.toTimeString().slice(0, 8);
  }
}

export function getArabicDayName(date: Date = new Date()): string {
  const parts = getAdenDateParts(date);
  return ARABIC_DAYS[parts.dayIndex] ?? 'الأحد';
}

export function getAdenTimeGreeting(date: Date = new Date()): {
  greeting: string;
  periodLabel: string;
} {
  const { hour, dayIndex } = getAdenDateParts(date);
  if (dayIndex === 5 && hour >= 9 && hour <= 15) {
    return {
      greeting: 'جمعة مباركة، طاب يومكم بكل خير',
      periodLabel: 'صباح ومساء الجمعة بتوقيت اليمن',
    };
  }
  if (hour >= 4 && hour < 12) {
    return {
      greeting: 'صباح الخير والهمة والعطاء',
      periodLabel: 'الفترة الصباحية · توقيت اليمن (صنعاء / عدن)',
    };
  }
  if (hour >= 12 && hour < 16) {
    return {
      greeting: 'طاب ظهركم وأعانكم الله على رسالتكم',
      periodLabel: 'فترة الظهيرة · توقيت اليمن (صنعاء / عدن)',
    };
  }
  if (hour >= 16 && hour < 20) {
    return {
      greeting: 'مساء الخير والبركة',
      periodLabel: 'الفترة المسائية · توقيت اليمن (صنعاء / عدن)',
    };
  }
  return {
    greeting: 'مساء الهدوء والتخطيط المثمر للغد',
    periodLabel: 'أوقات المساء · توقيت اليمن (صنعاء / عدن)',
  };
}

export function getActiveOccasionsForDate(
  date: Date = new Date(),
  hijriOffsetDays: number = 0,
  occasions: YemenOccasion[] = DEFAULT_YEMEN_OCCASIONS
): YemenOccasion[] {
  const parts = getAdenDateParts(date);
  const hijriMonthDay = getHijriMonthDay(date, hijriOffsetDays);
  const list = occasions.length > 0 ? occasions : DEFAULT_YEMEN_OCCASIONS;

  return list.filter((occ) => {
    if (!occ.enabled) return false;
    if (occ.calendarType === 'weekly') {
      return occ.monthDay === String(parts.dayIndex);
    }
    if (occ.calendarType === 'gregorian') {
      return occ.monthDay === parts.monthDay;
    }
    if (occ.calendarType === 'hijri') {
      return Boolean(hijriMonthDay) && occ.monthDay === hijriMonthDay;
    }
    return false;
  });
}

export function getDailyPedagogicalQuote(date: Date = new Date()): string {
  const p = getAdenDateParts(date);
  const seed = p.year * 372 + p.month * 31 + p.day;
  return DAILY_EDUCATIONAL_QUOTES[Math.abs(seed) % DAILY_EDUCATIONAL_QUOTES.length];
}

export function getCurrentAndNextPeriod(
  schedule: WeeklyPeriodSlot[],
  workDays: number[],
  now: Date = new Date()
): { current: WeeklyPeriodSlot | null; next: WeeklyPeriodSlot | null; isWorkDay: boolean } {
  const parts = getAdenDateParts(now);
  const day = parts.dayIndex;
  const isWorkDay = workDays.includes(day);
  if (!isWorkDay) {
    return { current: null, next: null, isWorkDay: false };
  }

  const nowMinutes = parts.hour * 60 + parts.minute;
  const todaySlots = schedule
    .filter((s) => s.dayIndex === day)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));

  const toMin = (hhmm: string) => {
    const [h, m] = hhmm.split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
  };

  let current: WeeklyPeriodSlot | null = null;
  let next: WeeklyPeriodSlot | null = null;

  for (const slot of todaySlots) {
    const start = toMin(slot.startTime);
    const end = toMin(slot.endTime);
    if (nowMinutes >= start && nowMinutes <= end) {
      current = slot;
    } else if (nowMinutes < start && !next) {
      next = slot;
    }
  }

  return { current, next, isWorkDay: true };
}
