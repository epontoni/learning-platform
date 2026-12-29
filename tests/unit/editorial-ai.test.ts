import { describe, it, expect } from 'vitest';
import {
  stripOuterMarkdownFence,
  buildEditorialSystemInstruction,
} from '@/lib/ai/editorial-assistant';

describe('editorial-assistant helpers', () => {
  it('strips outer mdx/latex code fences without touching inner mermaid fences', () => {
    const wrapped = [
      '```mdx',
      '# Título',
      '',
      '```mermaid',
      'flowchart LR',
      '  A --> B',
      '```',
      '',
      '$$',
      'x^2 + 1 = 0',
      '$$',
      '```',
    ].join('\n');

    const result = stripOuterMarkdownFence(wrapped);
    expect(result.startsWith('# Título')).toBe(true);
    expect(result).toContain('```mermaid\nflowchart LR\n  A --> B\n```');
    expect(result.endsWith('$$')).toBe(true);
  });

  it('leaves plain MDX text unchanged', () => {
    const plain = 'Sea $f \\in B[a, b]$, entonces $|f(x)| \\leq M$.';
    expect(stripOuterMarkdownFence(plain)).toBe(plain);
  });

  it('builds tailored instructions for format_latex, structure_mdx, create_exercise, and custom modes', () => {
    const fmt = buildEditorialSystemInstruction({
      mode: 'format_latex',
      courseTitle: 'Análisis Real',
      lessonTitle: 'Funciones Acotadas',
      currentLessonContent: 'Contenido base',
    });
    expect(fmt).toContain('FORMATEAR EN LATEX');
    expect(fmt).toContain('\\mathbb{R}');
    expect(fmt).toContain('Análisis Real');
    expect(fmt).toContain('Funciones Acotadas');

    const struct = buildEditorialSystemInstruction({ mode: 'structure_mdx' });
    expect(struct).toContain('DefinitionBlock');
    expect(struct).toContain('TheoremBlock');

    const ex = buildEditorialSystemInstruction({ mode: 'create_exercise' });
    expect(ex).toContain('QuizMultipleChoice');
    expect(ex).toContain('ExerciseEngine');

    const custom = buildEditorialSystemInstruction({ mode: 'custom' });
    expect(custom).toContain('ASISTENTE EDITORIAL GENERAL');
  });
});
