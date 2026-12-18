import { Router } from 'express';
import { templateController } from '../controllers/templateController.js';
import { authenticate } from '../middlewares/authenticate.js';
import {
  paramIdSchema,
  templateCreateSchema,
  templateListQuerySchema,
  templateUpdateSchema
} from '../middlewares/schemas.js';
import { validate } from '../middlewares/validate.js';

const router = Router();

router.use(authenticate);

router.get('/', validate({ query: templateListQuerySchema }), templateController.list);
router.post('/', validate({ body: templateCreateSchema }), templateController.create);
router.patch(
  '/:id',
  validate({ params: paramIdSchema, body: templateUpdateSchema }),
  templateController.update
);
router.delete('/:id', validate({ params: paramIdSchema }), templateController.remove);

export default router;
