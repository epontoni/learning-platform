import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import matter from 'gray-matter';
import { getContentPath } from '@/utils/paths';
import type { CourseDifficulty, MathResourceKind, ExerciseType } from '@prisma/client';

export interface ParsedResourceLink {
  title: string;
  type: 'pdf' | 'image' | 'audio' | 'geogebra' | 'link';
  url: string;
}

export interface ParsedDidacticBlock {
  kind:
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
    | 'exercise'
    | 'quiz'
    | 'synthesis'
    | 'bibliography';
  title: string;
  content: string;
  order: number;
}

export interface ParsedMathResource {
  kind: MathResourceKind;
  title: string;
  latexContent: string;
  plainText: string;
  referenceCitation?: string;
  order: number;
  sourceHash: string;
}

export interface ParsedExercise {
  externalKey: string;
  prompt: string;
  type: ExerciseType;
  difficulty: CourseDifficulty;
  parameters: Record<string, unknown>;
  expectedAnswer: Record<string, unknown>;
  rubric: Record<string, unknown>;
  feedback: string;
  order: number;
}

export interface ParsedLesson {
  slug: string;
  title: string;
  rawContent: string;
  bodyContent: string;
  frontmatter: Record<string, unknown>;
  structuredBlocks: ParsedDidacticBlock[];
  mathResources: ParsedMathResource[];
  exercises: ParsedExercise[];
  resources: ParsedResourceLink[];
  order: number;
  estimatedDurationMinutes: number;
  sourcePath: string;
  sourceHash: string;
}

export interface ParsedUnit {
  slug: string;
  title: string;
  description: string;
  order: number;
  sourcePath: string;
  sourceHash: string;
  lessons: ParsedLesson[];
}

export interface ParsedCourse {
  slug: string;
  title: string;
  description: string;
  category: string;
  difficulty: CourseDifficulty;
  active: boolean;
  entryPoint?: string;
  estimatedDurationMinutes: number;
  learningObjectives: string[];
  prerequisites: string[];
  sourcePath: string;
  sourceHash: string;
  units: ParsedUnit[];
}

export interface ParsedCatalogResult {
  courses: ParsedCourse[];
  errors: Array<{ path: string; message: string }>;
}

interface RawCourseIndexItem {
  id: string;
  title: string;
  description: string;
  category: string;
  difficulty?: string;
  active?: boolean;
  entryPoint?: string;
}

interface RawUnitTopic {
  id: string;
  title: string;
  duration?: string;
  resources?: ParsedResourceLink[];
}

interface RawUnitMeta {
  id: string;
  title: string;
  description?: string;
  topics: RawUnitTopic[];
}

interface RawCourseMeta {
  id: string;
  title: string;
  description: string;
  units: RawUnitMeta[];
  learningObjectives?: string[];
  prerequisites?: string[];
}

