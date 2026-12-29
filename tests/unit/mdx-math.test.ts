import { describe, it, expect } from 'vitest';
import katex from 'katex';
import { serialize } from 'next-mdx-remote/serialize';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { normalizeMdxDisplayMath } from '@/lib/content/mdx-math';

describe('normalizeMdxDisplayMath', () => {
  it('normalizes the single-line bounded functions formula with trailing period into a block display equation', () => {
    const input = [
      'Para comenzar, trabajaremos con el conjunto de funciones acotadas.',
      'Denotaremos este conjunto por $B[a, b]$, es decir,',
      '',
      '$$ B[a, b] = {f | \\text{ para algún } M \\in R, |f(x)| \\leq M \\text{ para todo } x \\in [a, b]} $$.',
      '',
      'En particular, si $f \\in B[a, b]$, entonces $f(x)$ está definida.',
    ].join('\n');

    const normalized = normalizeMdxDisplayMath(input);

    expect(normalized).toContain(
      '$$\nB[a, b] = {f | \\text{ para algún } M \\in R, |f(x)| \\leq M \\text{ para todo } x \\in [a, b]}.\n$$'
    );
    expect(normalized).not.toContain('$$.');

    // Confirm the inner math expression renders cleanly in KaTeX display mode
    const match = normalized.match(/\$\$\n([\s\S]*?)\n\$\$/);
    expect(match).not.toBeNull();
    const html = katex.renderToString(match![1], {
      displayMode: true,
      throwOnError: false,
      strict: 'ignore',
      trust: false,
    });
    expect(html).toContain('katex-display');
  });

  it('normalizes single-line $$ E = mc^2 $$ into multi-line display block', () => {
    const normalized = normalizeMdxDisplayMath('Antes\n\n$$ E = mc^2 $$\n\nDespués');
    expect(normalized).toBe('Antes\n\n$$\nE = mc^2\n$$\n\nDespués');
  });

  it('preserves multi-line aligned display math blocks', () => {
    const input = '$$\n\\begin{aligned}\nf(x) &= x^2 \\\\\nf\'(x) &= 2x\n\\end{aligned}\n$$';
    const normalized = normalizeMdxDisplayMath(input);
    expect(normalized).toBe(input);
  });

  it('normalizes LaTeX bracket display math \\[ ... \\] with trailing punctuation', () => {
    const normalized = normalizeMdxDisplayMath('Ecuación:\n\\[ x^2 + y^2 = r^2 \\].\nSiguiente.');
    expect(normalized).toBe('Ecuación:\n\n$$\nx^2 + y^2 = r^2.\n$$\n\nSiguiente.');
  });

  it('does not alter frontmatter, fenced code blocks, inline code, JSX props, inline math, or escaped dollars', () => {
    const input = [
      '---',
      'title: "$$ no tocar $$"',
      '---',
      '',
      'Precio: \\$100 y variable $x + 1$.',
      'Código inline: `$$ a + b $$`.',
      '<QuizMultipleChoice question="¿Cuánto vale $$x$$?" options={["$1$", "$2$"]} />',
      '```latex',
      '$$ no_normalizar $$',
      '```',
      '',
      '$$ x = 1 $$',
    ].join('\n');

    const normalized = normalizeMdxDisplayMath(input);

    expect(normalized).toContain('title: "$$ no tocar $$"');
    expect(normalized).toContain('Precio: \\$100 y variable $x + 1$.');
    expect(normalized).toContain('Código inline: `$$ a + b $$`.');
    expect(normalized).toContain(
      '<QuizMultipleChoice question="¿Cuánto vale $$x$$?" options={["$1$", "$2$"]} />'
    );
    expect(normalized).toContain('```latex\n$$ no_normalizar $$\n```');
    expect(normalized).toContain('$$\nx = 1\n$$');
  });

  it('preserves blockquote prefix for blockquoted display math', () => {
    const normalized = normalizeMdxDisplayMath('> $$ a + b = c $$');
    expect(normalized).toBe('> $$\n> a + b = c\n> $$');
  });

  it('converts inline \\( ... \\) math to $ ... $ without touching code blocks or inline code', () => {
    const input = [
      'La función \\(\\chi_{\\mathbb{Q}}(x)\\) en \\([x_{i-1},x_i]\\).',
      'Código inline: `\\(no_tocar\\)`.',
      '```latex',
      '\\(tampoco_tocar\\)',
      '```',
    ].join('\n');

    const normalized = normalizeMdxDisplayMath(input);
    expect(normalized).toContain('La función $\\chi_{\\mathbb{Q}}(x)$ en $[x_{i-1},x_i]$.');
    expect(normalized).toContain('Código inline: `\\(no_tocar\\)`.');
    expect(normalized).toContain('```latex\n\\(tampoco_tocar\\)\n```');
  });

  it('normalizes didactic block opening and closing tags and compiles a full Riemann lesson with MDX', async () => {
    const lesson = [
      '<IntroBlock>En esta lección abordaremos el desarrollo básico de la integral de Riemann.',
      '</IntroBlock>',
      '',
      '# Definiciones básicas',
      '',
      'Denotaremos este conjunto por $B[a, b]$, es decir,',
      '',
      '$$ B[a, b] = {f | \\text{ para algún } M ∈ R, |f(x)| ≤ M \\text{ para todo } x ∈ [a, b]} $$.',
      '',
      '<ExampleBlock title="Ejemplo resuelto">',
      'Para \\(x \\in [0,1]\\), sea',
      '\\[',
      'f(x)=',
      '\\begin{cases}',
      '\\dfrac{1}{x}, & \\text{si } x\\neq 0,\\\\[6pt]',
      '0, & \\text{si } x=0.',
      '\\end{cases}',
      '\\]',
      'Esta función es \\(\\chi_{\\mathbb{Q}}(x)\\) en \\([x_{i-1},x_i]\\).',
      '</ExampleBlock>',
      '',
      '<DefinitionBlock>',
      'Sea \\(f\\in B[a,b]\\).',
      '\\[',
      'P=\\{x_0,x_1,\\ldots,x_n\\},',
      '\\]',
      '</DefinitionBlock>',
    ].join('\n');

    const normalized = normalizeMdxDisplayMath(lesson);
    expect(normalized).toContain('<IntroBlock>\n\nEn esta lección');
    expect(normalized).toContain('$\\chi_{\\mathbb{Q}}(x)$');

    const compiled = await serialize(normalized, {
      parseFrontmatter: true,
      mdxOptions: {
        remarkPlugins: [remarkMath],
        rehypePlugins: [[rehypeKatex, { strict: 'ignore', trust: false }]],
      },
    });
    expect(compiled.compiledSource.length).toBeGreaterThan(0);
  });
});
