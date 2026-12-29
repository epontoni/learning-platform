# Auditoría Técnica Inicial — Emanuel.P

**Fecha:** 2026-12-28  
**Repositorio:** `learning-platform` (`https://emanuelpontoni.vercel.app/`)  
**Rama actual:** `master` (con cambios locales sin commitear en `content/cursos/courses-index.json`, `src/components/CourseGrid.tsx` y la carpeta `content/cursos/variable-compleja-analisis-fourier/`, preservados íntegramente).

---

## 1. Arquitectura Actual y Dependencias

| Capa | Tecnología / Versión | Estado |
|---|---|---|
| Framework | Next.js `16.2.10` (App Router) | Activo (`middleware.ts` deprecado → usar `src/proxy.ts`) |
| UI Runtime | React `19.2.4` / React DOM `19.2.4` | Activo |
| Lenguaje | TypeScript `5.x` (`strict: true`) | Activo |
| Estilos | Tailwind CSS `4.x` (`@tailwindcss/postcss`) + `next-themes` | Activo (con bug de orden `@import`) |
| Contenido | `next-mdx-remote` `6.0.0`, `remark-math` `6.0.0`, `rehype-katex` `7.0.1`, `katex` `0.17.0` | Activo (lectura desde disco o GitHub raw) |
| Visualización | `mermaid` `11.16.0`, `GeoGebra` iframe, `MathCanvas` (HTML5 Canvas) | Activo |
| IA | `@google/genai` `2.10.0` (`gemini-2.5-flash`) | Activo pero inseguro y sin persistencia |
| Base de datos | Ninguna (solo `localStorage` en cliente) | Pendiente de implementar |
| Autenticación | Ninguna | Pendiente de implementar |
| Pagos | Link estático de donación a Mercado Pago | Pendiente de implementar |
| Testing | Ninguno (solo `test_mdx.js` suelto en raíz) | Pendiente de implementar |

Dependencias sin uso detectadas:
- `soundfont-player` (`^0.12.0`): reemplazado por archivos MP3 en `public/resources/sounds/`.

---

## 2. Inventario de Contenidos Existentes

Se encontraron **7 cursos** en `content/cursos/` con **110 archivos `.mdx`**:

| Curso (`id`) | Unidades | Archivos `.mdx` | `active` en `courses-index.json` | Observación |
|---|---|---|---|---|
| `variable-compleja-analisis-fourier` | 6 | 53 | `true` | Contenido untracked preservado |
| `estructuras-algebraicas` | 6 | 19 | `true` | `CourseGrid.tsx` mostraba `24` (incorrecto) |
| `del-analisis-a-la-topologia` | 5 | 18 | `true` | `CourseGrid.tsx` mostraba `16` (incorrecto) |
| `geometria-diferencial` | 2 | 15 | `true` | Coincide con el mapa previo |
| `algebra` | 2 | 2 | `false` | Borrador / próximamente |
| `calculo` | 1 | 2 | `false` | Borrador / próximamente |
| `numeros` | 1 | 1 | `false` | Borrador / próximamente |

Estructura de contenido:
- `content/cursos/courses-index.json` lista catálogo y `entryPoint`.
- `content/cursos/<curso>/course-meta.json` define unidades y temas.
- `content/cursos/<curso>/<unidad>/unit-meta.json` define título, descripción, duración y `resources` opcionales.
- Los `.mdx` utilizan componentes JSX embebidos: `<QuizMultipleChoice />`, `<SemanticEval />`, `<GeoGebra />`, además de HTML (`<div>`, `<iframe>`, `<table>`, `<ul>`, `<strong>`, `<h3>`).

---

## 3. Funcionalidades Reales vs Visuales / Simuladas

| Funcionalidad | Estado real antes de la transformación |
|---|---|
| Lectura de lecciones MDX con KaTeX | Real (desde filesystem o GitHub raw) |
| `QuizMultipleChoice` | Real en cliente, pero solo persiste en `localStorage` |
| `SemanticEval` | Real contra Gemini API, pero sin persistencia, sin auth y sin protección |
| `AITutorPanel` | Real contra Gemini API, pero historial solo en `localStorage`, sin RAG ni cuotas |
| Progreso de cursos | Solo `localStorage` (`sigmamath-user-progress`), sin cuentas ni competencias |
| Botones de feedback (Like/Dislike) | Solo estado visual local efímero (`useState`) |
| Botón "Apoyar Proyecto" / Donar | Link estático externo a Mercado Pago |
| `/mis-cursos` | Filtra cursos en `localStorage` (no hay inscripciones ni compras reales) |
| `/comunidad` | Página informativa estática |
| Panel de administración | Inexistente |
| Autenticación / Roles / RBAC | Inexistente |

