# Arquitectura del Sistema — Emanuel.P

## Vista General

Emanuel.P evolucionó de un visor estático de archivos MDX con `localStorage` hacia una plataforma SaaS modular sobre **Next.js 16 (App Router)**, **React 19**, **TypeScript estricto**, **PostgreSQL** y **Prisma 6**.

```
src/
├── proxy.ts                     # Protección de rutas (Next.js 16) + cabeceras de seguridad
├── app/
│   ├── page.tsx                 # Landing pública
│   ├── explorar/                # Catálogo filtrable (conteos reales)
│   ├── mis-cursos/              # Vista de progreso
│   ├── cursos/[curso]/          # Overview comercial/académico + Checkout MP
│   ├── cursos/[curso]/[unidad]/[tema]/ # Entorno de 3 paneles (temario | lección | tutor IA)
│   ├── laboratorios/            # Laboratorios interactivos (Álgebra, Análisis, Geometría, Topología)
│   ├── planes/                  # Suscripciones mensuales/anuales configurables
│   ├── checkout/resultado/      # Verificación server-side del estado del pago
│   ├── login/, registro/, verificar-email/, recuperar-contrasena/, restablecer-contrasena/
│   ├── dashboard/               # Panel personal con competencias y recomendaciones
│   ├── perfil/                  # Edición de perfil y derecho de supresión (Ley 25.326)
│   ├── privacidad/              # Política de privacidad (Argentina)
│   ├── admin/                   # Panel administrativo integral + analítica de autonomía IA
│   └── api/
│       ├── auth/*               # Registro, login, logout, verificación, reset, cuenta
│       ├── payments/*           # Checkout Pro, suscripciones, cupones, estado verificado
│       ├── webhooks/mercadopago/# Receptor HMAC-SHA256 + Verify-then-Fetch + idempotencia
│       ├── progress/            # Progreso persistente, tiempo de estudio y feedback
│       ├── exercises/attempt/   # Evaluación matemática + recálculo de competencias
│       ├── chat/ & tutor/*      # Tutor IA contextual, RAG, historial y telemetría
│       └── admin/*              # Endpoints RBAC para gestión académica, comercial, RBAC y config IA
├── lib/
│   ├── db/prisma.ts             # Singleton Prisma Client
│   ├── content/                 # Parser Markdown/MDX + sync idempotente + servicio BD/fallback
│   ├── auth/                    # bcryptjs, sesiones en BD, RBAC centralizado, email transaccional
│   ├── security/                # Rate limit, CSRF Origin check, sanitización, AuditLog
│   ├── payments/                # SDK oficial Mercado Pago + HMAC + acceso transaccional
│   ├── learning/                # Evaluador algebraico/numérico/pasos + motor de competencias
│   └── ai/                      # RAG híbrido (coseno + BM25) + Tutor Anti-Topaze + telemetría
└── components/
    ├── MathRenderer.tsx         # Tokenizador seguro (sin XSS) con KaTeX y botón copiar
    ├── math/MathEditor.tsx      # Editor visual LaTeX con vista previa y numeración
    ├── learning/                # Bloques didácticos, ExerciseEngine, StepByStepSolver
    ├── labs/                    # CayleyLab, AnalysisLab, GeometryLab, TopologyLab
    ├── ReadingLayoutClient.tsx  # Layout de 3 paneles redimensionables (sin duplicación DOM)
    └── AITutorPanel.tsx         # 5 modos pedagógicos, citas RAG, historial, prompt autonomía
```

## Modelo de Seguridad y Datos

- **Sesiones en base de datos**: cookie `ep_session` opaca (`HttpOnly`, `SameSite=Lax`, `Secure` en producción); en PostgreSQL solo se almacena el hash SHA-256 del token.
- **RBAC en servidor**: `ADMIN`, `TEACHER`, `STUDENT` verificados en cada RSC y API Route mediante `requireRole(...)`.
- **Pagos confiables**: el acceso a cursos pagos **nunca** se otorga por parámetros URL de retorno; únicamente tras webhook firmado (`x-signature` HMAC-SHA256) + consulta directa a la API de Mercado Pago (*Verify-then-Fetch*) + transacción atómica idempotente.
- **Telemetría de investigación pedagógica**: `PedagogicalInteractionLog` registra pregunta previa del tutor, pista entregada, nivel de pista, respuesta del estudiante, intervención posterior de la IA, detección de delegación (*efecto Topaze*) y si finalmente resolvió el problema sin asistencia.
