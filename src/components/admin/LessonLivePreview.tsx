'use client';

import * as React from 'react';
import { MDXContextProvider } from '@/components/MDXContext';
import { MathRenderer } from '@/components/MathRenderer';
import { QuizMultipleChoice } from '@/components/QuizMultipleChoice';
import { SemanticEval } from '@/components/SemanticEval';
import { GeoGebra } from '@/components/GeoGebra';
import { ProtectedVideo } from '@/components/ProtectedVideo';
import { extractYouTubeId } from '@/lib/media/youtube';
import { normalizeMdxDisplayMath } from '@/lib/content/mdx-math';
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
  type DidacticKind,
} from '@/components/learning/DidacticBlocks';
import { ExerciseEngine, type InteractiveExerciseProps } from '@/components/learning/ExerciseEngine';
import { StepByStepSolver } from '@/components/learning/StepByStepSolver';
import { CayleyLab } from '@/components/labs/CayleyLab';
import { AnalysisLab } from '@/components/labs/AnalysisLab';
import { GeometryLab } from '@/components/labs/GeometryLab';
import { TopologyLab } from '@/components/labs/TopologyLab';

interface LessonLivePreviewProps {
  source: string;
  courseSlug?: string;
}

const DIDACTIC_TAG_MAP: Record<string, DidacticKind> = {
  IntroBlock: 'intro',
  PriorKnowledgeBlock: 'prior_knowledge',
  ProblemSituationBlock: 'problem',
  DefinitionBlock: 'definition',
  TheoremBlock: 'theorem',
  LemmaBlock: 'lemma',
  CorollaryBlock: 'corollary',
  ProofBlock: 'proof',
  ExampleBlock: 'example',
  CounterexampleBlock: 'counterexample',
  RemarkBlock: 'remark',
  SynthesisBlock: 'synthesis',
  BibliographyBlock: 'bibliography',
  DidacticBlock: 'concept',
};

const SELF_CLOSING_COMPONENTS = new Set([
  'QuizMultipleChoice',
  'SemanticEval',
  'GeoGebra',
  'ProtectedVideo',
  'ExerciseEngine',
  'StepByStepSolver',
  'CayleyLab',
  'AnalysisLab',
  'GeometryLab',
  'TopologyLab',
]);

function normalizeYouTubeEmbedUrl(rawUrl: string): string | null {
  try {
    const trimmed = rawUrl.trim();
    const url = new URL(trimmed);
    const host = url.hostname.toLowerCase();

    if (
      (host === 'www.youtube.com' || host === 'youtube.com' || host === 'www.youtube-nocookie.com') &&
      url.pathname.startsWith('/embed/')
    ) {
      return `https://www.youtube-nocookie.com${url.pathname}`;
    }

    if ((host === 'www.youtube.com' || host === 'youtube.com') && url.pathname === '/watch') {
      const vid = url.searchParams.get('v');
      if (vid && /^[a-zA-Z0-9_-]{6,20}$/.test(vid)) {
        return `https://www.youtube-nocookie.com/embed/${vid}`;
      }
    }

    if (host === 'youtu.be') {
      const vid = url.pathname.replace(/^\//, '').split('/')[0];
      if (vid && /^[a-zA-Z0-9_-]{6,20}$/.test(vid)) {
        return `https://www.youtube-nocookie.com/embed/${vid}`;
      }
    }

    return null;
  } catch {
    return null;
  }
}

function safeImageUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const u = new URL(trimmed);
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString();
    return null;
  } catch {
    return null;
  }
}

