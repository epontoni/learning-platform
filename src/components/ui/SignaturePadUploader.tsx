'use client';

import * as React from 'react';
import { Upload, PenTool, Trash2, Check, Eraser } from 'lucide-react';

interface SignaturePadUploaderProps {
  label?: string;
  value: string | null;
  onChange: (dataUrl: string | null) => void;
  signerNamePreview?: string;
  signerTitlePreview?: string;
}

const MAX_FILE_BYTES = 500 * 1024;

export function SignaturePadUploader({
  label = 'Imagen de firma (PNG o JPG, máx. 500 KB)',
  value,
  onChange,
  signerNamePreview,
  signerTitlePreview,
}: SignaturePadUploaderProps) {
  const [mode, setMode] = React.useState<'upload' | 'draw'>('upload');
  const [error, setError] = React.useState<string | null>(null);
  const [hasDrawn, setHasDrawn] = React.useState(false);
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = React.useRef(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.type !== 'image/png' && file.type !== 'image/jpeg') {
      setError('Solo se admiten imágenes PNG o JPG (se recomienda PNG con fondo transparente).');
      e.target.value = '';
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError('La imagen supera los 500 KB permitidos.');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onChange(reader.result);
      }
    };
    reader.onerror = () => setError('No se pudo leer el archivo.');
    reader.readAsDataURL(file);
  };

  const getPointerPos = (
    e: React.PointerEvent<HTMLCanvasElement>,
    canvas: HTMLCanvasElement
  ) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pos = getPointerPos(e, canvas);
    ctx.strokeStyle = '#142952';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
    isDrawingRef.current = true;
    canvas.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pos = getPointerPos(e, canvas);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
    if (!hasDrawn) setHasDrawn(true);
  };

  const handlePointerUp = () => {
    isDrawingRef.current = false;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  };

  const saveDrawnSignature = () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasDrawn) {
      setError('Dibujá tu firma antes de aplicarla.');
      return;
    }
    setError(null);
    onChange(canvas.toDataURL('image/png'));
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-bold text-[var(--text-secondary)]">{label}</span>
        <div className="inline-flex rounded-lg border border-[var(--glass-border)] bg-[var(--bg-primary)] p-0.5 text-[11px] font-bold">
          <button
            type="button"
            onClick={() => {
              setMode('upload');
              setError(null);
            }}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition-colors ${
              mode === 'upload'
                ? 'bg-[var(--accent)] text-white'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Upload className="h-3 w-3" />
            Subir imagen
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('draw');
              setError(null);
            }}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition-colors ${
              mode === 'draw'
                ? 'bg-[var(--accent)] text-white'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <PenTool className="h-3 w-3" />
            Dibujar firma
          </button>
        </div>
      </div>

      {mode === 'upload' ? (
        <label className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-[var(--glass-border)] bg-[var(--bg-primary)] px-4 py-4 text-center cursor-pointer hover:border-[var(--accent)] transition-colors">
          <Upload className="h-4 w-4 text-[var(--accent)]" />
          <span className="text-xs font-semibold text-[var(--text-secondary)]">
            Hacé clic para seleccionar una imagen PNG o JPG
          </span>
          <span className="text-[10px] text-[var(--text-muted)]">
            Recomendado: PNG con fondo transparente (máx. 500 KB)
          </span>
          <input
            type="file"
            accept="image/png,image/jpeg"
            onChange={handleFileChange}
            className="hidden"
          />
        </label>
      ) : (
        <div className="space-y-2">
          <div className="rounded-xl border border-[var(--glass-border)] bg-white overflow-hidden">
            <canvas
              ref={canvasRef}
              width={480}
              height={140}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
              className="w-full h-32 touch-none cursor-crosshair block"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={saveDrawnSignature}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--accent)] text-white text-[11px] font-bold"
            >
              <Check className="h-3.5 w-3.5" />
              Usar firma dibujada
            </button>
            <button
              type="button"
              onClick={clearCanvas}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--glass-border)] bg-[var(--bg-primary)] text-[11px] font-bold text-[var(--text-secondary)]"
            >
              <Eraser className="h-3.5 w-3.5" />
              Limpiar trazo
            </button>
          </div>
        </div>
      )}

      {error && (
        <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">{error}</p>
      )}

      {/* Preview on certificate-like surface */}
      <div className="rounded-xl border border-[var(--glass-border)] bg-[#fdf9f3] px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col items-center min-w-[200px] mx-auto">
          <div className="h-12 flex items-end justify-center mb-1">
            {value ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={value}
                alt="Vista previa de firma"
                className="max-h-11 max-w-[160px] object-contain"
              />
            ) : (
              <span className="text-[10px] italic text-slate-400">Sin imagen de firma</span>
            )}
          </div>
          <div className="w-48 border-t border-[#142952] pt-1 text-center">
            <div className="text-xs font-bold text-[#142952]">
              {signerNamePreview?.trim() || 'Nombre del firmante'}
            </div>
            <div className="text-[10px] text-slate-500">
              {signerTitlePreview?.trim() || 'Cargo / Rol'}
            </div>
          </div>
        </div>
        {value && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-700 text-[11px] font-bold hover:bg-rose-500/20"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Quitar firma
          </button>
        )}
      </div>
    </div>
  );
}
