'use client';

import * as React from 'react';
import { CheckCircle2, XCircle, Shuffle } from 'lucide-react';
import { MathRenderer } from '@/components/MathRenderer';

type PresetKey = 'z3' | 'z4' | 'k4' | 'non-assoc';

const PRESETS: Record<PresetKey, { label: string; elements: string[]; table: number[][] }> = {
  z3: {
    label: 'ℤ₃ (suma mod 3)',
    elements: ['0', '1', '2'],
    table: [
      [0, 1, 2],
      [1, 2, 0],
      [2, 0, 1],
    ],
  },
  z4: {
    label: 'ℤ₄ (suma mod 4)',
    elements: ['0', '1', '2', '3'],
    table: [
      [0, 1, 2, 3],
      [1, 2, 3, 0],
      [2, 3, 0, 1],
      [3, 0, 1, 2],
    ],
  },
  k4: {
    label: 'Grupo de Klein V₄',
    elements: ['e', 'a', 'b', 'c'],
    table: [
      [0, 1, 2, 3],
      [1, 0, 3, 2],
      [2, 3, 0, 1],
      [3, 2, 1, 0],
    ],
  },
  'non-assoc': {
    label: 'Resta en ℤ₃ (no asociativa)',
    elements: ['0', '1', '2'],
    table: [
      [0, 2, 1],
      [1, 0, 2],
      [2, 1, 0],
    ],
  },
};

export function analyzeCayleyTable(elements: string[], table: number[][]) {
  const n = elements.length;
  const isClosed = table.every(
    (row) => row.length === n && row.every((cell) => cell >= 0 && cell < n)
  );

  let associative = isClosed;
  let assocCounterexample: string | null = null;
  if (isClosed) {
    outer: for (let a = 0; a < n; a += 1) {
      for (let b = 0; b < n; b += 1) {
        for (let c = 0; c < n; c += 1) {
          const lhs = table[table[a][b]][c];
          const rhs = table[a][table[b][c]];
          if (lhs !== rhs) {
            associative = false;
            assocCounterexample = `(${elements[a]}*${elements[b]})*${elements[c]} = ${elements[lhs]} ≠ ${elements[rhs]} = ${elements[a]}*(${elements[b]}*${elements[c]})`;
            break outer;
          }
        }
      }
    }
  }

  let identity: number | null = null;
  for (let e = 0; e < n; e += 1) {
    const ok = elements.every((_, a) => table[e][a] === a && table[a][e] === a);
    if (ok) {
      identity = e;
      break;
    }
  }

  const allHaveInverse =
    identity !== null &&
    elements.every((_, a) =>
      elements.some((__, b) => table[a][b] === identity && table[b][a] === identity)
    );

  const abelian =
    isClosed &&
    elements.every((_, a) => elements.every((__, b) => table[a][b] === table[b][a]));

  let classification = 'Magma';
  if (associative && identity !== null && allHaveInverse && abelian) {
    classification = 'Grupo Abeliano';
  } else if (associative && identity !== null && allHaveInverse) {
    classification = 'Grupo';
  } else if (associative && identity !== null) {
    classification = 'Monoide';
  } else if (associative) {
    classification = 'Semigrupo';
  }

  return {
    isClosed,
    associative,
    assocCounterexample,
    identity: identity !== null ? elements[identity] : null,
    allHaveInverse,
    abelian,
    classification,
  };
}

function decomposeCycles(perm: number[]): { cycles: number[][]; isEven: boolean } {
  const n = perm.length;
  const visited = new Array<boolean>(n).fill(false);
  const cycles: number[][] = [];
  let transpositions = 0;

  for (let i = 0; i < n; i += 1) {
    if (visited[i]) continue;
    const cycle: number[] = [];
    let cur = i;
    while (!visited[cur]) {
      visited[cur] = true;
      cycle.push(cur + 1);
      cur = perm[cur];
    }
    if (cycle.length > 1) {
      cycles.push(cycle);
      transpositions += cycle.length - 1;
    }
  }

  return { cycles, isEven: transpositions % 2 === 0 };
}

