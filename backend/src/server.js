import { env } from './config/env.js';
import { initDb, db } from './db/index.js';
import { runMigrations } from './db/migrator.js';
import { createApp } from './app.js';

await initDb();
await runMigrations();
console.log(`🗄️  Banco: ${db.driver === 'pg' ? 'PostgreSQL' : `PostgreSQL embutido (PGlite em ${env.pgliteDir})`}`);

const server = createApp().listen(env.port, () => {
  console.log(`🚀 API ouvindo em http://localhost:${env.port}/api`);
});

const shutdown = (signal) => {
  console.log(`\n${signal} recebido, encerrando...`);
  server.close(async () => {
    await db.close();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
