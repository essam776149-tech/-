import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  ImageRun,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import * as XLSX from 'xlsx';
import type {
  EducationalPoster,
  EducationalSummary,
  ExamDocument,
  LessonPrep,
  QuestionItem,
  Worksheet,
} from '../types';

const SIGNATURE_TEXT = 'دفتر التحضير الذكي — تصميم وتطوير بواسطة عصام جمال الدين';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Splits mixed Arabic + Latin/Math equation segments so Arabic runs stay RTL
 * while ASCII equations/formulas stay properly isolated LTR inside Word.
 */
function buildMixedTextRuns(
  text: string,
  options?: { bold?: boolean; size?: number; color?: string }
): TextRun[] {
  const content = text || '—';
  const ltrPattern = /([A-Za-z0-9]+(?:\s*[=+\-*/^<>()]+\s*[A-Za-z0-9()]+)+|[A-Za-z]{2,}(?:[\s._-][A-Za-z0-9]+)*)/g;
  const runs: TextRun[] = [];
  let lastIndex = 0;

  for (const match of content.matchAll(ltrPattern)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      runs.push(
        new TextRun({
          text: content.slice(lastIndex, idx),
          bold: options?.bold,
          size: options?.size ?? 24,
          color: options?.color,
          rightToLeft: true,
          font: 'Tajawal',
        })
      );
    }
    runs.push(
      new TextRun({
        text: match[0],
        bold: options?.bold,
        size: options?.size ?? 24,
        color: options?.color,
        rightToLeft: false,
        font: 'Tajawal',
      })
    );
    lastIndex = idx + match[0].length;
  }

  if (lastIndex < content.length) {
    runs.push(
      new TextRun({
        text: content.slice(lastIndex),
        bold: options?.bold,
        size: options?.size ?? 24,
        color: options?.color,
        rightToLeft: true,
        font: 'Tajawal',
      })
    );
  }

  return runs.length > 0
    ? runs
    : [
        new TextRun({
          text: content,
          bold: options?.bold,
          size: options?.size ?? 24,
          color: options?.color,
          rightToLeft: true,
          font: 'Tajawal',
        }),
      ];
}

function rtlParagraph(
  text: string,
  options?: {
    bold?: boolean;
    size?: number;
    color?: string;
    heading?: (typeof HeadingLevel)[keyof typeof HeadingLevel];
    spacingAfter?: number;
    align?: (typeof AlignmentType)[keyof typeof AlignmentType];
  }
) {
  return new Paragraph({
    bidirectional: true,
    alignment: options?.align ?? AlignmentType.RIGHT,
    heading: options?.heading,
    spacing: { after: options?.spacingAfter ?? 120 },
    children: buildMixedTextRuns(text, {
      bold: options?.bold,
      size: options?.size,
      color: options?.color,
    }),
  });
}

function makeCell(text: string, bold = false, shaded = false) {
  return new TableCell({
    shading: shaded ? { fill: 'EEF3F2' } : undefined,
    borders: {
      top: { style: BorderStyle.SINGLE, size: 4, color: 'CAD7D6' },
      bottom: { style: BorderStyle.SINGLE, size: 4, color: 'CAD7D6' },
      left: { style: BorderStyle.SINGLE, size: 4, color: 'CAD7D6' },
      right: { style: BorderStyle.SINGLE, size: 4, color: 'CAD7D6' },
    },
    children: [rtlParagraph(text, { bold, size: 22, spacingAfter: 60 })],
  });
}

function createLogoParagraph(logoDataUrl?: string): Paragraph | null {
  if (!logoDataUrl || !logoDataUrl.startsWith('data:image/')) return null;
  try {
    const [header, base64Data] = logoDataUrl.split(',');
    if (!header || !base64Data) return null;
    let type: 'png' | 'jpg' | 'gif' | 'bmp' | null = null;
    if (header.includes('image/png')) type = 'png';
    else if (header.includes('image/jpeg') || header.includes('image/jpg')) type = 'jpg';
    else if (header.includes('image/gif')) type = 'gif';
    else if (header.includes('image/bmp')) type = 'bmp';
    if (!type) return null;

    const binary = atob(base64Data);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }

    return new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 100 },
      children: [
        new ImageRun({
          type,
          data: bytes,
          transformation: { width: 64, height: 64 },
        }),
      ],
    });
  } catch {
    return null;
  }
}

