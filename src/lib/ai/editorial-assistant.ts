export type EditorialAiMode =
  | 'format_latex'
  | 'structure_mdx'
  | 'create_exercise'
  | 'improve_clarity'
  | 'custom';

/**
 * Unwraps a single top-level markdown code fence (e.g. ```mdx ... ```)
 * returned by the model while preserving any inner fences (e.g. ```mermaid).
 */
export function stripOuterMarkdownFence(text: string): string {
  const trimmed = text.trim();
  const match = trimmed.match(/^```(?:mdx|markdown|md|latex|tex|text)?[ \t]*\n([\s\S]*?)\n```$/i);
  if (!match) return trimmed;
  return match[1].trim();
}

export function buildEditorialSystemInstruction(params: {
  mode: EditorialAiMode;
  courseTitle?: string;
  lessonTitle?: string;
  currentLessonContent?: string;
}): string {
  const contextParts: string[] = [];
  if (params.courseTitle?.trim()) {
    contextParts.push(`Curso: ${params.courseTitle.trim()}`);
  }
  if (params.lessonTitle?.trim()) {
    contextParts.push(`Lección actual: ${params.lessonTitle.trim()}`);
  }
  if (params.currentLessonContent?.trim()) {
    contextParts.push(
      `Contenido actual de la lección (referencia):\n---\n${params.currentLessonContent.trim().slice(0, 12000)}\n---`
    );
  }

  const contextSection =
    contextParts.length > 0 ? `\n\nCONTEXTO DEL CURSO:\n${contextParts.join('\n')}` : '';

  const platformConventions = `CONVENÇÕES DE FORMATO DE EMANUEL.P (MDX + KaTeX):
- Idioma: español rioplatense/neutro riguroso, propio de matemática universitaria.
- Fórmulas inline: delimitadas por un solo signo dólar ($ ... $), sin espacios pegados al interior (ej. $f(x) = x^2$).
- Fórmulas en bloque (display): SIEMPRE en líneas separadas, con línea en blanco antes y después:

$$
B[a, b] = \\{ f \\mid \\text{para algún } M \\in \\mathbb{R},\\; |f(x)| \\leq M \\text{ para todo } x \\in [a, b] \\}.
$$

- LaTeX válido en KaTeX:
  - Escapá SIEMPRE las llaves visibles de conjuntos: \\{ ... \\}.
  - Usá \\mathbb{R}, \\mathbb{N}, \\mathbb{Z}, \\mathbb{Q}, \\mathbb{C} para conjuntos numéricos.
  - Convertí símbolos Unicode o texto plano (∈, ∉, ≤, ≥, ≠, ∀, ∃, ⇒, ⇔, ∞, ⊂, ⊆, ∪, ∩, →, <=, >=, !=) a comandos LaTeX (\\in, \\notin, \\leq, \\geq, \\neq, \\forall, \\exists, \\Rightarrow, \\Leftrightarrow, \\infty, \\subset, \\subseteq, \\cup, \\cap, \\to).
  - Usá \\text{...} para texto en prosa dentro de ecuaciones.
  - Usá \\dfrac{a}{b} para fracciones destacadas en bloque y \\begin{aligned} ... \\end{aligned} para derivaciones alineadas.
  - No uses entornos incompatibles con KaTeX ni macros personalizadas no definidas.
- Bloques didácticos MDX disponibles (todos aceptan opcionalmente title="..."):
  <IntroBlock>, <PriorKnowledgeBlock>, <ProblemSituationBlock>, <DefinitionBlock>, <TheoremBlock>, <LemmaBlock>, <CorollaryBlock>, <ProofBlock>, <ExampleBlock>, <CounterexampleBlock>, <RemarkBlock>, <SynthesisBlock>, <BibliographyBlock>.
- Componentes interactivos disponibles:
  - <QuizMultipleChoice question="..." options={["$...$", "$...$"]} correctIndex={0} explanation="..." />
  - <SemanticEval prompt="..." />
  - <ExerciseEngine type="MULTIPLE_CHOICE" prompt="..." options={["...", "..."]} correctIndex={0} hints={["..."]} explanation="..." />
    (tipos válidos: MULTIPLE_CHOICE, NUMERIC, ALGEBRAIC, TRUE_FALSE, STEP_ORDER)
  - <StepByStepSolver title="..." goal="..." hints={["..."]} />
  - Diagramas con bloques \`\`\`mermaid ... \`\`\`.
  - Laboratorios: <CayleyLab />, <AnalysisLab />, <GeometryLab />, <TopologyLab />.`.replace(
    'CONVENÇÕES',
    'CONVENCIONES'
  );

  let modeRule = '';
  switch (params.mode) {
    case 'format_latex':
      modeRule = `TAREA (FORMATEAR EN LATEX / MDX):
- Reescribí exactamente el texto provisto conservando TODO su contenido matemático, estructura y significado.
- Formateá todas las expresiones matemáticas, variables, intervalos, conjuntos y ecuaciones en LaTeX/KaTeX limpio.
- Si el texto ya contiene bloques MDX válidos (<DefinitionBlock>, <ExampleBlock>, etc.), respetalos y solo mejorá el formato LaTeX y la redacción mínima de fórmulas.
- Devolvé ÚNICAMENTE el texto formateado listo para copiar y pegar en el editor MDX.
- NO agregues saludos, explicaciones previas, notas finales ni cercas externas \`\`\`mdx.`;
      break;
    case 'structure_mdx':
      modeRule = `TAREA (ESTRUCTURAR EN BLOQUES DIDÁCTICOS MDX):
- Reorganizá el texto provisto con encabezados claros (#, ##), fórmulas KaTeX impecables y bloques didácticos apropiados de Emanuel.P (<IntroBlock>, <DefinitionBlock>, <TheoremBlock>, <ProofBlock>, <ExampleBlock>, <CounterexampleBlock>, <RemarkBlock>, <SynthesisBlock>, etc.).
- No inventes resultados falsos ni omitas contenido relevante del texto original.
- Devolvé ÚNICAMENTE el código MDX listo para pegar en el editor, sin introducciones ni cercas externas \`\`\`mdx.`;
      break;
    case 'create_exercise':
      modeRule = `TAREA (CREAR EJERCICIOS INTERACTIVOS):
- A partir del texto o tema provisto, diseñá entre 1 y 3 ejercicios universitarios rigurosos usando exclusivamente los componentes MDX de Emanuel.P (<QuizMultipleChoice />, <ExerciseEngine />, <SemanticEval /> o <StepByStepSolver />).
- Asegurá props JSX válidas (comillas dobles escapadas correctamente, índices correctos verificados, fórmulas KaTeX limpias).
- Verificá matemáticamente cada respuesta correcta y explicación antes de responder.
- Devolvé ÚNICAMENTE el código MDX listo para insertar, sin introducciones ni cercas externas \`\`\`mdx.`;
      break;
    case 'improve_clarity':
      modeRule = `TAREA (MEJORAR CLARIDAD Y RIGOR):
- Editá el texto provisto para mejorar su claridad didáctica, fluidez, precisión notacional y rigor matemático universitario.
- Conservá los bloques MDX existentes y dejá todas las expresiones en KaTeX limpio.
- Devolvé ÚNICAMENTE el código MDX mejorado listo para pegar, sin comentarios adicionales ni cercas externas \`\`\`mdx.`;
      break;
    case 'custom':
    default:
      modeRule = `TAREA (ASISTENTE EDITORIAL GENERAL):
- Sos un coautor y especialista en didáctica de la matemática universitaria para docentes de Emanuel.P.
- Podés responder consultas, proponer estructuras de unidades o clases, detectar saltos lógicos en demostraciones, sugerir contraejemplos, generar bloques MDX/LaTeX, crear diagramas Mermaid o redactar ejercicios.
- Siempre que incluyas matemática, formateala correctamente en KaTeX ($...$ y $$ en líneas separadas).
- Sé claro, riguroso y práctico para el docente.`;
      break;
  }

  return `${modeRule}\n\n${platformConventions}${contextSection}`;
}
