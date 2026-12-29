'use client';

import * as React from 'react';
import {
  Megaphone,
  Edit3,
  Trash2,
  Plus,
  Save,
  X,
  CalendarClock,
  Eye,
  Power,
  Search,
} from 'lucide-react';
import { AnnouncementBar } from '@/components/AnnouncementBar';
import type { AnnouncementVariant } from '@/lib/announcements';

export interface AdminAnnouncementItem {
  id: string;
  message: string;
  badgeText: string;
  couponCode: string | null;
  ctaLabel: string | null;
  ctaUrl: string | null;
  variant: string;
  isActive: boolean;
  startsAt: string | null;
  endsAt: string | null;
  priority: number;
  updatedAt: string;
  computedStatus: 'VISIBLE' | 'SCHEDULED' | 'EXPIRED' | 'DISABLED';
}

function toLocalDatetimeInput(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function fromLocalDatetimeInput(val: string): string | null {
  if (!val.trim()) return null;
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

const STATUS_BADGES: Record<
  AdminAnnouncementItem['computedStatus'],
  { label: string; className: string }
> = {
  VISIBLE: {
    label: 'VISIBLE AHORA',
    className: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  },
  SCHEDULED: {
    label: 'PROGRAMADO',
    className: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  },
  EXPIRED: {
    label: 'FINALIZADO',
    className: 'bg-slate-500/15 text-slate-600 dark:text-slate-300',
  },
  DISABLED: {
    label: 'DESHABILITADO',
    className: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  },
};

export function AnnouncementsManager({
  announcements,
  onChanged,
  onError,
  onNotice,
}: {
  announcements: AdminAnnouncementItem[];
  onChanged: () => Promise<void>;
  onError: (msg: string | null) => void;
  onNotice: (msg: string | null) => void;
}) {
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [message, setMessage] = React.useState('');
  const [badgeText, setBadgeText] = React.useState('PROMO');
  const [couponCode, setCouponCode] = React.useState('');
  const [ctaLabel, setCtaLabel] = React.useState('');
  const [ctaUrl, setCtaUrl] = React.useState('/planes');
  const [variant, setVariant] = React.useState<AnnouncementVariant>('PROMO');
  const [isActive, setIsActive] = React.useState(true);
  const [startsAt, setStartsAt] = React.useState('');
  const [endsAt, setEndsAt] = React.useState('');
  const [priority, setPriority] = React.useState(10);
  const [saving, setSaving] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('ALL');

  const filteredAnnouncements = announcements.filter((item) => {
    const matchesStatus = statusFilter === 'ALL' || item.computedStatus === statusFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesQuery =
      !q ||
      item.message.toLowerCase().includes(q) ||
      (item.badgeText || '').toLowerCase().includes(q) ||
      (item.couponCode || '').toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  const resetForm = () => {
    setEditingId(null);
    setMessage('');
    setBadgeText('PROMO');
    setCouponCode('');
    setCtaLabel('');
    setCtaUrl('/planes');
    setVariant('PROMO');
    setIsActive(true);
    setStartsAt('');
    setEndsAt('');
    setPriority(10);
  };

  const startEdit = (item: AdminAnnouncementItem) => {
    setEditingId(item.id);
    setMessage(item.message);
    setBadgeText(item.badgeText || '');
    setCouponCode(item.couponCode || '');
    setCtaLabel(item.ctaLabel || '');
    setCtaUrl(item.ctaUrl || '');
    setVariant(
      (['PROMO', 'ACCENT', 'SUCCESS', 'INFO', 'WARNING'].includes(item.variant)
        ? item.variant
        : 'PROMO') as AnnouncementVariant
    );
    setIsActive(item.isActive);
    setStartsAt(toLocalDatetimeInput(item.startsAt));
    setEndsAt(toLocalDatetimeInput(item.endsAt));
    setPriority(item.priority);
    onError(null);
    onNotice(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    onError(null);
    onNotice(null);
    setSaving(true);
    try {
      const payload = {
        ...(editingId ? { id: editingId } : {}),
        message: message.trim(),
        badgeText: badgeText.trim(),
        couponCode: couponCode.trim() ? couponCode.trim().toUpperCase() : null,
        ctaLabel: ctaLabel.trim() || null,
        ctaUrl: ctaUrl.trim() || null,
        variant,
        isActive,
        startsAt: fromLocalDatetimeInput(startsAt),
        endsAt: fromLocalDatetimeInput(endsAt),
        priority: Number(priority) || 0,
      };
      const res = await fetch('/api/admin/announcements', {
        method: editingId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        onError(json.error || 'No se pudo guardar el anuncio.');
      } else {
        onNotice(editingId ? 'Anuncio actualizado correctamente.' : 'Anuncio creado correctamente.');
        resetForm();
        await onChanged();
      }
    } catch {
      onError('Error de conexión al guardar el anuncio.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (item: AdminAnnouncementItem) => {
    onError(null);
    onNotice(null);
    const res = await fetch('/api/admin/announcements', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: item.id, isActive: !item.isActive }),
    });
    const json = await res.json();
    if (res.ok) {
      onNotice(item.isActive ? 'Anuncio deshabilitado.' : 'Anuncio habilitado.');
      await onChanged();
    } else {
      onError(json.error || 'No se pudo cambiar el estado del anuncio.');
    }
  };

  const handleDelete = async (item: AdminAnnouncementItem) => {
    if (!window.confirm('¿Eliminar este anuncio superior?')) return;
    onError(null);
    onNotice(null);
    const res = await fetch(`/api/admin/announcements?id=${encodeURIComponent(item.id)}`, {
      method: 'DELETE',
    });
    const json = await res.json();
    if (res.ok) {
      if (editingId === item.id) resetForm();
      onNotice('Anuncio eliminado.');
      await onChanged();
    } else {
      onError(json.error || 'No se pudo eliminar el anuncio.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Live Preview */}
      <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl overflow-hidden">
        <div className="px-5 py-3 border-b border-[var(--glass-border)] flex items-center gap-2 text-xs font-extrabold text-[var(--text-secondary)]">
          <Eye className="h-3.5 w-3.5 text-[var(--accent)]" />
          <span>Vista previa del banner superior</span>
        </div>
        <AnnouncementBar
          previewMode
          announcement={{
            id: 'preview',
            message:
              message.trim() ||
              '¡Promo lanzamiento! 20% OFF en la suscripción anual con el código:',
            badgeText: badgeText.trim(),
            couponCode: couponCode.trim() ? couponCode.trim().toUpperCase() : null,
            ctaLabel: ctaLabel.trim() || null,
            ctaUrl: ctaUrl.trim() || null,
            variant,
            updatedAt: 'preview',
          }}
        />
      </div>

      {/* Create / Edit Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl p-6 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold flex items-center gap-2">
            <Megaphone className="h-4 w-4 text-[var(--accent)]" />
            <span>{editingId ? 'Editar anuncio superior' : 'Crear nuevo anuncio superior'}</span>
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1 text-xs font-bold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" />
              Cancelar edición
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-6 gap-3">
          <div className="md:col-span-4 space-y-1">
            <label className="block text-[10px] font-bold uppercase text-[var(--text-muted)]">
              Mensaje principal
            </label>
            <input
              required
              minLength={3}
              maxLength={280}
              placeholder="Ej. 20% OFF en tu suscripción anual por tiempo limitado"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-[10px] font-bold uppercase text-[var(--text-muted)]">
              Etiqueta (opcional)
            </label>
            <input
              maxLength={30}
              placeholder="PROMO / NOVEDAD"
              value={badgeText}
              onChange={(e) => setBadgeText(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-xs uppercase"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-[10px] font-bold uppercase text-[var(--text-muted)]">
              Estilo visual
            </label>
            <select
              value={variant}
              onChange={(e) => setVariant(e.target.value as AnnouncementVariant)}
              className="w-full px-2.5 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-xs font-bold"
            >
              <option value="PROMO">Ámbar (Promo)</option>
              <option value="ACCENT">Acento (Marca)</option>
              <option value="SUCCESS">Verde (Novedad)</option>
              <option value="INFO">Azul (Aviso)</option>
              <option value="WARNING">Rojo (Urgente)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-6 gap-3">
          <div className="md:col-span-2 space-y-1">
            <label className="block text-[10px] font-bold uppercase text-[var(--text-muted)]">
              Código de descuento (opcional)
            </label>
            <input
              maxLength={40}
              placeholder="Ej. EMANUEL20"
              value={couponCode}
              onChange={(e) => setCouponCode(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-xs font-mono uppercase"
            />
          </div>
          <div className="md:col-span-2 space-y-1">
            <label className="block text-[10px] font-bold uppercase text-[var(--text-muted)]">
              Texto del botón (opcional)
            </label>
            <input
              maxLength={40}
              placeholder="Ej. Ver planes"
              value={ctaLabel}
              onChange={(e) => setCtaLabel(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-xs"
            />
          </div>
          <div className="md:col-span-2 space-y-1">
            <label className="block text-[10px] font-bold uppercase text-[var(--text-muted)]">
              Enlace del botón (ej. /planes)
            </label>
            <input
              maxLength={300}
              placeholder="/planes o https://..."
              value={ctaUrl}
              onChange={(e) => setCtaUrl(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-6 gap-3 items-end">
          <div className="md:col-span-2 space-y-1">
            <label className="block text-[10px] font-bold uppercase text-[var(--text-muted)]">
              Mostrar desde (opcional)
            </label>
            <input
              type="datetime-local"
              value={startsAt}
              onChange={(e) => setStartsAt(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-xs"
            />
          </div>
          <div className="md:col-span-2 space-y-1">
            <label className="block text-[10px] font-bold uppercase text-[var(--text-muted)]">
              Mostrar hasta (opcional)
            </label>
            <input
              type="datetime-local"
              value={endsAt}
              onChange={(e) => setEndsAt(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-[10px] font-bold uppercase text-[var(--text-muted)]">
              Prioridad (0-100)
            </label>
            <input
              type="number"
              min={0}
              max={100}
              value={priority}
              onChange={(e) => setPriority(Number(e.target.value) || 0)}
              className="w-full px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-xs font-mono"
            />
          </div>
          <label className="flex items-center gap-2 text-xs font-bold py-2 cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="accent-[var(--accent)]"
            />
            <span>Habilitado</span>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-[11px] text-[var(--text-muted)]">
            Solo se muestra el anuncio activo de mayor prioridad dentro de su rango de fechas. Si editás un anuncio, vuelve a mostrarse incluso para quienes ya lo habían cerrado.
          </p>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-white text-xs font-bold"
          >
            {editingId ? <Save className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            {saving ? 'Guardando...' : editingId ? 'Guardar cambios' : 'Crear anuncio'}
          </button>
        </div>
      </form>

      {/* Announcements List */}
      <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl overflow-x-auto">
        <div className="px-5 py-3 border-b border-[var(--glass-border)] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
            <div className="relative flex-1 min-w-[180px] max-w-xs">
              <Search className="h-3.5 w-3.5 text-[var(--text-muted)] absolute left-3 top-2" />
              <input
                placeholder="Buscar mensaje, etiqueta o cupón..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-xs"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-xs"
            >
              <option value="ALL">Todos los estados</option>
              <option value="VISIBLE">VISIBLE AHORA</option>
              <option value="SCHEDULED">PROGRAMADO</option>
              <option value="EXPIRED">FINALIZADO</option>
              <option value="DISABLED">DESHABILITADO</option>
            </select>
            {(searchQuery || statusFilter !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('ALL');
                }}
                className="text-[11px] font-bold text-[var(--accent)] hover:underline px-1.5"
              >
                Limpiar
              </button>
            )}
          </div>
          <span className="text-[11px] text-[var(--text-muted)] font-semibold">
            Mostrando {filteredAnnouncements.length} de {announcements.length}
          </span>
        </div>
        <table className="w-full text-left text-xs">
          <thead className="bg-[var(--bg-primary)] text-[var(--text-muted)] uppercase text-[10px]">
            <tr>
              <th className="p-3">Estado</th>
              <th className="p-3">Mensaje / Cupón</th>
              <th className="p-3">Programación</th>
              <th className="p-3">Prioridad</th>
              <th className="p-3 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--glass-border)]">
            {filteredAnnouncements.length === 0 ? (
              <tr>
                <td colSpan={5} className="p-5 text-[var(--text-muted)] text-center">
                  {announcements.length === 0
                    ? 'Todavía no creaste anuncios superiores. Usá el formulario de arriba para publicar el primero.'
                    : 'No hay anuncios que coincidan con los filtros.'}
                </td>
              </tr>
            ) : (
              filteredAnnouncements.map((item) => {
                const st = STATUS_BADGES[item.computedStatus] ?? STATUS_BADGES.DISABLED;
                return (
                  <tr key={item.id}>
                    <td className="p-3 whitespace-nowrap">
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-extrabold ${st.className}`}>
                        {st.label}
                      </span>
                    </td>
                    <td className="p-3 space-y-1 max-w-md">
                      <div className="font-semibold text-[var(--text-primary)]">{item.message}</div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                        {item.badgeText && (
                          <span className="px-1.5 py-0.5 rounded bg-[var(--bg-tertiary)] font-bold">
                            {item.badgeText}
                          </span>
                        )}
                        {item.couponCode && (
                          <span className="px-1.5 py-0.5 rounded bg-[var(--accent)]/15 text-[var(--accent)] font-mono font-bold">
                            Cupón: {item.couponCode}
                          </span>
                        )}
                        {item.ctaLabel && item.ctaUrl && (
                          <span className="text-[var(--text-muted)]">
                            CTA: {item.ctaLabel} → {item.ctaUrl}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="p-3 text-[11px] text-[var(--text-secondary)] whitespace-nowrap">
                      <div className="flex items-center gap-1">
                        <CalendarClock className="h-3 w-3 text-[var(--text-muted)] shrink-0" />
                        <span>
                          {item.startsAt
                            ? new Date(item.startsAt).toLocaleString('es-AR', {
                                dateStyle: 'short',
                                timeStyle: 'short',
                              })
                            : 'Desde ya'}
                          {' → '}
                          {item.endsAt
                            ? new Date(item.endsAt).toLocaleString('es-AR', {
                                dateStyle: 'short',
                                timeStyle: 'short',
                              })
                            : 'Sin fin'}
                        </span>
                      </div>
                    </td>
                    <td className="p-3 font-mono font-bold">{item.priority}</td>
                    <td className="p-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleToggle(item)}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-bold ${
                            item.isActive
                              ? 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                              : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                          }`}
                          title={item.isActive ? 'Deshabilitar anuncio' : 'Habilitar anuncio'}
                        >
                          <Power className="h-3 w-3" />
                          {item.isActive ? 'Pausar' : 'Activar'}
                        </button>
                        <button
                          type="button"
                          onClick={() => startEdit(item)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[var(--glass-border)] hover:border-[var(--accent)] text-[11px] font-bold"
                          title="Editar anuncio"
                        >
                          <Edit3 className="h-3 w-3" />
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(item)}
                          className="p-1.5 rounded-lg border border-rose-500/20 text-rose-500 hover:bg-rose-500/10"
                          title="Eliminar anuncio"
                          aria-label="Eliminar anuncio"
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
  );
}
