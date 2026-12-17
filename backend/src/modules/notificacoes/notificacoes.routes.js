import { Router } from 'express';
import { validate } from '../../middlewares/validate.js';
import { idParams } from '../../utils/validators.js';
import * as service from './notificacoes.service.js';

const router = Router();

router.get('/', async (req, res) => res.json(await service.listar(req.user.id)));

router.patch('/lidas', async (req, res) => {
  await service.marcarTodasLidas(req.user.id);
  res.status(204).end();
});

router.patch('/:id/lida', validate({ params: idParams }), async (req, res) => {
  await service.marcarLida(req.user.id, req.valid.params.id);
  res.status(204).end();
});

export default router;
