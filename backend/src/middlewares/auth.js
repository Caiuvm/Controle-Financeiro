import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { db } from '../db/index.js';
import { AppError } from '../utils/AppError.js';

export const AUTH_COOKIE = 'fc_token';

export const cookieOptions = () => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: env.isProd,
  path: '/',
  maxAge: 7 * 24 * 60 * 60 * 1000,
});

export const signToken = (user) =>
  jwt.sign({ sub: user.id, v: user.versao_token }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });

/**
 * Exige usuário autenticado. O token é aceito via cookie httpOnly (navegador)
 * ou cabeçalho Authorization: Bearer (clientes de API). A versão do token
 * invalida sessões antigas após troca/redefinição de senha.
 */
export async function requireAuth(req, _res, next) {
  const header = req.get('authorization');
  const token = req.cookies?.[AUTH_COOKIE] ?? (header?.startsWith('Bearer ') ? header.slice(7) : null);
  if (!token) throw AppError.unauthorized();

  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret);
  } catch {
    throw AppError.unauthorized('Sessão expirada. Faça login novamente.');
  }

  const [user] = await db.query(
    'SELECT id, nome, email, versao_token FROM usuarios WHERE id = $1',
    [payload.sub],
  );
  if (!user || user.versao_token !== payload.v) {
    throw AppError.unauthorized('Sessão expirada. Faça login novamente.');
  }
  req.user = { id: user.id, nome: user.nome, email: user.email };
  next();
}
