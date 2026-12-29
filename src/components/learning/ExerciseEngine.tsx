'use client';

import * as React from 'react';
import { CheckCircle2, XCircle, Lightbulb, ArrowUp, ArrowDown, Send } from 'lucide-react';
import { MathRenderer } from '@/components/MathRenderer';
import { MathEditor } from '@/components/math/MathEditor';

export interface StepEntry {
  expression: string;
  justification: string;
}

export interface InteractiveExerciseProps {
  exerciseId?: string;
  externalKey?: string;
  courseSlug?: string;
  unitSlug?: string;
  lessonSlug?: string;
  type:
    | 'MULTIPLE_CHOICE'
    | 'NUMERIC'
    | 'ALGEBRAIC'
    | 'TRUE_FALSE'
    | 'STEP_ORDERING'
    | 'ERROR_IDENTIFICATION'
    | 'OPEN_RESPONSE'
    | 'PROOF'
    | 'COUNTEREXAMPLE';
  prompt: string;
  options?: string[];
  stepsToOrder?: string[];
  hints?: string[];
  expectedNumeric?: number;
  expectedExpression?: string;
  correctIndex?: number;
  correctBoolean?: boolean;
  errorStepIndex?: number;
  tolerance?: number;
  explanation?: string;
}

export function ExerciseEngine(props: InteractiveExerciseProps) {
  const {
    type,
    prompt,
    options = [],
    stepsToOrder = [],
    hints = [],
    explanation = '',
  } = props;

  const [selectedIdx, setSelectedIdx] = React.useState<number | null>(null);
  const [boolVal, setBoolVal] = React.useState<boolean | null>(null);
  const [textAnswer, setTextAnswer] = React.useState('');
  const [orderedSteps, setOrderedSteps] = React.useState<string[]>(stepsToOrder);
  const [hintsShown, setHintsShown] = React.useState(0);
  const [submitting, setSubmitting] = React.useState(false);
  const [result, setResult] = React.useState<{ isCorrect: boolean; feedback: string } | null>(null);
  const startedAtRef = React.useRef<number>(0);

  React.useEffect(() => {
    startedAtRef.current = Date.now();
  }, []);

  const moveStep = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= orderedSteps.length) return;
    setOrderedSteps((prev) => {
      const next = [...prev];
      const temp = next[idx];
      next[idx] = next[target];
      next[target] = temp;
      return next;
    });
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    setResult(null);

    const timeSpentSeconds = Math.round((Date.now() - startedAtRef.current) / 1000);
    let submittedAnswer: unknown = textAnswer;
    if (type === 'MULTIPLE_CHOICE') submittedAnswer = { selectedIndex: selectedIdx };
    if (type === 'TRUE_FALSE') submittedAnswer = { value: boolVal };
    if (type === 'NUMERIC') submittedAnswer = { value: textAnswer };
    if (type === 'ALGEBRAIC') submittedAnswer = { expression: textAnswer };
    if (type === 'STEP_ORDERING') submittedAnswer = { order: orderedSteps };
    if (type === 'ERROR_IDENTIFICATION') submittedAnswer = { errorStepIndex: selectedIdx };

    try {
      const res = await fetch('/api/exercises/attempt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          exerciseId: props.exerciseId,
          externalKey: props.externalKey,
          courseSlug: props.courseSlug,
          unitSlug: props.unitSlug,
          lessonSlug: props.lessonSlug,
          submittedAnswer,
          hintsUsed: hintsShown,
          timeSpentSeconds,
        }),
      });

      const data = await res.json();
      if (data.persisted && data.result) {
        setResult({
          isCorrect: data.result.isCorrect,
          feedback: data.result.feedback || explanation,
        });
      } else {
        // Local verification fallback when unauthenticated or exercise isn't in DB
        let isCorrect = false;
        if (type === 'MULTIPLE_CHOICE') isCorrect = selectedIdx === props.correctIndex;
        if (type === 'TRUE_FALSE') isCorrect = boolVal === props.correctBoolean;
        if (type === 'NUMERIC') {
          const num = Number(textAnswer.replace(',', '.'));
          isCorrect =
            Number.isFinite(num) &&
            typeof props.expectedNumeric === 'number' &&
            Math.abs(num - props.expectedNumeric) <= (props.tolerance ?? 1e-3);
        }
        if (type === 'ERROR_IDENTIFICATION') isCorrect = selectedIdx === props.errorStepIndex;
        setResult({
          isCorrect,
          feedback: isCorrect
            ? explanation || '¡Correcto!'
            : 'Revisá tu planteo o usá una pista progresiva antes de reintentar.',
        });
      }
    } catch {
      setResult({ isCorrect: false, feedback: 'No se pudo enviar el intento.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="my-6 rounded-2xl border border-[var(--glass-border)] bg-[var(--bg-secondary)] p-6 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--accent)]">
            {type.replace(/_/g, ' ')}
          </span>
          <div className="text-sm font-bold text-[var(--text-primary)]">
            <MathRenderer text={prompt} />
          </div>
        </div>
        {hints.length > 0 && hintsShown < hints.length && (
          <button
            type="button"
            onClick={() => setHintsShown((n) => Math.min(hints.length, n + 1))}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 text-[11px] font-bold shrink-0"
          >
            <Lightbulb className="h-3.5 w-3.5" />
            Pista ({hintsShown}/{hints.length})
          </button>
        )}
      </div>

      {hintsShown > 0 && (
        <div className="space-y-2">
          {hints.slice(0, hintsShown).map((hint, idx) => (
            <div
              key={idx}
              className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-[var(--text-secondary)]"
            >
              <strong className="text-amber-600 dark:text-amber-400">Pista {idx + 1}: </strong>
              <MathRenderer text={hint} />
            </div>
          ))}
        </div>
      )}

      {(type === 'MULTIPLE_CHOICE' || type === 'ERROR_IDENTIFICATION') && (
        <div className="space-y-2">
          {options.map((opt, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setSelectedIdx(idx)}
              className={`w-full text-left p-3.5 rounded-xl border text-sm transition-all ${
                selectedIdx === idx
                  ? 'border-[var(--accent)] bg-[var(--border)]'
                  : 'border-[var(--glass-border)] hover:bg-[var(--bg-primary)]'
              }`}
            >
              {type === 'ERROR_IDENTIFICATION' && (
                <span className="font-mono text-xs text-[var(--text-muted)] mr-2">
                  Paso {idx + 1}:
                </span>
              )}
              <MathRenderer text={opt} />
            </button>
          ))}
        </div>
      )}

      {type === 'TRUE_FALSE' && (
        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => setBoolVal(true)}
            className={`flex-1 py-3 rounded-xl border text-sm font-bold ${
              boolVal === true
                ? 'border-[var(--accent)] bg-[var(--border)] text-[var(--accent)]'
                : 'border-[var(--glass-border)]'
            }`}
          >
            Verdadero
          </button>
          <button
            type="button"
            onClick={() => setBoolVal(false)}
            className={`flex-1 py-3 rounded-xl border text-sm font-bold ${
              boolVal === false
                ? 'border-[var(--accent)] bg-[var(--border)] text-[var(--accent)]'
                : 'border-[var(--glass-border)]'
            }`}
          >
            Falso
          </button>
        </div>
      )}

      {type === 'NUMERIC' && (
        <input
          type="text"
          value={textAnswer}
          onChange={(e) => setTextAnswer(e.target.value)}
          placeholder="Ingresá un valor numérico (ej. 3.1416)"
          className="w-full px-4 py-2.5 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-sm font-mono"
        />
      )}

      {type === 'ALGEBRAIC' && (
        <MathEditor
          value={textAnswer}
          onChange={setTextAnswer}
          rows={2}
          compact
          label="Ingresá una expresión algebraica en variable x (ej. (x+1)^2)"
          placeholder="Ej: x^2 + 2*x + 1"
        />
      )}

      {type === 'STEP_ORDERING' && (
        <div className="space-y-2">
          {orderedSteps.map((step, idx) => (
            <div
              key={`${idx}-${step.slice(0, 12)}`}
              className="flex items-center gap-2 p-3 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)]"
            >
              <span className="text-xs font-mono text-[var(--text-muted)] w-6">{idx + 1}.</span>
              <div className="flex-1 text-sm">
                <MathRenderer text={step} />
              </div>
              <div className="flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() => moveStep(idx, -1)}
                  disabled={idx === 0}
                  className="p-1 rounded hover:bg-[var(--bg-tertiary)] disabled:opacity-30"
                  aria-label="Subir paso"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => moveStep(idx, 1)}
                  disabled={idx === orderedSteps.length - 1}
                  className="p-1 rounded hover:bg-[var(--bg-tertiary)] disabled:opacity-30"
                  aria-label="Bajar paso"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {(type === 'OPEN_RESPONSE' || type === 'PROOF' || type === 'COUNTEREXAMPLE') && (
        <MathEditor
          value={textAnswer}
          onChange={setTextAnswer}
          rows={4}
          label="Desarrollá tu respuesta o demostración con notación LaTeX"
        />
      )}

      <div className="flex justify-end">
        <button
          type="button"
          onClick={handleSubmit}
          disabled={submitting}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-bold disabled:opacity-50"
        >
          <Send className="h-3.5 w-3.5" />
          <span>{submitting ? 'Evaluando...' : 'Verificar respuesta'}</span>
        </button>
      </div>

      {result && (
        <div
          className={`flex items-start gap-2.5 p-4 rounded-xl border text-xs ${
            result.isCorrect
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
          }`}
        >
          {result.isCorrect ? (
            <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" />
          ) : (
            <XCircle className="h-5 w-5 shrink-0 mt-0.5" />
          )}
          <div>
            <div className="font-bold mb-0.5">
              {result.isCorrect ? '¡Excelente!' : 'Revisemos este paso'}
            </div>
            <MathRenderer text={result.feedback} />
          </div>
        </div>
      )}
    </div>
  );
}
