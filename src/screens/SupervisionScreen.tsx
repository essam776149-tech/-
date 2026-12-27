import React, { useMemo, useState } from 'react';
import { ShieldCheck, Send, CheckCircle2, RotateCcw, Award, History } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { LessonPrep, PrepWorkflowStatus } from '../types';
import { hasPermission, isSandboxUser, SANDBOX_SCHOOL_ID } from '../utils/authUtils';

const STATUS_LABELS: Record<PrepWorkflowStatus, string> = {
  draft: 'مسودة',
  pending_supervisor: 'بانتظار مراجعة المشرف',
  returned_for_edit: 'معاد للتعديل',
  approved_supervisor: 'معتمد من المشرف',
  approved_admin: 'معتمد من الإدارة',
};

export const SupervisionScreen: React.FC = () => {
  const { lessonPreps, auditLogs, currentUser, settings, saveRecord, notify } = useApp();

  const [selectedPrepId, setSelectedPrepId] = useState<string>(lessonPreps[0]?.id ?? '');
  const [feedbackNote, setFeedbackNote] = useState('');

  const inSandbox = isSandboxUser(currentUser);
  const canApproveSupervisor = hasPermission(currentUser, 'approve_prep') && currentUser.role !== 'teacher';
  const canApproveAdmin =
    currentUser.role === 'admin' || currentUser.role === 'owner' || currentUser.role === 'admin_tester';

  // Strict data isolation:
  // - Sandbox test accounts only view sandbox records
  // - Real teachers only view their own preps
  // - Real supervisors / admins view non-sandbox school preps
  // - Owner views all
  const visiblePreps = useMemo(() => {
    if (inSandbox) {
      return lessonPreps.filter((p) => p.schoolId === SANDBOX_SCHOOL_ID || p.ownerId === currentUser.id);
    }
    if (currentUser.role === 'owner') return lessonPreps;
    if (currentUser.role === 'teacher' || !hasPermission(currentUser, 'approve_prep')) {
      return lessonPreps.filter((p) => p.ownerId === currentUser.id);
    }
    return lessonPreps.filter((p) => p.schoolId !== SANDBOX_SCHOOL_ID);
  }, [lessonPreps, currentUser, inSandbox]);

  const activePrep = visiblePreps.find((p) => p.id === selectedPrepId) ?? visiblePreps[0] ?? null;

  const prepLogs = useMemo(
    () => (activePrep ? auditLogs.filter((l) => l.entityId === activePrep.id) : []),
    [auditLogs, activePrep]
  );

  const transitionPrep = async (prep: LessonPrep, nextStatus: PrepWorkflowStatus, actionLabel: string) => {
    if (inSandbox && prep.schoolId !== SANDBOX_SCHOOL_ID && prep.ownerId !== currentUser.id) {
      notify('error', 'حساب الاختبار معزول ولا يمكنه تعديل تحاضير المستخدمين الحقيقيين.');
      return;
    }
    if (
      nextStatus === 'pending_supervisor' &&
      prep.ownerId !== currentUser.id &&
      currentUser.role !== 'owner' &&
      currentUser.role !== 'admin'
    ) {
      notify('error', 'لا يمكنك رفع تحضير معلم آخر.');
      return;
    }
    if ((nextStatus === 'approved_supervisor' || nextStatus === 'returned_for_edit') && !canApproveSupervisor) {
      notify('error', 'اعتماد أو إعادة التحضير متاح للمشرف التربوي أو الإدارة فقط.');
      return;
    }
    if (nextStatus === 'approved_admin' && !canApproveAdmin) {
      notify('error', 'الاعتماد الإداري النهائي متاح لإدارة المدرسة أو المالك فقط.');
      return;
    }
    if (nextStatus === 'returned_for_edit' && !feedbackNote.trim()) {
      notify('error', 'يرجى كتابة سبب الإعادة في خانة الملاحظات.');
      return;
    }

    const updated: LessonPrep = {
      ...prep,
      workflowStatus: nextStatus,
      supervisorNotes:
        (currentUser.role === 'supervisor' || canApproveSupervisor) && feedbackNote.trim()
          ? feedbackNote.trim()
          : prep.supervisorNotes,
      returnReason: nextStatus === 'returned_for_edit' ? feedbackNote.trim() : prep.returnReason,
      adminNotes:
        canApproveAdmin && feedbackNote.trim() ? feedbackNote.trim() : prep.adminNotes,
      updatedAt: new Date().toISOString(),
    };

    await saveRecord('lessonPreps', updated, {
      entityType: 'lessonPrep',
      entityId: prep.id,
      actorId: currentUser.id,
      actorName: settings.teacherName || currentUser.displayName,
      actorRole: currentUser.role,
      action: actionLabel,
      details: feedbackNote.trim() || `تغيير الحالة إلى ${STATUS_LABELS[nextStatus]}`,
      previousStatus: prep.workflowStatus,
      newStatus: nextStatus,
    });

    setFeedbackNote('');
    notify('success', `تم تحديث حالة التحضير إلى: ${STATUS_LABELS[nextStatus]}.`);
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-[#0F4C5C] dark:text-[#6EC3D1]" />
          <h2 className="font-heading text-xl font-bold">مركز الإشراف التربوي ودورة الاعتماد</h2>
        </div>
        <p className="text-xs opacity-75">
          الدورة الرسمية: مسودة ← بانتظار مراجعة المشرف ← معاد للتعديل / معتمد من المشرف ← معتمد من الإدارة، مع سجل مراجعات غير قابل للتعديل (Audit Trail).
        </p>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-5 space-y-2">
          <h3 className="font-heading font-bold text-sm mb-2">التحاضير ({visiblePreps.length})</h3>
          {visiblePreps.length === 0 ? (
            <p className="text-xs opacity-65 py-8 text-center">لا توجد تحاضير متاحة للمراجعة حالياً.</p>
          ) : (
            visiblePreps.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedPrepId(p.id)}
                className={`w-full text-right p-3 rounded-lg border text-sm cursor-pointer ${
                  activePrep?.id === p.id
                    ? 'border-[#0F4C5C] bg-[#EEF3F2] dark:bg-[#1A2F35]'
                    : 'border-[#CAD7D6] dark:border-[#2D4850]'
                }`}
              >
                <p className="font-semibold">{p.lessonTitle}</p>
                <p className="text-xs opacity-70 mt-0.5">
                  المعلم: {p.ownerName} · {p.subject} · <strong>{STATUS_LABELS[p.workflowStatus]}</strong>
                </p>
              </button>
            ))
          )}
        </div>

        <div className="lg:col-span-7 rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-5">
          {!activePrep ? (
            <p className="text-sm opacity-70 text-center py-12">اختر تحضيراً لاستعراض دورة اعتماده وسجل المراجعات.</p>
          ) : (
            <>
              <div className="border-b border-[#CAD7D6] dark:border-[#2D4850] pb-3">
                <h3 className="font-heading text-lg font-bold">{activePrep.lessonTitle}</h3>
                <p className="text-xs opacity-75 mt-1">
                  الحالة الحالية: <strong>{STATUS_LABELS[activePrep.workflowStatus]}</strong> · المعلم: {activePrep.ownerName}
                </p>
              </div>

              <div className="space-y-2 text-xs bg-[#EEF3F2] dark:bg-[#1A2F35] p-4 rounded-lg">
                <p><strong>الأهداف:</strong> {activePrep.behavioralObjectives.map((o) => o.text).join(' | ') || '—'}</p>
                <p><strong>ملاحظات المشرف:</strong> {activePrep.supervisorNotes || '—'}</p>
                <p><strong>سبب الإعادة:</strong> {activePrep.returnReason || '—'}</p>
                <p><strong>ملاحظات الإدارة:</strong> {activePrep.adminNotes || '—'}</p>
              </div>

              <div className="space-y-3">
                <textarea
                  rows={2}
                  value={feedbackNote}
                  onChange={(e) => setFeedbackNote(e.target.value)}
                  placeholder="اكتب ملاحظات المراجعة أو سبب الإعادة..."
                  className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
                />
                <div className="flex flex-wrap gap-2">
                  {(activePrep.workflowStatus === 'draft' || activePrep.workflowStatus === 'returned_for_edit') && (
                    <button
                      type="button"
                      onClick={() => transitionPrep(activePrep, 'pending_supervisor', 'رفع للمشرف')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F4C5C] text-white text-xs font-semibold cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>إرسال للمشرف التربوي</span>
                    </button>
                  )}

                  {canApproveSupervisor && (
                    <>
                      <button
                        type="button"
                        onClick={() => transitionPrep(activePrep, 'approved_supervisor', 'اعتماد المشرف')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1E7E5F] text-white text-xs font-semibold cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>اعتماد المشرف</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => transitionPrep(activePrep, 'returned_for_edit', 'إعادة للتعديل')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#B87F1B] text-white text-xs font-semibold cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>إعادة للتعديل</span>
                      </button>
                    </>
                  )}

                  {canApproveAdmin && (
                    <button
                      type="button"
                      onClick={() => transitionPrep(activePrep, 'approved_admin', 'اعتماد الإدارة النهائي')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#08323D] text-white text-xs font-semibold cursor-pointer"
                    >
                      <Award className="w-3.5 h-3.5" />
                      <span>اعتماد الإدارة</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Immutable Audit Trail */}
              <div className="pt-4 border-t border-[#CAD7D6] dark:border-[#2D4850] space-y-2">
                <h4 className="font-heading font-bold text-xs flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5" />
                  سجل المراجعات غير القابل للتعديل (Audit Trail)
                </h4>
                {prepLogs.length === 0 ? (
                  <p className="text-xs opacity-60">لا توجد سجلات مراجعة مسجلة لهذا التحضير بعد.</p>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {prepLogs.map((log) => (
                      <div key={log.id} className="text-xs p-2 rounded bg-[#F4F7F6] dark:bg-[#0B1619] border border-[#CAD7D6]/50 dark:border-[#2D4850]">
                        <span className="font-bold">{log.action}</span> · {log.actorName} ({log.actorRole}) ·{' '}
                        <span className="font-mono-num opacity-70">{log.createdAt.slice(0, 16).replace('T', ' ')}</span>
                        <p className="opacity-80 mt-0.5">{log.details}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
