/**
 * Mathematical Exercise Evaluator & Equivalence Engine.
 * Avoids naive string-equality checks by supporting numeric tolerance,
 * normalized algebraic/functional equivalence probing across sample points,
 * step ordering, error identification, and AI semantic grading hooks.
 */

export interface EvaluationInput {
  type:
    | 'MULTIPLE_CHOICE'
    | 'NUMERIC'
    | 'ALGEBRAIC'
    | 'OPEN_RESPONSE'
    | 'TRUE_FALSE'
    | 'PROOF'
    | 'STEP_ORDERING'
    | 'ERROR_IDENTIFICATION'
    | 'COUNTEREXAMPLE';
  submittedAnswer: unknown;
  expectedAnswer: Record<string, unknown>;
  parameters?: Record<string, unknown>;
}

export interface EvaluationOutput {
  isCorrect: boolean;
  score: number; // 0 to 1
  identifiedErrors: string[];
  feedback: string;
  needsAiReview?: boolean;
}

/**
 * Safely parses simple algebraic expressions into a JS function without `eval`
 * or arbitrary code execution (recursive descent parser).
 */
export function parseSafeMathExpression(raw: string): ((x: number) => number) | null {
  const cleaned = raw
    .replace(/\s+/g, '')
    .replace(/,/g, '.')
    .replace(/\\cdot/g, '*')
    .replace(/×/g, '*')
    .replace(/−/g, '-')
    .replace(/\\left|\\right/g, '')
    .replace(/\^/g, '**')
    .replace(/(\d)(x|\()/gi, '$1*$2')
    .replace(/(\))(x|\d|\()/gi, '$1*$2')
    .replace(/(x)(\()/gi, '$1*$2');

  if (!/^[0-9xX+\-*/().]+$/.test(cleaned)) {
    return null;
  }

  // Recursive descent parser for arithmetic expressions in variable x
  let pos = 0;
  const peek = () => cleaned[pos];
  const consume = () => cleaned[pos++];

  type EvalNode = (x: number) => number;

  function parseExpression(): EvalNode {
    let left = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseTerm();
      const l = left;
      const r = right;
      left = op === '+' ? (x) => l(x) + r(x) : (x) => l(x) - r(x);
    }
    return left;
  }

  function parseTerm(): EvalNode {
    let left = parsePower();
    while (peek() === '*' || peek() === '/') {
      if (cleaned.slice(pos, pos + 2) === '**') break;
      const op = consume();
      const right = parsePower();
      const l = left;
      const r = right;
      left = op === '*' ? (x) => l(x) * r(x) : (x) => l(x) / r(x);
    }
    return left;
  }

  function parsePower(): EvalNode {
    let base = parseUnary();
    if (cleaned.slice(pos, pos + 2) === '**') {
      pos += 2;
      const exp = parsePower();
      const b = base;
      base = (x) => Math.pow(b(x), exp(x));
    }
    return base;
  }

  function parseUnary(): EvalNode {
    if (peek() === '-') {
      consume();
      const node = parseUnary();
      return (x) => -node(x);
    }
    if (peek() === '+') {
      consume();
      return parseUnary();
    }
    return parsePrimary();
  }

  function parsePrimary(): EvalNode {
    if (peek() === '(') {
      consume();
      const node = parseExpression();
      if (peek() !== ')') throw new Error('Unbalanced parenthesis');
      consume();
      return node;
    }
    if (peek() === 'x' || peek() === 'X') {
      consume();
      return (x) => x;
    }
    const start = pos;
    while (peek() && /[0-9.]/.test(peek())) consume();
    if (pos === start) throw new Error('Unexpected token');
    const num = Number(cleaned.slice(start, pos));
    if (!Number.isFinite(num)) throw new Error('Invalid number');
    return () => num;
  }

  try {
    const fn = parseExpression();
    if (pos !== cleaned.length) return null;
    return fn;
  } catch {
    return null;
  }
}

export function areAlgebraicallyEquivalent(
  studentExpr: string,
  expectedExpr: string,
  tolerance = 1e-6
): boolean {
  const f = parseSafeMathExpression(studentExpr);
  const g = parseSafeMathExpression(expectedExpr);
  if (!f || !g) return false;

  const probes = [-3.1, -1.7, -0.5, 0.25, 1.3, 2.7, 4.1];
  let validPoints = 0;

  for (const x of probes) {
    const y1 = f(x);
    const y2 = g(x);
    if (!Number.isFinite(y1) || !Number.isFinite(y2)) continue;
    validPoints += 1;
    if (Math.abs(y1 - y2) > tolerance * Math.max(1, Math.abs(y2))) {
      return false;
    }
  }

  return validPoints >= 4;
}

export function evaluateExercise(input: EvaluationInput): EvaluationOutput {
  const { type, submittedAnswer, expectedAnswer, parameters } = input;

  if (type === 'MULTIPLE_CHOICE') {
    const expectedIdx = Number(expectedAnswer.correctIndex);
    const submittedIdx = Number(
      typeof submittedAnswer === 'object' && submittedAnswer !== null && 'selectedIndex' in submittedAnswer
        ? (submittedAnswer as { selectedIndex: unknown }).selectedIndex
        : submittedAnswer
    );
    const correct = Number.isInteger(submittedIdx) && submittedIdx === expectedIdx;
    return {
      isCorrect: correct,
      score: correct ? 1 : 0,
      identifiedErrors: correct ? [] : ['incorrect_option'],
      feedback: correct
        ? 'Respuesta correcta.'
        : 'La opción elegida no coincide con la propiedad matemática esperada.',
    };
  }

  if (type === 'TRUE_FALSE') {
    const expected = Boolean(expectedAnswer.value);
    const submitted = Boolean(
      typeof submittedAnswer === 'object' && submittedAnswer !== null && 'value' in submittedAnswer
        ? (submittedAnswer as { value: unknown }).value
        : submittedAnswer
    );
    const correct = submitted === expected;
    return {
      isCorrect: correct,
      score: correct ? 1 : 0,
      identifiedErrors: correct ? [] : ['boolean_mismatch'],
      feedback: correct
        ? 'Evaluación de verdad correcta.'
        : 'Revisá si el enunciado admite un contraejemplo o si faltan hipótesis.',
    };
  }

  if (type === 'NUMERIC') {
    const target = Number(expectedAnswer.value);
    const tolerance = Number(parameters?.tolerance ?? expectedAnswer.tolerance ?? 1e-3);
    const rawSubmitted = String(
      typeof submittedAnswer === 'object' && submittedAnswer !== null && 'value' in submittedAnswer
        ? (submittedAnswer as { value: unknown }).value
        : submittedAnswer ?? ''
    ).replace(',', '.');
    const submittedNum = Number(rawSubmitted);
    if (!Number.isFinite(submittedNum)) {
      return {
        isCorrect: false,
        score: 0,
        identifiedErrors: ['invalid_numeric_format'],
        feedback: 'Ingresá un número real válido (podés usar punto o coma decimal).',
      };
    }
    const correct = Math.abs(submittedNum - target) <= tolerance;
    return {
      isCorrect: correct,
      score: correct ? 1 : 0,
      identifiedErrors: correct ? [] : ['numeric_deviation'],
      feedback: correct
        ? 'Resultado numérico correcto dentro de la tolerancia admitida.'
        : 'El valor numérico difiere del resultado esperado. Verificá los cálculos intermedios.',
    };
  }

  if (type === 'ALGEBRAIC') {
    const targetExpr = String(expectedAnswer.expression || '');
    const studentExpr = String(
      typeof submittedAnswer === 'object' && submittedAnswer !== null && 'expression' in submittedAnswer
        ? (submittedAnswer as { expression: unknown }).expression
        : submittedAnswer ?? ''
    );

    if (!studentExpr.trim()) {
      return {
        isCorrect: false,
        score: 0,
        identifiedErrors: ['empty_expression'],
        feedback: 'Ingresá una expresión algebraica para evaluar.',
      };
    }

    const equivalent = areAlgebraicallyEquivalent(studentExpr, targetExpr);
    if (equivalent) {
      return {
        isCorrect: true,
        score: 1,
        identifiedErrors: [],
        feedback: '¡Correcto! Tu expresión es matemáticamente equivalente a la solución esperada.',
      };
    }

    return {
      isCorrect: false,
      score: 0,
      identifiedErrors: ['non_equivalent_expression'],
      feedback:
        'Tu expresión no resulta equivalente al evaluar en distintos puntos de prueba. Revisá signos, potencias y distributivas.',
    };
  }

  if (type === 'STEP_ORDERING') {
    const expectedOrder = Array.isArray(expectedAnswer.order) ? expectedAnswer.order : [];
    const submittedOrder = Array.isArray(submittedAnswer)
      ? submittedAnswer
      : Array.isArray((submittedAnswer as { order?: unknown[] })?.order)
        ? (submittedAnswer as { order: unknown[] }).order
        : [];
    const matches =
      expectedOrder.length > 0 &&
      expectedOrder.length === submittedOrder.length &&
      expectedOrder.every((item, idx) => String(item) === String(submittedOrder[idx]));

    return {
      isCorrect: matches,
      score: matches ? 1 : 0,
      identifiedErrors: matches ? [] : ['incorrect_logical_sequence'],
      feedback: matches
        ? 'Secuencia lógica ordenada correctamente.'
        : 'El orden de los pasos contiene al menos una dependencia lógica invertida.',
    };
  }

  if (type === 'ERROR_IDENTIFICATION') {
    const expectedStep = Number(expectedAnswer.errorStepIndex);
    const submittedStep = Number(
      typeof submittedAnswer === 'object' && submittedAnswer !== null && 'errorStepIndex' in submittedAnswer
        ? (submittedAnswer as { errorStepIndex: unknown }).errorStepIndex
        : submittedAnswer
    );
    const correct = Number.isInteger(submittedStep) && submittedStep === expectedStep;
    return {
      isCorrect: correct,
      score: correct ? 1 : 0,
      identifiedErrors: correct ? [] : ['missed_invalid_step'],
      feedback: correct
        ? 'Identificaste correctamente el paso con el salto o error lógico.'
        : 'Ese paso es válido. Revisá en cuál de los demás pasos no se cumple la hipótesis aplicada.',
    };
  }

  // OPEN_RESPONSE, PROOF, COUNTEREXAMPLE require semantic/logical evaluation via AI
  return {
    isCorrect: false,
    score: 0,
    identifiedErrors: [],
    feedback: 'Esta actividad requiere revisión lógica/semántica.',
    needsAiReview: true,
  };
}
