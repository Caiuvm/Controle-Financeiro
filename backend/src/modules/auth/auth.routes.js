import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '../../config/env.js';
import { requireAuth, AUTH_COOKIE, cookieOptions, signToken } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import * as schemas from './auth.schemas.js';
import * as service from './auth.service.js';

const router = Router();

// Proteção contra força bruta nas rotas públicas sensíveis.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.isTest ? 1000 : 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { erro: 'Muitas tentativas. Tente novamente em alguns minutos.' },
});

const toPublic = ({ versao_token: _v, ...user }) => user;
/**
 * Inicia a sessão. Padrão: cookie httpOnly (frontend no mesmo site da API).
 * Com o cabeçalho "X-Auth-Mode: bearer" o token vai no corpo da resposta — usado quando o
 * frontend está em outro domínio (ex.: GitHub Pages), onde cookies de terceiros são bloqueados.
 */
function startSession(req, res, user, body) {
  const token = signToken(user);
  if (req.get('x-auth-mode') === 'bearer') return { ...body, token };
  res.cookie(AUTH_COOKIE, token, cookieOptions());
  return body;
}

router.post('/cadastro', authLimiter, validate({ body: schemas.cadastroSchema }), async (req, res) => {
  const user = await service.cadastrar(req.body);
  res.status(201).json(startSession(req, res, user, toPublic(user)));
});

router.post('/login', authLimiter, validate({ body: schemas.loginSchema }), async (req, res) => {
  const user = await service.autenticar(req.body);
  res.json(startSession(req, res, user, toPublic(user)));
});

router.post('/logout', (_req, res) => {
  const { maxAge: _m, ...opts } = cookieOptions();
  res.clearCookie(AUTH_COOKIE, opts).status(204).end();
});

router.post('/esqueci-senha', authLimiter, validate({ body: schemas.esqueciSenhaSchema }), async (req, res) => {
  await service.solicitarRedefinicao(req.body);
  res.json({ mensagem: 'Se o e-mail estiver cadastrado, você receberá as instruções de redefinição.' });
});

router.post('/redefinir-senha', authLimiter, validate({ body: schemas.redefinirSenhaSchema }), async (req, res) => {
  await service.redefinirSenha(req.body);
  res.json({ mensagem: 'Senha redefinida com sucesso. Faça login com a nova senha.' });
});

router.get('/me', requireAuth, async (req, res) => {
  res.json(toPublic(await service.obterPerfil(req.user.id)));
});

router.put('/perfil', requireAuth, validate({ body: schemas.perfilSchema }), async (req, res) => {
  res.json(toPublic(await service.atualizarPerfil(req.user.id, req.body)));
});

router.put('/senha', requireAuth, validate({ body: schemas.alterarSenhaSchema }), async (req, res) => {
  const user = await service.alterarSenha(req.user.id, req.body);
  // Sessões anteriores foram invalidadas; renova a sessão atual.
  res.json(startSession(req, res, user, { mensagem: 'Senha alterada com sucesso.' }));
});

export default router;
