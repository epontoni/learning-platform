'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Send,
  Loader2,
  Sparkles,
  Info,
  History,
  Plus,
  Trash2,
  ShieldAlert,
  BookMarked,
} from 'lucide-react';
import { MathRenderer } from '@/components/MathRenderer';
import { useMDXContext } from '@/components/MDXContext';

type TutorModeKey =
  | 'socratic'
  | 'explanation'
  | 'proof'
  | 'practice'
  | 'diagnostic';

interface Citation {
  sourceLabel: string;
  sourceUrl: string | null;
}

interface Message {
  role: 'user' | 'model';
  message: string;
  citations?: Citation[];
  delegationDetected?: boolean;
}

interface ConversationSummary {
  id: string;
  title: string;
  mode: string;
  updatedAt: string;
}

const MODE_INFO: Record<TutorModeKey, { label: string; desc: string }> = {
  socratic: {
    label: 'Socrático',
    desc: 'Te guía con preguntas y pistas graduadas sin dar la solución final.',
  },
  explanation: {
    label: 'Explicación',
    desc: 'Explica definiciones, teoremas y contraejemplos con citas del curso.',
  },
  proof: {
    label: 'Demostración',
    desc: 'Estructura pruebas, solicita justificar cada paso y detecta saltos lógicos.',
  },
  practice: {
    label: 'Ejercitación',
    desc: 'Propone actividades graduales y analiza tus razonamientos.',
  },
  diagnostic: {
    label: 'Diagnóstico',
    desc: 'Identifica errores conceptuales y sugiere qué reforzar.',
  },
};

const WELCOME_MSG: Message = {
  role: 'model',
  message:
    '¡Hola! Soy tu tutor matemático universitario. Elegí un modo pedagógico y contame qué concepto, demostración o ejercicio querés razonar juntos.',
};

interface AITutorPanelProps {
  contextContent: string;
}

