'use client';

import * as React from 'react';
import {
  X,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Edit3,
  Save,
  ThumbsUp,
  ThumbsDown,
  Loader2,
  Unlock,
  Lock,
  Users,
  Video,
  Eye,
  EyeOff,
  Sparkles,
  BookOpen,
  FlaskConical,
  HelpCircle,
  ShieldCheck,
} from 'lucide-react';
import { LessonLivePreview } from '@/components/admin/LessonLivePreview';
import { LessonAiAssistant } from '@/components/admin/LessonAiAssistant';

interface StructureLesson {
  id: string;
  slug: string;
  title: string;
  rawContent: string;
  status: string;
  isFreePreview: boolean;
  order: number;
  estimatedDurationMinutes: number;
  likes: number;
  dislikes: number;
  completions: number;
}

interface StructureUnit {
  id: string;
  slug: string;
  title: string;
  description: string;
  order: number;
  lessons: StructureLesson[];
}

interface CourseAuthorItem {
  id: string;
  userId: string;
  role: string;
  name: string;
  email: string;
  userRole: string;
}

interface AuthorCandidate {
  id: string;
  name: string;
  email: string;
  role: string;
}

interface CourseVideoItem {
  id: string;
  title: string;
  lessonId: string | null;
  storageProvider: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

interface CourseStructure {
  id: string;
  slug: string;
  title: string;
  accessMode: string;
  priceCents: number;
  authors: CourseAuthorItem[];
  units: StructureUnit[];
}

interface SnippetItem {
  label: string;
  snippet: string;
  title?: string;
}

const MULTIMEDIA_SNIPPETS: SnippetItem[] = [
  {
    label: 'GeoGebra',
    title: 'Insertar applet interactivo de GeoGebra',
    snippet: `\n<GeoGebra materialId="r4e6a3d5" title="Exploración interactiva en GeoGebra" height={420} />\n`,
  },
  {
    label: 'Mermaid',
    title: 'Insertar diagrama conceptual Mermaid',
    snippet: `\n\`\`\`mermaid\nflowchart LR\n  A["Hipótesis"] --> B["Teorema"]\n  B --> C["Conclusión"]\n\`\`\`\n`,
  },
  {
    label: 'Fórmula $$',
    title: 'Insertar ecuación en bloque LaTeX',
    snippet: `\n$$\n\\begin{aligned}\nf(x) &= x^2 + 1 \\\\\nf'(x) &= 2x\n\\end{aligned}\n$$\n`,
  },
];

const ACTIVITY_SNIPPETS: SnippetItem[] = [
  {
    label: 'QuizMultipleChoice',
    snippet: `\n<QuizMultipleChoice\n  question="¿Cuál es la derivada de $f(x) = x^2$?"\n  options={["$2x$", "$x$", "$x^3/3$", "$2$"]}\n  correctIndex={0}\n  explanation="Por la regla de la potencia, $(x^n)' = n x^{n-1}$."\n/>\n`,
  },
  {
    label: 'SemanticEval',
    snippet: `\n<SemanticEval prompt="Explicá con tus palabras por qué la función $f(x) = |x|$ es continua en $x = 0$ pero no derivable en ese punto." />\n`,
  },
  {
    label: 'ExerciseEngine',
    snippet: `\n<ExerciseEngine\n  type="ALGEBRAIC"\n  prompt="Expandí la expresión $2(x - 3)$."\n  expectedExpression="2x - 6"\n  hints={["Aplicá la propiedad distributiva."]}\n  explanation="Multiplicando cada término por $2$ obtenemos $2x - 6$."\n/>\n`,
  },
  {
    label: 'StepByStepSolver',
    snippet: `\n<StepByStepSolver\n  title="Demostración guiada"\n  goal="Probá que el elemento neutro de un grupo $(G, *)$ es único."\n  hints={["Suponé que existen dos neutros $e$ y $e'$, y calculá $e * e'$."]}\n/>\n`,
  },
];

const DIDACTIC_SNIPPETS: SnippetItem[] = [
  { label: 'Introducción', snippet: `\n<IntroBlock title="Panorama">\nPresentación breve de los objetivos de la clase.\n</IntroBlock>\n` },
  { label: 'Previos', snippet: `\n<PriorKnowledgeBlock title="Recordemos">\nConceptos previos necesarios para seguir esta lección.\n</PriorKnowledgeBlock>\n` },
  { label: 'Problema', snippet: `\n<ProblemSituationBlock title="Pregunta disparadora">\nPlanteo de una situación problemática inicial.\n</ProblemSituationBlock>\n` },
  { label: 'Definición', snippet: `\n<DefinitionBlock title="Nombre de la definición">\nSea $A$ un conjunto no vacío...\n</DefinitionBlock>\n` },
  { label: 'Teorema', snippet: `\n<TheoremBlock title="Enunciado del teorema">\nSi $H$ es un subgrupo de $G$, entonces...\n</TheoremBlock>\n` },
  { label: 'Lema', snippet: `\n<LemmaBlock title="Resultado auxiliar">\nPara todo $a \\in G$, se cumple...\n</LemmaBlock>\n` },
  { label: 'Corolario', snippet: `\n<CorollaryBlock title="Consecuencia">\nComo resultado inmediato del teorema anterior...\n</CorollaryBlock>\n` },
  { label: 'Demostración', snippet: `\n<ProofBlock title="Demostración">\nComenzamos suponiendo la hipótesis...\n</ProofBlock>\n` },
  { label: 'Ejemplo', snippet: `\n<ExampleBlock title="Ejemplo resuelto">\nConsideremos $f(x) = x^2$ en $\\mathbb{R}$.\n</ExampleBlock>\n` },
  { label: 'Contraejemplo', snippet: `\n<CounterexampleBlock title="Contraejemplo">\nMostramos por qué la recíproca no es cierta.\n</CounterexampleBlock>\n` },
  { label: 'Observación', snippet: `\n<RemarkBlock title="Aclaración">\nNota importante sobre los casos borde.\n</RemarkBlock>\n` },
  { label: 'Síntesis', snippet: `\n<SynthesisBlock title="Ideas clave">\n- Idea principal 1.\n- Idea principal 2.\n</SynthesisBlock>\n` },
  { label: 'Bibliografía', snippet: `\n<BibliographyBlock title="Referencias">\n- Autor (Año). *Título del libro*.\n</BibliographyBlock>\n` },
];

const LAB_SNIPPETS: SnippetItem[] = [
  { label: 'CayleyLab', snippet: `\n<CayleyLab />\n` },
  { label: 'AnalysisLab', snippet: `\n<AnalysisLab />\n` },
  { label: 'GeometryLab', snippet: `\n<GeometryLab />\n` },
  { label: 'TopologyLab', snippet: `\n<TopologyLab />\n` },
];

export function CourseStructureManager({
  courseId,
  onClose,
  onChanged,
}: {
  courseId: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [course, setCourse] = React.useState<CourseStructure | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  const [newUnitTitle, setNewUnitTitle] = React.useState('');
  const [newUnitDesc, setNewUnitDesc] = React.useState('');
  const [editingUnitId, setEditingUnitId] = React.useState<string | null>(null);
  const [editUnitTitle, setEditUnitTitle] = React.useState('');
  const [editUnitDesc, setEditUnitDesc] = React.useState('');

  const [addingLessonUnitId, setAddingLessonUnitId] = React.useState<string | null>(null);
  const [newLessonTitle, setNewLessonTitle] = React.useState('');
  const [newLessonDuration, setNewLessonDuration] = React.useState(15);
  const [newLessonFreePreview, setNewLessonFreePreview] = React.useState(false);

  const [editingLesson, setEditingLesson] = React.useState<StructureLesson | null>(null);
  const [showLivePreview, setShowLivePreview] = React.useState(true);
  const [showAiAssistant, setShowAiAssistant] = React.useState(false);
  const [showVideoBox, setShowVideoBox] = React.useState(false);
  const [courseVideos, setCourseVideos] = React.useState<CourseVideoItem[]>([]);
  const [videoTitleInput, setVideoTitleInput] = React.useState('');
  const [youtubeUrlInput, setYoutubeUrlInput] = React.useState('');
  const [videoUploading, setVideoUploading] = React.useState(false);
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);

  // Collaborative authors state
  const [candidates, setCandidates] = React.useState<AuthorCandidate[]>([]);
  const [authorEmail, setAuthorEmail] = React.useState('');
  const [authorLoading, setAuthorLoading] = React.useState(false);

  const fetchStructure = React.useCallback(async () => {
    setError(null);
    try {
      const [structRes, authRes, vidRes] = await Promise.all([
        fetch(`/api/admin/courses/${courseId}/structure`),
        fetch(`/api/admin/courses/${courseId}/authors`),
        fetch(`/api/admin/videos?courseId=${encodeURIComponent(courseId)}`),
      ]);
      const structJson = await structRes.json();
      if (!structRes.ok) {
        setError(structJson.error || 'No se pudo cargar la estructura.');
      } else {
        setCourse(structJson.course as CourseStructure);
      }
      if (authRes.ok) {
        const authJson = await authRes.json();
        setCandidates((authJson.availableCandidates || []) as AuthorCandidate[]);
      }
      if (vidRes.ok) {
        const vidJson = await vidRes.json();
        setCourseVideos((vidJson.videos || []) as CourseVideoItem[]);
      }
    } catch {
      setError('Error de conexión.');
    } finally {
      setLoading(false);
    }
  }, [courseId]);

  React.useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch(`/api/admin/courses/${courseId}/structure`).then(async (r) => ({ ok: r.ok, json: await r.json() })),
      fetch(`/api/admin/courses/${courseId}/authors`).then(async (r) => ({ ok: r.ok, json: await r.json() })),
      fetch(`/api/admin/videos?courseId=${encodeURIComponent(courseId)}`).then(async (r) => ({
        ok: r.ok,
        json: await r.json(),
      })),
    ])
      .then(([struct, auth, vid]) => {
        if (cancelled) return;
        if (!struct.ok) setError(struct.json.error || 'No se pudo cargar el temario.');
        else setCourse(struct.json.course as CourseStructure);
        if (auth.ok) setCandidates((auth.json.availableCandidates || []) as AuthorCandidate[]);
        if (vid.ok) {
          setCourseVideos((vid.json.videos || []) as CourseVideoItem[]);
        }
      })
      .catch(() => {
        if (!cancelled) setError('Error de conexión.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [courseId]);

  const insertIntoLesson = (snippet: string) => {
    if (!editingLesson) return;
    const el = textareaRef.current;
    const current = editingLesson.rawContent;
    if (!el) {
      setEditingLesson({ ...editingLesson, rawContent: `${current}${snippet}` });
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const next = current.slice(0, start) + snippet + current.slice(end);
    setEditingLesson({ ...editingLesson, rawContent: next });
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + snippet.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const getSelectedLessonText = (): string => {
    const el = textareaRef.current;
    if (!el || !editingLesson) return '';
    return editingLesson.rawContent.slice(el.selectionStart, el.selectionEnd);
  };

  const replaceSelectionInLesson = (replacement: string) => {
    if (!editingLesson) return;
    const el = textareaRef.current;
    const current = editingLesson.rawContent;
    if (!el) {
      setEditingLesson({ ...editingLesson, rawContent: current + '\n' + replacement });
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const next = current.slice(0, start) + replacement + current.slice(end);
    setEditingLesson({ ...editingLesson, rawContent: next });
    setNotice(
      end > start
        ? 'Selección reemplazada con el texto de la IA.'
        : 'Texto de la IA insertado en la posición del cursor.'
    );
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + replacement.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const handleLinkYouTubeVideo = async () => {
    const trimmedUrl = youtubeUrlInput.trim();
    if (!trimmedUrl) {
      setError('Pegá el enlace de tu video de YouTube (No listado).');
      return;
    }
    const title = (videoTitleInput.trim() || 'Clase en video').slice(0, 180);
    setVideoUploading(true);
    setError(null);
    setNotice(null);

    try {
      const res = await fetch('/api/admin/videos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseId,
          lessonId: editingLesson?.id ?? null,
          title,
          youtubeUrl: trimmedUrl,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'No se pudo vincular el video de YouTube.');
      }

      if (json.mdxSnippet) {
        insertIntoLesson(json.mdxSnippet);
      }
      setYoutubeUrlInput('');
      setVideoTitleInput('');
      setNotice(`Video protegido "${title}" vinculado e insertado en la lección.`);
      await fetchStructure();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al vincular el video.');
    } finally {
      setVideoUploading(false);
    }
  };

  const handleDeleteProtectedVideo = async (videoId: string, title: string) => {
    if (!window.confirm(`¿Eliminar el video protegido "${title}"?`)) return;
    setError(null);
    const res = await fetch(`/api/admin/videos?id=${encodeURIComponent(videoId)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setNotice('Video protegido eliminado.');
      await fetchStructure();
    } else {
      const j = await res.json();
      setError(j.error || 'No se pudo eliminar el video.');
    }
  };

  const handleAddAuthor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authorEmail.trim()) return;
    setAuthorLoading(true);
    setError(null);
    setNotice(null);
    const res = await fetch(`/api/admin/courses/${courseId}/authors`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: authorEmail.trim(), role: 'CO_AUTHOR' }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || 'No se pudo agregar el colaborador.');
    } else {
      setAuthorEmail('');
      setNotice(`Colaborador ${json.author.email} agregado al curso.`);
      await fetchStructure();
      onChanged();
    }
    setAuthorLoading(false);
  };

  const handleRemoveAuthor = async (userId: string, email: string) => {
    if (!window.confirm(`¿Quitar a ${email} como autor/colaborador de este curso?`)) return;
    setAuthorLoading(true);
    setError(null);
    const res = await fetch(
      `/api/admin/courses/${courseId}/authors?userId=${encodeURIComponent(userId)}`,
      { method: 'DELETE' }
    );
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || 'No se pudo quitar el autor.');
    } else {
      setNotice(`${email} fue removido del equipo de autores.`);
      await fetchStructure();
      onChanged();
    }
    setAuthorLoading(false);
  };

  const handleAddUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUnitTitle.trim()) return;
    setSaving(true);
    setNotice(null);
    setError(null);
    const res = await fetch(`/api/admin/courses/${courseId}/structure`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: newUnitTitle.trim(), description: newUnitDesc.trim() }),
    });
    if (res.ok) {
      setNewUnitTitle('');
      setNewUnitDesc('');
      setNotice('Unidad creada.');
      await fetchStructure();
      onChanged();
    } else {
      const j = await res.json();
      setError(j.error || 'No se pudo crear la unidad.');
    }
    setSaving(false);
  };

  const startEditUnit = (unit: StructureUnit) => {
    setEditingUnitId(unit.id);
    setEditUnitTitle(unit.title);
    setEditUnitDesc(unit.description || '');
    setError(null);
    setNotice(null);
  };

  const handleUpdateUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUnitId || editUnitTitle.trim().length < 2) {
      setError('El título de la unidad debe tener al menos 2 caracteres.');
      return;
    }
    setSaving(true);
    setNotice(null);
    setError(null);
    const res = await fetch(`/api/admin/courses/${courseId}/structure`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        unitId: editingUnitId,
        title: editUnitTitle.trim(),
        description: editUnitDesc.trim(),
      }),
    });
    if (res.ok) {
      setEditingUnitId(null);
      setEditUnitTitle('');
      setEditUnitDesc('');
      setNotice('Unidad actualizada.');
      await fetchStructure();
      onChanged();
    } else {
      const j = await res.json();
      setError(j.error || 'No se pudo actualizar la unidad.');
    }
    setSaving(false);
  };

  const handleDeleteUnit = async (unitId: string, title: string) => {
    if (!window.confirm(`¿Eliminar la unidad "${title}" y todas sus lecciones?`)) return;
    const res = await fetch(
      `/api/admin/courses/${courseId}/structure?unitId=${encodeURIComponent(unitId)}`,
      { method: 'DELETE' }
    );
    if (res.ok) {
      setNotice('Unidad eliminada.');
      await fetchStructure();
      onChanged();
    }
  };

  const handleMoveUnit = async (index: number, direction: -1 | 1) => {
    if (!course) return;
    const target = index + direction;
    if (target < 0 || target >= course.units.length) return;
    const nextUnits = [...course.units];
    [nextUnits[index], nextUnits[target]] = [nextUnits[target], nextUnits[index]];
    setCourse({ ...course, units: nextUnits });
    const res = await fetch(`/api/admin/courses/${courseId}/structure`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderedUnitIds: nextUnits.map((u) => u.id) }),
    });
    if (res.ok) {
      setNotice('Orden de unidades actualizado.');
      onChanged();
    }
  };

  const handleAddLesson = async (e: React.FormEvent, unitId: string) => {
    e.preventDefault();
    if (!newLessonTitle.trim()) return;
    setSaving(true);
    const res = await fetch('/api/admin/lessons', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        unitId,
        title: newLessonTitle.trim(),
        estimatedDurationMinutes: newLessonDuration,
        isFreePreview: newLessonFreePreview,
        rawContent: `# ${newLessonTitle.trim()}\n\nEscribí aquí el desarrollo teórico usando LaTeX ($...$ o $$...$$) o insertá componentes interactivos desde la barra superior.`,
      }),
    });
    if (res.ok) {
      setNewLessonTitle('');
      setNewLessonDuration(15);
      setNewLessonFreePreview(false);
      setAddingLessonUnitId(null);
      setNotice('Lección agregada.');
      await fetchStructure();
      onChanged();
    } else {
      const j = await res.json();
      setError(j.error || 'Error creando lección.');
    }
    setSaving(false);
  };

  const handleToggleFreePreview = async (lesson: StructureLesson) => {
    const next = !lesson.isFreePreview;
    const res = await fetch('/api/admin/lessons', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: lesson.id, isFreePreview: next }),
    });
    if (res.ok) {
      setNotice(next ? `"${lesson.title}" ahora es clase gratuita de muestra.` : `"${lesson.title}" ahora requiere acceso al curso.`);
      await fetchStructure();
      onChanged();
    } else {
      const j = await res.json();
      setError(j.error || 'No se pudo cambiar la visibilidad de la lección.');
    }
  };

  const handleMoveLesson = async (unitId: string, index: number, direction: -1 | 1) => {
    if (!course) return;
    const unit = course.units.find((u) => u.id === unitId);
    if (!unit) return;
    const target = index + direction;
    if (target < 0 || target >= unit.lessons.length) return;

    const nextLessons = [...unit.lessons];
    [nextLessons[index], nextLessons[target]] = [nextLessons[target], nextLessons[index]];
    setCourse({
      ...course,
      units: course.units.map((u) => (u.id === unitId ? { ...u, lessons: nextLessons } : u)),
    });

    const res = await fetch('/api/admin/lessons', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        unitId,
        orderedLessonIds: nextLessons.map((l) => l.id),
      }),
    });
    if (res.ok) {
      setNotice('Orden de lecciones guardado.');
    }
  };

  const handleSaveLesson = async () => {
    if (!editingLesson) return;
    setSaving(true);
    const res = await fetch('/api/admin/lessons', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: editingLesson.id,
        title: editingLesson.title,
        rawContent: editingLesson.rawContent,
        estimatedDurationMinutes: editingLesson.estimatedDurationMinutes,
        status: editingLesson.status,
        isFreePreview: editingLesson.isFreePreview,
      }),
    });
    if (res.ok) {
      setNotice('Lección actualizada.');
      setEditingLesson(null);
      await fetchStructure();
      onChanged();
    } else {
      const j = await res.json();
      setError(j.error || 'Error guardando lección.');
    }
    setSaving(false);
  };

  const handleDeleteLesson = async (lessonId: string, title: string) => {
    if (!window.confirm(`¿Eliminar la lección "${title}"?`)) return;
    const res = await fetch(`/api/admin/lessons?id=${encodeURIComponent(lessonId)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setNotice('Lección eliminada.');
      await fetchStructure();
      onChanged();
    }
  };

  return (
    <div className="bg-[var(--bg-secondary)] border border-[var(--accent)]/40 rounded-2xl sm:rounded-3xl p-4 sm:p-6 space-y-6">
      <div className="flex items-start justify-between gap-4 border-b border-[var(--glass-border)] pb-4">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--accent)]">
            Editor de temario, clases gratuitas y autores
          </span>
          <h3 className="text-lg font-extrabold text-[var(--text-primary)]">
            {course ? course.title : 'Cargando curso...'}
          </h3>
          {course && (
            <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
              Modalidad actual: <strong>{course.accessMode}</strong>
              {course.accessMode !== 'FREE' &&
                ' · Podés marcar clases puntuales como "Gratuita" para vista previa.'}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowAiAssistant((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition-colors ${
              showAiAssistant
                ? 'bg-violet-600 text-white border-violet-600'
                : 'border-violet-500/40 bg-violet-500/10 text-violet-700 dark:text-violet-300 hover:bg-violet-500/20'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Asistente IA
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl border border-[var(--glass-border)] hover:bg-[var(--bg-tertiary)]"
            aria-label="Cerrar editor de temario"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="py-10 flex items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
          <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" />
          Cargando unidades y lecciones...
        </div>
      ) : (
        <>
          {/* Collaborative Authors Section */}
          <div className="rounded-2xl border border-[var(--glass-border)] bg-[var(--bg-primary)]/60 p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-extrabold text-[var(--text-primary)]">
              <Users className="h-4 w-4 text-[var(--accent)]" />
              <span>Autores y colaboradores</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {course && course.authors.length > 0 ? (
                course.authors.map((a) => (
                  <span
                    key={a.id}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[var(--bg-secondary)] border border-[var(--glass-border)] text-xs"
                  >
                    <span className="font-bold">{a.name || a.email}</span>
                    <span className="text-[9px] uppercase font-extrabold px-1.5 py-0.5 rounded bg-[var(--accent)]/15 text-[var(--accent)]">
                      {a.role === 'OWNER' ? 'Autor' : 'Coautor'}
                    </span>
                    <button
                      type="button"
                      disabled={authorLoading}
                      onClick={() => void handleRemoveAuthor(a.userId, a.email)}
                      className="text-[var(--text-muted)] hover:text-rose-500"
                      title={`Quitar a ${a.email}`}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </span>
                ))
              ) : (
                <span className="text-xs text-[var(--text-muted)]">
                  Sin autores asignados explícitamente (editable solo por Administradores).
                </span>
              )}
            </div>
            <form onSubmit={handleAddAuthor} className="flex flex-wrap gap-2 items-center">
              <input
                type="email"
                list={`candidates-${courseId}`}
                placeholder="Correo del docente o admin colaborador..."
                value={authorEmail}
                onChange={(e) => setAuthorEmail(e.target.value)}
                className="w-full sm:w-auto flex-1 min-w-0 sm:min-w-[220px] px-3 py-1.5 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-secondary)] text-xs"
              />
              <datalist id={`candidates-${courseId}`}>
                {candidates.map((c) => (
                  <option key={c.id} value={c.email}>
                    {c.name} ({c.role})
                  </option>
                ))}
              </datalist>
              <button
                type="submit"
                disabled={authorLoading || !authorEmail.trim()}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[var(--accent)] text-white text-xs font-bold disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Agregar coautor
              </button>
            </form>
          </div>

          {/* Standalone AI Assistant (when no lesson is open) */}
          {showAiAssistant && !editingLesson && (
            <LessonAiAssistant
              courseId={courseId}
              courseTitle={course?.title}
              hasActiveLesson={false}
              onClose={() => setShowAiAssistant(false)}
            />
          )}

          {/* Lesson Content Editor with Component Toolbar & Live Rendered Preview */}
          {editingLesson && (
            <div className="bg-[var(--bg-primary)] border border-[var(--accent)]/50 rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-extrabold">Editando lección: {editingLesson.title}</h4>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAiAssistant((v) => !v)}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border text-[11px] font-bold transition-colors ${
                      showAiAssistant
                        ? 'bg-violet-600 text-white border-violet-600'
                        : 'border-violet-500/40 bg-violet-500/10 text-violet-700 dark:text-violet-300 hover:bg-violet-500/20'
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {showAiAssistant ? 'Ocultar Asistente IA' : 'Asistente IA'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowLivePreview((v) => !v)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--glass-border)] bg-[var(--bg-secondary)] text-[11px] font-bold"
                  >
                    {showLivePreview ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    {showLivePreview ? 'Ocultar vista previa' : 'Ver vista previa'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingLesson(null)}
                    className="text-xs font-bold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    Cancelar
                  </button>
                </div>
              </div>

              {showAiAssistant && (
                <LessonAiAssistant
                  courseId={courseId}
                  courseTitle={course?.title}
                  lessonTitle={editingLesson.title}
                  currentLessonContent={editingLesson.rawContent}
                  hasActiveLesson
                  getSelectedText={getSelectedLessonText}
                  onInsertAtCursor={(txt) => insertIntoLesson(txt)}
                  onReplaceSelection={replaceSelectionInLesson}
                  onReplaceAll={(txt) => {
                    setEditingLesson({ ...editingLesson, rawContent: txt });
                    setNotice('Contenido de la lección reemplazado por el resultado de la IA.');
                  }}
                  onClose={() => setShowAiAssistant(false)}
                />
              )}

              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-center">
                <input
                  value={editingLesson.title}
                  onChange={(e) => setEditingLesson({ ...editingLesson, title: e.target.value })}
                  placeholder="Título de la lección"
                  className="md:col-span-1 px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-secondary)] text-xs font-bold"
                />
                <input
                  type="number"
                  min={1}
                  max={600}
                  value={editingLesson.estimatedDurationMinutes}
                  onChange={(e) =>
                    setEditingLesson({
                      ...editingLesson,
                      estimatedDurationMinutes: Number(e.target.value) || 15,
                    })
                  }
                  placeholder="Duración (min)"
                  className="px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-secondary)] text-xs"
                />
                <select
                  value={editingLesson.status}
                  onChange={(e) => setEditingLesson({ ...editingLesson, status: e.target.value })}
                  className="px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-secondary)] text-xs font-bold"
                >
                  <option value="PUBLISHED">PUBLISHED</option>
                  <option value="DRAFT">DRAFT</option>
                  <option value="ARCHIVED">ARCHIVED</option>
                </select>
                <label className="flex items-center gap-2 px-3 py-2 rounded-xl border border-emerald-500/30 bg-emerald-500/5 text-xs font-bold text-emerald-700 dark:text-emerald-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingLesson.isFreePreview}
                    onChange={(e) =>
                      setEditingLesson({ ...editingLesson, isFreePreview: e.target.checked })
                    }
                    className="accent-emerald-600"
                  />
                  <span>Clase gratuita de muestra</span>
                </label>
              </div>

              {/* Insertion Toolbar */}
              <div className="space-y-2.5 p-3 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-secondary)]">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase text-[var(--text-muted)] mr-1">
                    <Video className="h-3 w-3" /> Multimedia:
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowVideoBox((v) => !v)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold hover:opacity-80"
                  >
                    <ShieldCheck className="h-3 w-3" />
                    + Video Protegido
                  </button>
                  {MULTIMEDIA_SNIPPETS.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      title={item.title}
                      onClick={() => insertIntoLesson(item.snippet)}
                      className="px-2 py-1 rounded-lg border border-[var(--glass-border)] bg-[var(--bg-primary)] text-[11px] font-semibold hover:border-[var(--accent)] hover:text-[var(--accent)]"
                    >
                      + {item.label}
                    </button>
                  ))}
                </div>

                {showVideoBox && (
                  <div className="space-y-3 p-3 rounded-xl bg-[var(--bg-primary)] border border-emerald-500/30">
                    <div className="space-y-1 text-[11px]">
                      <div className="font-bold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1.5">
                        <Lock className="h-3.5 w-3.5" />
                        Video YouTube Protegido (sin almacenar archivos en la BD)
                      </div>
                      <p className="text-[var(--text-muted)] leading-relaxed">
                        Subí tu video a YouTube como <strong>No listado</strong> y pegá el enlace
                        aquí. Se reproduce con controles propios, sin enlace visible, sin clic
                        derecho y con marca de agua dinámica del alumno.
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2 items-center">
                      <input
                        placeholder="Título del video (ej. Definición de grupo)"
                        value={videoTitleInput}
                        onChange={(e) => setVideoTitleInput(e.target.value)}
                        className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded-lg border border-[var(--glass-border)] bg-[var(--bg-secondary)] text-xs"
                      />
                      <input
                        type="url"
                        placeholder="https://www.youtube.com/watch?v=... o https://youtu.be/..."
                        value={youtubeUrlInput}
                        onChange={(e) => setYoutubeUrlInput(e.target.value)}
                        className="flex-[1.4] min-w-[230px] px-2.5 py-1.5 rounded-lg border border-[var(--glass-border)] bg-[var(--bg-secondary)] text-xs"
                      />
                      <button
                        type="button"
                        disabled={videoUploading || !youtubeUrlInput.trim()}
                        onClick={() => void handleLinkYouTubeVideo()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold"
                      >
                        {videoUploading ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <ShieldCheck className="h-3.5 w-3.5" />
                        )}
                        {videoUploading ? 'Vinculando...' : 'Guardar e insertar'}
                      </button>
                    </div>

                    {courseVideos.length > 0 && (
                      <div className="space-y-1.5 pt-2 border-t border-[var(--glass-border)]">
                        <div className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
                          Videos vinculados a este curso
                        </div>
                        <ul className="divide-y divide-[var(--glass-border)]">
                          {courseVideos.map((v) => (
                            <li
                              key={v.id}
                              className="py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0">
                                <span className="font-bold text-[var(--text-primary)]">
                                  {v.title}
                                </span>
                                <span className="ml-2 text-[10px] font-mono text-[var(--text-muted)]">
                                  {v.storageProvider === 'YOUTUBE'
                                    ? 'YouTube protegido'
                                    : `${(v.sizeBytes / (1024 * 1024)).toFixed(1)} MB · ${v.storageProvider}`}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    insertIntoLesson(
                                      `\n<ProtectedVideo videoId="${v.id}" title="${v.title.replace(/"/g, "'")}" />\n`
                                    )
                                  }
                                  className="px-2 py-1 rounded-md border border-[var(--accent)]/40 text-[var(--accent)] text-[10px] font-bold"
                                >
                                  Insertar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteProtectedVideo(v.id, v.title)}
                                  className="p-1 text-[var(--text-muted)] hover:text-rose-500"
                                  title="Eliminar video"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase text-[var(--text-muted)] mr-1">
                    <HelpCircle className="h-3 w-3" /> Actividades:
                  </span>
                  {ACTIVITY_SNIPPETS.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => insertIntoLesson(item.snippet)}
                      className="px-2 py-1 rounded-lg border border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold hover:opacity-80"
                    >
                      + {item.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase text-[var(--text-muted)] mr-1">
                    <BookOpen className="h-3 w-3" /> Bloques:
                  </span>
                  {DIDACTIC_SNIPPETS.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => insertIntoLesson(item.snippet)}
                      className="px-2 py-1 rounded-lg border border-[var(--glass-border)] bg-[var(--bg-primary)] text-[10px] font-semibold hover:border-[var(--accent)] hover:text-[var(--accent)]"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase text-[var(--text-muted)] mr-1">
                    <FlaskConical className="h-3 w-3" /> Laboratorios:
                  </span>
                  {LAB_SNIPPETS.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => insertIntoLesson(item.snippet)}
                      className="px-2 py-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold hover:opacity-80"
                    >
                      + {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Editor + Live Rendered Preview */}
              <div className={`grid gap-4 ${showLivePreview ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1'}`}>
                <div className="space-y-1.5">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                    Código MDX / LaTeX
                  </div>
                  <textarea
                    ref={textareaRef}
                    rows={18}
                    value={editingLesson.rawContent}
                    onChange={(e) =>
                      setEditingLesson({ ...editingLesson, rawContent: e.target.value })
                    }
                    className="w-full p-3 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-secondary)] text-xs font-mono text-[var(--text-primary)] outline-none focus:ring-2 focus:ring-[var(--accent)]"
                  />
                </div>

                {showLivePreview && (
                  <div className="space-y-1.5 min-w-0">
                    <div className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[var(--accent)]">
                      <Sparkles className="h-3 w-3" />
                      Vista previa interactiva en vivo
                    </div>
                    <div className="max-h-[460px] overflow-y-auto p-4 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-secondary)]">
                      <LessonLivePreview
                        source={editingLesson.rawContent}
                        courseSlug={course?.slug}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveLesson()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--accent)] text-white text-xs font-bold"
                >
                  <Save className="h-3.5 w-3.5" />
                  Guardar lección
                </button>
              </div>
            </div>
          )}

          {/* Add New Unit */}
          <form onSubmit={handleAddUnit} className="grid grid-cols-1 md:grid-cols-5 gap-3 items-center">
            <input
              required
              placeholder="Nueva unidad (ej. Unidad 7: Homomorfismos)"
              value={newUnitTitle}
              onChange={(e) => setNewUnitTitle(e.target.value)}
              className="md:col-span-2 px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-xs"
            />
            <input
              placeholder="Descripción breve (opcional)"
              value={newUnitDesc}
              onChange={(e) => setNewUnitDesc(e.target.value)}
              className="md:col-span-2 px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-xs"
            />
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--accent)] text-white text-xs font-bold"
            >
              <Plus className="h-3.5 w-3.5" />
              Agregar unidad
            </button>
          </form>

          {/* Units & Reorderable Lessons */}
          <div className="space-y-4">
            {course?.units.map((unit, uIdx) => (
              <div
                key={unit.id}
                className="rounded-2xl border border-[var(--glass-border)] bg-[var(--bg-primary)]/60 overflow-hidden"
              >
                <div className="px-4 py-3 bg-[var(--bg-primary)] border-b border-[var(--glass-border)]">
                  {editingUnitId === unit.id ? (
                    <form onSubmit={handleUpdateUnit} className="space-y-2">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        <input
                          required
                          minLength={2}
                          placeholder="Título de la unidad"
                          value={editUnitTitle}
                          onChange={(e) => setEditUnitTitle(e.target.value)}
                          className="px-3 py-1.5 rounded-lg border border-[var(--accent)]/50 bg-[var(--bg-secondary)] text-xs font-bold"
                        />
                        <input
                          placeholder="Descripción breve (opcional)"
                          value={editUnitDesc}
                          onChange={(e) => setEditUnitDesc(e.target.value)}
                          className="px-3 py-1.5 rounded-lg border border-[var(--glass-border)] bg-[var(--bg-secondary)] text-xs"
                        />
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingUnitId(null)}
                          className="px-3 py-1 rounded-lg border border-[var(--glass-border)] text-xs font-bold text-[var(--text-muted)]"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          disabled={saving}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[var(--accent)] text-white text-xs font-bold disabled:opacity-50"
                        >
                          <Save className="h-3.5 w-3.5" />
                          Guardar
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div
                          title={unit.title}
                          className="text-xs font-extrabold text-[var(--text-primary)]"
                        >
                          {uIdx + 1}. {unit.title}
                        </div>
                        {unit.description && (
                          <div
                            title={unit.description}
                            className="text-[11px] text-[var(--text-muted)] truncate"
                          >
                            {unit.description}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => startEditUnit(unit)}
                          className="p-1.5 rounded-lg border border-[var(--glass-border)] hover:border-[var(--accent)] text-[var(--text-secondary)]"
                          title="Editar nombre y descripción de la unidad"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleMoveUnit(uIdx, -1)}
                          disabled={uIdx === 0}
                          className="p-1.5 rounded-lg border border-[var(--glass-border)] disabled:opacity-30"
                          title="Subir unidad"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleMoveUnit(uIdx, 1)}
                          disabled={uIdx === course.units.length - 1}
                          className="p-1.5 rounded-lg border border-[var(--glass-border)] disabled:opacity-30"
                          title="Bajar unidad"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setAddingLessonUnitId(addingLessonUnitId === unit.id ? null : unit.id)
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--accent)]/15 text-[var(--accent)] text-[11px] font-bold"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Lección
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteUnit(unit.id, unit.title)}
                          className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-500"
                          title="Eliminar unidad"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {addingLessonUnitId === unit.id && (
                  <form
                    onSubmit={(e) => void handleAddLesson(e, unit.id)}
                    className="p-3 bg-[var(--bg-secondary)] border-b border-[var(--glass-border)] flex flex-wrap gap-2 items-center"
                  >
                    <input
                      required
                      placeholder="Título de la nueva lección"
                      value={newLessonTitle}
                      onChange={(e) => setNewLessonTitle(e.target.value)}
                      className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-[var(--glass-border)] bg-[var(--bg-primary)] text-xs"
                    />
                    <input
                      type="number"
                      min={1}
                      max={600}
                      value={newLessonDuration}
                      onChange={(e) => setNewLessonDuration(Number(e.target.value) || 15)}
                      className="w-20 px-2 py-1.5 rounded-lg border border-[var(--glass-border)] bg-[var(--bg-primary)] text-xs"
                      title="Duración en minutos"
                    />
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                      <input
                        type="checkbox"
                        checked={newLessonFreePreview}
                        onChange={(e) => setNewLessonFreePreview(e.target.checked)}
                        className="accent-emerald-600"
                      />
                      Gratuita
                    </label>
                    <button
                      type="submit"
                      disabled={saving}
                      className="px-3 py-1.5 rounded-lg bg-[var(--accent)] text-white text-xs font-bold"
                    >
                      Crear
                    </button>
                  </form>
                )}

                <ul className="divide-y divide-[var(--glass-border)]">
                  {unit.lessons.length === 0 ? (
                    <li className="px-4 py-3 text-xs text-[var(--text-muted)]">
                      Sin lecciones todavía.
                    </li>
                  ) : (
                    unit.lessons.map((lesson, lIdx) => (
                      <li
                        key={lesson.id}
                        className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs hover:bg-[var(--bg-secondary)]/70"
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <span className="font-mono text-[10px] text-[var(--text-muted)] w-5">
                            {lIdx + 1}.
                          </span>
                          <span
                            title={lesson.title}
                            className="font-bold text-[var(--text-primary)] truncate"
                          >
                            {lesson.title}
                          </span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-tertiary)] text-[var(--text-muted)]">
                            {lesson.status}
                          </span>
                          {lesson.isFreePreview && (
                            <span className="text-[9px] uppercase font-extrabold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                              Gratuita
                            </span>
                          )}
                          <span className="hidden sm:inline-flex items-center gap-1 text-[10px] text-emerald-600">
                            <ThumbsUp className="h-3 w-3" /> {lesson.likes}
                          </span>
                          <span className="hidden sm:inline-flex items-center gap-1 text-[10px] text-rose-500">
                            <ThumbsDown className="h-3 w-3" /> {lesson.dislikes}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleToggleFreePreview(lesson)}
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[10px] font-bold ${
                              lesson.isFreePreview
                                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                : 'border-[var(--glass-border)] text-[var(--text-muted)] hover:border-emerald-500/40'
                            }`}
                            title={
                              lesson.isFreePreview
                                ? 'Quitar acceso gratuito de muestra'
                                : 'Habilitar como clase gratuita de muestra'
                            }
                          >
                            {lesson.isFreePreview ? (
                              <Unlock className="h-3 w-3" />
                            ) : (
                              <Lock className="h-3 w-3" />
                            )}
                            {lesson.isFreePreview ? 'Gratuita' : 'Paga'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleMoveLesson(unit.id, lIdx, -1)}
                            disabled={lIdx === 0}
                            className="p-1 rounded border border-[var(--glass-border)] disabled:opacity-30"
                            title="Subir lección"
                          >
                            <ArrowUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleMoveLesson(unit.id, lIdx, 1)}
                            disabled={lIdx === unit.lessons.length - 1}
                            className="p-1 rounded border border-[var(--glass-border)] disabled:opacity-30"
                            title="Bajar lección"
                          >
                            <ArrowDown className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingLesson(lesson)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[var(--glass-border)] hover:border-[var(--accent)] text-[11px] font-bold"
                            title="Editar contenido"
                          >
                            <Edit3 className="h-3 w-3" />
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteLesson(lesson.id, lesson.title)}
                            className="p-1 text-[var(--text-muted)] hover:text-rose-500"
                            title="Eliminar lección"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </li>
                    ))
                  )}
                </ul>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
