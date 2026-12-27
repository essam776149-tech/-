import type { BookResource, CurriculumLesson, CurriculumNode, CurriculumUnit } from '../types';

export interface StageGradesPreset {
  stageName: string;
  grades: string[];
}

export const STAGES_GRADES_CATALOG: StageGradesPreset[] = [
  {
    stageName: 'المرحلة الابتدائية',
    grades: [
      'الصف الأول الابتدائي',
      'الصف الثاني الابتدائي',
      'الصف الثالث الابتدائي',
      'الصف الرابع الابتدائي',
      'الصف الخامس الابتدائي',
      'الصف السادس الابتدائي',
    ],
  },
  {
    stageName: 'المرحلة الإعدادية',
    grades: [
      'الصف الأول الإعدادي',
      'الصف الثاني الإعدادي',
      'الصف الثالث الإعدادي',
    ],
  },
  {
    stageName: 'المرحلة الثانوية',
    grades: [
      'الصف الأول الثانوي',
      'الصف الثاني الثانوي',
      'الصف الثالث الثانوي',
    ],
  },
];

export const ALL_STANDARD_GRADES: string[] = STAGES_GRADES_CATALOG.flatMap((s) => s.grades);

export const STANDARD_SEMESTERS: string[] = [
  'الفصل الدراسي الأول',
  'الفصل الدراسي الثاني',
];

export function inferStageFromGrade(gradeName?: string): string {
  const g = (gradeName ?? '').trim();
  if (!g) return '';
  for (const preset of STAGES_GRADES_CATALOG) {
    if (preset.grades.includes(g)) return preset.stageName;
  }
  if (g.includes('ابتدائي') || g.includes('أساسي')) return 'المرحلة الابتدائية';
  if (g.includes('إعدادي') || g.includes('متوسط')) return 'المرحلة الإعدادية';
  if (g.includes('ثانوي')) return 'المرحلة الثانوية';
  return '';
}

export interface CascadeInput {
  curricula: CurriculumNode[];
  books: BookResource[];
  units: CurriculumUnit[];
  lessons: CurriculumLesson[];
  stage?: string;
  grade?: string;
  semester?: string;
  subject?: string;
  bookId?: string;
  unitId?: string;
}

export interface CascadeResult {
  stages: string[];
  grades: string[];
  semesters: string[];
  subjects: CurriculumNode[];
  subjectNames: string[];
  books: BookResource[];
  units: CurriculumUnit[];
  lessons: CurriculumLesson[];
}

function uniqueNonEmpty(items: Array<string | undefined>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const clean = (item ?? '').trim();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out;
}

