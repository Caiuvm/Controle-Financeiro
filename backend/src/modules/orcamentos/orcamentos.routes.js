import { Router } from 'express';
import { validate } from '../../middlewares/validate.js';
import { idParams } from '../../utils/validators.js';
import * as schemas from './orcamentos.schemas.js';
import * as service from './orcamentos.service.js';

const router = Router();

router.get('/', validate({ query: schemas.listarQuery }), async (req, res) => {
  res.json(await service.listar(req.user.id, req.valid.query));
});

router.post('/', validate({ body: schemas.orcamentoSchema }), async (req, res) => {
  res.status(201).json(await service.criar(req.user.id, req.body));
});

router.post('/copiar', validate({ body: schemas.copiarSchema }), async (req, res) => {
  res.json(await service.copiar(req.user.id, req.body));
});

router.put('/:id', validate({ params: idParams, body: schemas.atualizarSchema }), async (req, res) => {
  res.json(await service.atualizar(req.user.id, req.valid.params.id, req.body));
});

router.delete('/:id', validate({ params: idParams }), async (req, res) => {
  await service.excluir(req.user.id, req.valid.params.id);
  res.status(204).end();
});

export default router;