function AxiomBadge({ ok, label }: { ok: boolean; label: string }) {
  return (
    <div
      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border ${
        ok
          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
          : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
      }`}
    >
      {ok ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
      <span>{label}</span>
    </div>
  );
}

export function CayleyLab() {
  const [preset, setPreset] = React.useState<PresetKey>('z4');
  const [elements, setElements] = React.useState<string[]>(PRESETS.z4.elements);
  const [table, setTable] = React.useState<number[][]>(PRESETS.z4.table);

  // Permutation composer in S_4 (0-indexed images)
  const [sigma, setSigma] = React.useState<number[]>([1, 2, 0, 3]); // (1 2 3)
  const [tau, setTau] = React.useState<number[]>([1, 0, 2, 3]); // (1 2)

  const loadPreset = (key: PresetKey) => {
    setPreset(key);
    setElements([...PRESETS[key].elements]);
    setTable(PRESETS[key].table.map((r) => [...r]));
  };

  const cycleCell = (r: number, c: number) => {
    setTable((prev) =>
      prev.map((row, ri) =>
        ri === r ? row.map((val, ci) => (ci === c ? (val + 1) % elements.length : val)) : row
      )
    );
  };

  const analysis = analyzeCayleyTable(elements, table);
  // Composition (sigma ∘ tau)(i) = sigma(tau(i))
  const composed = tau.map((t) => sigma[t]);
  const decomp = decomposeCycles(composed);

  const shufflePerm = (setter: React.Dispatch<React.SetStateAction<number[]>>) => {
    const arr = [0, 1, 2, 3];
    for (let i = arr.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    setter(arr);
  };

  return (
    <div className="space-y-8">
      {/* Cayley Table Explorer */}
      <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl p-4 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
              Explorador de Tablas de Cayley
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Hacé clic en cualquier celda para modificar la operación y observar qué axiomas se cumplen o fallan.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(PRESETS) as PresetKey[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => loadPreset(key)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all ${
                  preset === key
                    ? 'bg-[var(--accent)] text-white'
                    : 'bg-[var(--bg-tertiary)] text-[var(--text-secondary)]'
                }`}
              >
                {PRESETS[key].label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
          <div className="overflow-x-auto">
            <table className="border-collapse mx-auto">
              <thead>
                <tr>
                  <th className="w-10 h-10 sm:w-12 sm:h-12 bg-[var(--bg-tertiary)] border border-[var(--glass-border)] font-mono text-sm text-[var(--accent)]">
                    *
                  </th>
                  {elements.map((el) => (
                    <th
                      key={el}
                      className="w-10 h-10 sm:w-12 sm:h-12 bg-[var(--bg-tertiary)] border border-[var(--glass-border)] font-mono text-sm font-bold"
                    >
                      {el}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.map((row, r) => (
                  <tr key={r}>
                    <th className="w-10 h-10 sm:w-12 sm:h-12 bg-[var(--bg-tertiary)] border border-[var(--glass-border)] font-mono text-sm font-bold">
                      {elements[r]}
                    </th>
                    {row.map((val, c) => (
                      <td key={c} className="p-0 border border-[var(--glass-border)]">
                        <button
                          type="button"
                          onClick={() => cycleCell(r, c)}
                          className="w-10 h-10 sm:w-12 sm:h-12 font-mono text-sm font-semibold hover:bg-[var(--border)] hover:text-[var(--accent)] transition-colors"
                          title="Clic para rotar valor"
                        >
                          {elements[val]}
                        </button>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-[var(--bg-primary)] border border-[var(--glass-border)]">
              <div className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
                Clasificación estructural
              </div>
              <div className="text-xl font-extrabold text-[var(--accent)] mt-1">
                {analysis.classification}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <AxiomBadge ok={analysis.isClosed} label="Clausura" />
              <AxiomBadge ok={analysis.associative} label="Asociatividad" />
              <AxiomBadge
                ok={analysis.identity !== null}
                label={analysis.identity !== null ? `Neutro: ${analysis.identity}` : 'Sin neutro'}
              />
              <AxiomBadge ok={analysis.allHaveInverse} label="Inversos" />
              <AxiomBadge ok={analysis.abelian} label="Conmutativa" />
            </div>

            {analysis.assocCounterexample && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs font-mono text-rose-700 dark:text-rose-300">
                Contraejemplo de asociatividad: {analysis.assocCounterexample}
              </div>
            )}

            <div className="p-3 rounded-xl bg-[var(--border)] text-xs text-[var(--text-secondary)]">
              <strong>Actividad didáctica:</strong> Modificá la celda <code>(1, 2)</code> en ℤ₄ e intentá determinar si el nuevo magma sigue conservando elemento neutro e inversos.
            </div>
          </div>
        </div>
      </div>

      {/* Permutation Composer in S_4 */}
      <div className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
              Composición de Permutaciones en <MathRenderer text="$S_4$" />
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Calcula <MathRenderer text="$(\sigma \circ \tau)(i) = \sigma(\tau(i))$" />, ciclos disjuntos y paridad.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => shufflePerm(setSigma)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--bg-tertiary)] text-xs font-bold"
            >
              <Shuffle className="h-3.5 w-3.5" /> σ aleatoria
            </button>
            <button
              type="button"
              onClick={() => shufflePerm(setTau)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--bg-tertiary)] text-xs font-bold"
            >
              <Shuffle className="h-3.5 w-3.5" /> τ aleatoria
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 font-mono text-xs">
          <div className="p-4 rounded-xl bg-[var(--bg-primary)] border border-[var(--glass-border)]">
            <div className="font-bold text-[var(--accent)] mb-1">σ</div>
            <div>[1 2 3 4] → [{sigma.map((v) => v + 1).join(' ')}]</div>
          </div>
          <div className="p-4 rounded-xl bg-[var(--bg-primary)] border border-[var(--glass-border)]">
            <div className="font-bold text-[var(--accent)] mb-1">τ</div>
            <div>[1 2 3 4] → [{tau.map((v) => v + 1).join(' ')}]</div>
          </div>
          <div className="p-4 rounded-xl bg-[var(--border)] border border-[var(--accent)]/30">
            <div className="font-bold text-[var(--accent)] mb-1">σ ∘ τ</div>
            <div>[1 2 3 4] → [{composed.map((v) => v + 1).join(' ')}]</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          <span>
            <strong>Ciclos disjuntos:</strong>{' '}
            <code className="px-2 py-1 rounded bg-[var(--bg-tertiary)]">
              {decomp.cycles.length > 0
                ? decomp.cycles.map((c) => `(${c.join(' ')})`).join('')
                : 'id'}
            </code>
          </span>
          <span>
            <strong>Paridad:</strong>{' '}
            <span className="font-bold text-[var(--accent)]">
              {decomp.isEven ? 'Par (∈ A₄)' : 'Impar (∉ A₄)'}
            </span>
          </span>
        </div>
      </div>
    </div>
  );
}