export async function buildLessonPrepDocxBlob(prep: LessonPrep): Promise<Blob> {
  const metaRows = [
    ['المادة', prep.subject, 'المرحلة / الصف / الشعبة', `${prep.stageName || '—'} - ${prep.grade} (${prep.section || 'أ'})`],
    ['الفصل الدراسي / الوحدة', `${prep.semesterName || '—'} / ${prep.unit}`, 'عنوان الدرس', prep.lessonTitle],
    ['التاريخ الميلادي / الهجري', `${prep.gregorianDate} | ${prep.hijriDate}`, 'اليوم والحصة', `${prep.dayName} - الحصة ${prep.periodNumber} (${prep.periodDuration} د)`],
    ['المعلم', prep.ownerName, 'المدرسة', prep.schoolName],
    ['حالة التحضير', prep.workflowStatus, 'نوع التمهيد', prep.introType],
  ];

  const metaTable = new Table({
    visuallyRightToLeft: true,
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: metaRows.map(
      ([k1, v1, k2, v2]) =>
        new TableRow({
          children: [
            makeCell(k1, true, true),
            makeCell(v1),
            makeCell(k2, true, true),
            makeCell(v2),
          ],
        })
    ),
  });

  const safeObjectives = prep.behavioralObjectives ?? [];
  const objTable = new Table({
    visuallyRightToLeft: true,
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          makeCell('#', true, true),
          makeCell('الهدف السلوكي', true, true),
          makeCell('المجال', true, true),
          makeCell('المستوى', true, true),
          makeCell('الزمن (د)', true, true),
        ],
      }),
      ...(safeObjectives.length > 0
        ? safeObjectives.map(
            (o, idx) =>
              new TableRow({
                children: [
                  makeCell(String(idx + 1)),
                  makeCell(o.text ?? ''),
                  makeCell(o.domain ?? 'معرفي'),
                  makeCell(o.level ?? ''),
                  makeCell(String(o.minutes ?? 0)),
                ],
              })
          )
        : [
            new TableRow({
              children: [makeCell('—'), makeCell('لم تُحدد أهداف بعد'), makeCell('—'), makeCell('—'), makeCell('0')],
            }),
          ]),
    ],
  });

  const steps = prep.executionSteps ?? [];
  const execTable = new Table({
    visuallyRightToLeft: true,
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          makeCell('المرحلة', true, true),
          makeCell('نشاط المعلم', true, true),
          makeCell('نشاط المتعلم', true, true),
          makeCell('الزمن (د)', true, true),
        ],
      }),
      ...(steps.length > 0
        ? steps.map(
            (s) =>
              new TableRow({
                children: [
                  makeCell(s.phase, true),
                  makeCell(s.teacherAction),
                  makeCell(s.studentAction),
                  makeCell(String(s.minutes)),
                ],
              })
          )
        : [
            new TableRow({
              children: [makeCell('التنفيذ العام'), makeCell(prep.teacherRole ?? ''), makeCell(prep.studentRole ?? ''), makeCell(String(prep.periodDuration ?? 45))],
            }),
          ]),
    ],
  });

  const logoParagraph = createLogoParagraph(prep.schoolLogoDataUrl);
  const strategiesText = (prep.strategiesAndMedia ?? [])
    .map((s) => `${s.name} (${s.kind === 'strategy' ? 'استراتيجية' : 'وسيلة'})`)
    .join(' • ');

  const children: (Paragraph | Table)[] = [
    ...(logoParagraph ? [logoParagraph] : []),
    rtlParagraph(`تحضير درس: ${prep.lessonTitle}`, { bold: true, size: 32, heading: HeadingLevel.HEADING_1, spacingAfter: 120 }),
    rtlParagraph(`${prep.schoolName || '—'} — المعلم: ${prep.ownerName || '—'}`, { size: 22, spacingAfter: 180 }),
    metaTable,
    rtlParagraph('التمهيد والقيمة والمفاهيم ونواتج التعلم', { bold: true, size: 26, spacingAfter: 80 }),
    rtlParagraph(`نص التمهيد: ${prep.introText || '—'}`),
    rtlParagraph(`نواتج التعلم: ${prep.learningOutcomes || '—'}`),
    rtlParagraph(`المفاهيم الأساسية: ${prep.keyConcepts || '—'}`),
    rtlParagraph(`القيمة السلوكية: ${prep.behavioralValue || '—'}`),
    rtlParagraph(`المهارات المكتسبة: ${prep.acquiredSkills || '—'}`),
    rtlParagraph('الأهداف السلوكية', { bold: true, size: 26, spacingAfter: 80 }),
    objTable,
    rtlParagraph('محتوى الدرس وعناصره', { bold: true, size: 26, spacingAfter: 80 }),
    rtlParagraph(prep.lessonContent || '—'),
    rtlParagraph('الاستراتيجيات والوسائل التعليمية', { bold: true, size: 26, spacingAfter: 80 }),
    rtlParagraph(strategiesText || '—'),
    rtlParagraph('خطوات التنفيذ وتوزيع الزمن', { bold: true, size: 26, spacingAfter: 80 }),
    execTable,
    rtlParagraph('الأنشطة والغلق والتقويم والواجب', { bold: true, size: 26, spacingAfter: 80 }),
    rtlParagraph(`الأنشطة الصفية: ${prep.classroomActivities || '—'}`),
    rtlParagraph(`دور المعلم: ${prep.teacherRole || '—'}`),
    rtlParagraph(`دور المتعلم: ${prep.studentRole || '—'}`),
    rtlParagraph(`الغلق: ${prep.closureText || '—'}`),
    rtlParagraph(`التعزيز: ${prep.reinforcementText || '—'}`),
    rtlParagraph(`التقويم: ${prep.assessmentText || '—'}`),
    rtlParagraph(`الواجب المنزلي: ${prep.homeworkText || '—'}`),
    rtlParagraph(`التوافق مع الخطة والملاحظات: ${prep.planAlignment || '—'} | ${prep.notes || '—'}`),
    rtlParagraph(SIGNATURE_TEXT, { size: 18, color: '4F6B6F', align: AlignmentType.CENTER }),
  ];

  const doc = new Document({
    sections: [
      {
        properties: { page: { margin: { top: 720, bottom: 720, left: 720, right: 720 } } },
        children,
      },
    ],
  });

  return Packer.toBlob(doc);
}

