'use client';

import * as React from 'react';
import Link from 'next/link';
import { useProgress } from '@/hooks/useProgress';
import { celebrateCourseCompletion } from '@/utils/celebration';
import { AITutorPanel } from './AITutorPanel';
import {
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  PlayCircle,
  FileText,
  HelpCircle,
  CheckCircle,
  ThumbsUp,
  ThumbsDown,
  Sparkles,
  List,
  Image as ImageIcon,
  Headphones,
  ExternalLink,
  Compass,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
} from 'lucide-react';

export interface Resource {
  title: string;
  type: 'pdf' | 'image' | 'audio' | 'geogebra' | 'link';
  url: string;
}

interface Topic {
  id: string;
  title: string;
  duration?: string;
  resources?: Resource[];
}

interface Unit {
  id: string;
  title: string;
  topics: Topic[];
}

interface Course {
  id: string;
  title: string;
  units: Unit[];
}

interface ReadingLayoutClientProps {
  course: Course;
  currentUnitId: string;
  currentTopicId: string;
  currentTopicTitle: string;
  rawContent: string;
  resources?: Resource[];
  children: React.ReactNode;
}

/**
 * Single-tree responsive reading environment:
 * - Desktop: 3 resizable panels (Syllabus | Academic Content & Exercises | AI Tutor)
 * - Mobile: clean single-mounted content with tab switcher and drawer menu
 * Eliminates the previous duplicate DOM mounting of `{children}`!
 */
