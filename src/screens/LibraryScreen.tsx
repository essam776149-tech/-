import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Upload,
  Search,
  CheckCircle2,
  XCircle,
  ListTree,
  Trash2,
  PlusCircle,
  Edit3,
  Save,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { BookIndexedItem, BookResource, CurriculumLesson } from '../types';
import { computeContentHash, indexBookContentLocally, parseUploadedBookFile } from '../utils/bookParser';
import { STAGES_GRADES_CATALOG, STANDARD_SEMESTERS } from '../utils/curriculumCatalog';

const KIND_LABELS: Record<BookIndexedItem['kind'], string> = {
  chapter: 'باب / فصل',
  unit: 'وحدة',
  lesson: 'درس',
  subheading: 'عنوان فرعي',
  definition: 'تعريف',
  law: 'قانون / قاعدة',
  equation: 'معادلة',
  table: 'جدول مستخرج',
  example: 'مثال',
  activity: 'نشاط',
  question: 'سؤال',
  figure: 'رسم / شكل',
};

export const LibraryScreen: React.FC = () => {
  const { books, units, curricula, saveRecord, deleteRecord, notify } = useApp();

  const [uploading, setUploading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);
  const [rejectionInput, setRejectionInput] = useState('');
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editingItemContent, setEditingItemContent] = useState('');

  const [metaForm, setMetaForm] = useState({
    title: '',
    author: '',
    publisher: '',
    bookCategory: 'ministerial' as NonNullable<BookResource['bookCategory']>,
    specialtyName: '',
    subjectName: '',
    stageName: STAGES_GRADES_CATALOG[0].stageName,
    gradeName: '',
    semesterName: STANDARD_SEMESTERS[0],
    academicYear: '',
    scopeType: 'full_book' as BookResource['scopeType'],
  });

  const [manualText, setManualText] = useState('');
  const [manualPage, setManualPage] = useState(1);

  const selectedBook = useMemo(
    () => books.find((b) => b.id === selectedBookId) ?? null,
    [books, selectedBookId]
  );

  const availableGrades = useMemo(() => {
    const preset = STAGES_GRADES_CATALOG.find((s) => s.stageName === metaForm.stageName);
    return preset ? preset.grades : STAGES_GRADES_CATALOG.flatMap((s) => s.grades);
  }, [metaForm.stageName]);

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return books;
    return books.filter(
      (b) =>
        b.title.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        b.subjectName.toLowerCase().includes(q) ||
        b.gradeName.toLowerCase().includes(q) ||
        b.rawText.toLowerCase().includes(q)
    );
  }, [books, searchQuery]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const parsed = await parseUploadedBookFile(file);

      // Duplicate check by contentHash
      const existingDup = books.find((b) => b.contentHash && b.contentHash === parsed.contentHash);
      if (existingDup) {
        setSelectedBookId(existingDup.id);
        notify(
          'info',
          `هذا الكتاب مطابق لمحتوى "${existingDup.title}" الموجود مسبقاً، وتم فتحه لمنع التكرار.`
        );
        return;
      }

      const indexed = indexBookContentLocally(parsed.pages, parsed.extractedTables ?? []);
      const now = new Date().toISOString();

      const book: BookResource = {
        id: `book_${Date.now()}`,
        title: metaForm.title.trim() || file.name.replace(/\.[^.]+$/, ''),
        author: metaForm.author.trim() || 'غير محدد',
        publisher: metaForm.publisher.trim() || 'غير محدد',
        bookCategory: metaForm.bookCategory,
        specialtyName: metaForm.specialtyName.trim(),
        subjectName: metaForm.subjectName.trim(),
        stageName: metaForm.stageName.trim(),
        gradeName: metaForm.gradeName.trim(),
        semesterName: metaForm.semesterName.trim(),
        academicYear: metaForm.academicYear.trim(),
        scopeType: metaForm.scopeType,
        fileName: file.name,
        fileType: parsed.fileType,
        fileSize: file.size,
        contentHash: parsed.contentHash,
        totalPages: parsed.totalPages,
        pages: parsed.pages,
        rawText: parsed.rawText,
        imageDataUrl: parsed.imageDataUrl,
        indexedItems: indexed,
        reviewStatus: 'pending_review',
        createdAt: now,
        updatedAt: now,
      };

      await saveRecord('books', book);
      setSelectedBookId(book.id);
      notify(
        'success',
        `تم رفع "${book.title}" (${book.totalPages} صفحة) واستخراج ${indexed.length} عنصراً للمراجعة قبل الاعتماد.`
      );
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'تعذر تحليل الملف المرفوع.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleManualEntrySave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!metaForm.title.trim() || !manualText.trim()) {
      notify('error', 'أدخل اسم الكتاب/المرجع ونص المحتوى.');
      return;
    }
    const contentHash = computeContentHash(manualText);
    const existingDup = books.find((b) => b.contentHash && b.contentHash === contentHash);
    if (existingDup) {
      setSelectedBookId(existingDup.id);
      notify('info', `النص المدخل مطابق لكتاب "${existingDup.title}" الموجود مسبقاً.`);
      return;
    }

    const pages = [{ pageNumber: manualPage, text: manualText.trim() }];
    const indexed = indexBookContentLocally(pages);
    const now = new Date().toISOString();
    const book: BookResource = {
      id: `book_${Date.now()}`,
      title: metaForm.title.trim(),
      author: metaForm.author.trim() || 'غير محدد',
      publisher: metaForm.publisher.trim() || 'غير محدد',
      bookCategory: metaForm.bookCategory,
      specialtyName: metaForm.specialtyName.trim(),
      subjectName: metaForm.subjectName.trim(),
      stageName: metaForm.stageName.trim(),
      gradeName: metaForm.gradeName.trim(),
      semesterName: metaForm.semesterName.trim(),
      academicYear: metaForm.academicYear.trim(),
      scopeType: metaForm.scopeType,
      fileName: 'manual-entry.txt',
      fileType: 'txt',
      fileSize: manualText.length,
      contentHash,
      totalPages: 1,
      pages,
      rawText: manualText.trim(),
      indexedItems: indexed,
      reviewStatus: 'pending_review',
      createdAt: now,
      updatedAt: now,
    };
    await saveRecord('books', book);
    setSelectedBookId(book.id);
    setManualText('');
    notify('success', 'تم حفظ المرجع وفهرسته المبدئية بانتظار مراجعتك.');
  };

  const handleToggleItemApproval = async (itemId: string) => {
    if (!selectedBook) return;
    const nextItems = selectedBook.indexedItems.map((it) =>
      it.id === itemId ? { ...it, approved: !it.approved } : it
    );
    await saveRecord('books', {
      ...selectedBook,
      indexedItems: nextItems,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleSaveEditedItem = async (itemId: string) => {
    if (!selectedBook) return;
    const trimmed = editingItemContent.trim();
    if (!trimmed) return;
    const nextItems = selectedBook.indexedItems.map((it) =>
      it.id === itemId ? { ...it, content: trimmed } : it
    );
    await saveRecord('books', {
      ...selectedBook,
      indexedItems: nextItems,
      updatedAt: new Date().toISOString(),
    });
    setEditingItemId(null);
    notify('success', 'تم تعديل العنصر المستخرج بنجاح.');
  };

  const handleApproveBook = async () => {
    if (!selectedBook) return;
    const nextItems = selectedBook.indexedItems.map((it) => ({ ...it, approved: true }));
    await saveRecord('books', {
      ...selectedBook,
      indexedItems: nextItems,
      reviewStatus: 'approved',
      rejectionReason: undefined,
      updatedAt: new Date().toISOString(),
    });
    notify('success', 'تم اعتماد محتوى الكتاب وفهرسته.');
  };

  const handleRejectBook = async () => {
    if (!selectedBook) return;
    if (!rejectionInput.trim()) {
      notify('error', 'يرجى كتابة سبب الرفض.');
      return;
    }
    await saveRecord('books', {
      ...selectedBook,
      reviewStatus: 'rejected',
      rejectionReason: rejectionInput.trim(),
      updatedAt: new Date().toISOString(),
    });
    setRejectionInput('');
    notify('info', 'تم رفض الكتاب مع توثيق السبب.');
  };

  const handlePromoteLessonFromItem = async (item: BookIndexedItem) => {
    if (!selectedBook) return;
    if (!item.approved && selectedBook.reviewStatus !== 'approved') {
      notify('error', 'لا يمكن تحويل عنصر مفهرس إلى درس قبل مراجعته واعتماده أولاً.');
      return;
    }
    const matchingSubject = curricula.find(
      (c) => c.type === 'subject' && c.name === selectedBook.subjectName
    );
    const matchingUnit =
      units.find((u) => u.bookId === selectedBook.id) ??
      units.find((u) => u.subjectId === matchingSubject?.id) ??
      units[0];
    const now = new Date().toISOString();
    const newLesson: CurriculumLesson = {
      id: `lesson_${Date.now()}`,
      unitId: matchingUnit?.id ?? '',
      subjectId: matchingSubject?.id ?? '',
      subjectName: selectedBook.subjectName,
      stageName: selectedBook.stageName,
      gradeName: selectedBook.gradeName,
      semesterName: selectedBook.semesterName,
      unitTitle: matchingUnit?.title ?? 'الوحدة الأولى',
      title: item.title,
      bookId: selectedBook.id,
      bookTitle: selectedBook.title,
      pageRange: item.pageNumber ? String(item.pageNumber) : undefined,
      content: item.content,
      concepts: selectedBook.indexedItems
        .filter((x) => x.approved && (x.kind === 'definition' || x.kind === 'law'))
        .slice(0, 5)
        .map((x) => x.content),
      objectives: [],
      activities: selectedBook.indexedItems
        .filter((x) => x.approved && x.kind === 'activity')
        .slice(0, 5)
        .map((x) => x.content),
      assessmentQuestions: selectedBook.indexedItems
        .filter((x) => x.approved && x.kind === 'question')
        .slice(0, 5)
        .map((x) => x.content),
      order: 1,
      createdAt: now,
      updatedAt: now,
    };
    await saveRecord('lessons', newLesson);
    notify(
      'success',
      `تم إنشاء الدرس "${newLesson.title}" وربطه بكتاب "${selectedBook.title}" ص ${item.pageNumber ?? '—'}.`
    );
  };

  return (
    <div className="space-y-6">
      {/* Header & Upload Panel */}
      <section className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-5">
        <div>
          <h2 className="font-heading text-xl font-bold">استيراد المناهج ومكتبة الكتب المدرسية</h2>
          <p className="text-xs text-[#122328]/70 dark:text-[#EAF2F3]/70 mt-1">
            استورد الكتب الوزارية والمصاحبة بصيغ PDF وDOCX والصور والملفات النصية مع استخراج النصوص والعناوين والجداول والمعادلات والأشكال وربطها برقم الصفحة ومنع التكرار.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <input
            type="text"
            value={metaForm.title}
            onChange={(e) => setMetaForm((p) => ({ ...p, title: e.target.value }))}
            placeholder="اسم الكتاب أو المرجع"
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
          />
          <select
            value={metaForm.bookCategory}
            onChange={(e) =>
              setMetaForm((p) => ({
                ...p,
                bookCategory: e.target.value as NonNullable<BookResource['bookCategory']>,
              }))
            }
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
          >
            <option value="ministerial">منهج وزاري رسمي</option>
            <option value="companion">كتاب مصاحب / إثرائي</option>
            <option value="reference">مرجع علمي</option>
          </select>
          <input
            type="text"
            value={metaForm.author}
            onChange={(e) => setMetaForm((p) => ({ ...p, author: e.target.value }))}
            placeholder="المؤلف / قطاع المناهج"
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
          />
          <select
            value={metaForm.scopeType}
            onChange={(e) => setMetaForm((p) => ({ ...p, scopeType: e.target.value as BookResource['scopeType'] }))}
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
          >
            <option value="full_book">كتاب كامل</option>
            <option value="chapter">فصل منفصل</option>
            <option value="unit">وحدة دراسية</option>
            <option value="lesson">درس مفرد</option>
          </select>
          <select
            value={metaForm.stageName}
            onChange={(e) => setMetaForm((p) => ({ ...p, stageName: e.target.value, gradeName: '' }))}
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
          >
            {STAGES_GRADES_CATALOG.map((st) => (
              <option key={st.stageName} value={st.stageName}>
                {st.stageName}
              </option>
            ))}
          </select>
          <select
            value={metaForm.gradeName}
            onChange={(e) => setMetaForm((p) => ({ ...p, gradeName: e.target.value }))}
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
          >
            <option value="">اختر الصف الدراسي...</option>
            {availableGrades.map((gr) => (
              <option key={gr} value={gr}>
                {gr}
              </option>
            ))}
          </select>
          <select
            value={metaForm.semesterName}
            onChange={(e) => setMetaForm((p) => ({ ...p, semesterName: e.target.value }))}
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
          >
            {STANDARD_SEMESTERS.map((sem) => (
              <option key={sem} value={sem}>
                {sem}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={metaForm.subjectName}
            onChange={(e) => setMetaForm((p) => ({ ...p, subjectName: e.target.value }))}
            placeholder="المادة الدراسية (مثل: الرياضيات)"
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 rounded-lg bg-[#0F4C5C] hover:bg-[#08323D] text-white px-5 py-2.5 text-sm font-semibold cursor-pointer">
            <Upload className="w-4 h-4" />
            <span>{uploading ? 'جارٍ القراءة والفهرسة...' : 'استيراد كتاب أو ملف (PDF, DOCX, TXT, MD, صور)'}</span>
            <input
              type="file"
              accept=".pdf,.docx,.txt,.md,.jpg,.jpeg,.png,.webp"
              onChange={handleFileUpload}
              disabled={uploading}
              className="hidden"
            />
          </label>
          <span className="text-xs opacity-65">تتم المعالجة والفحص ضد التكرار محلياً، ويخضع الفهرس لمراجعتك قبل الاعتماد.</span>
        </div>

        {/* Manual Page Text Input */}
        <form onSubmit={handleManualEntrySave} className="pt-4 border-t border-[#CAD7D6] dark:border-[#2D4850] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold">أو إدخال نص مرجع / صفحة كتاب يدوياً:</span>
            <div className="flex items-center gap-2 text-xs">
              <span>رقم الصفحة:</span>
              <input
                type="number"
                min={1}
                value={manualPage}
                onChange={(e) => setManualPage(Math.max(1, Number(e.target.value)))}
                className="w-20 rounded border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-2 py-1 font-mono-num"
              />
            </div>
          </div>
          <textarea
            rows={3}
            value={manualText}
            onChange={(e) => setManualText(e.target.value)}
            placeholder="الصق نص الدرس أو الجدول أو الصفحة هنا..."
            className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="px-4 py-1.5 rounded-lg border border-[#0F4C5C] text-[#0F4C5C] dark:border-[#6EC3D1] dark:text-[#6EC3D1] text-xs font-semibold cursor-pointer"
          >
            إضافة وفهرسة النص المدخل
          </button>
        </form>
      </section>

      {/* Books Grid + Indexing Review Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-heading text-lg font-bold">الكتب والمراجع ({filteredBooks.length})</h3>
            <div className="relative w-44">
              <Search className="w-3.5 h-3.5 absolute right-2.5 top-2.5 opacity-50" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="بحث في المكتبة..."
                className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] pr-8 pl-2 py-1.5 text-xs"
              />
            </div>
          </div>

          {filteredBooks.length === 0 ? (
            <div className="py-10 text-center border border-dashed border-[#CAD7D6] dark:border-[#2D4850] rounded-lg">
              <BookOpen className="w-8 h-8 mx-auto opacity-40 mb-2" />
              <p className="text-sm opacity-70">المكتبة فارغة حالياً. ارفع أول كتاب أو مرجع للبدء.</p>
            </div>
          ) : (
            <div className="divide-y divide-[#CAD7D6]/60 dark:divide-[#2D4850]">
              {filteredBooks.map((book) => (
                <div
                  key={book.id}
                  className={`py-3 px-2 rounded-lg flex items-start justify-between gap-2 ${
                    selectedBookId === book.id ? 'bg-[#EEF3F2] dark:bg-[#1A2F35]' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedBookId(book.id)}
                    className="text-right flex-1 min-w-0 cursor-pointer"
                  >
                    <p className="font-semibold text-sm truncate">{book.title}</p>
                    <p className="text-xs opacity-70 mt-0.5">
                      {book.subjectName || 'مادة غير محددة'} · {book.gradeName || 'صف غير محدد'} · {book.totalPages} ص
                    </p>
                    <p className="text-xs mt-1">
                      {book.reviewStatus === 'approved' ? (
                        <span className="text-[#1E7E5F] font-medium">معتمد · {book.indexedItems.length} عنصر</span>
                      ) : book.reviewStatus === 'rejected' ? (
                        <span className="text-red-600 font-medium">مرفوض: {book.rejectionReason}</span>
                      ) : (
                        <span className="text-[#B87F1B] dark:text-[#D9A441] font-medium">بانتظار المراجعة</span>
                      )}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedBookId === book.id) setSelectedBookId(null);
                      deleteRecord('books', book.id);
                    }}
                    className="p-1.5 text-red-600 cursor-pointer"
                    title="حذف الكتاب"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Book Indexing & Review Workspace */}
        <section className="lg:col-span-7 rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-5">
          {!selectedBook ? (
            <div className="py-16 text-center space-y-2">
              <ListTree className="w-9 h-9 mx-auto opacity-40" />
              <p className="text-sm opacity-75">اختر كتاباً من القائمة لمراجعة الفهرسة واستعراض الجداول والصفحات واعتماد المحتوى.</p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#CAD7D6] dark:border-[#2D4850]">
                <div>
                  <h3 className="font-heading text-lg font-bold">{selectedBook.title}</h3>
                  <p className="text-xs opacity-70 mt-0.5">
                    {selectedBook.stageName || 'مرحلة غير محددة'} · {selectedBook.gradeName || 'صف غير محدد'} · {selectedBook.semesterName || '—'} · الصيغة: {selectedBook.fileType.toUpperCase()}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleApproveBook}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1E7E5F] text-white text-xs font-semibold cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>اعتماد الكل</span>
                </button>
              </div>

              {selectedBook.imageDataUrl && (
                <img
                  src={selectedBook.imageDataUrl}
                  alt={selectedBook.title}
                  className="max-h-64 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] object-contain"
                  referrerPolicy="no-referrer"
                />
              )}

              {/* Reject with reason */}
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={rejectionInput}
                  onChange={(e) => setRejectionInput(e.target.value)}
                  placeholder="سبب الرفض (عند الرفض فقط)..."
                  className="flex-1 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={handleRejectBook}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-600 text-red-600 text-xs font-medium cursor-pointer"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>رفض مع السبب</span>
                </button>
              </div>

              {/* Indexed Items */}
              <div className="space-y-2 max-h-[440px] overflow-y-auto">
                <h4 className="font-heading font-bold text-sm">
                  العناصر المستخرجة للمراجعة ({selectedBook.indexedItems.length})
                </h4>
                {selectedBook.indexedItems.length === 0 ? (
                  <p className="text-xs opacity-70 py-4">
                    لم يتم العثور على عناوين أو جداول منسقة تلقائياً داخل النص.
                  </p>
                ) : (
                  selectedBook.indexedItems.map((item) => (
                    <div
                      key={item.id}
                      className="p-3 rounded-lg bg-[#EEF3F2] dark:bg-[#1A2F35] space-y-2"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 text-xs opacity-75">
                            <span className="font-bold text-[#0F4C5C] dark:text-[#6EC3D1]">{KIND_LABELS[item.kind]}</span>
                            <span aria-hidden="true">·</span>
                            <span>المصدر: {selectedBook.title}</span>
                            {item.pageNumber && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono-num">ص {item.pageNumber}</span>
                              </>
                            )}
                          </div>
                          {editingItemId === item.id ? (
                            <div className="flex gap-2 mt-1.5">
                              <input
                                type="text"
                                value={editingItemContent}
                                onChange={(e) => setEditingItemContent(e.target.value)}
                                className="flex-1 rounded border border-[#0F4C5C] px-2.5 py-1 text-xs bg-white dark:bg-[#0B1619]"
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveEditedItem(item.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#1E7E5F] text-white text-xs cursor-pointer"
                              >
                                <Save className="w-3 h-3" />
                                <span>حفظ</span>
                              </button>
                            </div>
                          ) : (
                            <p className="text-sm font-medium mt-1">{item.content}</p>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingItemId(item.id);
                              setEditingItemContent(item.content);
                            }}
                            className="p-1 rounded border border-[#CAD7D6] dark:border-[#2D4850] cursor-pointer"
                            title="تعديل النص المستخرج"
                          >
                            <Edit3 className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleItemApproval(item.id)}
                            className={`px-2.5 py-1 rounded text-xs cursor-pointer ${
                              item.approved
                                ? 'bg-[#1E7E5F] text-white'
                                : 'border border-[#CAD7D6] dark:border-[#2D4850]'
                            }`}
                          >
                            {item.approved ? 'معتمد' : 'اعتماد'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePromoteLessonFromItem(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0F4C5C] text-white text-xs cursor-pointer"
                            title="تحويل إلى درس في المنهج"
                          >
                            <PlusCircle className="w-3 h-3" />
                            <span>كدرس</span>
                          </button>
                        </div>
                      </div>

                      {item.tableRows && item.tableRows.length > 0 && (
                        <div className="overflow-x-auto pt-1">
                          <table className="w-full text-xs border border-[#CAD7D6] dark:border-[#2D4850] bg-white dark:bg-[#122227]">
                            <tbody>
                              {item.tableRows.slice(0, 6).map((row, rIdx) => (
                                <tr key={rIdx} className="border-b border-[#CAD7D6]/60 dark:border-[#2D4850]">
                                  {row.map((cell, cIdx) => (
                                    <td key={cIdx} className="px-2 py-1 border-l border-[#CAD7D6]/40">
                                      {cell}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
};
