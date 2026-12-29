import { describe, it, expect } from 'vitest';
import { cosineSimilarity, lexicalScore, tokenizeForSearch } from '@/lib/ai/rag';

describe('Hybrid RAG Retrieval Utilities', () => {
  it('computes cosine similarity correctly', () => {
    expect(cosineSimilarity([1, 0], [1, 0])).toBeCloseTo(1, 5);
    expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0, 5);
    expect(cosineSimilarity([], [1, 0])).toBe(0);
  });

  it('scores Spanish math terms accurately using normalized tokenization', () => {
    const q = tokenizeForSearch('¿Qué es una operación binaria y clausura?');
    const docRelevant = tokenizeForSearch('Definición: Una operación binaria satisface clausura algebraica.');
    const docOther = tokenizeForSearch('Curvas parametrizadas en el espacio tridimensional.');

    expect(lexicalScore(q, docRelevant)).toBeGreaterThan(lexicalScore(q, docOther));
  });
});
