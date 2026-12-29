# Roadmap de Implementación — Transformación SaaS de Emanuel.P

Leyenda de estado: `[x]` Completado y verificado · `[!]` Implementado en código, requiere credenciales/BD externa para prueba en vivo

---

## Etapas

- [x] **Etapa 0: Auditoría inicial y limpieza base**
  - [x] Diagnóstico técnico en `docs/AUDITORIA_INICIAL.md`
  - [x] Roadmap en `docs/ROADMAP_IMPLEMENTACION.md`
  - [x] `.env.example` documentado sin secretos reales
  - [x] Eliminados `test_mdx.js` y dependencia sin uso `soundfont-player`

- [x] **Etapa 1: Infraestructura, PostgreSQL, Prisma y migración Markdown → BD**
  - [x] Instalados `prisma@6.19.3`, `@prisma/client@6.19.3`, `bcryptjs`, `zod`, `mercadopago`, `gray-matter`, `server-only`, `tsx`, `vitest@3`, `@playwright/test`, `dotenv`
  - [x] Esquema relacional completo `prisma/schema.prisma` (validado y cliente generado)
  - [x] Migración SQL versionada `prisma/migrations/0001_init/migration.sql` + `migration_lock.toml`
  - [x] Singleton `src/lib/db/prisma.ts`
  - [x] Parser/sincronizador idempotente Git → BD con protección de conflictos (`adminModified`)
  - [x] Script `scripts/sync-markdown.ts` y `prisma/seed.ts`
  - [x] Servicio unificado `src/lib/content/service.ts` (BD + fallback filesystem)
  - [x] Migración `0001_init` aplicada y `npm run db:seed` ejecutado en **Neon Postgres (`neon-blue-window`, plan Free, región `iad1`)** vinculado vía Vercel Marketplace (`DATABASE_URL` y `DATABASE_URL_UNPOOLED`)

- [x] **Etapa 2: Autenticación, seguridad, RBAC y dashboard personal**
  - [x] Seguridad (`rate-limit.ts`, `csrf.ts`, `sanitize.ts`, `audit.ts`)
  - [x] Auth (`password.ts`, `session.ts`, `permissions.ts`, `email.ts`, `schemas.ts`)
  - [x] `src/proxy.ts` (Next.js 16) + cabeceras de seguridad
  - [x] API Routes `/api/auth/*` (registro, verificación, login, logout, recuperación, reset, perfil, eliminación/anonimización de cuenta)
  - [x] Páginas `/login`, `/registro`, `/verificar-email`, `/recuperar-contrasena`, `/restablecer-contrasena`, `/privacidad`, `/dashboard`, `/perfil`
  - [x] Integración de sesión en `layout.tsx`, `HeaderNav.tsx` y `UserMenuClient.tsx`
  - [!] Configurar `EMAIL_WEBHOOK_URL` / `EMAIL_WEBHOOK_TOKEN` para envío real de correos en producción

- [x] **Etapa 3: Mercado Pago (Argentina)**
  - [x] Cliente oficial SDK `mercadopago` v3 adaptado a **Checkout Pro — Orders API v1** (`Order.create` / `Order.get`), suscripciones (`PreApproval`), cupones y fallback legacy (`payment`)
  - [x] Aplicación **Emanuel P** (App ID `2957892061947604`) creada en Mercado Pago Argentina con webhook de prueba (`order`, `subscription_preapproval`, `payment`) configurado en `https://emanuelpontoni.vercel.app/api/webhooks/mercadopago`
  - [x] Verificación end-to-end en **Sandbox (Orders API v1)** + **Neon Postgres**: `Order.create` / `Order.get` real (`ORDTST...`), rechazo `401` con firma inválida, `200` con firma HMAC-SHA256 válida + Verify-then-Fetch + persistencia en `WebhookEvent`, e idempotencia `200 { idempotent: true }` en reenvío duplicado
  - [!] Replicar `AUTH_SECRET`, `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_PUBLIC_KEY` y `MERCADOPAGO_WEBHOOK_SECRET` en **Vercel** (Preview/Development para pruebas en vivo y luego credenciales de Producción tras activar el ambiente)

- [x] **Etapa 4: Sistema de aprendizaje activo**
  - [x] Fix orden `@import "katex/dist/katex.min.css";` en `globals.css` y rewrite seguro sin XSS de `MathRenderer.tsx`
  - [x] Fix `Mermaid.tsx` con soporte dark/light
  - [x] Bloques didácticos reutilizables (`DidacticBlocks.tsx`)
  - [x] Editor matemático visual (`MathEditor.tsx`)
  - [x] Evaluador matemático multi-tipo (`evaluator.ts`), `ExerciseEngine.tsx`, `StepByStepSolver.tsx`
  - [x] Layout unificado de 3 paneles redimensionables (`ReadingLayoutClient.tsx`) sin duplicación DOM
  - [x] Conteos reales de lecciones en `CourseGrid.tsx` (sin mapa hardcodeado obsoleto)
  - [x] Seguimiento basado en competencias (`competencies.ts`) + `/api/progress` + `/api/exercises/attempt`

