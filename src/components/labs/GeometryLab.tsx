'use client';

import * as React from 'react';
import { MathRenderer } from '@/components/MathRenderer';

type CurveKey = 'helix' | 'viviani' | 'lemniscate';

const CURVES: Record<
  CurveKey,
  {
    label: string;
    formula: string;
    point: (t: number) => [number, number, number];
    tMin: number;
    tMax: number;
  }
> = {
  helix: {
    label: 'Hélice circular',
    formula: '\\alpha(t) = (\\cos t, \\sin t, 0.25t)',
    point: (t) => [Math.cos(t), Math.sin(t), 0.25 * t],
    tMin: -6,
    tMax: 6,
  },
  viviani: {
    label: 'Curva de Viviani',
    formula: '\\alpha(t) = (1+\\cos t, \\sin t, 2\\sin(t/2))',
    point: (t) => [0.8 * (1 + Math.cos(t)) - 0.8, 0.8 * Math.sin(t), 1.4 * Math.sin(t / 2)],
    tMin: 0,
    tMax: Math.PI * 4,
  },
  lemniscate: {
    label: 'Curva de Lissajous 3D',
    formula: '\\alpha(t) = (\\sin t, \\sin 2t, \\cos 3t)',
    point: (t) => [Math.sin(t), Math.sin(2 * t), 0.8 * Math.cos(3 * t)],
    tMin: 0,
    tMax: Math.PI * 2,
  },
};