export async function exportLessonPrepToDocx(prep: LessonPrep): Promise<void> {
  const blob = await buildLessonPrepDocxBlob(prep);
  triggerDownload(blob, `تحضير-${prep.lessonTitle || 'درس'}.docx`);
}

export async function exportWorksheetToDocx(worksheet: Worksheet, includeAnswers = false): Promise<void> {
  const logoParagraph = createLogoParagraph(worksheet.schoolLogoDataUrl);
  const children: Paragraph[] = [
    ...(logoParagraph ? [logoParagraph] : []),
    rtlParagraph(worksheet.title, { bold: true, size: 32, heading: HeadingLevel.HEADING_1 }),
    rtlParagraph(
      `${worksheet.schoolName} | المادة: ${worksheet.subject} | المرحلة/الصف: ${worksheet.stage ? `${worksheet.stage} - ` : ''}${worksheet.grade} | المعلم: ${worksheet.teacherName}`,
      { size: 22 }
    ),
    rtlParagraph(
      includeAnswers ? 'نموذج الإجابة المعتمد' : 'اسم الطالب: ...........................................   الشعبة: ............   التاريخ: ...../...../.....',
      { bold: true, size: 24 }
    ),
  ];

  worksheet.questions.forEach((q, i) => {
    children.push(rtlParagraph(`${i + 1}. ${q.prompt} (${q.marks} درجات)`, { bold: true, size: 24 }));
    if (q.options && q.options.length > 0) {
      children.push(rtlParagraph(`الخيارات / العناصر: ${q.options.join('  |  ')}`, { size: 22 }));
    }
    if (includeAnswers) {
      children.push(rtlParagraph(`الإجابة النموذجية: ${q.correctAnswer}`, { bold: true, size: 22, color: '1E7E5F' }));
      if (q.modelAnswerExplanation) {
        children.push(rtlParagraph(`التوضيح التربوي: ${q.modelAnswerExplanation}`, { size: 20 }));
      }
    } else {
      for (let l = 0; l < Math.max(1, q.answerSpaceLines); l++) {
        children.push(rtlParagraph('........................................................................................', { size: 20, spacingAfter: 60 }));
      }
    }
  });

  children.push(rtlParagraph(SIGNATURE_TEXT, { size: 18, color: '4F6B6F', align: AlignmentType.CENTER }));

  const doc = new Document({
    sections: [{ children }],
  });
  const blob = await Packer.toBlob(doc);
  const suffix = includeAnswers ? '-نموذج-إجابة' : '';
  triggerDownload(blob, `ورقة-عمل-${worksheet.title}${suffix}.docx`);
}

