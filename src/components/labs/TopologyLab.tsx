'use client';

import * as React from 'react';
import { MathRenderer } from '@/components/MathRenderer';

type MetricKey = 'd2' | 'd1' | 'dinf';

export function TopologyLab() {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const [metric, setMetric] = React.useState<MetricKey>('d2');
  const [radius, setRadius] = React.useState(1.2);
  const [showCompare, setShowCompare] = React.useState(true);

  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const scale = 80;
    const r = radius * scale;

    ctx.clearRect(0, 0, w, h);

    // Subtle grid
    ctx.strokeStyle = 'rgba(128,128,128,0.18)';
    ctx.lineWidth = 1;
    for (let x = cx % (scale / 2); x < w; x += scale / 2) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = cy % (scale / 2); y < h; y += scale / 2) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Comparison inner Euclidean ball (demonstrates equivalence of metrics in R^2)
    if (showCompare && metric !== 'd2') {
      const innerR = metric === 'd1' ? r / Math.SQRT2 : r;
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Main open ball (dashed boundary = open set!)
    ctx.fillStyle = 'rgba(91, 75, 255, 0.16)';
    ctx.strokeStyle = '#5b4bff';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    if (metric === 'd2') {
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
    } else if (metric === 'd1') {
      ctx.moveTo(cx, cy - r);
      ctx.lineTo(cx + r, cy);
      ctx.lineTo(cx, cy + r);
      ctx.lineTo(cx - r, cy);
      ctx.closePath();
    } else {
      ctx.rect(cx - r, cy - r, r * 2, r * 2);
    }
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);

    // Center point
    ctx.fillStyle = '#5b4bff';
    ctx.beginPath();
    ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }, [metric, radius, showCompare]);

  const formula =
    metric === 'd2'
      ? 'B_2(0, r) = \\{(x,y) \\in \\mathbb{R}^2 : \\sqrt{x^2 + y^2} < r\\}'
      : metric === 'd1'
        ? 'B_1(0, r) = \\{(x,y) \\in \\mathbb{R}^2 : |x| + |y| < r\\}'
        : 'B_\\infty(0, r) = \\{(x,y) \\in \\mathbb{R}^2 : \\max(|x|, |y|) < r\\}';

  return (
    <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl p-4 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
            Laboratorio de Topología: Bolas Abiertas y Equivalencia de Métricas
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Visualizá por qué <MathRenderer text="$d_1, d_2$" /> y <MathRenderer text="$d_\infty$" /> inducen la misma topología en <MathRenderer text="$\mathbb{R}^2$" />.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(['d2', 'd1', 'dinf'] as MetricKey[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setMetric(key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                metric === key
                  ? 'bg-[var(--accent)] text-white'
                  : 'bg-[var(--bg-tertiary)] text-[var(--text-secondary)]'
              }`}
            >
              {key === 'd2' ? 'Euclidiana d₂' : key === 'd1' ? 'Manhattan d₁' : 'Supremo d∞'}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 rounded-2xl border border-[var(--glass-border)] bg-[var(--bg-primary)] p-2 flex justify-center overflow-x-auto">
          <canvas ref={canvasRef} width={520} height={320} className="max-w-full h-auto block rounded-xl" />
        </div>
        <div className="space-y-4 text-xs">
          <div className="p-3 rounded-xl bg-[var(--bg-primary)] border border-[var(--glass-border)]">
            <MathRenderer text={`$$${formula}$$`} showCopyOnDisplay={false} />
          </div>

          <label className="block space-y-1">
            <span className="font-bold">Radio r: {radius.toFixed(2)}</span>
            <input type="range" min={0.4} max={1.8} step={0.05} value={radius} onChange={(e) => setRadius(Number(e.target.value))} className="w-full accent-[var(--accent)]" />
          </label>

          <label className="flex items-center gap-2 font-bold cursor-pointer">
            <input type="checkbox" checked={showCompare} onChange={(e) => setShowCompare(e.target.checked)} className="accent-emerald-500" />
            Mostrar bola euclidiana contenida (verde)
          </label>

          <div className="p-3 rounded-xl bg-[var(--border)] text-[var(--text-secondary)] leading-relaxed">
            <strong>Actividad:</strong> Observá el borde punteado (no incluido en el conjunto abierto). Verificá que siempre es posible inscribir una bola <MathRenderer text="$B_2$" /> dentro de <MathRenderer text="$B_1$" /> o <MathRenderer text="$B_\infty$" />: eso demuestra que las tres métricas generan idénticos entornos y conjuntos abiertos.
          </div>
        </div>
      </div>
    </div>
  );
}
