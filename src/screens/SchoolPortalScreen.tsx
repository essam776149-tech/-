import React, { useState } from 'react';
import { Building2, KeyRound, Bell, Check, X, Plus } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { SchoolNotification, SchoolWorkspace } from '../types';
import { hasPermission, isSandboxUser, SANDBOX_SCHOOL_ID } from '../utils/authUtils';

export const SchoolPortalScreen: React.FC = () => {
  const { schools, notifications, currentUser, settings, updateCurrentUser, saveRecord, notify } = useApp();

  const [newSchoolName, setNewSchoolName] = useState('');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [notifTitle, setNotifTitle] = useState('');
  const [notifMsg, setNotifMsg] = useState('');

  const inSandbox = isSandboxUser(currentUser);
  const canManageSchool =
    (currentUser.role === 'admin' || currentUser.role === 'owner') && !inSandbox;
  const canSendNotices =
    hasPermission(currentUser, 'manage_school') && currentUser.role !== 'teacher';

  const mySchool = inSandbox
    ? schools.find((s) => s.id === SANDBOX_SCHOOL_ID) ?? null
    : schools.find((s) => s.id === currentUser.schoolId && s.id !== SANDBOX_SCHOOL_ID) ??
      schools.find((s) => s.id !== SANDBOX_SCHOOL_ID) ??
      null;

  const generateCode = () => `SCH-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;

  const handleCreateSchool = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inSandbox) {
      notify('error', 'حساب الاختبار معزول ولا يمكنه إنشاء أو تعديل مدارس حقيقية.');
      return;
    }
    if (!newSchoolName.trim()) return;
    const now = new Date().toISOString();
    const school: SchoolWorkspace = {
      id: `school_${Date.now()}`,
      name: newSchoolName.trim(),
      joinCode: generateCode(),
      ownerId: currentUser.id,
      members: [
        {
          id: `mem_${Date.now()}`,
          userId: currentUser.id,
          name: settings.teacherName || currentUser.displayName,
          email: currentUser.email,
          role: currentUser.role === 'owner' ? 'owner' : 'admin',
          subjects: currentUser.subjects,
          grades: currentUser.grades,
          status: 'active',
          joinedAt: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };
    await saveRecord('schools', school, {
      entityType: 'school',
      entityId: school.id,
      actorId: currentUser.id,
      actorName: settings.teacherName || currentUser.displayName,
      actorRole: currentUser.role,
      action: 'إنشاء مدرسة',
      details: `إنشاء مدرسة "${school.name}" بكود انضمام ${school.joinCode}`,
    });
    await updateCurrentUser({
      schoolId: school.id,
      ...(currentUser.role !== 'owner' ? { role: 'admin' } : {}),
    });
    setNewSchoolName('');
    notify('success', `تم إنشاء مدرسة "${school.name}" بكود الانضمام ${school.joinCode}.`);
  };

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inSandbox) {
      notify('error', 'حساب الاختبار محصور في مدرسة التجارب ولا يمكنه الانضمام لمدارس حقيقية.');
      return;
    }
    const code = joinCodeInput.trim().toUpperCase();
    const target = schools.find((s) => s.joinCode === code && s.id !== SANDBOX_SCHOOL_ID);
    if (!target) {
      notify('error', 'لم يتم العثور على مدرسة بهذا الكود. تأكد من الكود أو أنشئ مدرسة جديدة.');
      return;
    }
    const alreadyMember = target.members.some((m) => m.userId === currentUser.id);
    if (alreadyMember) {
      notify('info', 'لديك عضوية أو طلب معلق بالفعل في هذه المدرسة.');
      return;
    }
    const now = new Date().toISOString();
    const updated: SchoolWorkspace = {
      ...target,
      members: [
        ...target.members,
        {
          id: `mem_${Date.now()}`,
          userId: currentUser.id,
          name: settings.teacherName || currentUser.displayName,
          email: currentUser.email,
          role: 'teacher',
          subjects: [],
          grades: [],
          status: 'pending',
          joinedAt: now,
        },
      ],
      updatedAt: now,
    };
    await saveRecord('schools', updated);
    setJoinCodeInput('');
    notify('success', `تم إرسال طلب الانضمام إلى "${target.name}" بانتظار موافقة الإدارة.`);
  };

  const handleMembershipDecision = async (school: SchoolWorkspace, memberId: string, decision: 'active' | 'rejected') => {
    if (!canManageSchool || school.id === SANDBOX_SCHOOL_ID) {
      notify('error', 'صلاحية قبول أو رفض العضويات مخصصة لإدارة المدرسة فقط.');
      return;
    }
    const updated: SchoolWorkspace = {
      ...school,
      members: school.members.map((m) => (m.id === memberId ? { ...m, status: decision } : m)),
      updatedAt: new Date().toISOString(),
    };
    await saveRecord('schools', updated);
    notify('success', decision === 'active' ? 'تم قبول طلب العضوية.' : 'تم رفض الطلب.');
  };

  const handleSendSchoolNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mySchool || !notifTitle.trim() || !notifMsg.trim()) return;
    if (!canSendNotices && currentUser.role !== 'admin_tester') {
      notify('error', 'إرسال التعميمات المدرسية متاح للمشرف التربوي وإدارة المدرسة فقط.');
      return;
    }
    const notif: SchoolNotification = {
      id: `notif_${Date.now()}`,
      schoolId: inSandbox ? SANDBOX_SCHOOL_ID : mySchool.id,
      title: notifTitle.trim(),
      message: notifMsg.trim(),
      read: false,
      createdAt: new Date().toISOString(),
    };
    await saveRecord('notifications', notif);
    setNotifTitle('');
    setNotifMsg('');
    notify('success', 'تم إرسال الإشعار داخل المدرسة.');
  };

  const schoolNotifs = notifications.filter((n) => (!mySchool ? true : n.schoolId === mySchool.id));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Create School */}
        <section className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Building2 className="w-5 h-5 text-[#0F4C5C] dark:text-[#6EC3D1]" />
            <h2 className="font-heading text-lg font-bold">إنشاء مدرسة جديدة</h2>
          </div>
          <form onSubmit={handleCreateSchool} className="flex gap-2">
            <input
              type="text"
              value={newSchoolName}
              onChange={(e) => setNewSchoolName(e.target.value)}
              placeholder="اسم المدرسة..."
              className="flex-1 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-4 py-2 rounded-lg bg-[#0F4C5C] text-white text-sm font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>إنشاء</span>
            </button>
          </form>
        </section>

        {/* Join via Code */}
        <section className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-4">
          <div className="flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-[#B87F1B]" />
            <h2 className="font-heading text-lg font-bold">طلب الانضمام بكود المدرسة</h2>
          </div>
          <form onSubmit={handleJoinByCode} className="flex gap-2">
            <input
              type="text"
              value={joinCodeInput}
              onChange={(e) => setJoinCodeInput(e.target.value)}
              placeholder="أدخل كود الانضمام (مثال: SCH-XXXXX)"
              className="flex-1 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2 text-sm font-mono-num ltr-isolate text-right"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#B87F1B] text-white text-sm font-semibold cursor-pointer"
            >
              إرسال طلب
            </button>
          </form>
        </section>
      </div>

      {/* Active School Details & Notifications */}
      {mySchool ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-7 rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#CAD7D6] dark:border-[#2D4850] pb-3">
              <div>
                <h3 className="font-heading text-lg font-bold">{mySchool.name}</h3>
                <p className="text-xs opacity-70">
                  كود الانضمام: <strong className="font-mono-num text-[#0F4C5C] dark:text-[#6EC3D1]">{mySchool.joinCode}</strong>
                </p>
              </div>
              {canManageSchool && (
                <button
                  type="button"
                  onClick={() =>
                    saveRecord('schools', { ...mySchool, joinCode: generateCode(), updatedAt: new Date().toISOString() })
                  }
                  className="px-3 py-1.5 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] text-xs cursor-pointer"
                >
                  توليد كود جديد
                </button>
              )}
            </div>

            <h4 className="font-bold text-sm">طلبات العضوية والأعضاء ({mySchool.members.length})</h4>
            <div className="divide-y divide-[#CAD7D6]/60 dark:divide-[#2D4850]">
              {mySchool.members.map((m) => (
                <div key={m.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                  <div>
                    <p className="font-semibold">{m.name}</p>
                    <p className="text-xs opacity-70">
                      الدور: {m.role === 'owner' ? 'المالك العام' : m.role === 'admin' ? 'إدارة' : m.role === 'supervisor' ? 'مشرف' : 'معلم'} · الحالة:{' '}
                      {m.status === 'active' ? 'مقبول' : m.status === 'pending' ? 'بانتظار الموافقة' : 'مرفوض'}
                    </p>
                  </div>
                  {m.status === 'pending' && canManageSchool && (
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleMembershipDecision(mySchool, m.id, 'active')}
                        className="p-1.5 rounded bg-[#1E7E5F] text-white cursor-pointer"
                        title="قبول"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMembershipDecision(mySchool, m.id, 'rejected')}
                        className="p-1.5 rounded bg-red-600 text-white cursor-pointer"
                        title="رفض"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section className="lg:col-span-5 rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#0F4C5C] dark:text-[#6EC3D1]" />
              <h3 className="font-heading text-base font-bold">إشعارات المدرسة ({schoolNotifs.length})</h3>
            </div>

            {(canSendNotices || currentUser.role === 'admin_tester') && (
              <form onSubmit={handleSendSchoolNotification} className="space-y-2 border-b border-[#CAD7D6] dark:border-[#2D4850] pb-4">
                <input
                  type="text"
                  value={notifTitle}
                  onChange={(e) => setNotifTitle(e.target.value)}
                  placeholder="عنوان الإشعار..."
                  className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-1.5 text-xs"
                />
                <textarea
                  rows={2}
                  value={notifMsg}
                  onChange={(e) => setNotifMsg(e.target.value)}
                  placeholder="نص التنبيه أو التوجيه..."
                  className="w-full rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-1.5 text-xs"
                />
                <button type="submit" className="px-3 py-1.5 rounded bg-[#0F4C5C] text-white text-xs cursor-pointer">
                  إرسال الإشعار
                </button>
              </form>
            )}

            <div className="space-y-2 max-h-64 overflow-y-auto">
              {schoolNotifs.length === 0 ? (
                <p className="text-xs opacity-60">لا توجد إشعارات حالياً.</p>
              ) : (
                schoolNotifs.map((n) => (
                  <div key={n.id} className="p-3 rounded-lg bg-[#EEF3F2] dark:bg-[#1A2F35] text-xs space-y-1">
                    <p className="font-bold">{n.title}</p>
                    <p className="opacity-85">{n.message}</p>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      ) : (
        <div className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-10 text-center text-sm opacity-75">
          لم تنشئ مدرسة أو تنضم إلى مدرسة بعد. يعمل التطبيق بكامل طاقته للمعلم الفردي، ويمكنك إنشاء مدرسة أعلاه متى شئت.
        </div>
      )}
    </div>
  );
};
