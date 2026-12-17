import { Router } from 'express';
import { validate } from '../../middlewares/validate.js';
import { periodoQuery } from './relatorios.schemas.js';
import * as service from './relatorios.service.js';

const router = Router();
const q = validate({ query: periodoQuery });

router.get('/dashboard', q, async (req, res) => res.json(await service.dashboard(req.user.id, req.valid.query)));
router.get('/resumo', q, async (req, res) => res.json(await service.resumo(req.user.id, req.valid.query)));
router.get('/categorias', q, async (req, res) => res.json(await service.porCategoria(req.user.id, req.valid.query)));
router.get('/mensal', q, async (req, res) => res.json(await service.mensal(req.user.id, req.valid.query)));
router.get('/evolucao-saldo', q, async (req, res) => res.json(await service.evolucaoSaldo(req.user.id, req.valid.query)));

router.get('/exportar.csv', q, async (req, res) => {
  const { csv, nome } = await service.exportarCsv(req.user.id, req.valid.query);
  res
    .set('Content-Type', 'text/csv; charset=utf-8')
    .set('Content-Disposition', `attachment; filename="${nome}"`)
    .send(csv);
});

export default router;
