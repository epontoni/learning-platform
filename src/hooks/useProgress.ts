'use client';

import { useState, useEffect, useCallback } from 'react';

export interface TopicProgress {
  isCompleted: boolean;
  quizScore?: number;
  progressPercent?: number;
  studyTimeSeconds?: number;
  feedbackRating?: string | null;
  lastAccessed: string;
}

export interface UserProgress {
  [pathKey: string]: TopicProgress;
}

const STORAGE_KEY = 'sigmamath-user-progress';

function readInitialProgress(): UserProgress {
  if (typeof window === 'undefined') return {};
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored ? (JSON.parse(stored) as UserProgress) : {};
  } catch {
    return {};
  }
}

export function useProgress() {
  const [progress, setProgress] = useState<UserProgress>({});
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const local = readInitialProgress();

    // Sync from server if authenticated; fall back cleanly to localStorage
    fetch('/api/progress')
      .then((res) => (res.ok ? res.json() : { progress: {} }))
      .then((data: { progress?: UserProgress }) => {
        if (cancelled) return;
        const merged: UserProgress = { ...local, ...(data.progress || {}) };
        setProgress(merged);
        setIsLoaded(true);
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
        } catch {
          // ignore storage quota errors
        }
      })
      .catch(() => {
        if (cancelled) return;
        setProgress(local);
        setIsLoaded(true);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const makeKey = (courseId: string, unitId: string, topicId: string) =>
    `${courseId}/${unitId}/${topicId}`;

  const persistLocal = useCallback((next: UserProgress) => {
    setProgress(next);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
    }
  }, []);

  const syncRemote = useCallback(
    async (payload: {
      courseSlug: string;
      unitSlug: string;
      lessonSlug: string;
      isCompleted?: boolean;
      progressPercent?: number;
      studyTimeDeltaSeconds?: number;
      feedbackRating?: 'like' | 'dislike' | null;
    }): Promise<{ persisted: boolean }> => {
      try {
        const res = await fetch('/api/progress', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (!res.ok) return { persisted: false };
        const json = (await res.json()) as { persisted?: boolean };
        return { persisted: Boolean(json.persisted) };
      } catch {
        return { persisted: false };
      }
    },
    []
  );

  const getTopicProgress = useCallback(
    (courseId: string, unitId: string, topicId: string): TopicProgress | undefined =>
      progress[makeKey(courseId, unitId, topicId)],
    [progress]
  );

  const markCompleted = useCallback(
    (courseId: string, unitId: string, topicId: string, isCompleted: boolean) => {
      const key = makeKey(courseId, unitId, topicId);
      setProgress((prev) => {
        const existing = prev[key] || {
          isCompleted: false,
          lastAccessed: new Date().toISOString(),
        };
        const updated: UserProgress = {
          ...prev,
          [key]: {
            ...existing,
            isCompleted,
            progressPercent: isCompleted ? 100 : existing.progressPercent ?? 0,
            lastAccessed: new Date().toISOString(),
          },
        };
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
        } catch {
          // ignore
        }
        return updated;
      });

      syncRemote({
        courseSlug: courseId,
        unitSlug: unitId,
        lessonSlug: topicId,
        isCompleted,
        progressPercent: isCompleted ? 100 : 0,
      });
    },
    [syncRemote]
  );

  const updateQuizScore = useCallback(
    (courseId: string, unitId: string, topicId: string, quizScore: number) => {
      const key = makeKey(courseId, unitId, topicId);
      const existing = progress[key] || {
        isCompleted: false,
        lastAccessed: new Date().toISOString(),
      };
      persistLocal({
        ...progress,
        [key]: {
          ...existing,
          quizScore,
          lastAccessed: new Date().toISOString(),
        },
      });
    },
    [progress, persistLocal]
  );

  const saveFeedback = useCallback(
    async (
      courseId: string,
      unitId: string,
      topicId: string,
      rating: 'like' | 'dislike' | null
    ): Promise<{ persisted: boolean }> => {
      const key = makeKey(courseId, unitId, topicId);
      setProgress((prev) => {
        const existing = prev[key] || {
          isCompleted: false,
          lastAccessed: new Date().toISOString(),
        };
        const updated: UserProgress = {
          ...prev,
          [key]: {
            ...existing,
            feedbackRating: rating,
            lastAccessed: new Date().toISOString(),
          },
        };
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
        } catch {
          // ignore
        }
        return updated;
      });
      return syncRemote({
        courseSlug: courseId,
        unitSlug: unitId,
        lessonSlug: topicId,
        feedbackRating: rating,
      });
    },
    [syncRemote]
  );

  const touchTopic = useCallback(
    (courseId: string, unitId: string, topicId: string, studyTimeDeltaSeconds = 0) => {
      const key = makeKey(courseId, unitId, topicId);
      setProgress((prev) => {
        const existing = prev[key] || {
          isCompleted: false,
          lastAccessed: new Date().toISOString(),
        };
        const updated: UserProgress = {
          ...prev,
          [key]: {
            ...existing,
            studyTimeSeconds: (existing.studyTimeSeconds ?? 0) + studyTimeDeltaSeconds,
            lastAccessed: new Date().toISOString(),
          },
        };
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
        } catch {
          // ignore
        }
        return updated;
      });
      if (studyTimeDeltaSeconds > 0) {
        syncRemote({
          courseSlug: courseId,
          unitSlug: unitId,
          lessonSlug: topicId,
          studyTimeDeltaSeconds,
        });
      }
    },
    [syncRemote]
  );

  const getCourseProgressPercentage = useCallback(
    (courseId: string, totalTopics: number): number => {
      if (totalTopics === 0) return 0;
      const completedCount = Object.keys(progress).filter(
        (key) => key.startsWith(`${courseId}/`) && progress[key].isCompleted
      ).length;
      return Math.min(Math.round((completedCount / totalTopics) * 100), 100);
    },
    [progress]
  );

  return {
    progress,
    isLoaded,
    getTopicProgress,
    markCompleted,
    updateQuizScore,
    saveFeedback,
    touchTopic,
    getCourseProgressPercentage,
  };
}
