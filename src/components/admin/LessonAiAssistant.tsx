'use client';

import * as React from 'react';
import {
  Sparkles,
  Loader2,
  Copy,
  Check,
  X,
  Wand2,
  MessageSquare,
  Send,
  RotateCcw,
  Eye,
  Code2,
  Replace,
  CornerDownLeft,
  AlertCircle,
} from 'lucide-react';
import { MathRenderer } from '@/components/MathRenderer';
import { LessonLivePreview } from '@/components/admin/LessonLivePreview';
import type { EditorialAiMode } from '@/lib/ai/editorial-assistant';

interface LessonAiAssistantProps {
  courseId: string;
  courseTitle?: string;
  lessonTitle?: string;
  currentLessonContent?: string;
  hasActiveLesson: boolean;
  getSelectedText?: () => string;
  onInsertAtCursor?: (text: string) => void;
  onReplaceSelection?: (text: string) => void;
  onReplaceAll?: (text: string) => void;
  onClose?: () => void;
}

type TransformMode = Exclude<EditorialAiMode, 'custom'>;

interface ChatMessage {
  role: 'user' | 'model';
  text: string;
}

const TRANSFORM_MODES: Array<{ id: TransformMode; label: string; desc: string }> = [
  {
    id: 'format_latex',
    label: 'Formatear LaTeX / MDX',
    desc: 'Convierte fórmulas, conjuntos y símbolos a KaTeX limpio sin cambiar el contenido.',
  },
  {
    id: 'structure_mdx',
    label: 'Estructurar en bloques',
    desc: 'Organiza el texto con títulos y bloques didácticos (Definición, Teorema, Ejemplo...).',
  },
  {
    id: 'create_exercise',
    label: 'Crear ejercicio',
    desc: 'Genera actividades interactivas (QuizMultipleChoice, ExerciseEngine, etc.) listas para insertar.',
  },
  {
    id: 'improve_clarity',
    label: 'Mejorar claridad',
    desc: 'Pulido de redacción didáctica, notación y rigor matemático.',
  },
];

const CHAT_STARTERS = [
  'Proponé 2 ejercicios de opción múltiple sobre este tema',
  'Revisá si hay saltos lógicos o errores de notación',
  'Sugerí un contraejemplo interesante para esta definición',
  'Armá un diagrama Mermaid que resuma los conceptos',
];

