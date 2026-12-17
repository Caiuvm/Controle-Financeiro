/**
 * Camada de acesso ao banco. Expõe uma interface única (query/exec/tx/close)
 * para dois drivers:
 *   - pg      : PostgreSQL "de verdade" (DATABASE_URL)
 *   - pglite  : PostgreSQL embutido em WASM (desenvolvimento e testes)
 *
 * Datas (DATE) são devolvidas como string 'YYYY-MM-DD' e NUMERIC como string,
 * evitando problemas de fuso horário e de ponto flutuante (RNF11).
 */
import { env } from '../config/env.js';

let adapter = null;

async function createPgAdapter(connectionString, ssl) {
  const { default: pg } = await import('pg');
  pg.types.setTypeParser(pg.types.builtins.DATE, (v) => v);
  pg.types.setTypeParser(pg.types.builtins.INT8, (v) => Number(v));
  // Parâmetros sslmode da URL sobrescreveriam a configuração de SSL acima; removemos para usá-la.
  if (ssl) {
    const url = new URL(connectionString);
    ['sslmode', 'sslrootcert', 'sslcert', 'sslkey'].forEach((p) => url.searchParams.delete(p));
    connectionString = url.toString();
  }
  const pool = new pg.Pool({ connectionString, ssl, max: 10, idleTimeoutMillis: 30_000 });

  return {
    driver: 'pg',
    query: async (text, params) => (await pool.query(text, params)).rows,
    exec: async (text) => { await pool.query(text); },
    async tx(fn) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await fn({
          query: async (t, p) => (await client.query(t, p)).rows,
          exec: async (t) => { await client.query(t); },
        });
        await client.query('COMMIT');
        return result;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  };
}

async function createPgliteAdapter(dataDir) {
  const { PGlite, types } = await import('@electric-sql/pglite');
  const pglite = await PGlite.create(dataDir, {
    parsers: {
      [types.DATE]: (v) => v,
      [types.NUMERIC]: (v) => v,
      [types.INT8]: (v) => Number(v),
    },
  });
  // PGlite tem uma única conexão: serializamos as transações para não intercalá-las.
  let queue = Promise.resolve();
  const serialize = (fn) => {
    const run = queue.then(fn, fn);
    queue = run.catch(() => {});
    return run;
  };

  return {
    driver: 'pglite',
    query: (text, params) => serialize(async () => (await pglite.query(text, params)).rows),
    exec: (text) => serialize(() => pglite.exec(text)),
    tx: (fn) => serialize(() =>
      pglite.transaction((t) => fn({
        query: async (q, p) => (await t.query(q, p)).rows,
        exec: async (q) => { await t.exec(q); },
      }))),
    close: () => pglite.close(),
  };
}

export async function initDb({ databaseUrl = env.databaseUrl, pgliteDir = env.pgliteDir } = {}) {
  if (adapter) return adapter;
  adapter = databaseUrl ? await createPgAdapter(databaseUrl, env.databaseSsl) : await createPgliteAdapter(pgliteDir);
  return adapter;
}

function current() {
  if (!adapter) throw new Error('Banco de dados não inicializado. Chame initDb() antes.');
  return adapter;
}

export const db = {
  get driver() { return current().driver; },
  query: (text, params = []) => current().query(text, params),
  exec: (text) => current().exec(text),
  tx: (fn) => current().tx(fn),
  async close() {
    if (adapter) await adapter.close();
    adapter = null;
  },
};
