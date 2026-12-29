# Guía de Despliegue en Producción (Vercel + PostgreSQL + Mercado Pago + Gemini)

## 1. Base de Datos PostgreSQL

Creá una base PostgreSQL administrada compatible con Vercel (por ejemplo **Neon**, **Supabase** o **Vercel Postgres**).

1. Copiá la cadena *pooled* en `DATABASE_URL` y la cadena *unpooled* (directa, sin pooler) en `DATABASE_URL_UNPOOLED`. (Al instalar **Neon Postgres** desde el Marketplace de Vercel, ambas se provisionan automáticamente).
2. Aplicá las migraciones versionadas:
   ```bash
   npx prisma migrate deploy
   ```
3. Importá los 7 cursos Markdown (110 lecciones), planes base y competencias iniciales:
   ```bash
   npm run db:seed
   ```
   > Opcional: definí temporalmente `SEED_ADMIN_EMAIL` y `SEED_ADMIN_PASSWORD` para crear la primera cuenta `ADMIN`, y luego eliminá esas variables del entorno.

### Sincronización continua Git → BD
Después de agregar o modificar archivos `.mdx` en `content/cursos/`:
- Desde CLI: `npm run content:sync`
- Desde el panel administrativo: botón **Sincronizar (seguro)** en `/admin` (no sobrescribe lecciones marcadas con `adminModified = true`).

## 2. Variables de Entorno en Vercel

Configurá en **Project Settings → Environment Variables**:

- `DATABASE_URL`
- `DATABASE_URL_UNPOOLED`
- `APP_URL` (ej. `https://emanuelpontoni.vercel.app`)
- `AUTH_SECRET` (generar con `openssl rand -hex 32`)
- `CONTENT_SOURCE` (`local` o `github`)
- `GITHUB_CONTENT_REPO` / `GITHUB_CONTENT_BRANCH` / `GITHUB_TOKEN` (opcional si usás GitHub raw)
- `GEMINI_API_KEY`
- `AI_MODEL` (por defecto `gemini-2.5-flash`)
- `AI_EMBEDDING_MODEL` (por defecto `gemini-embedding-001`)
- `MERCADOPAGO_ACCESS_TOKEN`
- `MERCADOPAGO_PUBLIC_KEY`
- `MERCADOPAGO_WEBHOOK_SECRET`
- `EMAIL_WEBHOOK_URL` / `EMAIL_WEBHOOK_TOKEN` / `EMAIL_FROM` (para envío real de correos de verificación y recuperación)

## 3. Configuración de Mercado Pago (Argentina — Orders API v1)

Aplicación creada: **`Emanuel P`** (App ID: `2957892061947604`, **Checkout Pro — API de Orders**).

1. Ingresá al panel de la aplicación: `https://www.mercadopago.com.ar/developers/panel/app/2957892061947604`.
2. **Modo prueba (Sandbox)**:
   - Webhook ya configurado en `https://emanuelpontoni.vercel.app/api/webhooks/mercadopago` con eventos **Order (Mercado Pago)** (`order`), **Planes y suscripciones** (`subscription_preapproval`) y **Pagos (legacy)** (`payment`).
   - Copiá tus claves de **Credenciales de prueba** (`MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_PUBLIC_KEY`) y **Firma secreta** de Webhooks (`MERCADOPAGO_WEBHOOK_SECRET`) hacia `.env.local` y las variables de Preview en Vercel.
3. **Modo producción**:
   - Completá el formulario *"Activá el ambiente de producción"* dentro de la pestaña **Producción** de la app, configurá el webhook productivo a `https://emanuelpontoni.vercel.app/api/webhooks/mercadopago` y cargá las credenciales de producción en Vercel (**Production**).
4. Definí los precios reales y activá los planes mensuales/anuales o cursos pagos desde `/admin`.

## 4. Build y Verificación

El script `build` ejecuta automáticamente `prisma generate && next build`, y `postinstall` asegura que el cliente Prisma esté disponible en cada despliegue de Vercel.
