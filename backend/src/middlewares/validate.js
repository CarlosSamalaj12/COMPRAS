/**
 * Valida body, query y/o params con esquemas Zod y deja el resultado en req.validated.
 * Uso: validate({ body: schema, query: schema, params: schema })
 */
export const validate = (schemas) => (req, _res, next) => {
  try {
    const validated = {};
    for (const source of ['params', 'query', 'body']) {
      if (schemas[source]) {
        validated[source] = schemas[source].parse(req[source] ?? {});
      }
    }
    req.validated = validated;
    return next();
  } catch (error) {
    return next(error);
  }
};
