import React, { useEffect, useRef, useState } from 'react';
import { Network, Plus, Trash2, Printer, ImageDown } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { ConceptEdge, ConceptMap, ConceptMapLayout, ConceptNode } from '../types';
import { exportSvgElementToPng, triggerPrintDocument } from '../utils/exportUtils';

const LAYOUT_LABELS: Record<ConceptMapLayout, string> = {
  hierarchical: 'هرمية',
  radial: 'شعاعية',
  sequential: 'تسلسلية',
  comparison: 'مقارنة',
  cause_effect: 'سبب ونتيجة',
  network: 'شبكية',
};

function arrangeNodes(nodes: ConceptNode[], layout: ConceptMapLayout): ConceptNode[] {
  const count = nodes.length;
  if (count === 0) return nodes;

  if (layout === 'hierarchical') {
    return nodes.map((n, idx) => {
      if (idx === 0) return { ...n, x: 400, y: 65, level: 0 };
      const colCount = Math.max(1, count - 1);
      const step = 680 / Math.max(1, colCount);
      return { ...n, x: Math.round(90 + (idx - 0.5) * step), y: 220 + (idx % 2) * 110, level: 1 };
    });
  }

  if (layout === 'radial') {
    return nodes.map((n, idx) => {
      if (idx === 0) return { ...n, x: 400, y: 240, level: 0 };
      const angle = ((idx - 1) / Math.max(1, count - 1)) * Math.PI * 2;
      return {
        ...n,
        x: Math.round(400 + Math.cos(angle) * 235),
        y: Math.round(240 + Math.sin(angle) * 165),
        level: 1,
      };
    });
  }

  if (layout === 'sequential') {
    return nodes.map((n, idx) => ({
      ...n,
      x: 115 + (idx % 4) * 190,
      y: 120 + Math.floor(idx / 4) * 150,
      level: idx,
    }));
  }

  if (layout === 'comparison') {
    return nodes.map((n, idx) => {
      if (idx === 0) return { ...n, x: 400, y: 65, level: 0 };
      const isRightColumn = idx % 2 === 1;
      const row = Math.floor((idx - 1) / 2);
      return {
        ...n,
        x: isRightColumn ? 590 : 210,
        y: Math.min(430, 170 + row * 95),
        level: 1,
        color: isRightColumn ? '#0F4C5C' : '#B87F1B',
      };
    });
  }

  if (layout === 'cause_effect') {
    return nodes.map((n, idx) => {
      if (idx === 0) return { ...n, x: 200, y: 240, level: 0, color: '#0F4C5C' };
      const total = Math.max(1, count - 1);
      const stepY = 340 / Math.max(1, total);
      return {
        ...n,
        x: 590,
        y: Math.round(70 + (idx - 0.5) * stepY),
        level: 1,
        color: '#1E7E5F',
      };
    });
  }

  // network
  return nodes.map((n, idx) => ({
    ...n,
    x: 140 + ((idx * 173) % 520),
    y: 90 + ((idx * 137) % 310),
    level: idx % 3,
  }));
}