export function getCascadedCurriculumData(input: CascadeInput): CascadeResult {
  const {
    curricula,
    books,
    units,
    lessons,
    stage = '',
    grade = '',
    semester = '',
    subject = '',
    bookId = '',
    unitId = '',
  } = input;

  // 1. Stages
  const customStages = curricula.filter((c) => c.type === 'stage' && !c.archived).map((c) => c.name);
  const dataStages = [
    ...lessons.filter((l) => !l.archived).map((l) => l.stageName),
    ...books.map((b) => b.stageName),
  ];
  const stages = uniqueNonEmpty([
    ...STAGES_GRADES_CATALOG.map((s) => s.stageName),
    ...customStages,
    ...dataStages,
  ]);

  // 2. Grades strictly matching stage (if selected)
  const stageNode = curricula.find((c) => c.type === 'stage' && c.name === stage);
  const customGrades = curricula
    .filter((c) => c.type === 'grade' && !c.archived)
    .filter((c) => !stage || c.stageName === stage || c.parentId === stageNode?.id || inferStageFromGrade(c.name) === stage)
    .map((c) => c.name);

  const presetForStage = STAGES_GRADES_CATALOG.find((s) => s.stageName === stage);
  const baseGrades = stage
    ? [...(presetForStage?.grades ?? []), ...customGrades]
    : [...ALL_STANDARD_GRADES, ...customGrades];

  const dataGradesForStage = [
    ...lessons
      .filter((l) => !l.archived && (!stage || l.stageName === stage || inferStageFromGrade(l.gradeName) === stage))
      .map((l) => l.gradeName),
    ...books
      .filter((b) => !stage || b.stageName === stage || inferStageFromGrade(b.gradeName) === stage)
      .map((b) => b.gradeName),
  ];
  const grades = uniqueNonEmpty([...baseGrades, ...dataGradesForStage]);

  // 3. Semesters
  const customSemesters = curricula
    .filter((c) => c.type === 'semester' && !c.archived)
    .filter((c) => (!stage || !c.stageName || c.stageName === stage) && (!grade || !c.gradeName || c.gradeName === grade))
    .map((c) => c.name);
  const semesters = uniqueNonEmpty([...STANDARD_SEMESTERS, ...customSemesters]);

  // 4. Subjects strictly filtered by stage, grade, semester
  const activeSubjectNodes = curricula.filter((c) => c.type === 'subject' && !c.archived);
  const filteredSubjectNodes = activeSubjectNodes.filter((s) => {
    const sStage = s.stageName || inferStageFromGrade(s.gradeName);
    if (stage && sStage && sStage !== stage) return false;
    if (grade && s.gradeName && s.gradeName !== grade) return false;
    if (semester && s.semesterName && s.semesterName !== semester) return false;
    return true;
  });

  const matchingLessonSubjects = lessons
    .filter((l) => {
      if (l.archived) return false;
      const lStage = l.stageName || inferStageFromGrade(l.gradeName);
      if (stage && lStage && lStage !== stage) return false;
      if (grade && l.gradeName && l.gradeName !== grade) return false;
      if (semester && l.semesterName && l.semesterName !== semester) return false;
      return true;
    })
    .map((l) => l.subjectName);

  const matchingBookSubjects = books
    .filter((b) => {
      const bStage = b.stageName || inferStageFromGrade(b.gradeName);
      if (stage && bStage && bStage !== stage) return false;
      if (grade && b.gradeName && b.gradeName !== grade) return false;
      if (semester && b.semesterName && b.semesterName !== semester) return false;
      return true;
    })
    .map((b) => b.subjectName);

  const subjectNames = uniqueNonEmpty([
    ...filteredSubjectNodes.map((s) => s.name),
    ...matchingLessonSubjects,
    ...matchingBookSubjects,
  ]);

  // 5. Books strictly filtered by stage, grade, semester, subject
  const filteredBooks = books.filter((b) => {
    const bStage = b.stageName || inferStageFromGrade(b.gradeName);
    if (stage && bStage && bStage !== stage) return false;
    if (grade && b.gradeName && b.gradeName !== grade) return false;
    if (semester && b.semesterName && b.semesterName !== semester) return false;
    if (subject && b.subjectName !== subject) return false;
    return true;
  });

  // 6. Units strictly filtered by stage, grade, semester, subject, bookId
  const selectedSubjectIds = new Set(
    filteredSubjectNodes.filter((s) => !subject || s.name === subject).map((s) => s.id)
  );

  const filteredUnits = units.filter((u) => {
    if (u.archived) return false;
    const parentSubject = activeSubjectNodes.find((s) => s.id === u.subjectId);
    const uSubjectName = u.subjectName || parentSubject?.name || '';
    const uGradeName = u.gradeName || parentSubject?.gradeName || '';
    const uStageName = u.stageName || parentSubject?.stageName || inferStageFromGrade(uGradeName);
    const uSemesterName = u.semesterName || parentSubject?.semesterName || '';

    if (stage && uStageName && uStageName !== stage) return false;
    if (grade && uGradeName && uGradeName !== grade) return false;
    if (semester && uSemesterName && uSemesterName !== semester) return false;
    if (subject && uSubjectName !== subject && !selectedSubjectIds.has(u.subjectId)) return false;
    if (bookId && u.bookId && u.bookId !== bookId) return false;
    if (bookId && !u.bookId) {
      const hasLessonsFromBook = lessons.some((l) => l.unitId === u.id && l.bookId === bookId);
      if (!hasLessonsFromBook) return false;
    }
    return true;
  });

  // 7. Lessons strictly filtered by stage, grade, semester, subject, bookId, unitId
  const filteredLessons = lessons.filter((l) => {
    if (l.archived) return false;
    const lStage = l.stageName || inferStageFromGrade(l.gradeName);
    if (stage && lStage && lStage !== stage) return false;
    if (grade && l.gradeName && l.gradeName !== grade) return false;
    if (semester && l.semesterName && l.semesterName !== semester) return false;
    if (subject && l.subjectName !== subject) return false;
    if (bookId && l.bookId && l.bookId !== bookId) return false;
    if (unitId && l.unitId !== unitId) return false;
    return true;
  });

  return {
    stages,
    grades,
    semesters,
    subjects: filteredSubjectNodes,
    subjectNames,
    books: filteredBooks,
    units: filteredUnits,
    lessons: filteredLessons,
  };
}