function parseJsxExpression(expr: string): unknown {
  const trimmed = expr.trim();
  if (trimmed === 'true') return true;
  if (trimmed === 'false') return false;
  if (trimmed === 'null') return null;
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed);

  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'")) ||
    (trimmed.startsWith('`') && trimmed.endsWith('`'))
  ) {
    return trimmed
      .slice(1, -1)
      .replace(/\\n/g, '\n')
      .replace(/\\"/g, '"')
      .replace(/\\'/g, "'")
      .replace(/\\\\/g, '\\');
  }

  try {
    return JSON.parse(trimmed);
  } catch {
    // Handle single-quoted JS string arrays safely without eval
    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      const items: string[] = [];
      let i = 1;
      const inner = trimmed.slice(1, -1);
      i = 0;
      while (i < inner.length) {
        while (i < inner.length && /[\s,]/.test(inner[i])) i++;
        if (i >= inner.length) break;
        const quote = inner[i];
        if (quote === '"' || quote === "'") {
          let buf = '';
          i++;
          while (i < inner.length) {
            if (inner[i] === '\\' && i + 1 < inner.length) {
              buf += inner[i + 1];
              i += 2;
              continue;
            }
            if (inner[i] === quote) {
              i++;
              break;
            }
            buf += inner[i];
            i++;
          }
          items.push(buf);
        } else {
          break;
        }
      }
      if (items.length > 0) return items;
    }
    return trimmed;
  }
}

function parseJsxProps(rawProps: string): Record<string, unknown> {
  const props: Record<string, unknown> = {};
  let i = 0;
  const len = rawProps.length;

  while (i < len) {
    while (i < len && /\s/.test(rawProps[i])) i++;
    if (i >= len) break;

    const nameStart = i;
    while (i < len && /[a-zA-Z0-9_-]/.test(rawProps[i])) i++;
    const name = rawProps.slice(nameStart, i);
    if (!name) {
      i++;
      continue;
    }

    while (i < len && /\s/.test(rawProps[i])) i++;
    if (rawProps[i] !== '=') {
      props[name] = true;
      continue;
    }
    i++; // skip '='
    while (i < len && /\s/.test(rawProps[i])) i++;

    const ch = rawProps[i];
    if (ch === '"' || ch === "'") {
      const quote = ch;
      i++;
      let val = '';
      while (i < len) {
        if (rawProps[i] === '\\' && i + 1 < len) {
          val += rawProps[i + 1];
          i += 2;
          continue;
        }
        if (rawProps[i] === quote) {
          i++;
          break;
        }
        val += rawProps[i];
        i++;
      }
      props[name] = val;
    } else if (ch === '{') {
      i++;
      let depth = 1;
      let inQuote: string | null = null;
      const exprStart = i;
      while (i < len && depth > 0) {
        const cur = rawProps[i];
        if (inQuote) {
          if (cur === '\\' && i + 1 < len) {
            i += 2;
            continue;
          }
          if (cur === inQuote) inQuote = null;
        } else {
          if (cur === '"' || cur === "'" || cur === '`') inQuote = cur;
          else if (cur === '{') depth++;
          else if (cur === '}') depth--;
        }
        i++;
      }
      const expr = rawProps.slice(exprStart, i - 1);
      props[name] = parseJsxExpression(expr);
    } else {
      const valStart = i;
      while (i < len && !/\s/.test(rawProps[i])) i++;
      props[name] = rawProps.slice(valStart, i);
    }
  }

  return props;
}

/**
 * Finds the closing `>` or `/>` of an opening JSX tag respecting quoted strings and `{...}`.
 */
function findTagEnd(input: string, startIdx: number): { endIdx: number; selfClosing: boolean } | null {
  let i = startIdx;
  let braceDepth = 0;
  let inQuote: string | null = null;

  while (i < input.length) {
    const ch = input[i];
    if (inQuote) {
      if (ch === '\\' && i + 1 < input.length) {
        i += 2;
        continue;
      }
      if (ch === inQuote) inQuote = null;
    } else {
      if (ch === '"' || ch === "'" || ch === '`') inQuote = ch;
      else if (ch === '{') braceDepth++;
      else if (ch === '}' && braceDepth > 0) braceDepth--;
      else if (braceDepth === 0 && ch === '/' && input[i + 1] === '>') {
        return { endIdx: i + 2, selfClosing: true };
      } else if (braceDepth === 0 && ch === '>') {
        return { endIdx: i + 1, selfClosing: false };
      }
    }
    i++;
  }
  return null;
}