export function ReadingLayoutClient({
  course,
  currentUnitId,
  currentTopicId,
  currentTopicTitle,
  rawContent,
  resources = [],
  children,
}: ReadingLayoutClientProps) {
  const {
    progress,
    isLoaded,
    markCompleted,
    saveFeedback,
    touchTopic,
    getCourseProgressPercentage,
  } = useProgress();

  const [sidebarDrawerOpen, setSidebarDrawerOpen] = React.useState(false);
  const [showLeftPanel, setShowLeftPanel] = React.useState(true);
  const [showRightPanel, setShowRightPanel] = React.useState(true);
  const [mobileView, setMobileView] = React.useState<'content' | 'chat'>('content');
  const [feedbackNotice, setFeedbackNotice] = React.useState<string | null>(null);
  const [activePreviewResource, setActivePreviewResource] = React.useState<Resource | null>(null);

  // Resizable desktop panel widths
  const [leftWidth, setLeftWidth] = React.useState(260);
  const [rightWidth, setRightWidth] = React.useState(360);
  const dragRef = React.useRef<'left' | 'right' | null>(null);

  React.useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!dragRef.current) return;
      if (dragRef.current === 'left') {
        setLeftWidth(Math.max(200, Math.min(380, e.clientX)));
      } else {
        setRightWidth(Math.max(280, Math.min(540, window.innerWidth - e.clientX)));
      }
    };
    const onUp = () => {
      dragRef.current = null;
      document.body.style.cursor = '';
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, []);

  // Track active study time every 60 seconds
  React.useEffect(() => {
    const timer = setInterval(() => {
      touchTopic(course.id, currentUnitId, currentTopicId, 60);
    }, 60_000);
    return () => clearInterval(timer);
  }, [course.id, currentUnitId, currentTopicId, touchTopic]);

  const getResourceIcon = (type: Resource['type']) => {
    switch (type) {
      case 'pdf':
        return <FileText className="h-4 w-4" />;
      case 'image':
        return <ImageIcon className="h-4 w-4" />;
      case 'audio':
        return <Headphones className="h-4 w-4" />;
      case 'geogebra':
        return <Compass className="h-4 w-4" />;
      case 'link':
        return <ExternalLink className="h-4 w-4" />;
      default:
        return <FileText className="h-4 w-4" />;
    }
  };

  const handleResourceClick = (res: Resource) => {
    if (res.type === 'link') {
      window.open(res.url, '_blank', 'noopener,noreferrer');
    } else {
      setActivePreviewResource(res);
    }
  };

  const lessonKey = `${course.id}/${currentUnitId}/${currentTopicId}`;
  const isActiveTopicDone = progress[lessonKey]?.isCompleted || false;
  const rawStoredFeedback = progress[lessonKey]?.feedbackRating;
  const feedback: 'like' | 'dislike' | null =
    rawStoredFeedback === 'like' || rawStoredFeedback === 'dislike' ? rawStoredFeedback : null;
  const totalTopicsCount = course.units.reduce((acc, unit) => acc + unit.topics.length, 0);
  const progressPercent = getCourseProgressPercentage(course.id, totalTopicsCount);

  const flatTopics = course.units.flatMap((u) =>
    u.topics.map((t) => ({ ...t, unitId: u.id }))
  );
  const currentIdx = flatTopics.findIndex(
    (t) => t.id === currentTopicId && t.unitId === currentUnitId
  );
  const prevTopic = currentIdx > 0 ? flatTopics[currentIdx - 1] : null;
  const nextTopic = currentIdx < flatTopics.length - 1 ? flatTopics[currentIdx + 1] : null;

  const handleToggleComplete = () => {
    const nowCompleting = !isActiveTopicDone;
    markCompleted(course.id, currentUnitId, currentTopicId, nowCompleting);
    if (nowCompleting) {
      const completedAfter =
        Object.keys(progress).filter(
          (key) => key.startsWith(`${course.id}/`) && progress[key].isCompleted
        ).length + 1;
      if (completedAfter >= totalTopicsCount) {
        setTimeout(() => celebrateCourseCompletion(), 300);
      }
    }
  };

  const handleFeedback = async (next: 'like' | 'dislike') => {
    const updated = feedback === next ? null : next;
    setFeedbackNotice(null);
    const res = await saveFeedback(course.id, currentUnitId, currentTopicId, updated);
    if (updated === null) {
      setFeedbackNotice('Opinión quitada.');
    } else if (res.persisted) {
      setFeedbackNotice('¡Gracias! Opinión guardada.');
    } else {
      setFeedbackNotice('Guardado localmente (iniciá sesión para enviarlo al docente).');
    }
  };

  const getTopicIcon = (topicId: string) => {
    if (topicId.includes('quiz') || topicId.includes('cuestionario')) {
      return <HelpCircle className="h-4 w-4 shrink-0" />;
    }
    if (topicId.includes('video') || topicId.includes('introduccion')) {
      return <PlayCircle className="h-4 w-4 shrink-0" />;
    }
    return <FileText className="h-4 w-4 shrink-0" />;
  };

  const syllabusContent = (
    <div className="h-full overflow-y-auto p-4 space-y-5">
      <div className="bg-[var(--bg-primary)]/60 border border-[var(--glass-border)] p-3.5 rounded-xl flex items-center justify-between">
        <div className="space-y-0.5">
          <span className="text-[10px] uppercase font-bold tracking-wider text-[var(--text-muted)]">
            Progreso del curso
          </span>
          <div className="text-sm font-extrabold text-[var(--text-primary)]">
            {progressPercent}% Completado
          </div>
        </div>
        <div className="relative w-10 h-10 flex items-center justify-center shrink-0">
          <svg className="w-10 h-10 transform -rotate-90">
            <circle
              cx="20"
              cy="20"
              r="16"
              stroke="currentColor"
              strokeWidth="2.5"
              className="text-slate-200 dark:text-slate-800"
              fill="transparent"
            />
            <circle
              cx="20"
              cy="20"
              r="16"
              stroke="var(--accent)"
              strokeWidth="2.5"
              strokeDasharray="100.5"
              strokeDashoffset={100.5 - (100.5 * progressPercent) / 100}
              fill="transparent"
            />
          </svg>
          <span className="absolute text-[9px] font-bold text-[var(--text-primary)]">
            {progressPercent}%
          </span>
        </div>
      </div>

      <div className="space-y-4">
        {course.units.map((unit) => (
          <div key={unit.id} className="space-y-1.5">
            <div className="bg-[var(--bg-primary)] px-3 py-2 rounded-lg border border-[var(--glass-border)] flex items-center justify-between gap-2">
              <span
                title={unit.title}
                className="text-[11px] font-bold text-[var(--text-secondary)] truncate"
              >
                {unit.title}
              </span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-secondary)] border border-[var(--glass-border)] text-[var(--text-muted)] font-medium shrink-0">
                {unit.topics.length}
              </span>
            </div>
            <ul className="space-y-0.5">
              {unit.topics.map((topic) => {
                const isDone = progress[`${course.id}/${unit.id}/${topic.id}`]?.isCompleted || false;
                const isActive = currentUnitId === unit.id && currentTopicId === topic.id;
                return (
                  <li key={topic.id}>
                    <Link
                      href={`/cursos/${course.id}/${unit.id}/${topic.id}`}
                      title={topic.title}
                      onClick={() => setSidebarDrawerOpen(false)}
                      className={`flex items-center space-x-2 px-2.5 py-2 rounded-xl text-xs font-medium transition-colors ${
                        isActive
                          ? 'bg-[var(--border)] text-[var(--accent)] font-bold'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-primary)]'
                      }`}
                    >
                      {isDone ? (
                        <CheckCircle className="h-4 w-4 text-emerald-500 shrink-0" />
                      ) : (
                        getTopicIcon(topic.id)
                      )}
                      <span className="truncate">{topic.title}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="flex-1 flex flex-col bg-[var(--bg-primary)]">
      {/* Mobile Top Bar */}
      <div className="lg:hidden flex items-center justify-between gap-2 px-3 sm:px-4 py-2.5 bg-[var(--bg-secondary)] border-b border-[var(--glass-border)] sticky top-14 sm:top-16 z-30">
        <button
          type="button"
          onClick={() => setSidebarDrawerOpen(true)}
          className="p-2 border border-[var(--glass-border)] rounded-xl text-[var(--text-secondary)] shrink-0"
          aria-label="Abrir temario"
        >
          <Menu className="h-4 w-4" />
        </button>
        <span
          title={currentTopicTitle}
          className="font-bold text-xs flex-1 min-w-0 truncate text-center text-[var(--text-primary)]"
        >
          {currentTopicTitle}
        </span>
        <div className="flex space-x-1 bg-[var(--bg-tertiary)] p-0.5 rounded-lg text-[10px] font-bold shrink-0">
          <button
            type="button"
            onClick={() => setMobileView('content')}
            className={`px-2.5 py-1 rounded-md ${
              mobileView === 'content'
                ? 'bg-[var(--bg-secondary)] text-[var(--accent)] shadow-sm'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            Lección
          </button>
          <button
            type="button"
            onClick={() => setMobileView('chat')}
            className={`px-2.5 py-1 rounded-md ${
              mobileView === 'chat'
                ? 'bg-[var(--bg-secondary)] text-[var(--accent)] shadow-sm'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            Tutor IA
          </button>
        </div>
      </div>

      {/* Three-panel desktop layout (single content mount!) */}
      <div className="flex-1 flex flex-row min-h-[calc(100dvh-3.5rem)] sm:min-h-[calc(100dvh-4rem)]">
        {/* Panel 1: Syllabus Sidebar (Desktop) */}
        {showLeftPanel && (
          <>
            <aside
              className="hidden lg:flex flex-col border-r border-[var(--glass-border)] bg-[var(--bg-secondary)] shrink-0 sticky top-16 h-[calc(100dvh-4rem)]"
              style={{ width: `${leftWidth}px` }}
            >
              <div className="px-4 py-3 border-b border-[var(--glass-border)] flex items-center justify-between">
                <span className="text-xs font-extrabold text-[var(--text-primary)] flex items-center gap-1.5">
                  <List className="h-3.5 w-3.5 text-[var(--accent)]" />
                  Temario
                </span>
                <button
                  type="button"
                  onClick={() => setShowLeftPanel(false)}
                  className="p-1 rounded-lg hover:bg-[var(--bg-tertiary)] text-[var(--text-muted)]"
                  title="Ocultar temario"
                >
                  <PanelLeftClose className="h-4 w-4" />
                </button>
              </div>
              <div className="flex-1 overflow-hidden">{syllabusContent}</div>
            </aside>
            <div
              role="separator"
              aria-orientation="vertical"
              onMouseDown={() => {
                dragRef.current = 'left';
                document.body.style.cursor = 'col-resize';
              }}
              className="hidden lg:block w-1 cursor-col-resize hover:bg-[var(--accent)]/40 transition-colors shrink-0"
            />
          </>
        )}

        {/* Panel 2: Academic Content + Exercises (mounted EXACTLY ONCE) */}
        <main
          className={`flex-1 min-w-0 p-3 sm:p-6 md:p-8 lg:p-10 space-y-5 sm:space-y-6 ${
            mobileView === 'chat' ? 'hidden lg:block' : 'block'
          }`}
        >
          <div className="max-w-4xl mx-auto space-y-6">
            {/* Breadcrumbs & desktop panel toggles */}
            <div className="flex items-center justify-between gap-2">
              <nav className="text-[11px] font-bold text-[var(--text-muted)] flex items-center space-x-2 min-w-0">
                <Link href="/dashboard" className="hover:text-[var(--accent)] transition-colors shrink-0">
                  Cursos
                </Link>
                <span>&gt;</span>
                <Link
                  href={`/cursos/${course.id}`}
                  title={course.title}
                  className="truncate hover:text-[var(--accent)] transition-colors"
                >
                  {course.title}
                </Link>
                <span>&gt;</span>
                <span title={currentTopicTitle} className="text-[var(--text-secondary)] truncate">
                  {currentTopicTitle}
                </span>
              </nav>

              <div className="hidden lg:flex items-center gap-1.5 shrink-0">
                {!showLeftPanel && (
                  <button
                    type="button"
                    onClick={() => setShowLeftPanel(true)}
                    className="p-1.5 rounded-lg border border-[var(--glass-border)] bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--accent)]"
                    title="Mostrar temario"
                  >
                    <PanelLeftOpen className="h-4 w-4" />
                  </button>
                )}
                {!showRightPanel && (
                  <button
                    type="button"
                    onClick={() => setShowRightPanel(true)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--glass-border)] bg-[var(--bg-secondary)] text-xs font-bold text-[var(--accent)]"
                    title="Mostrar tutor IA"
                  >
                    <PanelRightOpen className="h-4 w-4" />
                    Tutor IA
                  </button>
                )}
              </div>
            </div>

            {/* Lesson Title + Prev/Next */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--glass-border)] pb-4">
              <h1 className="text-xl md:text-2xl font-extrabold text-[var(--text-primary)] tracking-tight">
                {currentTopicTitle}
              </h1>
              <div className="flex items-center space-x-2">
                {prevTopic && (
                  <Link
                    href={`/cursos/${course.id}/${prevTopic.unitId}/${prevTopic.id}`}
                    className="p-2 border border-[var(--glass-border)] bg-[var(--bg-secondary)] hover:bg-[var(--bg-tertiary)] rounded-xl text-[var(--text-secondary)] transition-colors"
                    title="Clase Anterior"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Link>
                )}
                {nextTopic && (
                  <Link
                    href={`/cursos/${course.id}/${nextTopic.unitId}/${nextTopic.id}`}
                    className="bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white rounded-xl font-bold flex items-center space-x-1 text-xs px-3 py-2 transition-colors"
                    title="Siguiente Clase"
                  >
                    <span>Siguiente</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Link>
                )}
              </div>
            </div>

            {/* Single MDX Content Container */}
            <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] p-4 sm:p-6 md:p-8 rounded-2xl shadow-sm overflow-x-hidden">
              {children}
            </div>

            {/* Resources Section */}
            {resources && resources.length > 0 && (
              <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] p-4 sm:p-6 rounded-2xl shadow-sm">
                <h3 className="text-xs font-bold text-[var(--text-primary)] mb-3 flex items-center space-x-2">
                  <FileText className="h-4 w-4 text-[var(--accent)]" />
                  <span>Recursos Adicionales</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {resources.map((res, idx) => (
                    <div
                      key={idx}
                      onClick={() => handleResourceClick(res)}
                      className="flex items-center space-x-3 p-3 bg-[var(--bg-primary)]/50 hover:bg-[var(--bg-tertiary)] border border-[var(--glass-border)] rounded-xl cursor-pointer transition-all duration-200 group"
                    >
                      <div className="p-2 bg-[var(--border)] text-[var(--accent)] rounded-lg group-hover:scale-105 transition-transform">
                        {getResourceIcon(res.type)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div title={res.title} className="text-xs font-bold text-[var(--text-primary)] truncate">
                          {res.title}
                        </div>
                        <div className="text-[9px] text-[var(--text-muted)] uppercase font-bold tracking-wider mt-0.5">
                          {res.type}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Feedback, Complete & Prev/Next Navigation Footer */}
            <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] p-4 sm:p-5 rounded-2xl shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row gap-4 justify-between items-center">
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3">
                  <span className="text-xs font-semibold text-[var(--text-muted)]">
                    ¿Te resultó clara esta lección?
                  </span>
                  <div className="flex space-x-1">
                    <button
                      type="button"
                      onClick={() => void handleFeedback('like')}
                      className={`p-2 border rounded-lg transition-colors ${
                        feedback === 'like'
                          ? 'border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                          : 'border-[var(--glass-border)] hover:bg-[var(--bg-tertiary)] text-[var(--text-secondary)]'
                      }`}
                      aria-label="Me resultó útil"
                      aria-pressed={feedback === 'like'}
                    >
                      <ThumbsUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleFeedback('dislike')}
                      className={`p-2 border rounded-lg transition-colors ${
                        feedback === 'dislike'
                          ? 'border-rose-500 bg-rose-500/10 text-rose-600 dark:text-rose-400'
                          : 'border-[var(--glass-border)] hover:bg-[var(--bg-tertiary)] text-[var(--text-secondary)]'
                      }`}
                      aria-label="Puede mejorar"
                      aria-pressed={feedback === 'dislike'}
                    >
                      <ThumbsDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {feedbackNotice && (
                    <span className="text-[11px] font-medium text-[var(--accent)]">
                      {feedbackNotice}
                    </span>
                  )}
                </div>

                {isLoaded && (
                  <button
                    type="button"
                    onClick={handleToggleComplete}
                    className={`flex items-center space-x-2 py-2 px-5 rounded-xl border text-xs font-bold transition-all duration-200 shrink-0 ${
                      isActiveTopicDone
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
                        : 'bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white border-transparent'
                    }`}
                  >
                    {isActiveTopicDone ? (
                      <>
                        <CheckCircle className="h-4 w-4" />
                        <span>Completado</span>
                      </>
                    ) : (
                      <span>Marcar como Completado</span>
                    )}
                  </button>
                )}
              </div>

              {(prevTopic || nextTopic) && (
                <div className="pt-4 border-t border-[var(--glass-border)] flex flex-wrap items-center justify-between gap-3">
                  {prevTopic ? (
                    <Link
                      href={`/cursos/${course.id}/${prevTopic.unitId}/${prevTopic.id}`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[var(--glass-border)] bg-[var(--bg-primary)] hover:bg-[var(--bg-tertiary)] rounded-xl text-xs font-bold text-[var(--text-secondary)] transition-colors"
                    >
                      <ChevronLeft className="h-4 w-4" />
                      <span>Anterior</span>
                    </Link>
                  ) : (
                    <span />
                  )}
                  {nextTopic && (
                    <Link
                      href={`/cursos/${course.id}/${nextTopic.unitId}/${nextTopic.id}`}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white rounded-xl text-xs font-bold transition-colors"
                    >
                      <span>Siguiente</span>
                      <ChevronRight className="h-4 w-4" />
                    </Link>
                  )}
                </div>
              )}
            </div>
          </div>
        </main>

        {/* Panel 3: Contextual AI Tutor (Desktop resizable OR Mobile tab) */}
        {(showRightPanel || mobileView === 'chat') && (
          <>
            {showRightPanel && (
              <div
                role="separator"
                aria-orientation="vertical"
                onMouseDown={() => {
                  dragRef.current = 'right';
                  document.body.style.cursor = 'col-resize';
                }}
                className="hidden lg:block w-1 cursor-col-resize hover:bg-[var(--accent)]/40 transition-colors shrink-0"
              />
            )}
            <aside
              className={`${
                mobileView === 'chat'
                  ? 'flex w-full h-[calc(100dvh-6.75rem)] sm:h-[calc(100dvh-7.25rem)] p-2 sm:p-3 bg-[var(--bg-primary)]'
                  : 'hidden'
              } ${
                showRightPanel
                  ? 'lg:flex lg:p-0 lg:bg-[var(--bg-secondary)] lg:border-l lg:border-[var(--glass-border)] lg:sticky lg:top-16 lg:h-[calc(100dvh-4rem)] lg:w-[var(--right-panel-w)]'
                  : 'lg:hidden'
              } flex-col shrink-0`}
              style={{ ['--right-panel-w' as string]: `${rightWidth}px` } as React.CSSProperties}
            >
              <div className="hidden lg:flex px-4 py-2.5 border-b border-[var(--glass-border)] items-center justify-between">
                <span className="text-xs font-extrabold text-[var(--text-primary)] flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
                  Tutor IA Contextual
                </span>
                <button
                  type="button"
                  onClick={() => setShowRightPanel(false)}
                  className="p-1 rounded-lg hover:bg-[var(--bg-tertiary)] text-[var(--text-muted)]"
                  title="Ocultar tutor"
                >
                  <PanelRightClose className="h-4 w-4" />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-hidden rounded-2xl border border-[var(--glass-border)] lg:rounded-none lg:border-0">
                <AITutorPanel contextContent={rawContent} />
              </div>
            </aside>
          </>
        )}
      </div>

      {/* Mobile Syllabus Drawer */}
      {sidebarDrawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden bg-slate-900/40 backdrop-blur-sm">
          <div className="w-80 max-w-[85vw] bg-[var(--bg-secondary)] h-full flex flex-col border-r border-[var(--glass-border)]">
            <div className="flex items-center justify-between p-4 border-b border-[var(--glass-border)]">
              <span className="font-extrabold text-sm text-[var(--text-primary)]">
                Contenido del Curso
              </span>
              <button
                type="button"
                onClick={() => setSidebarDrawerOpen(false)}
                className="p-1 border border-[var(--glass-border)] rounded-xl"
                aria-label="Cerrar menú"
              >
                <X className="h-4 w-4 text-[var(--text-secondary)]" />
              </button>
            </div>
            <div className="flex-1 overflow-hidden">{syllabusContent}</div>
          </div>
          <div className="flex-1" onClick={() => setSidebarDrawerOpen(false)} />
        </div>
      )}

      {/* Resource Preview Modal */}
      {activePreviewResource && (
        <div className="fixed inset-0 bg-slate-950/65 backdrop-blur-sm z-50 flex items-center justify-center p-2 sm:p-4">
          <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl sm:rounded-3xl w-full max-w-4xl max-h-[90dvh] overflow-hidden flex flex-col shadow-2xl">
            <div className="flex justify-between items-center px-4 sm:px-6 py-3 sm:py-4 border-b border-[var(--glass-border)]">
              <div className="flex items-center space-x-2 min-w-0">
                <div className="p-1.5 bg-[var(--border)] text-[var(--accent)] rounded-lg shrink-0">
                  {getResourceIcon(activePreviewResource.type)}
                </div>
                <span className="font-extrabold text-sm text-[var(--text-primary)] truncate">
                  {activePreviewResource.title}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActivePreviewResource(null)}
                className="p-1.5 border border-[var(--glass-border)] rounded-xl hover:bg-[var(--bg-tertiary)] text-[var(--text-muted)] shrink-0"
                aria-label="Cerrar vista previa"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-auto p-3 sm:p-6 flex items-center justify-center bg-[var(--bg-primary)]/40">
              {activePreviewResource.type === 'image' && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={activePreviewResource.url}
                  alt={activePreviewResource.title}
                  className="max-h-[65dvh] sm:max-h-[70vh] w-auto object-contain rounded-xl shadow-md"
                />
              )}
              {(activePreviewResource.type === 'pdf' ||
                activePreviewResource.type === 'geogebra') && (
                <iframe
                  src={activePreviewResource.url}
                  title={activePreviewResource.title}
                  className="w-full h-[65dvh] sm:h-[70vh] rounded-xl border border-[var(--glass-border)] bg-white"
                  allowFullScreen
                />
              )}
              {activePreviewResource.type === 'audio' && (
                <div className="flex flex-col items-center justify-center p-10 bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl space-y-4 max-w-md w-full">
                  <Headphones className="h-10 w-10 text-[var(--accent)]" />
                  <div className="text-sm font-bold text-[var(--text-primary)]">
                    {activePreviewResource.title}
                  </div>
                  <audio controls src={activePreviewResource.url} className="w-full" />
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
