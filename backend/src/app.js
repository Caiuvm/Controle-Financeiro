import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { requireAuth } from './middlewares/auth.js';
import { errorHandler, notFound } from './middlewares/errorHandler.js';
import authRoutes from './modules/auth/auth.routes.js';
import contasRoutes from './modules/contas/contas.routes.js';
import categoriasRoutes from './modules/categorias/categorias.routes.js';
import movimentacoesRoutes from './modules/movimentacoes/movimentacoes.routes.js';
import contasFixasRoutes from './modules/contas-fixas/contas-fixas.routes.js';
import transferenciasRoutes from './modules/transferencias/transferencias.routes.js';
import orcamentosRoutes from './modules/orcamentos/orcamentos.routes.js';
import metasRoutes from './modules/metas/metas.routes.js';
import relatoriosRoutes from './modules/relatorios/relatorios.routes.js';
import notificacoesRoutes from './modules/notificacoes/notificacoes.routes.js';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(cors({ origin: env.corsOrigin, credentials: true, exposedHeaders: ['Content-Disposition'] }));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));

  app.use('/api/auth', authRoutes);

  // Todas as rotas abaixo exigem autenticação e operam somente sobre os dados do usuário (RF01.6 / RN10).
  const api = express.Router();
  api.use(requireAuth);
  api.use('/contas', contasRoutes);
  api.use('/categorias', categoriasRoutes);
  api.use('/movimentacoes', movimentacoesRoutes);
  api.use('/contas-fixas', contasFixasRoutes);
  api.use('/transferencias', transferenciasRoutes);
  api.use('/orcamentos', orcamentosRoutes);
  api.use('/metas', metasRoutes);
  api.use('/relatorios', relatoriosRoutes);
  api.use('/notificacoes', notificacoesRoutes);
  app.use('/api', api);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