export const ConceptMapsScreen: React.FC = () => {
  const {
    lessonPreps,
    lessons,
    conceptMaps,
    activeLessonContext,
    settings,
    saveVersionedRecord,
    deleteRecord,
    notify,
  } = useApp();
  const svgRef = useRef<SVGSVGElement | null>(null);

  const [sourceMode, setSourceMode] = useState<'prep' | 'lesson'>(
    activeLessonContext?.prepId || lessonPreps.length > 0 ? 'prep' : 'lesson'
  );
  const [selectedPrepId, setSelectedPrepId] = useState(
    activeLessonContext?.prepId || lessonPreps[0]?.id || ''
  );
  const [selectedLessonId, setSelectedLessonId] = useState(
    activeLessonContext?.lessonId || lessons[0]?.id || ''
  );
  const [layout, setLayout] = useState<ConceptMapLayout>('hierarchical');
  const [activeMapId, setActiveMapId] = useState<string | null>(conceptMaps[0]?.id ?? null);

  const [newNodeLabel, setNewNodeLabel] = useState('');
  const [parentNodeId, setParentNodeId] = useState('');
  const [relationLabel, setRelationLabel] = useState('يرتبط بـ');

  useEffect(() => {
    if (activeLessonContext?.prepId) {
      setSourceMode('prep');
      setSelectedPrepId(activeLessonContext.prepId);
    } else if (activeLessonContext?.lessonId) {
      setSourceMode('lesson');
      setSelectedLessonId(activeLessonContext.lessonId);
    }
  }, [activeLessonContext]);

  const activeMap = conceptMaps.find((m) => m.id === activeMapId) ?? conceptMaps[0] ?? null;

  const handleCreateMap = async () => {
    const prep = sourceMode === 'prep' ? lessonPreps.find((p) => p.id === selectedPrepId) : undefined;
    const lesson =
      sourceMode === 'lesson'
        ? lessons.find((l) => l.id === selectedLessonId)
        : prep?.sourceLessonId
          ? lessons.find((l) => l.id === prep.sourceLessonId)
          : undefined;

    const lessonName = prep?.lessonTitle || lesson?.title || activeLessonContext?.lessonTitle || '';
    const title = lessonName ? `خريطة مفاهيم: ${lessonName}` : 'خريطة مفاهيم جديدة';

    const extracted = [
      lessonName || 'المفهوم الرئيسي',
      ...(prep?.keyConcepts ? prep.keyConcepts.split(/[،,\n]/).map((s) => s.trim()).filter(Boolean) : []),
      ...(prep?.acquiredSkills ? prep.acquiredSkills.split(/[،,]/).map((s) => s.trim()).filter(Boolean) : []),
      ...(lesson?.concepts ?? []),
      ...(prep?.behavioralObjectives.map((o) => o.text.replace(/^أن\s+/, '').slice(0, 26)) ?? []),
    ];

    const deduped = Array.from(new Set(extracted.filter(Boolean))).slice(0, 6);
    if (deduped.length === 1) {
      deduped.push('التعريف الأساسي', 'الخصائص والعناصر', 'القاعدة / القانون', 'التطبيق العملي');
    }

    const rawNodes: ConceptNode[] = deduped.map((lbl, idx) => ({
      id: `node_${Date.now()}_${idx}`,
      label: lbl,
      x: 400,
      y: 200,
      level: idx === 0 ? 0 : 1,
      color: idx === 0 ? '#0F4C5C' : idx % 2 === 0 ? '#B87F1B' : '#1E7E5F',
    }));

    const arranged = arrangeNodes(rawNodes, layout);
    const defaultRel =
      layout === 'cause_effect' ? 'يؤدي إلى' : layout === 'comparison' ? 'مقابل' : 'يتفرع إلى';
    const edges: ConceptEdge[] = arranged.slice(1).map((n, idx) => ({
      id: `edge_${Date.now()}_${idx}`,
      fromId: layout === 'cause_effect' ? n.id : arranged[0].id,
      toId: layout === 'cause_effect' ? arranged[0].id : n.id,
      relationLabel: defaultRel,
    }));

    const now = new Date().toISOString();
    const map: ConceptMap = {
      id: `cmap_${Date.now()}`,
      prepId: prep?.id,
      lessonId: lesson?.id,
      title,
      subject: prep?.subject || lesson?.subjectName || settings.primarySubject || 'المادة',
      grade: prep?.grade || lesson?.gradeName || settings.gradeName || 'الصف',
      layout,
      nodes: arranged,
      edges,
      createdAt: now,
      updatedAt: now,
    };
    await saveVersionedRecord('conceptMaps', map, `إنشاء خريطة (${LAYOUT_LABELS[layout]})`);
    setActiveMapId(map.id);
    notify('success', 'تم إنشاء خريطة المفاهيم بنجاح.');
  };

  const handleChangeLayout = async (nextLayout: ConceptMapLayout) => {
    setLayout(nextLayout);
    if (!activeMap) return;
    await saveVersionedRecord(
      'conceptMaps',
      {
        ...activeMap,
        layout: nextLayout,
        nodes: arrangeNodes(activeMap.nodes, nextLayout),
        updatedAt: new Date().toISOString(),
      },
      `تغيير تخطيط إلى ${LAYOUT_LABELS[nextLayout]}`
    );
  };

  const handleAddBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeMap || !newNodeLabel.trim()) return;
    const fromId = parentNodeId || activeMap.nodes[0]?.id;
    const newNode: ConceptNode = {
      id: `node_${Date.now()}`,
      label: newNodeLabel.trim(),
      x: 400,
      y: 250,
      level: 1,
      color: '#B87F1B',
    };
    const nextNodes = arrangeNodes([...activeMap.nodes, newNode], activeMap.layout);
    const nextEdges = fromId
      ? [
          ...activeMap.edges,
          {
            id: `edge_${Date.now()}`,
            fromId,
            toId: newNode.id,
            relationLabel: relationLabel.trim() || 'يرتبط بـ',
          },
        ]
      : activeMap.edges;

    await saveVersionedRecord(
      'conceptMaps',
      {
        ...activeMap,
        nodes: nextNodes,
        edges: nextEdges,
        updatedAt: new Date().toISOString(),
      },
      `إضافة عقدة: ${newNode.label}`
    );
    setNewNodeLabel('');
  };

  const handleDeleteNode = async (nodeId: string) => {
    if (!activeMap) return;
    const nextNodes = arrangeNodes(
      activeMap.nodes.filter((n) => n.id !== nodeId),
      activeMap.layout
    );
    const nextEdges = activeMap.edges.filter((e) => e.fromId !== nodeId && e.toId !== nodeId);
    await saveVersionedRecord(
      'conceptMaps',
      {
        ...activeMap,
        nodes: nextNodes,
        edges: nextEdges,
        updatedAt: new Date().toISOString(),
      },
      'حذف عقدة'
    );
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-4 no-print">
        <div>
          <h2 className="font-heading text-xl font-bold">مركز خرائط المفاهيم</h2>
          <p className="text-xs opacity-70 mt-1">
            توليد تلقائي من الدرس أو التحضير بتخطيطات هرمية وشعاعية وتسلسلية ومقارنة وسبب ونتيجة وشبكية مع تعديل العقد والعلاقات وتصدير PNG وPDF.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-lg bg-[#EEF3F2] dark:bg-[#1A2F35] p-1 text-xs">
            <button
              type="button"
              onClick={() => setSourceMode('prep')}
              className={`px-3 py-1 rounded cursor-pointer ${
                sourceMode === 'prep' ? 'bg-white dark:bg-[#122227] font-bold text-[#0F4C5C]' : ''
              }`}
            >
              من تحضير
            </button>
            <button
              type="button"
              onClick={() => setSourceMode('lesson')}
              className={`px-3 py-1 rounded cursor-pointer ${
                sourceMode === 'lesson' ? 'bg-white dark:bg-[#122227] font-bold text-[#0F4C5C]' : ''
              }`}
            >
              من درس بالمنهج
            </button>
          </div>

          {sourceMode === 'prep' ? (
            <select
              value={selectedPrepId}
              onChange={(e) => setSelectedPrepId(e.target.value)}
              className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm min-w-[220px]"
            >
              <option value="">إنشاء من درس محضر (أو فارغ)...</option>
              {lessonPreps.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.lessonTitle} ({p.subject})
                </option>
              ))}
            </select>
          ) : (
            <select
              value={selectedLessonId}
              onChange={(e) => setSelectedLessonId(e.target.value)}
              className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm min-w-[220px]"
            >
              <option value="">اختر درساً من المنهج...</option>
              {lessons.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.title} ({l.subjectName} - {l.gradeName})
                </option>
              ))}
            </select>
          )}

          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EEF3F2] dark:bg-[#1A2F35] rounded-lg">
            {(Object.keys(LAYOUT_LABELS) as ConceptMapLayout[]).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => handleChangeLayout(l)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                  (activeMap?.layout ?? layout) === l
                    ? 'bg-[#FFFFFF] dark:bg-[#122227] text-[#0F4C5C] dark:text-[#6EC3D1] font-bold'
                    : ''
                }`}
              >
                {LAYOUT_LABELS[l]}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleCreateMap}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F4C5C] text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>توليد خريطة جديدة</span>
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-4 space-y-4 no-print">
          <div className="space-y-1.5">
            <h3 className="font-heading font-bold text-sm">الخرائط المحفوظة ({conceptMaps.length})</h3>
            {conceptMaps.map((m) => (
              <div key={m.id} className="flex items-center justify-between gap-1">
                <button
                  type="button"
                  onClick={() => setActiveMapId(m.id)}
                  className={`flex-1 text-right p-2 rounded text-xs cursor-pointer truncate ${
                    activeMap?.id === m.id ? 'bg-[#EEF3F2] dark:bg-[#1A2F35] font-bold' : ''
                  }`}
                >
                  {m.title} ({LAYOUT_LABELS[m.layout]})
                </button>
                <button
                  type="button"
                  onClick={() => deleteRecord('conceptMaps', m.id)}
                  className="p-1 text-red-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          {activeMap && (
            <form onSubmit={handleAddBranch} className="pt-3 border-t border-[#CAD7D6] dark:border-[#2D4850] space-y-2.5">
              <h4 className="font-bold text-xs">إضافة فرع وعلاقة جديدة</h4>
              <input
                type="text"
                value={newNodeLabel}
                onChange={(e) => setNewNodeLabel(e.target.value)}
                placeholder="عنوان العقدة الجديدة..."
                className="w-full rounded border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-2.5 py-1.5 text-xs"
              />
              <select
                value={parentNodeId}
                onChange={(e) => setParentNodeId(e.target.value)}
                className="w-full rounded border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-2.5 py-1.5 text-xs"
              >
                {activeMap.nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    يرتبط بالعقدة: {n.label}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={relationLabel}
                onChange={(e) => setRelationLabel(e.target.value)}
                placeholder="نص العلاقة (مثال: يتفرع إلى)"
                className="w-full rounded border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-2.5 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="w-full py-1.5 rounded bg-[#1E7E5F] text-white text-xs font-semibold cursor-pointer"
              >
                إضافة العقدة
              </button>

              <div className="pt-2 space-y-1.5 max-h-40 overflow-y-auto">
                <p className="text-[11px] font-bold opacity-75">تحرير العقد:</p>
                {activeMap.nodes.map((n) => (
                  <div key={n.id} className="flex items-center justify-between gap-2 text-xs">
                    <input
                      type="text"
                      value={n.label}
                      onChange={(e) =>
                        saveVersionedRecord(
                          'conceptMaps',
                          {
                            ...activeMap,
                            nodes: activeMap.nodes.map((x) => (x.id === n.id ? { ...x, label: e.target.value } : x)),
                            updatedAt: new Date().toISOString(),
                          },
                          'تعديل عقدة'
                        )
                      }
                      className="flex-1 rounded border border-[#CAD7D6] dark:border-[#2D4850] px-2 py-1 bg-transparent"
                    />
                    <button type="button" onClick={() => handleDeleteNode(n.id)} className="text-red-600 p-1 cursor-pointer">
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>

              {activeMap.edges.length > 0 && (
                <div className="pt-2 space-y-1.5 max-h-36 overflow-y-auto border-t border-[#CAD7D6]/60 dark:border-[#2D4850]">
                  <p className="text-[11px] font-bold opacity-75">تسميات الروابط:</p>
                  {activeMap.edges.map((ed) => (
                    <input
                      key={ed.id}
                      type="text"
                      value={ed.relationLabel}
                      onChange={(e) =>
                        saveVersionedRecord(
                          'conceptMaps',
                          {
                            ...activeMap,
                            edges: activeMap.edges.map((x) =>
                              x.id === ed.id ? { ...x, relationLabel: e.target.value } : x
                            ),
                            updatedAt: new Date().toISOString(),
                          },
                          'تعديل علاقة'
                        )
                      }
                      className="w-full rounded border border-[#CAD7D6] dark:border-[#2D4850] px-2 py-1 bg-transparent text-xs"
                    />
                  ))}
                </div>
              )}
            </form>
          )}
        </div>

        <div className="lg:col-span-8 print-only-container space-y-3">
          {!activeMap ? (
            <div className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-12 text-center opacity-70">
              <Network className="w-8 h-8 mx-auto mb-2 opacity-50" />
              <p className="text-sm">أنشئ خريطة مفاهيم للبدء في التحرير والتصدير.</p>
            </div>
          ) : (
            <>
              <div className="flex justify-end gap-2 no-print">
                <button
                  type="button"
                  onClick={() => svgRef.current && exportSvgElementToPng(svgRef.current, `${activeMap.title}.png`)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] text-xs cursor-pointer"
                >
                  <ImageDown className="w-3.5 h-3.5" />
                  <span>تصدير PNG</span>
                </button>
                <button
                  type="button"
                  onClick={() => triggerPrintDocument('A4', settings.printBwMode)}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#0F4C5C] text-white text-xs font-semibold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>طباعة / PDF</span>
                </button>
              </div>

              <div className="bg-white text-[#122328] rounded-xl border border-[#CAD7D6] p-6 space-y-3">
                <div className="flex items-center justify-between border-b border-[#CAD7D6] pb-2">
                  <h3 className="font-heading text-lg font-bold text-[#0F4C5C]">{activeMap.title}</h3>
                  <span className="text-xs opacity-70">
                    {activeMap.subject} · {activeMap.grade} · {LAYOUT_LABELS[activeMap.layout]}
                  </span>
                </div>
                <svg ref={svgRef} viewBox="0 0 800 480" className="w-full h-auto border border-[#EEF3F2] rounded-lg bg-[#F4F7F6]">
                  {activeMap.edges.map((edge) => {
                    const from = activeMap.nodes.find((n) => n.id === edge.fromId);
                    const to = activeMap.nodes.find((n) => n.id === edge.toId);
                    if (!from || !to) return null;
                    const mx = (from.x + to.x) / 2;
                    const my = (from.y + to.y) / 2;
                    return (
                      <g key={edge.id}>
                        <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke="#0F4C5C" strokeWidth="2" strokeOpacity="0.6" />
                        <rect x={mx - 40} y={my - 10} width="80" height="20" rx="4" fill="#FFFFFF" stroke="#CAD7D6" />
                        <text x={mx} y={my + 4} textAnchor="middle" fill="#122328" fontSize="10" fontFamily="Tajawal">
                          {edge.relationLabel.slice(0, 14)}
                        </text>
                      </g>
                    );
                  })}

                  {activeMap.nodes.map((node, idx) => (
                    <g key={node.id}>
                      <rect
                        x={node.x - 82}
                        y={node.y - 24}
                        width="164"
                        height="48"
                        rx="10"
                        fill={idx === 0 ? '#0F4C5C' : node.color || '#1E7E5F'}
                      />
                      <text
                        x={node.x}
                        y={node.y + 5}
                        textAnchor="middle"
                        fill="#FFFFFF"
                        fontSize="12"
                        fontWeight="bold"
                        fontFamily="Cairo, Tajawal, sans-serif"
                      >
                        {node.label.slice(0, 22)}
                      </text>
                    </g>
                  ))}
                </svg>
                <div className="pt-2 border-t border-[#CAD7D6] flex items-center justify-between text-[11px] opacity-70">
                  <span>دفتر التحضير الذكي — خريطة مفاهيم تفاعلية</span>
                  <span>تصميم وتطوير بواسطة عصام جمال الدين</span>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
