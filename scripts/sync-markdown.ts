import 'dotenv/config';
import { syncMarkdownToDatabase } from '../src/lib/content/sync';
import { prisma } from '../src/lib/db/prisma';

async function main() {
  const args = process.argv.slice(2);
  const forceOverwrite = args.includes('--overwrite');
  const courseArg = args.find((a) => a.startsWith('--course='));
  const courseSlugFilter = courseArg ? courseArg.split('=')[1] : undefined;

  console.log('Iniciando sincronización Markdown -> PostgreSQL...');
  const report = await syncMarkdownToDatabase({
    source: 'cli:sync-markdown',
    conflictStrategy: forceOverwrite ? 'overwrite' : 'skip',
    courseSlugFilter,
  });

  console.log(JSON.stringify(report, null, 2));
  await prisma.$disconnect();

  if (report.status === 'FAILED') {
    process.exit(1);
  }
}

main().catch(async (err) => {
  console.error('Error fatal en sync-markdown:', err);
  await prisma.$disconnect();
  process.exit(1);
});
