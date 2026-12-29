'use client';

import * as React from 'react';
import katex from 'katex';
import { Copy, Check } from 'lucide-react';

interface MathRendererProps {
  text: string;
  showCopyOnDisplay?: boolean;
}

type Token =
  | { type: 'text'; value: string }
  | { type: 'inline-math'; value: string }
  | { type: 'display-math'; value: string };

/**
 * Safely tokenizes mixed Markdown + LaTeX text supporting:
 *   $$ ... $$  and  \[ ... \]   (display)
 *   $ ... $    and  \( ... \)   (inline)
 *   \$                          (literal dollar sign)
 */
export function tokenizeMathText(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  let textBuf = '';

  const flushText = () => {
    if (textBuf) {
      tokens.push({ type: 'text', value: textBuf });
      textBuf = '';
    }
  };

  while (i < input.length) {
    // Escaped dollar literal
    if (input[i] === '\\' && input[i + 1] === '$') {
      textBuf += '$';
      i += 2;
      continue;
    }

    // Display \[ ... \]
    if (input[i] === '\\' && input[i + 1] === '[') {
      const end = input.indexOf('\\]', i + 2);
      if (end !== -1) {
        flushText();
        tokens.push({ type: 'display-math', value: input.slice(i + 2, end).trim() });
        i = end + 2;
        continue;
      }
    }

    // Inline \( ... \)
    if (input[i] === '\\' && input[i + 1] === '(') {
      const end = input.indexOf('\\)', i + 2);
      if (end !== -1) {
        flushText();
        tokens.push({ type: 'inline-math', value: input.slice(i + 2, end).trim() });
        i = end + 2;
        continue;
      }
    }

    // Display $$ ... $$
    if (input[i] === '$' && input[i + 1] === '$') {
      const end = input.indexOf('$$', i + 2);
      if (end !== -1) {
        flushText();
        tokens.push({ type: 'display-math', value: input.slice(i + 2, end).trim() });
        i = end + 2;
        continue;
      }
    }

    // Inline $ ... $ (avoid matching single standalone "$" with spaces or digits like "$100")
    if (input[i] === '$') {
      let j = i + 1;
      while (j < input.length) {
        if (input[j] === '\\' && input[j + 1] === '$') {
          j += 2;
          continue;
        }
        if (input[j] === '\n') break;
        if (input[j] === '$') break;
        j += 1;
      }
      if (j < input.length && input[j] === '$' && j > i + 1) {
        const inner = input.slice(i + 1, j);
        // Ignore currency-like "$100 y $200" where inner starts/ends with whitespace
        if (!/^\s|\s$/.test(inner)) {
          flushText();
          tokens.push({ type: 'inline-math', value: inner.trim() });
          i = j + 1;
          continue;
        }
      }
    }

    textBuf += input[i];
    i += 1;
  }

  flushText();
  return tokens;
}

/**
 * Renders **bold**, *italic* and `code` as pure React nodes — ZERO dangerouslySetInnerHTML
 * on untrusted text (eliminates XSS vulnerability).
 */
function renderInlineMarkdown(text: string, keyPrefix: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g);
  return parts.map((part, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={key}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={key}
          className="bg-[var(--bg-tertiary)] px-1.5 py-0.5 rounded font-mono text-[0.85em] text-[var(--accent)]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return <em key={key}>{part.slice(1, -1)}</em>;
    }
    return <React.Fragment key={key}>{part}</React.Fragment>;
  });
}

function DisplayEquation({
  latex,
  showCopy,
}: {
  latex: string;
  showCopy: boolean;
}) {
  const [copied, setCopied] = React.useState(false);

  let html = '';
  let renderError = false;
  try {
    html = katex.renderToString(latex, {
      displayMode: true,
      throwOnError: false,
      strict: 'ignore',
      trust: false,
    });
  } catch {
    renderError = true;
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(latex);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard blocked
    }
  };

  if (renderError) {
    return (
      <code className="block my-2 text-rose-500 font-mono text-xs bg-rose-500/10 p-2 rounded-lg">
        {latex}
      </code>
    );
  }

  return (
    <span className="math-display-box group relative block my-3 overflow-x-auto max-w-full rounded-xl bg-[var(--accent)]/[0.03] border border-[var(--border)] px-3 py-2">
      <span
        className="block min-w-0"
        dangerouslySetInnerHTML={{ __html: html }}
      />
      {showCopy && (
        <button
          type="button"
          onClick={handleCopy}
          title="Copiar fórmula LaTeX"
          className="absolute top-2 right-2 p-1 rounded-md bg-[var(--bg-secondary)] border border-[var(--glass-border)] text-[var(--text-muted)] hover:text-[var(--accent)] opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
        </button>
      )}
    </span>
  );
}

export function MathRenderer({ text, showCopyOnDisplay = true }: MathRendererProps) {
  if (!text) return null;

  const tokens = tokenizeMathText(text);

  return (
    <span className="whitespace-pre-line leading-relaxed break-words">
      {tokens.map((token, idx) => {
        if (token.type === 'display-math') {
          return (
            <DisplayEquation
              key={idx}
              latex={token.value}
              showCopy={showCopyOnDisplay}
            />
          );
        }

        if (token.type === 'inline-math') {
          try {
            const html = katex.renderToString(token.value, {
              displayMode: false,
              throwOnError: false,
              strict: 'ignore',
              trust: false,
            });
            return (
              <span
                key={idx}
                className="mx-0.5 inline-block align-baseline max-w-full overflow-x-auto overflow-y-hidden"
                dangerouslySetInnerHTML={{ __html: html }}
              />
            );
          } catch {
            return (
              <code key={idx} className="text-rose-500 font-mono text-xs">
                ${token.value}$
              </code>
            );
          }
        }

        return (
          <React.Fragment key={idx}>
            {renderInlineMarkdown(token.value, `t-${idx}`)}
          </React.Fragment>
        );
      })}
    </span>
  );
}