function renderInlineFormatting(text: string, keyPrefix: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let count = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      parts.push(
        <MathRenderer key={`${keyPrefix}-t-${count++}`} text={text.slice(lastIdx, match.index)} />
      );
    }
    const token = match[0];
    if (token.startsWith('**')) {
      parts.push(
        <strong key={`${keyPrefix}-b-${count++}`} className="font-bold text-[var(--text-primary)]">
          <MathRenderer text={token.slice(2, -2)} />
        </strong>
      );
    } else if (token.startsWith('`')) {
      parts.push(
        <code
          key={`${keyPrefix}-c-${count++}`}
          className="bg-[var(--bg-tertiary)] px-1.5 py-0.5 rounded font-mono text-xs text-[var(--accent)]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else {
      parts.push(
        <em key={`${keyPrefix}-i-${count++}`}>
          <MathRenderer text={token.slice(1, -1)} />
        </em>
      );
    }
    lastIdx = regex.lastIndex;
  }

  if (lastIdx < text.length) {
    parts.push(<MathRenderer key={`${keyPrefix}-end`} text={text.slice(lastIdx)} />);
  }

  return parts;
}

function renderRichBlock(source: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let remaining = source;
  let idx = 0;

  const stripFrontmatter = (s: string) =>
    s.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '');

  if (keyPrefix === 'root') {
    remaining = stripFrontmatter(remaining);
  }

  let cursor = 0;
  const len = remaining.length;

  const flushMarkdown = (chunk: string) => {
    const trimmed = chunk.trim();
    if (!trimmed) return;

    const lines = chunk.split(/\r?\n/);
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      if (!line.trim()) {
        i++;
        continue;
      }

      // Fenced code / mermaid block
      const fenceMatch = line.match(/^```([a-zA-Z0-9_-]*)\s*$/);
      if (fenceMatch) {
        const lang = fenceMatch[1];
        const codeLines: string[] = [];
        i++;
        while (i < lines.length && !/^```\s*$/.test(lines[i])) {
          codeLines.push(lines[i]);
          i++;
        }
        i++; // skip closing fence
        const codeContent = codeLines.join('\n');
        if (lang === 'mermaid') {
          nodes.push(<Mermaid key={`${keyPrefix}-m-${idx++}`} chart={codeContent} />);
        } else {
          nodes.push(
            <pre
              key={`${keyPrefix}-pre-${idx++}`}
              className="bg-slate-950 text-slate-200 p-4 rounded-xl overflow-x-auto my-4 font-mono text-xs border border-slate-900"
            >
              <code>{codeContent}</code>
            </pre>
          );
        }
        continue;
      }

      // Display math block $$ ... $$
      if (line.trim().startsWith('$$')) {
        const mathLines: string[] = [line];
        if (!line.trim().endsWith('$$') || line.trim() === '$$') {
          i++;
          while (i < lines.length) {
            mathLines.push(lines[i]);
            if (lines[i].trim().endsWith('$$')) {
              i++;
              break;
            }
            i++;
          }
        } else {
          i++;
        }
        nodes.push(
          <div key={`${keyPrefix}-dm-${idx++}`} className="my-4">
            <MathRenderer text={mathLines.join('\n')} />
          </div>
        );
        continue;
      }

      // Horizontal rule
      if (/^---+\s*$/.test(line.trim())) {
        nodes.push(<hr key={`${keyPrefix}-hr-${idx++}`} className="border-[var(--glass-border)] my-6" />);
        i++;
        continue;
      }

      // Headings
      const headingMatch = line.match(/^(#{1,4})\s+(.+)$/);
      if (headingMatch) {
        const level = headingMatch[1].length;
        const content = headingMatch[2].trim();
        const k = `${keyPrefix}-h-${idx++}`;
        if (level === 1) {
          nodes.push(
            <h1
              key={k}
              className="text-xl md:text-2xl font-extrabold text-[var(--text-primary)] tracking-tight mt-4 mb-3 border-b border-[var(--glass-border)] pb-2"
            >
              {renderInlineFormatting(content, k)}
            </h1>
          );
        } else if (level === 2) {
          nodes.push(
            <h2 key={k} className="text-lg md:text-xl font-bold text-[var(--text-primary)] mt-6 mb-2">
              {renderInlineFormatting(content, k)}
            </h2>
          );
        } else {
          nodes.push(
            <h3 key={k} className="text-base font-bold text-[var(--text-primary)] mt-4 mb-1.5">
              {renderInlineFormatting(content, k)}
            </h3>
          );
        }
        i++;
        continue;
      }

      // Image ![alt](url)
      const imgMatch = line.trim().match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
      if (imgMatch) {
        const src = safeImageUrl(imgMatch[2]);
        if (src) {
          nodes.push(
            <figure key={`${keyPrefix}-img-${idx++}`} className="my-6 flex flex-col items-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt={imgMatch[1] || 'Ilustración'} className="rounded-xl max-w-full h-auto bg-white" />
              {imgMatch[1] && (
                <figcaption className="text-xs text-[var(--text-muted)] mt-2 italic">
                  {imgMatch[1]}
                </figcaption>
              )}
            </figure>
          );
        }
        i++;
        continue;
      }

      // Blockquote
      if (line.trim().startsWith('>')) {
        const quoteLines: string[] = [];
        while (i < lines.length && lines[i].trim().startsWith('>')) {
          quoteLines.push(lines[i].replace(/^\s*>\s?/, ''));
          i++;
        }
        const k = `${keyPrefix}-bq-${idx++}`;
        nodes.push(
          <blockquote
            key={k}
            className="border-l-4 border-[var(--accent)] pl-4 italic text-[var(--text-secondary)] my-3 bg-[var(--accent)]/5 py-2 pr-3 rounded-r-xl text-sm"
          >
            {renderInlineFormatting(quoteLines.join(' '), k)}
          </blockquote>
        );
        continue;
      }

      // Unordered list
      if (/^\s*[-*]\s+/.test(line)) {
        const items: string[] = [];
        while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
          items.push(lines[i].replace(/^\s*[-*]\s+/, ''));
          i++;
        }
        const k = `${keyPrefix}-ul-${idx++}`;
        nodes.push(
          <ul key={k} className="list-disc pl-6 mb-3 space-y-1 text-sm text-[var(--text-secondary)]">
            {items.map((item, j) => (
              <li key={`${k}-${j}`}>{renderInlineFormatting(item, `${k}-${j}`)}</li>
            ))}
          </ul>
        );
        continue;
      }

      // Ordered list
      if (/^\s*\d+\.\s+/.test(line)) {
        const items: string[] = [];
        while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
          items.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
          i++;
        }
        const k = `${keyPrefix}-ol-${idx++}`;
        nodes.push(
          <ol key={k} className="list-decimal pl-6 mb-3 space-y-1 text-sm text-[var(--text-secondary)]">
            {items.map((item, j) => (
              <li key={`${k}-${j}`}>{renderInlineFormatting(item, `${k}-${j}`)}</li>
            ))}
          </ol>
        );
        continue;
      }

      // Paragraph
      const pLines: string[] = [];
      while (
        i < lines.length &&
        lines[i].trim() !== '' &&
        !lines[i].match(/^```/) &&
        !lines[i].trim().startsWith('$$') &&
        !lines[i].match(/^(#{1,4})\s+/) &&
        !lines[i].trim().startsWith('>') &&
        !/^\s*[-*]\s+/.test(lines[i]) &&
        !/^\s*\d+\.\s+/.test(lines[i]) &&
        !/^---+\s*$/.test(lines[i].trim())
      ) {
        pLines.push(lines[i]);
        i++;
      }
      const k = `${keyPrefix}-p-${idx++}`;
      nodes.push(
        <p key={k} className="text-sm text-[var(--text-secondary)] leading-relaxed mb-3">
          {renderInlineFormatting(pLines.join(' '), k)}
        </p>
      );
    }
  };

  while (cursor < len) {
    // Skip fenced code blocks while scanning for JSX tags
    const nextFence = remaining.indexOf('```', cursor);
    const tagMatchRegex = /<(iframe|[A-Z][a-zA-Z0-9]*)\b/g;
    tagMatchRegex.lastIndex = cursor;
    const tagMatch = tagMatchRegex.exec(remaining);

    if (!tagMatch || (nextFence !== -1 && nextFence < tagMatch.index)) {
      if (nextFence !== -1) {
        const closeFence = remaining.indexOf('```', nextFence + 3);
        if (closeFence !== -1) {
          flushMarkdown(remaining.slice(cursor, closeFence + 3));
          cursor = closeFence + 3;
          continue;
        }
      }
      flushMarkdown(remaining.slice(cursor));
      break;
    }

    const tagName = tagMatch[1];
    const tagStart = tagMatch.index;

    const isKnown =
      tagName === 'iframe' ||
      SELF_CLOSING_COMPONENTS.has(tagName) ||
      Boolean(DIDACTIC_TAG_MAP[tagName]);

    if (!isKnown) {
      flushMarkdown(remaining.slice(cursor, tagStart + tagName.length + 1));
      cursor = tagStart + tagName.length + 1;
      continue;
    }

    const tagEndInfo = findTagEnd(remaining, tagStart + tagName.length + 1);
    if (!tagEndInfo) {
      flushMarkdown(remaining.slice(cursor));
      break;
    }

    flushMarkdown(remaining.slice(cursor, tagStart));

    const propsRaw = remaining.slice(
      tagStart + tagName.length + 1,
      tagEndInfo.selfClosing ? tagEndInfo.endIdx - 2 : tagEndInfo.endIdx - 1
    );
    const parsedProps = parseJsxProps(propsRaw);
    const nodeKey = `${keyPrefix}-cmp-${idx++}`;

    if (tagName === 'iframe') {
      if (!tagEndInfo.selfClosing) {
        const closeIdx = remaining.indexOf('</iframe>', tagEndInfo.endIdx);
        cursor = closeIdx !== -1 ? closeIdx + '</iframe>'.length : tagEndInfo.endIdx;
      } else {
        cursor = tagEndInfo.endIdx;
      }
      const rawSrc = typeof parsedProps.src === 'string' ? parsedProps.src : '';
      const ytId = extractYouTubeId(rawSrc) || (normalizeYouTubeEmbedUrl(rawSrc) ? extractYouTubeId(normalizeYouTubeEmbedUrl(rawSrc)!) : null);
      if (ytId) {
        nodes.push(
          <ProtectedVideo
            key={nodeKey}
            youtubeId={ytId}
            title={typeof parsedProps.title === 'string' ? parsedProps.title : 'Video educativo'}
          />
        );
      } else {
        nodes.push(
          <div
            key={nodeKey}
            className="my-4 p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs text-amber-700 dark:text-amber-300"
          >
            Video pendiente o URL no válida: usá un enlace de YouTube (<code>youtube.com/watch?v=...</code>, <code>youtu.be/...</code> o <code>youtube.com/embed/...</code>).
          </div>
        );
      }
      continue;
    }

    if (SELF_CLOSING_COMPONENTS.has(tagName)) {
      if (tagEndInfo.selfClosing) {
        cursor = tagEndInfo.endIdx;
      } else {
        const closeTag = `</${tagName}>`;
        const closeIdx = remaining.indexOf(closeTag, tagEndInfo.endIdx);
        cursor = closeIdx !== -1 ? closeIdx + closeTag.length : tagEndInfo.endIdx;
      }

      if (tagName === 'QuizMultipleChoice') {
        nodes.push(
          <QuizMultipleChoice
            key={nodeKey}
            question={String(parsedProps.question || 'Pregunta de ejemplo')}
            options={Array.isArray(parsedProps.options) ? parsedProps.options.map(String) : ['Opción A', 'Opción B']}
            correctIndex={typeof parsedProps.correctIndex === 'number' ? parsedProps.correctIndex : 0}
            explanation={String(parsedProps.explanation || '')}
            imageUrl={typeof parsedProps.imageUrl === 'string' ? parsedProps.imageUrl : undefined}
          />
        );
      } else if (tagName === 'SemanticEval') {
        nodes.push(
          <SemanticEval
            key={nodeKey}
            prompt={String(parsedProps.prompt || 'Escribí tu respuesta o demostración...')}
          />
        );
      } else if (tagName === 'ProtectedVideo') {
        nodes.push(
          <ProtectedVideo
            key={nodeKey}
            videoId={String(parsedProps.videoId || '')}
            title={typeof parsedProps.title === 'string' ? parsedProps.title : undefined}
          />
        );
      } else if (tagName === 'GeoGebra') {
        nodes.push(
          <GeoGebra
            key={nodeKey}
            materialId={String(parsedProps.materialId || '')}
            title={typeof parsedProps.title === 'string' ? parsedProps.title : undefined}
            height={
              typeof parsedProps.height === 'number' || typeof parsedProps.height === 'string'
                ? parsedProps.height
                : 420
            }
          />
        );
      } else if (tagName === 'ExerciseEngine') {
        nodes.push(
          <ExerciseEngine
            key={nodeKey}
            type={(parsedProps.type as InteractiveExerciseProps['type']) || 'MULTIPLE_CHOICE'}
            prompt={String(parsedProps.prompt || 'Enunciado del ejercicio')}
            options={Array.isArray(parsedProps.options) ? parsedProps.options.map(String) : undefined}
            stepsToOrder={
              Array.isArray(parsedProps.stepsToOrder) ? parsedProps.stepsToOrder.map(String) : undefined
            }
            hints={Array.isArray(parsedProps.hints) ? parsedProps.hints.map(String) : undefined}
            expectedNumeric={
              typeof parsedProps.expectedNumeric === 'number' ? parsedProps.expectedNumeric : undefined
            }
            expectedExpression={
              typeof parsedProps.expectedExpression === 'string'
                ? parsedProps.expectedExpression
                : undefined
            }
            correctIndex={
              typeof parsedProps.correctIndex === 'number' ? parsedProps.correctIndex : undefined
            }
            correctBoolean={
              typeof parsedProps.correctBoolean === 'boolean' ? parsedProps.correctBoolean : undefined
            }
            errorStepIndex={
              typeof parsedProps.errorStepIndex === 'number' ? parsedProps.errorStepIndex : undefined
            }
            tolerance={typeof parsedProps.tolerance === 'number' ? parsedProps.tolerance : undefined}
            explanation={typeof parsedProps.explanation === 'string' ? parsedProps.explanation : undefined}
          />
        );
      } else if (tagName === 'StepByStepSolver') {
        nodes.push(
          <StepByStepSolver
            key={nodeKey}
            title={typeof parsedProps.title === 'string' ? parsedProps.title : undefined}
            goal={String(parsedProps.goal || 'Demostrá la propiedad paso a paso.')}
            hints={Array.isArray(parsedProps.hints) ? parsedProps.hints.map(String) : undefined}
          />
        );
      } else if (tagName === 'CayleyLab') {
        nodes.push(<CayleyLab key={nodeKey} />);
      } else if (tagName === 'AnalysisLab') {
        nodes.push(<AnalysisLab key={nodeKey} />);
      } else if (tagName === 'GeometryLab') {
        nodes.push(<GeometryLab key={nodeKey} />);
      } else if (tagName === 'TopologyLab') {
        nodes.push(<TopologyLab key={nodeKey} />);
      }
      continue;
    }

    // Paired didactic blocks
    const closeTag = `</${tagName}>`;
    let innerContent = '';
    if (tagEndInfo.selfClosing) {
      cursor = tagEndInfo.endIdx;
    } else {
      const closeIdx = remaining.indexOf(closeTag, tagEndInfo.endIdx);
      if (closeIdx !== -1) {
        innerContent = remaining.slice(tagEndInfo.endIdx, closeIdx);
        cursor = closeIdx + closeTag.length;
      } else {
        innerContent = remaining.slice(tagEndInfo.endIdx);
        cursor = len;
      }
    }

    const blockProps = {
      title: typeof parsedProps.title === 'string' ? parsedProps.title : undefined,
      collapsible: typeof parsedProps.collapsible === 'boolean' ? parsedProps.collapsible : undefined,
      defaultOpen: typeof parsedProps.defaultOpen === 'boolean' ? parsedProps.defaultOpen : undefined,
    };
    const renderedChildren = renderRichBlock(innerContent, `${nodeKey}-in`);

    switch (tagName) {
      case 'IntroBlock':
        nodes.push(<IntroBlock key={nodeKey} {...blockProps}>{renderedChildren}</IntroBlock>);
        break;
      case 'PriorKnowledgeBlock':
        nodes.push(<PriorKnowledgeBlock key={nodeKey} {...blockProps}>{renderedChildren}</PriorKnowledgeBlock>);
        break;
      case 'ProblemSituationBlock':
        nodes.push(<ProblemSituationBlock key={nodeKey} {...blockProps}>{renderedChildren}</ProblemSituationBlock>);
        break;
      case 'DefinitionBlock':
        nodes.push(<DefinitionBlock key={nodeKey} {...blockProps}>{renderedChildren}</DefinitionBlock>);
        break;
      case 'TheoremBlock':
        nodes.push(<TheoremBlock key={nodeKey} {...blockProps}>{renderedChildren}</TheoremBlock>);
        break;
      case 'LemmaBlock':
        nodes.push(<LemmaBlock key={nodeKey} {...blockProps}>{renderedChildren}</LemmaBlock>);
        break;
      case 'CorollaryBlock':
        nodes.push(<CorollaryBlock key={nodeKey} {...blockProps}>{renderedChildren}</CorollaryBlock>);
        break;
      case 'ProofBlock':
        nodes.push(<ProofBlock key={nodeKey} {...blockProps}>{renderedChildren}</ProofBlock>);
        break;
      case 'ExampleBlock':
        nodes.push(<ExampleBlock key={nodeKey} {...blockProps}>{renderedChildren}</ExampleBlock>);
        break;
      case 'CounterexampleBlock':
        nodes.push(<CounterexampleBlock key={nodeKey} {...blockProps}>{renderedChildren}</CounterexampleBlock>);
        break;
      case 'RemarkBlock':
        nodes.push(<RemarkBlock key={nodeKey} {...blockProps}>{renderedChildren}</RemarkBlock>);
        break;
      case 'SynthesisBlock':
        nodes.push(<SynthesisBlock key={nodeKey} {...blockProps}>{renderedChildren}</SynthesisBlock>);
        break;
      case 'BibliographyBlock':
        nodes.push(<BibliographyBlock key={nodeKey} {...blockProps}>{renderedChildren}</BibliographyBlock>);
        break;
      default:
        nodes.push(
          <DidacticBlock
            key={nodeKey}
            kind={(parsedProps.kind as DidacticKind) || 'concept'}
            {...blockProps}
          >
            {renderedChildren}
          </DidacticBlock>
        );
        break;
    }
  }

  return nodes;
}

export function LessonLivePreview({ source, courseSlug = 'preview' }: LessonLivePreviewProps) {
  const normalizedSource = React.useMemo(() => normalizeMdxDisplayMath(source), [source]);
  const renderedNodes = React.useMemo(
    () => renderRichBlock(normalizedSource, 'root'),
    [normalizedSource]
  );

  return (
    <MDXContextProvider courseId={courseSlug} unitId="preview" topicId="preview" content={source}>
      <div className="min-w-0 max-w-none space-y-1">
        {renderedNodes.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)] italic py-6 text-center">
            Escribí contenido o usá los botones superiores para insertar componentes y verlos en vivo aquí.
          </p>
        ) : (
          renderedNodes
        )}
      </div>
    </MDXContextProvider>
  );
}
