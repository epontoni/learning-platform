'use client';

import * as React from 'react';
import { MathRenderer } from '@/components/MathRenderer';

type FnKey = 'sin' | 'square' | 'cubic';

const FUNCTIONS: Record<
  FnKey,
  { label: string; latex: string; fn: (x: number) => number; df: (x: number) => number }
> = {
  sin: {
    label: 'sen(x)',
    latex: 'f(x) = \\sin(x)',
    fn: (x) => Math.sin(x),
    df: (x) => Math.cos(x),
  },
  square: {
    label: '0.35·x²',
    latex: 'f(x) = 0.35x^2',
    fn: (x) => 0.35 * x * x,
    df: (x) => 0.7 * x,
  },
  cubic: {
    label: '0.15·x³ - x',
    latex: 'f(x) = 0.15x^3 - x',
    fn: (x) => 0.15 * x * x * x - x,
    df: (x) => 0.45 * x * x - 1,
  },
};

export function AnalysisLab() {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const [fnKey, setFnKey] = React.useState<FnKey>('sin');
  const [x0, setX0] = React.useState(0.8);
  const [epsilon, setEpsilon] = React.useState(0.6);
  const [delta, setDelta] = React.useState(0.7);
  const [showTaylor, setShowTaylor] = React.useState(true);
  const [taylorTerms, setTaylorTerms] = React.useState(3);

  const selected = FUNCTIONS[fnKey];
  const y0 = selected.fn(x0);
  const slope = selected.df(x0);

  // Check if current delta satisfies |x - x0| < delta => |f(x) - f(x0)| < epsilon
  let deltaSatisfies = true;
  for (let i = -25; i <= 25; i += 1) {
    const x = x0 + (i / 25) * delta;
    if (Math.abs(selected.fn(x) - y0) >= epsilon) {
      deltaSatisfies = false;
      break;
    }
  }

  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const scale = 55;

    ctx.clearRect(0, 0, w, h);

    // Epsilon band
    ctx.fillStyle = deltaSatisfies ? 'rgba(16, 185, 129, 0.12)' : 'rgba(244, 63, 94, 0.12)';
    const yTop = cy - (y0 + epsilon) * scale;
    const yBot = cy - (y0 - epsilon) * scale;
    ctx.fillRect(0, yTop, w, yBot - yTop);

    // Delta band
    ctx.fillStyle = 'rgba(91, 75, 255, 0.12)';
    const xLeft = cx + (x0 - delta) * scale;
    const xRight = cx + (x0 + delta) * scale;
    ctx.fillRect(xLeft, 0, xRight - xLeft, h);

    // Axes
    ctx.strokeStyle = 'rgba(128,128,128,0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, cy);
    ctx.lineTo(w, cy);
    ctx.moveTo(cx, 0);
    ctx.lineTo(cx, h);
    ctx.stroke();

    // Tangent line
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    for (let px = 0; px <= w; px += 4) {
      const x = (px - cx) / scale;
      const y = y0 + slope * (x - x0);
      const py = cy - y * scale;
      if (px === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Taylor partial sum for sin(x)
    if (showTaylor && fnKey === 'sin') {
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 2;
      ctx.beginPath();
      const fact = (n: number): number => (n <= 1 ? 1 : n * fact(n - 1));
      for (let px = 0; px <= w; px += 2) {
        const x = (px - cx) / scale;
        let sum = 0;
        for (let k = 0; k < taylorTerms; k += 1) {
          sum += (Math.pow(-1, k) * Math.pow(x, 2 * k + 1)) / fact(2 * k + 1);
        }
        const py = cy - sum * scale;
        if (px === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    // Function curve
    ctx.strokeStyle = '#5b4bff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let px = 0; px <= w; px += 2) {
      const x = (px - cx) / scale;
      const py = cy - selected.fn(x) * scale;
      if (px === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Point (x0, f(x0))
    ctx.fillStyle = '#5b4bff';
    ctx.beginPath();
    ctx.arc(cx + x0 * scale, cy - y0 * scale, 5, 0, Math.PI * 2);
    ctx.fill();
  }, [delta, deltaSatisfies, epsilon, fnKey, selected, showTaylor, slope, taylorTerms, x0, y0]);

  return (
    <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl p-4 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
            Laboratorio de Análisis: <MathRenderer text="$\varepsilon\text{-}\delta$, derivada y series de Taylor" />
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Ajustá <MathRenderer text="$\varepsilon$" /> y <MathRenderer text="$\delta$" /> hasta que la gráfica dentro de la franja violeta permanezca contenida en la franja horizontal.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(FUNCTIONS) as FnKey[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setFnKey(key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                fnKey === key
                  ? 'bg-[var(--accent)] text-white'
                  : 'bg-[var(--bg-tertiary)] text-[var(--text-secondary)]'
              }`}
            >
              {FUNCTIONS[key].label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 overflow-x-auto rounded-2xl border border-[var(--glass-border)] bg-[var(--bg-primary)] p-2">
          <canvas ref={canvasRef} width={620} height={340} className="w-full h-auto block rounded-xl" />
        </div>

        <div className="space-y-4 text-xs">
          <div className="p-3 rounded-xl bg-[var(--bg-primary)] border border-[var(--glass-border)]">
            <MathRenderer text={`$$${selected.latex}$$`} showCopyOnDisplay={false} />
            <div className="text-[11px] text-[var(--text-muted)] mt-1">
              Recta tangente en x₀ = {x0.toFixed(2)}: pendiente f&apos;(x₀) ≈ {slope.toFixed(2)}
            </div>
          </div>

          <div
            className={`p-3 rounded-xl border font-bold ${
              deltaSatisfies
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
            }`}
          >
            {deltaSatisfies
              ? '✔ Este δ satisface la definición ε-δ en x₀.'
              : '✘ Este δ es demasiado grande: reducilo para garantizar |f(x) - f(x₀)| < ε.'}
          </div>

          <label className="block space-y-1">
            <span className="font-bold">Punto x₀: {x0.toFixed(2)}</span>
            <input type="range" min={-3} max={3} step={0.1} value={x0} onChange={(e) => setX0(Number(e.target.value))} className="w-full accent-[var(--accent)]" />
          </label>
          <label className="block space-y-1">
            <span className="font-bold">ε (tolerancia vertical): {epsilon.toFixed(2)}</span>
            <input type="range" min={0.15} max={1.5} step={0.05} value={epsilon} onChange={(e) => setEpsilon(Number(e.target.value))} className="w-full accent-[var(--accent)]" />
          </label>
          <label className="block space-y-1">
            <span className="font-bold">δ (entorno horizontal): {delta.toFixed(2)}</span>
            <input type="range" min={0.1} max={1.8} step={0.05} value={delta} onChange={(e) => setDelta(Number(e.target.value))} className="w-full accent-[var(--accent)]" />
          </label>

          {fnKey === 'sin' && (
            <div className="pt-2 border-t border-[var(--glass-border)] space-y-2">
              <label className="flex items-center gap-2 font-bold cursor-pointer">
                <input type="checkbox" checked={showTaylor} onChange={(e) => setShowTaylor(e.target.checked)} className="accent-[var(--accent)]" />
                Mostrar polinomio de Taylor (verde)
              </label>
              {showTaylor && (
                <label className="block space-y-1">
                  <span>Términos: {taylorTerms} (grado {2 * taylorTerms - 1})</span>
                  <input type="range" min={1} max={6} step={1} value={taylorTerms} onChange={(e) => setTaylorTerms(Number(e.target.value))} className="w-full accent-emerald-500" />
                </label>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
