import bcrypt from 'bcryptjs';
import { prisma } from '../src/lib/db/prisma';
import { syncMarkdownToDatabase } from '../src/lib/content/sync';

const DEFAULT_COMPETENCIES: Array<{
  courseSlug: string;
  items: Array<{ code: string; title: string; description: string }>;
}> = [
  {
    courseSlug: 'estructuras-algebraicas',
    items: [
      {
        code: 'alg-operaciones-binarias',
        title: 'Comprender operaciones binarias',
        description: 'Formalizar operaciones como funciones $*: S \\times S \\to S$.',
      },
      {
        code: 'alg-clausura',
        title: 'Identificar clausura algebraica',
        description: 'Verificar si un subconjunto es cerrado respecto a una operación.',
      },
      {
        code: 'alg-asociatividad',
        title: 'Verificar asociatividad',
        description: 'Demostrar $(a*b)*c = a*(b*c)$ o hallar contraejemplos.',
      },
      {
        code: 'alg-neutro',
        title: 'Identificar elementos neutros',
        description: 'Determinar existencia y unicidad del elemento identidad.',
      },
      {
        code: 'alg-inversos',
        title: 'Determinar elementos inversos',
        description: 'Encontrar inversos y verificar su unicidad en grupos.',
      },
      {
        code: 'alg-estructuras',
        title: 'Reconocer estructuras algebraicas',
        description: 'Clasificar grupos, subgrupos, grupos de permutaciones y grupos cíclicos.',
      },
      {
        code: 'alg-demostraciones',
        title: 'Construir demostraciones algebraicas',
        description: 'Redactar pruebas formales con rigor lógico y justificación de cada paso.',
      },
    ],
  },
  {
    courseSlug: 'del-analisis-a-la-topologia',
    items: [
      {
        code: 'top-metricas',
        title: 'Operar con espacios métricos',
        description: 'Verificar axiomas de distancia y describir bolas abiertas.',
      },
      {
        code: 'top-abiertos-cerrados',
        title: 'Caracterizar conjuntos abiertos y cerrados',
        description: 'Analizar interior, clausura, frontera y puntos de acumulación.',
      },
      {
        code: 'top-continuidad',
        title: 'Caracterizar continuidad topológica',
        description: 'Relacionar $\\varepsilon$-$\\delta$ con preimagen de conjuntos abiertos.',
      },
      {
        code: 'top-abstraccion',
        title: 'Abstraer propiedades topológicas',
        description: 'Formular y justificar argumentos en espacios topológicos generales.',
      },
    ],
  },
  {
    courseSlug: 'geometria-diferencial',
    items: [
      {
        code: 'geo-curvas-regulares',
        title: 'Analizar curvas parametrizadas y regulares',
        description: 'Determinar regularidad y reparametrizaciones por longitud de arco.',
      },
      {
        code: 'geo-frenet',
        title: 'Calcular triedro de Frenet-Serret',
        description: 'Obtener vectores tangente, normal, binormal, curvatura y torsión.',
      },
      {
        code: 'geo-superficies',
        title: 'Estudiar superficies regulares',
        description: 'Verificar condiciones de parametrización y plano tangente.',
      },
    ],
  },
  {
    courseSlug: 'variable-compleja-analisis-fourier',
    items: [
      {
        code: 'vc-aritmetica-compleja',
        title: 'Dominar representación y álgebra de $\\mathbb{C}$',
        description: 'Operar en forma binómica, polar y exponencial.',
      },
      {
        code: 'vc-holomorfia',
        title: 'Verificar analiticidad y Cauchy-Riemann',
        description: 'Aplicar ecuaciones de Cauchy-Riemann y condiciones suficientes.',
      },
      {
        code: 'vc-integracion',
        title: 'Aplicar teoremas de Cauchy',
        description: 'Calcular integrales de contorno y usar Cauchy-Goursat / fórmula integral.',
      },
      {
        code: 'vc-series',
        title: 'Desarrollar series de Taylor y Laurent',
        description: 'Determinar radios/coronas de convergencia y coeficientes.',
      },
    ],
  },
];

