import React, { useMemo } from 'react';
import type { BookResource, CurriculumLesson, CurriculumNode, CurriculumUnit } from '../types';
import { getCascadedCurriculumData } from '../utils/curriculumCatalog';

export interface CascadingSelectionValue {
  stage: string;
  grade: string;
  semester: string;
  subject: string;
  bookId: string;
  unitId: string;
  lessonId: string;
}

interface Props {
  curricula: CurriculumNode[];
  books: BookResource[];
  units: CurriculumUnit[];
  lessons: CurriculumLesson[];
  value: CascadingSelectionValue;
  onChange: (next: CascadingSelectionValue, selectedLesson?: CurriculumLesson) => void;
  showBook?: boolean;
  showUnit?: boolean;
  showLesson?: boolean;
  compact?: boolean;
}

export const CascadingCurriculumSelector: React.FC<Props> = ({
  curricula,
  books,
  units,
  lessons,
  value,
  onChange,
  showBook = true,
  showUnit = true,
  showLesson = true,
  compact = false,
}) => {
  const cascade = useMemo(
    () =>
      getCascadedCurriculumData({
        curricula,
        books,
        units,
        lessons,
        stage: value.stage,
        grade: value.grade,
        semester: value.semester,
        subject: value.subject,
        bookId: value.bookId,
        unitId: value.unitId,
      }),
    [curricula, books, units, lessons, value]
  );

  const handleFieldChange = (field: keyof CascadingSelectionValue, nextVal: string) => {
    const next: CascadingSelectionValue = { ...value, [field]: nextVal };
    if (field === 'stage') {
      next.grade = '';
      next.subject = '';
      next.bookId = '';
      next.unitId = '';
      next.lessonId = '';
    } else if (field === 'grade') {
      next.subject = '';
      next.bookId = '';
      next.unitId = '';
      next.lessonId = '';
    } else if (field === 'semester') {
      next.subject = '';
      next.bookId = '';
      next.unitId = '';
      next.lessonId = '';
    } else if (field === 'subject') {
      next.bookId = '';
      next.unitId = '';
      next.lessonId = '';
    } else if (field === 'bookId') {
      next.unitId = '';
      next.lessonId = '';
    } else if (field === 'unitId') {
      next.lessonId = '';
    }
    const chosenLesson =
      field === 'lessonId' && nextVal
        ? lessons.find((l) => l.id === nextVal)
        : undefined;
    onChange(next, chosenLesson);
  };

  const selectClass =
    'w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-xs md:text-sm';

  return (
    <div
      className={`grid gap-3 ${
        compact
          ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
          : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
      }`}
    >
      <div>
        <label className="block text-[11px] font-bold mb-1 opacity-75">1. المرحلة الدراسية</label>
        <select
          value={value.stage}
          onChange={(e) => handleFieldChange('stage', e.target.value)}
          className={selectClass}
        >
          <option value="">كل المراحل ({cascade.stages.length})</option>
          {cascade.stages.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-[11px] font-bold mb-1 opacity-75">2. الصف الدراسي</label>
        <select
          value={value.grade}
          onChange={(e) => handleFieldChange('grade', e.target.value)}
          className={selectClass}
        >
          <option value="">كل الصفوف المرتبطة ({cascade.grades.length})</option>
          {cascade.grades.map((gr) => (
            <option key={gr} value={gr}>
              {gr}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-[11px] font-bold mb-1 opacity-75">3. الفصل الدراسي</label>
        <select
          value={value.semester}
          onChange={(e) => handleFieldChange('semester', e.target.value)}
          className={selectClass}
        >
          <option value="">كل الفصول الدراسية ({cascade.semesters.length})</option>
          {cascade.semesters.map((sem) => (
            <option key={sem} value={sem}>
              {sem}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-[11px] font-bold mb-1 opacity-75">4. المادة الدراسية</label>
        <select
          value={value.subject}
          onChange={(e) => handleFieldChange('subject', e.target.value)}
          className={selectClass}
        >
          <option value="">كل المواد المطابقة ({cascade.subjectNames.length})</option>
          {cascade.subjectNames.map((sub) => (
            <option key={sub} value={sub}>
              {sub}
            </option>
          ))}
        </select>
      </div>

      {showBook && (
        <div>
          <label className="block text-[11px] font-bold mb-1 opacity-75">5. الكتاب المعتمد</label>
          <select
            value={value.bookId}
            onChange={(e) => handleFieldChange('bookId', e.target.value)}
            className={selectClass}
          >
            <option value="">كل الكتب المطابقة ({cascade.books.length})</option>
            {cascade.books.map((bk) => (
              <option key={bk.id} value={bk.id}>
                {bk.title}
              </option>
            ))}
          </select>
        </div>
      )}

      {showUnit && (
        <div>
          <label className="block text-[11px] font-bold mb-1 opacity-75">6. الوحدة الدراسية</label>
          <select
            value={value.unitId}
            onChange={(e) => handleFieldChange('unitId', e.target.value)}
            className={selectClass}
          >
            <option value="">كل الوحدات المطابقة ({cascade.units.length})</option>
            {cascade.units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.title}
              </option>
            ))}
          </select>
        </div>
      )}

      {showLesson && (
        <div className={compact ? 'sm:col-span-2' : 'sm:col-span-2'}>
          <label className="block text-[11px] font-bold mb-1 opacity-75">7. الدرس ({cascade.lessons.length})</label>
          <select
            value={value.lessonId}
            onChange={(e) => handleFieldChange('lessonId', e.target.value)}
            className={selectClass}
          >
            <option value="">اختر الدرس المرتبط ({cascade.lessons.length})...</option>
            {cascade.lessons.map((l) => (
              <option key={l.id} value={l.id}>
                {l.title} {l.gradeName ? `— ${l.gradeName}` : ''} {l.pageRange ? `(ص ${l.pageRange})` : ''}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
};
