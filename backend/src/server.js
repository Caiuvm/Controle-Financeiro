import { env } from './config/env.js';
import { initDb, db } from './db/index.js';
import { runMigrations } from './db/migrator.js';
import { createApp } from './app.js';
import { gerarParcelasFuturas } from './modules/contas-fixas/contas-fixas.service.js';

await initDb();
await runMigrations();
console.log(`🗄️  Banco: ${db.driver === 'pg' ? 'PostgreSQL' : `PostgreSQL embutido (PGlite em ${env.pgliteDir})`}`);

// Contas fixas sem prazo: roda ao iniciar (o plano gratuito reinicia ao acordar) e uma vez por dia.
const atualizarContasFixas = () => gerarParcelasFuturas()
  .catch((err) => console.error('Falha ao gerar parcelas de contas fixas:', err));
await atualizarContasFixas();
setInterval(atualizarContasFixas, 24 * 60 * 60 * 1000).unref();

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
