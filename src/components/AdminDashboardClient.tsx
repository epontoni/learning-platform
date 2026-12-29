'use client';

import * as React from 'react';
import {
  RefreshCw,
  BookOpen,
  DollarSign,
  Users,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Plus,
  Trash2,
  Edit3,
  ListOrdered,
  GraduationCap,
  BarChart3,
  ThumbsUp,
  ThumbsDown,
  Check,
  Tag,
  Mail,
  KeyRound,
  Copy,
  X,
  Save,
  RotateCcw,
} from 'lucide-react';
import { CourseStructureManager } from '@/components/admin/CourseStructureManager';
import { PasswordInput } from '@/components/ui/PasswordInput';

interface AdminCategoryItem {
  id: string;
  name: string;
  slug: string;
  coursesCount: number;
}

interface AdminCourseItem {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  categoryIds?: string[];
  categories?: Array<{
    id: string;
    name: string;
    slug: string;
  }>;
  difficulty: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  accessMode: 'FREE' | 'ONE_TIME' | 'SUBSCRIPTION' | 'FREE_OR_SUBSCRIPTION';
  priceCents: number;
  adminModified: boolean;
  unitsCount: number;
  lessonsCount: number;
  freePreviewCount?: number;
  enrollmentsCount: number;
  authors?: Array<{
    userId: string;
    role: string;
    name: string;
    email: string;
  }>;
}

interface AdminPlanItem {
  id: string;
  slug: string;
  name: string;
  priceCents: number;
  dailyAiTokenLimit: number;
  isActive: boolean;
}

interface AdminOverviewData {
  metrics: {
    usersCount: number;
    coursesCount: number;
    approvedRevenueCents: number;
    activeSubscriptions: number;
    pendingPayments: number;
    rejectedPayments: number;
    totalMessages: number;
    totalTokens: number;
    autonomyLogsCount: number;
    totalDelegations: number;
    autonomyRatePercent: number | null;
  };
  academicStats: {
    activeEnrollments: number;
    totalCompletedLessons: number;
    avgCompletionPercent: number;
    totalExerciseAttempts: number;
    exerciseAccuracyPercent: number | null;
    independentSolvePercent: number | null;
    totalLikes: number;
    totalDislikes: number;
    clarityPercent: number | null;
  };
  categories?: AdminCategoryItem[];
  courses: AdminCourseItem[];
  enrolledStudents: Array<{
    enrollmentId: string;
    userId: string;
    userName: string;
    userEmail: string;
    courseId: string;
    courseTitle: string;
    accessType: string;
    status: string;
    grantedAt: string;
    completedLessons: number;
    totalLessons: number;
    progressPercent: number;
    studyTimeMinutes: number;
    lastActivityAt: string | null;
  }>;
  lessonFeedback: Array<{
    lessonId: string;
    courseId: string;
    courseTitle: string;
    unitTitle: string;
    lessonTitle: string;
    likes: number;
    dislikes: number;
    clarityPercent: number | null;
    completions: number;
    avgStudyMinutes: number;
  }>;
  payments: Array<{
    id: string;
    mpPaymentId?: string | null;
    amountCents: number;
    currency: string;
    status: string;
    statusDetail?: string | null;
    productType?: string;
    createdAt: string;
    paidAt?: string | null;
    user: { email: string; firstName?: string; lastName?: string };
    course: { title: string } | null;
    subscriptionPlan?: {
      name: string;
      billingInterval: 'MONTHLY' | 'ANNUAL';
    } | null;
    coupon?: {
      code: string;
      discountType: 'PERCENTAGE' | 'FIXED_AMOUNT';
      discountValue: number;
    } | null;
    refundedCents?: number;
    remainingCents?: number;
    refundsCount?: number;
    canRefund?: boolean;
  }>;
  subscriptions?: Array<{
    id: string;
    userName: string;
    userEmail: string;
    planName: string;
    billingInterval: 'MONTHLY' | 'ANNUAL';
    priceCents: number;
    status: string;
    currentPeriodStart: string | null;
    currentPeriodEnd: string | null;
    cancelledAt: string | null;
    createdAt: string;
    couponCode: string | null;
  }>;
  plans: AdminPlanItem[];
  coupons: Array<{
    id: string;
    code: string;
    description?: string;
    scope: 'ALL' | 'COURSE' | 'SUBSCRIPTION_MONTHLY' | 'SUBSCRIPTION_ANNUAL';
    applicableCourseId: string | null;
    discountType: 'PERCENTAGE' | 'FIXED_AMOUNT';
    discountValue: number;
    maxRedemptions: number | null;
    redemptionsCount: number;
    isActive: boolean;
  }>;
  users: Array<{
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    role: string;
    status: string;
  }>;
  tutorConfig: {
    model: string;
    assistanceLevel: number;
    maxHintsPerProblem: number;
    defaultDailyTokenLimit: number;
    antiTopazeEnabled: boolean;
  } | null;
}

