'use client';

import * as React from 'react';
import { useTheme } from 'next-themes';
import mermaid from 'mermaid';

interface MermaidProps {
  chart: string;
}

export default function Mermaid({ chart }: MermaidProps) {
  const { resolvedTheme } = useTheme();
  const [svgContent, setSvgContent] = React.useState<string>('');
  const [hasError, setHasError] = React.useState(false);
  const id = React.useId();

  React.useEffect(() => {
    if (!chart) return;
    let cancelled = false;

    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      theme: resolvedTheme === 'dark' ? 'dark' : 'default',
    });

    const renderChart = async () => {
      try {
        const cleanId = `mermaid-${id.replace(/:/g, '')}-${Date.now()}`;
        const { svg } = await mermaid.render(cleanId, chart.trim());
        if (!cancelled) {
          setHasError(false);
          setSvgContent(svg);
        }
      } catch (err) {
        console.error('Error al compilar diagrama Mermaid:', err);
        if (!cancelled) {
          setHasError(true);
        }
      }
    };

    void renderChart();
    return () => {
      cancelled = true;
    };
  }, [chart, id, resolvedTheme]);

  if (hasError) {
    return (
      <div className="my-6 p-4 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs font-mono">
        Error de sintaxis en el diagrama Mermaid.
      </div>
    );
  }

  if (!svgContent) {
    return (
      <div className="flex justify-center my-6 text-[var(--text-muted)] text-xs min-h-[100px] items-center">
        Cargando diagrama...
      </div>
    );
  }

  return (
    <div
      className="flex justify-center my-6 overflow-x-auto"
      dangerouslySetInnerHTML={{ __html: svgContent }}
    />
  );
}
