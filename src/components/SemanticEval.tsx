'use client';

import * as React from 'react';
import { useMDXContext } from './MDXContext';
import { useProgress } from '@/hooks/useProgress';
import { Brain, Loader2, CheckCircle2, AlertTriangle, Send } from 'lucide-react';
import { MathRenderer } from '@/components/MathRenderer';
import { MathEditor } from '@/components/math/MathEditor';

interface SemanticEvalProps {
  prompt: string;
}

interface EvalResponse {
  passed: boolean;
  feedback: string;
}

export function SemanticEval({ prompt }: SemanticEvalProps) {
  const { courseId, unitId, topicId, content } = useMDXContext();
  const { markCompleted } = useProgress();

  const [value, setValue] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [result, setResult] = React.useState<EvalResponse | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const startedAtRef = React.useRef<number>(0);

  React.useEffect(() => {
    startedAtRef.current = Date.now();
  }, []);

  const handleEvaluate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!value.trim()) return;

    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: value,
          context: content,
          courseSlug: courseId,
          unitSlug: unitId,
          lessonSlug: topicId,
          mode: 'eval',
          promptObjective: prompt,
        }),
      });

      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}));
        throw new Error(
          errJson.error || 'La evaluación por IA falló. Verificá que GEMINI_API_KEY esté configurada.'
        );
      }

      const data = await response.json();

      let parsedResult: EvalResponse;
      try {
        if (typeof data.message === 'string') {
          parsedResult = JSON.parse(data.message) as EvalResponse;
        } else {
          parsedResult = data.message as EvalResponse;
        }
      } catch {
        parsedResult = {
          passed: Boolean(data.passed),
          feedback:
            typeof data.message === 'string'
              ? data.message
              : 'No se pudo analizar el formato de evaluación.',
        };
      }

      setResult(parsedResult);

      // Persist semantic evaluation attempt in DB when logged in
      void fetch('/api/exercises/attempt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseSlug: courseId,
          unitSlug: unitId,
          lessonSlug: topicId,
          submittedAnswer: { response: value },
          isCorrectOverride: Boolean(parsedResult.passed),
          feedbackOverride: parsedResult.feedback,
          timeSpentSeconds: Math.round((Date.now() - startedAtRef.current) / 1000),
        }),
      }).catch(() => {
        // ignore if unauthenticated
      });

      if (parsedResult.passed) {
        markCompleted(courseId, unitId, topicId, true);
      }
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Error de red al intentar conectar con el tutor de IA.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="my-8 p-6 bg-[var(--bg-primary)]/60 border border-[var(--glass-border)] rounded-2xl space-y-4">
      <div className="flex items-start space-x-3">
        <Brain className="h-6 w-6 text-[var(--accent)] shrink-0 mt-0.5" />
        <div>
          <h3 className="text-base md:text-lg font-semibold text-[var(--text-primary)]">
            Evaluación Conceptual de IA
          </h3>
          <div className="text-sm text-[var(--text-secondary)] mt-1">
            <MathRenderer text={prompt} />
          </div>
        </div>
      </div>

      <form onSubmit={handleEvaluate} className="space-y-4">
        <MathEditor
          value={value}
          onChange={setValue}
          rows={5}
          label="Escribí tu justificación o demostración (admite LaTeX)"
          placeholder="Desarrollá tu razonamiento paso a paso usando lógica formal, cuantificadores y propiedades..."
        />

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={loading || !value.trim()}
            className="flex items-center space-x-2 py-2.5 px-5 bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:bg-[var(--bg-tertiary)] disabled:text-[var(--text-muted)] text-white font-semibold rounded-xl transition-all duration-200 text-xs"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Evaluando con IA...</span>
              </>
            ) : (
              <>
                <Send className="h-4 w-4" />
                <span>Enviar para Evaluación</span>
              </>
            )}
          </button>
        </div>
      </form>

      {error && (
        <div className="p-4 border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 rounded-xl text-xs">
          {error}
        </div>
      )}

      {result && (
        <div
          className={`p-5 border rounded-xl transition-all duration-300 ${
            result.passed
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-300'
              : 'bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-300'
          }`}
        >
          <div className="flex items-start space-x-3">
            {result.passed ? (
              <CheckCircle2 className="h-6 w-6 text-emerald-500 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="h-6 w-6 text-amber-500 shrink-0 mt-0.5" />
            )}
            <div>
              <h4 className="font-bold text-sm mb-1">
                {result.passed ? 'Demostración Aprobada' : 'Demostración con Observaciones Lógicas'}
              </h4>
              <div className="text-sm opacity-90 leading-relaxed">
                <MathRenderer text={result.feedback} />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