export function GeometryLab() {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const [curveKey, setCurveKey] = React.useState<CurveKey>('helix');
  const [yaw, setYaw] = React.useState(0.6);
  const [pitch, setPitch] = React.useState(0.45);
  const [tParam, setTParam] = React.useState(1.2);

  const curve = CURVES[curveKey];
  const { p, v, speed, curvature } = React.useMemo(() => {
    const h = 1e-3;
    const pt = curve.point(tParam);
    const pPlus = curve.point(tParam + h);
    const pMinus = curve.point(tParam - h);

    // Numerical velocity & acceleration for Frenet curvature κ(t) = |α'×α''| / |α'|^3
    const vel: [number, number, number] = [
      (pPlus[0] - pMinus[0]) / (2 * h),
      (pPlus[1] - pMinus[1]) / (2 * h),
      (pPlus[2] - pMinus[2]) / (2 * h),
    ];
    const acc: [number, number, number] = [
      (pPlus[0] - 2 * pt[0] + pMinus[0]) / (h * h),
      (pPlus[1] - 2 * pt[1] + pMinus[1]) / (h * h),
      (pPlus[2] - 2 * pt[2] + pMinus[2]) / (h * h),
    ];
    const cross: [number, number, number] = [
      vel[1] * acc[2] - vel[2] * acc[1],
      vel[2] * acc[0] - vel[0] * acc[2],
      vel[0] * acc[1] - vel[1] * acc[0],
    ];
    const spd = Math.hypot(...vel);
    const curv = spd > 1e-5 ? Math.hypot(...cross) / Math.pow(spd, 3) : 0;
    return { p: pt, v: vel, speed: spd, curvature: curv };
  }, [curve, tParam]);

  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const ch = canvas.height;
    const cx = w / 2;
    const cy = ch / 2;
    const scale = 95;

    const project = ([x, y, z]: [number, number, number]): [number, number] => {
      const rx = x * Math.cos(yaw) - y * Math.sin(yaw);
      const ry = x * Math.sin(yaw) + y * Math.cos(yaw);
      const rz = z * Math.cos(pitch) - ry * Math.sin(pitch);
      const depth = ry * Math.cos(pitch) + z * Math.sin(pitch);
      const persp = 4 / (4 + depth * 0.35);
      return [cx + rx * scale * persp, cy - rz * scale * persp];
    };

    ctx.clearRect(0, 0, w, ch);

    // Axes
    const axes: Array<[[number, number, number], string]> = [
      [[1.8, 0, 0], '#ef4444'],
      [[0, 1.8, 0], '#10b981'],
      [[0, 0, 1.8], '#3b82f6'],
    ];
    for (const [end, color] of axes) {
      const [x1, y1] = project([0, 0, 0]);
      const [x2, y2] = project(end);
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Curve
    ctx.strokeStyle = '#5b4bff';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    const steps = 220;
    for (let i = 0; i <= steps; i += 1) {
      const t = curve.tMin + ((curve.tMax - curve.tMin) * i) / steps;
      const [sx, sy] = project(curve.point(t));
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.stroke();

    // Tangent vector at tParam
    const tUnit: [number, number, number] =
      speed > 1e-5 ? [v[0] / speed, v[1] / speed, v[2] / speed] : [0, 0, 0];
    const [px, py] = project(p);
    const [tx, ty] = project([p[0] + tUnit[0] * 0.7, p[1] + tUnit[1] * 0.7, p[2] + tUnit[2] * 0.7]);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(tx, ty);
    ctx.stroke();

    ctx.fillStyle = '#5b4bff';
    ctx.beginPath();
    ctx.arc(px, py, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }, [curve, p, pitch, speed, v, yaw]);

  return (
    <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl p-4 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
            Laboratorio de Geometría Diferencial 3D
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Rotá la proyección espacial y observá el vector tangente unitario <MathRenderer text="$T(t)$" /> y la curvatura <MathRenderer text="$\kappa(t)$" />.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(CURVES) as CurveKey[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setCurveKey(key);
                setTParam((CURVES[key].tMin + CURVES[key].tMax) / 2);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                curveKey === key
                  ? 'bg-[var(--accent)] text-white'
                  : 'bg-[var(--bg-tertiary)] text-[var(--text-secondary)]'
              }`}
            >
              {CURVES[key].label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 rounded-2xl border border-[var(--glass-border)] bg-[var(--bg-primary)] p-2 overflow-x-auto">
          <canvas ref={canvasRef} width={600} height={340} className="w-full h-auto block rounded-xl" />
        </div>
        <div className="space-y-4 text-xs">
          <div className="p-3 rounded-xl bg-[var(--bg-primary)] border border-[var(--glass-border)]">
            <MathRenderer text={`$$${curve.formula}$$`} showCopyOnDisplay={false} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="p-3 rounded-xl bg-[var(--bg-primary)] border border-[var(--glass-border)]">
              <div className="text-[10px] uppercase text-[var(--text-muted)] font-bold">Rapidez |α&apos;(t)|</div>
              <div className="text-base font-extrabold text-[var(--text-primary)]">{speed.toFixed(3)}</div>
            </div>
            <div className="p-3 rounded-xl bg-[var(--bg-primary)] border border-[var(--glass-border)]">
              <div className="text-[10px] uppercase text-[var(--text-muted)] font-bold">Curvatura κ(t)</div>
              <div className="text-base font-extrabold text-[var(--accent)]">{curvature.toFixed(3)}</div>
            </div>
          </div>

          <label className="block space-y-1">
            <span className="font-bold">Parámetro t: {tParam.toFixed(2)}</span>
            <input type="range" min={curve.tMin} max={curve.tMax} step={0.05} value={tParam} onChange={(e) => setTParam(Number(e.target.value))} className="w-full accent-[var(--accent)]" />
          </label>
          <label className="block space-y-1">
            <span className="font-bold">Rotación horizontal (Yaw)</span>
            <input type="range" min={-Math.PI} max={Math.PI} step={0.05} value={yaw} onChange={(e) => setYaw(Number(e.target.value))} className="w-full accent-[var(--accent)]" />
          </label>
          <label className="block space-y-1">
            <span className="font-bold">Inclinación vertical (Pitch)</span>
            <input type="range" min={-1.2} max={1.2} step={0.05} value={pitch} onChange={(e) => setPitch(Number(e.target.value))} className="w-full accent-[var(--accent)]" />
          </label>
        </div>
      </div>
    </div>
  );
}
