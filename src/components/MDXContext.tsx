'use client';

import * as React from 'react';

interface MDXContextType {
  courseId: string;
  unitId: string;
  topicId: string;
  content: string; // The raw MDX content of the topic
}

const MDXContext = React.createContext<MDXContextType | null>(null);

export function MDXContextProvider({
  children,
  courseId,
  unitId,
  topicId,
  content,
}: {
  children: React.ReactNode;
  courseId: string;
  unitId: string;
  topicId: string;
  content: string;
}) {
  const value = React.useMemo(
    () => ({ courseId, unitId, topicId, content }),
    [courseId, unitId, topicId, content]
  );

  return (
    <MDXContext.Provider value={value}>
      {children}
    </MDXContext.Provider>
  );
}

export function useMDXContext() {
  const context = React.useContext(MDXContext);
  if (!context) {
    throw new Error('useMDXContext must be used within an MDXContextProvider');
  }
  return context;
}

export function useOptionalMDXContext() {
  return React.useContext(MDXContext);
}
