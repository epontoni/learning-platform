/**
 * Normalizes display math blocks (`$$ ... $$` and `\[ ... \]`) so remark-math@6
 * always parses them as flow/block math (`math-display`, displayMode: true)
 * matching LessonLivePreview's MathRenderer 1:1.
 *
 * Specifically handles:
 * - Single-line `$$ formula $$`
 * - Trailing punctuation like `$$ formula $$.` or `$$ formula $$,`
 * - LaTeX display delimiters `\[ formula \]`
 * - Blockquoted display math `> $$ formula $$`
 *
 * Safely skips YAML frontmatter, fenced code blocks, inline code spans,
 * JSX tags/attributes, escaped delimiters, and inline `$ ... $` math.
 */
export function normalizeMdxDisplayMath(source: string): string {
  const input = source.replace(/\r\n/g, '\n');

  // Preserve leading YAML frontmatter untouched
  let frontmatter = '';
  let body = input;
  const fmMatch = input.match(/^---\n[\s\S]*?\n---(?:\n|$)/);
  if (fmMatch) {
    frontmatter = fmMatch[0];
    body = input.slice(frontmatter.length);
  }

  let out = '';
  let i = 0;
  const len = body.length;

  const isAtLineStart = (pos: number): boolean => pos === 0 || body[pos - 1] === '\n';

  const getCurrentLinePrefix = (buf: string): string => {
    const lastNl = buf.lastIndexOf('\n');
    return lastNl === -1 ? buf : buf.slice(lastNl + 1);
  };

  const trimTrailingBlankLines = (buf: string): string => {
    let end = buf.length;
    while (end > 0 && buf[end - 1] === '\n') end -= 1;
    return buf.slice(0, end);
  };

  while (i < len) {
    // 1. Skip fenced code blocks (``` or ~~~) at line start
    if (isAtLineStart(i)) {
      const fenceMatch = body.slice(i).match(/^[ \t]*(`{3,}|~{3,})/);
      if (fenceMatch) {
        const fenceChar = fenceMatch[1][0];
        const fenceLen = fenceMatch[1].length;
        const firstNl = body.indexOf('\n', i);
        if (firstNl === -1) {
          out += body.slice(i);
          break;
        }
        let cursor = firstNl + 1;
        let closed = false;
        while (cursor < len) {
          const nextNl = body.indexOf('\n', cursor);
          const lineEnd = nextNl === -1 ? len : nextNl;
          const line = body.slice(cursor, lineEnd);
          const closeRe = new RegExp(`^[ \\t]*${fenceChar}{${fenceLen},}[ \\t]*$`);
          if (closeRe.test(line)) {
            const endPos = nextNl === -1 ? len : nextNl + 1;
            out += body.slice(i, endPos);
            i = endPos;
            closed = true;
            break;
          }
          if (nextNl === -1) break;
          cursor = nextNl + 1;
        }
        if (!closed) {
          out += body.slice(i);
          break;
        }
        continue;
      }
    }

    // 2. Skip inline code spans (`...`, ``...``, etc.)
    if (body[i] === '`') {
      let tickCount = 0;
      while (i + tickCount < len && body[i + tickCount] === '`') tickCount += 1;
      const ticks = '`'.repeat(tickCount);
      const closeIdx = body.indexOf(ticks, i + tickCount);
      if (closeIdx !== -1) {
        out += body.slice(i, closeIdx + tickCount);
        i = closeIdx + tickCount;
        continue;
      }
      out += ticks;
      i += tickCount;
      continue;
    }

    // 3. Skip JSX tags (<Tag ...> or </Tag>) so props are never modified
    if (
      body[i] === '<' &&
      i + 1 < len &&
      (/[A-Za-z]/.test(body[i + 1]) || body[i + 1] === '/')
    ) {
      let j = i + 1;
      let inQuote: string | null = null;
      let braceDepth = 0;
      while (j < len) {
        const ch = body[j];
        if (inQuote) {
          if (ch === '\\' && j + 1 < len) {
            j += 2;
            continue;
          }
          if (ch === inQuote) inQuote = null;
          j += 1;
          continue;
        }
        if (ch === '"' || ch === "'") {
          inQuote = ch;
          j += 1;
          continue;
        }
        if (ch === '{') {
          braceDepth += 1;
          j += 1;
          continue;
        }
        if (ch === '}') {
          if (braceDepth > 0) braceDepth -= 1;
          j += 1;
          continue;
        }
        if (ch === '>' && braceDepth === 0) {
          j += 1;
          break;
        }
        j += 1;
      }
      out += body.slice(i, j);
      i = j;
      continue;
    }

    // 4. Display math `$$ ... $$` or `\[ ... \]`
    const isDollarDisplay = body[i] === '$' && body[i + 1] === '$';
    const isBracketDisplay = body[i] === '\\' && body[i + 1] === '[';

    if (isDollarDisplay || isBracketDisplay) {
      const openLen = 2;
      let j = i + openLen;
      let foundClose = -1;

      while (j < len - 1) {
        if (body[j] === '\\' && body[j + 1] === '$') {
          j += 2;
          continue;
        }
        if (isDollarDisplay && body[j] === '$' && body[j + 1] === '$') {
          foundClose = j;
          break;
        }
        if (isBracketDisplay && body[j] === '\\' && body[j + 1] === ']') {
          foundClose = j;
          break;
        }
        // Avoid swallowing unescaped \\ inside \[ ... \]
        if (isBracketDisplay && body[j] === '\\' && body[j + 1] === '\\') {
          j += 2;
          continue;
        }
        j += 1;
      }

      if (foundClose !== -1) {
        let inner = body.slice(i + openLen, foundClose).trim();
        let afterClose = foundClose + 2;

        if (inner.length > 0) {
          // Absorb trailing sentence punctuation (e.g. `$$.` or `$$,`) so
          // remark-math@6 sees a clean closing `$$` line and no orphan `.` appears.
          const punctMatch = body.slice(afterClose).match(/^[ \t]*([.,;:])(?=[ \t]*(?:\n|$))/);
          if (punctMatch) {
            inner = `${inner}${punctMatch[1]}`;
            afterClose += punctMatch[0].length;
          }

          const linePrefix = getCurrentLinePrefix(out);
          const isBlockquoteLine = /^[ \t]*(?:>[ \t]*)+$/.test(linePrefix);

          if (isBlockquoteLine) {
            const qPrefix = linePrefix.replace(/[ \t]*$/, ' ');
            const innerLines = inner
              .split('\n')
              .map((l) => `${qPrefix}${l}`)
              .join('\n');
            out = out.slice(0, out.length - linePrefix.length);
            out += `${qPrefix}$$\n${innerLines}\n${qPrefix}$$`;
            i = afterClose;
            continue;
          }

          // Check if current line before opening delimiter has non-whitespace text
          const trimmedPrefix = linePrefix.trim();
          if (trimmedPrefix.length > 0) {
            // Break onto its own standalone block so remark-math@6 treats it as flow math
            out = out.replace(/[ \t]+$/, '');
            out += `\n\n$$\n${inner}\n$$`;
          } else {
            out = out.slice(0, out.length - linePrefix.length);
            const cleaned = trimTrailingBlankLines(out);
            out = cleaned.length > 0 ? `${cleaned}\n\n$$\n${inner}\n$$` : `$$\n${inner}\n$$`;
          }

          // Consume trailing horizontal whitespace after closing delimiter on the same line
          while (afterClose < len && (body[afterClose] === ' ' || body[afterClose] === '\t')) {
            afterClose += 1;
          }

          if (afterClose < len) {
            if (body[afterClose] === '\n') {
              // Skip redundant single newline(s) and emit exactly one blank line
              while (afterClose < len && body[afterClose] === '\n') {
                afterClose += 1;
              }
              out += afterClose < len ? '\n\n' : '\n';
            } else {
              out += '\n\n';
            }
          }

          i = afterClose;
          continue;
        }
      }
    }

    // 5. Preserve escaped characters (e.g. `\$`, `\\`) untouched
    if (body[i] === '\\' && i + 1 < len) {
      out += body.slice(i, i + 2);
      i += 2;
      continue;
    }

    out += body[i];
    i += 1;
  }

  return frontmatter + out;
}
