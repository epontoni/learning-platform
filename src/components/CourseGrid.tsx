'use client';

import * as React from 'react';
import Link from 'next/link';
import { useProgress } from '@/hooks/useProgress';
import { Search, Filter, Crown } from 'lucide-react';

interface Course {
  id: string;
  slug?: string;
  title: string;
  description: string;
  category: string;
  categories?: string[];
  difficulty: string;
  active?: boolean;
  entryPoint?: string;
  totalLessons?: number;
  priceCents?: number;
  currency?: string;
  accessMode?: string;
}

interface CourseGridProps {
  initialCourses: Course[];
  initialTab?: 'todos' | 'en-curso' | 'finalizados';
  showTabs?: boolean;
  showFilters?: boolean;
  isSubscriber?: boolean;
}

export function CourseGrid({
  initialCourses,
  initialTab = 'todos',
  showTabs = true,
  showFilters = true,
  isSubscriber = false,
}: CourseGridProps) {
  const { isLoaded, progress } = useProgress();
  const [search, setSearch] = React.useState('');
  const [selectedCategory, setSelectedCategory] = React.useState('Todos');
  const [selectedDifficulty, setSelectedDifficulty] = React.useState('Todos');
  const [activeTab, setActiveTab] = React.useState<'todos' | 'en-curso' | 'finalizados'>(initialTab);

  const categories = [
    'Todos',
    ...Array.from(
      new Set(
        initialCourses.flatMap((c) =>
          c.categories && c.categories.length > 0 ? c.categories : [c.category]
        )
      )
    ),
  ];
  const difficulties = ['Todos', 'Principiante', 'Intermedio', 'Avanzado'];

  const getCourseProgressStats = (course: Course) => {
    // Always uses real lesson counts from DB / filesystem metadata (no stale hardcoded map!)
    const total = course.totalLessons ?? 0;
    if (!isLoaded || total === 0) return { completed: 0, total, percent: 0 };
    const slug = course.slug || course.id;
    const completed = Object.keys(progress).filter(
      (key) => key.startsWith(`${slug}/`) && progress[key].isCompleted
    ).length;
    const percent = Math.min(Math.round((completed / total) * 100), 100);
    return { completed, total, percent };
  };

  const filteredCourses = initialCourses.filter((course) => {
    const { percent } = getCourseProgressStats(course);
    if (showTabs && !showFilters && activeTab === 'todos' && percent === 0) return false;
    if (activeTab === 'en-curso' && (percent === 0 || percent === 100)) return false;
    if (activeTab === 'finalizados' && percent < 100) return false;

    const matchesSearch =
      course.title.toLowerCase().includes(search.toLowerCase()) ||
      course.description.toLowerCase().includes(search.toLowerCase());
    const courseCats =
      course.categories && course.categories.length > 0 ? course.categories : [course.category];
    const matchesCategory = selectedCategory === 'Todos' || courseCats.includes(selectedCategory);
    const matchesDifficulty =
      selectedDifficulty === 'Todos' || course.difficulty === selectedDifficulty;

    return matchesSearch && matchesCategory && matchesDifficulty;
  });

  return (
    <div className="space-y-8">
      {showTabs && (
        <div className="flex flex-wrap gap-2 border-b border-[var(--glass-border)] pb-2">
          {(['todos', 'en-curso', 'finalizados'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-2 text-sm font-bold transition-all rounded-lg ${
                activeTab === tab
                  ? 'bg-[var(--accent)] text-white'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)]'
              }`}
            >
              {tab === 'todos' ? 'Todos los cursos' : tab === 'en-curso' ? 'En curso' : 'Finalizados'}
            </button>
          ))}
        </div>
      )}

      {showFilters && (
        <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] p-4 sm:p-5 rounded-2xl flex flex-col lg:flex-row gap-4 items-start lg:items-center justify-between shadow-sm">
          <div className="relative w-full lg:max-w-sm">
            <Search className="absolute left-3 top-3 h-4 w-4 text-[var(--text-muted)]" />
            <input
              type="text"
              placeholder="Buscar por tema o materia..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2.5 border border-[var(--glass-border)] bg-[var(--bg-primary)] rounded-xl text-sm text-[var(--text-primary)] outline-none focus:ring-1 focus:ring-[var(--accent)] transition-all font-medium"
            />
          </div>

          <div className="flex flex-wrap gap-4 w-full lg:w-auto">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold text-[var(--text-muted)] flex items-center gap-1">
                <Filter className="h-3 w-3" /> Categoría:
              </span>
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-all ${
                    selectedCategory === cat
                      ? 'bg-[var(--accent)] text-white'
                      : 'bg-[var(--bg-tertiary)] text-[var(--text-secondary)] hover:bg-[var(--bg-primary)]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold text-[var(--text-muted)]">Dificultad:</span>
              {difficulties.map((diff) => (
                <button
                  key={diff}
                  type="button"
                  onClick={() => setSelectedDifficulty(diff)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-all ${
                    selectedDifficulty === diff
                      ? 'bg-[var(--accent)] text-white'
                      : 'bg-[var(--bg-tertiary)] text-[var(--text-secondary)] hover:bg-[var(--bg-primary)]'
                  }`}
                >
                  {diff}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {filteredCourses.length === 0 ? (
        showTabs && !showFilters ? (
          <div className="text-center py-16 border border-dashed border-[var(--glass-border)] rounded-2xl bg-[var(--bg-secondary)]/30 space-y-4 w-full">
            <p className="text-sm text-[var(--text-secondary)] font-medium">
              Aún no tenés cursos iniciados en esta categoría.
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              Los cursos que comiences a estudiar aparecerán organizados aquí.
            </p>
            <Link
              href="/explorar"
              className="inline-flex items-center px-5 py-2.5 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-bold rounded-xl transition-all"
            >
              Explorar Catálogo de Cursos
            </Link>
          </div>
        ) : (
          <div className="text-center py-12 border border-dashed border-[var(--glass-border)] rounded-2xl bg-[var(--bg-secondary)]/50">
            <p className="text-sm text-[var(--text-muted)]">
              No se encontraron cursos con los criterios seleccionados.
            </p>
          </div>
        )
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredCourses.map((course) => {
            const { completed, total, percent } = getCourseProgressStats(course);
            const slug = course.slug || course.id;
            const radius = 18;
            const circumference = 2 * Math.PI * radius;
            const strokeDashoffset = circumference - (circumference * percent) / 100;

            return (
              <div
                key={slug}
                className="group bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl p-4 sm:p-6 flex flex-col justify-between hover:shadow-md hover:border-[var(--accent)]/30 transition-all duration-300 relative overflow-hidden"
              >
                <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-[var(--accent)]/10 to-transparent" />

                <div className="flex justify-between items-start gap-2">
                  <div className="space-y-2 min-w-0">
                    <span className="text-[10px] uppercase font-bold tracking-wider text-[var(--text-muted)]">
                      {(course.categories && course.categories.length > 0
                        ? course.categories
                        : [course.category]
                      ).join(' · ')}{' '}
                      • Curso Universitario
                    </span>
                    <h3 className="text-base font-extrabold text-[var(--text-primary)] leading-snug group-hover:text-[var(--accent)] transition-colors">
                      <Link href={`/cursos/${slug}`} className="hover:underline">
                        {course.title}
                      </Link>
                    </h3>
                  </div>

                  <div className="relative w-12 h-12 flex items-center justify-center shrink-0">
                    <svg className="w-12 h-12 transform -rotate-90">
                      <circle
                        cx="24"
                        cy="24"
                        r={radius}
                        stroke="currentColor"
                        strokeWidth="3"
                        className="text-slate-100 dark:text-slate-800"
                        fill="transparent"
                      />
                      <circle
                        cx="24"
                        cy="24"
                        r={radius}
                        stroke="var(--accent)"
                        strokeWidth="3"
                        strokeDasharray={circumference}
                        strokeDashoffset={strokeDashoffset}
                        strokeLinecap="round"
                        fill="transparent"
                      />
                    </svg>
                    <span className="absolute text-[10px] font-extrabold text-[var(--text-primary)]">
                      {completed}/{total}
                    </span>
                  </div>
                </div>

                <p className="text-xs text-[var(--text-secondary)] mt-3 mb-5 line-clamp-2 leading-relaxed">
                  {course.description}
                </p>

                <div className="flex flex-wrap items-center justify-between border-t border-[var(--glass-border)] pt-4 mt-auto gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-semibold bg-[var(--bg-tertiary)] px-2 py-1 rounded-md text-[var(--text-secondary)]">
                      {total} {total === 1 ? 'lección' : 'lecciones'}
                    </span>
                    <span className="text-[10px] font-bold text-[var(--text-muted)]">
                      {course.difficulty === 'Principiante'
                        ? '∽ Iniciante'
                        : course.difficulty === 'Intermedio'
                          ? '∽ Intermedio'
                          : '↗ Avanzado'}
                    </span>
                    {course.accessMode === 'SUBSCRIPTION' ||
                    course.accessMode === 'FREE_OR_SUBSCRIPTION' ? (
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                          isSubscriber
                            ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200 border border-amber-500/35'
                            : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        <Crown className="h-2.5 w-2.5" />
                        {isSubscriber
                          ? 'Incluido en tu plan'
                          : course.priceCents && course.priceCents > 0
                            ? `Suscripción · o ${new Intl.NumberFormat('es-AR', {
                                style: 'currency',
                                currency: course.currency || 'ARS',
                                maximumFractionDigits: 0,
                              }).format(course.priceCents / 100)}`
                            : 'Suscripción'}
                      </span>
                    ) : course.accessMode === 'ONE_TIME' ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[var(--border)] text-[var(--accent)]">
                        {course.priceCents && course.priceCents > 0
                          ? `${new Intl.NumberFormat('es-AR', {
                              style: 'currency',
                              currency: course.currency || 'ARS',
                              maximumFractionDigits: 0,
                            }).format(course.priceCents / 100)} · Permanente`
                          : 'Pago único'}
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                        Gratuito
                      </span>
                    )}
                  </div>

                  {course.active && course.entryPoint ? (
                    <Link
                      href={`/cursos/${slug}`}
                      className="inline-flex items-center justify-center px-3 py-1.5 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-bold rounded-lg transition-all shrink-0"
                    >
                      Ver curso
                    </Link>
                  ) : (
                    <span className="text-[10px] font-semibold text-[var(--text-muted)] bg-[var(--bg-primary)] px-2.5 py-1 rounded-lg shrink-0">
                      Próximamente
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