async function main() {
  console.log('1) Sincronizando contenidos Markdown...');
  const syncReport = await syncMarkdownToDatabase({
    source: 'prisma:seed',
    conflictStrategy: 'skip',
  });
  console.log(`   Cursos: ${syncReport.coursesProcessed}, Unidades: ${syncReport.unitsProcessed}, Lecciones: ${syncReport.lessonsProcessed}`);

  console.log('2) Configurando Tutor IA por defecto (cuota gratuita: 15.000 tokens/día)...');
  await prisma.tutorConfig.upsert({
    where: { id: 'default' },
    update: {
      defaultDailyTokenLimit: 15000,
    },
    create: {
      id: 'default',
      model: process.env.AI_MODEL || 'gemini-3.5-flash-lite',
      embeddingModel: process.env.AI_EMBEDDING_MODEL || 'gemini-embedding-001',
      assistanceLevel: 2,
      maxHintsPerProblem: 3,
      defaultDailyTokenLimit: 15000,
      antiTopazeEnabled: true,
    },
  });

  console.log('3) Sembrando planes comerciales (Mensual $10.000 ARS / Anual $90.000 ARS)...');
  await prisma.plan.upsert({
    where: { slug: 'mensual' },
    update: {
      priceCents: 1000000,
      currency: 'ARS',
      dailyAiTokenLimit: 120000,
      isActive: true,
      description:
        'Acceso completo al catálogo de cursos, ejercicios interactivos y tutor IA socrático con cuota diaria ampliada (~80-100 interacciones/día).',
    },
    create: {
      slug: 'mensual',
      name: 'Suscripción Mensual',
      description:
        'Acceso completo al catálogo de cursos, ejercicios interactivos y tutor IA socrático con cuota diaria ampliada (~80-100 interacciones/día).',
      billingInterval: 'MONTHLY',
      priceCents: 1000000,
      currency: 'ARS',
      dailyAiTokenLimit: 120000,
      features: [
        'Acceso a todos los cursos publicados',
        'Seguimiento detallado por competencias',
        'Tutor socrático IA: 120.000 tokens/día',
        'Laboratorios matemáticos interactivos',
      ],
      isActive: true,
    },
  });

  await prisma.plan.upsert({
    where: { slug: 'anual' },
    update: {
      priceCents: 9000000,
      currency: 'ARS',
      dailyAiTokenLimit: 180000,
      isActive: true,
      description:
        'Acceso anual completo con ahorro de $30.000 (25% OFF respecto al pago mensual) y cuota extendida del tutor IA (~120-150 interacciones/día).',
    },
    create: {
      slug: 'anual',
      name: 'Suscripción Anual',
      description:
        'Acceso anual completo con ahorro de $30.000 (25% OFF respecto al pago mensual) y cuota extendida del tutor IA (~120-150 interacciones/día).',
      billingInterval: 'ANNUAL',
      priceCents: 9000000,
      currency: 'ARS',
      dailyAiTokenLimit: 180000,
      features: [
        'Todo lo incluido en el plan Mensual',
        '12 meses continuos (equivale a $7.500/mes)',
        'Tutor socrático IA: 180.000 tokens/día',
        'Prioridad en nuevos laboratorios y cursos',
      ],
      isActive: true,
    },
  });

  console.log('4) Sembrando competencias académicas base...');
  for (const group of DEFAULT_COMPETENCIES) {
    const course = await prisma.course.findUnique({ where: { slug: group.courseSlug } });
    if (!course) continue;
    for (let i = 0; i < group.items.length; i += 1) {
      const item = group.items[i];
      await prisma.competency.upsert({
        where: { courseId_code: { courseId: course.id, code: item.code } },
        update: {},
        create: {
          courseId: course.id,
          code: item.code,
          title: item.title,
          description: item.description,
          order: i,
        },
      });
    }
  }

  const adminEmail = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD?.trim();
  if (adminEmail && adminPassword) {
    console.log('5) Creando/actualizando usuario administrador desde variables de entorno...');
    const passwordHash = await bcrypt.hash(adminPassword, 12);
    await prisma.user.upsert({
      where: { email: adminEmail },
      update: { role: 'ADMIN', status: 'ACTIVE', emailVerifiedAt: new Date() },
      create: {
        firstName: 'Administrador',
        lastName: 'Emanuel.P',
        email: adminEmail,
        passwordHash,
        role: 'ADMIN',
        status: 'ACTIVE',
        emailVerifiedAt: new Date(),
        consentAcceptedAt: new Date(),
      },
    });
  } else {
    console.log('5) SEED_ADMIN_EMAIL/SEED_ADMIN_PASSWORD no definidas: omitiendo bootstrap de admin.');
  }

  console.log('Seed completado correctamente.');
}

main()
  .catch((err) => {
    console.error('Error en seed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
