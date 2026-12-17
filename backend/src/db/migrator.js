import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db } from './index.js';

const MIGRATIONS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'migrations');

/** Aplica, em ordem e dentro de transação, as migrations ainda não executadas. */
export async function runMigrations({ log = console.log } = {}) {
  await db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    nome text PRIMARY KEY,
    aplicada_em timestamptz NOT NULL DEFAULT now()
  )`);
  const aplicadas = new Set((await db.query('SELECT nome FROM schema_migrations')).map((r) => r.nome));
  const arquivos = (await readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith('.sql')).sort();

  for (const arquivo of arquivos) {
    if (aplicadas.has(arquivo)) continue;
    const sql = await readFile(path.join(MIGRATIONS_DIR, arquivo), 'utf8');
    await db.tx(async (tx) => {
      await tx.exec(sql);
      await tx.query('INSERT INTO schema_migrations (nome) VALUES ($1)', [arquivo]);
    }).catch((err) => {
      throw new Error(`Falha na migration ${arquivo}: ${err.message}`);
    });
    log(`✔ migration aplicada: ${arquivo}`);
  }
}
