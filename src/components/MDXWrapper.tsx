import { compileMDX } from 'next-mdx-remote/rsc';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import React from 'react';
import { normalizeMdxDisplayMath } from '@/lib/content/mdx-math';
import { LessonLivePreview } from '@/components/admin/LessonLivePreview';
import { QuizMultipleChoice } from '@/components/QuizMultipleChoice';
import { SemanticEval } from '@/components/SemanticEval';
import { GeoGebra } from '@/components/GeoGebra';
import { ProtectedVideo } from '@/components/ProtectedVideo';
import Mermaid from '@/components/Mermaid';
import {
  DidacticBlock,
  IntroBlock,
  PriorKnowledgeBlock,
  ProblemSituationBlock,
  DefinitionBlock,
  TheoremBlock,
  LemmaBlock,
  CorollaryBlock,
  ProofBlock,
  ExampleBlock,
  CounterexampleBlock,
  RemarkBlock,
  SynthesisBlock,
  BibliographyBlock,
} from '@/components/learning/DidacticBlocks';
import { ExerciseEngine } from '@/components/learning/ExerciseEngine';
import { StepByStepSolver } from '@/components/learning/StepByStepSolver';
import { CayleyLab } from '@/components/labs/CayleyLab';
import { AnalysisLab } from '@/components/labs/AnalysisLab';
import { GeometryLab } from '@/components/labs/GeometryLab';
import { TopologyLab } from '@/components/labs/TopologyLab';

interface MDXWrapperProps {
  source: string;
}

const components = {
  QuizMultipleChoice,
  SemanticEval,
  GeoGebra,
  ProtectedVideo,
  DidacticBlock,
  IntroBlock,
  PriorKnowledgeBlock,
  ProblemSituationBlock,
  DefinitionBlock,
  TheoremBlock,
  LemmaBlock,
  CorollaryBlock,
  ProofBlock,
  ExampleBlock,
  CounterexampleBlock,
  RemarkBlock,
  SynthesisBlock,
  BibliographyBlock,
  ExerciseEngine,
  StepByStepSolver,
  CayleyLab,
  AnalysisLab,
  GeometryLab,
  TopologyLab,
  h1: (props: React.ComponentPropsWithoutRef<'h1'>) => (
    <h1
      className="text-2xl md:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight mt-6 mb-4 border-b border-[var(--glass-border)] pb-2"
      {...props}
    />
  ),
  h2: (props: React.ComponentPropsWithoutRef<'h2'>) => (
    <h2
      className="text-xl md:text-2xl font-bold text-[var(--text-primary)] tracking-tight mt-8 mb-3"
      {...props}
    />
  ),
  h3: (props: React.ComponentPropsWithoutRef<'h3'>) => (
    <h3
      className="text-base md:text-lg font-bold text-[var(--text-primary)] tracking-tight mt-6 mb-2"
      {...props}
    />
  ),
  p: (props: React.ComponentPropsWithoutRef<'p'>) => (
    <p className="text-[15px] text-[var(--text-secondary)] leading-relaxed mb-4" {...props} />
  ),
  ul: (props: React.ComponentPropsWithoutRef<'ul'>) => (
    <ul className="list-disc pl-6 mb-4 space-y-1.5 text-[var(--text-secondary)]" {...props} />
  ),
  ol: (props: React.ComponentPropsWithoutRef<'ol'>) => (
    <ol className="list-decimal pl-6 mb-4 space-y-1.5 text-[var(--text-secondary)]" {...props} />
  ),
  li: (props: React.ComponentPropsWithoutRef<'li'>) => <li className="text-[15px]" {...props} />,
  blockquote: (props: React.ComponentPropsWithoutRef<'blockquote'>) => (
    <blockquote
      className="border-l-4 border-[var(--accent)] pl-4 italic text-[var(--text-secondary)] my-4 bg-[var(--accent)]/5 py-2 pr-3 rounded-r-xl"
      {...props}
    />
  ),
  code: (props: React.ComponentPropsWithoutRef<'code'>) => (
    <code
      className="bg-[var(--bg-tertiary)] px-1.5 py-0.5 rounded font-mono text-sm text-[var(--accent)] break-words"
      {...props}
    />
  ),
  pre: (props: React.ComponentPropsWithoutRef<'pre'>) => {
    const children = props.children;
    if (
      React.isValidElement<{ className?: string; children?: React.ReactNode }>(children) &&
      children.props.className === 'language-mermaid'
    ) {
      return <Mermaid chart={String(children.props.children || '')} />;
    }
    return (
      <pre
        className="bg-slate-950 text-slate-200 p-4 rounded-xl overflow-x-auto my-4 font-mono text-sm border border-slate-900"
        {...props}
      />
    );
  },
  hr: (props: React.ComponentPropsWithoutRef<'hr'>) => (
    <hr className="border-[var(--glass-border)] my-8" {...props} />
  ),
  table: (props: React.ComponentPropsWithoutRef<'table'>) => (
    <div className="w-full max-w-full overflow-x-auto my-6">
      <table className="w-full text-left border-collapse text-sm" {...props} />
    </div>
  ),
  th: (props: React.ComponentPropsWithoutRef<'th'>) => (
    <th
      className="border-b border-[var(--glass-border)] p-3 font-semibold text-[var(--text-primary)] bg-[var(--bg-primary)]"
      {...props}
    />
  ),
  td: (props: React.ComponentPropsWithoutRef<'td'>) => (
    <td className="border-b border-[var(--glass-border)] p-3 text-[var(--text-secondary)]" {...props} />
  ),
  img: (props: React.ComponentPropsWithoutRef<'img'>) => (
    <span className="my-8 flex flex-col items-center justify-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        alt={props.alt || 'Ilustración matemática'}
        className="rounded-xl max-w-full h-auto bg-white"
        {...props}
      />
      {props.alt && (
        <span className="text-xs text-[var(--text-muted)] mt-3 italic text-center">
          {props.alt}
        </span>
      )}
    </span>
  ),
};

export async function MDXWrapper({ source }: MDXWrapperProps) {
  const normalizedSource = normalizeMdxDisplayMath(source);
  let compiledContent: React.ReactNode = null;
  try {
    const { content } = await compileMDX({
      source: normalizedSource,
      options: {
        parseFrontmatter: true,
        blockJS: false,
        mdxOptions: {
          remarkPlugins: [remarkMath],
          rehypePlugins: [[rehypeKatex, { strict: 'ignore', trust: false }]],
        },
      },
      components,
    });
    compiledContent = content;
  } catch (err) {
    console.error('[MDXWrapper] MDX compile error, using LessonLivePreview fallback:', err);
  }
  return (
    <div className="prose dark:prose-invert max-w-none min-w-0">
      {compiledContent ?? <LessonLivePreview source={normalizedSource} />}
    </div>
  );
}
