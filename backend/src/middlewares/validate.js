/**
 * Valida body/query/params com schemas Zod (RNF05).
 * Os dados já convertidos ficam em req.body, req.valid.query e req.valid.params.
 */
export const validate = ({ body, query, params } = {}) => (req, _res, next) => {
  req.valid = {};
  if (params) req.valid.params = params.parse(req.params);
  if (query) req.valid.query = query.parse(req.query);
  if (body) req.body = body.parse(req.body ?? {});
  next();
};
