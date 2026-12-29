'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Save, Trash2, CheckCircle2, AlertCircle } from 'lucide-react';
import { PasswordInput } from '@/components/ui/PasswordInput';

interface ProfileClientProps {
  initialUser: {
    firstName: string;
    lastName: string;
    email: string;
    role: string;
  };
}

export function ProfileClient({ initialUser }: ProfileClientProps) {
  const router = useRouter();
  const [firstName, setFirstName] = React.useState(initialUser.firstName);
  const [lastName, setLastName] = React.useState(initialUser.lastName);
  const [currentPassword, setCurrentPassword] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/auth/account', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firstName,
          lastName,
          ...(newPassword ? { currentPassword, newPassword } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error || 'No se pudo actualizar.' });
      } else {
        setCurrentPassword('');
        setNewPassword('');
        setFeedback({ type: 'ok', text: 'Perfil actualizado correctamente.' });
        router.refresh();
      }
    } catch {
      setFeedback({ type: 'err', text: 'Error de conexión.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    const confirmed = window.confirm(
      '¿Seguro que deseás eliminar tu cuenta? Tus datos personales y conversaciones serán anonimizados permanentemente.'
    );
    if (!confirmed) return;
    setDeleting(true);
    try {
      const res = await fetch('/api/auth/account', { method: 'DELETE' });
      if (res.ok) {
        router.push('/');
        router.refresh();
      } else {
        const data = await res.json();
        setFeedback({ type: 'err', text: data.error || 'No se pudo eliminar la cuenta.' });
      }
    } catch {
      setFeedback({ type: 'err', text: 'Error de conexión.' });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`flex items-center gap-2 p-3.5 rounded-xl text-xs border ${
            feedback.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <form
        onSubmit={handleSave}
        className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl p-6 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1">Nombre</label>
            <input
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              required
              className="w-full px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1">Apellido</label>
            <input
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1">Email</label>
          <input
            value={initialUser.email}
            disabled
            className="w-full px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-tertiary)] text-sm text-[var(--text-muted)]"
          />
        </div>

        <hr className="border-[var(--glass-border)]" />
        <p className="text-xs font-bold text-[var(--text-primary)]">Cambiar contraseña (opcional)</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <PasswordInput
            placeholder="Contraseña actual"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="w-full py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-sm"
          />
          <PasswordInput
            placeholder="Nueva contraseña (mín. 8 caracteres)"
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--accent)] text-white text-xs font-bold"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Guardar cambios
        </button>
      </form>

      <div className="bg-rose-500/5 border border-rose-500/20 rounded-2xl p-6 space-y-3">
        <h2 className="text-sm font-bold text-rose-700 dark:text-rose-300">
          Eliminar cuenta (Derecho de supresión — Ley 25.326)
        </h2>
        <p className="text-xs text-[var(--text-secondary)]">
          Esta acción anonimiza tus datos personales y elimina tu historial de conversaciones del tutor IA. No puede deshacerse.
        </p>
        <button
          type="button"
          onClick={handleDelete}
          disabled={deleting}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
        >
          {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
          Eliminar mi cuenta
        </button>
      </div>
    </div>
  );
}
