import React, { useMemo, useState } from 'react';
import {
  Plus,
  Edit3,
  Archive,
  RotateCcw,
  ArrowUp,
  ArrowDown,
  Upload,
  Download,
  Trash2,
  FolderInput,
  Search,
  Sparkles,
  FileSpreadsheet,
  GitBranch,
  Database,
  FileText,
  Image as ImageIcon,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { CurriculumLesson, CurriculumNode, CurriculumUnit } from '../types';
import { exportJsonDownload } from '../utils/exportUtils';
import { dbBulkPut } from '../db/indexedDb';
import { STAGES_GRADES_CATALOG, STANDARD_SEMESTERS, inferStageFromGrade } from '../utils/curriculumCatalog';

const NODE_TYPE_LABELS: Record<CurriculumNode['type'], string> = {
  stage: 'المراحل الدراسية',
  grade: 'الصفوف الدراسية',
  semester: 'الفصول الدراسية',
  specialty: 'التخصصات العلمية',
  subject: 'المواد الدراسية',
  section: 'الشعب',
  academicYear: 'السنوات الدراسية',
};

export const CurriculumScreen: React.FC = () => {
  const {
    curricula,
    units,
    lessons,
    books,
    saveRecord,
    deleteRecord,
    reloadAllData,
    setActiveLessonContext,
    setActiveScreen,
    notify,
  } = useApp();

  const [activeNodeType, setActiveNodeType] = useState<CurriculumNode['type']>('subject');
  const [newNodeName, setNewNodeName] = useState('');
  const [newNodeParentId, setNewNodeParentId] = useState('');
  const [nodeStageFilter, setNodeStageFilter] = useState('');
  const [nodeGradeFilter, setNodeGradeFilter] = useState('');
  const [nodeSemesterFilter, setNodeSemesterFilter] = useState('');
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [editingNodeName, setEditingNodeName] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  // Units & Lessons Builder state (strictly cascaded)
  const [builderStage, setBuilderStage] = useState('');
  const [builderGrade, setBuilderGrade] = useState('');
  const [builderSemester, setBuilderSemester] = useState('');
  const [selectedSubjectId, setSelectedSubjectId] = useState('');
  const [newUnitTitle, setNewUnitTitle] = useState('');
  const [selectedUnitId, setSelectedUnitId] = useState('');
  const [lessonForm, setLessonForm] = useState({
    id: '',
    title: '',
    stageName: '',
    gradeName: '',
    semesterName: 'الفصل الدراسي الأول',
    bookId: '',
    pageRange: '',
    content: '',
    conceptsText: '',
    objectivesText: '',
    activitiesText: '',
    assessmentText: '',
  });
  const [searchQuery, setSearchQuery] = useState('');

  const stages = useMemo(
    () => curricula.filter((c) => c.type === 'stage' && !c.archived),
    [curricula]
  );
  const grades = useMemo(
    () => curricula.filter((c) => c.type === 'grade' && !c.archived),
    [curricula]
  );
  const subjects = useMemo(
    () =>
      curricula.filter((c) => {
        if (c.type !== 'subject' || c.archived) return false;
        const cStage = c.stageName || inferStageFromGrade(c.gradeName);
        if (builderStage && cStage && cStage !== builderStage) return false;
        if (builderGrade && c.gradeName && c.gradeName !== builderGrade) return false;
        if (builderSemester && c.semesterName && c.semesterName !== builderSemester) return false;
        return true;
      }),
    [curricula, builderStage, builderGrade, builderSemester]
  );

  const visibleNodes = useMemo(
    () =>
      curricula
        .filter((c) => c.type === activeNodeType && (showArchived ? true : !c.archived))
        .sort((a, b) => a.order - b.order),
    [curricula, activeNodeType, showArchived]
  );

  const parentCandidates = useMemo(() => {
    if (activeNodeType === 'grade') return stages;
    if (activeNodeType === 'section') return grades;
    if (activeNodeType === 'subject') return grades;
    return [];
  }, [activeNodeType, stages, grades]);

  const handleSeedStandardCatalog = async () => {
    const existingNames = new Set(curricula.map((c) => `${c.type}::${c.name}`));
    const now = new Date().toISOString();
    const toInsert: CurriculumNode[] = [];
    let orderCounter = curricula.length;

    const stageIds: Record<string, string> = {};
    for (const preset of STAGES_GRADES_CATALOG) {
      const existingStage = curricula.find((c) => c.type === 'stage' && c.name === preset.stageName);
      const stageId = existingStage?.id ?? `cur_stage_${toInsert.length}_${Date.now()}`;
      stageIds[preset.stageName] = stageId;
      if (!existingNames.has(`stage::${preset.stageName}`)) {
        orderCounter += 1;
        toInsert.push({
          id: stageId,
          type: 'stage',
          name: preset.stageName,
          order: orderCounter,
          archived: false,
          createdAt: now,
          updatedAt: now,
        });
      }
      for (const gradeName of preset.grades) {
        if (!existingNames.has(`grade::${gradeName}`)) {
          orderCounter += 1;
          toInsert.push({
            id: `cur_grade_${toInsert.length}_${Date.now()}`,
            type: 'grade',
            name: gradeName,
            parentId: stageId,
            stageName: preset.stageName,
            order: orderCounter,
            archived: false,
            createdAt: now,
            updatedAt: now,
          });
        }
      }
    }

    for (const sem of STANDARD_SEMESTERS) {
      if (!existingNames.has(`semester::${sem}`)) {
        orderCounter += 1;
        toInsert.push({
          id: `cur_sem_${toInsert.length}_${Date.now()}`,
          type: 'semester',
          name: sem,
          order: orderCounter,
          archived: false,
          createdAt: now,
          updatedAt: now,
        });
      }
    }

    if (toInsert.length === 0) {
      notify('info', 'جميع المراحل والصفوف القياسية (الأول الابتدائي - الثالث الثانوي) مضافة مسبقاً.');
      return;
    }

    await dbBulkPut('curricula', toInsert);
    await reloadAllData();
    notify('success', `تمت إضافة ${toInsert.length} مرحلة وصف وفصل دراسي قياسي دون مساس بالبيانات الحالية.`);
  };

  const handleAddNode = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newNodeName.trim();
    if (!name) return;

    const duplicate = curricula.some(
      (c) =>
        c.type === activeNodeType &&
        c.name.trim() === name &&
        (c.gradeName ?? '') === nodeGradeFilter &&
        (c.semesterName ?? '') === nodeSemesterFilter
    );
    if (duplicate) {
      notify('error', `العنصر "${name}" موجود مسبقاً بنفس الارتباط.`);
      return;
    }

    const now = new Date().toISOString();
    const parentNode = curricula.find((c) => c.id === newNodeParentId);
    const derivedGrade = nodeGradeFilter || (parentNode?.type === 'grade' ? parentNode.name : '');
    const derivedStage =
      nodeStageFilter ||
      (parentNode?.type === 'stage' ? parentNode.name : inferStageFromGrade(derivedGrade));

    const node: CurriculumNode = {
      id: `cur_${activeNodeType}_${Date.now()}`,
      type: activeNodeType,
      name,
      parentId: newNodeParentId || undefined,
      stageName: derivedStage || undefined,
      gradeName: derivedGrade || undefined,
      semesterName: nodeSemesterFilter || undefined,
      order: visibleNodes.length + 1,
      archived: false,
      createdAt: now,
      updatedAt: now,
    };
    await saveRecord('curricula', node);
    setNewNodeName('');
    notify('success', `تمت إضافة "${name}" إلى ${NODE_TYPE_LABELS[activeNodeType]}.`);
  };

  const handleSaveNodeRename = async (node: CurriculumNode) => {
    const trimmed = editingNodeName.trim();
    if (!trimmed) return;
    await saveRecord('curricula', {
      ...node,
      name: trimmed,
      updatedAt: new Date().toISOString(),
    });
    setEditingNodeId(null);
    notify('success', 'تم تحديث الاسم بنجاح.');
  };

  const handleMoveNodeOrder = async (node: CurriculumNode, direction: -1 | 1) => {
    const idx = visibleNodes.findIndex((n) => n.id === node.id);
    const swapIdx = idx + direction;
    if (idx < 0 || swapIdx < 0 || swapIdx >= visibleNodes.length) return;
    const other = visibleNodes[swapIdx];
    await dbBulkPut('curricula', [
      { ...node, order: other.order, updatedAt: new Date().toISOString() },
      { ...other, order: node.order, updatedAt: new Date().toISOString() },
    ]);
    await reloadAllData();
  };

  const handleToggleArchiveNode = async (node: CurriculumNode) => {
    await saveRecord('curricula', {
      ...node,
      archived: !node.archived,
      updatedAt: new Date().toISOString(),
    });
    notify('info', node.archived ? 'تمت استعادة العنصر.' : 'تمت أرشفة العنصر.');
  };

  const subjectUnits = useMemo(
    () =>
      units
        .filter((u) => {
          if (!showArchived && u.archived) return false;
          if (selectedSubjectId && u.subjectId !== selectedSubjectId) return false;
          if (builderStage && u.stageName && u.stageName !== builderStage) return false;
          if (builderGrade && u.gradeName && u.gradeName !== builderGrade) return false;
          if (builderSemester && u.semesterName && u.semesterName !== builderSemester) return false;
          return true;
        })
        .sort((a, b) => a.order - b.order),
    [units, selectedSubjectId, builderStage, builderGrade, builderSemester, showArchived]
  );

  const handleAddUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    const subj = curricula.find((c) => c.id === selectedSubjectId) ?? subjects[0];
    if (!subj) {
      notify('error', 'أضف أو اختر مادة دراسية أولاً قبل إضافة وحدة.');
      return;
    }
    const title = newUnitTitle.trim();
    if (!title) return;
    const now = new Date().toISOString();
    const unit: CurriculumUnit = {
      id: `unit_${Date.now()}`,
      subjectId: subj.id,
      subjectName: subj.name,
      stageName: builderStage || subj.stageName || inferStageFromGrade(builderGrade || subj.gradeName),
      gradeName: builderGrade || subj.gradeName,
      semesterName: builderSemester || subj.semesterName,
      title,
      order: subjectUnits.length + 1,
      archived: false,
      createdAt: now,
      updatedAt: now,
    };
    await saveRecord('units', unit);
    setNewUnitTitle('');
    setSelectedUnitId(unit.id);
    notify('success', `تمت إضافة الوحدة "${title}".`);
  };

  const handleSaveLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    const unitId = selectedUnitId || subjectUnits[0]?.id;
    if (!unitId) {
      notify('error', 'اختر وحدة دراسية أو أضف وحدة جديدة أولاً.');
      return;
    }
    const unit = units.find((u) => u.id === unitId);
    const subj = curricula.find((c) => c.id === (unit?.subjectId || selectedSubjectId));
    const linkedBook = books.find((b) => b.id === lessonForm.bookId);

    if (!lessonForm.title.trim()) {
      notify('error', 'يرجى كتابة عنوان الدرس.');
      return;
    }

    const gradeName = lessonForm.gradeName.trim() || builderGrade || unit?.gradeName || subj?.gradeName || '';
    const stageName =
      lessonForm.stageName.trim() ||
      builderStage ||
      unit?.stageName ||
      subj?.stageName ||
      inferStageFromGrade(gradeName);

    const now = new Date().toISOString();
    const splitLines = (s: string) =>
      s
        .split(/\n+/)
        .map((l) => l.trim())
        .filter(Boolean);

    const lesson: CurriculumLesson = {
      id: lessonForm.id || `lesson_${Date.now()}`,
      unitId,
      subjectId: subj?.id ?? unit?.subjectId ?? '',
      subjectName: subj?.name ?? unit?.subjectName ?? '',
      stageName,
      gradeName,
      semesterName: lessonForm.semesterName || builderSemester || unit?.semesterName || 'الفصل الدراسي الأول',
      unitTitle: unit?.title ?? '',
      title: lessonForm.title.trim(),
      bookId: linkedBook?.id,
      bookTitle: linkedBook?.title,
      pageRange: lessonForm.pageRange.trim(),
      content: lessonForm.content.trim(),
      concepts: splitLines(lessonForm.conceptsText),
      objectives: splitLines(lessonForm.objectivesText),
      activities: splitLines(lessonForm.activitiesText),
      assessmentQuestions: splitLines(lessonForm.assessmentText),
      order: lessons.filter((l) => l.unitId === unitId).length + 1,
      archived: false,
      createdAt: now,
      updatedAt: now,
    };

    await saveRecord('lessons', lesson);
    setLessonForm({
      id: '',
      title: '',
      stageName: builderStage,
      gradeName: builderGrade,
      semesterName: builderSemester || 'الفصل الدراسي الأول',
      bookId: '',
      pageRange: '',
      content: '',
      conceptsText: '',
      objectivesText: '',
      activitiesText: '',
      assessmentText: '',
    });
    notify('success', `تم حفظ الدرس "${lesson.title}" وربطه بالمنهج.`);
  };

  const handleMoveLessonUnit = async (lesson: CurriculumLesson, newUnitId: string) => {
    const targetUnit = units.find((u) => u.id === newUnitId);
    if (!targetUnit) return;
    await saveRecord('lessons', {
      ...lesson,
      unitId: targetUnit.id,
      unitTitle: targetUnit.title,
      updatedAt: new Date().toISOString(),
    });
    notify('success', `تم نقل الدرس إلى وحدة "${targetUnit.title}".`);
  };

  const filteredLessons = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return lessons
      .filter((l) => (showArchived ? true : !l.archived))
      .filter((l) => (!builderStage ? true : l.stageName === builderStage))
      .filter((l) => (!builderGrade ? true : l.gradeName === builderGrade))
      .filter((l) => (!builderSemester ? true : !l.semesterName || l.semesterName === builderSemester))
      .filter((l) => (!selectedUnitId ? true : l.unitId === selectedUnitId))
      .filter((l) =>
        !q
          ? true
          : l.title.toLowerCase().includes(q) ||
            l.subjectName.toLowerCase().includes(q) ||
            l.gradeName.toLowerCase().includes(q) ||
            l.content.toLowerCase().includes(q)
      );
  }, [lessons, showArchived, builderStage, builderGrade, builderSemester, selectedUnitId, searchQuery]);

  const handleLaunchForLesson = (
    lesson: CurriculumLesson,
    target: 'question-bank' | 'worksheets' | 'concept-maps' | 'summaries' | 'posters' | 'smart-prep'
  ) => {
    setActiveLessonContext({
      lessonId: lesson.id,
      subject: lesson.subjectName,
      stage: lesson.stageName,
      grade: lesson.gradeName,
      unit: lesson.unitTitle,
      lessonTitle: lesson.title,
    });
    setActiveScreen(target);
  };

  const handleExportCurriculum = () => {
    exportJsonDownload(
      {
        type: 'golden-prep-curriculum',
        version: '2.0.0',
        exportedAt: new Date().toISOString(),
        curricula,
        units,
        lessons,
      },
      'هيكل-المناهج-الدراسية.json'
    );
    notify('success', 'تم تصدير هيكل المناهج والدروس إلى ملف JSON.');
  };

  const handleImportCurriculum = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as {
        curricula?: CurriculumNode[];
        units?: CurriculumUnit[];
        lessons?: CurriculumLesson[];
      };
      if (Array.isArray(parsed.curricula)) await dbBulkPut('curricula', parsed.curricula);
      if (Array.isArray(parsed.units)) await dbBulkPut('units', parsed.units);
      if (Array.isArray(parsed.lessons)) await dbBulkPut('lessons', parsed.lessons);
      await reloadAllData();
      notify('success', 'تم استيراد المناهج والوحدات والدروس بنجاح.');
    } catch {
      notify('error', 'فشل قراءة ملف المناهج. تأكد من صحة صيغة JSON.');
    } finally {
      e.target.value = '';
    }
  };

  const availableGradesForBuilder = useMemo(() => {
    if (!builderStage) {
      return Array.from(
        new Set([...STAGES_GRADES_CATALOG.flatMap((s) => s.grades), ...grades.map((g) => g.name)])
      );
    }
    const preset = STAGES_GRADES_CATALOG.find((s) => s.stageName === builderStage)?.grades ?? [];
    const custom = grades
      .filter((g) => g.stageName === builderStage || inferStageFromGrade(g.name) === builderStage)
      .map((g) => g.name);
    return Array.from(new Set([...preset, ...custom]));
  }, [builderStage, grades]);

  return (
    <div className="space-y-6">
      {/* Top Toolbar */}
      <div className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-heading text-xl font-bold">مركز بناء المناهج والمحتوى التعليمي</h2>
          <p className="text-xs text-[#122328]/70 dark:text-[#EAF2F3]/70 mt-1">
            أضف وأدر المراحل (الأول الابتدائي إلى الثالث الثانوي)، والصفوف، والفصول، والتخصصات، والمواد، والكتب، والوحدات، والدروس، وبنوك الأسئلة.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSeedStandardCatalog}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[#B87F1B] hover:bg-[#9c6912] text-white cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>إضافة المراحل والصفوف القياسية (1-12)</span>
          </button>
          <label className="inline-flex items-center gap-1.5 text-xs px-3 py-2 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] cursor-pointer">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="accent-[#0F4C5C]"
            />
            <span>إظهار المؤرشف</span>
          </label>
          <button
            type="button"
            onClick={handleExportCurriculum}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] hover:bg-[#EEF3F2] dark:hover:bg-[#1A2F35] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>تصدير المناهج</span>
          </button>
          <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-[#0F4C5C] text-white cursor-pointer hover:bg-[#08323D]">
            <Upload className="w-3.5 h-3.5" />
            <span>استيراد JSON</span>
            <input type="file" accept=".json" onChange={handleImportCurriculum} className="hidden" />
          </label>
        </div>
      </div>

      {/* Section A: Structural Hierarchy */}
      <section className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-5">
        <div className="flex flex-wrap gap-1.5 p-1 bg-[#EEF3F2] dark:bg-[#1A2F35] rounded-lg">
          {(Object.keys(NODE_TYPE_LABELS) as CurriculumNode['type'][]).map((typeKey) => (
            <button
              key={typeKey}
              type="button"
              onClick={() => {
                setActiveNodeType(typeKey);
                setNewNodeParentId('');
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                activeNodeType === typeKey
                  ? 'bg-[#FFFFFF] dark:bg-[#122227] text-[#0F4C5C] dark:text-[#6EC3D1] shadow-sm font-bold'
                  : 'text-[#122328]/75 dark:text-[#EAF2F3]/75 hover:text-[#122328]'
              }`}
            >
              {NODE_TYPE_LABELS[typeKey]}
            </button>
          ))}
        </div>

        <form onSubmit={handleAddNode} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <input
            type="text"
            value={newNodeName}
            onChange={(e) => setNewNodeName(e.target.value)}
            placeholder={`أضف عنصراً جديداً إلى ${NODE_TYPE_LABELS[activeNodeType]}...`}
            className="sm:col-span-4 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3.5 py-2 text-sm"
          />
          {activeNodeType === 'subject' && (
            <>
              <select
                value={nodeStageFilter}
                onChange={(e) => {
                  setNodeStageFilter(e.target.value);
                  setNodeGradeFilter('');
                }}
                className="sm:col-span-2 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-2.5 py-2 text-xs"
              >
                <option value="">المرحلة (اختياري)</option>
                {STAGES_GRADES_CATALOG.map((s) => (
                  <option key={s.stageName} value={s.stageName}>
                    {s.stageName}
                  </option>
                ))}
              </select>
              <select
                value={nodeGradeFilter}
                onChange={(e) => setNodeGradeFilter(e.target.value)}
                className="sm:col-span-2 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-2.5 py-2 text-xs"
              >
                <option value="">الصف (اختياري)</option>
                {(nodeStageFilter
                  ? STAGES_GRADES_CATALOG.find((s) => s.stageName === nodeStageFilter)?.grades ?? []
                  : STAGES_GRADES_CATALOG.flatMap((s) => s.grades)
                ).map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
              <select
                value={nodeSemesterFilter}
                onChange={(e) => setNodeSemesterFilter(e.target.value)}
                className="sm:col-span-2 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-2.5 py-2 text-xs"
              >
                <option value="">الفصل (اختياري)</option>
                {STANDARD_SEMESTERS.map((sem) => (
                  <option key={sem} value={sem}>
                    {sem}
                  </option>
                ))}
              </select>
            </>
          )}
          {activeNodeType !== 'subject' && parentCandidates.length > 0 && (
            <select
              value={newNodeParentId}
              onChange={(e) => setNewNodeParentId(e.target.value)}
              className="sm:col-span-4 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
            >
              <option value="">ارتباط اختياري بالعنصر الأب...</option>
              {parentCandidates.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}
          <button
            type="submit"
            className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0F4C5C] hover:bg-[#08323D] text-white px-4 py-2 text-sm font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة</span>
          </button>
        </form>

        {visibleNodes.length === 0 ? (
          <p className="text-sm text-center py-6 text-[#122328]/60 dark:text-[#EAF2F3]/60 border border-dashed border-[#CAD7D6] dark:border-[#2D4850] rounded-lg">
            لا توجد عناصر مضافة في {NODE_TYPE_LABELS[activeNodeType]} بعد. أضف أول عنصر من الحقل أعلاه.
          </p>
        ) : (
          <div className="divide-y divide-[#CAD7D6]/60 dark:divide-[#2D4850] max-h-72 overflow-y-auto">
            {visibleNodes.map((node, index) => (
              <div key={node.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <span className="font-mono-num text-xs opacity-60 w-6">{index + 1}.</span>
                  {editingNodeId === node.id ? (
                    <div className="flex items-center gap-2 flex-1">
                      <input
                        type="text"
                        value={editingNodeName}
                        onChange={(e) => setEditingNodeName(e.target.value)}
                        className="rounded border border-[#0F4C5C] px-2.5 py-1 text-sm bg-transparent flex-1"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveNodeRename(node)}
                        className="px-3 py-1 rounded bg-[#1E7E5F] text-white text-xs cursor-pointer"
                      >
                        حفظ
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingNodeId(null)}
                        className="px-2 py-1 rounded border text-xs cursor-pointer"
                      >
                        إلغاء
                      </button>
                    </div>
                  ) : (
                    <div className="min-w-0">
                      <span className={`text-sm font-medium ${node.archived ? 'line-through opacity-50' : ''}`}>
                        {node.name}
                      </span>
                      {(node.stageName || node.gradeName || node.semesterName || node.parentId) && (
                        <span className="text-xs opacity-60 mr-2">
                          · {[node.stageName, node.gradeName, node.semesterName, curricula.find((c) => c.id === node.parentId)?.name]
                            .filter(Boolean)
                            .join(' / ')}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleMoveNodeOrder(node, -1)}
                    title="تحريك لأعلى"
                    className="p-1.5 rounded hover:bg-[#EEF3F2] dark:hover:bg-[#1A2F35] cursor-pointer"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMoveNodeOrder(node, 1)}
                    title="تحريك لأسفل"
                    className="p-1.5 rounded hover:bg-[#EEF3F2] dark:hover:bg-[#1A2F35] cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingNodeId(node.id);
                      setEditingNodeName(node.name);
                    }}
                    title="إعادة تسمية"
                    className="p-1.5 rounded hover:bg-[#EEF3F2] dark:hover:bg-[#1A2F35] cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleArchiveNode(node)}
                    title={node.archived ? 'استعادة' : 'أرشفة'}
                    className="p-1.5 rounded hover:bg-[#EEF3F2] dark:hover:bg-[#1A2F35] cursor-pointer"
                  >
                    {node.archived ? <RotateCcw className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteRecord('curricula', node.id)}
                    title="حذف"
                    className="p-1.5 rounded text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Cascading Scope Filter for Units & Lessons */}
      <section className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-5">
        <p className="text-xs font-bold mb-3 opacity-80">التصفية المترابطة للوحدات والدروس (المرحلة ← الصف ← الفصل ← المادة)</p>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <select
            value={builderStage}
            onChange={(e) => {
              setBuilderStage(e.target.value);
              setBuilderGrade('');
              setSelectedSubjectId('');
              setSelectedUnitId('');
            }}
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-xs md:text-sm"
          >
            <option value="">كل المراحل الدراسية</option>
            {STAGES_GRADES_CATALOG.map((st) => (
              <option key={st.stageName} value={st.stageName}>
                {st.stageName}
              </option>
            ))}
          </select>
          <select
            value={builderGrade}
            onChange={(e) => {
              setBuilderGrade(e.target.value);
              setSelectedSubjectId('');
              setSelectedUnitId('');
            }}
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-xs md:text-sm"
          >
            <option value="">كل الصفوف المرتبطة</option>
            {availableGradesForBuilder.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
          <select
            value={builderSemester}
            onChange={(e) => {
              setBuilderSemester(e.target.value);
              setSelectedSubjectId('');
              setSelectedUnitId('');
            }}
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-xs md:text-sm"
          >
            <option value="">كل الفصول الدراسية</option>
            {STANDARD_SEMESTERS.map((sem) => (
              <option key={sem} value={sem}>
                {sem}
              </option>
            ))}
          </select>
          <select
            value={selectedSubjectId}
            onChange={(e) => {
              setSelectedSubjectId(e.target.value);
              setSelectedUnitId('');
            }}
            className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-xs md:text-sm"
          >
            <option value="">جميع المواد المطابقة ({subjects.length})</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} {s.gradeName ? `— ${s.gradeName}` : ''}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Section B: Units & Lessons Builder */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Units Column */}
        <section className="lg:col-span-4 rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-5 space-y-4">
          <h3 className="font-heading text-lg font-bold">الوحدات الدراسية ({subjectUnits.length})</h3>

          <form onSubmit={handleAddUnit} className="flex gap-2">
            <input
              type="text"
              value={newUnitTitle}
              onChange={(e) => setNewUnitTitle(e.target.value)}
              placeholder="اسم الوحدة الدراسية..."
              className="flex-1 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="px-3.5 py-2 rounded-lg bg-[#0F4C5C] text-white text-xs font-semibold cursor-pointer"
            >
              إضافة
            </button>
          </form>

          <div className="divide-y divide-[#CAD7D6]/60 dark:divide-[#2D4850] max-h-96 overflow-y-auto">
            {subjectUnits.length === 0 ? (
              <p className="text-xs text-[#122328]/60 dark:text-[#EAF2F3]/60 py-4 text-center">
                لا توجد وحدات دراسية مطابقة للتصفية الحالية.
              </p>
            ) : (
              subjectUnits.map((unit) => (
                <div
                  key={unit.id}
                  className={`py-2.5 px-2 rounded flex items-center justify-between gap-2 ${
                    selectedUnitId === unit.id ? 'bg-[#EEF3F2] dark:bg-[#1A2F35]' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedUnitId(selectedUnitId === unit.id ? '' : unit.id)}
                    className="text-sm font-medium text-right flex-1 cursor-pointer"
                  >
                    <p>{unit.title}</p>
                    {(unit.subjectName || unit.gradeName) && (
                      <p className="text-[11px] opacity-60">
                        {[unit.subjectName, unit.gradeName].filter(Boolean).join(' · ')}
                      </p>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteRecord('units', unit.id)}
                    className="p-1 text-red-600 cursor-pointer"
                    title="حذف الوحدة"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Lesson Form & List */}
        <section className="lg:col-span-8 rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-5">
          <h3 className="font-heading text-lg font-bold">
            {lessonForm.id ? 'تعديل درس في المنهج' : 'إضافة درس جديد وربطه بمصدره'}
          </h3>

          <form onSubmit={handleSaveLesson} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={lessonForm.title}
                onChange={(e) => setLessonForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="عنوان الدرس *"
                className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
              />
              <select
                value={selectedUnitId}
                onChange={(e) => setSelectedUnitId(e.target.value)}
                className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
              >
                <option value="">اختر الوحدة الدراسية...</option>
                {subjectUnits.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.title}
                  </option>
                ))}
              </select>
              <select
                value={lessonForm.stageName || builderStage}
                onChange={(e) => setLessonForm((p) => ({ ...p, stageName: e.target.value }))}
                className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
              >
                <option value="">اختر المرحلة الدراسية...</option>
                {STAGES_GRADES_CATALOG.map((st) => (
                  <option key={st.stageName} value={st.stageName}>
                    {st.stageName}
                  </option>
                ))}
              </select>
              <select
                value={lessonForm.gradeName || builderGrade}
                onChange={(e) => setLessonForm((p) => ({ ...p, gradeName: e.target.value }))}
                className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
              >
                <option value="">اختر الصف الدراسي...</option>
                {availableGradesForBuilder.map((gr) => (
                  <option key={gr} value={gr}>
                    {gr}
                  </option>
                ))}
              </select>
              <select
                value={lessonForm.semesterName}
                onChange={(e) => setLessonForm((p) => ({ ...p, semesterName: e.target.value }))}
                className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
              >
                {STANDARD_SEMESTERS.map((sem) => (
                  <option key={sem} value={sem}>
                    {sem}
                  </option>
                ))}
              </select>
              <select
                value={lessonForm.bookId}
                onChange={(e) => setLessonForm((p) => ({ ...p, bookId: e.target.value }))}
                className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
              >
                <option value="">ربط بكتاب / مرجع من المكتبة (اختياري)</option>
                {books.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={lessonForm.pageRange}
                onChange={(e) => setLessonForm((p) => ({ ...p, pageRange: e.target.value }))}
                placeholder="أرقام الصفحات في الكتاب (مثال: 14-19)"
                className="sm:col-span-2 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
              />
            </div>

            <textarea
              rows={3}
              value={lessonForm.content}
              onChange={(e) => setLessonForm((p) => ({ ...p, content: e.target.value }))}
              placeholder="محتوى الدرس وعناصره العلمية..."
              className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <textarea
                rows={2}
                value={lessonForm.conceptsText}
                onChange={(e) => setLessonForm((p) => ({ ...p, conceptsText: e.target.value }))}
                placeholder="المفاهيم الأساسية (سطر لكل مفهوم)"
                className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
              />
              <textarea
                rows={2}
                value={lessonForm.objectivesText}
                onChange={(e) => setLessonForm((p) => ({ ...p, objectivesText: e.target.value }))}
                placeholder="الأهداف التعليمية (سطر لكل هدف)"
                className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
              />
              <textarea
                rows={2}
                value={lessonForm.activitiesText}
                onChange={(e) => setLessonForm((p) => ({ ...p, activitiesText: e.target.value }))}
                placeholder="الأنشطة والتدريبات (سطر لكل نشاط)"
                className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
              />
              <textarea
                rows={2}
                value={lessonForm.assessmentText}
                onChange={(e) => setLessonForm((p) => ({ ...p, assessmentText: e.target.value }))}
                placeholder="أسئلة التقويم (سطر لكل سؤال)"
                className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-[#0F4C5C] hover:bg-[#08323D] text-white text-sm font-semibold cursor-pointer"
              >
                {lessonForm.id ? 'تحديث الدرس' : 'حفظ الدرس في المنهج'}
              </button>
              {lessonForm.id && (
                <button
                  type="button"
                  onClick={() =>
                    setLessonForm({
                      id: '',
                      title: '',
                      stageName: builderStage,
                      gradeName: builderGrade,
                      semesterName: builderSemester || 'الفصل الدراسي الأول',
                      bookId: '',
                      pageRange: '',
                      content: '',
                      conceptsText: '',
                      objectivesText: '',
                      activitiesText: '',
                      assessmentText: '',
                    })
                  }
                  className="px-4 py-2 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] text-sm cursor-pointer"
                >
                  إلغاء التعديل
                </button>
              )}
            </div>
          </form>

          {/* Lessons Table with Direct Per-Lesson Production Buttons */}
          <div className="pt-4 border-t border-[#CAD7D6] dark:border-[#2D4850] space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h4 className="font-heading font-bold text-sm">قائمة الدروس ({filteredLessons.length})</h4>
              <div className="relative w-64">
                <Search className="w-3.5 h-3.5 absolute right-3 top-2.5 opacity-50" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="بحث في الدروس..."
                  className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] pr-8 pl-3 py-1.5 text-xs"
                />
              </div>
            </div>

            {filteredLessons.length === 0 ? (
              <p className="text-xs text-center py-6 opacity-60">لا توجد دروس مطابقة للبحث.</p>
            ) : (
              <div className="divide-y divide-[#CAD7D6]/60 dark:divide-[#2D4850]">
                {filteredLessons.map((lesson) => (
                  <div key={lesson.id} className="py-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-sm">{lesson.title}</p>
                        <p className="text-xs opacity-70">
                          {lesson.subjectName || 'مادة غير محددة'} · {lesson.gradeName || 'صف غير محدد'} · {lesson.unitTitle}
                          {lesson.semesterName ? ` · ${lesson.semesterName}` : ''}
                          {lesson.bookTitle ? ` · الكتاب: ${lesson.bookTitle}` : ''}
                          {lesson.pageRange ? ` (ص ${lesson.pageRange})` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {units.length > 1 && (
                          <select
                            aria-label="نقل إلى وحدة"
                            value={lesson.unitId}
                            onChange={(e) => handleMoveLessonUnit(lesson, e.target.value)}
                            className="text-xs rounded border border-[#CAD7D6] dark:border-[#2D4850] bg-transparent px-2 py-1"
                          >
                            {units.map((u) => (
                              <option key={u.id} value={u.id}>
                                نقل: {u.title}
                              </option>
                            ))}
                          </select>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedUnitId(lesson.unitId);
                            setLessonForm({
                              id: lesson.id,
                              title: lesson.title,
                              stageName: lesson.stageName,
                              gradeName: lesson.gradeName,
                              semesterName: lesson.semesterName || 'الفصل الدراسي الأول',
                              bookId: lesson.bookId ?? '',
                              pageRange: lesson.pageRange ?? '',
                              content: lesson.content,
                              conceptsText: lesson.concepts.join('\n'),
                              objectivesText: lesson.objectives.join('\n'),
                              activitiesText: lesson.activities.join('\n'),
                              assessmentText: lesson.assessmentQuestions.join('\n'),
                            });
                          }}
                          className="p-1.5 rounded hover:bg-[#EEF3F2] dark:hover:bg-[#1A2F35] cursor-pointer"
                          title="تعديل"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            saveRecord('lessons', { ...lesson, archived: !lesson.archived, updatedAt: new Date().toISOString() })
                          }
                          className="p-1.5 rounded hover:bg-[#EEF3F2] dark:hover:bg-[#1A2F35] cursor-pointer"
                          title="أرشفة"
                        >
                          <FolderInput className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteRecord('lessons', lesson.id)}
                          className="p-1.5 rounded text-red-600 cursor-pointer"
                          title="حذف"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Direct Per-Lesson Production Buttons */}
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => handleLaunchForLesson(lesson, 'smart-prep')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#0F4C5C] text-white text-[11px] font-medium cursor-pointer"
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>تحضير ذكي</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleLaunchForLesson(lesson, 'question-bank')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#CAD7D6] dark:border-[#2D4850] text-[11px] font-medium hover:bg-[#EEF3F2] dark:hover:bg-[#1A2F35] cursor-pointer"
                      >
                        <Database className="w-3 h-3 text-[#0F4C5C]" />
                        <span>بنك الأسئلة</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleLaunchForLesson(lesson, 'worksheets')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#CAD7D6] dark:border-[#2D4850] text-[11px] font-medium hover:bg-[#EEF3F2] dark:hover:bg-[#1A2F35] cursor-pointer"
                      >
                        <FileSpreadsheet className="w-3 h-3 text-[#B87F1B]" />
                        <span>ورقة عمل</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleLaunchForLesson(lesson, 'concept-maps')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#CAD7D6] dark:border-[#2D4850] text-[11px] font-medium hover:bg-[#EEF3F2] dark:hover:bg-[#1A2F35] cursor-pointer"
                      >
                        <GitBranch className="w-3 h-3 text-[#1E7E5F]" />
                        <span>خريطة مفاهيم</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleLaunchForLesson(lesson, 'summaries')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#CAD7D6] dark:border-[#2D4850] text-[11px] font-medium hover:bg-[#EEF3F2] dark:hover:bg-[#1A2F35] cursor-pointer"
                      >
                        <FileText className="w-3 h-3" />
                        <span>ملخص</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleLaunchForLesson(lesson, 'posters')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#CAD7D6] dark:border-[#2D4850] text-[11px] font-medium hover:bg-[#EEF3F2] dark:hover:bg-[#1A2F35] cursor-pointer"
                      >
                        <ImageIcon className="w-3 h-3" />
                        <span>بوستر</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
