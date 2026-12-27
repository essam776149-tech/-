import React, { useMemo, useState } from 'react';
import {
  Users,
  Shield,
  Plus,
  KeyRound,
  UserCheck,
  UserX,
  Lock,
  RefreshCw,
  Terminal,
  Trash2,
  Copy,
  Check,
  AlertTriangle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { PermissionKey, SchoolMember, UserProfile, UserRole } from '../types';
import {
  ALL_PERMISSIONS,
  clearDiagnosticLogs,
  DEFAULT_PERMISSIONS_BY_ROLE,
  getDiagnosticLogs,
  hasPermission,
  isPrivilegedRole,
  isSandboxUser,
  PERMISSION_LABELS,
  ROLE_LABELS,
  SANDBOX_SCHOOL_ID,
  sanitizeUserForDisplay,
} from '../utils/authUtils';

export const TeachersAdminScreen: React.FC = () => {
  const {
    schools,
    users,
    currentUser,
    curricula,
    books,
    lessonPreps,
    questionBanks,
    auditLogs,
    artifactVersions,
    isOnline,
    swUpdateReady,
    isInstalled,
    saveRecord,
    changeOwnPassword,
    ownerManageAccount,
    resetTestTeacherSandboxData,
    notify,
  } = useApp();

  const isOwner = currentUser.role === 'owner';
  const canManageUsers = hasPermission(currentUser, 'manage_users');
  const canViewDiagnostics = hasPermission(currentUser, 'dev_diagnostics');
  const canManageSchool = hasPermission(currentUser, 'manage_school') && !isSandboxUser(currentUser);
  const canManageSandbox = isOwner || isSandboxUser(currentUser);
  const isProd = Boolean(import.meta.env?.PROD);

  const activeSchool = schools.find((s) => s.id === currentUser.schoolId && s.id !== SANDBOX_SCHOOL_ID) ??
    schools.find((s) => s.id !== SANDBOX_SCHOOL_ID) ??
    null;

  // Self password rotation state
  const [selfCurrentPw, setSelfCurrentPw] = useState('');
  const [selfNewPw, setSelfNewPw] = useState('');
  const [selfConfirmPw, setSelfConfirmPw] = useState('');
  const [selfBusy, setSelfBusy] = useState(false);

  // Re-authentication password for privileged account actions
  const [reauthPassword, setReauthPassword] = useState('');
  const [editingPermissionsUserId, setEditingPermissionsUserId] = useState<string | null>(null);
  const [prodTestActivationPw, setProdTestActivationPw] = useState('');
  const [oneTimeRotatedSecret, setOneTimeRotatedSecret] = useState<{
    username: string;
    password: string;
  } | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);

  // Sandbox reset inline confirmation
  const [confirmSandboxReset, setConfirmSandboxReset] = useState(false);

  // Diagnostics state
  const [diagVersion, setDiagVersion] = useState(0);
  const diagnosticLogs = useMemo(() => {
    void diagVersion;
    return canViewDiagnostics ? getDiagnosticLogs() : [];
  }, [canViewDiagnostics, diagVersion]);

  const [newMember, setNewMember] = useState({
    name: '',
    email: '',
    role: 'teacher' as UserRole,
    subjectsText: '',
    gradesText: '',
  });

  const safeUsers = useMemo(() => users.map((u) => sanitizeUserForDisplay(u)), [users]);

  const handleSelfPasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selfNewPw !== selfConfirmPw) {
      notify('error', 'كلمتا المرور الجديدتان غير متطابقتين.');
      return;
    }
    setSelfBusy(true);
    try {
      const res = await changeOwnPassword(selfCurrentPw, selfNewPw);
      if (res.ok) {
        notify('success', res.message);
        setSelfCurrentPw('');
        setSelfNewPw('');
        setSelfConfirmPw('');
      } else {
        notify('error', res.message);
      }
    } finally {
      setSelfBusy(false);
    }
  };

  const requireReauth = (): string | null => {
    if (!reauthPassword.trim()) {
      notify('error', 'أدخل كلمة مرورك الحالية في خانة «تأكيد الهوية» قبل تنفيذ أي تعديل إداري حساس.');
      return null;
    }
    return reauthPassword;
  };

  const handleToggleActive = async (target: ReturnType<typeof sanitizeUserForDisplay>) => {
    const pw = requireReauth();
    if (!pw) return;
    const nextActive = target.isActive === false;
    const res = await ownerManageAccount(target.id, pw, {
      type: 'toggle_active',
      active: nextActive,
      newPassword: nextActive && target.isTestAccount && isProd ? prodTestActivationPw : undefined,
    });
    if (res.ok) {
      notify('success', res.message);
      setProdTestActivationPw('');
    } else {
      notify('error', res.message);
    }
  };

  const handleChangeUserRole = async (
    target: ReturnType<typeof sanitizeUserForDisplay>,
    nextRole: UserRole
  ) => {
    const pw = requireReauth();
    if (!pw) return;
    const res = await ownerManageAccount(target.id, pw, {
      type: 'update_role_permissions',
      role: nextRole,
      permissions: DEFAULT_PERMISSIONS_BY_ROLE[nextRole],
    });
    if (res.ok) notify('success', res.message);
    else notify('error', res.message);
  };

  const handleTogglePermission = async (
    target: ReturnType<typeof sanitizeUserForDisplay>,
    perm: PermissionKey
  ) => {
    const pw = requireReauth();
    if (!pw) return;
    const currentPerms =
      target.permissions && target.permissions.length > 0
        ? target.permissions
        : DEFAULT_PERMISSIONS_BY_ROLE[target.role];
    const nextPerms = currentPerms.includes(perm)
      ? currentPerms.filter((p) => p !== perm)
      : [...currentPerms, perm];
    const res = await ownerManageAccount(target.id, pw, {
      type: 'update_role_permissions',
      role: target.role,
      permissions: nextPerms,
    });
    if (res.ok) notify('success', res.message);
    else notify('error', res.message);
  };

  const handleRotateUserPassword = async (target: ReturnType<typeof sanitizeUserForDisplay>) => {
    const pw = requireReauth();
    if (!pw) return;
    const res = await ownerManageAccount(target.id, pw, {
      type: 'rotate_password',
      generateRandom: true,
    });
    if (res.ok && res.generatedPassword) {
      setOneTimeRotatedSecret({
        username: target.username || target.email || target.displayName,
        password: res.generatedPassword,
      });
      setCopiedSecret(false);
      notify('success', res.message);
    } else if (res.ok) {
      notify('success', res.message);
    } else {
      notify('error', res.message);
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSchool) {
      notify('error', 'أنشئ مدرسة من بوابة المدرسة أولاً.');
      return;
    }
    if (!canManageSchool) {
      notify('error', 'إضافة المعلمين أو تعديل أدوارهم يتطلب صلاحية إدارة المدرسة.');
      return;
    }
    if (!newMember.name.trim()) return;
    const safeRole: UserRole =
      newMember.role === 'teacher' || newMember.role === 'supervisor' || newMember.role === 'admin'
        ? newMember.role
        : 'teacher';
    const now = new Date().toISOString();
    const member: SchoolMember = {
      id: `mem_${Date.now()}`,
      userId: `usr_${Date.now()}`,
      name: newMember.name.trim(),
      email: newMember.email.trim() || undefined,
      role: safeRole,
      permissions: DEFAULT_PERMISSIONS_BY_ROLE[safeRole],
      subjects: newMember.subjectsText.split(/[،,]/).map((s) => s.trim()).filter(Boolean),
      grades: newMember.gradesText.split(/[،,]/).map((s) => s.trim()).filter(Boolean),
      status: 'active',
      joinedAt: now,
    };

    await saveRecord('schools', {
      ...activeSchool,
      members: [...activeSchool.members, member],
      updatedAt: now,
    });
    setNewMember({ name: '', email: '', role: 'teacher', subjectsText: '', gradesText: '' });
    notify('success', `تمت إضافة "${member.name}" بنجاح.`);
  };

  const handleUpdateMember = async (memberId: string, patch: Partial<SchoolMember>) => {
    if (!activeSchool || !canManageSchool) {
      notify('error', 'التعديل مقيد بصلاحية إدارة المدرسة.');
      return;
    }
    await saveRecord('schools', {
      ...activeSchool,
      members: activeSchool.members.map((m) => (m.id === memberId ? { ...m, ...patch } : m)),
      updatedAt: new Date().toISOString(),
    });
  };

  const handleCopyRotatedSecret = async () => {
    if (!oneTimeRotatedSecret) return;
    try {
      await navigator.clipboard.writeText(
        `المستخدم: ${oneTimeRotatedSecret.username}\nكلمة المرور الجديدة: ${oneTimeRotatedSecret.password}`
      );
      setCopiedSecret(true);
    } catch {
      notify('error', 'تعذر النسخ التلقائي؛ انسخ كلمة المرور يدوياً.');
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Current Role & Security Status Overview (Read-Only, Zero Self-Escalation) */}
      <section className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-[#0F4C5C] dark:text-[#6EC3D1]" />
            <h2 className="font-heading text-lg font-bold">مركز الصلاحيات والحوكمة الأمنية (RBAC)</h2>
          </div>
          <span className="px-3 py-1 rounded-lg bg-[#EEF3F2] dark:bg-[#1A2F35] border border-[#CAD7D6] dark:border-[#2D4850] text-xs font-bold text-[#0F4C5C] dark:text-[#6EC3D1]">
            دورك الحالي المعتمد: {ROLE_LABELS[currentUser.role]}
          </span>
        </div>
        <p className="text-xs opacity-80 leading-relaxed">
          الصلاحيات مقيدة حسب الدور وبالتحقق الصارم لكل عملية حساسة. لا يمكن ترقية أي حساب ذاتياً، وتخزن كلمات المرور محلياً عبر{' '}
          <span className="font-mono-num ltr-isolate">PBKDF2-SHA256</span> مع قفل محاولات التخمين وانتهاء الجلسة تلقائياً.
        </p>
      </section>

      {/* 2. Self Password Rotation Card */}
      {currentUser.passwordHash && (
        <section className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Lock className="w-5 h-5 text-[#0F4C5C] dark:text-[#6EC3D1]" />
            <h3 className="font-heading text-base font-bold">تغيير كلمة مروري الحالية</h3>
          </div>
          <form onSubmit={handleSelfPasswordChange} className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
            <input
              type="password"
              required
              value={selfCurrentPw}
              onChange={(e) => setSelfCurrentPw(e.target.value)}
              placeholder="كلمة المرور الحالية *"
              className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
            />
            <input
              type="password"
              required
              value={selfNewPw}
              onChange={(e) => setSelfNewPw(e.target.value)}
              placeholder={
                isPrivilegedRole(currentUser.role)
                  ? 'جديدة (12+ خانة: كبير/صغير/رقم/رمز) *'
                  : 'كلمة المرور الجديدة (8+ حروف وأرقام) *'
              }
              className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
            />
            <input
              type="password"
              required
              value={selfConfirmPw}
              onChange={(e) => setSelfConfirmPw(e.target.value)}
              placeholder="تأكيد كلمة المرور الجديدة *"
              className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
            />
            <button
              type="submit"
              disabled={selfBusy}
              className="rounded-lg bg-[#0F4C5C] hover:bg-[#08323D] text-white font-bold px-4 py-2 cursor-pointer disabled:opacity-60"
            >
              {selfBusy ? 'جاري التحديث...' : 'تحديث كلمة المرور'}
            </button>
          </form>
        </section>
      )}

      {/* 3. Owner & School Admin Governance (User Management + Re-Authentication + Key Rotation) */}
      {canManageUsers && (
        <section className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-[#B87F1B]" />
              <h3 className="font-heading text-lg font-bold">
                إدارة الحسابات والصلاحيات ({safeUsers.length})
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#B87F1B]" />
              <input
                type="password"
                value={reauthPassword}
                onChange={(e) => setReauthPassword(e.target.value)}
                placeholder="كلمة مرورك لتأكيد الهوية قبل أي تعديل *"
                className="w-64 rounded-lg border border-[#B87F1B]/60 bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-1.5 text-xs"
              />
            </div>
          </div>

          {oneTimeRotatedSecret && (
            <div className="rounded-xl border-2 border-[#1E7E5F] bg-[#1E7E5F]/10 p-4 space-y-2 text-xs">
              <p className="font-bold text-[#1E7E5F]">
                تم توليد كلمة مرور عشوائية لمرة واحدة للحساب: {oneTimeRotatedSecret.username}
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#0B1619] p-2.5 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850]">
                <code className="font-mono-num ltr-isolate text-sm font-bold select-all">
                  {oneTimeRotatedSecret.password}
                </code>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyRotatedSecret}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded bg-[#0F4C5C] text-white cursor-pointer"
                  >
                    {copiedSecret ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedSecret ? 'تم النسخ' : 'نسخ'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setOneTimeRotatedSecret(null)}
                    className="px-3 py-1 rounded border border-[#CAD7D6] dark:border-[#2D4850] cursor-pointer"
                  >
                    حفظتُها — إخفاء
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="space-y-3">
            {safeUsers.map((u) => {
              const perms =
                u.permissions && u.permissions.length > 0
                  ? u.permissions
                  : DEFAULT_PERMISSIONS_BY_ROLE[u.role];
              const isExpanded = editingPermissionsUserId === u.id;
              const targetProtected = isPrivilegedRole(u.role) || Boolean(u.isTestAccount);
              const canEditThisUser = isOwner || !targetProtected;

              return (
                <div
                  key={u.id}
                  className="rounded-xl border border-[#CAD7D6] dark:border-[#2D4850] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-bold text-sm">
                        {u.fullName || u.displayName}{' '}
                        <span className="text-xs font-normal opacity-70">
                          ({u.username || u.email || 'حساب محلي'})
                        </span>
                        {u.isTestAccount && (
                          <span className="mr-2 px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-[#B87F1B] text-[11px] font-bold">
                            حساب بيئة اختبار معزولة
                          </span>
                        )}
                      </p>
                      <p className="text-xs opacity-70">
                        الدور: <strong>{ROLE_LABELS[u.role]}</strong> · {u.schoolName || '—'} · التخصص:{' '}
                        {u.specialty || u.subjects.join('، ') || '—'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        disabled={!canEditThisUser || u.role === 'owner'}
                        value={u.role}
                        onChange={(e) => handleChangeUserRole(u, e.target.value as UserRole)}
                        className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-transparent px-2.5 py-1 text-xs disabled:opacity-50"
                      >
                        {isOwner && <option value="owner">المالك العام (owner)</option>}
                        {isOwner && <option value="developer">مطور النظام (developer)</option>}
                        {isOwner && <option value="admin_tester">مختبر إداري (admin_tester)</option>}
                        <option value="admin">مدير مدرسة (admin)</option>
                        <option value="supervisor">مشرف تربوي (supervisor)</option>
                        <option value="teacher">معلم (teacher)</option>
                      </select>

                      {u.isTestAccount && u.isActive === false && isProd && isOwner && (
                        <input
                          type="password"
                          value={prodTestActivationPw}
                          onChange={(e) => setProdTestActivationPw(e.target.value)}
                          placeholder="كلمة مرور قوية لتفعيل test_teacher بالإنتاج"
                          className="w-56 rounded-lg border border-[#B87F1B] bg-[#F4F7F6] dark:bg-[#0B1619] px-2.5 py-1 text-xs"
                        />
                      )}

                      <button
                        type="button"
                        disabled={!canEditThisUser || u.role === 'owner' || u.id === currentUser.id}
                        onClick={() => handleToggleActive(u)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs cursor-pointer disabled:opacity-50 ${
                          u.isActive !== false
                            ? 'bg-[#1E7E5F]/15 text-[#1E7E5F]'
                            : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {u.isActive !== false ? <UserCheck className="w-3.5 h-3.5" /> : <UserX className="w-3.5 h-3.5" />}
                        <span>{u.isActive !== false ? 'مفعل' : 'معطل'}</span>
                      </button>

                      {canEditThisUser && (
                        <button
                          type="button"
                          onClick={() => handleRotateUserPassword(u)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#B87F1B] text-[#B87F1B] text-xs font-semibold cursor-pointer"
                          title="تدوير كلمة المرور وإلغاء الجلسة القديمة"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>تدوير السر</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setEditingPermissionsUserId(isExpanded ? null : u.id)}
                        className="px-3 py-1 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] text-xs font-semibold cursor-pointer"
                      >
                        {isExpanded ? 'إخفاء الصلاحيات' : `الصلاحيات (${perms.length})`}
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="pt-3 border-t border-[#CAD7D6]/60 dark:border-[#2D4850] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
                      {ALL_PERMISSIONS.map((perm) => (
                        <label key={perm} className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            disabled={!canEditThisUser || (perm === 'manage_ownership' && u.role !== 'owner')}
                            checked={perms.includes(perm)}
                            onChange={() => handleTogglePermission(u, perm)}
                            className="accent-[#0F4C5C]"
                          />
                          <span>{PERMISSION_LABELS[perm]}</span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 4. Isolated Sandbox Governance Panel (Owner / Sandbox Accounts Only) */}
      {canManageSandbox && (
        <section className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#B87F1B] p-6 space-y-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-[#B87F1B]" />
            <h3 className="font-heading text-base font-bold">
              إدارة بيئة الاختبار المعزولة (<span className="font-mono-num ltr-isolate">school_test_sandbox</span>)
            </h3>
          </div>
          <p className="text-xs opacity-80 leading-relaxed">
            حسابات الاختبار (<span className="font-mono-num ltr-isolate">test_teacher</span> و{' '}
            <span className="font-mono-num ltr-isolate">admin_tester</span>) معزولة في مساحة تجارب خاصة ولا تستطيع قراءة أو تعديل أو حذف بيانات المعلمين أو المدارس الحقيقية.
          </p>
          {!confirmSandboxReset ? (
            <button
              type="button"
              onClick={() => setConfirmSandboxReset(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#B87F1B] hover:bg-[#9C6A14] text-white px-4 py-2 text-xs font-bold cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>تصفير سجلات بيئة الاختبار فقط</span>
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-[#B87F1B]">
                تأكيد حذف التحاضير والاختبارات التجريبية فقط (دون المساس بأي بيانات حقيقية)؟
              </span>
              <button
                type="button"
                onClick={async () => {
                  const res = await resetTestTeacherSandboxData();
                  setConfirmSandboxReset(false);
                  if (res.ok) notify('success', res.message);
                  else notify('error', res.message);
                }}
                className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold cursor-pointer"
              >
                نعم، نفّذ التصفير الآمن
              </button>
              <button
                type="button"
                onClick={() => setConfirmSandboxReset(false)}
                className="px-3 py-1.5 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] text-xs cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          )}
        </section>
      )}

      {/* 5. Developer & Owner Technical Diagnostics (Redacted — Zero Secrets or User Credentials) */}
      {canViewDiagnostics && (
        <section className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Terminal className="w-5 h-5 text-[#0F4C5C] dark:text-[#6EC3D1]" />
              <h3 className="font-heading text-base font-bold">التشخيص الفني وسجلات النظام (منقّحة من أي أسرار)</h3>
            </div>
            <button
              type="button"
              onClick={() => {
                clearDiagnosticLogs();
                setDiagVersion((v) => v + 1);
                notify('info', 'تم مسح سجلات التشخيص المؤقتة.');
              }}
              className="px-3 py-1 rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] text-xs cursor-pointer"
            >
              تنظيف السجل
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-[#EEF3F2] dark:bg-[#1A2F35]">
              <p className="opacity-70">بيئة التشغيل</p>
              <p className="font-bold mt-0.5">{isProd ? 'إنتاج (Production)' : 'تطوير (Development)'}</p>
            </div>
            <div className="p-3 rounded-lg bg-[#EEF3F2] dark:bg-[#1A2F35]">
              <p className="opacity-70">حالة الشبكة وPWA</p>
              <p className="font-bold mt-0.5">
                {isOnline ? 'متصل' : 'أوفلاين'} · {isInstalled ? 'مثبت' : 'متصفح'} {swUpdateReady ? '· تحديث متاح' : ''}
              </p>
            </div>
            <div className="p-3 rounded-lg bg-[#EEF3F2] dark:bg-[#1A2F35]">
              <p className="opacity-70">قاعدة IndexedDB v3</p>
              <p className="font-bold mt-0.5 font-mono-num">
                {curricula.length} مناهج · {books.length} كتب · {lessonPreps.length} تحاضير
              </p>
            </div>
            <div className="p-3 rounded-lg bg-[#EEF3F2] dark:bg-[#1A2F35]">
              <p className="opacity-70">بنك الأسئلة والإصدارات</p>
              <p className="font-bold mt-0.5 font-mono-num">
                {questionBanks.length} سؤال · {artifactVersions.length} إصدار · {auditLogs.length} تدقيق
              </p>
            </div>
          </div>

          <div className="space-y-1.5 max-h-56 overflow-y-auto text-xs">
            {diagnosticLogs.length === 0 ? (
              <p className="opacity-65 py-4 text-center">لا توجد أحداث تشخيص مسجلة بعد.</p>
            ) : (
              diagnosticLogs.map((entry) => (
                <div
                  key={entry.id}
                  className="p-2.5 rounded-lg bg-[#F4F7F6] dark:bg-[#0B1619] border border-[#CAD7D6]/60 dark:border-[#2D4850] flex items-start justify-between gap-3"
                >
                  <div>
                    <span className="font-mono-num font-bold uppercase text-[#0F4C5C] dark:text-[#6EC3D1]">
                      [{entry.level}/{entry.area}]
                    </span>{' '}
                    <span>{entry.message}</span>
                  </div>
                  <span className="font-mono-num opacity-60 shrink-0">
                    {entry.createdAt.slice(0, 19).replace('T', ' ')}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* 6. School Workspace Members Directory (Real School Admins / Owner Only) */}
      {canManageSchool && (
        <section className="rounded-xl bg-[#FFFFFF] dark:bg-[#122227] border border-[#CAD7D6] dark:border-[#2D4850] p-6 space-y-5">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-[#0F4C5C] dark:text-[#6EC3D1]" />
            <h3 className="font-heading text-lg font-bold">طاقم بوابة المدرسة</h3>
          </div>

          {!activeSchool ? (
            <p className="text-sm opacity-70">أنشئ مدرسة من بوابة المدرسة لتتمكن من ربط المعلمين والمشرفين بالمواد والصفوف.</p>
          ) : (
            <>
              <form onSubmit={handleAddMember} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-sm">
                <input
                  type="text"
                  required
                  value={newMember.name}
                  onChange={(e) => setNewMember((p) => ({ ...p, name: e.target.value }))}
                  placeholder="الاسم الكامل *"
                  className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
                />
                <select
                  value={newMember.role}
                  onChange={(e) => setNewMember((p) => ({ ...p, role: e.target.value as UserRole }))}
                  className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
                >
                  <option value="teacher">معلم</option>
                  <option value="supervisor">مشرف تربوي</option>
                  <option value="admin">إدارة المدرسة</option>
                </select>
                <input
                  type="text"
                  value={newMember.subjectsText}
                  onChange={(e) => setNewMember((p) => ({ ...p, subjectsText: e.target.value }))}
                  placeholder="المواد (مفصولة بفاصلة)"
                  className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
                />
                <input
                  type="text"
                  value={newMember.gradesText}
                  onChange={(e) => setNewMember((p) => ({ ...p, gradesText: e.target.value }))}
                  placeholder="الصفوف (مفصولة بفاصلة)"
                  className="rounded-lg border border-[#CAD7D6] dark:border-[#2D4850] bg-[#F4F7F6] dark:bg-[#0B1619] px-3 py-2"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#0F4C5C] text-white px-4 py-2 font-semibold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>إضافة عضو</span>
                </button>
              </form>

              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-[#CAD7D6] dark:border-[#2D4850] text-xs opacity-75">
                      <th className="py-2 px-3 text-right">الاسم</th>
                      <th className="py-2 px-3 text-right">الدور</th>
                      <th className="py-2 px-3 text-right">المواد المسندة</th>
                      <th className="py-2 px-3 text-right">الصفوف المسندة</th>
                      <th className="py-2 px-3 text-right">الحالة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#CAD7D6]/50 dark:divide-[#2D4850]">
                    {activeSchool.members.map((m) => (
                      <tr key={m.id}>
                        <td className="py-2.5 px-3 font-semibold">{m.name}</td>
                        <td className="py-2.5 px-3">
                          <select
                            value={m.role}
                            onChange={(e) => handleUpdateMember(m.id, { role: e.target.value as UserRole })}
                            className="rounded border border-[#CAD7D6] dark:border-[#2D4850] bg-transparent px-2 py-1 text-xs"
                          >
                            <option value="teacher">معلم</option>
                            <option value="supervisor">مشرف تربوي</option>
                            <option value="admin">إدارة المدرسة</option>
                          </select>
                        </td>
                        <td className="py-2.5 px-3 text-xs">{m.subjects.join('، ') || '—'}</td>
                        <td className="py-2.5 px-3 text-xs">{m.grades.join('، ') || '—'}</td>
                        <td className="py-2.5 px-3 text-xs">{m.status === 'active' ? 'نشط' : m.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
};
