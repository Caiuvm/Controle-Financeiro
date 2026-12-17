import { ZodError } from 'zod';
import { AppError } from '../utils/AppError.js';

// Códigos do PostgreSQL -> respostas amigáveis
const PG_ERRORS = {
  23505: [409, 'Já existe um registro com esses dados.'],
  23503: [409, 'Operação não permitida: o registro está vinculado a outros dados.'],
  23514: [400, 'Os dados violam uma regra de integridade.'],
  '22P02': [400, 'Formato de dado inválido.'],
};

export function notFound(_req, res) {
  res.status(404).json({ erro: 'Rota não encontrada.' });
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      erro: err.issues[0]?.message ?? 'Dados inválidos.',
      detalhes: err.issues.map((i) => ({ campo: i.path.join('.'), mensagem: i.message })),
    });
  }
  if (err instanceof AppError) {
    return res.status(err.status).json({ erro: err.message, ...(err.details && { detalhes: err.details }) });
  }
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ erro: 'JSON inválido.' });
  }
  const pg = PG_ERRORS[err?.code];
  if (pg) return res.status(pg[0]).json({ erro: pg[1] });

  console.error(`[${req.method} ${req.originalUrl}]`, err);
  return res.status(500).json({ erro: 'Erro interno do servidor.' });
}