export function AdminDashboardClient({ role }: { role: 'ADMIN' | 'TEACHER' }) {
  const [tab, setTab] = React.useState<
    'academic' | 'students' | 'feedback' | 'commercial' | 'users' | 'ai'
  >('academic');
  const [data, setData] = React.useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [syncing, setSyncing] = React.useState(false);

  // Course CRUD state
  const [showCourseForm, setShowCourseForm] = React.useState(false);
  const [editingCourseId, setEditingCourseId] = React.useState<string | null>(null);
  const [cTitle, setCTitle] = React.useState('');
  const [cCategoryIds, setCCategoryIds] = React.useState<string[]>([]);
  const [newCategoryName, setNewCategoryName] = React.useState('');
  const [creatingCategory, setCreatingCategory] = React.useState(false);
  const [cDifficulty, setCDifficulty] = React.useState<'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED'>('INTERMEDIATE');
  const [cStatus, setCStatus] = React.useState<'DRAFT' | 'PUBLISHED' | 'ARCHIVED'>('DRAFT');
  const [cAccessMode, setCAccessMode] = React.useState<
    'FREE' | 'ONE_TIME' | 'SUBSCRIPTION' | 'FREE_OR_SUBSCRIPTION'
  >('FREE');
  const [cDescription, setCDescription] = React.useState('');
  const [cPriceARS, setCPriceARS] = React.useState(0);
  const [managingCourseId, setManagingCourseId] = React.useState<string | null>(null);

  // Student & feedback filters
  const [studentSearch, setStudentSearch] = React.useState('');
  const [courseFilter, setCourseFilter] = React.useState('ALL');

  // Commercial state
  const [newCouponCode, setNewCouponCode] = React.useState('');
  const [newCouponDescription, setNewCouponDescription] = React.useState('');
  const [newCouponScope, setNewCouponScope] = React.useState<
    'ALL' | 'COURSE' | 'SUBSCRIPTION_MONTHLY' | 'SUBSCRIPTION_ANNUAL'
  >('ALL');
  const [newCouponCourseId, setNewCouponCourseId] = React.useState('');
  const [newCouponPct, setNewCouponPct] = React.useState(15);
  const [newCouponMaxUses, setNewCouponMaxUses] = React.useState('');
  const [editingCouponId, setEditingCouponId] = React.useState<string | null>(null);
  const [editCouponCode, setEditCouponCode] = React.useState('');
  const [editCouponDescription, setEditCouponDescription] = React.useState('');
  const [editCouponScope, setEditCouponScope] = React.useState<
    'ALL' | 'COURSE' | 'SUBSCRIPTION_MONTHLY' | 'SUBSCRIPTION_ANNUAL'
  >('ALL');
  const [editCouponCourseId, setEditCouponCourseId] = React.useState('');
  const [editCouponValue, setEditCouponValue] = React.useState(15);
  const [editCouponMaxUses, setEditCouponMaxUses] = React.useState('');
  const [editCouponActive, setEditCouponActive] = React.useState(true);
  const [savingPlanId, setSavingPlanId] = React.useState<string | null>(null);
  const [refundTargetPaymentId, setRefundTargetPaymentId] = React.useState<string | null>(null);
  const [refundMode, setRefundMode] = React.useState<'FULL' | 'PARTIAL'>('FULL');
  const [refundAmountARS, setRefundAmountARS] = React.useState('');
  const [refundReason, setRefundReason] = React.useState('');
  const [refundingPaymentId, setRefundingPaymentId] = React.useState<string | null>(null);

  // Create user state
  const [newUserFirstName, setNewUserFirstName] = React.useState('');
  const [newUserLastName, setNewUserLastName] = React.useState('');
  const [newUserEmail, setNewUserEmail] = React.useState('');
  const [newUserPassword, setNewUserPassword] = React.useState('');
  const [newUserRole, setNewUserRole] = React.useState<'ADMIN' | 'TEACHER' | 'STUDENT'>('TEACHER');
  const [creatingUser, setCreatingUser] = React.useState(false);
  const [userActionLoadingId, setUserActionLoadingId] = React.useState<string | null>(null);
  const [lastGeneratedActionLink, setLastGeneratedActionLink] = React.useState<{
    label: string;
    url: string;
  } | null>(null);

  const load = React.useCallback(async () => {
    setError(null);
    try {
      const res = await fetch('/api/admin/overview');
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'No se pudo cargar el panel administrativo.');
      } else {
        setData(json as AdminOverviewData);
      }
    } catch {
      setError('Error de conexión con el servidor.');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    fetch('/api/admin/overview')
      .then(async (res) => {
        const json = await res.json();
        if (cancelled) return;
        if (!res.ok) setError(json.error || 'No se pudo cargar el panel administrativo.');
        else setData(json as AdminOverviewData);
      })
      .catch(() => {
        if (!cancelled) setError('Error de conexión con el servidor.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const resetCourseForm = () => {
    setEditingCourseId(null);
    setCTitle('');
    setCCategoryIds([]);
    setNewCategoryName('');
    setCDifficulty('INTERMEDIATE');
    setCStatus('DRAFT');
    setCAccessMode('FREE');
    setCDescription('');
    setCPriceARS(0);
    setShowCourseForm(false);
  };

  const openEditCourse = (c: AdminCourseItem) => {
    setEditingCourseId(c.id);
    setCTitle(c.title);
    if (c.categoryIds && c.categoryIds.length > 0) {
      setCCategoryIds(c.categoryIds);
    } else {
      const fallbackMatch = (data?.categories || []).find(
        (cat) => cat.name.toLowerCase() === c.category.toLowerCase()
      );
      setCCategoryIds(fallbackMatch ? [fallbackMatch.id] : []);
    }
    setNewCategoryName('');
    setCDifficulty(c.difficulty);
    setCStatus(c.status);
    setCAccessMode(c.accessMode);
    setCDescription(c.description);
    setCPriceARS(Math.round(c.priceCents / 100));
    setShowCourseForm(true);
  };

  const toggleCourseCategory = (catId: string) => {
    setCCategoryIds((prev) =>
      prev.includes(catId) ? prev.filter((id) => id !== catId) : [...prev, catId]
    );
  };

  const handleCreateCategory = async () => {
    const trimmed = newCategoryName.trim();
    if (trimmed.length < 2) {
      setError('El nombre de la categoría debe tener al menos 2 caracteres.');
      return;
    }
    setCreatingCategory(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/admin/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: trimmed }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'No se pudo crear la categoría.');
        return;
      }
      const cat = json.category as AdminCategoryItem;
      setData((prev) => {
        if (!prev) return prev;
        const existing = prev.categories || [];
        const already = existing.some((item) => item.id === cat.id);
        const nextCats = already
          ? existing
          : [...existing, cat].sort((a, b) => a.name.localeCompare(b.name, 'es'));
        return { ...prev, categories: nextCats };
      });
      setCCategoryIds((prev) => (prev.includes(cat.id) ? prev : [...prev, cat.id]));
      setNewCategoryName('');
      setNotice(
        json.existed
          ? `La categoría "${cat.name}" ya existía y fue seleccionada.`
          : `Categoría "${cat.name}" creada y seleccionada.`
      );
    } catch {
      setError('Error de conexión al crear la categoría.');
    } finally {
      setCreatingCategory(false);
    }
  };

  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (cCategoryIds.length === 0) {
      setError('Seleccioná al menos una categoría o creá una nueva.');
      return;
    }
    const payload = {
      ...(editingCourseId ? { id: editingCourseId } : {}),
      title: cTitle.trim(),
      categoryIds: cCategoryIds,
      difficulty: cDifficulty,
      status: cStatus,
      accessMode: cAccessMode,
      description: cDescription.trim(),
      priceCents: cAccessMode === 'FREE' ? 0 : Math.max(0, Math.round(cPriceARS * 100)),
    };
    const res = await fetch('/api/admin/courses', {
      method: editingCourseId ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || 'No se pudo guardar el curso.');
    } else {
      setNotice(editingCourseId ? 'Curso actualizado.' : 'Curso creado correctamente.');
      resetCourseForm();
      await load();
    }
  };

  const handleDeleteCourse = async (course: AdminCourseItem) => {
    if (
      !window.confirm(
        `¿Seguro que querés eliminar el curso "${course.title}" y todas sus unidades y lecciones?`
      )
    ) {
      return;
    }
    const res = await fetch(`/api/admin/courses?id=${encodeURIComponent(course.id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setNotice('Curso eliminado.');
      if (managingCourseId === course.id) setManagingCourseId(null);
      await load();
    } else {
      const j = await res.json();
      setError(j.error || 'Error al eliminar el curso.');
    }
  };

  const handleUpdateCourseQuick = async (
    id: string,
    patch: { status?: string; accessMode?: string }
  ) => {
    const res = await fetch('/api/admin/courses', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, ...patch }),
    });
    if (res.ok) {
      setNotice('Curso actualizado.');
      await load();
    } else {
      const j = await res.json();
      setError(j.error || 'Error actualizando curso.');
    }
  };

  const handleSync = async (strategy: 'skip' | 'overwrite') => {
    setSyncing(true);
    setNotice(null);
    setError(null);
    try {
      const res = await fetch('/api/admin/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conflictStrategy: strategy, reindexEmbeddings: false }),
      });
      const json = await res.json();
      if (!res.ok) setError(json.error || 'Falló la sincronización.');
      else {
        setNotice(
          `Sincronización ${json.report.status}: ${json.report.coursesProcessed} cursos, ${json.report.lessonsProcessed} lecciones, ${json.report.conflictsSkipped} conflictos omitidos.`
        );
        await load();
      }
    } catch {
      setError('Error de conexión al sincronizar.');
    } finally {
      setSyncing(false);
    }
  };

  const handleUpdatePlan = async (plan: AdminPlanItem) => {
    setSavingPlanId(plan.id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/admin/commercial', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: plan.id,
          priceCents: plan.priceCents,
          dailyAiTokenLimit: plan.dailyAiTokenLimit,
          isActive: plan.isActive,
        }),
      });
      const j = await res.json();
      if (res.ok) {
        setNotice(`Plan "${plan.name}" actualizado.`);
        await load();
      } else {
        setError(j.error || 'No se pudo actualizar el plan.');
      }
    } catch {
      setError('Error de conexión al actualizar el plan.');
    } finally {
      setSavingPlanId(null);
    }
  };

  const handleUpdateUser = async (userId: string, patch: { role?: string; status?: string }) => {
    const res = await fetch('/api/admin/users', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, ...patch }),
    });
    if (res.ok) {
      setNotice('Usuario actualizado.');
      await load();
    }
  };

  const handleUserEmailAction = async (
    user: { id: string; email: string },
    action: 'SEND_VERIFICATION' | 'SEND_PASSWORD_RESET'
  ) => {
    const isVerify = action === 'SEND_VERIFICATION';
    const label = isVerify ? 'reenviar el enlace de verificación' : 'enviar el enlace de blanqueo de contraseña';
    if (!window.confirm(`¿Querés ${label} a ${user.email}?`)) return;

    setUserActionLoadingId(`${user.id}:${action}`);
    setError(null);
    setNotice(null);
    setLastGeneratedActionLink(null);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.id, action }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'No se pudo generar el enlace.');
        return;
      }
      if (json.sent) {
        setNotice(
          `${isVerify ? 'Enlace de verificación' : 'Enlace de blanqueo de contraseña'} enviado por correo (${json.provider}) a ${user.email}.`
        );
      } else {
        setNotice(
          `Enlace generado para ${user.email} (sin proveedor de correo configurado en este entorno; podés copiarlo abajo).`
        );
      }
      if (json.actionUrl) {
        setLastGeneratedActionLink({
          label: `${isVerify ? 'Verificación' : 'Blanqueo de clave'} para ${user.email}`,
          url: String(json.actionUrl),
        });
      }
    } catch {
      setError('Error de conexión al generar el enlace.');
    } finally {
      setUserActionLoadingId(null);
    }
  };

  const handleDeleteUser = async (user: { id: string; email: string }) => {
    if (
      !window.confirm(
        `¿Seguro que querés ELIMINAR definitivamente al usuario ${user.email}? Esta acción no puede deshacerse.`
      )
    ) {
      return;
    }
    setUserActionLoadingId(`${user.id}:DELETE`);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/users?userId=${encodeURIComponent(user.id)}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'No se pudo eliminar el usuario.');
        return;
      }
      setNotice(`Usuario ${user.email} eliminado.`);
      await load();
    } catch {
      setError('Error de conexión al eliminar el usuario.');
    } finally {
      setUserActionLoadingId(null);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingUser(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firstName: newUserFirstName.trim(),
          lastName: newUserLastName.trim(),
          email: newUserEmail.trim(),
          password: newUserPassword,
          role: newUserRole,
        }),
      });
      const json = await res.json();
      if (!res.ok) setError(json.error || 'No se pudo crear el usuario.');
      else {
        setNewUserFirstName('');
        setNewUserLastName('');
        setNewUserEmail('');
        setNewUserPassword('');
        setNewUserRole('TEACHER');
        setNotice(`Usuario ${json.user.email} creado con perfil ${json.user.role}.`);
        await load();
      }
    } catch {
      setError('Error de conexión al crear el usuario.');
    } finally {
      setCreatingUser(false);
    }
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCouponCode.trim()) return;
    setError(null);
    setNotice(null);
    const maxUsesNum = newCouponMaxUses.trim() ? Number(newCouponMaxUses) : null;
    const res = await fetch('/api/admin/commercial', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: newCouponCode.trim().toUpperCase(),
        description: newCouponDescription.trim(),
        scope: newCouponScope,
        applicableCourseId:
          newCouponScope === 'COURSE' && newCouponCourseId ? newCouponCourseId : null,
        discountType: 'PERCENTAGE',
        discountValue: Number(newCouponPct),
        maxRedemptions: maxUsesNum && maxUsesNum >= 1 ? Math.floor(maxUsesNum) : null,
      }),
    });
    const json = await res.json();
    if (res.ok) {
      setNewCouponCode('');
      setNewCouponDescription('');
      setNewCouponScope('ALL');
      setNewCouponCourseId('');
      setNewCouponMaxUses('');
      setNewCouponPct(15);
      setNotice('Cupón creado correctamente.');
      await load();
    } else {
      setError(json.error || 'No se pudo crear el cupón.');
    }
  };

  const startEditCoupon = (cp: AdminOverviewData['coupons'][number]) => {
    setEditingCouponId(cp.id);
    setEditCouponCode(cp.code);
    setEditCouponDescription(cp.description || '');
    setEditCouponScope(cp.scope || 'ALL');
    setEditCouponCourseId(cp.applicableCourseId || '');
    setEditCouponValue(cp.discountValue);
    setEditCouponMaxUses(cp.maxRedemptions !== null ? String(cp.maxRedemptions) : '');
    setEditCouponActive(cp.isActive);
    setError(null);
    setNotice(null);
  };

  const handleSaveCoupon = async (id: string) => {
    setError(null);
    setNotice(null);
    const maxUsesNum = editCouponMaxUses.trim() ? Number(editCouponMaxUses) : null;
    const res = await fetch('/api/admin/commercial', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id,
        code: editCouponCode.trim().toUpperCase(),
        description: editCouponDescription.trim(),
        scope: editCouponScope,
        applicableCourseId:
          editCouponScope === 'COURSE' && editCouponCourseId ? editCouponCourseId : null,
        discountValue: Number(editCouponValue),
        maxRedemptions: maxUsesNum && maxUsesNum >= 1 ? Math.floor(maxUsesNum) : null,
        isActive: editCouponActive,
      }),
    });
    const json = await res.json();
    if (res.ok) {
      setEditingCouponId(null);
      setNotice('Cupón actualizado correctamente.');
      await load();
    } else {
      setError(json.error || 'No se pudo actualizar el cupón.');
    }
  };

  const handleToggleCouponActive = async (cp: AdminOverviewData['coupons'][number]) => {
    setError(null);
    setNotice(null);
    const res = await fetch('/api/admin/commercial', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: cp.id, isActive: !cp.isActive }),
    });
    const json = await res.json();
    if (res.ok) {
      setNotice(cp.isActive ? `Cupón "${cp.code}" pausado.` : `Cupón "${cp.code}" activado.`);
      await load();
    } else {
      setError(json.error || 'No se pudo actualizar el estado del cupón.');
    }
  };

  const handleDeleteCoupon = async (cp: { id: string; code: string }) => {
    if (!window.confirm(`¿Eliminar el cupón "${cp.code}"? Los pagos históricos se conservarán.`)) {
      return;
    }
    setError(null);
    setNotice(null);
    const res = await fetch(`/api/admin/commercial?couponId=${encodeURIComponent(cp.id)}`, {
      method: 'DELETE',
    });
    const json = await res.json();
    if (res.ok) {
      if (editingCouponId === cp.id) setEditingCouponId(null);
      setNotice(`Cupón "${cp.code}" eliminado.`);
      await load();
    } else {
      setError(json.error || 'No se pudo eliminar el cupón.');
    }
  };

  const handleSaveTutorConfig = async (cfg: NonNullable<AdminOverviewData['tutorConfig']>) => {
    const res = await fetch('/api/admin/tutor-config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cfg),
    });
    if (res.ok) {
      setNotice('Configuración pedagógica del Tutor IA guardada.');
      await load();
    }
  };

  const formatARS = (cents: number) =>
    new Intl.NumberFormat('es-AR', {
      style: 'currency',
      currency: 'ARS',
      maximumFractionDigits: 0,
    }).format(cents / 100);

  const openRefundPanel = (payment: AdminOverviewData['payments'][number]) => {
    const remaining = payment.remainingCents ?? Math.max(0, payment.amountCents - (payment.refundedCents ?? 0));
    setRefundTargetPaymentId(payment.id);
    setRefundMode('FULL');
    setRefundAmountARS((remaining / 100).toFixed(2));
    setRefundReason('');
  };

  const handleSubmitRefund = async (payment: AdminOverviewData['payments'][number]) => {
    const remaining =
      payment.remainingCents ?? Math.max(0, payment.amountCents - (payment.refundedCents ?? 0));
    const amountCents =
      refundMode === 'PARTIAL'
        ? Math.round(Number(refundAmountARS.replace(',', '.')) * 100)
        : remaining;

    if (refundMode === 'PARTIAL') {
      if (!Number.isFinite(amountCents) || amountCents < 100) {
        setError('Ingresá un monto parcial válido (mínimo $1 ARS).');
        return;
      }
      if (amountCents > remaining) {
        setError(`El monto parcial no puede superar el saldo reembolsable (${formatARS(remaining)}).`);
        return;
      }
    }

    const willBeFull = amountCents >= remaining;
    const confirmMsg = willBeFull
      ? `¿Confirmar reembolso TOTAL por ${formatARS(amountCents)} para ${payment.user.email}?${payment.course ? ' Esto revocará su acceso al curso comprado.' : ''}`
      : `¿Confirmar reembolso PARCIAL por ${formatARS(amountCents)} para ${payment.user.email}? El acceso al curso se mantendrá activo.`;
    if (!window.confirm(confirmMsg)) {
      return;
    }

    setError(null);
    setNotice(null);
    setRefundingPaymentId(payment.id);
    try {
      const res = await fetch('/api/admin/payments/refund', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paymentId: payment.id,
          mode: refundMode,
          ...(refundMode === 'PARTIAL' ? { amountCents } : {}),
          ...(refundReason.trim() ? { reason: refundReason.trim() } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'No se pudo procesar el reembolso en Mercado Pago.');
      } else {
        setNotice(
          json.fullyRefunded
            ? `Reembolso total aplicado (${formatARS(json.refundedCents)}).`
            : `Reembolso parcial aplicado (${formatARS(json.refundedCents)}). Saldo restante: ${formatARS(json.remainingCents)}.`
        );
        setRefundTargetPaymentId(null);
        setRefundReason('');
        await load();
      }
    } catch {
      setError('Error de conexión al procesar el reembolso.');
    } finally {
      setRefundingPaymentId(null);
    }
  };

  if (loading) {
    return (
      <div className="py-16 flex items-center justify-center gap-2 text-sm text-[var(--text-muted)]">
        <Loader2 className="h-5 w-5 animate-spin text-[var(--accent)]" />
        Cargando métricas del sistema...
      </div>
    );
  }

  const filteredStudents = (data?.enrolledStudents || []).filter((s) => {
    const matchesCourse = courseFilter === 'ALL' || s.courseId === courseFilter;
    const q = studentSearch.trim().toLowerCase();
    const matchesQuery =
      !q || s.userName.toLowerCase().includes(q) || s.userEmail.toLowerCase().includes(q);
    return matchesCourse && matchesQuery;
  });

  const filteredFeedback = (data?.lessonFeedback || []).filter(
    (f) => courseFilter === 'ALL' || f.courseId === courseFilter
  );

  return (
    <div className="space-y-8">
      {error && (
        <div className="flex items-start gap-2 p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="flex items-start gap-2 p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{notice}</span>
        </div>
      )}

      {data && (
        <>
          {/* KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl p-5">
              <div className="text-[11px] font-bold text-[var(--text-muted)]">
                {role === 'ADMIN' ? 'Usuarios totales' : 'Matrículas activas'}
              </div>
              <div className="text-2xl font-extrabold mt-1">
                {role === 'ADMIN' ? data.metrics.usersCount : data.academicStats.activeEnrollments}
              </div>
            </div>
            <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl p-5">
              <div className="text-[11px] font-bold text-[var(--text-muted)]">
                {role === 'ADMIN' ? 'Ingresos aprobados' : 'Claridad de clases'}
              </div>
              <div className="text-2xl font-extrabold mt-1 text-emerald-600 dark:text-emerald-400">
                {role === 'ADMIN'
                  ? formatARS(data.metrics.approvedRevenueCents)
                  : data.academicStats.clarityPercent !== null
                    ? `${data.academicStats.clarityPercent}%`
                    : 'Sin votos'}
              </div>
            </div>
            <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl p-5">
              <div className="text-[11px] font-bold text-[var(--text-muted)]">
                Lecciones completadas
              </div>
              <div className="text-2xl font-extrabold mt-1">
                {data.academicStats.totalCompletedLessons}
              </div>
              <div className="text-[10px] text-[var(--text-muted)]">
                Avance promedio: {data.academicStats.avgCompletionPercent}%
              </div>
            </div>
            <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl p-5">
              <div className="text-[11px] font-bold text-[var(--text-muted)]">
                Tasa de autonomía IA
              </div>
              <div className="text-2xl font-extrabold mt-1 text-[var(--accent)]">
                {data.metrics.autonomyRatePercent !== null
                  ? `${data.metrics.autonomyRatePercent}%`
                  : 'Sin datos'}
              </div>
              <div className="text-[10px] text-[var(--text-muted)]">
                Tokens: {data.metrics.totalTokens.toLocaleString('es-AR')}
              </div>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="flex flex-wrap gap-2 border-b border-[var(--glass-border)] pb-2">
            {[
              { id: 'academic' as const, label: 'Cursos y Lecciones', Icon: BookOpen },
              { id: 'students' as const, label: 'Estudiantes Matriculados', Icon: GraduationCap },
              { id: 'feedback' as const, label: 'Feedback y Estadísticas', Icon: BarChart3 },
              { id: 'ai' as const, label: 'Tutor IA & Autonomía', Icon: Sparkles },
              ...(role === 'ADMIN'
                ? [
                    { id: 'commercial' as const, label: 'Comercial & Planes', Icon: DollarSign },
                    { id: 'users' as const, label: 'Usuarios & RBAC', Icon: Users },
                  ]
                : []),
            ].map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                  tab === id
                    ? 'bg-[var(--accent)] text-white'
                    : 'bg-[var(--bg-secondary)] border border-[var(--glass-border)] text-[var(--text-secondary)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {/* Academic Tab: Full CRUD + Reorder Lessons + Git Sync */}
          {tab === 'academic' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    resetCourseForm();
                    setShowCourseForm((v) => !v);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-bold"
                >
                  <Plus className="h-4 w-4" />
                  Nuevo curso
                </button>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={syncing}
                    onClick={() => void handleSync('skip')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-secondary)] text-xs font-bold hover:border-[var(--accent)]"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                    Sincronizar Git (seguro)
                  </button>
                  {role === 'ADMIN' && (
                    <button
                      type="button"
                      disabled={syncing}
                      onClick={() => void handleSync('overwrite')}
                      className="px-4 py-2 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs font-bold"
                    >
                      Forzar sobrescritura
                    </button>
                  )}
                </div>
              </div>

              {showCourseForm && (
                <form
                  onSubmit={handleSaveCourse}
                  className="bg-[var(--bg-secondary)] border border-[var(--accent)]/40 rounded-2xl p-6 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-extrabold">
                      {editingCourseId ? 'Editar curso' : 'Crear nuevo curso'}
                    </h2>
                    <button
                      type="button"
                      onClick={resetCourseForm}
                      className="text-xs font-bold text-[var(--text-muted)]"
                    >
                      Cancelar
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <input
                      required
                      placeholder="Título del curso"
                      value={cTitle}
                      onChange={(e) => setCTitle(e.target.value)}
                      className="md:col-span-2 px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-xs font-bold"
                    />
                    <select
                      value={cDifficulty}
                      onChange={(e) =>
                        setCDifficulty(e.target.value as 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED')
                      }
                      className="px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-xs font-bold"
                    >
                      <option value="BEGINNER">Principiante</option>
                      <option value="INTERMEDIATE">Intermedio</option>
                      <option value="ADVANCED">Avanzado</option>
                    </select>
                  </div>

                  {/* Multi-category selector with inline creation */}
                  <div className="rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)]/60 p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-[var(--text-secondary)]">
                        <Tag className="h-3.5 w-3.5 text-[var(--accent)]" />
                        Categorías del curso (seleccioná una o más)
                      </span>
                      <span className="text-[10px] font-semibold text-[var(--text-muted)]">
                        {cCategoryIds.length} seleccionada{cCategoryIds.length === 1 ? '' : 's'}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {(data?.categories || []).length === 0 ? (
                        <span className="text-[11px] text-[var(--text-muted)]">
                          No hay categorías creadas todavía. Creá la primera abajo.
                        </span>
                      ) : (
                        (data?.categories || []).map((cat) => {
                          const selected = cCategoryIds.includes(cat.id);
                          return (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => toggleCourseCategory(cat.id)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all ${
                                selected
                                  ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                                  : 'bg-[var(--bg-secondary)] border-[var(--glass-border)] text-[var(--text-secondary)] hover:border-[var(--accent)]'
                              }`}
                            >
                              {selected && <Check className="h-3 w-3" />}
                              <span>{cat.name}</span>
                            </button>
                          );
                        })
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2 items-center pt-1">
                      <input
                        type="text"
                        placeholder="Nueva categoría (ej. Estadística, Ecuaciones Diferenciales...)"
                        value={newCategoryName}
                        onChange={(e) => setNewCategoryName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleCreateCategory();
                          }
                        }}
                        className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-[var(--glass-border)] bg-[var(--bg-secondary)] text-xs"
                      />
                      <button
                        type="button"
                        disabled={creatingCategory || newCategoryName.trim().length < 2}
                        onClick={() => void handleCreateCategory()}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--bg-tertiary)] border border-[var(--glass-border)] hover:border-[var(--accent)] text-xs font-bold disabled:opacity-50"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        {creatingCategory ? 'Creando...' : 'Crear categoría'}
                      </button>
                    </div>
                  </div>
                  <textarea
                    required
                    rows={3}
                    placeholder="Descripción académica del curso..."
                    value={cDescription}
                    onChange={(e) => setCDescription(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-xs"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <select
                        value={cStatus}
                        onChange={(e) =>
                          setCStatus(e.target.value as 'DRAFT' | 'PUBLISHED' | 'ARCHIVED')
                        }
                        className="px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-xs font-bold"
                      >
                        <option value="DRAFT">DRAFT (Borrador)</option>
                        <option value="PUBLISHED">PUBLISHED (Publicado)</option>
                        <option value="ARCHIVED">ARCHIVED</option>
                      </select>
                      <select
                        value={cAccessMode}
                        onChange={(e) =>
                          setCAccessMode(
                            e.target.value as
                              | 'FREE'
                              | 'ONE_TIME'
                              | 'SUBSCRIPTION'
                              | 'FREE_OR_SUBSCRIPTION'
                          )
                        }
                        className="px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-xs font-bold"
                      >
                        <option value="FREE">FREE (Gratuito)</option>
                        <option value="ONE_TIME">ONE_TIME (Pago único)</option>
                        <option value="SUBSCRIPTION">SUBSCRIPTION (Suscripción)</option>
                        <option value="FREE_OR_SUBSCRIPTION">FREE_OR_SUBSCRIPTION</option>
                      </select>
                      {cAccessMode !== 'FREE' && (
                        <label className="flex items-center gap-2 text-xs font-bold">
                          Precio (ARS):
                          <input
                            type="number"
                            min={0}
                            value={cPriceARS}
                            onChange={(e) => setCPriceARS(Number(e.target.value) || 0)}
                            className="w-28 px-2 py-1.5 rounded-lg border border-[var(--glass-border)] bg-[var(--bg-primary)] font-mono"
                          />
                        </label>
                      )}
                    </div>
                    <button
                      type="submit"
                      className="px-5 py-2 rounded-xl bg-[var(--accent)] text-white text-xs font-bold"
                    >
                      {editingCourseId ? 'Guardar cambios' : 'Crear curso'}
                    </button>
                  </div>
                </form>
              )}

              {managingCourseId && (
                <CourseStructureManager
                  courseId={managingCourseId}
                  onClose={() => setManagingCourseId(null)}
                  onChanged={() => void load()}
                />
              )}

              <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[var(--bg-primary)] text-[var(--text-muted)] uppercase text-[10px]">
                    <tr>
                      <th className="p-3">Curso</th>
                      <th className="p-3">Unid. / Lecc.</th>
                      <th className="p-3">Matriculados</th>
                      <th className="p-3">Estado</th>
                      <th className="p-3">Modalidad</th>
                      <th className="p-3 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--glass-border)]">
                    {data.courses.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-6 text-center text-xs text-[var(--text-muted)]">
                          No tenés cursos asignados como autor o colaborador todavía. Creá un nuevo curso o pedile a un autor/administrador que te agregue como coautor.
                        </td>
                      </tr>
                    ) : (
                      data.courses.map((c) => (
                        <tr key={c.id}>
                          <td className="p-3">
                            <div className="font-bold text-[var(--text-primary)]">
                              {c.title}
                              {c.adminModified && (
                                <span className="ml-2 text-[9px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600">
                                  Editado
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-[var(--text-muted)]">
                              {(c.categories && c.categories.length > 0
                                ? c.categories.map((cat) => cat.name)
                                : [c.category]
                              ).join(' · ')}{' '}
                              · {c.slug}
                              {typeof c.freePreviewCount === 'number' &&
                                c.freePreviewCount > 0 &&
                                c.accessMode !== 'FREE' && (
                                  <span className="ml-2 text-emerald-600 font-bold">
                                    ({c.freePreviewCount} gratuita{c.freePreviewCount > 1 ? 's' : ''})
                                  </span>
                                )}
                            </div>
                            {c.authors && c.authors.length > 0 && (
                              <div className="text-[10px] text-[var(--text-secondary)] mt-0.5">
                                Autores: {c.authors.map((a) => a.name || a.email).join(', ')}
                              </div>
                            )}
                          </td>
                          <td className="p-3 font-mono">
                            {c.unitsCount} / {c.lessonsCount}
                          </td>
                          <td className="p-3 font-bold">{c.enrollmentsCount}</td>
                          <td className="p-3">
                            <select
                              value={c.status}
                              onChange={(e) =>
                                void handleUpdateCourseQuick(c.id, { status: e.target.value })
                              }
                              className="px-2 py-1 rounded border border-[var(--glass-border)] bg-[var(--bg-primary)]"
                            >
                              <option value="DRAFT">DRAFT</option>
                              <option value="PUBLISHED">PUBLISHED</option>
                              <option value="ARCHIVED">ARCHIVED</option>
                            </select>
                          </td>
                          <td className="p-3">
                            <select
                              value={c.accessMode}
                              onChange={(e) =>
                                void handleUpdateCourseQuick(c.id, { accessMode: e.target.value })
                              }
                              className="px-2 py-1 rounded border border-[var(--glass-border)] bg-[var(--bg-primary)]"
                            >
                              <option value="FREE">FREE</option>
                              <option value="ONE_TIME">ONE_TIME</option>
                              <option value="SUBSCRIPTION">SUBSCRIPTION</option>
                              <option value="FREE_OR_SUBSCRIPTION">FREE_OR_SUBSCRIPTION</option>
                            </select>
                          </td>
                          <td className="p-3">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setManagingCourseId(c.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--accent)]/15 text-[var(--accent)] font-bold"
                                title="Gestionar unidades, autores y ordenar lecciones"
                              >
                                <ListOrdered className="h-3.5 w-3.5" />
                                Temario
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditCourse(c)}
                                className="p-1.5 rounded-lg border border-[var(--glass-border)] hover:border-[var(--accent)]"
                                title="Editar curso"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteCourse(c)}
                                className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-500"
                                title="Eliminar curso"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Enrolled Students Tab */}
          {tab === 'students' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-3 items-center">
                <input
                  placeholder="Buscar por nombre o email..."
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-secondary)] text-xs min-w-[240px]"
                />
                <select
                  value={courseFilter}
                  onChange={(e) => setCourseFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-secondary)] text-xs"
                >
                  <option value="ALL">Todos los cursos</option>
                  {data.courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[var(--bg-primary)] text-[var(--text-muted)] uppercase text-[10px]">
                    <tr>
                      <th className="p-3">Estudiante</th>
                      <th className="p-3">Curso</th>
                      <th className="p-3">Acceso</th>
                      <th className="p-3">Progreso</th>
                      <th className="p-3">Tiempo estudio</th>
                      <th className="p-3">Última actividad</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--glass-border)]">
                    {filteredStudents.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-4 text-[var(--text-muted)]">
                          No hay estudiantes matriculados que coincidan con el filtro.
                        </td>
                      </tr>
                    ) : (
                      filteredStudents.map((s) => (
                        <tr key={s.enrollmentId}>
                          <td className="p-3">
                            <div className="font-bold">{s.userName || 'Sin nombre'}</div>
                            <div className="text-[10px] text-[var(--text-muted)]">{s.userEmail}</div>
                          </td>
                          <td className="p-3 font-medium">{s.courseTitle}</td>
                          <td className="p-3">
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--bg-tertiary)] font-bold">
                              {s.accessType}
                            </span>
                          </td>
                          <td className="p-3 min-w-[140px]">
                            <div className="flex items-center gap-2">
                              <div className="flex-1 h-2 bg-[var(--bg-tertiary)] rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-[var(--accent)] rounded-full"
                                  style={{ width: `${s.progressPercent}%` }}
                                />
                              </div>
                              <span className="font-mono text-[11px] font-bold">
                                {s.completedLessons}/{s.totalLessons}
                              </span>
                            </div>
                          </td>
                          <td className="p-3 font-mono">{s.studyTimeMinutes} min</td>
                          <td className="p-3 text-[var(--text-muted)]">
                            {s.lastActivityAt
                              ? new Date(s.lastActivityAt).toLocaleDateString('es-AR')
                              : 'Sin actividad'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Feedback & General Academic Statistics Tab */}
          {tab === 'feedback' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl p-4">
                  <div className="text-[10px] uppercase font-bold text-[var(--text-muted)]">
                    Valoraciones 👍 / 👎
                  </div>
                  <div className="flex items-center gap-3 mt-1 text-lg font-extrabold">
                    <span className="text-emerald-600 inline-flex items-center gap-1">
                      <ThumbsUp className="h-4 w-4" /> {data.academicStats.totalLikes}
                    </span>
                    <span className="text-rose-500 inline-flex items-center gap-1">
                      <ThumbsDown className="h-4 w-4" /> {data.academicStats.totalDislikes}
                    </span>
                  </div>
                </div>
                <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl p-4">
                  <div className="text-[10px] uppercase font-bold text-[var(--text-muted)]">
                    Claridad global
                  </div>
                  <div className="text-2xl font-extrabold text-emerald-600 mt-1">
                    {data.academicStats.clarityPercent !== null
                      ? `${data.academicStats.clarityPercent}%`
                      : '—'}
                  </div>
                </div>
                <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl p-4">
                  <div className="text-[10px] uppercase font-bold text-[var(--text-muted)]">
                    Intentos de ejercicios
                  </div>
                  <div className="text-2xl font-extrabold mt-1">
                    {data.academicStats.totalExerciseAttempts}
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)]">
                    Acierto:{' '}
                    {data.academicStats.exerciseAccuracyPercent !== null
                      ? `${data.academicStats.exerciseAccuracyPercent}%`
                      : '—'}
                  </div>
                </div>
                <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl p-4">
                  <div className="text-[10px] uppercase font-bold text-[var(--text-muted)]">
                    Resolución autónoma
                  </div>
                  <div className="text-2xl font-extrabold text-[var(--accent)] mt-1">
                    {data.academicStats.independentSolvePercent !== null
                      ? `${data.academicStats.independentSolvePercent}%`
                      : '—'}
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <select
                  value={courseFilter}
                  onChange={(e) => setCourseFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-secondary)] text-xs"
                >
                  <option value="ALL">Todos los cursos</option>
                  {data.courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[var(--bg-primary)] text-[var(--text-muted)] uppercase text-[10px]">
                    <tr>
                      <th className="p-3">Curso / Unidad</th>
                      <th className="p-3">Lección</th>
                      <th className="p-3">👍</th>
                      <th className="p-3">👎</th>
                      <th className="p-3">% Claridad</th>
                      <th className="p-3">Completadas</th>
                      <th className="p-3">Tiempo prom.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--glass-border)]">
                    {filteredFeedback.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-4 text-[var(--text-muted)]">
                          Aún no se registró feedback o actividad en las lecciones.
                        </td>
                      </tr>
                    ) : (
                      filteredFeedback.map((row) => (
                        <tr key={row.lessonId}>
                          <td className="p-3">
                            <div className="font-bold">{row.courseTitle}</div>
                            <div className="text-[10px] text-[var(--text-muted)]">{row.unitTitle}</div>
                          </td>
                          <td className="p-3 font-medium">{row.lessonTitle}</td>
                          <td className="p-3 text-emerald-600 font-bold">{row.likes}</td>
                          <td className="p-3 text-rose-500 font-bold">{row.dislikes}</td>
                          <td className="p-3 font-mono font-bold">
                            {row.clarityPercent !== null ? `${row.clarityPercent}%` : '—'}
                          </td>
                          <td className="p-3 font-mono">{row.completions}</td>
                          <td className="p-3 font-mono">{row.avgStudyMinutes} min</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Commercial Tab (ADMIN only) */}
          {tab === 'commercial' && role === 'ADMIN' && (
            <div className="space-y-6">
              <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl p-5 space-y-4">
                <h2 className="text-sm font-extrabold">Planes de suscripción (ARS) y cuotas de IA</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {data.plans.map((plan) => (
                    <div
                      key={plan.id}
                      className="p-4 rounded-xl bg-[var(--bg-primary)] border border-[var(--glass-border)] space-y-3 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold text-sm">{plan.name}</span>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                            plan.isActive
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {plan.isActive ? 'ACTIVO' : 'PAUSADO'}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="block text-[10px] font-bold text-[var(--text-muted)]">
                            Precio (ARS)
                          </label>
                          <input
                            type="number"
                            min={0}
                            step={100}
                            value={Math.round(plan.priceCents / 100)}
                            onChange={(e) => {
                              const nextCents = Math.max(0, Math.round((Number(e.target.value) || 0) * 100));
                              setData((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      plans: prev.plans.map((p) =>
                                        p.id === plan.id ? { ...p, priceCents: nextCents } : p
                                      ),
                                    }
                                  : prev
                              );
                            }}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--glass-border)] bg-[var(--bg-secondary)] font-mono font-bold text-sm"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="block text-[10px] font-bold text-[var(--text-muted)]">
                            Tokens IA / día
                          </label>
                          <input
                            type="number"
                            min={1000}
                            step={1000}
                            value={plan.dailyAiTokenLimit}
                            onChange={(e) => {
                              const nextTokens = Math.max(1000, Number(e.target.value) || 1000);
                              setData((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      plans: prev.plans.map((p) =>
                                        p.id === plan.id ? { ...p, dailyAiTokenLimit: nextTokens } : p
                                      ),
                                    }
                                  : prev
                              );
                            }}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--glass-border)] bg-[var(--bg-secondary)] font-mono font-bold text-sm"
                          />
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          disabled={savingPlanId === plan.id}
                          onClick={() => void handleUpdatePlan(plan)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-white text-[11px] font-bold"
                        >
                          <Save className="h-3.5 w-3.5" />
                          {savingPlanId === plan.id ? 'Guardando...' : 'Guardar cambios'}
                        </button>
                        <button
                          type="button"
                          disabled={savingPlanId === plan.id}
                          onClick={() => void handleUpdatePlan({ ...plan, isActive: !plan.isActive })}
                          className="px-3 py-1.5 rounded-lg border border-[var(--glass-border)] bg-[var(--bg-secondary)] text-[11px] font-bold hover:border-[var(--accent)] disabled:opacity-50"
                        >
                          {plan.isActive ? 'Pausar plan' : 'Activar plan'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl p-5 space-y-4">
                <h2 className="text-sm font-extrabold">Cupones de descuento</h2>
                <form onSubmit={handleCreateCoupon} className="grid grid-cols-1 md:grid-cols-6 gap-2.5 items-end">
                  <div className="space-y-1">
                    <label className="block text-[10px] font-bold text-[var(--text-muted)]">
                      Código
                    </label>
                    <input
                      required
                      minLength={3}
                      placeholder="CODIGO2026"
                      value={newCouponCode}
                      onChange={(e) => setNewCouponCode(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-xs font-mono uppercase"
                    />
                  </div>
                  <div className="md:col-span-2 space-y-1">
                    <label className="block text-[10px] font-bold text-[var(--text-muted)]">
                      Descripción (opcional)
                    </label>
                    <input
                      placeholder="Ej. Promo ingreso 2027"
                      value={newCouponDescription}
                      onChange={(e) => setNewCouponDescription(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[10px] font-bold text-[var(--text-muted)]">
                      Aplica a
                    </label>
                    <select
                      value={newCouponScope}
                      onChange={(e) => {
                        const val = e.target.value as
                          | 'ALL'
                          | 'COURSE'
                          | 'SUBSCRIPTION_MONTHLY'
                          | 'SUBSCRIPTION_ANNUAL';
                        setNewCouponScope(val);
                        if (val !== 'COURSE') setNewCouponCourseId('');
                      }}
                      className="w-full px-2.5 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-xs font-bold"
                    >
                      <option value="ALL">Todo</option>
                      <option value="COURSE">Compra de curso</option>
                      <option value="SUBSCRIPTION_MONTHLY">Suscripción mensual</option>
                      <option value="SUBSCRIPTION_ANNUAL">Suscripción anual</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[10px] font-bold text-[var(--text-muted)]">
                      Descuento (%)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      required
                      value={newCouponPct}
                      onChange={(e) => setNewCouponPct(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-xs font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[10px] font-bold text-[var(--text-muted)]">
                      Límite de usos
                    </label>
                    <input
                      type="number"
                      min={1}
                      placeholder="Ilimitado"
                      value={newCouponMaxUses}
                      onChange={(e) => setNewCouponMaxUses(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-xs font-mono"
                    />
                  </div>
                  {newCouponScope === 'COURSE' && (
                    <div className="md:col-span-4 space-y-1">
                      <label className="block text-[10px] font-bold text-[var(--text-muted)]">
                        Curso específico (opcional)
                      </label>
                      <select
                        value={newCouponCourseId}
                        onChange={(e) => setNewCouponCourseId(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-xs"
                      >
                        <option value="">Todos los cursos</option>
                        {data.courses.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <button
                    type="submit"
                    className={`${
                      newCouponScope === 'COURSE' ? 'md:col-span-2' : 'md:col-span-6 md:justify-self-end'
                    } px-5 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-bold`}
                  >
                    Crear cupón
                  </button>
                </form>

                <div className="rounded-xl border border-[var(--glass-border)] overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[var(--bg-primary)] text-[var(--text-muted)] uppercase text-[10px]">
                      <tr>
                        <th className="p-3">Código / Descripción</th>
                        <th className="p-3">Alcance</th>
                        <th className="p-3">Descuento</th>
                        <th className="p-3">Usos / Disponibles</th>
                        <th className="p-3">Estado</th>
                        <th className="p-3 text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--glass-border)]">
                      {data.coupons.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="p-4 text-[var(--text-muted)]">
                            No hay cupones creados todavía.
                          </td>
                        </tr>
                      ) : (
                        data.coupons.map((cp) => {
                          const isEditing = editingCouponId === cp.id;
                          const remaining =
                            cp.maxRedemptions !== null
                              ? Math.max(0, cp.maxRedemptions - cp.redemptionsCount)
                              : null;
                          const scopeLabel =
                            cp.scope === 'SUBSCRIPTION_MONTHLY'
                              ? 'Suscripción mensual'
                              : cp.scope === 'SUBSCRIPTION_ANNUAL'
                                ? 'Suscripción anual'
                                : cp.scope === 'COURSE'
                                  ? cp.applicableCourseId
                                    ? data.courses.find((c) => c.id === cp.applicableCourseId)
                                        ?.title || 'Curso específico'
                                    : 'Todos los cursos'
                                  : 'Todo';

                          if (isEditing) {
                            return (
                              <tr key={cp.id} className="bg-[var(--accent)]/5">
                                <td className="p-2.5 space-y-1.5">
                                  <input
                                    value={editCouponCode}
                                    onChange={(e) => setEditCouponCode(e.target.value)}
                                    className="w-full px-2 py-1 rounded-lg border border-[var(--accent)]/40 bg-[var(--bg-primary)] text-xs font-mono uppercase"
                                  />
                                  <input
                                    placeholder="Descripción"
                                    value={editCouponDescription}
                                    onChange={(e) => setEditCouponDescription(e.target.value)}
                                    className="w-full px-2 py-1 rounded-lg border border-[var(--glass-border)] bg-[var(--bg-primary)] text-[11px]"
                                  />
                                </td>
                                <td className="p-2.5 space-y-1.5">
                                  <select
                                    value={editCouponScope}
                                    onChange={(e) => {
                                      const val = e.target.value as
                                        | 'ALL'
                                        | 'COURSE'
                                        | 'SUBSCRIPTION_MONTHLY'
                                        | 'SUBSCRIPTION_ANNUAL';
                                      setEditCouponScope(val);
                                      if (val !== 'COURSE') setEditCouponCourseId('');
                                    }}
                                    className="w-full px-2 py-1 rounded-lg border border-[var(--accent)]/40 bg-[var(--bg-primary)] text-[11px] font-bold"
                                  >
                                    <option value="ALL">Todo</option>
                                    <option value="COURSE">Compra de curso</option>
                                    <option value="SUBSCRIPTION_MONTHLY">Suscripción mensual</option>
                                    <option value="SUBSCRIPTION_ANNUAL">Suscripción anual</option>
                                  </select>
                                  {editCouponScope === 'COURSE' && (
                                    <select
                                      value={editCouponCourseId}
                                      onChange={(e) => setEditCouponCourseId(e.target.value)}
                                      className="w-full px-2 py-1 rounded-lg border border-[var(--glass-border)] bg-[var(--bg-primary)] text-[11px]"
                                    >
                                      <option value="">Todos los cursos</option>
                                      {data.courses.map((c) => (
                                        <option key={c.id} value={c.id}>
                                          {c.title}
                                        </option>
                                      ))}
                                    </select>
                                  )}
                                </td>
                                <td className="p-2.5">
                                  <div className="flex items-center gap-1">
                                    <input
                                      type="number"
                                      min={1}
                                      max={cp.discountType === 'PERCENTAGE' ? 100 : undefined}
                                      value={editCouponValue}
                                      onChange={(e) => setEditCouponValue(Number(e.target.value))}
                                      className="w-20 px-2 py-1 rounded-lg border border-[var(--accent)]/40 bg-[var(--bg-primary)] text-xs font-mono"
                                    />
                                    <span className="text-[11px] font-bold">
                                      {cp.discountType === 'PERCENTAGE' ? '%' : 'ARS'}
                                    </span>
                                  </div>
                                </td>
                                <td className="p-2.5">
                                  <input
                                    type="number"
                                    min={1}
                                    placeholder="Ilimitado"
                                    value={editCouponMaxUses}
                                    onChange={(e) => setEditCouponMaxUses(e.target.value)}
                                    className="w-24 px-2 py-1 rounded-lg border border-[var(--accent)]/40 bg-[var(--bg-primary)] text-xs font-mono"
                                  />
                                  <div className="text-[10px] text-[var(--text-muted)] mt-0.5">
                                    Usados: {cp.redemptionsCount}
                                  </div>
                                </td>
                                <td className="p-2.5">
                                  <label className="inline-flex items-center gap-1.5 text-[11px] font-bold cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={editCouponActive}
                                      onChange={(e) => setEditCouponActive(e.target.checked)}
                                      className="accent-[var(--accent)]"
                                    />
                                    {editCouponActive ? 'Activo' : 'Pausado'}
                                  </label>
                                </td>
                                <td className="p-2.5 text-right">
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => void handleSaveCoupon(cp.id)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--accent)] text-white text-[11px] font-bold"
                                    >
                                      <Save className="h-3 w-3" />
                                      Guardar
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingCouponId(null)}
                                      className="px-2.5 py-1 rounded-lg border border-[var(--glass-border)] text-[11px] font-bold text-[var(--text-muted)]"
                                    >
                                      Cancelar
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          }

                          return (
                            <tr key={cp.id}>
                              <td className="p-3">
                                <div className="font-mono font-extrabold text-[var(--text-primary)]">
                                  {cp.code}
                                </div>
                                {cp.description && (
                                  <div className="text-[10px] text-[var(--text-muted)]">
                                    {cp.description}
                                  </div>
                                )}
                              </td>
                              <td className="p-3">
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--bg-tertiary)] text-[var(--text-secondary)]">
                                  {scopeLabel}
                                </span>
                              </td>
                              <td className="p-3 font-mono font-bold">
                                {cp.discountValue}
                                {cp.discountType === 'PERCENTAGE' ? '%' : ' ARS'}
                              </td>
                              <td className="p-3 font-mono">
                                <span>
                                  {cp.redemptionsCount} / {cp.maxRedemptions ?? '∞'}
                                </span>
                                {remaining !== null && (
                                  <span
                                    className={`ml-2 text-[10px] font-bold ${
                                      remaining === 0
                                        ? 'text-rose-500'
                                        : 'text-emerald-600 dark:text-emerald-400'
                                    }`}
                                  >
                                    ({remaining} disp.)
                                  </span>
                                )}
                              </td>
                              <td className="p-3">
                                <button
                                  type="button"
                                  onClick={() => void handleToggleCouponActive(cp)}
                                  className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                                    cp.isActive
                                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                      : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                  }`}
                                >
                                  {cp.isActive ? 'ACTIVO' : 'PAUSADO'}
                                </button>
                              </td>
                              <td className="p-3 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => startEditCoupon(cp)}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[var(--glass-border)] hover:border-[var(--accent)] text-[11px] font-bold"
                                    title="Editar cupón"
                                  >
                                    <Edit3 className="h-3 w-3" />
                                    Editar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteCoupon(cp)}
                                    className="p-1.5 rounded-lg border border-rose-500/20 text-rose-500 hover:bg-rose-500/10"
                                    title="Eliminar cupón"
                                    aria-label={`Eliminar cupón ${cp.code}`}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl overflow-x-auto">
                <div className="px-5 py-4 border-b border-[var(--glass-border)]">
                  <h2 className="text-sm font-extrabold">Suscripciones</h2>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Fecha de inicio, finalización/vencimiento y uso de cupones de descuento.
                  </p>
                </div>
                <table className="w-full text-left text-xs">
                  <thead className="bg-[var(--bg-primary)] text-[var(--text-muted)] uppercase text-[10px]">
                    <tr>
                      <th className="p-3">Usuario</th>
                      <th className="p-3">Plan</th>
                      <th className="p-3">Estado</th>
                      <th className="p-3">Inicio</th>
                      <th className="p-3">Finalización</th>
                      <th className="p-3">Cupón</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--glass-border)]">
                    {!data.subscriptions || data.subscriptions.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-4 text-[var(--text-muted)]">
                          Sin suscripciones registradas todavía.
                        </td>
                      </tr>
                    ) : (
                      data.subscriptions.map((sub) => {
                        const statusClass =
                          sub.status === 'AUTHORIZED'
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : sub.status === 'PENDING'
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              : 'bg-rose-500/15 text-rose-700 dark:text-rose-300';
                        return (
                          <tr key={sub.id}>
                            <td className="p-3">
                              <div className="font-bold text-[var(--text-primary)]">
                                {sub.userName || 'Sin nombre'}
                              </div>
                              <div className="text-[10px] text-[var(--text-muted)]">
                                {sub.userEmail}
                              </div>
                            </td>
                            <td className="p-3">
                              <div className="font-semibold">{sub.planName}</div>
                              <div className="text-[10px] text-[var(--text-muted)]">
                                {sub.billingInterval === 'ANNUAL' ? 'Anual' : 'Mensual'}
                              </div>
                            </td>
                            <td className="p-3">
                              <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${statusClass}`}>
                                {sub.status}
                              </span>
                            </td>
                            <td className="p-3 whitespace-nowrap">
                              {sub.currentPeriodStart
                                ? new Date(sub.currentPeriodStart).toLocaleDateString('es-AR')
                                : '—'}
                            </td>
                            <td className="p-3 whitespace-nowrap">
                              <div>
                                {sub.currentPeriodEnd
                                  ? new Date(sub.currentPeriodEnd).toLocaleDateString('es-AR')
                                  : '—'}
                              </div>
                              {sub.cancelledAt && (
                                <div className="text-[10px] text-rose-500">
                                  Cancelada: {new Date(sub.cancelledAt).toLocaleDateString('es-AR')}
                                </div>
                              )}
                            </td>
                            <td className="p-3">
                              {sub.couponCode ? (
                                <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-[var(--accent)]/15 text-[var(--accent)] font-mono font-bold">
                                  <Tag className="h-3 w-3" />
                                  Sí · {sub.couponCode}
                                </span>
                              ) : (
                                <span className="text-[11px] text-[var(--text-muted)]">No</span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl overflow-x-auto">
                <div className="px-5 py-4 border-b border-[var(--glass-border)]">
                  <h2 className="text-sm font-extrabold">Historial de pagos y reembolsos</h2>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Detalle de cupones aplicados y opción para emitir reembolsos totales o parciales en Mercado Pago.
                  </p>
                </div>
                <table className="w-full text-left text-xs">
                  <thead className="bg-[var(--bg-primary)] text-[var(--text-muted)] uppercase text-[10px]">
                    <tr>
                      <th className="p-3">Fecha</th>
                      <th className="p-3">Usuario</th>
                      <th className="p-3">Concepto</th>
                      <th className="p-3">Cupón</th>
                      <th className="p-3">Importe</th>
                      <th className="p-3">Estado</th>
                      <th className="p-3 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--glass-border)]">
                    {data.payments.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-4 text-[var(--text-muted)]">
                          Sin transacciones registradas todavía.
                        </td>
                      </tr>
                    ) : (
                      data.payments.map((p) => {
                        const refundedCents = p.refundedCents ?? 0;
                        const remainingCents =
                          p.remainingCents ??
                          (p.status === 'REFUNDED' ? 0 : Math.max(0, p.amountCents - refundedCents));
                        const isRefundingOpen = refundTargetPaymentId === p.id;
                        const isBusy = refundingPaymentId === p.id;
                        const statusClass =
                          p.status === 'APPROVED'
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : p.status === 'REFUNDED'
                              ? 'bg-slate-500/15 text-slate-700 dark:text-slate-300'
                              : p.status === 'REJECTED' || p.status === 'CANCELLED'
                                ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                : 'bg-amber-500/15 text-amber-700 dark:text-amber-300';

                        return (
                          <React.Fragment key={p.id}>
                            <tr>
                              <td className="p-3 whitespace-nowrap">
                                {new Date(p.createdAt).toLocaleDateString('es-AR')}
                              </td>
                              <td className="p-3">{p.user.email}</td>
                              <td className="p-3">
                                <div className="font-semibold">
                                  {p.course?.title ||
                                    (p.subscriptionPlan
                                      ? `${p.subscriptionPlan.name} (${
                                          p.subscriptionPlan.billingInterval === 'ANNUAL'
                                            ? 'Cuota anual'
                                            : 'Cuota mensual'
                                        })`
                                      : 'Suscripción')}
                                </div>
                                {p.mpPaymentId && (
                                  <div className="text-[10px] font-mono text-[var(--text-muted)]">
                                    MP #{p.mpPaymentId}
                                  </div>
                                )}
                              </td>
                              <td className="p-3">
                                {p.coupon ? (
                                  <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-[var(--accent)]/15 text-[var(--accent)] font-mono font-bold">
                                    <Tag className="h-3 w-3" />
                                    Sí · {p.coupon.code}
                                  </span>
                                ) : (
                                  <span className="text-[11px] text-[var(--text-muted)]">No</span>
                                )}
                              </td>
                              <td className="p-3 font-mono whitespace-nowrap">
                                <div>{formatARS(p.amountCents)}</div>
                                {refundedCents > 0 && (
                                  <div className="text-[10px] text-amber-600 dark:text-amber-400 font-bold">
                                    Reembolsado: {formatARS(refundedCents)}
                                  </div>
                                )}
                              </td>
                              <td className="p-3">
                                <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${statusClass}`}>
                                  {p.status}
                                </span>
                                {p.status === 'APPROVED' &&
                                  p.statusDetail === 'partially_refunded' && (
                                    <span className="ml-1.5 text-[9px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold">
                                      PARCIAL
                                    </span>
                                  )}
                              </td>
                              <td className="p-3 text-right">
                                {p.canRefund ? (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      isRefundingOpen
                                        ? setRefundTargetPaymentId(null)
                                        : openRefundPanel(p)
                                    }
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-[11px] font-bold disabled:opacity-50"
                                  >
                                    <RotateCcw className="h-3 w-3" />
                                    {isRefundingOpen ? 'Cerrar' : 'Reembolsar'}
                                  </button>
                                ) : (
                                  <span className="text-[10px] text-[var(--text-muted)]">—</span>
                                )}
                              </td>
                            </tr>
                            {isRefundingOpen && (
                              <tr className="bg-amber-500/5">
                                <td colSpan={7} className="p-4">
                                  <div className="flex flex-wrap items-end gap-4">
                                    <div className="space-y-1.5">
                                      <div className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
                                        Tipo de reembolso
                                      </div>
                                      <div className="flex items-center gap-2">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setRefundMode('FULL');
                                            setRefundAmountARS((remainingCents / 100).toFixed(2));
                                          }}
                                          className={`px-3 py-1.5 rounded-lg border text-[11px] font-bold ${
                                            refundMode === 'FULL'
                                              ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                                              : 'border-[var(--glass-border)] bg-[var(--bg-primary)] text-[var(--text-secondary)]'
                                          }`}
                                        >
                                          Total ({formatARS(remainingCents)})
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setRefundMode('PARTIAL')}
                                          className={`px-3 py-1.5 rounded-lg border text-[11px] font-bold ${
                                            refundMode === 'PARTIAL'
                                              ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                                              : 'border-[var(--glass-border)] bg-[var(--bg-primary)] text-[var(--text-secondary)]'
                                          }`}
                                        >
                                          Parcial
                                        </button>
                                      </div>
                                    </div>
                                    {refundMode === 'PARTIAL' && (
                                      <div className="space-y-1">
                                        <label className="block text-[10px] font-bold text-[var(--text-muted)]">
                                          Monto a reembolsar (ARS, máx. {(remainingCents / 100).toFixed(2)})
                                        </label>
                                        <input
                                          type="number"
                                          min={1}
                                          max={remainingCents / 100}
                                          step="0.01"
                                          value={refundAmountARS}
                                          onChange={(e) => setRefundAmountARS(e.target.value)}
                                          className="w-40 px-3 py-1.5 rounded-lg border border-[var(--glass-border)] bg-[var(--bg-primary)] text-xs font-mono"
                                        />
                                      </div>
                                    )}
                                    <div className="flex-1 min-w-[180px] space-y-1">
                                      <label className="block text-[10px] font-bold text-[var(--text-muted)]">
                                        Motivo (opcional)
                                      </label>
                                      <input
                                        type="text"
                                        maxLength={200}
                                        placeholder="Ej. Solicitud del estudiante"
                                        value={refundReason}
                                        onChange={(e) => setRefundReason(e.target.value)}
                                        className="w-full px-3 py-1.5 rounded-lg border border-[var(--glass-border)] bg-[var(--bg-primary)] text-xs"
                                      />
                                    </div>
                                    <div className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => void handleSubmitRefund(p)}
                                        className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-bold"
                                      >
                                        {isBusy ? (
                                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                        ) : (
                                          <RotateCcw className="h-3.5 w-3.5" />
                                        )}
                                        {isBusy ? 'Procesando...' : 'Confirmar reembolso'}
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => setRefundTargetPaymentId(null)}
                                        className="px-3 py-1.5 rounded-lg border border-[var(--glass-border)] text-xs font-bold text-[var(--text-muted)]"
                                      >
                                        Cancelar
                                      </button>
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Users Tab (ADMIN only) */}
          {tab === 'users' && role === 'ADMIN' && (
            <div className="space-y-6">
              <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl p-5 space-y-4">
                <div>
                  <h2 className="text-sm font-extrabold">
                    Crear usuario con perfil (ADMIN / TEACHER / STUDENT)
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    La cuenta se crea verificada y activa con el rol seleccionado.
                  </p>
                </div>
                <form
                  onSubmit={handleCreateUser}
                  className="grid grid-cols-1 md:grid-cols-6 gap-3 items-end"
                >
                  <input
                    required
                    placeholder="Nombre"
                    value={newUserFirstName}
                    onChange={(e) => setNewUserFirstName(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-xs"
                  />
                  <input
                    placeholder="Apellido"
                    value={newUserLastName}
                    onChange={(e) => setNewUserLastName(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-xs"
                  />
                  <input
                    required
                    type="email"
                    placeholder="correo@ejemplo.com"
                    value={newUserEmail}
                    onChange={(e) => setNewUserEmail(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-xs"
                  />
                  <PasswordInput
                    required
                    minLength={8}
                    autoComplete="new-password"
                    placeholder="Clave (mín. 8, letras+núm)"
                    value={newUserPassword}
                    onChange={(e) => setNewUserPassword(e.target.value)}
                    className="w-full py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-xs"
                  />
                  <select
                    value={newUserRole}
                    onChange={(e) =>
                      setNewUserRole(e.target.value as 'ADMIN' | 'TEACHER' | 'STUDENT')
                    }
                    className="px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-xs font-bold"
                  >
                    <option value="ADMIN">ADMIN (Administrador)</option>
                    <option value="TEACHER">TEACHER (Docente/Editor)</option>
                    <option value="STUDENT">STUDENT (Estudiante)</option>
                  </select>
                  <button
                    type="submit"
                    disabled={creatingUser}
                    className="px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-60 text-white text-xs font-bold"
                  >
                    {creatingUser ? 'Creando...' : 'Crear usuario'}
                  </button>
                </form>
              </div>

              {lastGeneratedActionLink && (
                <div className="p-4 rounded-2xl border border-[var(--accent)]/40 bg-[var(--accent)]/5 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="font-bold text-[var(--text-primary)]">
                      {lastGeneratedActionLink.label}
                    </div>
                    <div className="font-mono text-[11px] text-[var(--text-secondary)] break-all">
                      {lastGeneratedActionLink.url}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(lastGeneratedActionLink.url);
                        setNotice('Enlace copiado al portapapeles.');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--accent)] text-white font-bold"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Copiar enlace
                    </button>
                    <button
                      type="button"
                      onClick={() => setLastGeneratedActionLink(null)}
                      className="p-1.5 rounded-lg border border-[var(--glass-border)] text-[var(--text-muted)]"
                      aria-label="Cerrar enlace generado"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}

              <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[var(--bg-primary)] text-[var(--text-muted)] uppercase text-[10px]">
                    <tr>
                      <th className="p-3">Nombre</th>
                      <th className="p-3">Email</th>
                      <th className="p-3">Rol</th>
                      <th className="p-3">Estado</th>
                      <th className="p-3 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--glass-border)]">
                    {data.users.map((u) => {
                      const busy = userActionLoadingId?.startsWith(`${u.id}:`) ?? false;
                      return (
                        <tr key={u.id}>
                          <td className="p-3 font-bold">
                            {u.firstName} {u.lastName}
                          </td>
                          <td className="p-3">{u.email}</td>
                          <td className="p-3">
                            <select
                              value={u.role}
                              onChange={(e) => void handleUpdateUser(u.id, { role: e.target.value })}
                              className="px-2 py-1 rounded border border-[var(--glass-border)] bg-[var(--bg-primary)]"
                            >
                              <option value="STUDENT">STUDENT</option>
                              <option value="TEACHER">TEACHER</option>
                              <option value="ADMIN">ADMIN</option>
                            </select>
                          </td>
                          <td className="p-3">
                            <select
                              value={u.status}
                              onChange={(e) => void handleUpdateUser(u.id, { status: e.target.value })}
                              className="px-2 py-1 rounded border border-[var(--glass-border)] bg-[var(--bg-primary)]"
                            >
                              <option value="ACTIVE">ACTIVE</option>
                              <option value="PENDING_VERIFICATION">PENDING_VERIFICATION</option>
                              <option value="SUSPENDED">SUSPENDED</option>
                            </select>
                          </td>
                          <td className="p-3">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleUserEmailAction(u, 'SEND_VERIFICATION')}
                                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold disabled:opacity-50"
                                title="Reenviar enlace para verificar cuenta"
                              >
                                <Mail className="h-3 w-3" />
                                Verificar
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleUserEmailAction(u, 'SEND_PASSWORD_RESET')}
                                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-[11px] font-bold disabled:opacity-50"
                                title="Enviar enlace para cambiar / blanquear contraseña"
                              >
                                <KeyRound className="h-3 w-3" />
                                Blanquear
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleDeleteUser(u)}
                                className="p-1.5 rounded-lg border border-rose-500/20 text-rose-500 hover:bg-rose-500/10 disabled:opacity-50"
                                title="Eliminar usuario"
                                aria-label={`Eliminar a ${u.email}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* AI Config & Pedagogy Analytics Tab */}
          {tab === 'ai' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl p-6 space-y-3">
                <h2 className="text-sm font-extrabold">
                  Métricas de autonomía vs delegación (Anti-Topaze)
                </h2>
                <ul className="space-y-2 text-xs text-[var(--text-secondary)]">
                  <li>
                    Interacciones registradas: <strong>{data.metrics.autonomyLogsCount}</strong>
                  </li>
                  <li>
                    Intentos de delegación detectados:{' '}
                    <strong>{data.metrics.totalDelegations}</strong>
                  </li>
                  <li>
                    Mensajes procesados: <strong>{data.metrics.totalMessages}</strong>
                  </li>
                  <li>
                    Tokens acumulados:{' '}
                    <strong>{data.metrics.totalTokens.toLocaleString('es-AR')}</strong>
                  </li>
                </ul>
              </div>

              {role === 'ADMIN' && data.tutorConfig && (
                <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl p-6 space-y-4">
                  <h2 className="text-sm font-extrabold">Configuración del Tutor IA</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="space-y-1 sm:col-span-2">
                      <label className="block font-bold text-[var(--text-secondary)]">
                        Modelo de IA (Gemini)
                      </label>
                      <input
                        type="text"
                        list="gemini-model-options"
                        value={data.tutorConfig.model}
                        onChange={(e) =>
                          setData((prev) =>
                            prev && prev.tutorConfig
                              ? {
                                  ...prev,
                                  tutorConfig: { ...prev.tutorConfig, model: e.target.value },
                                }
                              : prev
                          )
                        }
                        className="w-full px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] font-mono"
                      />
                      <datalist id="gemini-model-options">
                        <option value="gemini-3.5-flash-lite" />
                        <option value="gemini-2.5-pro" />
                        <option value="gemini-2.5-flash" />
                      </datalist>
                    </div>
                    <div className="space-y-1">
                      <label className="block font-bold text-[var(--text-secondary)]">
                        Nivel de asistencia (1-3)
                      </label>
                      <select
                        value={data.tutorConfig.assistanceLevel}
                        onChange={(e) =>
                          setData((prev) =>
                            prev && prev.tutorConfig
                              ? {
                                  ...prev,
                                  tutorConfig: {
                                    ...prev.tutorConfig,
                                    assistanceLevel: Number(e.target.value),
                                  },
                                }
                              : prev
                          )
                        }
                        className="w-full px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] font-bold"
                      >
                        <option value={1}>1 - Pistas mínimas</option>
                        <option value={2}>2 - Socrático equilibrado</option>
                        <option value={3}>3 - Guiado paso a paso</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="block font-bold text-[var(--text-secondary)]">
                        Límite diario gratuito (tokens)
                      </label>
                      <input
                        type="number"
                        min={1000}
                        max={5000000}
                        value={data.tutorConfig.defaultDailyTokenLimit}
                        onChange={(e) =>
                          setData((prev) =>
                            prev && prev.tutorConfig
                              ? {
                                  ...prev,
                                  tutorConfig: {
                                    ...prev.tutorConfig,
                                    defaultDailyTokenLimit: Number(e.target.value) || 15000,
                                  },
                                }
                              : prev
                          )
                        }
                        className="w-full px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] font-mono"
                      />
                    </div>
                    <label className="flex items-center gap-2 sm:col-span-2 font-bold text-[var(--text-secondary)] cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={data.tutorConfig.antiTopazeEnabled}
                        onChange={(e) =>
                          setData((prev) =>
                            prev && prev.tutorConfig
                              ? {
                                  ...prev,
                                  tutorConfig: {
                                    ...prev.tutorConfig,
                                    antiTopazeEnabled: e.target.checked,
                                  },
                                }
                              : prev
                          )
                        }
                        className="accent-[var(--accent)]"
                      />
                      <span>Activar protección pedagógica Anti-Topaze</span>
                    </label>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleSaveTutorConfig(data.tutorConfig!)}
                    className="px-4 py-2 rounded-xl bg-[var(--accent)] text-white text-xs font-bold"
                  >
                    Guardar configuración
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
