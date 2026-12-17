import { Router } from 'express';
import { validate } from '../../middlewares/validate.js';
import { idParams } from '../../utils/validators.js';
import * as schemas from './categorias.schemas.js';
import * as service from './categorias.service.js';

const router = Router();

router.get('/', validate({ query: schemas.listarCategoriasQuery }), async (req, res) => {
  res.json(await service.listar(req.user.id, req.valid.query));
});

router.post('/', validate({ body: schemas.categoriaSchema }), async (req, res) => {
  res.status(201).json(await service.criar(req.user.id, req.body));
});

router.put('/:id', validate({ params: idParams, body: schemas.atualizarCategoriaSchema }), async (req, res) => {
  res.json(await service.atualizar(req.user.id, req.valid.params.id, req.body));
});

router.patch('/:id/status', validate({ params: idParams, body: schemas.statusCategoriaSchema }), async (req, res) => {
  res.json(await service.alterarStatus(req.user.id, req.valid.params.id, req.body.ativa));
});

router.delete('/:id', validate({ params: idParams }), async (req, res) => {
  await service.excluir(req.user.id, req.valid.params.id);
  res.status(204).end();
});

export default router;