export function resolveVariantQuestions(exam: ExamDocument, variantLabel?: string): QuestionItem[] {
  if (!variantLabel || !exam.variants || exam.variants.length === 0) return exam.questions;
  const variant = exam.variants.find((v) => v.label === variantLabel);
  if (!variant) return exam.questions;
  const byId = new Map(exam.questions.map((q) => [q.id, q]));
  const ordered = variant.questionOrderIds.map((id) => byId.get(id)).filter((x): x is QuestionItem => Boolean(x));
  return ordered.length > 0 ? ordered : exam.questions;
}

export async function exportExamToDocx(
  exam: ExamDocument,
  includeAnswers = false,
  variantLabel?: string
): Promise<void> {
  const logoParagraph = createLogoParagraph(exam.schoolLogoDataUrl);
  const orderedQuestions = resolveVariantQuestions(exam, variantLabel);
  const variantHeading = variantLabel ? ` (${variantLabel})` : '';

  const children: Paragraph[] = [
    ...(logoParagraph ? [logoParagraph] : []),
    rtlParagraph(`${exam.title}${variantHeading}`, { bold: true, size: 32, heading: HeadingLevel.HEADING_1 }),
    rtlParagraph(
      `${exam.schoolName} | المادة: ${exam.subject} | الصف: ${exam.grade} | الزمن: ${exam.durationMinutes} دقيقة | الدرجة الكلية: ${exam.totalMarks}`,
      { size: 22 }
    ),
    rtlParagraph(
      includeAnswers ? `مفتاح إجابة الاختبار${variantHeading}` : 'اسم الطالب: ...........................................   رقم الجلوس: ............',
      { bold: true, size: 24 }
    ),
  ];

  orderedQuestions.forEach((q, i) => {
    children.push(rtlParagraph(`س${i + 1}: ${q.prompt} [${q.marks} درجة]`, { bold: true, size: 24 }));
    if (q.options && q.options.length > 0) {
      children.push(
        rtlParagraph(
          q.options.map((o, idx) => `${String.fromCharCode(1571 + idx)}) ${o}`).join('    '),
          { size: 22 }
        )
      );
    }
    if (includeAnswers) {
      children.push(rtlParagraph(`الإجابة: ${q.correctAnswer}`, { bold: true, size: 22, color: '1E7E5F' }));
      if (q.modelAnswerExplanation) {
        children.push(rtlParagraph(`التعليل: ${q.modelAnswerExplanation}`, { size: 20 }));
      }
    } else {
      for (let l = 0; l < Math.max(1, q.answerSpaceLines); l++) {
        children.push(rtlParagraph('........................................................................................', { size: 20, spacingAfter: 60 }));
      }
    }
  });

  children.push(rtlParagraph(SIGNATURE_TEXT, { size: 18, color: '4F6B6F', align: AlignmentType.CENTER }));

  const doc = new Document({ sections: [{ children }] });
  const blob = await Packer.toBlob(doc);
  const vSuffix = variantLabel ? `-${variantLabel.replace(/\s+/g, '-')}` : '';
  triggerDownload(blob, `اختبار-${exam.title}${vSuffix}${includeAnswers ? '-مفتاح-الإجابة' : ''}.docx`);
}

export async function exportSummaryToDocx(summary: EducationalSummary): Promise<void> {
  const children: Paragraph[] = [
    rtlParagraph(summary.title, { bold: true, size: 32, heading: HeadingLevel.HEADING_1 }),
    rtlParagraph(
      `${summary.schoolName || 'المدرسة'} | ${summary.subject} | ${summary.grade} | ${summary.mode === 'comprehensive' ? 'ملخص شامل' : 'ملخص مركز'}`,
      { size: 22 }
    ),
    rtlParagraph('أهم التعريفات', { bold: true, size: 26, spacingAfter: 80 }),
    ...summary.definitions.map((d) => rtlParagraph(`• ${d}`)),
    rtlParagraph('أهم القوانين والقواعد', { bold: true, size: 26, spacingAfter: 80 }),
    ...(summary.laws.length > 0 ? summary.laws.map((l) => rtlParagraph(`• ${l}`)) : [rtlParagraph('—')]),
    rtlParagraph('أهم النقاط', { bold: true, size: 26, spacingAfter: 80 }),
    ...summary.keyPoints.map((k) => rtlParagraph(`• ${k}`)),
    rtlParagraph('أمثلة محلولة', { bold: true, size: 26, spacingAfter: 80 }),
    ...summary.solvedExamples.map((ex) => rtlParagraph(`• ${ex}`)),
    rtlParagraph('أسئلة للمراجعة', { bold: true, size: 26, spacingAfter: 80 }),
    ...summary.reviewQuestions.map((rq, i) => rtlParagraph(`${i + 1}. ${rq}`)),
    rtlParagraph(SIGNATURE_TEXT, { size: 18, color: '4F6B6F', align: AlignmentType.CENTER }),
  ];

  const doc = new Document({ sections: [{ children }] });
  const blob = await Packer.toBlob(doc);
  triggerDownload(blob, `ملخص-${summary.title}.docx`);
}

