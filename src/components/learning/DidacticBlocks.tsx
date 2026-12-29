'use client';

import * as React from 'react';
import {
  BookOpen,
  Lightbulb,
  AlertCircle,
  Sparkles,
  CheckSquare,
  Compass,
  FileText,
  Bookmark,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

export type DidacticKind =
  | 'intro'
  | 'prior_knowledge'
  | 'problem'
  | 'concept'
  | 'definition'
  | 'theorem'
  | 'lemma'
  | 'corollary'
  | 'proof'
  | 'example'
  | 'counterexample'
  | 'remark'
  | 'activity'
  | 'synthesis'
  | 'bibliography';

const STYLE_MAP: Record<
  DidacticKind,
  { label: string; border: string; bg: string; badge: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  intro: { label: 'Introducción', border: 'border-indigo-500/30', bg: 'bg-indigo-500/5', badge: 'text-indigo-600 dark:text-indigo-400', Icon: Compass },
  prior_knowledge: { label: 'Conocimientos previos', border: 'border-sky-500/30', bg: 'bg-sky-500/5', badge: 'text-sky-600 dark:text-sky-400', Icon: BookOpen },
  problem: { label: 'Situación problemática', border: 'border-amber-500/30', bg: 'bg-amber-500/5', badge: 'text-amber-600 dark:text-amber-400', Icon: AlertCircle },
  concept: { label: 'Desarrollo conceptual', border: 'border-[var(--glass-border)]', bg: 'bg-[var(--bg-primary)]/50', badge: 'text-[var(--accent)]', Icon: FileText },
  definition: { label: 'Definición', border: 'border-violet-500/40', bg: 'bg-violet-500/5', badge: 'text-violet-600 dark:text-violet-400', Icon: Bookmark },
  theorem: { label: 'Teorema', border: 'border-indigo-600/40', bg: 'bg-indigo-600/5', badge: 'text-indigo-700 dark:text-indigo-300', Icon: Sparkles },
  lemma: { label: 'Lema', border: 'border-blue-500/40', bg: 'bg-blue-500/5', badge: 'text-blue-600 dark:text-blue-400', Icon: Sparkles },
  corollary: { label: 'Corolario', border: 'border-cyan-500/40', bg: 'bg-cyan-500/5', badge: 'text-cyan-600 dark:text-cyan-400', Icon: Sparkles },
  proof: { label: 'Demostración', border: 'border-slate-500/40', bg: 'bg-slate-500/5', badge: 'text-slate-600 dark:text-slate-300', Icon: CheckSquare },
  example: { label: 'Ejemplo', border: 'border-emerald-500/35', bg: 'bg-emerald-500/5', badge: 'text-emerald-600 dark:text-emerald-400', Icon: Lightbulb },
  counterexample: { label: 'Contraejemplo', border: 'border-rose-500/35', bg: 'bg-rose-500/5', badge: 'text-rose-600 dark:text-rose-400', Icon: AlertCircle },
  remark: { label: 'Observación', border: 'border-amber-500/35', bg: 'bg-amber-500/5', badge: 'text-amber-600 dark:text-amber-400', Icon: AlertCircle },
  activity: { label: 'Actividad interactiva', border: 'border-fuchsia-500/35', bg: 'bg-fuchsia-500/5', badge: 'text-fuchsia-600 dark:text-fuchsia-400', Icon: Compass },
  synthesis: { label: 'Síntesis', border: 'border-teal-500/35', bg: 'bg-teal-500/5', badge: 'text-teal-600 dark:text-teal-400', Icon: CheckSquare },
  bibliography: { label: 'Bibliografía', border: 'border-slate-400/30', bg: 'bg-slate-500/5', badge: 'text-slate-600 dark:text-slate-400', Icon: BookOpen },
};

export interface DidacticBlockProps {
  kind: DidacticKind;
  title?: string;
  collapsible?: boolean;
  defaultOpen?: boolean;
  children: React.ReactNode;
}

export function DidacticBlock({
  kind,
  title,
  collapsible = kind === 'proof',
  defaultOpen = kind !== 'proof',
  children,
}: DidacticBlockProps) {
  const [open, setOpen] = React.useState(defaultOpen);
  const style = STYLE_MAP[kind] || STYLE_MAP.concept;
  const Icon = style.Icon;

  return (
    <div className={`my-6 rounded-2xl border-l-4 border ${style.border} ${style.bg} overflow-hidden`}>
      <div
        className={`flex items-center justify-between px-5 py-3 ${collapsible ? 'cursor-pointer select-none' : ''}`}
        onClick={() => collapsible && setOpen((v) => !v)}
      >
        <div className={`flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider ${style.badge}`}>
          <Icon className="h-4 w-4 shrink-0" />
          <span>{title ? `${style.label}: ${title}` : style.label}</span>
        </div>
        {collapsible && (
          <button
            type="button"
            className="text-xs font-semibold text-[var(--text-muted)] flex items-center gap-1"
            aria-label={open ? 'Ocultar' : 'Mostrar'}
          >
            <span>{open ? 'Ocultar' : 'Ver'}</span>
            {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        )}
      </div>
      {open && (
        <div className="px-5 pb-4 pt-1 text-sm text-[var(--text-primary)] leading-relaxed">
          {children}
          {kind === 'proof' && (
            <div className="text-right text-xs font-serif text-[var(--text-muted)] mt-2">∎</div>
          )}
        </div>
      )}
    </div>
  );
}

export const IntroBlock = (p: Omit<DidacticBlockProps, 'kind'>) => <DidacticBlock kind="intro" {...p} />;
export const PriorKnowledgeBlock = (p: Omit<DidacticBlockProps, 'kind'>) => <DidacticBlock kind="prior_knowledge" {...p} />;
export const ProblemSituationBlock = (p: Omit<DidacticBlockProps, 'kind'>) => <DidacticBlock kind="problem" {...p} />;
export const DefinitionBlock = (p: Omit<DidacticBlockProps, 'kind'>) => <DidacticBlock kind="definition" {...p} />;
export const TheoremBlock = (p: Omit<DidacticBlockProps, 'kind'>) => <DidacticBlock kind="theorem" {...p} />;
export const LemmaBlock = (p: Omit<DidacticBlockProps, 'kind'>) => <DidacticBlock kind="lemma" {...p} />;
export const CorollaryBlock = (p: Omit<DidacticBlockProps, 'kind'>) => <DidacticBlock kind="corollary" {...p} />;
export const ProofBlock = (p: Omit<DidacticBlockProps, 'kind'>) => <DidacticBlock kind="proof" {...p} />;
export const ExampleBlock = (p: Omit<DidacticBlockProps, 'kind'>) => <DidacticBlock kind="example" {...p} />;
export const CounterexampleBlock = (p: Omit<DidacticBlockProps, 'kind'>) => <DidacticBlock kind="counterexample" {...p} />;
export const RemarkBlock = (p: Omit<DidacticBlockProps, 'kind'>) => <DidacticBlock kind="remark" {...p} />;
export const SynthesisBlock = (p: Omit<DidacticBlockProps, 'kind'>) => <DidacticBlock kind="synthesis" {...p} />;
export const BibliographyBlock = (p: Omit<DidacticBlockProps, 'kind'>) => <DidacticBlock kind="bibliography" {...p} />;
