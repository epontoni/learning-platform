'use client';

import * as React from 'react';
import { Copy, Check, Eye, EyeOff } from 'lucide-react';
import { MathRenderer } from '@/components/MathRenderer';

interface MathEditorProps {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  rows?: number;
  equationNumber?: string;
  compact?: boolean;
  label?: string;
}

const SYMBOL_GROUPS: Array<{ label: string; items: Array<{ view: string; latex: string }> }> = [
  {
    label: 'Lógica',
    items: [
      { view: '∀', latex: '\\forall ' },
      { view: '∃', latex: '\\exists ' },
      { view: '⇒', latex: '\\implies ' },
      { view: '⇔', latex: '\\iff ' },
      { view: '¬', latex: '\\neg ' },
      { view: '∧', latex: '\\land ' },
      { view: '∨', latex: '\\lor ' },
    ],
  },
  {
    label: 'Conjuntos',
    items: [
      { view: '∈', latex: '\\in ' },
      { view: '∉', latex: '\\notin ' },
      { view: '⊆', latex: '\\subseteq ' },
      { view: '∪', latex: '\\cup ' },
      { view: '∩', latex: '\\cap ' },
      { view: '∅', latex: '\\emptyset ' },
      { view: 'ℝ', latex: '\\mathbb{R}' },
      { view: 'ℂ', latex: '\\mathbb{C}' },
      { view: 'ℤ', latex: '\\mathbb{Z}' },
      { view: 'ℕ', latex: '\\mathbb{N}' },
    ],
  },
  {
    label: 'Estructuras / Cálculo',
    items: [
      { view: 'a/b', latex: '\\frac{a}{b}' },
      { view: '∑', latex: '\\sum_{k=1}^{n} ' },
      { view: '∫', latex: '\\int_{a}^{b} ' },
      { view: 'lim', latex: '\\lim_{x \\to x_0} ' },
      { view: 'ε', latex: '\\varepsilon' },
      { view: 'δ', latex: '\\delta' },
      { view: '≠', latex: '\\neq ' },
      { view: '≤', latex: '\\leq ' },
      { view: '≥', latex: '\\geq ' },
      { view: 'align', latex: '$$\n\\begin{aligned}\n &= \\\\\n &= \n\\end{aligned}\n$$' },
    ],
  },
];

export function MathEditor({
  value,
  onChange,
  placeholder = 'Escribí texto y fórmulas con $...$ o $$...$$',
  rows = 4,
  equationNumber,
  compact = false,
  label,
}: MathEditorProps) {
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);
  const [showPreview, setShowPreview] = React.useState(true);
  const [copied, setCopied] = React.useState(false);

  const insertSnippet = (snippet: string) => {
    const el = textareaRef.current;
    if (!el) {
      onChange(`${value}${snippet}`);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const next = value.slice(0, start) + snippet + value.slice(end);
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      const cursor = start + snippet.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-2 rounded-2xl border border-[var(--glass-border)] bg-[var(--bg-secondary)] p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold text-[var(--text-secondary)]">
          {label || 'Editor matemático (LaTeX / KaTeX)'}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowPreview((v) => !v)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold bg-[var(--bg-tertiary)] text-[var(--text-secondary)] hover:text-[var(--accent)]"
          >
            {showPreview ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
            <span>{showPreview ? 'Ocultar vista' : 'Vista previa'}</span>
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold bg-[var(--bg-tertiary)] text-[var(--text-secondary)] hover:text-[var(--accent)]"
          >
            {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
            <span>{copied ? 'Copiado' : 'Copiar'}</span>
          </button>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap gap-1.5 pb-1">
        {(compact ? SYMBOL_GROUPS.slice(0, 2) : SYMBOL_GROUPS).map((group) => (
          <div key={group.label} className="flex flex-wrap items-center gap-1">
            {group.items.map((item) => (
              <button
                key={item.view}
                type="button"
                onClick={() => insertSnippet(item.latex)}
                className="px-2 py-1 text-[11px] font-mono rounded-md border border-[var(--glass-border)] bg-[var(--bg-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors"
                title={item.latex}
              >
                {item.view}
              </button>
            ))}
          </div>
        ))}
      </div>

      <textarea
        ref={textareaRef}
        rows={rows}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full p-3 rounded-xl border border-[var(--glass-border)] bg-[var(--bg-primary)] text-sm font-mono text-[var(--text-primary)] outline-none focus:ring-2 focus:ring-[var(--accent)]"
      />

      {showPreview && value.trim().length > 0 && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-primary)]/70 p-3">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1">
            Vista previa renderizada
          </div>
          <div className="equation-numbered text-sm text-[var(--text-primary)]">
            <div className="min-w-0 flex-1">
              <MathRenderer text={value} />
            </div>
            {equationNumber && (
              <span className="text-xs font-mono text-[var(--text-muted)] shrink-0">
                ({equationNumber})
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