export async function exportPosterToDocx(poster: EducationalPoster): Promise<void> {
  const logoParagraph = createLogoParagraph(poster.schoolLogoDataUrl);
  const children: (Paragraph | Table)[] = [
    ...(logoParagraph ? [logoParagraph] : []),
    rtlParagraph(poster.title, { bold: true, size: 32, heading: HeadingLevel.HEADING_1 }),
    rtlParagraph(`${poster.schoolName} | ${poster.subject} | ${poster.grade} | إعداد: ${poster.teacherName}`, { size: 22 }),
  ];

  for (const blk of poster.blocks) {
    children.push(rtlParagraph(blk.title, { bold: true, size: 26, spacingAfter: 60 }));
    if (blk.kind === 'table' && blk.tableRows && blk.tableRows.length > 0) {
      children.push(
        new Table({
          visuallyRightToLeft: true,
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: blk.tableRows.map(
            (row, rIdx) =>
              new TableRow({
                children: row.map((cell) => makeCell(cell, rIdx === 0, rIdx === 0)),
              })
          ),
        })
      );
    } else {
      children.push(rtlParagraph(blk.body));
    }
  }

  children.push(rtlParagraph(SIGNATURE_TEXT, { size: 18, color: '4F6B6F', align: AlignmentType.CENTER }));
  const doc = new Document({ sections: [{ children }] });
  const blob = await Packer.toBlob(doc);
  triggerDownload(blob, `بوستر-${poster.title}.docx`);
}

export async function exportPosterToPng(poster: EducationalPoster): Promise<void> {
  const width = poster.orientation === 'landscape' ? 1400 : 1000;
  const height = poster.orientation === 'landscape' ? 990 : 1400;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  // Background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = poster.accentColor || '#0F4C5C';
  ctx.lineWidth = 8;
  ctx.strokeRect(16, 16, width - 32, height - 32);

  // Header Banner
  ctx.fillStyle = poster.accentColor || '#0F4C5C';
  ctx.fillRect(36, 36, width - 72, 140);

  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 20px Cairo, Tajawal, sans-serif';
  ctx.fillText(`${poster.schoolName} · ${poster.subject} · ${poster.grade}`, width - 64, 78);
  ctx.font = 'bold 34px Cairo, Tajawal, sans-serif';
  ctx.fillText(poster.title.slice(0, 55), width - 64, 128);
  ctx.font = '16px Tajawal, sans-serif';
  ctx.fillText(`إعداد: ${poster.teacherName}`, width - 64, 160);

  // Cards Grid
  const cols = poster.orientation === 'landscape' ? 2 : 2;
  const paddingX = 48;
  const gap = 24;
  const cardW = (width - paddingX * 2 - gap * (cols - 1)) / cols;
  const rowsCount = Math.max(1, Math.ceil(poster.blocks.length / cols));
  const availH = height - 245;
  const cardH = Math.min(240, Math.floor((availH - gap * (rowsCount - 1)) / rowsCount));

  const drawWrapped = (text: string, xRight: number, startY: number, maxWidth: number, lineHeight: number, maxLines: number) => {
    const words = (text || '').split(/\s+/);
    let line = '';
    let y = startY;
    let linesDrawn = 0;
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width > maxWidth && line) {
        ctx.fillText(line, xRight, y);
        linesDrawn++;
        if (linesDrawn >= maxLines) return;
        line = w;
        y += lineHeight;
      } else {
        line = test;
      }
    }
    if (line && linesDrawn < maxLines) {
      ctx.fillText(line, xRight, y);
    }
  };

  poster.blocks.forEach((blk, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = width - paddingX - (col + 1) * cardW - col * gap;
    const y = 200 + row * (cardH + gap);

    ctx.fillStyle = '#F4F7F6';
    ctx.fillRect(x, y, cardW, cardH);
    ctx.strokeStyle = '#CAD7D6';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, cardW, cardH);

    ctx.fillStyle = '#B87F1B';
    ctx.font = 'bold 14px Tajawal, sans-serif';
    ctx.fillText(blk.title, x + cardW - 18, y + 32);

    ctx.fillStyle = '#122328';
    ctx.font = '16px Tajawal, sans-serif';
    const bodyText =
      blk.kind === 'table' && blk.tableRows
        ? blk.tableRows.map((r) => r.join(' | ')).join(' — ')
        : blk.body;
    drawWrapped(bodyText, x + cardW - 18, y + 66, cardW - 36, 24, Math.max(3, Math.floor((cardH - 80) / 24)));
  });

  // Footer signature
  ctx.fillStyle = '#4F6B6F';
  ctx.font = '15px Tajawal, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(SIGNATURE_TEXT, width / 2, height - 30);

  await new Promise<void>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('PNG creation failed'));
        return;
      }
      triggerDownload(blob, `بوستر-${poster.title}.png`);
      resolve();
    }, 'image/png');
  });
}