- [x] **Etapa 5: Tutor Socrático IA, RAG y telemetría pedagógica**
  - [x] Sistema RAG híbrido (`src/lib/ai/rag.ts`) con citas verificables
  - [x] Servicio tutor IA con 5 modos + Guardia Anti-Topaze + cuotas (`src/lib/ai/tutor-service.ts`)
  - [x] Telemetría pedagógica en `PedagogicalInteractionLog` (pregunta, pista, respuesta, seguimiento, resolución sin asistencia)
  - [x] Endpoints `/api/tutor/*` y refactor seguro de `/api/chat`
  - [x] Renovación completa de `AITutorPanel.tsx`

- [x] **Etapa 6: Laboratorios matemáticos interactivos**
  - [x] `/laboratorios`
  - [x] `CayleyLab.tsx` (Álgebra: tablas de Cayley + permutaciones $S_n$)
  - [x] `AnalysisLab.tsx` (Análisis: $\varepsilon$-$\delta$, derivada, series de Taylor)
  - [x] `GeometryLab.tsx` (Geometría: curvas parametrizadas 3D, rapidez, curvatura)
  - [x] `TopologyLab.tsx` (Topología: bolas en métricas $d_1, d_2, d_\infty$ y equivalencia)

- [x] **Etapa 7: Panel administrativo y analítica**
  - [x] APIs administrativas `/api/admin/*` con RBAC y `AuditLog`
  - [x] `/admin`: gestión académica, sincronización Git→BD, comercial, usuarios, configuración IA y analítica de autonomía

- [x] **Etapa 8: Pruebas, documentación y verificación final**
  - [x] Tests unitarios (`vitest`: `auth-rbac`, `mercadopago`, `markdown-parser`, `learning-evaluator`, `tutor-rag`)
  - [x] Tests de integración (`vitest`: `api-security`)
  - [x] Spec E2E creado (`playwright`: `tests/e2e/platform.spec.ts`)
  - [x] `docs/ARQUITECTURA.md` y `docs/DESPLIEGUE_VERCEL.md`
  - [x] Verificación `npx prisma validate`, `npx tsc --noEmit`, `npm run lint`, `npm test`, `npm run build`
  - [!] Ejecutar `npm run test:e2e` en un entorno con navegadores Playwright instalados y BD/sandbox configurados

---

## Matriz de Variables de Entorno

| Variable | Uso | Obligatoria en Producción | Estado Local |
|---|---|---|---|
| `DATABASE_URL` | Conexión PostgreSQL (pooler en Vercel) | Sí | Falta configurar |
| `DIRECT_URL` | Conexión directa para migraciones Prisma | Sí | Falta configurar |
| `APP_URL` | URL pública base (callbacks y correos) | Sí | Falta configurar |
| `AUTH_SECRET` | Secreto aleatorio para utilidades internas | Sí | Falta configurar |
| `CONTENT_SOURCE` | `local` o `github` | No (default `local`) | Configurada |
| `GITHUB_CONTENT_REPO` | Repositorio fuente de Markdown | No | Configurada |
| `GITHUB_CONTENT_BRANCH` | Rama de contenidos | No | Configurada |
| `GITHUB_TOKEN` | Token de lectura GitHub (evita rate limit) | Recomendada | Falta configurar |
| `GEMINI_API_KEY` | API Key de Google Gemini (tutor + eval + embeddings) | Sí (para IA) | Configurada |
| `AI_MODEL` | Modelo generativo por defecto | No (`gemini-2.5-flash`) | Falta configurar |
| `AI_EMBEDDING_MODEL` | Modelo de embeddings RAG | No (`gemini-embedding-001`) | Falta configurar |
| `MERCADOPAGO_ACCESS_TOKEN` | Credencial servidor Mercado Pago | Sí (para cobros) | Falta configurar |
| `MERCADOPAGO_PUBLIC_KEY` | Clave pública Mercado Pago | Recomendada | Falta configurar |
| `MERCADOPAGO_WEBHOOK_SECRET` | Secreto HMAC de validación de webhooks | Sí (para webhooks) | Falta configurar |
| `EMAIL_WEBHOOK_URL` / `EMAIL_WEBHOOK_TOKEN` / `EMAIL_FROM` | Envío de correos transaccionales | Recomendada | Falta configurar |
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` | Bootstrap opcional de cuenta admin en seed | Solo al sembrar | Opcional |
