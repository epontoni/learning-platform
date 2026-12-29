'use client';

import * as React from 'react';
import { useMDXContext } from './MDXContext';
import { useProgress } from '@/hooks/useProgress';
import { Check, X, Award, HelpCircle } from 'lucide-react';
import { MathRenderer } from '@/components/MathRenderer';
import { playCorrectSound, playWrongSound } from '@/utils/celebration';

interface QuizMultipleChoiceProps {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  imageUrl?: string;
}

export function QuizMultipleChoice({
  question = '',
  options = [],
  correctIndex = 0,
  explanation = '',
  imageUrl = '',
}: QuizMultipleChoiceProps) {
  const { courseId, unitId, topicId } = useMDXContext();
  const { getTopicProgress, updateQuizScore, markCompleted } = useProgress();

  const savedScore = getTopicProgress(courseId, unitId, topicId)?.quizScore;
  const [selectedIdx, setSelectedIdx] = React.useState<number | null>(
    savedScore === 100 ? correctIndex : null
  );
  const [submitted, setSubmitted] = React.useState(savedScore === 100);
  const startedAtRef = React.useRef<number>(0);

  React.useEffect(() => {
    startedAtRef.current = Date.now();
  }, []);

  const handleSubmit = () => {
    if (selectedIdx === null) return;
    setSubmitted(true);
    const isCorrect = selectedIdx === correctIndex;
    const score = isCorrect ? 100 : 0;
    updateQuizScore(courseId, unitId, topicId, score);

    const timeSpentSeconds =
      startedAtRef.current > 0 ? Math.round((Date.now() - startedAtRef.current) / 1000) : 0;

    // Persist attempt server-side when authenticated
    void fetch('/api/exercises/attempt', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        courseSlug: courseId,
        unitSlug: unitId,
        lessonSlug: topicId,
        submittedAnswer: { selectedIndex: selectedIdx },
        isCorrectOverride: isCorrect,
        feedbackOverride: explanation,
        timeSpentSeconds,
      }),
    }).catch(() => {
      // unauthenticated or offline
    });

    if (isCorrect) {
      markCompleted(courseId, unitId, topicId, true);
      playCorrectSound();
    } else {
      playWrongSound();
    }
  };

  const handleReset = () => {
    setSelectedIdx(null);
    setSubmitted(false);
    startedAtRef.current = Date.now();
  };

  return (
    <div className="my-8 p-6 bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl">
      <div className="flex items-start space-x-3 mb-4">
        <HelpCircle className="h-6 w-6 text-[var(--accent)] shrink-0 mt-0.5" />
        <h3 className="text-base md:text-lg font-semibold text-[var(--text-primary)] flex-1">
          <MathRenderer text={question} />
        </h3>
      </div>

      {imageUrl && (
        <div className="mb-4 rounded-xl overflow-hidden border border-[var(--glass-border)] max-h-[250px] flex items-center justify-center bg-[var(--bg-primary)] p-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imageUrl}
            alt="Ilustración del cuestionario"
            className="max-h-[230px] w-auto object-contain rounded-lg"
          />
        </div>
      )}

      <div className="space-y-3 mb-5">
        {options.map((option, idx) => {
          let optionStyle =
            'border-[var(--glass-border)] hover:bg-[var(--bg-primary)]';
          let icon = null;

          if (selectedIdx === idx) {
            optionStyle = 'border-[var(--accent)] bg-[var(--border)]';
          }

          if (submitted) {
            if (idx === correctIndex) {
              optionStyle =
                'border-emerald-500 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300';
              icon = <Check className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" />;
            } else if (selectedIdx === idx) {
              optionStyle =
                'border-rose-500 bg-rose-500/10 text-rose-800 dark:text-rose-300';
              icon = <X className="h-5 w-5 text-rose-600 dark:text-rose-400 shrink-0" />;
            } else {
              optionStyle = 'border-[var(--glass-border)] opacity-60';
            }
          }

          return (
            <button
              key={idx}
              type="button"
              disabled={submitted}
              onClick={() => setSelectedIdx(idx)}
              className={`w-full text-left p-4 border rounded-xl flex items-center justify-between gap-3 transition-all duration-200 font-medium text-sm ${optionStyle}`}
            >
              <span>
                <MathRenderer text={option} />
              </span>
              {icon}
            </button>
          );
        })}
      </div>

      {!submitted ? (
        <button
          type="button"
          onClick={handleSubmit}
          disabled={selectedIdx === null}
          className="w-full py-3 px-4 bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:bg-[var(--bg-tertiary)] disabled:text-[var(--text-muted)] text-white font-semibold rounded-xl transition-all duration-200 text-sm"
        >
          Verificar Respuesta
        </button>
      ) : (
        <div className="space-y-4">
          <div
            className={`p-4 rounded-xl border ${
              selectedIdx === correctIndex
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-300'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-800 dark:text-rose-300'
            }`}
          >
            <p className="font-bold flex items-center gap-2 mb-1 text-sm">
              {selectedIdx === correctIndex ? (
                <>
                  <Award className="h-5 w-5 text-emerald-500" />
                  <span>¡Correcto!</span>
                </>
              ) : (
                <span>Incorrecto. Inténtalo de nuevo.</span>
              )}
            </p>
            <div className="text-sm opacity-90">
              <MathRenderer text={explanation} />
            </div>
          </div>
          {selectedIdx !== correctIndex && (
            <button
              type="button"
              onClick={handleReset}
              className="w-full py-2.5 px-4 bg-[var(--bg-tertiary)] hover:bg-[var(--border)] text-[var(--text-primary)] font-semibold rounded-xl transition-all duration-200 text-sm"
            >
              Volver a Intentar
            </button>
          )}
        </div>
      )}
    </div>
  );
}
