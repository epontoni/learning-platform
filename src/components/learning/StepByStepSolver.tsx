'use client';

import * as React from 'react';
import { Plus, Trash2, CheckCircle2, Lightbulb } from 'lucide-react';
import { MathRenderer } from '@/components/MathRenderer';

interface StepItem {
  id: string;
  statement: string;
  property: string;
}

interface StepByStepSolverProps {
  title?: string;
  goal: string;
  hints?: string[];
  onSubmitSteps?: (steps: StepItem[], hintsUsed: number) => void;
}

const COMMON_PROPERTIES = [
  'Hipótesis',
  'Definición',
  'Clausura',
  'Asociatividad',
  'Elemento neutro',
  'Elemento inverso',
  'Conmutatividad',
  'Distributividad',
  'Sustitución algebraica',
  'Contradicción / Absurdo',
  'Teorema previo',
];

export function StepByStepSolver({
  title = 'Resolución paso a paso',
  goal,
  hints = [],
  onSubmitSteps,
}: StepByStepSolverProps) {
  const [steps, setSteps] = React.useState<StepItem[]>([
    { id: '1', statement: '', property: 'Hipótesis' },
  ]);
  const [hintsUsed, setHintsUsed] = React.useState(0);
  const [savedNotice, setSavedNotice] = React.useState(false);

  const addStep = () => {
    setSteps((prev) => [
      ...prev,
      { id: `${Date.now()}`, statement: '', property: 'Sustitución algebraica' },
    ]);
  };

  const updateStep = (id: string, patch: Partial<StepItem>) => {
    setSteps((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const removeStep = (id: string) => {
    setSteps((prev) => (prev.length > 1 ? prev.filter((s) => s.id !== id) : prev));
  };

  const handleSave = () => {
    setSavedNotice(true);
    onSubmitSteps?.(steps, hintsUsed);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  return (
    <div className="my-6 rounded-2xl border border-[var(--glass-border)] bg-[var(--bg-secondary)] p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--accent)]">
            {title}
          </span>
          <div className="text-sm font-bold text-[var(--text-primary)] mt-1">
            <MathRenderer text={goal} />
          </div>
        </div>
        {hints.length > 0 && hintsUsed < hints.length && (
          <button
            type="button"
            onClick={() => setHintsUsed((n) => Math.min(hints.length, n + 1))}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[11px] font-bold text-amber-600 dark:text-amber-400"
          >
            <Lightbulb className="h-3.5 w-3.5" />
            Pedir pista ({hintsUsed}/{hints.length})
          </button>
        )}
      </div>

      {hintsUsed > 0 && (
        <div className="space-y-1.5">
          {hints.slice(0, hintsUsed).map((h, i) => (
            <div key={i} className="p-2.5 rounded-xl bg-amber-500/10 text-xs text-[var(--text-secondary)]">
              <strong>Pista {i + 1}: </strong>
              <MathRenderer text={h} />
            </div>
          ))}
        </div>
      )}

      <div className="space-y-3">
        {steps.map((step, idx) => (
          <div
            key={step.id}
            className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center p-3 rounded-xl bg-[var(--bg-primary)] border border-[var(--glass-border)]"
          >
            <div className="md:col-span-1 text-xs font-mono font-bold text-[var(--text-muted)]">
              P{idx + 1}
            </div>
            <input
              type="text"
              value={step.statement}
              onChange={(e) => updateStep(step.id, { statement: e.target.value })}
              placeholder="Expresión o deducción (admite LaTeX: $...$)"
              className="md:col-span-7 px-3 py-2 rounded-lg border border-[var(--glass-border)] bg-[var(--bg-secondary)] text-xs font-mono"
            />
            <select
              value={step.property}
              onChange={(e) => updateStep(step.id, { property: e.target.value })}
              className="md:col-span-3 px-2 py-2 rounded-lg border border-[var(--glass-border)] bg-[var(--bg-secondary)] text-xs"
            >
              {COMMON_PROPERTIES.map((prop) => (
                <option key={prop} value={prop}>
                  {prop}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => removeStep(step.id)}
              className="md:col-span-1 p-2 text-[var(--text-muted)] hover:text-rose-500 flex justify-center"
              aria-label="Eliminar paso"
            >
              <Trash2 className="h-4 w-4" />
            </button>
            {step.statement.trim() && (
              <div className="md:col-span-12 pl-0 md:pl-8 text-xs text-[var(--text-secondary)]">
                <MathRenderer text={step.statement} />
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={addStep}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--glass-border)] text-xs font-bold hover:border-[var(--accent)]"
        >
          <Plus className="h-3.5 w-3.5" />
          Agregar paso
        </button>

        <button
          type="button"
          onClick={handleSave}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--accent)] text-white text-xs font-bold"
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          {savedNotice ? 'Pasos registrados' : 'Registrar procedimiento'}
        </button>
      </div>
    </div>
  );
}