export function buildRowsXlsxBuffer(rows: Record<string, string | number>[], sheetName: string): ArrayBuffer {
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  return XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
}

export function exportRowsToXlsx(rows: Record<string, string | number>[], sheetName: string, fileName: string): void {
  const out = buildRowsXlsxBuffer(rows, sheetName);
  triggerDownload(
    new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`
  );
}

export function exportRowsToCsvBom(rows: Record<string, string | number>[], fileName: string): void {
  if (rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [headers.map(esc).join(','), ...rows.map((r) => headers.map((h) => esc(r[h])).join(','))];
  const bom = '\uFEFF' + lines.join('\r\n');
  triggerDownload(
    new Blob([bom], { type: 'text/csv;charset=utf-8;' }),
    fileName.endsWith('.csv') ? fileName : `${fileName}.csv`
  );
}

export function exportQuestionsToXlsx(questions: QuestionItem[], fileName = 'بنك-الأسئلة.xlsx'): void {
  const rows = questions.map((q, idx) => ({
    '#': idx + 1,
    'المادة': q.subject,
    'الصف': q.grade,
    'الوحدة': q.unit,
    'الدرس': q.lessonTitle,
    'الموضوع': q.topic,
    'النوع': q.type,
    'المستوى المعرفي': q.cognitiveLevel,
    'الصعوبة': q.difficulty,
    'السؤال': q.prompt,
    'الخيارات': (q.options ?? []).join(' | '),
    'الإجابة النموذجية': q.correctAnswer,
    'الدرجة': q.marks,
    'المصدر': q.sourceLabel,
    'الحالة': q.reviewStatus,
  }));
  exportRowsToXlsx(rows, 'بنك الأسئلة', fileName);
}

export function exportJsonDownload(data: unknown, fileName: string): void {
  const json = JSON.stringify(data, null, 2);
  triggerDownload(new Blob([json], { type: 'application/json;charset=utf-8' }), fileName);
}

export async function exportSvgElementToPng(svgEl: SVGSVGElement, fileName: string): Promise<void> {
  const serializer = new XMLSerializer();
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  const bbox = svgEl.getBoundingClientRect();
  const w = Math.max(800, Math.round(bbox.width * 2));
  const h = Math.max(520, Math.round(bbox.height * 2));
  clone.setAttribute('width', String(w));
  clone.setAttribute('height', String(h));

  const svgStr = serializer.serializeToString(clone);
  const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  await new Promise<void>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas unavailable'));
        return;
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      canvas.toBlob((blob) => {
        if (blob) triggerDownload(blob, fileName);
        URL.revokeObjectURL(url);
        resolve();
      }, 'image/png');
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('تعذر تحويل الرسم إلى PNG'));
    };
    img.src = url;
  });
}

export function triggerPrintDocument(paperSize: 'A4' | 'A3' = 'A4', bwMode = false): void {
  if (paperSize === 'A3') {
    document.body.classList.add('print-a3');
  } else {
    document.body.classList.remove('print-a3');
  }
  if (bwMode) {
    document.body.classList.add('print-bw');
  } else {
    document.body.classList.remove('print-bw');
  }
  window.print();
}
