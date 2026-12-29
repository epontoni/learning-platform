import { describe, it, expect } from 'vitest';
import {
  extractDidacticBlocksAndResources,
  extractExercisesFromMdx,
  chunkTextForRag,
  parseAllCoursesFromFilesystem,
} from '@/lib/content/markdown-parser';

describe('Markdown Parser & Migration Integrity', () => {
  it('extracts definitions, theorems, proofs and examples from markdown', () => {
    const sample = `
## Definición de grupo
Un grupo es un par $(G, *)$ con asociatividad, neutro e inversos.

## Teorema de unicidad del neutro
El elemento neutro es único.

## Demostración
Si $e$ y $e'$ son neutros, entonces $e = e * e' = e'$.
`;
    const { blocks, mathResources } = extractDidacticBlocksAndResources(sample);
    expect(blocks.length).toBe(3);
    expect(mathResources.map((r) => r.kind)).toEqual(['DEFINITION', 'THEOREM', 'PROOF']);
  });

  it('extracts QuizMultipleChoice and SemanticEval components from MDX', () => {
    const sample = `
<QuizMultipleChoice
  question="¿Cuánto es $i^2$?"
  options={["-1", "1", "i"]}
  correctIndex={0}
  explanation="Por definición $i^2 = -1$."
/>
<SemanticEval prompt="Demuestra que el neutro de un grupo es único." />
`;
    const exercises = extractExercisesFromMdx('vc', 'u1', 't1', 'ADVANCED', sample);
    expect(exercises).toHaveLength(2);
    expect(exercises[0].type).toBe('MULTIPLE_CHOICE');
    expect(exercises[1].type).toBe('OPEN_RESPONSE');
  });

  it('chunks content for RAG deterministically', () => {
    const chunks = chunkTextForRag('Curso Test — Unidad 1', 'Párrafo uno.\n\nPárrafo dos.');
    expect(chunks.length).toBe(1);
    expect(chunks[0].contentHash).toHaveLength(64);
  });

  it('parses all 7 real courses and 110 MDX files in content/cursos without errors', async () => {
    const result = await parseAllCoursesFromFilesystem();
    expect(result.errors).toEqual([]);
    expect(result.courses.length).toBe(7);
    const totalLessons = result.courses.reduce(
      (sum, c) => sum + c.units.reduce((us, u) => us + u.lessons.length, 0),
      0
    );
    expect(totalLessons).toBe(110);
  });
});