export function LessonAiAssistant({
  courseId,
  courseTitle,
  lessonTitle,
  currentLessonContent = '',
  hasActiveLesson,
  getSelectedText,
  onInsertAtCursor,
  onReplaceSelection,
  onReplaceAll,
  onClose,
}: LessonAiAssistantProps) {
  const [activeTab, setActiveTab] = React.useState<'transform' | 'chat'>('transform');
  const [mode, setMode] = React.useState<TransformMode>('format_latex');
  const [sourceText, setSourceText] = React.useState('');
  const [instruction, setInstruction] = React.useState('');
  const [result, setResult] = React.useState('');
  const [resultView, setResultView] = React.useState<'code' | 'preview'>('code');
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [infoMsg, setInfoMsg] = React.useState<string | null>(null);
  const [copiedKey, setCopiedKey] = React.useState<string | null>(null);

  // General chat state
  const [useLessonContext, setUseLessonContext] = React.useState(true);
  const [chatInput, setChatInput] = React.useState('');
  const [chatMessages, setChatMessages] = React.useState<ChatMessage[]>([]);
  const [chatLoading, setChatLoading] = React.useState(false);
  const chatEndRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, chatLoading]);

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setError('No se pudo copiar al portapapeles.');
    }
  };

  const handleBringSelection = () => {
    setError(null);
    setInfoMsg(null);
    const selected = getSelectedText?.().trim() || '';
    if (!selected) {
      setInfoMsg('Primero seleccioná un fragmento de texto en el editor MDX.');
      return;
    }
    setSourceText(selected);
    setInfoMsg('Fragmento seleccionado cargado.');
  };

  const handleBringAllLesson = () => {
    setError(null);
    setInfoMsg(null);
    if (!currentLessonContent.trim()) {
      setInfoMsg('La lección actual todavía está vacía.');
      return;
    }
    setSourceText(currentLessonContent);
    setInfoMsg('Contenido completo de la lección cargado.');
  };

  const handleTransform = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sourceText.trim() && !instruction.trim()) {
      setError('Pegá un texto o escribí una indicación antes de procesar.');
      return;
    }
    setLoading(true);
    setError(null);
    setInfoMsg(null);
    try {
      const res = await fetch('/api/admin/ai-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseId,
          mode,
          sourceText,
          instruction,
          courseTitle: courseTitle || '',
          lessonTitle: lessonTitle || '',
          currentLessonContent: hasActiveLesson ? currentLessonContent : '',
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'No se pudo procesar con el asistente IA.');
        return;
      }
      setResult(json.output || '');
      setResultView('code');
    } catch {
      setError('Error de conexión con el asistente IA.');
    } finally {
      setLoading(false);
    }
  };

  const sendChatMessage = async (rawPrompt: string) => {
    const prompt = rawPrompt.trim();
    if (!prompt || chatLoading) return;
    setChatInput('');
    setError(null);
    const nextHistory: ChatMessage[] = [...chatMessages, { role: 'user', text: prompt }];
    setChatMessages(nextHistory);
    setChatLoading(true);

    try {
      const res = await fetch('/api/admin/ai-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseId,
          mode: 'custom',
          instruction: prompt,
          courseTitle: courseTitle || '',
          lessonTitle: lessonTitle || '',
          currentLessonContent:
            hasActiveLesson && useLessonContext ? currentLessonContent : '',
          history: chatMessages.slice(-12),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'No se pudo obtener respuesta del asistente IA.');
        return;
      }
      setChatMessages([...nextHistory, { role: 'model', text: json.output || '' }]);
    } catch {
      setError('Error de conexión con el asistente IA.');
    } finally {
      setChatLoading(false);
    }
  };

  const activeModeMeta = TRANSFORM_MODES.find((m) => m.id === mode) ?? TRANSFORM_MODES[0];

  return (
    <div className="rounded-2xl border border-violet-500/40 bg-violet-500/[0.04] p-3 sm:p-4 space-y-3 min-w-0">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="p-1.5 rounded-lg bg-violet-500/15 text-violet-600 dark:text-violet-300 shrink-0">
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-extrabold text-[var(--text-primary)]">
              Asistente Editorial IA
            </div>
            <div className="text-[10px] text-[var(--text-muted)] truncate">
              Formateá texto a LaTeX/MDX al instante o pedí ayuda general para tu curso
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="inline-flex rounded-lg border border-[var(--glass-border)] bg-[var(--bg-secondary)] p-0.5 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setActiveTab('transform')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition-colors ${
                activeTab === 'transform'
                  ? 'bg-violet-600 text-white'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Wand2 className="h-3 w-3" />
              Formatear
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('chat')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition-colors ${
                activeTab === 'chat'
                  ? 'bg-violet-600 text-white'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <MessageSquare className="h-3 w-3" />
              Chat general
            </button>
          </div>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg border border-[var(--glass-border)] bg-[var(--bg-secondary)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              aria-label="Cerrar asistente IA"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-700 dark:text-rose-300">
          <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}
      {infoMsg && (
        <div className="p-2 rounded-xl bg-sky-500/10 border border-sky-500/30 text-[11px] text-sky-700 dark:text-sky-300">
          {infoMsg}
        </div>
      )}

      {/* TAB 1: Transform / Format LaTeX */}
      {activeTab === 'transform' && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {TRANSFORM_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors border ${
                  mode === m.id
                    ? 'bg-violet-600 text-white border-violet-600'
                    : 'bg-[var(--bg-secondary)] border-[var(--glass-border)] text-[var(--text-secondary)] hover:border-violet-500/50'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-[var(--text-muted)]">{activeModeMeta.desc}</p>

          <form onSubmit={handleTransform} className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                Texto original a reescribir
              </label>
              <div className="flex flex-wrap gap-1.5">
                {hasActiveLesson && (
                  <>
                    <button
                      type="button"
                      onClick={handleBringSelection}
                      className="px-2 py-0.5 rounded-md border border-[var(--glass-border)] bg-[var(--bg-secondary)] text-[10px] font-bold hover:border-violet-500/50"
                    >
                      Traer selección
                    </button>
                    <button
                      type="button"
                      onClick={handleBringAllLesson}
                      className="px-2 py-0.5 rounded-md border border-[var(--glass-border)] bg-[var(--bg-secondary)] text-[10px] font-bold hover:border-violet-500/50"
                    >
                      Traer lección completa
                    </button>
                  </>
                )}
                {sourceText && (
                  <button
                    type="button"
                    onClick={() => {
                      setSourceText('');
                      setResult('');
                      setInfoMsg(null);
                    }}
                    className="px-2 py-0.5 rounded-md text-[10px] font-bold text-[var(--text-muted)] hover:text-rose-500"
                  >
                    Limpiar
                  </button>
                )}
              </div>
            </div>

            <textarea
              rows={5}
              value={sourceText}
              onChange={(e) => setSourceText(e.target.value)}
              placeholder="Pegá acá texto sin formato, apuntes o fórmulas (ej. B[a, b] = {f | para algún M en R, |f(x)| <= M para todo x en [a, b]})..."
              className="w-full p-3 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-secondary)] text-xs font-mono text-[var(--text-primary)] outline-none focus:ring-2 focus:ring-violet-500"
            />

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={instruction}
                onChange={(e) => setInstruction(e.target.value)}
                placeholder="Indicación opcional (ej. usá DefinitionBlock y conservá la numeración)..."
                className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-secondary)] text-xs text-[var(--text-primary)] outline-none focus:ring-2 focus:ring-violet-500"
              />
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white text-xs font-bold shrink-0"
              >
                {loading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Wand2 className="h-3.5 w-3.5" />
                )}
                {loading ? 'Procesando...' : 'Procesar con IA'}
              </button>
            </div>
          </form>

          {result && (
            <div className="space-y-2.5 pt-2 border-t border-violet-500/20">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex rounded-lg border border-[var(--glass-border)] bg-[var(--bg-secondary)] p-0.5 text-[10px] font-bold">
                  <button
                    type="button"
                    onClick={() => setResultView('code')}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded ${
                      resultView === 'code'
                        ? 'bg-[var(--accent)] text-white'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    <Code2 className="h-3 w-3" />
                    Código MDX/LaTeX
                  </button>
                  <button
                    type="button"
                    onClick={() => setResultView('preview')}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded ${
                      resultView === 'preview'
                        ? 'bg-[var(--accent)] text-white'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    <Eye className="h-3 w-3" />
                    Vista previa
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void copyText(result, 'result')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--glass-border)] bg-[var(--bg-secondary)] text-[11px] font-bold hover:border-violet-500"
                  >
                    {copiedKey === 'result' ? (
                      <Check className="h-3 w-3 text-emerald-500" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    {copiedKey === 'result' ? 'Copiado' : 'Copiar'}
                  </button>
                  {hasActiveLesson && (
                    <>
                      <button
                        type="button"
                        onClick={() => onInsertAtCursor?.(`\n${result}\n`)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--accent)] text-white text-[11px] font-bold hover:bg-[var(--accent-hover)]"
                      >
                        <CornerDownLeft className="h-3 w-3" />
                        Insertar en cursor
                      </button>
                      <button
                        type="button"
                        onClick={() => onReplaceSelection?.(result)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-violet-500/40 bg-violet-500/10 text-violet-700 dark:text-violet-300 text-[11px] font-bold hover:bg-violet-500/20"
                      >
                        <Replace className="h-3 w-3" />
                        Reemplazar selección
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (
                            window.confirm(
                              '¿Reemplazar todo el contenido actual del editor por el resultado de la IA?'
                            )
                          ) {
                            onReplaceAll?.(result);
                          }
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200 text-[11px] font-bold hover:bg-amber-500/20"
                      >
                        Reemplazar lección
                      </button>
                    </>
                  )}
                </div>
              </div>

              {resultView === 'code' ? (
                <textarea
                  rows={8}
                  value={result}
                  onChange={(e) => setResult(e.target.value)}
                  className="w-full p-3 rounded-xl border border-emerald-500/30 bg-[var(--bg-secondary)] text-xs font-mono text-[var(--text-primary)] outline-none"
                />
              ) : (
                <div className="max-h-[320px] overflow-y-auto p-4 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-secondary)]">
                  <LessonLivePreview source={result} courseSlug={courseTitle} />
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: General multi-turn editorial chat */}
      {activeTab === 'chat' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            {hasActiveLesson ? (
              <label className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-secondary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={useLessonContext}
                  onChange={(e) => setUseLessonContext(e.target.checked)}
                  className="accent-violet-600"
                />
                Usar la lección actual como contexto
              </label>
            ) : (
              <span className="text-[var(--text-muted)]">
                Conversación general sobre el curso <strong>{courseTitle || ''}</strong>
              </span>
            )}
            {chatMessages.length > 0 && (
              <button
                type="button"
                onClick={() => setChatMessages([])}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--text-muted)] hover:text-violet-600"
              >
                <RotateCcw className="h-3 w-3" />
                Nueva conversación
              </button>
            )}
          </div>

          {chatMessages.length === 0 && (
            <div className="flex flex-wrap gap-1.5">
              {CHAT_STARTERS.map((starter) => (
                <button
                  key={starter}
                  type="button"
                  onClick={() => void sendChatMessage(starter)}
                  className="px-2.5 py-1.5 rounded-lg border border-[var(--glass-border)] bg-[var(--bg-secondary)] text-[11px] text-[var(--text-secondary)] hover:border-violet-500/50 hover:text-[var(--text-primary)] text-left"
                >
                  {starter}
                </button>
              ))}
            </div>
          )}

          <div className="max-h-[300px] overflow-y-auto space-y-2.5 pr-1">
            {chatMessages.map((msg, idx) => (
              <div
                key={idx}
                className={`rounded-xl p-3 text-xs ${
                  msg.role === 'user'
                    ? 'bg-violet-600 text-white ml-8'
                    : 'bg-[var(--bg-secondary)] border border-[var(--glass-border)] text-[var(--text-primary)] mr-4 space-y-2'
                }`}
              >
                {msg.role === 'user' ? (
                  <p className="whitespace-pre-wrap">{msg.text}</p>
                ) : (
                  <>
                    <div className="min-w-0 overflow-x-auto">
                      <MathRenderer text={msg.text} />
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[var(--glass-border)]">
                      <button
                        type="button"
                        onClick={() => void copyText(msg.text, `chat-${idx}`)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[var(--glass-border)] text-[10px] font-bold hover:border-violet-500"
                      >
                        {copiedKey === `chat-${idx}` ? (
                          <Check className="h-3 w-3 text-emerald-500" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        {copiedKey === `chat-${idx}` ? 'Copiado' : 'Copiar'}
                      </button>
                      {hasActiveLesson && (
                        <button
                          type="button"
                          onClick={() => onInsertAtCursor?.(`\n${msg.text}\n`)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[var(--accent)] text-white text-[10px] font-bold hover:bg-[var(--accent-hover)]"
                        >
                          <CornerDownLeft className="h-3 w-3" />
                          Insertar en lección
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            ))}
            {chatLoading && (
              <div className="flex items-center gap-2 text-xs text-[var(--text-muted)] px-1">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-violet-600" />
                <span>Redactando respuesta...</span>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendChatMessage(chatInput);
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={chatInput}
              disabled={chatLoading}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Pedile lo que necesites (ej. corregí esta prueba, armá un ejemplo, etc.)..."
              className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-secondary)] text-xs text-[var(--text-primary)] outline-none focus:ring-2 focus:ring-violet-500"
            />
            <button
              type="submit"
              disabled={!chatInput.trim() || chatLoading}
              className="inline-flex items-center justify-center p-2 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white shrink-0"
              aria-label="Enviar consulta"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
