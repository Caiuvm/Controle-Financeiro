import { Router } from 'express';
import { validate } from '../../middlewares/validate.js';
import { idParams } from '../../utils/validators.js';
import * as schemas from './metas.schemas.js';
import * as service from './metas.service.js';

const router = Router();

router.get('/', async (req, res) => {
  res.json(await service.listar(req.user.id));
});

router.post('/', validate({ body: schemas.metaSchema }), async (req, res) => {
  res.status(201).json(await service.criar(req.user.id, req.body));
});

router.put('/:id', validate({ params: idParams, body: schemas.metaSchema }), async (req, res) => {
  res.json(await service.atualizar(req.user.id, req.valid.params.id, req.body));
});

router.post('/:id/aportes', validate({ params: idParams, body: schemas.aporteSchema }), async (req, res) => {
  res.json(await service.aportar(req.user.id, req.valid.params.id, req.body));
});

router.delete('/:id', validate({ params: idParams }), async (req, res) => {
  await service.excluir(req.user.id, req.valid.params.id);
  res.status(204).end();
});

export default router;
