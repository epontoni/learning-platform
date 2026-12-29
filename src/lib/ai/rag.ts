import { GoogleGenAI } from '@google/genai';
import { prisma, isDatabaseConfigured } from '@/lib/db/prisma';

export interface RetrievedCitation {
  sourceLabel: string;
  sourceUrl: string | null;
  snippet: string;
  score: number;
}

const SPANISH_STOPWORDS = new Set([
  'el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas', 'de', 'del', 'al', 'a', 'en', 'y', 'o',
  'que', 'es', 'son', 'se', 'por', 'para', 'con', 'sin', 'como', 'si', 'no', 'su', 'sus', 'sobre',
  'entre', 'hasta', 'desde', 'donde', 'cuando', 'cual', 'cuales', 'este', 'esta', 'estos', 'estas',
  'ese', 'esa', 'esos', 'esas', 'todo', 'toda', 'todos', 'todas', 'mas', 'muy', 'pero', 'porque',
]);

export function tokenizeForSearch(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\\]+/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !SPANISH_STOPWORDS.has(t));
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || !b.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

export function lexicalScore(queryTokens: string[], docTokens: string[]): number {
  if (!queryTokens.length || !docTokens.length) return 0;
  const freq = new Map<string, number>();
  for (const t of docTokens) {
    freq.set(t, (freq.get(t) ?? 0) + 1);
  }
  let score = 0;
  for (const qt of queryTokens) {
    const tf = freq.get(qt) ?? 0;
    if (tf > 0) {
      // BM25-like saturation
      score += (tf * 2.2) / (tf + 1.2);
    }
  }
  return score / Math.sqrt(queryTokens.length);
}

/**
 * Generates an embedding vector via Gemini if API key is present.
 * Gracefully returns empty array if unavailable so lexical RAG still works.
 */
export async function generateEmbedding(text: string): Promise<number[]> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return [];
  try {
    const ai = new GoogleGenAI({ apiKey });
    const model = process.env.AI_EMBEDDING_MODEL || 'gemini-embedding-001';
    const result = await ai.models.embedContent({
      model,
      contents: text.slice(0, 2000),
    });
    return result.embeddings?.[0]?.values ?? [];
  } catch (err) {
    console.warn('[ai/rag] Embedding generation skipped:', err);
    return [];
  }
}

/**
 * Hybrid RAG retrieval over PostgreSQL KnowledgeChunk records:
 * combines cosine similarity (when embeddings are present) + BM25-like lexical scoring.
 * Never fabricates bibliographic references.
 */
export async function retrieveRelevantChunks(params: {
  query: string;
  courseSlug?: string;
  lessonSlug?: string;
  limit?: number;
}): Promise<RetrievedCitation[]> {
  const limit = params.limit ?? 5;
  if (!isDatabaseConfigured()) return [];

  try {
    const course = params.courseSlug
      ? await prisma.course.findUnique({ where: { slug: params.courseSlug }, select: { id: true } })
      : null;

    const chunks = await prisma.knowledgeChunk.findMany({
      where: course ? { courseId: course.id } : undefined,
      take: 250,
      select: {
        sourceLabel: true,
        sourceUrl: true,
        content: true,
        embedding: true,
      },
    });

    if (chunks.length === 0) return [];

    const queryTokens = tokenizeForSearch(params.query);
    const hasAnyEmbeddings = chunks.some((c) => c.embedding && c.embedding.length > 0);
    const queryEmbedding = hasAnyEmbeddings ? await generateEmbedding(params.query) : [];

    const scored = chunks.map((chunk) => {
      const docTokens = tokenizeForSearch(`${chunk.sourceLabel} ${chunk.content}`);
      const lex = lexicalScore(queryTokens, docTokens);
      const vec =
        queryEmbedding.length > 0 && chunk.embedding.length === queryEmbedding.length
          ? Math.max(0, cosineSimilarity(queryEmbedding, chunk.embedding))
          : 0;
      const boostLesson =
        params.lessonSlug && chunk.sourceUrl?.endsWith(`/${params.lessonSlug}`) ? 0.5 : 0;

      const totalScore = vec > 0 ? vec * 0.6 + Math.min(1, lex) * 0.4 + boostLesson : lex + boostLesson;

      return {
        sourceLabel: chunk.sourceLabel,
        sourceUrl: chunk.sourceUrl,
        snippet: chunk.content.slice(0, 500),
        score: Number(totalScore.toFixed(4)),
      };
    });

    return scored
      .filter((s) => s.score > 0.15)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  } catch (err) {
    console.warn('[ai/rag] Retrieval error:', err);
    return [];
  }
}

/**
 * Generates embeddings for KnowledgeChunks that don't have vectors yet.
 */
export async function indexMissingChunkEmbeddings(batchSize = 40): Promise<{
  indexed: number;
  skipped: boolean;
}> {
  if (!isDatabaseConfigured() || !process.env.GEMINI_API_KEY) {
    return { indexed: 0, skipped: true };
  }

  const pending = await prisma.knowledgeChunk.findMany({
    where: { embedding: { equals: [] } },
    take: batchSize,
  });

  let indexed = 0;
  for (const chunk of pending) {
    const vector = await generateEmbedding(`${chunk.sourceLabel}\n${chunk.content}`);
    if (vector.length > 0) {
      await prisma.knowledgeChunk.update({
        where: { id: chunk.id },
        data: { embedding: vector },
      });
      indexed += 1;
    }
  }

  return { indexed, skipped: false };
}
