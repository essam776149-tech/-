import JSZip from 'jszip';
import * as pdfjsLib from 'pdfjs-dist';
import type { BookIndexedItem, BookResource } from '../types';

export interface ParsedBookContent {
  fileType: BookResource['fileType'];
  totalPages: number;
  pages: { pageNumber: number; text: string }[];
  rawText: string;
  imageDataUrl?: string;
  extractedTables?: string[][][];
  contentHash: string;
}

export function computeContentHash(text: string): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}_${normalized.length}`;
}

export async function parseUploadedBookFile(file: File): Promise<ParsedBookContent> {
  const lower = file.name.toLowerCase();

  if (lower.endsWith('.txt') || lower.endsWith('.md')) {
    const rawText = await file.text();
    const lines = rawText.split(/\r?\n/);
    const pages: { pageNumber: number; text: string }[] = [];
    const chunkSize = 40;
    for (let i = 0; i < lines.length; i += chunkSize) {
      pages.push({
        pageNumber: Math.floor(i / chunkSize) + 1,
        text: lines.slice(i, i + chunkSize).join('\n'),
      });
    }
    if (pages.length === 0) pages.push({ pageNumber: 1, text: rawText });
    return {
      fileType: lower.endsWith('.md') ? 'md' : 'txt',
      totalPages: pages.length,
      pages,
      rawText,
      contentHash: computeContentHash(rawText || file.name),
    };
  }

  if (lower.endsWith('.docx')) {
    const buffer = await file.arrayBuffer();
    const zip = await JSZip.loadAsync(buffer);
    const docXml = await zip.file('word/document.xml')?.async('text');
    if (!docXml) {
      throw new Error('تعذر قراءة محتوى ملف DOCX. تأكد من سلامة الملف.');
    }
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(docXml, 'application/xml');

    // Extract tables (w:tbl)
    const tables: string[][][] = [];
    const tblElements = Array.from(xmlDoc.getElementsByTagName('w:tbl'));
    for (const tbl of tblElements) {
      const rows: string[][] = [];
      const rowEls = Array.from(tbl.getElementsByTagName('w:tr'));
      for (const tr of rowEls) {
        const cells = Array.from(tr.getElementsByTagName('w:tc')).map((tc) =>
          Array.from(tc.getElementsByTagName('w:t'))
            .map((t) => t.textContent ?? '')
            .join('')
            .trim()
        );
        if (cells.some(Boolean)) rows.push(cells);
      }
      if (rows.length > 0) tables.push(rows);
    }

    const paragraphs = Array.from(xmlDoc.getElementsByTagName('w:p'));
    const extractedLines = paragraphs
      .map((p) => {
        const texts = Array.from(p.getElementsByTagName('w:t'));
        return texts.map((t) => t.textContent ?? '').join('');
      })
      .map((s) => s.trim())
      .filter(Boolean);
    const rawText = extractedLines.join('\n');
    const pages: { pageNumber: number; text: string }[] = [];
    const chunkSize = 35;
    for (let i = 0; i < extractedLines.length; i += chunkSize) {
      pages.push({
        pageNumber: Math.floor(i / chunkSize) + 1,
        text: extractedLines.slice(i, i + chunkSize).join('\n'),
      });
    }
    if (pages.length === 0) pages.push({ pageNumber: 1, text: rawText });
    return {
      fileType: 'docx',
      totalPages: pages.length,
      pages,
      rawText,
      extractedTables: tables,
      contentHash: computeContentHash(rawText || file.name),
    };
  }

  if (lower.endsWith('.pdf')) {
    if (typeof window !== 'undefined' && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
      const workerMod = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
      if (typeof workerMod.default === 'string') {
        pdfjsLib.GlobalWorkerOptions.workerSrc = workerMod.default;
      }
    }
    const buffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
    const pdf = await loadingTask.promise;
    const pages: { pageNumber: number; text: string }[] = [];
    const maxPages = Math.min(pdf.numPages, 250);
    for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();
      const pageText = textContent.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      pages.push({ pageNumber: pageNum, text: pageText });
    }
    const rawText = pages.map((p) => `[ص ${p.pageNumber}]\n${p.text}`).join('\n\n');
    return {
      fileType: 'pdf',
      totalPages: pdf.numPages,
      pages,
      rawText,
      contentHash: computeContentHash(rawText || `${file.name}_${pdf.numPages}`),
    };
  }

  if (
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.png') ||
    lower.endsWith('.webp')
  ) {
    const imageDataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ''));
      reader.onerror = () => reject(new Error('فشل قراءة ملف الصورة'));
      reader.readAsDataURL(file);
    });
    return {
      fileType: 'image',
      totalPages: 1,
      pages: [{ pageNumber: 1, text: '' }],
      rawText: '',
      imageDataUrl,
      contentHash: computeContentHash(imageDataUrl.slice(0, 4096) + `_${file.size}`),
    };
  }

  throw new Error('صيغة الملف غير مدعومة. الصيغ المدعومة: PDF, DOCX, TXT, MD, JPG, PNG, WEBP');
}

/**
 * Deterministic structural indexer that ONLY extracts items explicitly present in book pages & tables.
 * Deduplicates items cleanly and keeps `approved: false` until human review.
 */
export function indexBookContentLocally(
  pages: { pageNumber: number; text: string }[],
  extractedTables: string[][][] = []
): BookIndexedItem[] {
  const items: BookIndexedItem[] = [];
  const seenKeys = new Set<string>();
  let counter = 0;

  const pushItem = (
    kind: BookIndexedItem['kind'],
    title: string,
    content: string,
    pageNumber: number,
    tableRows?: string[][]
  ) => {
    const cleanTitle = title.trim().slice(0, 140);
    const cleanContent = content.trim().slice(0, 600);
    if (!cleanTitle && !cleanContent && (!tableRows || tableRows.length === 0)) return;
    const dedupKey = `${kind}::${cleanContent.toLowerCase()}`;
    if (seenKeys.has(dedupKey)) return;
    seenKeys.add(dedupKey);

    counter += 1;
    items.push({
      id: `idx_${Date.now()}_${counter}`,
      kind,
      title: cleanTitle || cleanContent.slice(0, 80),
      content: cleanContent,
      tableRows,
      pageNumber,
      approved: false,
    });
  };

  // Structured DOCX tables
  for (let tIdx = 0; tIdx < extractedTables.length; tIdx++) {
    const rows = extractedTables[tIdx];
    if (rows.length > 0) {
      const preview = rows.slice(0, 4).map((r) => r.join(' | ')).join(' ؛ ');
      pushItem('table', `جدول مستخرج #${tIdx + 1}`, preview, 1, rows);
    }
  }

  for (const page of pages) {
    // Detect Markdown / pipe-delimited tables inside text pages
    const rawLines = page.text.split(/\r?\n/);
    let tableBuffer: string[][] = [];
    for (const rawLine of rawLines) {
      if (rawLine.includes('|') && rawLine.split('|').filter((c) => c.trim()).length >= 2) {
        const cleanedCells = rawLine
          .split('|')
          .map((c) => c.trim())
          .filter(Boolean);
        const isSeparator = cleanedCells.every((c) => /^[-:]+$/.test(c));
        if (!isSeparator && cleanedCells.length >= 2) {
          tableBuffer.push(cleanedCells);
        }
      } else if (tableBuffer.length >= 2) {
        pushItem(
          'table',
          `جدول ص ${page.pageNumber}`,
          tableBuffer.map((r) => r.join(' | ')).join('\n'),
          page.pageNumber,
          tableBuffer
        );
        tableBuffer = [];
      } else {
        tableBuffer = [];
      }
    }
    if (tableBuffer.length >= 2) {
      pushItem(
        'table',
        `جدول ص ${page.pageNumber}`,
        tableBuffer.map((r) => r.join(' | ')).join('\n'),
        page.pageNumber,
        tableBuffer
      );
    }

    const lines = page.text
      .split(/\n+|(?<=[.!؟])\s+/)
      .map((l) => l.trim())
      .filter((l) => l.length > 3);

    for (const line of lines) {
      if (/^(الباب|الفصل)\s+/.test(line) || /^Chapter\s+\d+/i.test(line)) {
        pushItem('chapter', line, line, page.pageNumber);
      } else if (/^(الوحدة|المجال|المحور)\s+/.test(line) || /^Unit\s+\d+/i.test(line)) {
        pushItem('unit', line, line, page.pageNumber);
      } else if (/^(الدرس|الموضوع)\s*[:\-]?\s*/.test(line) || /^Lesson\s+\d+/i.test(line)) {
        pushItem('lesson', line, line, page.pageNumber);
      } else if (/^(تعريف|المفهوم|المصطلح)\s*[:\-]/.test(line)) {
        pushItem('definition', line.split(/[:\-]/)[0] ?? 'تعريف', line, page.pageNumber);
      } else if (/^(قانون|قاعدة|نظرية|مبدأ)\s*[:\-]/.test(line)) {
        pushItem('law', line.split(/[:\-]/)[0] ?? 'قانون', line, page.pageNumber);
      } else if (/[=≈≠≤≥∑∫÷×]|^\s*[A-Za-z0-9]+\s*=/.test(line)) {
        pushItem('equation', 'معادلة / علاقة رياضية', line, page.pageNumber);
      } else if (/^(مثال|تطبيق)\s*[:\-]/.test(line)) {
        pushItem('example', line.split(/[:\-]/)[0] ?? 'مثال', line, page.pageNumber);
      } else if (/^(نشاط|تدريب|تمرين)\s*[:\-]?/.test(line)) {
        pushItem('activity', line.split(/[:\-]/)[0] ?? 'نشاط', line, page.pageNumber);
      } else if (/^(سؤال|أسئلة|تقويم|علل|اذكر|قارن|فسر|رتب|اختر)\b|[؟?]$/.test(line)) {
        pushItem('question', 'سؤال مستخرج', line, page.pageNumber);
      } else if (/^(جدول)\s*\d*/.test(line)) {
        pushItem('table', line.slice(0, 80), line, page.pageNumber);
      } else if (/^(شكل|رسم|صورة|مخطط)\s*\d*/.test(line)) {
        pushItem('figure', line.slice(0, 80), line, page.pageNumber);
      } else if (line.startsWith('#')) {
        pushItem('subheading', line.replace(/^#+\s*/, ''), line, page.pageNumber);
      }
    }
  }

  return items.slice(0, 500);
}
