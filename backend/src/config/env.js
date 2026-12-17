const nodeEnv = process.env.NODE_ENV ?? 'development';
const isProd = nodeEnv === 'production';

function jwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (secret && secret !== 'troque-este-segredo') return secret;
  if (isProd) throw new Error('JWT_SECRET deve ser definido em produção.');
  return 'segredo-de-desenvolvimento-nao-usar-em-producao';
}

function databaseUrl() {
  const url = process.env.DATABASE_URL || null;
  // Em produção o disco do servidor pode ser efêmero: o banco embutido perderia os dados.
  if (!url && isProd) throw new Error('DATABASE_URL deve ser definido em produção.');
  return url;
}

/**
 * SSL da conexão com o PostgreSQL:
 *   DATABASE_SSL=false            -> sem SSL (banco local)
 *   DATABASE_SSL=true             -> SSL sem validar a cadeia do certificado
 *   DATABASE_CA_CERT=<PEM>        -> SSL validando com o certificado do provedor (mais seguro)
 */
function databaseSsl() {
  const ca = process.env.DATABASE_CA_CERT?.replace(/\\n/g, '\n');
  if (ca) return { ca, rejectUnauthorized: true };
  return process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : false;
}

const trimSlash = (s) => s.replace(/\/+$/, '');

export const env = Object.freeze({
  nodeEnv,
  isProd,
  isTest: nodeEnv === 'test',
  port: Number(process.env.PORT ?? 3333),
  databaseUrl: databaseUrl(),
  databaseSsl: databaseSsl(),
  pgliteDir: process.env.PGLITE_DIR ?? './.pgdata',
  jwtSecret: jwtSecret(),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '7d',
  corsOrigin: (process.env.CORS_ORIGIN ?? 'http://localhost:5173').split(',').map((s) => trimSlash(s.trim())),
  appUrl: trimSlash(process.env.APP_URL ?? 'http://localhost:5173'),
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS ?? 12),
});