export function sha256(content: string): string {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

export function mapDifficulty(raw?: string): CourseDifficulty {
  const normalized = (raw || '').toLowerCase();
  if (normalized.includes('princip') || normalized.includes('inici') || normalized === 'beginner') {
    return 'BEGINNER';
  }
  if (normalized.includes('avanz') || normalized === 'advanced') {
    return 'ADVANCED';
  }
  return 'INTERMEDIATE';
}

export function parseDurationMinutes(raw?: string): number {
  if (!raw) return 15;
  const match = raw.match(/(\d+)/);
  return match ? Math.max(1, parseInt(match[1], 10)) : 15;
}

export function stripMarkdownAndLatex(text: string): string {
  return text
    .replace(/<[^>]+>/g, ' ')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#*_`>~]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function classifyHeading(heading: string): {
  blockKind: ParsedDidacticBlock['kind'];
  resourceKind?: MathResourceKind;
} {
  const h = heading.toLowerCase();
  if (/\bdefinici[oó]n\b/.test(h)) return { blockKind: 'definition', resourceKind: 'DEFINITION' };
  if (/\bteorema\b/.test(h)) return { blockKind: 'theorem', resourceKind: 'THEOREM' };
  if (/\blema\b/.test(h)) return { blockKind: 'lemma', resourceKind: 'LEMMA' };
  if (/\bcorolario\b/.test(h)) return { blockKind: 'corollary', resourceKind: 'COROLLARY' };
  if (/\bdemostraci[oó]n\b|\bprueba\b/.test(h)) return { blockKind: 'proof', resourceKind: 'PROOF' };
  if (/\bcontraejemplo\b/.test(h)) return { blockKind: 'counterexample', resourceKind: 'COUNTEREXAMPLE' };
  if (/\bejemplo\b/.test(h)) return { blockKind: 'example', resourceKind: 'EXAMPLE' };
  if (/\bobservaci[oó]n\b|\badvertencia\b|\bnota\b/.test(h)) return { blockKind: 'remark', resourceKind: 'REMARK' };
  if (/\bbibliograf[ií]a\b|\breferencias\b/.test(h)) return { blockKind: 'bibliography', resourceKind: 'BIBLIOGRAPHY' };
  if (/\bcuestionario\b|\bautoevaluaci[oó]n\b|\bquiz\b/.test(h)) return { blockKind: 'quiz' };
  if (/\bejercicio\b|\bdesaf[ií]o\b|\bactividad\b|\bevaluaci[oó]n\b/.test(h)) return { blockKind: 'exercise' };
  if (/\bintroducci[oó]n\b|\bmotivaci[oó]n\b/.test(h)) return { blockKind: 'intro' };
  if (/\bconocimientos previos\b|\brepason\b|\bpreliminar/.test(h)) return { blockKind: 'prior_knowledge' };
  if (/\bproblema\b|\bsituaci[oó]n/.test(h)) return { blockKind: 'problem' };
  if (/\bs[ií]ntesis\b|\bresumen\b|\bconclusi[oó]n\b/.test(h)) return { blockKind: 'synthesis' };
  return { blockKind: 'concept' };
}

export function extractDidacticBlocksAndResources(body: string): {
  blocks: ParsedDidacticBlock[];
  mathResources: ParsedMathResource[];
} {
  const blocks: ParsedDidacticBlock[] = [];
  const mathResources: ParsedMathResource[] = [];

  const lines = body.split(/\r?\n/);
  let currentTitle = 'Contenido principal';
  let currentLines: string[] = [];
  let order = 0;

  const flush = () => {
    const content = currentLines.join('\n').trim();
    if (!content) return;
    const { blockKind, resourceKind } = classifyHeading(currentTitle);
    blocks.push({
      kind: blockKind,
      title: currentTitle,
      content,
      order,
    });
    if (resourceKind) {
      mathResources.push({
        kind: resourceKind,
        title: currentTitle,
        latexContent: content,
        plainText: stripMarkdownAndLatex(content),
        order: mathResources.length,
        sourceHash: sha256(`${resourceKind}:${currentTitle}:${content}`),
      });
    }
    order += 1;
  };

  for (const line of lines) {
    const headingMatch = line.match(/^(#{1,3})\s+(.+?)\s*$/);
    if (headingMatch) {
      flush();
      currentTitle = headingMatch[2].trim();
      currentLines = [];
    } else {
      currentLines.push(line);
    }
  }
  flush();

  return { blocks, mathResources };
}

function unescapeAttrValue(raw: string): string {
  return raw
    .replace(/\\"/g, '"')
    .replace(/\\n/g, '\n')
    .replace(/\\\\/g, '\\');
}

function extractStringAttr(tagBody: string, attrName: string): string | undefined {
  const doubleQuoted = new RegExp(`${attrName}\\s*=\\s*"((?:\\\\.|[^"\\\\])*)"`, 's');
  const dm = tagBody.match(doubleQuoted);
  if (dm) return unescapeAttrValue(dm[1]);

  const singleQuoted = new RegExp(`${attrName}\\s*=\\s*'((?:\\\\.|[^'\\\\])*)'`, 's');
  const sm = tagBody.match(singleQuoted);
  if (sm) return sm[1];

  const exprQuoted = new RegExp(`${attrName}\\s*=\\s*\\{\\s*\`([\\s\\S]*?)\`\\s*\\}`, 's');
  const em = tagBody.match(exprQuoted);
  if (em) return em[1];

  return undefined;
}

function extractOptionsArray(tagBody: string): string[] {
  const match = tagBody.match(/options\s*=\s*\{\s*\[([\s\S]*?)\]\s*\}/);
  if (!match) return [];
  const inner = match[1];
  const options: string[] = [];
  const stringRegex = /"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'/g;
  let m: RegExpExecArray | null;
  while ((m = stringRegex.exec(inner)) !== null) {
    options.push(m[1] !== undefined ? unescapeAttrValue(m[1]) : m[2]);
  }
  return options;
}

export function extractExercisesFromMdx(
  courseSlug: string,
  unitSlug: string,
  lessonSlug: string,
  difficulty: CourseDifficulty,
  body: string
): ParsedExercise[] {
  const exercises: ParsedExercise[] = [];
  let order = 0;

  const quizRegex = /<QuizMultipleChoice\b([\s\S]*?)\/>/g;
  let match: RegExpExecArray | null;
  while ((match = quizRegex.exec(body)) !== null) {
    const attrs = match[1];
    const question = extractStringAttr(attrs, 'question');
    const options = extractOptionsArray(attrs);
    const correctIndexMatch = attrs.match(/correctIndex\s*=\s*\{\s*(\d+)\s*\}/);
    const correctIndex = correctIndexMatch ? parseInt(correctIndexMatch[1], 10) : 0;
    const explanation = extractStringAttr(attrs, 'explanation') || '';
    const imageUrl = extractStringAttr(attrs, 'imageUrl');

    if (question && options.length >= 2) {
      exercises.push({
        externalKey: `${courseSlug}:${unitSlug}:${lessonSlug}:mcq:${order}`,
        prompt: question,
        type: 'MULTIPLE_CHOICE',
        difficulty,
        parameters: {
          options,
          ...(imageUrl ? { imageUrl } : {}),
        },
        expectedAnswer: { correctIndex },
        rubric: { mode: 'exact_index' },
        feedback: explanation,
        order,
      });
      order += 1;
    }
  }

  const semanticRegex = /<SemanticEval\b([\s\S]*?)\/>/g;
  while ((match = semanticRegex.exec(body)) !== null) {
    const attrs = match[1];
    const prompt = extractStringAttr(attrs, 'prompt');
    if (prompt) {
      exercises.push({
        externalKey: `${courseSlug}:${unitSlug}:${lessonSlug}:eval:${order}`,
        prompt,
        type: 'OPEN_RESPONSE',
        difficulty,
        parameters: { requiresJustification: true },
        expectedAnswer: {},
        rubric: { mode: 'semantic_logic', checkQuantifiers: true },
        feedback: '',
        order,
      });
      order += 1;
    }
  }

  return exercises;
}

export function chunkTextForRag(
  sourceLabel: string,
  text: string,
  maxChars = 1100
): Array<{ sourceLabel: string; content: string; tokenCount: number; contentHash: string }> {
  const clean = text.trim();
  if (!clean) return [];

  const paragraphs = clean.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const chunks: string[] = [];
  let buffer = '';

  for (const paragraph of paragraphs) {
    if (buffer.length + paragraph.length + 2 > maxChars && buffer.length > 0) {
      chunks.push(buffer.trim());
      buffer = paragraph;
    } else {
      buffer = buffer ? `${buffer}\n\n${paragraph}` : paragraph;
    }
  }
  if (buffer.trim()) chunks.push(buffer.trim());

  return chunks.map((content, idx) => {
    const label = chunks.length > 1 ? `${sourceLabel} (parte ${idx + 1})` : sourceLabel;
    const tokenCount = Math.ceil(content.length / 4);
    return {
      sourceLabel: label,
      content,
      tokenCount,
      contentHash: sha256(`${label}::${content}`),
    };
  });
}

async function readJsonFile<T>(filePath: string): Promise<T> {
  const raw = await fs.readFile(filePath, 'utf-8');
  return JSON.parse(raw) as T;
}

export async function parseAllCoursesFromFilesystem(
  contentRoot: string = getContentPath('cursos')
): Promise<ParsedCatalogResult> {
  const errors: Array<{ path: string; message: string }> = [];
  const courses: ParsedCourse[] = [];

  const indexPath = path.join(contentRoot, 'courses-index.json');
  let indexItems: RawCourseIndexItem[];
  try {
    indexItems = await readJsonFile<RawCourseIndexItem[]>(indexPath);
  } catch (err) {
    return {
      courses: [],
      errors: [{ path: indexPath, message: err instanceof Error ? err.message : String(err) }],
    };
  }

  for (const item of indexItems) {
    const courseDir = path.join(contentRoot, item.id);
    const courseMetaPath = path.join(courseDir, 'course-meta.json');
    let courseMeta: RawCourseMeta;
    try {
      courseMeta = await readJsonFile<RawCourseMeta>(courseMetaPath);
    } catch (err) {
      errors.push({
        path: courseMetaPath,
        message: err instanceof Error ? err.message : String(err),
      });
      continue;
    }

    const difficulty = mapDifficulty(item.difficulty);
    const units: ParsedUnit[] = [];
    let courseTotalMinutes = 0;

    for (let uIdx = 0; uIdx < (courseMeta.units || []).length; uIdx += 1) {
      const unitEntry = courseMeta.units[uIdx];
      const unitDir = path.join(courseDir, unitEntry.id);
      const unitMetaPath = path.join(unitDir, 'unit-meta.json');

      let unitMeta: RawUnitMeta | null = null;
      try {
        unitMeta = await readJsonFile<RawUnitMeta>(unitMetaPath);
      } catch {
        // Fallback to unit entry inside course-meta.json
        unitMeta = {
          id: unitEntry.id,
          title: unitEntry.title,
          description: unitEntry.description || '',
          topics: unitEntry.topics || [],
        };
      }

      const topicsSource =
        unitMeta.topics && unitMeta.topics.length > 0 ? unitMeta.topics : unitEntry.topics || [];
      const lessons: ParsedLesson[] = [];

      for (let tIdx = 0; tIdx < topicsSource.length; tIdx += 1) {
        const topic = topicsSource[tIdx];
        const mdxPath = path.join(unitDir, `${topic.id}.mdx`);
        let rawContent = '';
        try {
          rawContent = await fs.readFile(mdxPath, 'utf-8');
        } catch (err) {
          errors.push({
            path: mdxPath,
            message: err instanceof Error ? err.message : String(err),
          });
          continue;
        }

        const parsedMatter = matter(rawContent);
        const bodyContent = parsedMatter.content;
        const { blocks, mathResources } = extractDidacticBlocksAndResources(bodyContent);
        const exercises = extractExercisesFromMdx(
          item.id,
          unitEntry.id,
          topic.id,
          difficulty,
          bodyContent
        );
        const duration = parseDurationMinutes(
          topic.duration ||
            (typeof parsedMatter.data.duration === 'string' ? parsedMatter.data.duration : undefined)
        );
        courseTotalMinutes += duration;

        const resources = Array.isArray(topic.resources)
          ? topic.resources
          : Array.isArray(unitEntry.topics?.find((t) => t.id === topic.id)?.resources)
            ? unitEntry.topics.find((t) => t.id === topic.id)!.resources!
            : [];

        lessons.push({
          slug: topic.id,
          title:
            topic.title ||
            (typeof parsedMatter.data.title === 'string' ? parsedMatter.data.title : topic.id),
          rawContent,
          bodyContent,
          frontmatter: parsedMatter.data as Record<string, unknown>,
          structuredBlocks: blocks,
          mathResources,
          exercises,
          resources,
          order: tIdx,
          estimatedDurationMinutes: duration,
          sourcePath: `content/cursos/${item.id}/${unitEntry.id}/${topic.id}.mdx`,
          sourceHash: sha256(rawContent + JSON.stringify(resources)),
        });
      }

      const unitHash = sha256(
        JSON.stringify({
          title: unitMeta.title || unitEntry.title,
          description: unitMeta.description || '',
          order: uIdx,
        })
      );

      units.push({
        slug: unitEntry.id,
        title: unitMeta.title || unitEntry.title,
        description: unitMeta.description || '',
        order: uIdx,
        sourcePath: `content/cursos/${item.id}/${unitEntry.id}/unit-meta.json`,
        sourceHash: unitHash,
        lessons,
      });
    }

    const courseHash = sha256(
      JSON.stringify({
        title: item.title || courseMeta.title,
        description: item.description || courseMeta.description,
        category: item.category,
        difficulty,
        active: Boolean(item.active),
      })
    );

    courses.push({
      slug: item.id,
      title: item.title || courseMeta.title,
      description: item.description || courseMeta.description,
      category: item.category || 'Matemática',
      difficulty,
      active: Boolean(item.active),
      entryPoint: item.entryPoint,
      estimatedDurationMinutes: courseTotalMinutes,
      learningObjectives: courseMeta.learningObjectives || [],
      prerequisites: courseMeta.prerequisites || [],
      sourcePath: `content/cursos/${item.id}/course-meta.json`,
      sourceHash: courseHash,
      units,
    });
  }

  return { courses, errors };
}