export function AITutorPanel({ contextContent }: AITutorPanelProps) {
  const { courseId, unitId, topicId } = useMDXContext();
  const storageKey = `sigmamath-chat-history/${courseId}/${unitId}/${topicId}`;

  const [messages, setMessages] = React.useState<Message[]>([WELCOME_MSG]);
  const [input, setInput] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [mode, setMode] = React.useState<TutorModeKey>('socratic');
  const [conversationId, setConversationId] = React.useState<string | null>(null);
  const [conversations, setConversations] = React.useState<ConversationSummary[]>([]);
  const [showHistory, setShowHistory] = React.useState(false);
  const [lastLogId, setLastLogId] = React.useState<string | null>(null);
  const [resolvedFeedback, setResolvedFeedback] = React.useState<boolean | null>(null);
  const chatEndRef = React.useRef<HTMLDivElement>(null);

  // Async hydration from localStorage + server conversations (avoids sync setState in effect)
  React.useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      try {
        const stored = localStorage.getItem(storageKey);
        if (stored) {
          setMessages(JSON.parse(stored) as Message[]);
        } else {
          setMessages([WELCOME_MSG]);
        }
      } catch {
        setMessages([WELCOME_MSG]);
      }
      setConversationId(null);
      setLastLogId(null);
      setResolvedFeedback(null);
    });

    fetch(`/api/tutor/conversations?lessonSlug=${encodeURIComponent(topicId)}`)
      .then((res) => (res.ok ? res.json() : { conversations: [] }))
      .then((data: { conversations?: ConversationSummary[] }) => {
        if (!cancelled) setConversations(data.conversations || []);
      })
      .catch(() => {
        // unauthenticated or offline
      });

    return () => {
      cancelled = true;
    };
  }, [storageKey, topicId]);

  const persistLocal = (nextMessages: Message[]) => {
    setMessages(nextMessages);
    try {
      localStorage.setItem(storageKey, JSON.stringify(nextMessages));
    } catch {
      // ignore storage errors
    }
  };

  React.useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const handleLoadConversation = async (id: string) => {
    try {
      const res = await fetch(`/api/tutor/conversations/${id}`);
      if (!res.ok) return;
      const data = await res.json();
      const loaded: Message[] = (data.conversation?.messages || []).map(
        (m: { role: 'USER' | 'MODEL'; content: string; citations?: Citation[] }) => ({
          role: m.role === 'USER' ? 'user' : 'model',
          message: m.content,
          citations: Array.isArray(m.citations) ? m.citations : [],
        })
      );
      setConversationId(id);
      persistLocal(loaded.length > 0 ? loaded : [WELCOME_MSG]);
      setShowHistory(false);
    } catch {
      // ignore
    }
  };

  const handleDeleteConversation = async (id: string) => {
    try {
      const res = await fetch(`/api/tutor/conversations/${id}`, { method: 'DELETE' });
      if (!res.ok) return;
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (conversationId === id) {
        setConversationId(null);
        persistLocal([WELCOME_MSG]);
      }
    } catch {
      // ignore
    }
  };

  const handleNewSession = () => {
    setConversationId(null);
    setLastLogId(null);
    setResolvedFeedback(null);
    persistLocal([WELCOME_MSG]);
    setShowHistory(false);
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || loading) return;

    const userMessage = input.trim();
    setInput('');
    const updatedMessages: Message[] = [...messages, { role: 'user', message: userMessage }];
    persistLocal(updatedMessages);
    setLoading(true);

    const historyPayload = messages.slice(1).map((m) => ({
      role: m.role,
      parts: [{ text: m.message }],
    }));

    try {
      const response = await fetch('/api/tutor/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userMessage,
          context: contextContent,
          courseSlug: courseId,
          unitSlug: unitId,
          lessonSlug: topicId,
          conversationId,
          history: historyPayload,
          mode,
        }),
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || 'No se pudo conectar con el tutor de IA.');
      }

      const data = await response.json();
      if (data.conversationId) setConversationId(data.conversationId);
      if (data.pedagogicalLogId) {
        setLastLogId(data.pedagogicalLogId);
        setResolvedFeedback(null);
      }

      persistLocal([
        ...updatedMessages,
        {
          role: 'model',
          message: data.message || data.error || 'Sin respuesta.',
          citations: Array.isArray(data.citations) ? data.citations : [],
          delegationDetected: Boolean(data.delegationDetected),
        },
      ]);
    } catch (err: unknown) {
      persistLocal([
        ...updatedMessages,
        {
          role: 'model',
          message:
            err instanceof Error
              ? err.message
              : 'Ocurrió un error de comunicación con el tutor IA.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleResolveTelemetry = async (autonomous: boolean) => {
    if (!lastLogId) return;
    setResolvedFeedback(autonomous);
    await fetch('/api/tutor/telemetry/resolve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ logId: lastLogId, resolvedWithoutAssistance: autonomous }),
    }).catch(() => {});
  };

  return (
    <div className="flex flex-col h-full bg-[var(--bg-secondary)] overflow-hidden">
      {/* Top Controls */}
      <div className="p-3 border-b border-[var(--glass-border)] bg-[var(--bg-primary)]/40 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-[var(--text-primary)]">
            <Sparkles className="h-4 w-4 text-[var(--accent)]" />
            <span>Tutor IA</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleNewSession}
              className="p-1.5 rounded-lg hover:bg-[var(--bg-tertiary)] text-[var(--text-muted)] hover:text-[var(--accent)]"
              title="Nueva conversación"
            >
              <Plus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              className={`p-1.5 rounded-lg hover:bg-[var(--bg-tertiary)] ${
                showHistory ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
              }`}
              title="Historial de sesiones"
            >
              <History className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 5 Pedagogical Modes */}
        <div className="flex flex-wrap gap-1">
          {(Object.keys(MODE_INFO) as TutorModeKey[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setMode(key)}
              className={`px-2 py-1 rounded-md text-[10px] font-bold transition-all ${
                mode === key
                  ? 'bg-[var(--accent)] text-white'
                  : 'bg-[var(--bg-tertiary)] text-[var(--text-secondary)] hover:text-[var(--accent)]'
              }`}
            >
              {MODE_INFO[key].label}
            </button>
          ))}
        </div>

        <div className="flex items-start gap-1.5 text-[10px] text-[var(--text-muted)] leading-snug">
          <Info className="h-3.5 w-3.5 text-[var(--accent)] shrink-0 mt-0.5" />
          <span>{MODE_INFO[mode].desc}</span>
        </div>
      </div>

      {/* History Drawer */}
      {showHistory ? (
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          <div className="text-[11px] font-bold text-[var(--text-muted)] uppercase">
            Sesiones guardadas
          </div>
          {conversations.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-4">
              Iniciá sesión para guardar y recuperar tus conversaciones del tutor IA.
            </p>
          ) : (
            conversations.map((conv) => (
              <div
                key={conv.id}
                className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)]/50 hover:border-[var(--accent)]/40"
              >
                <button
                  type="button"
                  onClick={() => handleLoadConversation(conv.id)}
                  className="text-left flex-1 min-w-0"
                >
                  <div className="text-xs font-bold text-[var(--text-primary)] truncate">
                    {conv.title}
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)]">{conv.mode}</div>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteConversation(conv.id)}
                  className="p-1 text-[var(--text-muted)] hover:text-rose-500"
                  aria-label="Eliminar conversación"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      ) : (
        <>
          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-3 space-y-3 min-h-0">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex flex-col max-w-[92%] ${
                  m.role === 'user' ? 'ml-auto items-end' : 'mr-auto items-start'
                }`}
              >
                <div
                  className={`p-3 rounded-2xl text-xs leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-[var(--accent)] text-white rounded-br-none'
                      : 'bg-[var(--bg-primary)] text-[var(--text-primary)] rounded-bl-none border border-[var(--glass-border)]'
                  }`}
                >
                  {m.delegationDetected && (
                    <div className="mb-2 flex items-center gap-1.5 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                      <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                      <span>Modo autonomía activado: pista progresiva sin solución directa</span>
                    </div>
                  )}
                  <MathRenderer text={m.message} showCopyOnDisplay={false} />
                  {m.citations && m.citations.length > 0 && (
                    <div className="mt-2 pt-2 border-t border-[var(--glass-border)] space-y-1">
                      <div className="text-[9px] font-bold uppercase text-[var(--text-muted)] flex items-center gap-1">
                        <BookMarked className="h-3 w-3" />
                        Fuentes del curso
                      </div>
                      {m.citations.map((cit, cIdx) => (
                        <div key={cIdx} className="text-[10px] text-[var(--accent)] truncate">
                          {cit.sourceUrl ? (
                            <Link href={cit.sourceUrl} className="hover:underline">
                              {cit.sourceLabel}
                            </Link>
                          ) : (
                            <span>{cit.sourceLabel}</span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <span className="text-[9px] text-[var(--text-muted)] mt-1 px-1">
                  {m.role === 'user' ? 'Tú' : 'Tutor IA'}
                </span>
              </div>
            ))}
            {loading && (
              <div className="flex items-center space-x-2 text-[var(--text-muted)] text-xs pl-1">
                <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" />
                <span>Analizando tu razonamiento...</span>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Autonomy Telemetry Micro-Prompt */}
          {lastLogId && resolvedFeedback === null && (
            <div className="px-3 py-2 bg-[var(--bg-primary)]/70 border-t border-[var(--glass-border)] flex items-center justify-between gap-2 text-[10px]">
              <span className="text-[var(--text-secondary)]">¿Pudiste resolverlo por tu cuenta?</span>
              <div className="flex gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => handleResolveTelemetry(true)}
                  className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold"
                >
                  Sí, solo
                </button>
                <button
                  type="button"
                  onClick={() => handleResolveTelemetry(false)}
                  className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold"
                >
                  Con pista
                </button>
              </div>
            </div>
          )}

          {/* Input */}
          <form
            onSubmit={handleSend}
            className="p-3 border-t border-[var(--glass-border)] bg-[var(--bg-primary)]/40 flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={loading}
              placeholder="Tu duda o paso lógico (admite $LaTeX$)..."
              className="flex-1 min-w-0 px-3 py-2 border border-[var(--glass-border)] rounded-xl bg-[var(--bg-secondary)] text-xs text-[var(--text-primary)] outline-none focus:ring-2 focus:ring-[var(--accent)]"
            />
            <button
              type="submit"
              disabled={!input.trim() || loading}
              className="p-2 bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:bg-[var(--bg-tertiary)] disabled:text-[var(--text-muted)] text-white rounded-xl transition-all shrink-0"
              aria-label="Enviar mensaje"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </>
      )}
    </div>
  );
}