---

## 4. Problemas Críticos Detectados

1. **Bug de renderizado KaTeX (`src/app/globals.css`)**: `@import "katex/dist/katex.min.css";` está ubicado *después* de `@custom-variant dark ...;`. En CSS válido, los `@import` posteriores a otras reglas son ignorados, lo que provoca que `.katex-mathml` quede visible junto a `.katex-html` (expresiones duplicadas / rotas).
2. **Vulnerabilidad XSS y regex frágil en `src/components/MathRenderer.tsx`**: se utiliza `dangerouslySetInnerHTML` sobre texto sin sanitizar y el regex `/(\$.*?\$)/g` no maneja `\$`, `\(...\)` ni `\[...\]`.
3. **Duplicación de DOM en `src/components/ReadingLayoutClient.tsx`**: `{children}`, recursos, feedback y botón completar se renderizan dos veces (`lg:hidden` y `hidden lg:block`), montando dos instancias de cada `<QuizMultipleChoice />`, `<SemanticEval />` y `<GeoGebra />`.
4. **Conteos hardcodeados erróneos en `src/components/CourseGrid.tsx`**: `totalTopicsMap` no coincide con los archivos reales (`estructuras-algebraicas`: 24 vs 19; `del-analisis-a-la-topologia`: 16 vs 18).
5. **Ausencia de seguridad en `src/app/api/chat/route.ts`**: sin autenticación, sin validación de esquema (Zod), sin rate limiting, acepta `context` arbitrario desde el cliente (prompt injection / abuso de cuota).
6. **Calidad de código / Lint roto**: `npm run lint` reportaba **32 errores y 12 warnings**, incluyendo `react-hooks/set-state-in-effect` en `AITutorPanel.tsx`, `ThemeToggle.tsx` y `useProgress.ts`, uso extensivo de `any`, e imports sin usar.

---

## 5. Integraciones y Entorno Detectado

- **Vercel**: carpeta `.vercel/` presente (`project.json`).
- **Node.js**: `v24.11.0`, `npm` `11.6.1`.
- **PostgreSQL local**: servicio `postgresql-x64-17` en ejecución (`C:\Program Files\PostgreSQL\17\bin\psql.exe`), **sin** extensión `pgvector` instalada en local.
- **Variables en `.env.local`** (solo nombres, nunca valores): `CONTENT_SOURCE`, `GITHUB_CONTENT_REPO`, `GITHUB_CONTENT_BRANCH`, `GEMINI_API_KEY`.
- **Faltan configurar**: `DATABASE_URL`, `DIRECT_URL`, `AUTH_SECRET`, `APP_URL`, `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_PUBLIC_KEY`, `MERCADOPAGO_WEBHOOK_SECRET`, y opcionalmente credenciales SMTP.

---

## 6. Riesgos y Estrategia de Mitigación

| Riesgo | Mitigación |
|---|---|
| Ausencia de `pgvector` en PostgreSQL local | Almacenar embeddings como `Float[]` en `KnowledgeChunk` con búsqueda híbrida (coseno + BM25/TF-IDF en TypeScript), compatible con cualquier PostgreSQL estándar y listo para migrar a `pgvector` en producción si se habilita. |
| Falta de credenciales de Mercado Pago / SMTP / BD en este entorno | Implementar código 100% real con SDK oficial, variables en `.env.example`, fallback seguro en desarrollo y pruebas unitarias/integración determinísticas. Documentar con transparencia qué pruebas requieren credenciales reales. |
| Breaking changes de Next.js 16 y Prisma 7/8 | Seguir `node_modules/next/dist/docs/` (`src/proxy.ts`, APIs async) y fijar Prisma `6.19.3` estable. |
| Sobrescritura de ediciones administrativas al sincronizar Git | Control explícito mediante `sourceHash` (SHA-256) y bandera `adminModified` con registro en `ContentSyncLog`. |
| Cambios sin commitear del usuario | No ejecutar comandos destructivos de Git ni eliminar ningún archivo de `content/cursos/`. |
